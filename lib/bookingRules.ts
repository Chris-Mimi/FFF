import { createClient } from '@supabase/supabase-js';

export interface BookingRules {
  ten_card_refund_hours: number;
  auto_lock_lead_minutes: number;
  max_bookings_per_day: number | null;
  max_bookings_per_week: number | null;
  advance_booking_days: number | null;
  next_week_release_day_of_week: number; // 0=Sun, 1=Mon, ..., 6=Sat (JS getDay)
  next_week_release_time: string;        // 'HH:MM:SS' — priority tier opening (Berlin wall clock)
  wellpass_restricted_release_offset_minutes: number; // added to base release for Wellpass-restricted members; 0 = same time as priority tier
  morning_lock_enabled: boolean;         // when true, sessions starting before morning_cutoff_time auto-lock the evening before
  morning_cutoff_time: string;           // 'HH:MM:SS' — a session is "morning" if its start time is before this (Berlin wall clock)
  morning_lock_time: string;             // 'HH:MM:SS' — Berlin wall-clock time on the PREVIOUS day when morning sessions lock
  morning_lock_time_by_day: Record<string, string>; // per-evening exceptions: key = JS getDay of the lock evening ('0'=Sun), value 'HH:MM:SS'
  workout_reveal_minutes: number;        // booked athletes see the workout this many minutes before class start
  workout_reveal_minutes_by_day: Record<string, number>; // per-day exceptions: key = JS getDay of the CLASS day ('0'=Sun)
}

export const DEFAULT_BOOKING_RULES: BookingRules = {
  ten_card_refund_hours: 12,
  auto_lock_lead_minutes: 0,
  max_bookings_per_day: null,
  max_bookings_per_week: null,
  advance_booking_days: null,
  next_week_release_day_of_week: 0,
  next_week_release_time: '14:00:00',
  wellpass_restricted_release_offset_minutes: 0,
  morning_lock_enabled: false,
  morning_cutoff_time: '12:00:00',
  morning_lock_time: '20:00:00',
  morning_lock_time_by_day: {},
  workout_reveal_minutes: 120,
  workout_reveal_minutes_by_day: {},
};

const RULES_COLUMNS = 'ten_card_refund_hours, auto_lock_lead_minutes, max_bookings_per_day, max_bookings_per_week, advance_booking_days, next_week_release_day_of_week, next_week_release_time, wellpass_restricted_release_offset_minutes, morning_lock_enabled, morning_cutoff_time, morning_lock_time, morning_lock_time_by_day, workout_reveal_minutes, workout_reveal_minutes_by_day';

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

export async function getBookingRules(): Promise<BookingRules> {
  const supabase = adminClient();
  const { data, error } = await supabase
    .from('booking_rules')
    .select(RULES_COLUMNS)
    .eq('id', 1)
    .single();

  if (error || !data) return DEFAULT_BOOKING_RULES;
  return data as BookingRules;
}

export async function updateBookingRules(patch: Partial<BookingRules>): Promise<BookingRules> {
  const supabase = adminClient();
  const { data, error } = await supabase
    .from('booking_rules')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', 1)
    .select(RULES_COLUMNS)
    .single();

  if (error || !data) throw error ?? new Error('Failed to update booking rules');
  return data as BookingRules;
}

// Parse a weekly_sessions row's date ('YYYY-MM-DD') + time ('HH:MM' or 'HH:MM:SS')
// as Berlin wall-clock, return the corresponding UTC instant. Use this anywhere
// you'd otherwise write `new Date(`${session.date}T${session.time}`)` — that form
// is interpreted as runtime-local (UTC on Vercel) and produces a 2h-offset bug.
export function sessionStartInstant(dateStr: string, timeStr: string): Date {
  const tz = 'Europe/Berlin';
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [hh, mm, ss = 0] = timeStr.split(':').map(Number);
  const guess = new Date(Date.UTC(y, mo - 1, d, hh, mm, ss));
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }).formatToParts(guess);
  const get = (t: string) => parseInt(parts.find(p => p.type === t)!.value);
  const berlinAsUTC = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  const offsetMs = berlinAsUTC - guess.getTime();
  return new Date(guess.getTime() - offsetMs);
}

