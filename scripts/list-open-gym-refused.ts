/**
 * S443: which active athletes the Open Gym rule refuses (read-only).
 * Same test as /api/bookings/create: Member OR active Athlete App OR Wellpass not
 * booking-restricted; Foundations athletes only with an open_gym_allowances row.
 * Skips parked members, guardian-only accounts and kids under 16.
 * Shows each athlete's confirmed sessions in the last 90 days so the regulars stand out.
 *
 *   npx tsx scripts/list-open-gym-refused.ts
 */
import * as dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { isKidAge, meetsOpenGymCriteria } from '../lib/bookingRules';

dotenv.config({ path: '.env.local' });
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

async function all<T>(build: (from: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}

type M = {
  id: string; name: string | null; display_name: string | null; date_of_birth: string | null;
  guardian_only: boolean | null; parked: boolean | null; membership_types: string[] | null;
  athlete_subscription_status: string | null; wellpass_booking_restricted: boolean | null;
};

async function main() {
  const members = await all<M>((f) => db.from('members')
    .select('id, name, display_name, date_of_birth, guardian_only, parked, membership_types, athlete_subscription_status, wellpass_booking_restricted')
    .eq('status', 'active').order('id').range(f, f + 999));
  const cleared = new Set((await all<{ member_id: string }>((f) => db.from('foundations_clearances').select('member_id').order('member_id').range(f, f + 999))).map((r) => r.member_id));
  const allowed = new Set((await all<{ member_id: string }>((f) => db.from('open_gym_allowances').select('member_id').order('member_id').range(f, f + 999))).map((r) => r.member_id));

  const since = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  const bookings = await all<{ member_id: string }>((f) => db.from('bookings')
    .select('member_id, weekly_sessions!inner(date)').eq('status', 'confirmed')
    .gte('weekly_sessions.date', since).order('id').range(f, f + 999));
  const visits = new Map<string, number>();
  for (const b of bookings) visits.set(b.member_id, (visits.get(b.member_id) || 0) + 1);

  const rows: { name: string; types: string; reason: string; visits: number }[] = [];
  for (const m of members) {
    if (m.parked || m.guardian_only || isKidAge(m.date_of_birth)) continue;
    const reasons: string[] = [];
    if (!meetsOpenGymCriteria(m)) {
      const t = m.membership_types || [];
      reasons.push(t.includes('wellpass') && m.wellpass_booking_restricted ? 'Wellpass restricted' : 'not Member / no App / not Wellpass');
    }
    if (!cleared.has(m.id) && !allowed.has(m.id)) reasons.push('Foundations');
    if (reasons.length === 0) continue;
    rows.push({ name: m.display_name || m.name || m.id, types: (m.membership_types || []).join('+') || '—', reason: reasons.join(' + '), visits: visits.get(m.id) || 0 });
  }
  rows.sort((a, b) => a.reason.localeCompare(b.reason) || b.visits - a.visits || a.name.localeCompare(b.name));
  console.log(`${members.length} active members, ${rows.length} refused Open Gym (sessions = last 90 days)\n`);
  for (const r of rows) console.log(`${r.reason.padEnd(52)} ${String(r.visits).padStart(3)}  ${r.name}  [${r.types}]`);
}

main().catch((e) => { console.error(e); process.exit(1); });
