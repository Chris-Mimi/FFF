/**
 * S441: trials linked to a member (Session Management → Link to member) before the
 * link route moved scores. Their wod_section_results stayed on the trial name, so the
 * results modal showed trial + member. Lists every linked trial whose scores on that
 * session's workout are still on the trial name, and moves them to the member
 * (same rules as app/api/coach/link-trial-to-member). UPDATE-only, re-run safe.
 *
 *   npx tsx scripts/move-linked-trial-scores.ts            # dry run
 *   npx tsx scripts/move-linked-trial-scores.ts --commit
 */
import * as dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.local' });
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const commit = process.argv.includes('--commit');

async function main() {
  const { data: links, error } = await db
    .from('bookings')
    .select('id, session_id, member_id, linked_trial_name, members!bookings_member_id_fkey (name, display_name, email, primary_member_id)')
    .not('linked_trial_name', 'is', null);
  if (error) throw error;
  console.log(`${links?.length ?? 0} linked trial bookings`);

  const { data: { users } } = await db.auth.admin.listUsers({ perPage: 1000 });
  let total = 0;

  for (const link of links || []) {
    const trialName = link.linked_trial_name as string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const m = link.members as any;
    const memberName = m?.display_name || m?.name || link.member_id;

    const { data: session, error: sErr } = await db
      .from('weekly_sessions').select('date, time, workout_id').eq('id', link.session_id).single();
    if (sErr) throw sErr;
    if (!session?.workout_id) continue;

    const { data: rows, error: rErr } = await db
      .from('wod_section_results')
      .select('id, section_id, workout_date')
      .eq('wod_id', session.workout_id)
      .eq('whiteboard_name', trialName)
      .is('member_id', null);
    if (rErr) throw rErr;
    if (!rows || rows.length === 0) continue;

    const userId: string | null = m?.email
      ? users.find(u => u.email === m.email)?.id ?? null
      : m?.primary_member_id ? link.member_id : null;

    const ownFilter = userId ? `member_id.eq.${link.member_id},user_id.eq.${userId}` : `member_id.eq.${link.member_id}`;
    const { data: own, error: oErr } = await db
      .from('wod_section_results').select('section_id, workout_date')
      .eq('wod_id', session.workout_id).or(ownFilter);
    if (oErr) throw oErr;
    const taken = new Set((own || []).map(r => `${r.section_id}|${r.workout_date}`));

    const movable = rows.filter(r => !taken.has(`${r.section_id}|${r.workout_date}`)).map(r => r.id);
    const skipped = rows.length - movable.length;
    console.log(`${session.date} ${session.time}  "${trialName}" → ${memberName}: ${movable.length} to move${skipped ? `, ${skipped} SKIPPED (member already scored)` : ''}${userId ? '' : '  (no login → user_id null)'}`);
    total += movable.length;

    if (commit && movable.length > 0) {
      const { error: uErr } = await db
        .from('wod_section_results')
        .update({ member_id: link.member_id, user_id: userId, whiteboard_name: null, updated_at: new Date().toISOString() })
        .in('id', movable);
      if (uErr) throw uErr;
    }
  }
  console.log(`${commit ? 'Moved' : 'Would move'} ${total} score rows.`);
}

main().catch(e => { console.error(e); process.exit(1); });