const BERLIN_TZ = 'Europe/Berlin';

export function berlinWallClock(instant: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BERLIN_TZ,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false, weekday: 'short',
  }).formatToParts(instant);
  const get = (t: string) => parts.find(p => p.type === t)!.value;
  const dowMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    year: parseInt(get('year')),
    month: parseInt(get('month')),
    day: parseInt(get('day')),
    hour: parseInt(get('hour')),
    minute: parseInt(get('minute')),
    dow: dowMap[get('weekday')],
  };
}

// Today's date as YYYY-MM-DD in Europe/Berlin. Safe on the UTC server, where
// `new Date().toISOString().split('T')[0]` and local getters both yield the UTC
// date — wrong for the ~2h after Berlin midnight. en-CA formats as YYYY-MM-DD.
export function berlinToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: BERLIN_TZ }).format(new Date());
}

/**
 * True when a YYYY-MM-DD date of birth is under 18 on today's Berlin date.
 * Missing/invalid DOB → false (treated as adult). Used to let a child with their
 * own login (e.g. Fabian Siebert, S414) book kids classes under their own name.
 */
export function isMinor(dateOfBirth: string | null | undefined): boolean {
  return isUnderAge(dateOfBirth, 18);
}

/**
 * S431: a "kid" for booking purposes = under 16 (matches the Members page Kids filter).
 * Kids book kids classes only (coach books them into anything else) and never need
 * Foundations clearance. 16–17 count as adults for both.
 */
export function isKidAge(dateOfBirth: string | null | undefined): boolean {
  return isUnderAge(dateOfBirth, 16);
}

function isUnderAge(dateOfBirth: string | null | undefined, limit: number): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateOfBirth || '');
  if (!m) return false;
  const [ty, tm, td] = berlinToday().split('-').map(Number);
  const [by, bm, bd] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const age = ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
  return age < limit;
}

export function berlinWallTimeToUTC(year: number, month: number, day: number, hour: number, minute: number, second: number): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BERLIN_TZ,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }).formatToParts(guess);
  const get = (t: string) => parseInt(parts.find(p => p.type === t)!.value);
  const berlinAsUTC = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  const offsetMs = berlinAsUTC - guess.getTime();
  return new Date(guess.getTime() - offsetMs);
}

// The morning-lock config subset of BookingRules. Passed to sessionAutoLockInstant
// so both server routes and the athlete book page compute the lock identically.
export interface MorningLockConfig {
  morning_lock_enabled: boolean;
  morning_cutoff_time: string; // 'HH:MM:SS'
  morning_lock_time: string;   // 'HH:MM:SS'
  morning_lock_time_by_day?: Record<string, string> | null; // per-evening exceptions, key = JS getDay of the lock evening
}

// Previous calendar day for a 'YYYY-MM-DD' string. Pure calendar arithmetic
// (anchored at noon UTC so a DST transition can't roll the date), no timezone.
function previousCalendarDay(dateStr: string): { date: string; dow: number } {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return { date: dt.toISOString().split('T')[0], dow: dt.getUTCDay() };
}

