import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireCoach, isAuthError } from '@/lib/auth-api';

// Service-role per the S344 coach-mutation rule — inserts a bookings row on
// behalf of an athlete, which is athlete-owned data and blocked by RLS for the
// coach's auth token.
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

/**
 * Relabel a trial's whiteboard-name scores on one workout to the member.
 * user_id is resolved like the score-entry save route: auth id via email,
 * else the member id for family members (no email). Rows the member already
 * has a score for (same section) are left on the trial name and counted as
 * skipped — the unique constraint would reject them.
 */
async function moveTrialScoresToMember(
  wodId: string,
  trialName: string,
  memberId: string
): Promise<{ movedScores: number; skippedScores: number }> {
  const { data: trialRows, error: trialRowsError } = await supabaseAdmin
    .from('wod_section_results')
    .select('id, section_id, workout_date')
    .eq('wod_id', wodId)
    .eq('whiteboard_name', trialName)
    .is('member_id', null);
  if (trialRowsError) {
    console.error('link-trial-to-member score lookup failed:', trialRowsError);
    return { movedScores: 0, skippedScores: 0 };
  }
  if (!trialRows || trialRows.length === 0) return { movedScores: 0, skippedScores: 0 };

  const { data: member } = await supabaseAdmin
    .from('members')
    .select('id, email, primary_member_id')
    .eq('id', memberId)
    .single();

  let userId: string | null = null;
  if (member?.email) {
    const { data: { users } } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    userId = (users || []).find(u => u.email === member.email)?.id ?? null;
  } else if (member?.primary_member_id) {
    userId = memberId;
  }

  const ownFilter = userId ? `member_id.eq.${memberId},user_id.eq.${userId}` : `member_id.eq.${memberId}`;
  const { data: ownRows } = await supabaseAdmin
    .from('wod_section_results')
    .select('section_id, workout_date')
    .eq('wod_id', wodId)
    .or(ownFilter);
  const taken = new Set((ownRows || []).map(r => `${r.section_id}|${r.workout_date}`));

  const movableIds: string[] = [];
  let skippedScores = 0;
  for (const row of trialRows) {
    const key = `${row.section_id}|${row.workout_date}`;
    if (taken.has(key)) {
      skippedScores++;
    } else {
      taken.add(key);
      movableIds.push(row.id);
    }
  }

  if (movableIds.length === 0) return { movedScores: 0, skippedScores };

  const { data: moved, error: moveError } = await supabaseAdmin
    .from('wod_section_results')
    .update({
      member_id: memberId,
      user_id: userId,
      whiteboard_name: null,
      updated_at: new Date().toISOString(),
    })
    .in('id', movableIds)
    .select('id');

  if (moveError) {
    console.error('link-trial-to-member score move failed:', moveError);
    return { movedScores: 0, skippedScores: skippedScores + movableIds.length };
  }
  return { movedScores: moved?.length || 0, skippedScores };
}

export async function POST(request: NextRequest) {
  try {
    const coach = await requireCoach(request);
    if (isAuthError(coach)) return coach;

    const { sessionId, trialName, memberId } = (await request.json()) as {
      sessionId?: string;
      trialName?: string;
      memberId?: string;
    };

    if (!sessionId || !trialName || !memberId) {
      return NextResponse.json(
        { error: 'sessionId, trialName, memberId required' },
        { status: 400 }
      );
    }

    const { data: session, error: sessionError } = await supabaseAdmin
      .from('weekly_sessions')
      .select('id, trial_names, workout_id')
      .eq('id', sessionId)
      .single();

    if (sessionError || !session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    const currentTrials = (session.trial_names as string[] | null) ?? [];
    if (!currentTrials.includes(trialName)) {
      return NextResponse.json(
        { error: `Trial name "${trialName}" not on this session` },
        { status: 400 }
      );
    }

    const { data: existingBooking } = await supabaseAdmin
      .from('bookings')
      .select('id, status')
      .eq('session_id', sessionId)
      .eq('member_id', memberId)
      .in('status', ['confirmed', 'waitlist'])
      .maybeSingle();

    if (existingBooking) {
      return NextResponse.json(
        { error: 'Member already has a booking for this session' },
        { status: 400 }
      );
    }

    // Block double-linking: if any booking on this session already references
    // this trial_name, refuse rather than create a duplicate.
    const { data: existingLinked } = await supabaseAdmin
      .from('bookings')
      .select('id')
      .eq('session_id', sessionId)
      .eq('linked_trial_name', trialName)
      .maybeSingle();

    if (existingLinked) {
      return NextResponse.json(
        { error: `"${trialName}" is already linked to a member booking on this session` },
        { status: 400 }
      );
    }

    // Keep the trial_names entry intact — it's Chris's historical record of trials
    // over time. We add an is_trial booking with linked_trial_name for the
    // attribution side; capacity math skips is_trial so we don't double-count.
    const { data: booking, error: insertError } = await supabaseAdmin
      .from('bookings')
      .insert({
        session_id: sessionId,
        member_id: memberId,
        status: 'confirmed',
        is_trial: true,
        is_og: false,
        linked_trial_name: trialName,
      })
      .select('id')
      .single();

    if (insertError) {
      console.error('link-trial-to-member insert failed:', insertError);
      return NextResponse.json({ error: 'Failed to create booking' }, { status: 500 });
    }

    // Move the trial's scores on this session's workout onto the member, so the
    // results modal / leaderboard show one athlete instead of trial + member.
    const { movedScores, skippedScores } = session.workout_id
      ? await moveTrialScoresToMember(session.workout_id as string, trialName, memberId)
      : { movedScores: 0, skippedScores: 0 };

    return NextResponse.json({ bookingId: booking.id, movedScores, skippedScores });
  } catch (error) {
    console.error('link-trial-to-member error:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
