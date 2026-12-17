'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { UserPlus, ArrowLeft, BarChart2, Bell, KeyRound, Settings, ChevronLeft, ChevronRight, ChevronDown, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { authFetch } from '@/lib/auth-fetch';
import { NotificationPrompt } from '@/components/ui/NotificationPrompt';
import MembershipsTab from '@/components/coach/admin/MembershipsTab';
import { confirm } from '@/lib/confirm';
import { toast } from 'sonner';


interface IncidentStat {
  memberId: string;
  name: string;
  lateCancel: number;
  noShow: number;
  total: number;
}

interface TrialVisit {
  date: string;
  time: string;
  type: string;
  linkedTo: string | null;
}

// Trial visit pill colour by session type — kids classes / Foundations stand out.
function trialVisitClass(type: string): string {
  if (/kids|turnen|diapers/i.test(type)) return 'bg-pink-100 text-pink-900 border-pink-200';
  if (/foundations/i.test(type)) return 'bg-sky-100 text-sky-900 border-sky-200';
  return 'bg-gray-100 text-gray-700 border-gray-200';
}

interface AttendedStat {
  memberId: string;
  name: string;
  count: number;
}

type AttendedFilter = '30d' | '90d' | '6m' | '12m' | 'all';
type ActiveTab = 'attended' | 'incidents' | 'memberships';
type ClassFilter = 'all' | 'adults' | 'kids';

interface MemberInfo {
  id: string;
  name: string;
  account_type: 'primary' | 'family_member' | null;
  primary_member_id: string | null;
  class_types: string[] | null;
  date_of_birth: string | null;
}

const FILTER_OPTIONS: { label: string; value: AttendedFilter }[] = [
  { label: '30d', value: '30d' },
  { label: '90d', value: '90d' },
  { label: '6m', value: '6m' },
  { label: '12m', value: '12m' },
  { label: 'All-time', value: 'all' },
];

const CLASS_FILTER_OPTIONS: { label: string; value: ClassFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Adults', value: 'adults' },
  { label: 'Kids', value: 'kids' },
];

function ageFromDob(dob: string | null): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

// Kid signals (any one is sufficient):
//  1. account_type = 'family_member' (registered by a parent)
//  2. class_types includes 'cfk' or 'cft' (kids/teens classes)
//  3. date_of_birth makes them under 18 (catches self-registered teens)
function isKidMember(m: MemberInfo | undefined): boolean {
  if (!m) return false;
  if (m.account_type === 'family_member') return true;
  if ((m.class_types || []).some(c => c === 'cfk' || c === 'cft')) return true;
  const age = ageFromDob(m.date_of_birth);
  if (age !== null && age < 18) return true;
  return false;
}

function passesClassFilter(m: MemberInfo | undefined, f: ClassFilter): boolean {
  if (f === 'all') return true;
  if (f === 'kids') return isKidMember(m);
  return !isKidMember(m);
}

function getFilterDate(filter: AttendedFilter): string | null {
  if (filter === 'all') return null;
  const now = new Date();
  if (filter === '30d') now.setDate(now.getDate() - 30);
  else if (filter === '90d') now.setDate(now.getDate() - 90);
  else if (filter === '6m') now.setMonth(now.getMonth() - 6);
  else if (filter === '12m') now.setFullYear(now.getFullYear() - 1);
  return now.toISOString().split('T')[0];
}

// Days-back values for the attendance RPC (matches the same lookback windows as getFilterDate).
function getFilterDaysBack(filter: AttendedFilter): number {
  if (filter === '30d') return 30;
  if (filter === '90d') return 90;
  if (filter === '6m') return 183;
  if (filter === '12m') return 365;
  return 36500; // 'all'
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// First and last calendar day of a given (year, monthIndex 0-11) as ISO date strings.
function getMonthRange(year: number, month: number): { start: string; end: string } {
  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 0); // day 0 of next month = last day of this month
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(start), end: fmt(end) };
}