// The UTC instant at which an auto-mode session (is_locked === null) closes for
// booking. Combines the standard lead-time-before-start lock with the optional
// "morning sessions lock the evening before" rule — whichever comes first wins.
// A session counts as "morning" if its start time is before morning_cutoff_time;
// it then locks at morning_lock_time on the PREVIOUS calendar day (Berlin wall clock),
// unless that evening has its own time in morning_lock_time_by_day (e.g. Sunday =
// weekly schedule release, kept later so Monday mornings stay bookable).
export function sessionAutoLockInstant(
  dateStr: string,
  timeStr: string,
  leadMinutes: number,
  morning?: MorningLockConfig | null
): Date {
  const start = sessionStartInstant(dateStr, timeStr);
  let lockAt = new Date(start.getTime() - leadMinutes * 60_000);

  if (morning?.morning_lock_enabled && timeStr.slice(0, 5) < morning.morning_cutoff_time.slice(0, 5)) {
    const prev = previousCalendarDay(dateStr);
    const [py, pmo, pd] = prev.date.split('-').map(Number);
    const lockTime = morning.morning_lock_time_by_day?.[String(prev.dow)] || morning.morning_lock_time;
    const [lh, lm, ls = 0] = lockTime.split(':').map(Number);
    const morningLockAt = berlinWallTimeToUTC(py, pmo, pd, lh, lm, ls);
    if (morningLockAt < lockAt) lockAt = morningLockAt;
  }
  return lockAt;
}

// When booked athletes get to see a published workout: workout_reveal_minutes before
// class start, unless the class's weekday has its own value in workout_reveal_minutes_by_day.
export interface WorkoutRevealConfig {
  workout_reveal_minutes: number;
  workout_reveal_minutes_by_day?: Record<string, number> | null;
}

export function workoutRevealInstant(dateStr: string, timeStr: string, cfg?: WorkoutRevealConfig | null): Date {
  const start = sessionStartInstant(dateStr, timeStr);
  const [y, mo, d] = dateStr.split('-').map(Number);
  const dow = new Date(Date.UTC(y, mo - 1, d, 12, 0, 0)).getUTCDay();
  const minutes =
    cfg?.workout_reveal_minutes_by_day?.[String(dow)] ??
    cfg?.workout_reveal_minutes ??
    DEFAULT_BOOKING_RULES.workout_reveal_minutes;
  return new Date(start.getTime() - minutes * 60_000);
}

// Browser-side: load the reveal config once per page load from the public rules
// endpoint (no auth). Falls back to the default (120 min) if the fetch fails.
let revealConfigPromise: Promise<WorkoutRevealConfig> | null = null;
export function loadWorkoutRevealConfig(): Promise<WorkoutRevealConfig> {
  if (!revealConfigPromise) {
    const fallback: WorkoutRevealConfig = {
      workout_reveal_minutes: DEFAULT_BOOKING_RULES.workout_reveal_minutes,
      workout_reveal_minutes_by_day: {},
    };
    revealConfigPromise = fetch('/api/booking-rules/public')
      .then(r => (r.ok ? r.json() : null))
      .then(d => (d && typeof d.workout_reveal_minutes === 'number'
        ? { workout_reveal_minutes: d.workout_reveal_minutes, workout_reveal_minutes_by_day: d.workout_reveal_minutes_by_day ?? {} }
        : fallback))
      .catch(() => {
        revealConfigPromise = null; // retry on the next call
        return fallback;
      });
  }
  return revealConfigPromise;
}

// Returns the release instant for the user's tier in the current Berlin week,
// plus the Monday/Sunday bounds. Restricted-tier members get the base release
// shifted later by `wellpass_restricted_release_offset_minutes`. Note: this is
// the release for the upcoming "next week" relative to the calendar week the
// `now` argument falls in — used by both the visibility gate and the UI countdown.
function computeReleaseAndWeekEnd(rules: BookingRules, now: Date, restricted: boolean) {
  const berlin = berlinWallClock(now);
  const isoDay = berlin.dow === 0 ? 6 : berlin.dow - 1; // Mon=0, ..., Sun=6

  const monday = new Date(Date.UTC(berlin.year, berlin.month - 1, berlin.day - isoDay));
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const releaseDow = rules.next_week_release_day_of_week;
  const releaseIsoDay = releaseDow === 0 ? 6 : releaseDow - 1;
  const releaseDay = new Date(monday);
  releaseDay.setUTCDate(monday.getUTCDate() + releaseIsoDay);
  const [hh, mm, ss = 0] = rules.next_week_release_time.split(':').map(Number);
  let releaseInstant = berlinWallTimeToUTC(
    releaseDay.getUTCFullYear(),
    releaseDay.getUTCMonth() + 1,
    releaseDay.getUTCDate(),
    hh, mm, ss
  );
  if (restricted && rules.wellpass_restricted_release_offset_minutes > 0) {
    releaseInstant = new Date(releaseInstant.getTime() + rules.wellpass_restricted_release_offset_minutes * 60_000);
  }
  return { releaseInstant, monday, sunday };
}

