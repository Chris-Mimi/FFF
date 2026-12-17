'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Settings, Save } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { authFetch } from '@/lib/auth-fetch';
import { isOpenGymType, type BookingRules } from '@/lib/bookingRules';

type FormState = {
  ten_card_refund_hours: string;
  auto_lock_lead_minutes: string;
  max_bookings_per_day: string;
  max_bookings_per_week: string;
  advance_booking_days: string;
  next_week_release_day_of_week: string;
  next_week_release_time: string; // 'HH:MM' for the input
  wellpass_restricted_release_offset_minutes: string;
  morning_lock_enabled: boolean;
  morning_cutoff_time: string; // 'HH:MM' for the input
  morning_lock_time: string;   // 'HH:MM' for the input
  morning_lock_time_by_day: Record<string, string>; // '0'..'6' (lock evening) → 'HH:MM'; missing = default
  workout_reveal_minutes: string;
  workout_reveal_minutes_by_day: Record<string, number>; // '0'..'6' (class day) → minutes; missing = default
};

const DAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// Evenings listed Monday → Sunday (JS getDay values).
const EVENING_ORDER = [1, 2, 3, 4, 5, 6, 0];
// Lock-time choices for a per-evening exception: every 30 min from 12:00 to 23:30.
const LOCK_TIME_OPTIONS = Array.from({ length: 24 }, (_, i) => {
  const mins = 12 * 60 + i * 30;
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
});
// Reveal-time choices for a per-day exception, in minutes before class.
const REVEAL_OPTIONS = [0, 15, 30, 60, 90, 120, 180, 240, 360, 480, 720, 1440, 2880];
const formatRevealMinutes = (m: number): string => {
  if (m === 0) return 'At class start';
  if (m % 1440 === 0) return `${m / 1440} day${m === 1440 ? '' : 's'} before`;
  if (m >= 60 && m % 60 === 0) return `${m / 60} h before`;
  if (m > 60) return `${Math.floor(m / 60)} h ${m % 60} min before`;
  return `${m} min before`;
};

const SUMMARY_CLASS = 'cursor-pointer select-none text-sm font-medium text-gray-700';
const setCount = (n: number) =>
  n > 0 ? <span className='ml-1 text-[#178da6]'>({n} set)</span> : null;

type PerTypeRow = { session_type: string; value: string; open: boolean };

const toForm = (r: BookingRules): FormState => ({
  ten_card_refund_hours: String(r.ten_card_refund_hours),
  auto_lock_lead_minutes: String(r.auto_lock_lead_minutes),
  max_bookings_per_day: r.max_bookings_per_day == null ? '' : String(r.max_bookings_per_day),
  max_bookings_per_week: r.max_bookings_per_week == null ? '' : String(r.max_bookings_per_week),
  advance_booking_days: r.advance_booking_days == null ? '' : String(r.advance_booking_days),
  next_week_release_day_of_week: String(r.next_week_release_day_of_week),
  next_week_release_time: r.next_week_release_time.slice(0, 5), // 'HH:MM'
  wellpass_restricted_release_offset_minutes: String(r.wellpass_restricted_release_offset_minutes),
  morning_lock_enabled: r.morning_lock_enabled,
  morning_cutoff_time: r.morning_cutoff_time.slice(0, 5), // 'HH:MM'
  morning_lock_time: r.morning_lock_time.slice(0, 5),     // 'HH:MM'
  morning_lock_time_by_day: Object.fromEntries(
    Object.entries(r.morning_lock_time_by_day ?? {}).map(([day, t]) => [day, t.slice(0, 5)])
  ),
  workout_reveal_minutes: String(r.workout_reveal_minutes ?? 120),
  workout_reveal_minutes_by_day: { ...(r.workout_reveal_minutes_by_day ?? {}) },
});