export default function AdminToolsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('attended');

  // Adults/Kids/All filter — scopes both Attended and Incidents tabs
  const [classFilter, setClassFilter] = useState<ClassFilter>('all');
  // Member lookup map (id → name/account_type/primary_member_id/class_types) used by both tabs
  const [memberById, setMemberById] = useState<Map<string, MemberInfo>>(new Map());

  // Incidents tab
  const [allIncidents, setAllIncidents] = useState<{ bookingId: string; memberId: string; name: string; status: string; date: string }[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [incidentFilter, setIncidentFilter] = useState<AttendedFilter>('all');
  const [incidentSort, setIncidentSort] = useState<{ col: keyof IncidentStat; dir: 'asc' | 'desc' }>({ col: 'total', dir: 'desc' });
  const [expandedIncidentMember, setExpandedIncidentMember] = useState<string | null>(null);

  // Attended tab — derived from the same RPC the Workouts page uses (bookings + linked scores + whiteboard text mentions, deduped per session)
  const [attendedRanking, setAttendedRanking] = useState<AttendedStat[]>([]);
  const [attendedLoading, setAttendedLoading] = useState(false);
  const [attendedFilter, setAttendedFilter] = useState<AttendedFilter>('all');
  // Calendar-month override: when set, replaces the rolling-window pill choice
  const [selectedMonth, setSelectedMonth] = useState<{ year: number; month: number } | null>(null);
  const [monthYear, setMonthYear] = useState<number>(new Date().getFullYear());
  // Name search — filters the displayed ranking (does not refetch)
  const [nameQuery, setNameQuery] = useState<string>('');
  // Trial athletes — pulled from weekly_sessions.trial_names, respects the same date filter.
  // `linkedTo` = member(s) this trial was linked to in Session Management.
  const [trialStats, setTrialStats] = useState<{ name: string; count: number; dates: string[]; visits: TrialVisit[]; linkedTo: string[] }[]>([]);
  const [trialPanelExpanded, setTrialPanelExpanded] = useState(false);
  const [trialSort, setTrialSort] = useState<'recent' | 'count'>('recent');

  // Drop-ins — pulled from weekly_sessions.drop_in_names, respects the same date filter.
  // One-time visitors (no login), counted for yearly stats.
  const [dropInStats, setDropInStats] = useState<{ name: string; count: number; dates: string[] }[]>([]);
  const [dropInPanelExpanded, setDropInPanelExpanded] = useState(false);

  useEffect(() => {
    const checkAuth = async () => {
      const user = await getCurrentUser();
      if (!user) { router.push('/login'); return; }
      if (user.user_metadata?.role !== 'coach') { router.push('/login'); return; }
      setLoading(false);
      fetchAllMembers();
      fetchIncidentStats();
    };
    checkAuth();
  }, [router]);

  // Refetch attended stats whenever the filter, selected month, or class filter changes.
  // Wait for the member map so we can scope by Adults/Kids before hitting the RPC.
  useEffect(() => {
    if (loading || memberById.size === 0) return;
    fetchAttendedStats(attendedFilter, selectedMonth, classFilter);
    fetchTrialStats(attendedFilter, selectedMonth);
    fetchDropInStats(attendedFilter, selectedMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, attendedFilter, selectedMonth, classFilter, memberById]);

  // One-shot member fetch — populates memberById used by both tabs for filtering + guardian roll-up
  const fetchAllMembers = async () => {
    const { data, error } = await supabase
      .from('members')
      .select('id, name, display_name, account_type, primary_member_id, class_types, date_of_birth');
    if (error) { console.error('Error fetching members:', error); return; }
    const map = new Map<string, MemberInfo>();
    for (const m of (data || []) as Array<{
      id: string;
      name: string | null;
      display_name: string | null;
      account_type: string | null;
      primary_member_id: string | null;
      class_types: string[] | null;
      date_of_birth: string | null;
    }>) {
      map.set(m.id, {
        id: m.id,
        name: m.display_name || m.name || 'Unknown',
        account_type: (m.account_type === 'primary' || m.account_type === 'family_member') ? m.account_type : null,
        primary_member_id: m.primary_member_id,
        class_types: m.class_types,
        date_of_birth: m.date_of_birth,
      });
    }
    setMemberById(map);
  };

  const fetchIncidentStats = async () => {
    setIncidentsLoading(true);
    try {
      // Paginated — PostgREST caps a single response at 1000 rows and silently
      // truncates. Incidents accumulate forever; this will eventually exceed 1000
      // even on a modest-sized gym.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any[] = [];
      const PAGE = 1000;
      for (let from = 0; ; from += PAGE) {
        const { data: page, error } = await supabase
          .from('bookings')
          .select('id, member_id, status, members(name, display_name), weekly_sessions!inner(date)')
          .in('status', ['late_cancel', 'no_show'])
          .range(from, from + PAGE - 1);
        if (error) throw error;
        if (!page || page.length === 0) break;
        data.push(...page);
        if (page.length < PAGE) break;
      }

      const rows = (data || []).map((b) => {
        const m = b.members as unknown as { name: string | null; display_name: string | null } | null;
        return {
          bookingId: b.id as string,
          memberId: b.member_id,
          name: m?.name || m?.display_name || 'Unknown',
          status: b.status,
          date: (b.weekly_sessions as unknown as { date: string } | null)?.date || '',
        };
      });
      setAllIncidents(rows);
    } catch (err) {
      console.error('Error fetching incident stats:', err);
    } finally {
      setIncidentsLoading(false);
    }
  };

  const handleDeleteIncident = async (bookingId: string, name: string, status: string, date: string) => {
    const statusLabel = status === 'late_cancel' ? 'Late Cancel' : 'No-Show';
    const ok = await confirm({
      title: 'Delete Incident',
      message: `Permanently delete the ${statusLabel} record for ${name} on ${date}? This removes the booking row from the database and clears any scores entered for ${name} on this class.`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      const res = await authFetch('/api/coach/delete-incident', {
        method: 'POST',
        body: JSON.stringify({ bookingId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Failed to delete incident');
      }
      toast.success('Incident deleted');
      setAllIncidents(prev => prev.filter(r => r.bookingId !== bookingId));
    } catch (err) {
      console.error('Error deleting incident:', err);
      toast.error('Failed to delete incident');
    }
  };

  // Strip a trial name from every weekly_sessions.trial_names array that contains it.
  // Use case: long-time member accidentally tagged as trial, or trial cleanup after registration.
  // Pulls all rows containing the name, filters it out, then PATCHes each row's array.
  const handleDeleteTrial = async (name: string, totalCount: number) => {
    const ok = await confirm({
      title: 'Remove Trial Athlete',
      message: `Remove "${name}" from the Trial Athletes list? This strips the name from ${totalCount} session${totalCount === 1 ? '' : 's'}. Member bookings (if any) are unaffected.`,
      confirmText: 'Remove',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      const { data: rows, error: fetchErr } = await supabase
        .from('weekly_sessions')
        .select('id, trial_names')
        .contains('trial_names', [name]);
      if (fetchErr) throw fetchErr;

      const updates = (rows || []).map(r => {
        const filtered = ((r.trial_names as string[] | null) || []).filter(
          n => n.trim().toLowerCase() !== name.trim().toLowerCase()
        );
        return supabase
          .from('weekly_sessions')
          .update({ trial_names: filtered.length > 0 ? filtered : null })
          .eq('id', r.id);
      });
      const results = await Promise.all(updates);
      const firstError = results.find(r => r.error)?.error;
      if (firstError) throw firstError;

      toast.success(`Removed "${name}" from trial list`);
      setTrialStats(prev => prev.filter(t => t.name !== name));
    } catch (err) {
      console.error('Trial delete error:', err);
      toast.error('Failed to remove trial athlete');
    }
  };

  // Strip a drop-in name from every weekly_sessions.drop_in_names array that contains it.
  const handleDeleteDropIn = async (name: string, totalCount: number) => {
    const ok = await confirm({
      title: 'Remove Drop-in',
      message: `Remove "${name}" from the Drop-ins list? This strips the name from ${totalCount} session${totalCount === 1 ? '' : 's'}.`,
      confirmText: 'Remove',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      const { data: rows, error: fetchErr } = await supabase
        .from('weekly_sessions')
        .select('id, drop_in_names')
        .contains('drop_in_names', [name]);
      if (fetchErr) throw fetchErr;

      const updates = (rows || []).map(r => {
        const filtered = ((r.drop_in_names as string[] | null) || []).filter(
          n => n.trim().toLowerCase() !== name.trim().toLowerCase()
        );
        return supabase
          .from('weekly_sessions')
          .update({ drop_in_names: filtered.length > 0 ? filtered : null })
          .eq('id', r.id);
      });
      const results = await Promise.all(updates);
      const firstError = results.find(r => r.error)?.error;
      if (firstError) throw firstError;

      toast.success(`Removed "${name}" from drop-in list`);
      setDropInStats(prev => prev.filter(t => t.name !== name));
    } catch (err) {
      console.error('Drop-in delete error:', err);
      toast.error('Failed to remove drop-in');
    }
  };

  const fetchDropInStats = async (filter: AttendedFilter, month: { year: number; month: number } | null) => {
    try {
      let startDate: string;
      let endDate: string;
      if (month) {
        const range = getMonthRange(month.year, month.month);
        startDate = range.start;
        endDate = range.end;
      } else {
        const days = getFilterDaysBack(filter);
        const start = new Date();
        start.setDate(start.getDate() - days);
        startDate = start.toISOString().slice(0, 10);
        endDate = new Date().toISOString().slice(0, 10);
      }

      const { data, error } = await supabase
        .from('weekly_sessions')
        .select('date, drop_in_names')
        .gte('date', startDate)
        .lte('date', endDate)
        .not('drop_in_names', 'is', null);
      if (error) throw error;

      const byName = new Map<string, { name: string; count: number; dates: Set<string> }>();
      for (const row of (data || []) as { date: string; drop_in_names: string[] | null }[]) {
        for (const name of row.drop_in_names || []) {
          const key = name.trim();
          if (!key) continue;
          if (!byName.has(key)) byName.set(key, { name: key, count: 0, dates: new Set() });
          const entry = byName.get(key)!;
          entry.count++;
          entry.dates.add(row.date);
        }
      }
      const arr = Array.from(byName.values())
        .map(e => ({ name: e.name, count: e.count, dates: Array.from(e.dates).sort() }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      setDropInStats(arr);
    } catch (err) {
      console.error('Error fetching drop-in stats:', err);
    }
  };

  const fetchAttendedStats = async (filter: AttendedFilter, month: { year: number; month: number } | null, classF: ClassFilter) => {
    setAttendedLoading(true);
    try {
      // Use the shared memberById map; filter by Adults/Kids before hitting the RPC so results are pre-scoped
      const scopedMembers = Array.from(memberById.values()).filter(m => passesClassFilter(m, classF));
      const memberIds = scopedMembers.map(m => m.id);
      const nameById = new Map<string, string>(scopedMembers.map(m => [m.id, m.name]));

      // Calendar-month override → pass start/end. Otherwise use rolling window via days_back.
      const rpcArgs: Record<string, unknown> = { p_member_ids: memberIds };
      if (month) {
        const range = getMonthRange(month.year, month.month);
        rpcArgs.p_start_date = range.start;
        rpcArgs.p_end_date = range.end;
      } else {
        rpcArgs.p_days_back = getFilterDaysBack(filter);
      }

      // Use the same RPC the Workouts page uses: bookings + linked scores + whiteboard text mentions, deduped per session
      const { data: attendance, error: rpcError } = await supabase.rpc(
        'get_all_members_attendance',
        rpcArgs
      );
      if (rpcError) throw rpcError;

      const ranking: AttendedStat[] = (attendance || [])
        .map((row: { member_id: string; attendance_count: number }) => ({
          memberId: row.member_id,
          name: nameById.get(row.member_id) || 'Unknown',
          count: Number(row.attendance_count),
        }))
        .filter((s: AttendedStat) => s.count > 0)
        .sort((a: AttendedStat, b: AttendedStat) => b.count - a.count);

      setAttendedRanking(ranking);
    } catch (err) {
      console.error('Error fetching attended stats:', err);
    } finally {
      setAttendedLoading(false);
    }
  };

  const fetchTrialStats = async (filter: AttendedFilter, month: { year: number; month: number } | null) => {
    try {
      // Date window mirrors the attendance fetcher
      let startDate: string;
      let endDate: string;
      if (month) {
        const range = getMonthRange(month.year, month.month);
        startDate = range.start;
        endDate = range.end;
      } else {
        const days = getFilterDaysBack(filter);
        const start = new Date();
        start.setDate(start.getDate() - days);
        startDate = start.toISOString().slice(0, 10);
        endDate = new Date().toISOString().slice(0, 10);
      }

      const { data, error } = await supabase
        .from('weekly_sessions')
        .select('id, date, time, workout_type, trial_names')
        .gte('date', startDate)
        .lte('date', endDate)
        .not('trial_names', 'is', null);
      if (error) throw error;

      // "Linked" = the trial was linked to a member in Session Management, which
      // leaves a booking with linked_trial_name on that session (S444). Before,
      // a green "Registered" chip came from a name match against members, which
      // missed renamed links and lit up for unrelated members with the same name.
      const linkedBySessionName = new Map<string, string>(); // `${sessionId}|${lowerName}` → member name
      for (let from = 0; ; from += 1000) {
        const { data: links, error: linkErr } = await supabase
          .from('bookings')
          .select('session_id, linked_trial_name, members(name, display_name)')
          .not('linked_trial_name', 'is', null)
          .not('status', 'in', '(cancelled,coach_cancelled)') // unlinked / relinked under another name
          .range(from, from + 999);
        if (linkErr) throw linkErr;
        for (const l of (links || []) as unknown as { session_id: string; linked_trial_name: string; members: { name: string | null; display_name: string | null } | { name: string | null; display_name: string | null }[] | null }[]) {
          const m = Array.isArray(l.members) ? l.members[0] : l.members;
          linkedBySessionName.set(
            `${l.session_id}|${l.linked_trial_name.trim().toLowerCase()}`,
            m?.display_name || m?.name || 'member'
          );
        }
        if (!links || links.length < 1000) break;
      }

      const byName = new Map<string, { name: string; count: number; dates: Set<string>; visits: TrialVisit[] }>();
      for (const row of (data || []) as { id: string; date: string; time: string | null; workout_type: string | null; trial_names: string[] | null }[]) {
        for (const name of row.trial_names || []) {
          const key = name.trim();
          if (!key) continue;
          if (!byName.has(key)) byName.set(key, { name: key, count: 0, dates: new Set(), visits: [] });
          const entry = byName.get(key)!;
          entry.count++;
          entry.dates.add(row.date);
          entry.visits.push({
            date: row.date,
            time: (row.time || '').slice(0, 5),
            type: row.workout_type || '',
            linkedTo: linkedBySessionName.get(`${row.id}|${key.toLowerCase()}`) ?? null,
          });
        }
      }
      const arr = Array.from(byName.values())
        .map(e => ({
          name: e.name,
          count: e.count,
          dates: Array.from(e.dates).sort(),
          visits: e.visits.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
          linkedTo: Array.from(new Set(e.visits.map(v => v.linkedTo).filter((x): x is string => !!x))),
        }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      setTrialStats(arr);
    } catch (err) {
      console.error('Error fetching trial stats:', err);
    }
  };

  // Derive incident stats from raw data + current filter.
  // Family-member kids' incidents also count toward their guardian's totals (parents are responsible
  // for whether their kid shows up). The kid's own row keeps the same incident count too.
  const incidentStats: IncidentStat[] = (() => {
    const cutoff = getFilterDate(incidentFilter);
    const filtered = cutoff ? allIncidents.filter((r) => r.date >= cutoff) : allIncidents;
    const map = new Map<string, IncidentStat>();

    const upsert = (memberId: string, name: string) => {
      if (!map.has(memberId)) {
        map.set(memberId, { memberId, name, lateCancel: 0, noShow: 0, total: 0 });
      }
      return map.get(memberId)!;
    };

    for (const row of filtered) {
      const stat = upsert(row.memberId, row.name);
      if (row.status === 'late_cancel') stat.lateCancel++;
      if (row.status === 'no_show') stat.noShow++;
      stat.total = stat.lateCancel + stat.noShow;

      // Roll up to guardian when the booking belongs to a family-member kid
      const member = memberById.get(row.memberId);
      const guardianId = member?.primary_member_id;
      if (guardianId && guardianId !== row.memberId) {
        const guardian = memberById.get(guardianId);
        const gStat = upsert(guardianId, guardian?.name || 'Unknown');
        if (row.status === 'late_cancel') gStat.lateCancel++;
        if (row.status === 'no_show') gStat.noShow++;
        gStat.total = gStat.lateCancel + gStat.noShow;
      }
    }

    let arr = Array.from(map.values());

    // Apply Adults/Kids filter — unknown members default to adult bucket
    if (classFilter !== 'all') {
      arr = arr.filter(s => passesClassFilter(memberById.get(s.memberId), classFilter));
    }

    const { col, dir } = incidentSort;
    arr.sort((a, b) => {
      const av = a[col];
      const bv = b[col];
      if (typeof av === 'string') return dir === 'asc' ? av.localeCompare(bv as string) : (bv as string).localeCompare(av);
      return dir === 'asc' ? (av as number) - (bv as number) : (bv as number) - (av as number);
    });
    return arr;
  })();

  if (loading) {
    return (
      <div className='min-h-screen bg-gray-50 flex items-center justify-center'>
        <div className='text-gray-600'>Loading...</div>
      </div>
    );
  }

  return (
    <div className='min-h-screen bg-gray-50'>
      <div className='max-w-4xl mx-auto p-6'>
        {/* Header */}
        <div className='mb-6'>
          <Link href='/coach' className='inline-flex items-center gap-2 text-[#178da6] hover:text-[#14758c] mb-4'>
            <ArrowLeft size={20} />
            Back to Dashboard
          </Link>
          <h1 className='text-3xl font-bold text-gray-900'>Admin Tools</h1>
          <p className='text-gray-600 mt-2'>Manage coach accounts and system settings</p>
        </div>

        {/* Admin Actions */}
        <div className='grid gap-4 mb-8'>
          <Link
            href='/signup'
            className='bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition border-2 border-transparent hover:border-[#178da6]'
          >
            <div className='flex items-start gap-4'>
              <div className='bg-[#178da6] text-white p-3 rounded-lg'>
                <UserPlus size={24} />
              </div>
              <div>
                <h2 className='text-xl font-semibold text-gray-900 mb-2'>Create New Coach Account</h2>
                <p className='text-gray-600'>
                  Register a new coach to give them access to the coaching dashboard and all admin features.
                </p>
              </div>
            </div>
          </Link>

          <Link
            href='/coach/admin/booking-rules'
            className='bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition border-2 border-transparent hover:border-[#178da6]'
          >
            <div className='flex items-start gap-4'>
              <div className='bg-[#178da6] text-white p-3 rounded-lg'>
                <Settings size={24} />
              </div>
              <div>
                <h2 className='text-xl font-semibold text-gray-900 mb-2'>Booking Rules</h2>
                <p className='text-gray-600'>
                  Configure 10-card refund windows, auto-lock lead time, per-day/week booking caps, and advance-booking horizon.
                </p>
              </div>
            </div>
          </Link>

          <Link
            href='/coach/profile'
            className='bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition border-2 border-transparent hover:border-[#178da6]'
          >
            <div className='flex items-start gap-4'>
              <div className='bg-[#178da6] text-white p-3 rounded-lg'>
                <KeyRound size={24} />
              </div>
              <div>
                <h2 className='text-xl font-semibold text-gray-900 mb-2'>Coach Profile</h2>
                <p className='text-gray-600'>
                  Change your password without using the email reset flow.
                </p>
              </div>
            </div>
          </Link>

          {/* Push Notifications */}
          <div className='bg-white rounded-lg shadow-md p-6 border-2 border-transparent'>
            <div className='flex items-start gap-4'>
              <div className='bg-[#178da6] text-white p-3 rounded-lg'>
                <Bell size={24} />
              </div>
              <div>
                <h2 className='text-xl font-semibold text-gray-900 mb-2'>Push Notifications</h2>
                <p className='text-gray-600 mb-3'>
                  Enable push notifications on this device to receive score queries and other alerts.
                </p>
                <NotificationPrompt hidePreferences />
              </div>
            </div>
          </div>
        </div>

        {/* Attendance Reports */}
        <div className='bg-white rounded-lg shadow-md p-6'>
          {/* Panel header */}
          <div className='flex items-center gap-3 mb-4'>
            <div className='bg-[#178da6]/10 text-[#178da6] p-2 rounded-lg'>
              <BarChart2 size={20} />
            </div>
            <h2 className='text-xl font-semibold text-gray-900'>Attendance Reports</h2>
          </div>

          {/* Adults/Kids/All filter — scopes both Attended and Incidents tabs */}
          <div className='flex items-center gap-2 mb-4'>
            <span className='text-xs font-medium text-gray-500 uppercase tracking-wide mr-1'>Show:</span>
            {CLASS_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setClassFilter(opt.value)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                  classFilter === opt.value
                    ? 'bg-gray-800 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Tabs */}
          <div className='flex gap-2 mb-5'>
            <button
              onClick={() => setActiveTab('attended')}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition ${
                activeTab === 'attended'
                  ? 'bg-[#178da6] text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Attended
            </button>
            <button
              onClick={() => setActiveTab('incidents')}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition ${
                activeTab === 'incidents'
                  ? 'bg-orange-500 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Incidents
            </button>
            <button
              onClick={() => setActiveTab('memberships')}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition ${
                activeTab === 'memberships'
                  ? 'bg-purple-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Memberships
            </button>
          </div>

          {activeTab === 'memberships' && <MembershipsTab />}

          {/* Attended tab */}
          {activeTab === 'attended' && (
            <>
              {/* Rolling-window filter pills (mutually exclusive with calendar-month grid below) */}
              <div className='flex gap-2 mb-3'>
                {FILTER_OPTIONS.map((opt) => {
                  const isActive = !selectedMonth && attendedFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      onClick={() => { setSelectedMonth(null); setAttendedFilter(opt.value); }}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                        isActive
                          ? 'bg-[#178da6] text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Calendar-month grid (clicking a month overrides the rolling pill above; click again to clear) */}
              <div className='mb-4 border border-gray-200 rounded-lg p-3 bg-gray-50'>
                <div className='flex items-center justify-between mb-2'>
                  <button
                    onClick={() => setMonthYear(y => y - 1)}
                    className='p-1 rounded hover:bg-gray-200 text-gray-600'
                    title='Previous year'
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className='text-sm font-semibold text-gray-700'>{monthYear}</span>
                  <button
                    onClick={() => setMonthYear(y => y + 1)}
                    className='p-1 rounded hover:bg-gray-200 text-gray-600'
                    title='Next year'
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
                <div className='grid grid-cols-6 sm:grid-cols-12 gap-1'>
                  {MONTH_LABELS.map((label, idx) => {
                    const isSelected = selectedMonth?.year === monthYear && selectedMonth?.month === idx;
                    return (
                      <button
                        key={label}
                        onClick={() => setSelectedMonth(isSelected ? null : { year: monthYear, month: idx })}
                        className={`px-2 py-1 rounded text-xs font-medium transition ${
                          isSelected
                            ? 'bg-[#178da6] text-white'
                            : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                {selectedMonth && (
                  <p className='text-xs text-gray-500 mt-2'>
                    Showing {MONTH_LABELS[selectedMonth.month]} {selectedMonth.year}.{' '}
                    <button onClick={() => setSelectedMonth(null)} className='text-[#178da6] hover:underline'>Clear</button>
                  </p>
                )}
              </div>

              {/* Name search — narrows displayed list, persists across pill/month changes */}
              <div className='mb-3 flex items-center gap-2'>
                <input
                  type='text'
                  value={nameQuery}
                  onChange={(e) => setNameQuery(e.target.value)}
                  placeholder='Search by name…'
                  className='flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-[#178da6]/40'
                />
                {nameQuery && (
                  <button
                    onClick={() => setNameQuery('')}
                    className='px-2 py-1 text-xs text-gray-600 hover:text-gray-800'
                    title='Clear search'
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Trial Athletes panel — collapsible. Green chip = linked to a member in Session
                  Management (bookings.linked_trial_name). Amber chip = not linked. X removes the name
                  from every session's trial_names array (for accidental tags).
                  Hidden when Adults/Kids filter is active — trials aren't registered members so they
                  have no class_types to scope by. */}
              {classFilter === 'all' && trialStats.length > 0 && (() => {
                const totalSessions = trialStats.reduce((sum, s) => sum + s.count, 0);
                const linkedCount = trialStats.filter(t => t.linkedTo.length > 0).length;
                return (
                  <div className='mb-6 bg-amber-50 border border-amber-200 rounded-lg'>
                    <button
                      onClick={() => setTrialPanelExpanded(prev => !prev)}
                      className='w-full flex items-center justify-between px-4 py-3 text-left hover:bg-amber-100/50 transition rounded-lg'
                    >
                      <h3 className='text-sm font-semibold text-amber-900 inline-flex items-center gap-1.5'>
                        <ChevronDown size={14} className={`text-amber-700 transition-transform ${trialPanelExpanded ? '' : '-rotate-90'}`} />
                        Trial Athletes
                      </h3>
                      <span className='text-xs text-amber-700'>
                        {totalSessions} trial session{totalSessions === 1 ? '' : 's'} · {trialStats.length} unique{linkedCount > 0 ? ` · ${linkedCount} linked` : ''}
                      </span>
                    </button>
                    {trialPanelExpanded && (
                      <div className='px-4 pb-4 space-y-1.5'>
                        <div className='flex items-center gap-1 pb-1 text-xs'>
                          <span className='text-amber-800 mr-1'>Sort:</span>
                          {([['recent', 'Most recent'], ['count', 'Most sessions']] as const).map(([key, label]) => (
                            <button
                              key={key}
                              onClick={() => setTrialSort(key)}
                              className={`px-2 py-0.5 rounded-full border transition ${
                                trialSort === key
                                  ? 'bg-amber-600 border-amber-600 text-white'
                                  : 'bg-white border-amber-200 text-amber-900 hover:bg-amber-100'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        {(trialSort === 'recent'
                          // dates are sorted ascending YYYY-MM-DD → last entry = latest visit
                          ? [...trialStats].sort((a, b) =>
                              (b.dates[b.dates.length - 1] || '').localeCompare(a.dates[a.dates.length - 1] || '') ||
                              a.name.localeCompare(b.name))
                          : trialStats
                        ).map(t => {
                          const isLinked = t.linkedTo.length > 0;
                          const chipCls = isLinked
                            ? 'bg-green-50 border-green-300 text-green-900'
                            : 'bg-white border-amber-200 text-amber-900';
                          const countCls = isLinked
                            ? 'bg-green-200 text-green-900'
                            : 'bg-amber-200 text-amber-900';
                          return (
                            <div key={t.name} className='flex items-center justify-between gap-3 bg-white/60 rounded px-2 py-1.5'>
                              <span className={`inline-flex items-center gap-1.5 border text-xs font-medium px-2.5 py-1 rounded-full ${chipCls}`}>
                                {t.name}
                                {t.count > 1 && (
                                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${countCls}`}>×{t.count}</span>
                                )}
                                {isLinked && (
                                  <span className='text-[10px] font-semibold'>Linked → {t.linkedTo.join(', ')}</span>
                                )}
                              </span>
                              <span className='flex-1 flex flex-wrap gap-1'>
                                {t.visits.map((v, i) => (
                                  <span
                                    key={`${v.date}-${v.time}-${i}`}
                                    className={`text-[11px] border rounded px-1.5 py-0.5 whitespace-nowrap ${trialVisitClass(v.type)} ${v.linkedTo ? 'ring-1 ring-green-500' : ''}`}
                                    title={v.linkedTo ? `Linked to ${v.linkedTo}` : 'Not linked'}
                                  >
                                    {v.date.split('-').reverse().join('.')} {v.time} · {v.type || '—'}{v.linkedTo ? ' ✓' : ''}
                                  </span>
                                ))}
                              </span>
                              <button
                                onClick={() => handleDeleteTrial(t.name, t.count)}
                                className='text-gray-400 hover:text-red-600 transition'
                                title='Remove from trial list'
                              >
                                <X size={14} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Drop-ins panel — collapsible. One-time visitors with no login, counted for
                  yearly stats. X strips the name from every session's drop_in_names array.
                  Hidden when Adults/Kids filter is active (drop-ins aren't members). */}
              {classFilter === 'all' && dropInStats.length > 0 && (() => {
                const totalSessions = dropInStats.reduce((sum, s) => sum + s.count, 0);
                return (
                  <div className='mb-6 bg-purple-50 border border-purple-200 rounded-lg'>
                    <button
                      onClick={() => setDropInPanelExpanded(prev => !prev)}
                      className='w-full flex items-center justify-between px-4 py-3 text-left hover:bg-purple-100/50 transition rounded-lg'
                    >
                      <h3 className='text-sm font-semibold text-purple-900 inline-flex items-center gap-1.5'>
                        <ChevronDown size={14} className={`text-purple-700 transition-transform ${dropInPanelExpanded ? '' : '-rotate-90'}`} />
                        Drop-ins
                      </h3>
                      <span className='text-xs text-purple-700'>
                        {totalSessions} drop-in{totalSessions === 1 ? '' : 's'} · {dropInStats.length} unique
                      </span>
                    </button>
                    {dropInPanelExpanded && (
                      <div className='px-4 pb-4 space-y-1.5'>
                        {dropInStats.map(t => (
                          <div key={t.name} className='flex items-center justify-between gap-3 bg-white/60 rounded px-2 py-1.5'>
                            <span className='inline-flex items-center gap-1.5 border bg-white border-purple-200 text-purple-900 text-xs font-medium px-2.5 py-1 rounded-full'>
                              {t.name}
                              {t.count > 1 && (
                                <span className='px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-purple-200 text-purple-900'>×{t.count}</span>
                              )}
                            </span>
                            <span className='text-xs text-gray-600 flex-1 truncate'>
                              {t.dates.map(d => d.split('-').reverse().join('.')).join(', ')}
                            </span>
                            <button
                              onClick={() => handleDeleteDropIn(t.name, t.count)}
                              className='text-gray-400 hover:text-red-600 transition'
                              title='Remove from drop-in list'
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {(() => {
                const q = nameQuery.trim().toLowerCase();
                const filtered = q ? attendedRanking.filter(s => s.name.toLowerCase().includes(q)) : attendedRanking;

                if (attendedLoading) return <p className='text-gray-500 text-sm'>Loading...</p>;
                if (attendedRanking.length === 0) return <p className='text-gray-500 text-sm'>No sessions recorded yet.</p>;
                if (filtered.length === 0) return <p className='text-gray-500 text-sm'>No matches for &ldquo;{nameQuery}&rdquo;.</p>;

                return (
                  <div className='overflow-x-auto'>
                    <table className='w-full text-sm'>
                      <thead>
                        <tr className='border-b border-gray-200'>
                          <th className='text-left py-2 pr-4 font-semibold text-gray-400 w-8'>#</th>
                          <th className='text-left py-2 pr-4 font-semibold text-gray-700'>Member</th>
                          <th className='text-right py-2 pl-3 font-semibold text-[#178da6]'>Sessions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((stat) => {
                          // Preserve overall ranking (1-based) even when filtered
                          const overallRank = attendedRanking.findIndex(r => r.memberId === stat.memberId) + 1;
                          return (
                            <tr key={stat.memberId} className='border-b border-gray-100 last:border-0'>
                              <td className='py-2 pr-4 text-gray-400 font-medium'>{overallRank}</td>
                              <td className='py-2 pr-4 font-medium text-gray-800'>{stat.name}</td>
                              <td className='text-right py-2 pl-3'>
                                <span className='inline-block bg-[#178da6]/10 text-[#178da6] font-semibold px-2 py-0.5 rounded text-xs'>
                                  {stat.count}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </>
          )}

          {/* Incidents tab */}
          {activeTab === 'incidents' && (
            <>
              {/* Filter pills */}
              <div className='flex gap-2 mb-4'>
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setIncidentFilter(opt.value)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                      incidentFilter === opt.value
                        ? 'bg-orange-500 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {incidentsLoading ? (
                <p className='text-gray-500 text-sm'>Loading...</p>
              ) : incidentStats.length === 0 ? (
                <p className='text-gray-500 text-sm'>No incidents recorded yet.</p>
              ) : (
                <div className='overflow-x-auto'>
                  <table className='w-full text-sm'>
                    <thead>
                      <tr className='border-b border-gray-200'>
                        {([
                          { col: 'name' as keyof IncidentStat, label: 'Member', align: 'left', color: 'text-gray-700' },
                          { col: 'lateCancel' as keyof IncidentStat, label: 'Late Cancel', align: 'center', color: 'text-purple-700' },
                          { col: 'noShow' as keyof IncidentStat, label: 'No-Show', align: 'center', color: 'text-orange-700' },
                          { col: 'total' as keyof IncidentStat, label: 'Total', align: 'center', color: 'text-gray-900' },
                        ] as const).map(({ col, label, align, color }) => (
                          <th
                            key={col}
                            onClick={() => setIncidentSort((prev) => ({ col, dir: prev.col === col && prev.dir === 'desc' ? 'asc' : 'desc' }))}
                            className={`py-2 px-3 font-semibold ${color} cursor-pointer select-none hover:opacity-70 transition text-${align}`}
                          >
                            <span className='inline-flex items-center gap-1 justify-center'>
                              {label}
                              {incidentSort.col === col ? (incidentSort.dir === 'desc' ? ' ↓' : ' ↑') : <span className='text-gray-300'> ↕</span>}
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {incidentStats.map((stat) => {
                        const isExpanded = expandedIncidentMember === stat.memberId;
                        const cutoff = getFilterDate(incidentFilter);
                        // Include own incidents AND any family-member kid incidents that roll up to this guardian
                        const memberIncidents = allIncidents
                          .filter(r => {
                            if (cutoff && r.date < cutoff) return false;
                            if (r.memberId === stat.memberId) return true;
                            const m = memberById.get(r.memberId);
                            return m?.primary_member_id === stat.memberId;
                          })
                          .sort((a, b) => b.date.localeCompare(a.date));
                        return (
                          <React.Fragment key={stat.memberId}>
                            <tr
                              onClick={() => setExpandedIncidentMember(isExpanded ? null : stat.memberId)}
                              className='border-b border-gray-100 last:border-0 cursor-pointer hover:bg-gray-50'
                            >
                              <td className='py-2 pr-4 font-medium text-gray-800'>
                                <span className='inline-flex items-center gap-1'>
                                  <ChevronDown size={14} className={`text-gray-400 transition-transform ${isExpanded ? '' : '-rotate-90'}`} />
                                  {stat.name}
                                </span>
                              </td>
                              <td className='text-center py-2 px-3'>
                                {stat.lateCancel > 0 ? (
                                  <span className='inline-block bg-purple-100 text-purple-800 font-medium px-2 py-0.5 rounded text-xs'>
                                    {stat.lateCancel}
                                  </span>
                                ) : '—'}
                              </td>
                              <td className='text-center py-2 px-3'>
                                {stat.noShow > 0 ? (
                                  <span className='inline-block bg-orange-100 text-orange-800 font-medium px-2 py-0.5 rounded text-xs'>
                                    {stat.noShow}
                                  </span>
                                ) : '—'}
                              </td>
                              <td className='text-center py-2 pl-3 font-bold text-gray-900'>{stat.total}</td>
                            </tr>
                            {isExpanded && (
                              <tr className='bg-gray-50'>
                                <td colSpan={4} className='py-2 px-4'>
                                  <div className='space-y-1'>
                                    {memberIncidents.map(inc => {
                                      const label =
                                        inc.status === 'late_cancel' ? { text: 'Late Cancel', cls: 'bg-purple-100 text-purple-800' } :
                                        { text: 'No-Show', cls: 'bg-orange-100 text-orange-800' };
                                      const isFromKid = inc.memberId !== stat.memberId;
                                      return (
                                        <div key={inc.bookingId} className='flex items-center justify-between bg-white rounded px-3 py-1.5 border border-gray-200 text-xs'>
                                          <div className='flex items-center gap-2'>
                                            <span className='text-gray-600 font-mono'>{inc.date}</span>
                                            <span className={`inline-block ${label.cls} font-medium px-2 py-0.5 rounded`}>{label.text}</span>
                                            {isFromKid && (
                                              <span className='text-gray-500 italic text-[11px]'>({inc.name})</span>
                                            )}
                                          </div>
                                          <button
                                            onClick={() => handleDeleteIncident(inc.bookingId, inc.name, inc.status, inc.date)}
                                            className='flex items-center gap-1 px-2 py-1 text-xs bg-red-50 hover:bg-red-100 text-red-700 rounded transition'
                                            title='Delete this incident permanently'
                                          >
                                            <Trash2 size={12} />
                                            Delete
                                          </button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