// Latest session date athletes are allowed to see/book at the given moment.
// Default config (Sunday 14:00) means: Mon-Sat athletes see only this week (Mon-Sun),
// Sunday before 14:00 still only this week, Sunday at/after 14:00 unlocks next week.
//
// Wellpass-restricted members (members.wellpass_booking_restricted=true) see the
// release shifted later by `wellpass_restricted_release_offset_minutes`.
//
// All timestamps are evaluated in Europe/Berlin so the release time stored in
// next_week_release_time is interpreted as Berlin wall-clock, regardless of the
// runtime timezone (Vercel runs UTC).
export function getMaxVisibleSessionDate(rules: BookingRules, now: Date = new Date(), restricted: boolean = false): Date {
  const { releaseInstant, sunday } = computeReleaseAndWeekEnd(rules, now, restricted);

  if (now >= releaseInstant) {
    const endOfNextWeek = new Date(sunday);
    endOfNextWeek.setUTCDate(sunday.getUTCDate() + 7);
    // 12:00 UTC = 13:00/14:00 Berlin — well inside the Berlin calendar Sunday,
    // so callers that re-format via browser-local `getDate()` (e.g. /member/book's
    // formatLocalDate) emit the correct "YYYY-MM-DD" for Sunday rather than
    // rolling over to Monday under CET/CEST. Server-side `>` comparisons against
    // session-date midnight UTC still work correctly.
    endOfNextWeek.setUTCHours(12, 0, 0, 0);
    return endOfNextWeek;
  }
  const endOfThisWeek = new Date(sunday);
  endOfThisWeek.setUTCHours(12, 0, 0, 0);
  return endOfThisWeek;
}

// Returns the next upcoming release instant for the given tier, or null if the
// release has already happened OR we're outside the visibility window for the
// /member/book countdown banner. The banner only renders from 12:00 Berlin on
// the release day until release fires — avoids athletes seeing a multi-day
// countdown all week long. The 12:00 cutoff is hardcoded (no UI exposure yet).
export function getNextReleaseInstant(rules: BookingRules, now: Date = new Date(), restricted: boolean = false): Date | null {
  const { releaseInstant } = computeReleaseAndWeekEnd(rules, now, restricted);
  if (now >= releaseInstant) return null;

  const berlin = berlinWallClock(now);
  const inVisibilityWindow = berlin.dow === rules.next_week_release_day_of_week && berlin.hour >= 12;
  if (!inVisibilityWindow) return null;

  return releaseInstant;
}

export interface SessionTypeLockRule {
  session_type: string;
  auto_lock_lead_minutes: number;
}

export async function getSessionTypeLockRules(): Promise<SessionTypeLockRule[]> {
  const supabase = adminClient();
  const { data, error } = await supabase
    .from('booking_rules_by_session_type')
    .select('session_type, auto_lock_lead_minutes');
  if (error || !data) return [];
  return data as SessionTypeLockRule[];
}

// Resolves the auto-lock lead minutes for a given session type,
// falling back to the global booking_rules value if no per-type row exists.
export async function getLockLeadMinutesForSessionType(sessionType: string | null | undefined): Promise<number> {
  const rules = await getBookingRules();
  if (!sessionType) return rules.auto_lock_lead_minutes;

  const supabase = adminClient();
  const { data } = await supabase
    .from('booking_rules_by_session_type')
    .select('auto_lock_lead_minutes')
    .eq('session_type', sessionType)
    .maybeSingle();

  if (data && typeof data.auto_lock_lead_minutes === 'number') {
    return data.auto_lock_lead_minutes;
  }
  return rules.auto_lock_lead_minutes;
}