const parseInput = (s: string, nullable: boolean): number | null | 'invalid' => {
  if (s.trim() === '') return nullable ? null : 'invalid';
  const n = Number(s);
  if (!Number.isInteger(n) || n < 0) return 'invalid';
  if (nullable && n < 1) return 'invalid';
  return n;
};

export default function BookingRulesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<FormState | null>(null);
  const [perType, setPerType] = useState<PerTypeRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      const user = await getCurrentUser();
      if (!user || user.user_metadata?.role !== 'coach') {
        router.push('/login');
        return;
      }
      try {
        const [rulesRes, typesRes] = await Promise.all([
          authFetch('/api/admin/booking-rules'),
          authFetch('/api/admin/booking-rules/session-types'),
        ]);
        if (!rulesRes.ok) throw new Error('Failed to load rules');
        if (!typesRes.ok) throw new Error('Failed to load session types');
        const rules: BookingRules = await rulesRes.json();
        const typesJson: { types: { session_type: string; auto_lock_lead_minutes: number | null; open_to_foundations: boolean }[] } =
          await typesRes.json();
        setForm(toForm(rules));
        setPerType(
          typesJson.types.map((t) => ({
            session_type: t.session_type,
            value: t.auto_lock_lead_minutes == null ? '' : String(t.auto_lock_lead_minutes),
            open: t.open_to_foundations,
          }))
        );
      } catch (err) {
        console.error(err);
        setMessage({ kind: 'err', text: 'Failed to load booking rules.' });
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  const handleSave = async () => {
    if (!form) return;
    setMessage(null);

    const parsed = {
      ten_card_refund_hours: parseInput(form.ten_card_refund_hours, false),
      auto_lock_lead_minutes: parseInput(form.auto_lock_lead_minutes, false),
      max_bookings_per_day: parseInput(form.max_bookings_per_day, true),
      max_bookings_per_week: parseInput(form.max_bookings_per_week, true),
      advance_booking_days: parseInput(form.advance_booking_days, true),
      wellpass_restricted_release_offset_minutes: parseInput(form.wellpass_restricted_release_offset_minutes, false),
      workout_reveal_minutes: parseInput(form.workout_reveal_minutes, false),
    };

    const invalid = Object.entries(parsed).filter(([, v]) => v === 'invalid').map(([k]) => k);
    if (invalid.length > 0) {
      setMessage({ kind: 'err', text: `Invalid values: ${invalid.join(', ')}` });
      return;
    }

    const releaseDay = Number(form.next_week_release_day_of_week);
    if (!Number.isInteger(releaseDay) || releaseDay < 0 || releaseDay > 6) {
      setMessage({ kind: 'err', text: 'Release day must be 0-6 (0=Sunday).' });
      return;
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.next_week_release_time)) {
      setMessage({ kind: 'err', text: 'Release time must be HH:MM.' });
      return;
    }
    if (form.morning_lock_enabled) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.morning_cutoff_time)) {
        setMessage({ kind: 'err', text: 'Morning cutoff time must be HH:MM.' });
        return;
      }
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.morning_lock_time)) {
        setMessage({ kind: 'err', text: 'Morning lock time must be HH:MM.' });
        return;
      }
    }

    // Per-session-type: blank = null (fall back to global); otherwise non-negative integer.
    const perTypeUpdates: { session_type: string; auto_lock_lead_minutes: number | null; open_to_foundations: boolean }[] = [];
    const perTypeInvalid: string[] = [];
    for (const row of perType) {
      const v = row.value.trim();
      if (v === '') {
        perTypeUpdates.push({ session_type: row.session_type, auto_lock_lead_minutes: null, open_to_foundations: row.open });
        continue;
      }
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0) {
        perTypeInvalid.push(row.session_type);
        continue;
      }
      perTypeUpdates.push({ session_type: row.session_type, auto_lock_lead_minutes: n, open_to_foundations: row.open });
    }
    if (perTypeInvalid.length > 0) {
      setMessage({ kind: 'err', text: `Invalid per-type values: ${perTypeInvalid.join(', ')}` });
      return;
    }

    setSaving(true);
    try {
      const [globalRes, typesRes] = await Promise.all([
        authFetch('/api/admin/booking-rules', {
          method: 'PUT',
          body: JSON.stringify({
            ...parsed,
            next_week_release_day_of_week: releaseDay,
            next_week_release_time: form.next_week_release_time,
            morning_lock_enabled: form.morning_lock_enabled,
            morning_cutoff_time: form.morning_cutoff_time,
            morning_lock_time: form.morning_lock_time,
            morning_lock_time_by_day: form.morning_lock_time_by_day,
            workout_reveal_minutes_by_day: form.workout_reveal_minutes_by_day,
          }),
        }),
        authFetch('/api/admin/booking-rules/session-types', {
          method: 'PUT',
          body: JSON.stringify({ updates: perTypeUpdates }),
        }),
      ]);
      const globalData = await globalRes.json();
      if (!globalRes.ok) throw new Error(globalData?.error || 'Failed to save global rules');
      if (!typesRes.ok) {
        const errData = await typesRes.json().catch(() => ({}));
        throw new Error(errData?.error || 'Failed to save per-type rules');
      }
      setForm(toForm(globalData));
      setMessage({ kind: 'ok', text: 'Booking rules saved.' });
    } catch (err) {
      setMessage({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to save' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className='min-h-screen bg-gray-50 flex items-center justify-center'>
        <div className='text-gray-600'>Loading...</div>
      </div>
    );
  }

  if (!form) {
    return (
      <div className='min-h-screen bg-gray-50 flex items-center justify-center'>
        <div className='text-red-600'>Failed to load booking rules.</div>
      </div>
    );
  }

  const field = (
    key: { [K in keyof FormState]: FormState[K] extends string ? K : never }[keyof FormState],
    label: string,
    suffix: string,
    helper: string,
    allowBlank = false
  ) => (
    <div className='mb-5'>
      <label className='block text-sm font-medium text-gray-700 mb-1'>{label}</label>
      <div className='flex items-center gap-2'>
        <input
          type='number'
          min={allowBlank ? 1 : 0}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          placeholder={allowBlank ? 'blank = unlimited' : ''}
          className='w-40 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#178da6]'
        />
        <span className='text-sm text-gray-500'>{suffix}</span>
      </div>
      <p className='text-xs text-gray-500 mt-1'>{helper}</p>
    </div>
  );

  return (
    <div className='min-h-screen bg-gray-50'>
      <div className='max-w-2xl mx-auto p-6'>
        <div className='mb-6'>
          <Link
            href='/coach/admin'
            className='inline-flex items-center gap-2 text-[#178da6] hover:text-[#14758c] mb-4'
          >
            <ArrowLeft size={20} />
            Back to Admin
          </Link>
          <h1 className='text-3xl font-bold text-gray-900 flex items-center gap-3'>
            <Settings size={28} />
            Booking Rules
          </h1>
          <p className='text-gray-600 mt-2'>
            Configure limits for athlete bookings. Leave fields blank (where allowed) to remove the limit.
          </p>
        </div>

        <div className='bg-white rounded-lg shadow-md p-6'>
          {field(
            'ten_card_refund_hours',
            '10-card refund window',
            'hours before class',
            'Cancellations earlier than this refund a 10-card session. Later cancellations forfeit the session.'
          )}
          {field(
            'auto_lock_lead_minutes',
            'Auto-lock lead time (default)',
            'minutes before class start',
            'Used when no per-workout-type override is set below. 0 = locks at class start.'
          )}

          <details className='mb-5 border-t pt-5'>
            <summary className={SUMMARY_CLASS}>
              Auto-lock lead time by session type
              {setCount(perType.filter((r) => r.value.trim() !== '').length)}
            </summary>
            <p className='text-xs text-gray-500 mt-2 mb-3'>
              Override the default for specific session types (WOD, Foundations, Kids & Teens, etc.). Leave blank to use the default above.
            </p>
            {perType.length === 0 ? (
              <p className='text-sm text-gray-500'>No session types defined.</p>
            ) : (
              <div className='space-y-2'>
                {perType.map((row, idx) => (
                  <div key={row.session_type} className='flex items-center gap-2'>
                    <span className='w-56 text-sm text-gray-700'>{row.session_type}</span>
                    <input
                      type='number'
                      min={0}
                      value={row.value}
                      onChange={(e) => {
                        const next = [...perType];
                        next[idx] = { ...row, value: e.target.value };
                        setPerType(next);
                      }}
                      placeholder='uses default'
                      className='w-40 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#178da6]'
                    />
                    <span className='text-sm text-gray-500'>minutes before start</span>
                  </div>
                ))}
              </div>
            )}
          </details>

          <details className='mb-5 border-t pt-5'>
            <summary className={SUMMARY_CLASS}>
              Open for Foundations athletes
              {setCount(perType.filter((r) => r.open).length)}
            </summary>
            <p className='text-xs text-gray-500 mt-2 mb-3'>
              Athletes not yet cleared for all classes (Members page) can only book the ticked session types. Types with &quot;Foundations&quot; in the name are always open. Coaches can still book anyone into any class.
            </p>
            <div className='space-y-1'>
              {perType.map((row, idx) => {
                const alwaysOpen = row.session_type.toLowerCase().includes('foundations');
                // S443: Open Gym is allowed per athlete on the Members page, not here.
                const openGym = isOpenGymType(row.session_type);
                return (
                  <label key={row.session_type} className='flex items-center gap-2 text-sm text-gray-700'>
                    <input
                      type='checkbox'
                      checked={!openGym && (alwaysOpen || row.open)}
                      disabled={alwaysOpen || openGym}
                      onChange={(e) => {
                        const next = [...perType];
                        next[idx] = { ...row, open: e.target.checked };
                        setPerType(next);
                      }}
                    />
                    {row.session_type}
                    {openGym && <span className='text-xs text-gray-500'>— per athlete: &quot;Allow Open Gym&quot; on the Members page</span>}
                  </label>
                );
              })}
            </div>
          </details>

          <div className='mb-5 border-t pt-5'>
            <label className='flex items-center gap-2 text-sm font-medium text-gray-700 mb-1 cursor-pointer'>
              <input
                type='checkbox'
                checked={form.morning_lock_enabled}
                onChange={(e) => setForm({ ...form, morning_lock_enabled: e.target.checked })}
                className='cursor-pointer'
              />
              Lock morning sessions the evening before
            </label>
            <p className='text-xs text-gray-500 mb-3'>
              When on, any session starting before the cutoff time counts as a “morning” session
              and stops taking bookings at the lock time on the previous day — regardless of its
              session type. Evening sessions are unaffected. This overrides the lead-time settings
              above for morning sessions when it closes booking earlier.
            </p>
            <div className={`space-y-2 ${form.morning_lock_enabled ? '' : 'opacity-50 pointer-events-none'}`}>
              <div className='flex items-center gap-2'>
                <span className='w-56 text-sm text-gray-700'>Morning cutoff (before)</span>
                <input
                  type='time'
                  value={form.morning_cutoff_time}
                  onChange={(e) => setForm({ ...form, morning_cutoff_time: e.target.value })}
                  className='w-32 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#178da6]'
                />
                <span className='text-sm text-gray-500'>sessions starting before this are “morning”</span>
              </div>
              <div className='flex items-center gap-2'>
                <span className='w-56 text-sm text-gray-700'>Lock at (previous evening)</span>
                <input
                  type='time'
                  value={form.morning_lock_time}
                  onChange={(e) => setForm({ ...form, morning_lock_time: e.target.value })}
                  className='w-32 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#178da6]'
                />
                <span className='text-sm text-gray-500'>booking closes at this time the day before</span>
              </div>

              <details className='pt-3'>
                <summary className={SUMMARY_CLASS}>
                  Exceptions by evening
                  {setCount(Object.keys(form.morning_lock_time_by_day).length)}
                </summary>
                <p className='text-xs text-gray-500 mt-2 mb-2'>
                  Pick a different lock time for a particular evening, e.g. Sunday 20:00 when the
                  weekly schedule is released. &ldquo;Default&rdquo; follows the lock time above.
                </p>
                <div className='space-y-1.5'>
                  {EVENING_ORDER.map((dow) => {
                    const key = String(dow);
                    const value = form.morning_lock_time_by_day[key] ?? '';
                    const options = value && !LOCK_TIME_OPTIONS.includes(value)
                      ? [...LOCK_TIME_OPTIONS, value].sort()
                      : LOCK_TIME_OPTIONS;
                    return (
                      <div key={dow} className='flex flex-wrap items-center gap-2'>
                        <span className='w-56 text-sm text-gray-700'>
                          {DAY_LABELS[dow]} evening
                          <span className='text-gray-400'> → {DAY_LABELS[(dow + 1) % 7]} mornings</span>
                        </span>
                        <select
                          value={value}
                          onChange={(e) => {
                            const next = { ...form.morning_lock_time_by_day };
                            if (e.target.value === '') delete next[key];
                            else next[key] = e.target.value;
                            setForm({ ...form, morning_lock_time_by_day: next });
                          }}
                          className={`w-44 px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-[#178da6] ${
                            value ? 'border-[#178da6] text-[#178da6] font-medium' : 'border-gray-300 text-gray-500'
                          }`}
                        >
                          <option value=''>Default ({form.morning_lock_time || '—'})</option>
                          {options.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </details>
            </div>
          </div>

          <div className='mb-5 border-t pt-5'>
            <label className='block text-sm font-medium text-gray-700 mb-1'>
              Show workout to booked athletes
            </label>
            <p className='text-xs text-gray-500 mb-3'>
              Athletes who booked a class see its published workout (Workouts tab, Logbook and
              Leaderboard) this long before the class starts. Until then it stays hidden.
            </p>
            <div className='flex items-center gap-2'>
              <input
                type='number'
                min={0}
                value={form.workout_reveal_minutes}
                onChange={(e) => setForm({ ...form, workout_reveal_minutes: e.target.value })}
                className='w-40 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#178da6]'
              />
              <span className='text-sm text-gray-500'>minutes before class (120 = 2 hours)</span>
            </div>

            <details className='pt-3'>
              <summary className={SUMMARY_CLASS}>
                Exceptions by day
                {setCount(Object.keys(form.workout_reveal_minutes_by_day).length)}
              </summary>
              <p className='text-xs text-gray-500 mt-2 mb-2'>
                Pick a different time for classes on a particular day. &ldquo;Default&rdquo;
                follows the setting above.
              </p>
              <div className='space-y-1.5'>
                {EVENING_ORDER.map((dow) => {
                  const key = String(dow);
                  const value = form.workout_reveal_minutes_by_day[key];
                  const options = value !== undefined && !REVEAL_OPTIONS.includes(value)
                    ? [...REVEAL_OPTIONS, value].sort((a, b) => a - b)
                    : REVEAL_OPTIONS;
                  const defaultMins = Number(form.workout_reveal_minutes);
                  return (
                    <div key={dow} className='flex flex-wrap items-center gap-2'>
                      <span className='w-56 text-sm text-gray-700'>{DAY_LABELS[dow]} classes</span>
                      <select
                        value={value === undefined ? '' : String(value)}
                        onChange={(e) => {
                          const next = { ...form.workout_reveal_minutes_by_day };
                          if (e.target.value === '') delete next[key];
                          else next[key] = Number(e.target.value);
                          setForm({ ...form, workout_reveal_minutes_by_day: next });
                        }}
                        className={`w-52 px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-[#178da6] ${
                          value !== undefined ? 'border-[#178da6] text-[#178da6] font-medium' : 'border-gray-300 text-gray-500'
                        }`}
                      >
                        <option value=''>
                          Default ({Number.isInteger(defaultMins) && defaultMins >= 0 ? formatRevealMinutes(defaultMins) : '—'})
                        </option>
                        {options.map((m) => (
                          <option key={m} value={m}>{formatRevealMinutes(m)}</option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </details>
          </div>

          {field(
            'max_bookings_per_day',
            'Max bookings per athlete per day',
            'bookings/day',
            'Blank = unlimited. Counts confirmed + waitlisted bookings on a given date.',
            true
          )}
          {field(
            'max_bookings_per_week',
            'Max bookings per athlete per week',
            'bookings/week',
            'Blank = unlimited. Week runs Monday–Sunday based on the session date.',
            true
          )}
          {field(
            'advance_booking_days',
            'Advance booking horizon',
            'days ahead',
            'Blank = unlimited. Athletes can only book sessions up to this many days in the future.',
            true
          )}

          <div className='mb-5 border-t pt-5'>
            <label className='block text-sm font-medium text-gray-700 mb-1'>
              Next-week release time (priority tier)
            </label>
            <p className='text-xs text-gray-500 mb-3'>
              Athletes only see this week&apos;s sessions until this moment, then next week opens
              for the priority tier (members, app subscribers, compliant Wellpass).
              Lets you program/publish ahead without athletes seeing it. Default: Sunday 14:00.
            </p>
            <div className='flex items-center gap-2'>
              <select
                value={form.next_week_release_day_of_week}
                onChange={(e) => setForm({ ...form, next_week_release_day_of_week: e.target.value })}
                className='px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#178da6]'
              >
                {DAY_LABELS.map((label, idx) => (
                  <option key={idx} value={idx}>{label}</option>
                ))}
              </select>
              <input
                type='time'
                value={form.next_week_release_time}
                onChange={(e) => setForm({ ...form, next_week_release_time: e.target.value })}
                className='w-32 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#178da6]'
              />
            </div>
          </div>

          {/* S436: plain-language summary of the 10-card blocks in /api/bookings/create. Keep in sync with that route. */}
          <details className='mb-5 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-gray-700'>
            <summary className='cursor-pointer font-medium text-gray-800'>
              10-card: who gets blocked from booking, and when
            </summary>
            <div className='mt-3 space-y-3'>
              <p>
                <strong>Who:</strong> athletes whose <em>Pay with</em> is 10-card. A kid who shares a
                parent&apos;s card books against the parent&apos;s card.
              </p>
              <p>
                <strong>Sessions left</strong> = Total Sessions − Sessions Used − open waitlist spots
                (today or later) of everyone on that card. A waitlist spot counts because it debits the
                card when the athlete moves up.
              </p>
              <div>
                <strong>The rules (checked in this order when the athlete taps Book or Waitlist):</strong>
                <ol className='list-decimal pl-5 mt-1 space-y-1'>
                  <li>
                    <strong>Expired more than 1 month ago</strong> → blocked:{' '}
                    <em>
                      &quot;Deine 10er-Karte ist seit über einem Monat abgelaufen. Bitte kaufe eine neue
                      10er-Karte in der App oder melde dich bei uns.&quot;
                    </em>
                    <br />
                    Up to 1 month after the expiry date they can still book; the booking message then
                    ends with:{' '}
                    <em>&quot;⚠️ Deine 10er-Karte ist am 01.12.2026 abgelaufen – bitte kaufe bald eine neue.&quot;</em>{' '}
                    (their expiry date).
                  </li>
                  <li>
                    <strong>Already 1 over</strong> (sessions left below 0) → blocked, any day:{' '}
                    <em>
                      &quot;Deine 10er-Karte ist bereits um 1 Session überzogen. Bitte kaufe eine neue
                      10er-Karte in der App – oder sprich mit Chris oder Mimi.&quot;
                    </em>
                    <br />
                    If they are only over because of an open waitlist spot:{' '}
                    <em>
                      &quot;Deine 10er-Karte ist voll und dein Wartelistenplatz zählt schon als Session
                      über dem Limit. Bitte kaufe eine neue 10er-Karte in der App – oder sprich mit Chris
                      oder Mimi.&quot;
                    </em>
                  </li>
                  <li>
                    <strong>
                      Card full on release day ({DAY_LABELS[Number(form.next_week_release_day_of_week)] ?? '?'}),
                      from {form.next_week_release_time || '?'} to midnight
                    </strong>{' '}
                    (sessions left 0 or below) → blocked, for any class, this week or next. The
                    &quot;one over&quot; allowance does not apply in this window:{' '}
                    <em>
                      &quot;Deine 10er-Karte ist voll. Bitte kaufe eine neue 10er-Karte in der App – oder
                      sprich mit Chris oder Mimi.&quot;
                    </em>
                  </li>
                  <li>
                    <strong>Card full at any other time</strong> → they may book <em>one</em> more
                    session (the card goes to 1 over), then rule 2 blocks them. That booking goes
                    through with:{' '}
                    <em>
                      &quot;⚠️ Session gebucht – deine 10er-Karte ist jetzt um 1 Session überzogen. Bitte
                      kaufe eine neue 10er-Karte in der App – oder sprich mit Chris oder Mimi.&quot;
                    </em>
                  </li>
                </ol>
              </div>
              <p>
                <strong>Warning on the last session of the card</strong> (booking goes through):{' '}
                <em>
                  &quot;🎫 Session gebucht – das war die letzte Session auf deiner 10er-Karte! Weitere
                  Buchungen sind erst mit einer neuen 10er-Karte möglich.&quot;
                </em>
              </p>
              <p>No notification is sent to coaches.</p>
              <p>
                <strong>How they get unblocked:</strong> buy a new 10-card in the app (Payment tab), or
                you take cash and use <em>Close &amp; Issue New</em> on their card.
              </p>
              <p>
                <strong>Coaches are never blocked:</strong> bookings you add (Session Management, Add
                Member Manually) skip all of these rules.
              </p>
            </div>
          </details>

          <div className='mb-5'>
            <label className='block text-sm font-medium text-gray-700 mb-1'>
              Wellpass restricted-tier offset
            </label>
            <p className='text-xs text-gray-500 mb-3'>
              How much LATER the restricted tier opens compared to the priority tier above.
              Restricted tier = Wellpass members whose household fell below the weekly check-in
              minimum. Set to 0 to disable tiering (everyone opens at the same time).
              Examples: 60 = +1 hour, 120 = +2 hours.
            </p>
            <div className='flex items-center gap-2'>
              <input
                type='number'
                min={0}
                value={form.wellpass_restricted_release_offset_minutes}
                onChange={(e) => setForm({ ...form, wellpass_restricted_release_offset_minutes: e.target.value })}
                className='w-40 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#178da6]'
              />
              <span className='text-sm text-gray-500'>minutes after priority opens</span>
            </div>
          </div>

          {/* S436: plain-language summary of Wellpass blocking — lib/coach/wellpassScoring.ts
              (suggestion rules), /api/bookings/create (enforcement). Keep in sync. */}
          <details className='mb-5 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-gray-700'>
            <summary className='cursor-pointer font-medium text-gray-800'>
              Wellpass: who gets blocked from booking, and when
            </summary>
            <div className='mt-3 space-y-3'>
              <p>
                <strong>Nobody is blocked automatically.</strong> The Sunday Excel sync only{' '}
                <em>suggests</em> households (amber <em>review</em> on Members → Wellpass). A block
                happens only when you set the household to <em>blocked</em> (or click Block on one
                member). A re-sync never blocks or unblocks anyone.
              </p>
              <p>
                <strong>Who is checked:</strong> tracked Wellpass households with at least one linked
                member. <em>Min</em> = that household&apos;s weekly minimum check-ins. Logins come from
                the Excel; attendances = confirmed app bookings of every linked member.
              </p>
              <div>
                <strong>The sync suggests a block when any of these fails:</strong>
                <ol className='list-decimal pl-5 mt-1 space-y-1'>
                  <li>
                    <strong>Last 4 weeks:</strong> Wellpass logins below 3 × Min (one short week is
                    allowed).
                  </li>
                  <li>
                    <strong>Last 12 weeks:</strong> logins below 9 × Min (three short weeks allowed).
                  </li>
                  <li>
                    <strong>Shared households only (2+ linked members), last 13 weeks:</strong> logins
                    ÷ attendances below 1.5.
                  </li>
                </ol>
                <p className='mt-1'>
                  Each rule waits until the household has that many weeks on record, so new
                  households can&apos;t be flagged straight away.
                </p>
              </div>
              <p>
                <strong>Never suggested:</strong> paused households, and exempt ones — with
                Exemption on <em>Auto</em>, a household is exempt when any linked member pays for the
                Athlete App; <em>Always exempt</em> / <em>Always enforce</em> override that.
              </p>
              <div>
                <strong>What a block does</strong> (per member, all marked members of the household):
                <ol className='list-decimal pl-5 mt-1 space-y-1'>
                  <li>
                    Next week opens{' '}
                    <strong>
                      {Number(form.wellpass_restricted_release_offset_minutes) || 0} minutes later
                    </strong>{' '}
                    than for everyone else (the offset above; 0 = no delay).
                  </li>
                  <li>
                    On release day ({DAY_LABELS[Number(form.next_week_release_day_of_week)] ?? '?'})
                    they can make only <strong>one</strong> confirmed booking. From the next day they
                    book the rest of the week normally.
                  </li>
                </ol>
                <p className='mt-1'>
                  Pausing a household lifts the one-booking limit but not the later opening — set it to{' '}
                  <em>ok</em> to lift both.
                </p>
              </div>
              <div>
                <strong>What the athlete sees</strong> (no notification is sent):
                <ul className='list-disc pl-5 mt-1 space-y-1'>
                  <li>
                    Before their later opening time, the same countdown banner as everyone else, just
                    counting to their time: <em>&quot;Buchungen für nächste Woche öffnen in 1 Std. 30
                    Min.&quot;</em> It doesn&apos;t say why.
                  </li>
                  <li>
                    A second booking on release day is refused with:{' '}
                    <em>
                      &quot;Heute ist nur eine Buchung möglich. Ab morgen kannst du den Rest der Woche
                      buchen. Sprich mit Chris oder Mimi, wenn du Fragen hast.&quot;
                    </em>{' '}
                    Deliberately gives no reason and never mentions Wellpass.
                  </li>
                </ul>
              </div>
              <p>
                <strong>How they get unblocked:</strong> only by you — set the household to{' '}
                <em>ok</em>/<em>review</em>, click Unblock on the member, or use <em>Unblock all</em>.
                Coach-added bookings skip all of this.
              </p>
            </div>
          </details>

          {message && (
            <div
              className={`mb-4 px-4 py-2 rounded text-sm ${
                message.kind === 'ok'
                  ? 'bg-green-50 text-green-700 border border-green-200'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              {message.text}
            </div>
          )}

          <button
            onClick={handleSave}
            disabled={saving}
            className='inline-flex items-center gap-2 bg-[#178da6] text-white px-4 py-2 rounded-md hover:bg-[#14758c] disabled:opacity-50'
          >
            <Save size={18} />
            {saving ? 'Saving...' : 'Save Rules'}
          </button>
        </div>
      </div>
    </div>
  );
}