// --- Foundations clearance (S430) ---
// A member without a foundations_clearances row is a Foundations athlete and may only
// book session types open to Foundations: any type with "Foundations" in its name, plus
// the workout_titles rows ticked open_to_foundations on the Booking Rules page.

const normalizeType = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');

export async function getFoundationsOpenTypes(): Promise<string[]> {
  const supabase = adminClient();
  const { data, error } = await supabase
    .from('workout_titles')
    .select('name')
    .eq('open_to_foundations', true);
  if (error) throw error;
  return (data || []).map((r) => r.name as string);
}

export function isTypeOpenToFoundations(sessionType: string | null | undefined, openTypes: string[]): boolean {
  const norm = normalizeType(sessionType || '');
  if (norm.includes('foundations')) return true;
  return openTypes.some((t) => normalizeType(t) === norm);
}

// Kids (under 16 by date of birth) never need Foundations clearance (Chris, S431), so they
// count as cleared here and are never locked.
export async function getClearedMemberIds(memberIds: string[]): Promise<Set<string>> {
  if (memberIds.length === 0) return new Set();
  const supabase = adminClient();
  const [clearedRes, membersRes] = await Promise.all([
    supabase.from('foundations_clearances').select('member_id').in('member_id', memberIds),
    supabase.from('members').select('id, date_of_birth').in('id', memberIds),
  ]);
  if (clearedRes.error) throw clearedRes.error;
  if (membersRes.error) throw membersRes.error;
  const ids = new Set((clearedRes.data || []).map((r) => r.member_id as string));
  for (const m of membersRes.data || []) if (isKidAge(m.date_of_birth)) ids.add(m.id as string);
  return ids;
}

// S443: Open Gym = no coach present. Matched by session type name ("Open Gym").
export function isOpenGymType(sessionType: string | null | undefined): boolean {
  return (sessionType || '').toLowerCase().replace(/[^a-z0-9]/g, '') === 'opengym';
}

// S443: Member, OR active Athlete App, OR Wellpass not booking-restricted (enough check-ins).
// Foundations is checked separately (open_gym_allowances).
export function meetsOpenGymCriteria(m: {
  membership_types: string[] | null;
  athlete_subscription_status: string | null;
  wellpass_booking_restricted: boolean | null;
}): boolean {
  const types = m.membership_types || [];
  if (types.includes('member')) return true;
  if (m.athlete_subscription_status === 'active') return true;
  return types.includes('wellpass') && m.wellpass_booking_restricted !== true;
}

// S443: Foundations athletes a coach has allowed into Open Gym individually.
export async function getOpenGymAllowedIds(memberIds: string[]): Promise<Set<string>> {
  if (memberIds.length === 0) return new Set();
  const supabase = adminClient();
  const { data, error } = await supabase
    .from('open_gym_allowances')
    .select('member_id')
    .in('member_id', memberIds);
  if (error) throw error;
  return new Set((data || []).map((r) => r.member_id as string));
}

// Upserts a per-session-type rule. Pass null to remove the override (fall back to global).
export async function setSessionTypeLockRule(sessionType: string, minutes: number | null): Promise<void> {
  const supabase = adminClient();
  if (minutes === null) {
    const { error } = await supabase
      .from('booking_rules_by_session_type')
      .delete()
      .eq('session_type', sessionType);
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from('booking_rules_by_session_type')
    .upsert(
      { session_type: sessionType, auto_lock_lead_minutes: minutes, updated_at: new Date().toISOString() },
      { onConflict: 'session_type' }
    );
  if (error) throw error;
}
