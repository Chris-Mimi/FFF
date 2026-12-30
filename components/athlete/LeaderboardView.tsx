'use client';

import { supabase } from '@/lib/supabase';
import { Fragment, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight, Trophy, ChevronDown } from 'lucide-react';
import FistBumpButton from './FistBumpButton';
import ShareButton from './ShareButton';
import { useReactions } from '@/hooks/athlete/useReactions';
import {
  detectScoringType,
  rankSectionResults,
  rankBenchmarkResults,
  rankLiftResults,
  bestResultPerUser,
  bestLiftPerUser,
  formatResult,
  formatBenchmarkResult,
  getWhiteboardGender,
  type LeaderboardEntry,
  type RawSectionResult,
  type RawLiftResult,
} from '@/utils/leaderboard-utils';
import { workoutRevealInstant, loadWorkoutRevealConfig } from '@/lib/bookingRules';

interface ScoringFields {
  time?: boolean;
  max_time?: boolean;
  reps?: boolean;
  load?: boolean;
  load2?: boolean;
  load3?: boolean;
  rounds_reps?: boolean;
  calories?: boolean;
  metres?: boolean;
  checkbox?: boolean;
  scaling?: boolean;
  scaling_2?: boolean;
  scaling_3?: boolean;
  time_amrap?: boolean;
}

interface WodSection {
  id: string;
  type: string;
  duration: number;
  content?: string;
  workout_type_id?: string;
  monospace?: boolean;
  scoring_fields?: ScoringFields;
  lifts?: Array<{
    name: string;
    rm_test?: string;
    rep_type?: 'constant' | 'variable';
    sets?: number;
    reps?: number;
    variable_sets?: Array<{ set_number: number; reps: number }>;
  }>;
  benchmarks?: Array<{
    id: string;
    name: string;
    type: string;
    description?: string;
    exercises?: string[];
  }>;
  forge_benchmarks?: Array<{
    id: string;
    name: string;
    type: string;
    description?: string;
    exercises?: string[];
  }>;
}

type LeaderboardItemType = 'lift' | 'benchmark' | 'forge_benchmark' | 'content';

interface LeaderboardItem {
  type: LeaderboardItemType;
  label: string;
  sectionIndex: number;
  // Lift fields
  liftName?: string;
  rmTest?: string;
  repScheme?: string;
  // Benchmark fields
  benchmarkName?: string;
  benchmarkId?: string;
  benchmarkType?: string;
  // Content fields
  scoringType?: string;
  scoringFields?: ScoringFields;
  contentSectionId?: string;
}

/** Extract the first exercise name from free-form section content for chip labels. */
function extractExerciseSummary(content?: string): string | null {
  if (!content?.trim()) return null;

  const skipPattern = /^(\d+\s+rounds?|amrap|emom|for time|e\d+m|every\s+\d+|\(?sc\d+\s*:|rx\s*:)/i;
  const bulletPrefix = /^[*\-•]\s+/;
  const repPrefix = /^\d+[\s/x×-]+/;
  const weightSuffix = /\s*\([\d/]+\s*kg\)|\s*\([\d/]+\s*lbs?\)/gi;

  for (const raw of content.split('\n')) {
    const line = raw.trim();
    if (!line || skipPattern.test(line)) continue;
    const cleaned = line.replace(bulletPrefix, '').replace(repPrefix, '').replace(weightSuffix, '').trim();
    if (cleaned.length >= 3 && !/^\d+$/.test(cleaned)) {
      return cleaned.length > 50 ? cleaned.slice(0, 47) + '...' : cleaned;
    }
  }

  return null;
}

function extractLeaderboardItems(wod: WodData): LeaderboardItem[] {
  const items: LeaderboardItem[] = [];

  wod.sections.forEach((section, sectionIndex) => {
    // Skip Task-checkbox-only sections — personal tracking, nothing to rank. A section that
    // also scores something (e.g. a Buy-in Task + AMRAP reps) still gets its leaderboard entry.
    const sfAll = section.scoring_fields;
    if (sfAll?.checkbox) {
      const scoreKeys = ['time', 'max_time', 'rounds_reps', 'reps', 'load', 'calories', 'metres'] as const;
      const rankable = scoreKeys.some(k => (sfAll as Record<string, boolean | undefined>)[k]);
      if (!rankable) return;
    }

    // Lifts
    if (section.lifts?.length) {
      for (const lift of section.lifts) {
        // Only show RM test lifts on leaderboard (1RM/3RM/5RM/10RM)
        // Skip non-RM rep schemes (Constant/Variable) — no results to record
        if (lift.rm_test) {
          items.push({
            type: 'lift',
            label: `${lift.name} ${lift.rm_test}`,
            sectionIndex,
            liftName: lift.name,
            rmTest: lift.rm_test,
          });
        }
      }
    }

    // Benchmarks
    if (section.benchmarks?.length) {
      for (const bm of section.benchmarks) {
        items.push({
          type: 'benchmark',
          label: `${bm.name} (${bm.type})`,
          sectionIndex,
          benchmarkName: bm.name,
          benchmarkId: bm.id,
          benchmarkType: bm.type,
        });
      }
    }

    // Forge benchmarks
    if (section.forge_benchmarks?.length) {
      for (const fb of section.forge_benchmarks) {
        items.push({
          type: 'forge_benchmark',
          label: `${fb.name} (${fb.type})`,
          sectionIndex,
          benchmarkName: fb.name,
          benchmarkId: fb.id,
          benchmarkType: fb.type,
        });
      }
    }

    // Content scoring (skip if section has RM-test lifts or benchmarks — those have their own leaderboard entries)
    const hasRmTestLift = section.lifts?.some(l => l.rm_test);
    const sf = section.scoring_fields;
    if (sf && Object.values(sf).some(Boolean) && !hasRmTestLift && !section.benchmarks?.length && !section.forge_benchmarks?.length) {
      const scoringType = detectScoringType(sf);
      const scoringLabel = scoringType === 'time' ? 'For Time'
        : scoringType === 'max_time' ? 'Max Time'
        : scoringType === 'time_with_cap' ? 'For Time (Cap)'
        : scoringType === 'time_amrap' ? 'Time + AMRAP'
        : scoringType === 'rounds_reps' ? 'AMRAP'
        : scoringType === 'reps' ? 'Max Reps'
        : scoringType === 'weight' ? 'Max Load'
        : scoringType === 'calories' ? 'Max Cals'
        : scoringType === 'metres' ? 'Max Distance'
        : scoringType === 'checkbox' ? 'Completion'
        : 'Result';

      // Use lift name + rep scheme if section has non-RM lifts, otherwise extract from content
      const nonRmLift = section.lifts?.find(l => !l.rm_test);
      let labelPrefix: string;
      if (nonRmLift) {
        const repScheme = nonRmLift.rep_type === 'constant'
          ? `${nonRmLift.sets || 1}x${nonRmLift.reps || 1}`
          : nonRmLift.variable_sets?.map(s => s.reps).join('-') || '';
        labelPrefix = repScheme ? `${nonRmLift.name} ${repScheme}` : nonRmLift.name;
      } else {
        const exerciseSummary = extractExerciseSummary(section.content);
        labelPrefix = exerciseSummary || section.type;
      }

      items.push({
        type: 'content',
        label: `${labelPrefix} - ${scoringLabel}${section.duration ? ` (${section.duration}m)` : ''}`,
        sectionIndex,
        scoringType,
        scoringFields: sf,
        contentSectionId: `${section.id}-content-0`,
      });
    }
  });

  return items;
}

interface WodData {
  id: string;
  date: string;
  title: string;
  workout_name?: string;
  session_type?: string;
  sections: WodSection[];
}

interface BenchmarkOption {
  id: string;
  name: string;
  type: string;
  description: string | null;
  exercises: string[] | null;
  source: 'standard' | 'forge';
}

interface LeaderboardViewProps {
  userId: string;
  initialDate?: Date;
  onDateChange?: (date: Date) => void;
}

type SubView = 'wod' | 'benchmarks';
type ScalingFilter = 'all' | 'rx' | 'scaled';

/** Render scaling label with small superscript M for Rx(M) */
function renderScalingText(level: string) {
  if (level === 'Rx(M)') return <>Rx<span className="text-[7px] align-super leading-none">M</span></>;
  return level;
}

/** Check if a scaling level counts as Rx for filtering */
function isRxLevel(level: string | null | undefined): boolean {
  return level === 'Rx' || level === 'Rx(M)';
}

export default function LeaderboardView({ userId, initialDate, onDateChange }: LeaderboardViewProps) {
  const [subView, setSubView] = useState<SubView>('wod');

  return (
    <div className='space-y-4'>
      {/* Sub-view toggle */}
      <div className='flex bg-gray-100 rounded-lg p-1'>
        <button
          onClick={() => setSubView('wod')}
          className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition ${
            subView === 'wod' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          WOD Sections
        </button>
        <button
          onClick={() => setSubView('benchmarks')}
          className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition ${
            subView === 'benchmarks' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          Benchmarks
        </button>
      </div>

      {subView === 'wod' ? (
        <WodLeaderboard userId={userId} initialDate={initialDate} onDateChange={onDateChange} />
      ) : (
        <BenchmarkLeaderboard userId={userId} />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// WOD Section Leaderboard
// ─────────────────────────────────────────────

function getMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function toLocalDateStr(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getWeekDateStrings(monday: Date): { mondayStr: string; sundayStr: string; allDates: string[] } {
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    dates.push(toLocalDateStr(d));
  }
  return { mondayStr: dates[0], sundayStr: dates[6], allDates: dates };
}

function formatWodSummary(sections: WodSection[], workoutTypesMap: Map<string, string>): string {
  if (!sections || sections.length === 0) return '';
  // Prefer sections with type starting with "WOD" that have workout_type_id set
  // (avoids picking "Final prep/Info" which may also have workout_type_id but wrong duration)
  const wodSection = sections.find(s => s.workout_type_id && s.type?.startsWith('WOD'))
    || sections.find(s => s.workout_type_id);
  if (!wodSection || !wodSection.workout_type_id) return '';
  const typeName = workoutTypesMap.get(wodSection.workout_type_id);
  if (!typeName) return '';
  const dur = wodSection.duration || 0;
  return dur ? ` | ${typeName} (${dur}')` : ` | ${typeName}`;
}

function BenchmarkDropdown({ benchmarks, selectedBenchmark, onSelect }: {
  benchmarks: BenchmarkOption[];
  selectedBenchmark: BenchmarkOption | null;
  onSelect: (bm: BenchmarkOption) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  const standardBenchmarks = benchmarks.filter(b => b.source === 'standard');
  const forgeBenchmarks = benchmarks.filter(b => b.source === 'forge');

  return (
    <div ref={ref} className='relative'>
      <button
        onClick={() => setOpen(!open)}
        className='w-full px-3 py-2 bg-[#178da6] rounded-lg text-sm text-white text-left flex items-center justify-between'
      >
        <span className='truncate'>{selectedBenchmark ? `${selectedBenchmark.name} (${selectedBenchmark.type})` : 'Select benchmark'}</span>
        <ChevronDown size={16} className={`ml-2 flex-shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className='absolute z-50 top-full left-0 right-0 mt-1 bg-[#0b4f5c] rounded-lg shadow-lg max-h-60 overflow-y-auto divide-y divide-white/20'>
          {standardBenchmarks.length > 0 && (
            <>
              <div className='px-3 py-1.5 text-[10px] font-semibold text-white/60 uppercase tracking-wider'>Standard Benchmarks</div>
              {standardBenchmarks.map(b => (
                <button
                  key={b.id}
                  onClick={() => { onSelect(b); setOpen(false); }}
                  className={`w-full px-3 py-2 text-left text-xs transition ${
                    selectedBenchmark?.id === b.id ? 'bg-[#178da6] text-white font-medium' : 'text-white hover:bg-[#0e6270]'
                  }`}
                >
                  {b.name} ({b.type})
                </button>
              ))}
            </>
          )}
          {forgeBenchmarks.length > 0 && (
            <>
              <div className='px-3 py-1.5 text-[10px] font-semibold text-white/60 uppercase tracking-wider'>Forge Benchmarks</div>
              {forgeBenchmarks.map(b => (
                <button
                  key={b.id}
                  onClick={() => { onSelect(b); setOpen(false); }}
                  className={`w-full px-3 py-2 text-left text-xs transition ${
                    selectedBenchmark?.id === b.id ? 'bg-[#178da6] text-white font-medium' : 'text-white hover:bg-[#0e6270]'
                  }`}
                >
                  {b.name} ({b.type})
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function WodDropdown({ wods, selectedWodId, workoutTypesMap, onSelect }: {
  wods: WodData[];
  selectedWodId: string | null;
  workoutTypesMap: Map<string, string>;
  onSelect: (wodId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  const selectedWod = wods.find(w => w.id === selectedWodId) || wods[0];
  const selectedLabel = selectedWod
    ? `${new Date(selectedWod.date + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short' })} – ${selectedWod.session_type || selectedWod.title}${selectedWod.workout_name ? ` - ${selectedWod.workout_name}` : ''}${formatWodSummary(selectedWod.sections, workoutTypesMap)}`
    : '';

  return (
    <div ref={ref} className='relative'>
      <button
        onClick={() => setOpen(!open)}
        className='w-full px-3 py-2 bg-[#178da6] rounded-lg text-sm text-white text-left flex items-center justify-between'
      >
        <span className='truncate'>{selectedLabel}</span>
        <ChevronDown size={16} className={`ml-2 flex-shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className='absolute z-50 top-full left-0 right-0 mt-1 bg-[#0b4f5c] rounded-lg shadow-lg max-h-60 overflow-y-auto divide-y divide-white/20'>
          {wods.map(w => {
            const dayLabel = new Date(w.date + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short' });
            const isSelected = w.id === selectedWodId;
            return (
              <button
                key={w.id}
                onClick={() => { onSelect(w.id); setOpen(false); }}
                className={`w-full px-3 py-2 text-left text-xs transition ${
                  isSelected ? 'bg-[#178da6] text-white font-medium' : 'text-white hover:bg-[#0e6270]'
                }`}
              >
                {dayLabel} – {w.session_type || w.title}{w.workout_name ? ` - ${w.workout_name}` : ''}{formatWodSummary(w.sections, workoutTypesMap)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function WodLeaderboard({ userId, initialDate, onDateChange }: { userId: string; initialDate?: Date; onDateChange?: (date: Date) => void }) {
  const [weekMonday, setWeekMonday] = useState(() => getMonday(initialDate || new Date()));
  const [wods, setWods] = useState<WodData[]>([]);
  const [siblingWodIds, setSiblingWodIds] = useState<Record<string, string[]>>({}); // representative WOD ID → all sibling IDs
  const [selectedWodId, setSelectedWodId] = useState<string | null>(null);
  const [leaderboardItems, setLeaderboardItems] = useState<LeaderboardItem[]>([]);
  const [selectedItemIdx, setSelectedItemIdx] = useState<number>(0);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [scalingFilter, setScalingFilter] = useState<ScalingFilter>('all');
  const [genderFilter, setGenderFilter] = useState<'all' | 'M' | 'F'>('all');
  const [groupInfo, setGroupInfo] = useState<{ count: number; dateRange: string } | null>(null);
  const [workoutTypesMap, setWorkoutTypesMap] = useState<Map<string, string>>(new Map());
  const { fetchReactions, toggleReaction, getReaction } = useReactions();

  // Fetch workout_types lookup (ID → name: AMRAP, EMOM, For Time, etc.)
  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.from('workout_types').select('id, name').order('name');
      if (data) {
        setWorkoutTypesMap(new Map(data.map(t => [t.id, t.name])));
      }
    };
    load();
  }, []);

  // Sync from parent when initialDate changes (e.g., switching tabs)
  // Compare timestamps to avoid infinite loops (Date objects are new references each render)
  useEffect(() => {
    if (initialDate) {
      const newMonday = getMonday(initialDate);
      if (newMonday.getTime() !== weekMonday.getTime()) {
        setWeekMonday(newMonday);
      }
    }
  }, [initialDate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Notify parent when week changes
  const weekMondayTime = weekMonday.getTime();
  useEffect(() => {
    if (onDateChange) {
      onDateChange(weekMonday);
    }
  }, [weekMondayTime]); // eslint-disable-line react-hooks/exhaustive-deps

  const { mondayStr, sundayStr, allDates } = useMemo(() => getWeekDateStrings(weekMonday), [weekMonday]);
  const selectedItem = leaderboardItems[selectedItemIdx] || null;
  const selectedWodForLeaderboard = wods.find(w => w.id === selectedWodId) || null;
  const selectedSectionScoringFields = selectedWodForLeaderboard && selectedItem
    ? selectedWodForLeaderboard.sections[selectedItem.sectionIndex]?.scoring_fields
    : undefined;

  // Fetch published WODs for the selected week (Mon-Sun)
  const loadWods = useCallback(async () => {
    const [{ data }, revealCfg] = await Promise.all([
      supabase
        .from('wods')
        .select('id, date, title, workout_name, session_type, sections, weekly_sessions!inner(id, date, time)')
        .gte('date', mondayStr)
        .lte('date', sundayStr)
        .eq('is_published', true)
        // Private events are never visible to athletes, regardless of status — exclude their
        // sessions from the inner join so the workout drops off the leaderboard (S399/S402).
        .neq('weekly_sessions.is_private', true)
        .order('date', { ascending: true }),
      loadWorkoutRevealConfig(),
    ]);

    // Workouts stay off the leaderboard until their earliest class reaches the reveal time
    // (Admin → Booking Rules) — the section text shown here would otherwise give it away early.
    const nowMs = Date.now();
    const revealed = ((data || []) as Array<WodData & { weekly_sessions?: { date: string; time: string }[] }>)
      .filter(w => (w.weekly_sessions || []).some(s =>
        s.date && s.time && workoutRevealInstant(s.date, s.time, revealCfg).getTime() <= nowMs
      ));

    // Deduplicate WODs by workout_name ONLY (e.g., same workout at 17:15 and 18:30, or the
    // same workout run as both "WOD" and "Foundations" in one week). The session label
    // (WOD/Foundations/etc.) must NOT split one workout into separate leaderboard entries —
    // this matches computeGrouping's name-only key below, which previously diverged: the key
    // here used `${session_type || title}|${workout_name}` (since 495d977), so a single
    // workout published under two labels showed as two leaderboard entries.
    // Every published WOD has a workout_name (enforced at publish), but fall back to id
    // defensively so a stray nameless draft can't merge with others.
    // Primary: most leaderboard items (most fully programmed). Tiebreaker: longest total section
    // content — gives the coach a deliberate lever to make a sibling "primary" by writing extra
    // notes there. Two identical-but-cloned sessions used to break ties non-deterministically.
    const totalContentLength = (w: WodData) =>
      w.sections.reduce((sum, s) => sum + (s.content?.length || 0), 0);
    const allWods = revealed as WodData[];
    const groups = new Map<string, { best: WodData; bestCount: number; bestContentLen: number; allIds: string[] }>();
    for (const w of allWods) {
      const trimmedName = (w.workout_name || '').trim();
      const key = trimmedName || `__id__${w.id}`;
      const count = extractLeaderboardItems(w).length;
      const contentLen = totalContentLength(w);
      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, { best: w, bestCount: count, bestContentLen: contentLen, allIds: [w.id] });
      } else {
        existing.allIds.push(w.id);
        const winsByCount = count > existing.bestCount;
        const tiesAndWinsByContent = count === existing.bestCount && contentLen > existing.bestContentLen;
        if (winsByCount || tiesAndWinsByContent) {
          existing.best = w;
          existing.bestCount = count;
          existing.bestContentLen = contentLen;
        }
      }
    }
    const wodList = [...groups.values()].filter(g => g.bestCount > 0).map(g => g.best);
    const siblings: Record<string, string[]> = {};
    for (const g of groups.values()) {
      siblings[g.best.id] = g.allIds;
    }
    setSiblingWodIds(siblings);
    setWods(wodList);

    if (wodList.length > 0) {
      setSelectedWodId(wodList[0].id);
      const items = extractLeaderboardItems(wodList[0]);
      setLeaderboardItems(items);
      setSelectedItemIdx(0);
    } else {
      setSelectedWodId(null);
      setLeaderboardItems([]);
      setSelectedItemIdx(0);
      setEntries([]);
    }
  }, [mondayStr, sundayStr]);

  useEffect(() => { loadWods(); }, [loadWods]);

  // Helper: fetch member names + genders for a set of user IDs (uses RPC to bypass members RLS)
  const fetchMemberNames = async (userIds: string[]): Promise<{ names: Record<string, string>; genders: Record<string, string | null>; ages: Record<string, number | null> }> => {
    const memberNames: Record<string, string> = {};
    const genders: Record<string, string | null> = {};
    const ages: Record<string, number | null> = {};
    if (userIds.length === 0) return { names: memberNames, genders, ages };
    const { data: members } = await supabase
      .rpc('get_member_names', { member_ids: userIds });
    if (members) {
      for (const m of members as { id: string; display_name: string | null; name: string | null; gender: string | null; age: number | null }[]) {
        memberNames[m.id] = m.display_name || m.name || 'Unknown';
        genders[m.id] = m.gender;
        ages[m.id] = m.age ?? null;
      }
    }
    return { names: memberNames, genders, ages };
  };

  // Helper: compute grouping info (±60 days for same workout_name)
  const computeGrouping = useCallback(async (selectedWod: WodData) => {
    const trimmedName = selectedWod.workout_name?.trim();
    if (!trimmedName) {
      setGroupInfo(null);
      return { isGrouped: false, dates: allDates, wodIds: [selectedWod.id], groupedWods: null };
    }

    const anchor = new Date(weekMonday);
    const startDate = new Date(anchor);
    startDate.setDate(startDate.getDate() - 60);
    const endDate = new Date(anchor);
    endDate.setDate(endDate.getDate() + 66); // +60 from Sunday

    const { data: grouped } = await supabase
      .from('wods')
      .select('id, date, sections')
      .eq('workout_name', trimmedName)
      .eq('is_published', true)
      .gte('date', startDate.toISOString().split('T')[0])
      .lte('date', endDate.toISOString().split('T')[0]);

    if (grouped && grouped.length > 1) {
      const dates = grouped.map(w => w.date as string).sort();
      const firstDate = new Date(dates[0] + 'T00:00:00');
      const lastDate = new Date(dates[dates.length - 1] + 'T00:00:00');
      const dateRange = firstDate.getTime() === lastDate.getTime()
        ? firstDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
        : `${firstDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${lastDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;

      setGroupInfo({ count: grouped.length, dateRange });
      return {
        isGrouped: true,
        dates: grouped.map(w => w.date as string),
        wodIds: grouped.map(w => w.id),
        groupedWods: grouped as Array<{ id: string; date: string; sections: WodSection[] }>,
      };
    }

    setGroupInfo(null);
    return { isGrouped: false, dates: allDates, wodIds: [selectedWod.id], groupedWods: null };
  }, [weekMonday, allDates]);

  // Load results based on selected item type
  const loadResults = useCallback(async () => {
    if (!selectedWodId || !selectedItem) {
      setEntries([]);
      setGroupInfo(null);
      return;
    }

    setLoading(true);
    try {
      const selectedWod = wods.find(w => w.id === selectedWodId);
      if (!selectedWod) { setEntries([]); return; }

      const { isGrouped, dates, wodIds, groupedWods } = await computeGrouping(selectedWod);

      // ── LIFT ──
      if (selectedItem.type === 'lift') {
        let query = supabase
          .from('lift_records')
          .select('id, user_id, lift_name, weight_kg, reps, rep_max_type, rep_scheme, lift_date, wod_id')
          .eq('lift_name', selectedItem.liftName!)
          .in('lift_date', dates);

        if (selectedItem.rmTest) {
          query = query.eq('rep_max_type', selectedItem.rmTest);
        } else if (selectedItem.repScheme) {
          query = query.eq('rep_scheme', selectedItem.repScheme);
        }

        const { data: liftResults } = await query;

        let filtered = (liftResults || []) as RawLiftResult[];
        if (isGrouped) {
          filtered = bestLiftPerUser(filtered);
        }

        // Also fetch whiteboard athletes from wod_section_results for this section
        const liftSectionIds: string[] = [];
        const liftWodIds: string[] = [];
        if (isGrouped && groupedWods) {
          for (const w of groupedWods) {
            const sections = (w.sections || []) as WodSection[];
            const sec = sections[selectedItem.sectionIndex];
            if (sec) { liftSectionIds.push(`${sec.id}-content-0`); liftWodIds.push(w.id); }
          }
        } else {
          const sections = (selectedWod.sections || []) as WodSection[];
          const sec = sections[selectedItem.sectionIndex];
          if (sec) { liftSectionIds.push(`${sec.id}-content-0`); liftWodIds.push(...(siblingWodIds[selectedWodId] || [selectedWodId])); }
        }

        let whiteboardLiftEntries: LeaderboardEntry[] = [];
        if (liftSectionIds.length > 0) {
          const { data: wbResults } = await supabase
            .from('wod_section_results')
            .select('id, whiteboard_name, weight_result, workout_date, wod_id')
            .in('wod_id', liftWodIds)
            .in('section_id', liftSectionIds)
            .not('whiteboard_name', 'is', null)
            .gt('weight_result', 0);

          if (wbResults && wbResults.length > 0) {
            // Deduplicate: best weight per whiteboard name
            const bestPerWb = new Map<string, typeof wbResults[0]>();
            for (const r of wbResults) {
              const existing = bestPerWb.get(r.whiteboard_name!);
              if (!existing || (r.weight_result ?? 0) > (existing.weight_result ?? 0)) {
                bestPerWb.set(r.whiteboard_name!, r);
              }
            }
            whiteboardLiftEntries = [...bestPerWb.values()].map(r => ({
              id: r.id,
              userId: `wb:${r.whiteboard_name}`,
              memberName: r.whiteboard_name!,
              rank: 0,
              weightResult: r.weight_result ?? undefined,
              resultDate: r.workout_date ?? undefined,
              gender: getWhiteboardGender(r.whiteboard_name) ?? undefined,
              age: null,
            }));
          }
        }

        const userIds = [...new Set(filtered.map(r => r.user_id))];
        const { names: memberNames, genders: fetchedGenders, ages: fetchedAges } = await fetchMemberNames(userIds);

        // Annotate each lift record with session_time via (wod_id, lift_date) → weekly_sessions → bookings.
        // lift_records.user_id === members.id === bookings.member_id for registered athletes.
        const liftTiebreakerWodIds = [...new Set(filtered.map(r => r.wod_id).filter((x): x is string => !!x))];
        const liftTiebreakerDates = [...new Set(filtered.map(r => r.lift_date).filter((x): x is string => !!x))];
        const liftTiebreakerMemberIds = [...new Set(filtered.map(r => r.user_id).filter((x): x is string => !!x))];
        if (liftTiebreakerWodIds.length > 0 && liftTiebreakerDates.length > 0) {
          const { data: sessionsData } = await supabase
            .from('weekly_sessions')
            .select('id, workout_id, date, time')
            .in('workout_id', liftTiebreakerWodIds)
            .in('date', liftTiebreakerDates);
          const sessionsByWodDate = new Map<string, Array<{ id: string; time: string }>>();
          (sessionsData || []).forEach(s => {
            const key = `${s.workout_id}|${s.date}`;
            const arr = sessionsByWodDate.get(key) || [];
            arr.push({ id: s.id as string, time: s.time as string });
            sessionsByWodDate.set(key, arr);
          });
          const sessionIds = (sessionsData || []).map(s => s.id as string);
          const memberSessionMap = new Map<string, Set<string>>();
          if (sessionIds.length > 0 && liftTiebreakerMemberIds.length > 0) {
            const { data: bookingsData } = await supabase
              .from('bookings')
              .select('session_id, member_id')
              .in('session_id', sessionIds)
              .in('member_id', liftTiebreakerMemberIds);
            (bookingsData || []).forEach(b => {
              const set = memberSessionMap.get(b.member_id as string) || new Set<string>();
              set.add(b.session_id as string);
              memberSessionMap.set(b.member_id as string, set);
            });
          }
          for (const r of filtered) {
            if (!r.wod_id || !r.lift_date) continue;
            const sessions = sessionsByWodDate.get(`${r.wod_id}|${r.lift_date}`) || [];
            if (sessions.length === 1) {
              r.session_time = sessions[0].time;
            } else if (sessions.length > 1 && r.user_id) {
              const booked = memberSessionMap.get(r.user_id);
              const match = sessions.find(s => booked?.has(s.id));
              if (match) r.session_time = match.time;
            }
          }
        }

        const ranked = rankLiftResults(filtered, memberNames, fetchedGenders, whiteboardLiftEntries, fetchedAges);
        setEntries(ranked);

        if (ranked.length > 0) {
          fetchReactions(ranked.map(e => ({ targetType: 'lift_record' as const, targetId: e.id })));
        }
        return;
      }

      // ── BENCHMARK / FORGE BENCHMARK ──
      if (selectedItem.type === 'benchmark' || selectedItem.type === 'forge_benchmark') {
        const { data: bmResults } = await supabase
          .from('benchmark_results')
          .select('id, user_id, benchmark_name, time_result, reps_result, weight_result, scaling_level, result_date')
          .eq('benchmark_name', selectedItem.benchmarkName!)
          .in('result_date', dates);

        // Also fetch coach-entered scores from wod_section_results
        const bmSectionIds: string[] = [];
        const bmWodIds: string[] = [];
        if (isGrouped && groupedWods) {
          for (const w of groupedWods) {
            const sections = (w.sections || []) as WodSection[];
            const sec = sections[selectedItem.sectionIndex];
            if (sec) { bmSectionIds.push(`${sec.id}-content-0`); bmWodIds.push(w.id); }
          }
        } else {
          const selectedWod = wods.find(w => w.id === selectedWodId);
          if (selectedWod) {
            const sections = (selectedWod.sections || []) as WodSection[];
            const sec = sections[selectedItem.sectionIndex];
            if (sec) { bmSectionIds.push(`${sec.id}-content-0`); bmWodIds.push(...(siblingWodIds[selectedWodId] || [selectedWodId])); }
          }
        }

        let coachEntries: RawSectionResult[] = [];
        if (bmSectionIds.length > 0) {
          const { data: wsrResults } = await supabase
            .from('wod_section_results')
            .select('id, user_id, member_id, whiteboard_name, time_result, reps_result, weight_result, weight_result_2, weight_result_3, rounds_result, calories_result, metres_result, scaling_level, scaling_level_2, scaling_level_3, track, task_completed, dnf, modified, modified_note, workout_date')
            .in('wod_id', bmWodIds)
            .in('section_id', bmSectionIds);
          if (wsrResults) coachEntries = wsrResults as unknown as (RawSectionResult & { member_id?: string })[];
        }

        // Collect whiteboard name fallbacks and member_id lookups for name resolution
        const whiteboardNameMap: Record<string, string> = {};
        const memberIdNameMap: Record<string, string> = {};
        const unresolvedMemberIds = (coachEntries as (RawSectionResult & { member_id?: string })[])
          .filter(ce => !ce.user_id && !ce.whiteboard_name && ce.member_id)
          .map(ce => ce.member_id!);
        if (unresolvedMemberIds.length > 0) {
          const { data: memberRows } = await supabase
            .rpc('get_member_names', { member_ids: unresolvedMemberIds });
          if (memberRows) {
            for (const m of memberRows as { id: string; display_name: string | null; name: string | null }[]) {
              memberIdNameMap[m.id] = m.display_name || m.name || 'Unknown';
            }
          }
        }

        // Merge: convert coach entries to benchmark format
        // Coach entries (wod_section_results) take priority over athlete self-entries (benchmark_results)
        // because coach entries have track data and are the primary score source
        type BmEntry = { id: string; user_id: string; benchmark_name: string; time_result: string | null; reps_result: number | null; rounds_result?: number | null; weight_result: number | null; scaling_level: string | null; scaling_level_2?: string | null; scaling_level_3?: string | null; track?: number | null; result_date?: string };
        const coachUserIds = new Set(
          (coachEntries as (RawSectionResult & { member_id?: string })[])
            .filter(ce => ce.user_id)
            .map(ce => ce.user_id)
        );
        // Also exclude benchmark_results for athletes whose member_id appears in coach entries
        const coachMemberIds = new Set(
          (coachEntries as (RawSectionResult & { member_id?: string })[])
            .filter(ce => ce.member_id)
            .map(ce => ce.member_id!)
        );
        // Start with benchmark_results entries that DON'T have a coach entry (by user_id or member_id)
        const mergedBm: BmEntry[] = (bmResults || []).filter(r =>
          !coachUserIds.has(r.user_id) && !coachMemberIds.has(r.user_id)
        );
        for (const ce of coachEntries as (RawSectionResult & { member_id?: string })[]) {
          // Build synthetic user_id key: prefer user_id, then wb:name, then member:id
          let syntheticUserId = ce.user_id;
          if (!syntheticUserId && ce.whiteboard_name) {
            syntheticUserId = `wb:${ce.whiteboard_name}`;
          } else if (!syntheticUserId && ce.member_id) {
            syntheticUserId = `member:${ce.member_id}`;
          } else if (!syntheticUserId) {
            syntheticUserId = `unknown:${ce.id}`;
          }
          // Store whiteboard_name fallback for name resolution
          if (ce.user_id && ce.whiteboard_name) {
            whiteboardNameMap[ce.user_id] = ce.whiteboard_name;
          } else if (!ce.user_id && ce.whiteboard_name) {
            whiteboardNameMap[`wb:${ce.whiteboard_name}`] = ce.whiteboard_name;
          }
          mergedBm.push({
            id: ce.id,
            user_id: syntheticUserId,
            benchmark_name: selectedItem.benchmarkName!,
            time_result: ce.time_result ?? null,
            reps_result: ce.reps_result ?? null,
            rounds_result: ce.rounds_result ?? null,
            weight_result: ce.weight_result ?? null,
            scaling_level: ce.scaling_level ?? null,
            scaling_level_2: ce.scaling_level_2 ?? null,
            scaling_level_3: ce.scaling_level_3 ?? null,
            track: ce.track ?? null,
            result_date: ce.workout_date ?? undefined,
          });
        }

        if (mergedBm.length === 0) { setEntries([]); return; }

        let filtered = mergedBm;
        if (scalingFilter === 'rx') {
          filtered = filtered.filter(r => isRxLevel(r.scaling_level));
        } else if (scalingFilter === 'scaled') {
          filtered = filtered.filter(r => r.scaling_level && !isRxLevel(r.scaling_level));
        }

        const allUserIds = [...new Set(filtered.map(r => r.user_id))];
        // Only pass real UUIDs to the RPC — synthetic IDs (wb:, member:, unknown:) would break the UUID[] parameter
        const realUserIds = allUserIds.filter(id => !id.includes(':'));
        const { names: memberNames, genders: fetchedGenders, ages: fetchedAges } = await fetchMemberNames(realUserIds);
        // Inject fallback names: whiteboard_name for registered athletes, member_id lookups
        for (const [userId, wbName] of Object.entries(whiteboardNameMap)) {
          if (!memberNames[userId]) memberNames[userId] = wbName;
        }
        for (const [memberId, name] of Object.entries(memberIdNameMap)) {
          memberNames[`member:${memberId}`] = name;
        }
        const ranked = rankBenchmarkResults(filtered, memberNames, selectedItem.benchmarkType || 'time', fetchedGenders, fetchedAges);
        setEntries(ranked);

        if (ranked.length > 0) {
          fetchReactions(ranked.map(e => ({ targetType: 'benchmark_result' as const, targetId: e.id })));
        }
        return;
      }

      // ── CONTENT (wod_section_results) ──
      if (selectedItem.type === 'content') {
        // Build content section IDs across grouped WODs
        const contentSectionIds = [selectedItem.contentSectionId!];
        // Include sibling WOD IDs (same workout at different class times) so scores from any copy are found
        let contentWodIds = siblingWodIds[selectedWodId] || [selectedWodId];

        if (isGrouped && groupedWods) {
          // Cross-week aggregation: pull rows from all sibling WODs but ONLY for the
          // selected section's UUID. Earlier this used sections[sectionIndex] across
          // siblings, but positional lookup pulls in the wrong section when sibling
          // WOD layouts differ (e.g. a different section sits at the same index in an
          // older copy), surfacing orphan scores from sections that no longer exist
          // in the current schema. Section UUIDs are reused across legitimate copies,
          // so the exact-UUID filter still works for the cross-week case.
          contentWodIds = wodIds;
        }

        const { data: results } = await supabase
          .from('wod_section_results')
          .select('id, user_id, member_id, wod_id, whiteboard_name, time_result, reps_result, weight_result, weight_result_2, weight_result_3, rounds_result, calories_result, metres_result, scaling_level, scaling_level_2, scaling_level_3, track, task_completed, dnf, modified, modified_note, workout_date')
          .in('wod_id', contentWodIds)
          .in('section_id', contentSectionIds);

        if (!results || results.length === 0) { setEntries([]); return; }

        let filtered = results as unknown as RawSectionResult[];
        if (scalingFilter === 'rx') {
          filtered = filtered.filter(r => isRxLevel(r.scaling_level));
        } else if (scalingFilter === 'scaled') {
          filtered = filtered.filter(r => r.scaling_level && !isRxLevel(r.scaling_level));
        }

        const scoringType = selectedItem.scoringType || 'time';
        const sectionScoringFields = selectedItem.scoringFields;
        // Always keep only each athlete's best result. A WOD's sibling sessions
        // (same workout run at several class times in a week) are pooled into one
        // leaderboard, so an athlete who repeats the WOD should rank once — on their
        // best score — rather than appear multiple times. No-op when a user has a
        // single result; also covers the cross-week grouped case.
        filtered = bestResultPerUser(filtered, scoringType, sectionScoringFields);

        const userIds = [...new Set(filtered.map(r => r.user_id))];
        const { names: memberNames, genders: fetchedGenders, ages: fetchedAges } = await fetchMemberNames(userIds);

        // Resolve member_id names for coach entries without user_id
        const unresolvedMemberIds = filtered
          .filter(r => !r.user_id && r.member_id)
          .map(r => r.member_id!);
        if (unresolvedMemberIds.length > 0) {
          const { data: memberRows } = await supabase
            .rpc('get_member_names', { member_ids: unresolvedMemberIds });
          if (memberRows) {
            for (const m of memberRows as { id: string; display_name: string | null; name: string | null }[]) {
              memberNames[`member:${m.id}`] = m.display_name || m.name || 'Unknown';
            }
          }
        }

        // Annotate each result with session_time for the day/class-time tiebreaker.
        // Lookup chain: result(member_id, wod_id, workout_date) → bookings → weekly_sessions.time.
        const tiebreakerWodIds = [...new Set(filtered.map(r => r.wod_id).filter((x): x is string => !!x))];
        const tiebreakerDates = [...new Set(filtered.map(r => r.workout_date).filter((x): x is string => !!x))];
        const tiebreakerMemberIds = [...new Set(filtered.map(r => r.member_id).filter((x): x is string => !!x))];
        if (tiebreakerWodIds.length > 0 && tiebreakerDates.length > 0 && tiebreakerMemberIds.length > 0) {
          const { data: sessionsData } = await supabase
            .from('weekly_sessions')
            .select('id, workout_id, date, time')
            .in('workout_id', tiebreakerWodIds)
            .in('date', tiebreakerDates);
          const sessionsByWodDate = new Map<string, Array<{ id: string; time: string }>>();
          const sessionTimeById = new Map<string, string>();
          (sessionsData || []).forEach(s => {
            const key = `${s.workout_id}|${s.date}`;
            const arr = sessionsByWodDate.get(key) || [];
            arr.push({ id: s.id as string, time: s.time as string });
            sessionsByWodDate.set(key, arr);
            sessionTimeById.set(s.id as string, s.time as string);
          });
          const sessionIds = (sessionsData || []).map(s => s.id as string);
          const memberSessionMap = new Map<string, Set<string>>(); // member_id → session_ids they booked
          if (sessionIds.length > 0) {
            const { data: bookingsData } = await supabase
              .from('bookings')
              .select('session_id, member_id')
              .in('session_id', sessionIds)
              .in('member_id', tiebreakerMemberIds);
            (bookingsData || []).forEach(b => {
              const set = memberSessionMap.get(b.member_id as string) || new Set<string>();
              set.add(b.session_id as string);
              memberSessionMap.set(b.member_id as string, set);
            });
          }
          for (const r of filtered) {
            if (!r.wod_id || !r.workout_date) continue;
            const sessions = sessionsByWodDate.get(`${r.wod_id}|${r.workout_date}`) || [];
            if (sessions.length === 1) {
              r.session_time = sessions[0].time;
            } else if (sessions.length > 1 && r.member_id) {
              const booked = memberSessionMap.get(r.member_id);
              const match = sessions.find(s => booked?.has(s.id));
              if (match) r.session_time = match.time;
            }
          }
        }

        const ranked = rankSectionResults(filtered, memberNames, scoringType, fetchedGenders, fetchedAges, sectionScoringFields);
        setEntries(ranked);

        if (ranked.length > 0) {
          fetchReactions(ranked.map(e => ({ targetType: 'wod_section_result' as const, targetId: e.id })));
        }
      }
    } catch (err) {
      console.error('Error loading leaderboard:', err);
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWodId, selectedItemIdx, scalingFilter, wods, siblingWodIds, computeGrouping, fetchReactions, selectedItem]);

  useEffect(() => { loadResults(); }, [loadResults]);

  // Determine active scoring type and reaction target for display
  const activeScoringType = selectedItem?.type === 'lift'
    ? 'weight'
    : selectedItem?.type === 'benchmark' || selectedItem?.type === 'forge_benchmark'
      ? (selectedItem.benchmarkType?.toLowerCase().includes('time') ? 'time'
        : selectedItem.benchmarkType?.toLowerCase().includes('rep') ? 'reps'
        : 'weight')
      : selectedItem?.scoringType || 'time';

  const reactionTargetType = selectedItem?.type === 'lift'
    ? 'lift_record' as const
    : (selectedItem?.type === 'benchmark' || selectedItem?.type === 'forge_benchmark')
      ? 'benchmark_result' as const
      : 'wod_section_result' as const;

  const showScalingFilter = selectedItem?.type !== 'lift';
  const isBenchmarkItem = selectedItem?.type === 'benchmark' || selectedItem?.type === 'forge_benchmark';

  // For WOD content sections, derive which scaling slots the section currently
  // uses from its scoring_fields. If a coach removes scaling_2 from a section,
  // existing rows still have scaling_level_2 in the DB — gate the chip on the
  // section's CURRENT scoring_fields so stale values don't render.
  const selectedWodForChips = wods.find(w => w.id === selectedWodId);
  const activeSection = (selectedItem?.type === 'content' && selectedWodForChips && selectedItem.sectionIndex !== undefined)
    ? ((selectedWodForChips.sections as WodSection[])[selectedItem.sectionIndex] || null)
    : null;
  const sectionSf = activeSection?.scoring_fields;
  const showScalingChip1 = sectionSf ? !!sectionSf.scaling : true;
  const showScalingChip2 = sectionSf ? !!sectionSf.scaling_2 : true;
  const showScalingChip3 = sectionSf ? !!sectionSf.scaling_3 : true;

  const prevWeek = () => {
    const d = new Date(weekMonday);
    d.setDate(d.getDate() - 7);
    setWeekMonday(d);
  };
  const nextWeek = () => {
    const d = new Date(weekMonday);
    d.setDate(d.getDate() + 7);
    setWeekMonday(d);
  };
  const goToThisWeek = () => setWeekMonday(getMonday(new Date()));

  const formatWeekRange = () => {
    const sunday = new Date(weekMonday);
    sunday.setDate(weekMonday.getDate() + 6);
    const monStr = weekMonday.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const sunStr = sunday.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${monStr} - ${sunStr}`;
  };

  return (
    <div className='space-y-3'>
      {/* Week navigation */}
      <div className='flex items-center justify-between bg-white rounded-lg shadow-sm p-3'>
        <button onClick={prevWeek} className='p-3 hover:bg-gray-100 rounded-full transition text-gray-900' aria-label='Previous week'>
          <ChevronLeft size={20} />
        </button>
        <div className='flex items-center gap-2'>
          <span className='text-sm font-semibold text-gray-900'>
            {formatWeekRange()}
          </span>
          <button onClick={goToThisWeek} className='px-2 py-1 bg-[#178da6] hover:bg-[#14758c] text-white text-xs rounded-lg font-medium transition'>
            This Week
          </button>
        </div>
        <button onClick={nextWeek} className='p-3 hover:bg-gray-100 rounded-full transition text-gray-900' aria-label='Next week'>
          <ChevronRight size={20} />
        </button>
      </div>

      {/* Group indicator for same-named workouts */}
      {groupInfo && (
        <div className='text-xs text-center text-gray-500 bg-gray-50 rounded-lg py-1.5 -mt-1'>
          Best result from {groupInfo.count} sessions ({groupInfo.dateRange})
        </div>
      )}

      {wods.length === 0 ? (
        <div className='bg-white rounded-lg shadow-sm p-8 text-center'>
          <p className='text-gray-500'>No published workouts on this date.</p>
        </div>
      ) : leaderboardItems.length === 0 ? (
        <div className='bg-white rounded-lg shadow-sm p-6 text-center'>
          <p className='text-gray-500 text-sm'>No scoreable items in this workout.</p>
        </div>
      ) : (
        <>
          {/* Controls */}
          <div className='space-y-3'>
            {/* Workout selector */}
            {wods.length > 1 ? (
              <WodDropdown
                wods={wods}
                selectedWodId={selectedWodId}
                workoutTypesMap={workoutTypesMap}
                onSelect={(wodId) => {
                  setSelectedWodId(wodId);
                  const wod = wods.find(w => w.id === wodId);
                  if (wod) {
                    const items = extractLeaderboardItems(wod);
                    setLeaderboardItems(items);
                    setSelectedItemIdx(0);
                  }
                }}
              />
            ) : wods.length === 1 && (
              <div className='w-full px-3 py-2 bg-sky-100 border border-sky-300 rounded-lg text-sm font-medium text-gray-900'>
                {wods[0].session_type || wods[0].title}{wods[0].workout_name ? ` - ${wods[0].workout_name}` : ''}{formatWodSummary(wods[0].sections, workoutTypesMap)}
              </div>
            )}

          {/* Item picker pills */}
          {leaderboardItems.length > 1 && (() => {
            // Check if items span multiple sections — if so, show "WOD pt.X" labels
            const uniqueSections = new Set(leaderboardItems.map(i => i.sectionIndex));
            const isMultiPart = uniqueSections.size > 1;
            // Map sectionIndex to part number (1-based, ordered by first appearance)
            const sectionOrder: number[] = [];
            leaderboardItems.forEach(i => {
              if (!sectionOrder.includes(i.sectionIndex)) sectionOrder.push(i.sectionIndex);
            });

            // Group items by part number
            const groups: { partNum: number; items: { item: typeof leaderboardItems[0]; globalIdx: number }[] }[] = [];
            leaderboardItems.forEach((item, idx) => {
              const partNum = sectionOrder.indexOf(item.sectionIndex) + 1;
              let group = groups.find(g => g.partNum === partNum);
              if (!group) {
                group = { partNum, items: [] };
                groups.push(group);
              }
              group.items.push({ item, globalIdx: idx });
            });

            return (
              <div className='flex gap-2 flex-wrap items-center'>
                {groups.map((group, gi) => (
                  <Fragment key={group.partNum}>
                    {isMultiPart && gi > 0 && (
                      <span className='w-px h-5 bg-gray-300 mx-0.5' />
                    )}
                    {isMultiPart && (
                      <span className='text-[11px] font-semibold text-white'>Pt.{group.partNum}</span>
                    )}
                    {group.items.map(({ item, globalIdx }) => (
                      <button
                        key={`${item.type}-${globalIdx}`}
                        onClick={() => setSelectedItemIdx(globalIdx)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                          selectedItemIdx === globalIdx
                            ? 'bg-[#178da6] text-white'
                            : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </Fragment>
                ))}
              </div>
            );
          })()}

          {/* Section content + benchmark detail preview */}
          {selectedItem && (() => {
            const selectedWodForPreview = wods.find(w => w.id === selectedWodId) || wods[0];
            const section = selectedWodForPreview?.sections[selectedItem.sectionIndex];
            if (!section) return null;

            // If selected item is a benchmark, pull its detail off the JSONB snapshot
            let bmDetail: { name: string; exercises?: string[]; description?: string } | null = null;
            if (selectedItem.type === 'benchmark' && selectedItem.benchmarkId) {
              bmDetail = section.benchmarks?.find(b => b.id === selectedItem.benchmarkId) || null;
            } else if (selectedItem.type === 'forge_benchmark' && selectedItem.benchmarkId) {
              bmDetail = section.forge_benchmarks?.find(b => b.id === selectedItem.benchmarkId) || null;
            }
            const hasBmDesc = !!bmDetail?.description?.trim();
            const hasContent = !!section.content?.trim();
            if (!hasBmDesc && !hasContent) return null;

            return (
              <div className='bg-gray-600 rounded-lg px-3 py-2 text-sm text-white max-h-[160px] overflow-y-auto space-y-1'>
                {hasBmDesc && (
                  <div className='whitespace-pre-wrap text-gray-200'>{bmDetail!.description}</div>
                )}
                {hasContent && (
                  <div className={`whitespace-pre-wrap ${section.monospace ? 'font-mono ' : ''}${hasBmDesc ? 'text-gray-200 border-t border-white/15 pt-1 mt-1' : ''}`}>
                    {section.content}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Filters row */}
          <div className='flex items-center gap-3'>
            {showScalingFilter && (
              <div className='flex gap-1'>
                {(['all', 'rx', 'scaled'] as ScalingFilter[]).map(f => (
                  <button
                    key={f}
                    onClick={() => setScalingFilter(f)}
                    className={`px-3 py-1 rounded text-xs font-medium transition ${
                      scalingFilter === f
                        ? f === 'rx' ? 'bg-green-100 text-green-800 border border-green-300' : f === 'scaled' ? 'bg-orange-100 text-orange-800 border border-orange-300' : 'bg-[#178da6] text-white border border-[#178da6]'
                        : f === 'rx' ? 'bg-gray-200 text-gray-600 border border-transparent hover:bg-green-50 hover:text-green-700 hover:border-green-200' : f === 'scaled' ? 'bg-gray-200 text-gray-600 border border-transparent hover:bg-orange-50 hover:text-orange-700 hover:border-orange-200' : 'bg-gray-200 text-gray-600 border border-transparent hover:bg-gray-300'
                    }`}
                  >
                    {f === 'all' ? 'All' : f === 'rx' ? 'Rx' : 'Scaled'}
                  </button>
                ))}
              </div>
            )}
            <div className='flex gap-1'>
              {(['all', 'M', 'F'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setGenderFilter(f)}
                  className={`px-3 py-1 rounded text-xs font-medium transition ${
                    genderFilter === f
                      ? f === 'M' ? 'bg-blue-200 text-blue-800 border border-blue-300' : f === 'F' ? 'bg-pink-200 text-pink-800 border border-pink-300' : 'bg-[#178da6] text-white border border-[#178da6]'
                      : f === 'M' ? 'bg-gray-200 text-gray-600 border border-transparent hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200' : f === 'F' ? 'bg-gray-200 text-gray-600 border border-transparent hover:bg-pink-50 hover:text-pink-700 hover:border-pink-200' : 'bg-gray-200 text-gray-600 border border-transparent hover:bg-gray-300'
                  }`}
                >
                  {f === 'all' ? 'All' : f}
                </button>
              ))}
            </div>
          </div>
          </div>

          {/* Results table */}
          {(() => {
            // Apply gender filter client-side with re-ranking
            const displayEntries = genderFilter === 'all'
              ? entries
              : entries
                  .filter(e => e.gender === genderFilter)
                  .map((e, i) => ({ ...e, rank: i + 1 }));

            return loading ? (
            <div className='flex justify-center py-8'>
              <div className='animate-spin rounded-full h-6 w-6 border-b-2 border-[#178da6]' />
            </div>
          ) : displayEntries.length === 0 ? (
            <div className='bg-white rounded-lg shadow-sm p-6 text-center'>
              <p className='text-gray-500 text-sm'>No results logged yet.</p>
            </div>
          ) : (
            <div className='bg-white rounded-lg shadow-sm overflow-visible'>
              <table className='w-full'>
                <thead>
                  <tr className='bg-gray-50 text-xs text-gray-500 uppercase rounded-t-lg'>
                    <th className='px-3 py-2 text-left w-10 rounded-tl-lg'>#</th>
                    <th className='px-3 py-2 text-left'>Athlete</th>
                    <th className='px-3 py-2 text-right'>Result</th>
                    {showScalingFilter && <th className='px-1 py-2 text-center w-12'>Scale</th>}
                    <th className='px-1 py-2 text-right'></th>
                    <th className='px-1 py-2 text-right w-14'></th>
                  </tr>
                </thead>
                <tbody>
                  {displayEntries.map(entry => {
                    const isMe = entry.userId === userId;
                    const reaction = getReaction(entry.id);
                    return (
                      <tr
                        key={entry.id}
                        className={`border-t border-gray-100 ${isMe ? 'bg-amber-50' : ''}`}
                      >
                        <td className='px-3 py-2.5'>
                          <span className={`text-sm font-bold ${entry.rank <= 3 ? 'text-amber-600' : 'text-gray-400'}`}>
                            {entry.rank}
                          </span>
                        </td>
                        <td className='px-3 py-2.5'>
                          <span className={`text-sm ${isMe ? 'font-bold text-gray-900' : 'text-gray-700'}`}>
                            {isMe ? 'You' : entry.memberName}
                          </span>
                        </td>
                        <td className='px-3 py-2.5 text-right'>
                          {entry.dnf ? (
                            <span className='text-xs font-bold text-red-500 bg-red-50 px-1.5 py-0.5 rounded'>DNF</span>
                          ) : (
                            <span className='text-sm font-medium text-gray-900'>
                              {isBenchmarkItem ? formatBenchmarkResult(entry, selectedItem?.benchmarkType) : formatResult(entry, activeScoringType, selectedSectionScoringFields)}
                            </span>
                          )}
                          {entry.modified && (
                            <span className='group relative ml-1 inline-block cursor-help align-baseline'>
                              <span className='text-sm font-extrabold text-red-500'>!</span>
                              <span className='pointer-events-none absolute bottom-full right-0 z-50 mb-1 hidden w-max max-w-[200px] whitespace-normal rounded bg-gray-900 px-2 py-1 text-left text-[11px] font-normal leading-snug text-white shadow-lg group-hover:block'>
                                {entry.modifiedNote ? `Movement adapted: ${entry.modifiedNote}` : 'Movement adapted for mobility — see whiteboard'}
                              </span>
                            </span>
                          )}
                        </td>
                        {showScalingFilter && (
                          <td className='px-1 py-2.5 text-center'>
                            <div className='flex items-center justify-center gap-1'>
                              {entry.scalingLevel && showScalingChip1 && (
                                <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                                  isRxLevel(entry.scalingLevel) ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'
                                }`}>
                                  {renderScalingText(entry.scalingLevel)}
                                </span>
                              )}
                              {entry.scalingLevel2 && showScalingChip2 && (
                                <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                                  isRxLevel(entry.scalingLevel2) ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'
                                }`}>
                                  {renderScalingText(entry.scalingLevel2)}
                                </span>
                              )}
                              {entry.scalingLevel3 && showScalingChip3 && (
                                <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                                  isRxLevel(entry.scalingLevel3) ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'
                                }`}>
                                  {renderScalingText(entry.scalingLevel3)}
                                </span>
                              )}
                              {entry.track && (
                                <span className={`text-[10px] font-bold px-1 py-0.5 rounded ${
                                  entry.track === 1 ? 'bg-[#178da6]/10 text-[#178da6]'
                                  : entry.track === 2 ? 'bg-amber-100 text-amber-700'
                                  : 'bg-gray-100 text-gray-500'
                                }`}>
                                  T{entry.track}
                                </span>
                              )}
                            </div>
                          </td>
                        )}
                        <td className='px-1 py-2.5 text-right'>
                          {entry.resultDate && (
                            <span className='text-[10px] text-gray-500'>
                              {new Date(entry.resultDate + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                            </span>
                          )}
                        </td>
                        <td className='px-1 py-2.5 text-right'>
                          <div className='flex items-center justify-end gap-0.5'>
                            {isMe && (
                              <ShareButton
                                data={{
                                  type: selectedItem?.type === 'lift' ? 'lift'
                                    : (selectedItem?.type === 'benchmark' || selectedItem?.type === 'forge_benchmark') ? 'benchmark'
                                    : 'wod_section',
                                  athleteName: entry.memberName,
                                  date: entry.resultDate || mondayStr,
                                  resultLabel: selectedItem?.label || '',
                                  resultValue: isBenchmarkItem ? formatBenchmarkResult(entry, selectedItem?.benchmarkType) : formatResult(entry, activeScoringType, selectedSectionScoringFields),
                                  resultSubLabel: activeScoringType === 'time' ? 'For Time'
                                    : activeScoringType === 'max_time' ? 'Max Time'
                                    : activeScoringType === 'rounds_reps' ? 'AMRAP'
                                    : activeScoringType === 'weight' ? 'Max Load'
                                    : undefined,
                                  isPR: entry.rank === 1,
                                  scalingLevel: entry.scalingLevel,
                                }}
                              />
                            )}
                            <FistBumpButton
                              targetType={reactionTargetType}
                              targetId={entry.id}
                              count={reaction.count}
                              userReacted={reaction.userReacted}
                              reactors={reaction.reactors}
                              onToggle={toggleReaction}
                            />
                          </div>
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
    </div>
  );
}

// ─────────────────────────────────────────────
// All-Time Benchmark Leaderboard
// ─────────────────────────────────────────────

function BenchmarkLeaderboard({ userId }: { userId: string }) {
  const [benchmarks, setBenchmarks] = useState<BenchmarkOption[]>([]);
  const [selectedBenchmark, setSelectedBenchmark] = useState<BenchmarkOption | null>(null);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [scalingFilter, setScalingFilter] = useState<ScalingFilter>('all');
  const [genderFilter, setGenderFilter] = useState<'all' | 'M' | 'F'>('all');
  const [rankBy, setRankBy] = useState<'best' | 'last'>('last');
  const { fetchReactions, toggleReaction, getReaction } = useReactions();

  // Load benchmark list
  useEffect(() => {
    const loadBenchmarks = async () => {
      const [{ data: standard }, { data: forge }] = await Promise.all([
        supabase.from('benchmark_workouts').select('id, name, type, description, exercises').order('name'),
        supabase.from('forge_benchmarks').select('id, name, type, description, exercises').order('name'),
      ]);

      const options: BenchmarkOption[] = [
        ...(standard || []).map(b => ({ ...b, source: 'standard' as const })),
        ...(forge || []).map(b => ({ ...b, source: 'forge' as const })),
      ];
      setBenchmarks(options);
      if (options.length > 0) setSelectedBenchmark(options[0]);
    };
    loadBenchmarks();
  }, []);

  // Load results when benchmark changes
  const loadResults = useCallback(async () => {
    if (!selectedBenchmark) return;

    setLoading(true);
    try {
      // Fetch athlete self-entries from benchmark_results
      const { data: bmResults } = await supabase
        .from('benchmark_results')
        .select('id, user_id, time_result, reps_result, weight_result, scaling_level, scaling_level_2, scaling_level_3, result_date')
        .eq('benchmark_name', selectedBenchmark.name);

      // Fetch coach-entered scores from wod_section_results
      // Step 1: Find WODs with sections referencing this benchmark
      const { data: wods } = await supabase
        .from('wods')
        .select('id, sections')
        .eq('is_published', true);

      const wodSectionPairs: { wodId: string; sectionId: string }[] = [];
      for (const wod of (wods || [])) {
        const sections = (wod.sections || []) as WodSection[];
        for (const section of sections) {
          const hasBm = section.benchmarks?.some(b => b.name === selectedBenchmark.name) ||
                        section.forge_benchmarks?.some(b => b.name === selectedBenchmark.name);
          if (hasBm) {
            wodSectionPairs.push({ wodId: wod.id, sectionId: `${section.id}-content-0` });
          }
        }
      }

      // Step 2: Fetch wod_section_results for matching WODs/sections
      let coachEntries: (RawSectionResult & { member_id?: string })[] = [];
      if (wodSectionPairs.length > 0) {
        const wodIds = [...new Set(wodSectionPairs.map(p => p.wodId))];
        const sectionIds = [...new Set(wodSectionPairs.map(p => p.sectionId))];
        const { data: wsrResults } = await supabase
          .from('wod_section_results')
          .select('id, user_id, member_id, whiteboard_name, time_result, reps_result, weight_result, weight_result_2, weight_result_3, rounds_result, calories_result, metres_result, scaling_level, scaling_level_2, scaling_level_3, track, task_completed, dnf, modified, modified_note, workout_date')
          .in('wod_id', wodIds)
          .in('section_id', sectionIds);
        if (wsrResults) coachEntries = wsrResults as unknown as (RawSectionResult & { member_id?: string })[];
      }

      // Step 3: Merge — coach entries take priority over athlete self-entries
      type BmEntry = { id: string; user_id: string; time_result: string | null; reps_result: number | null; rounds_result?: number | null; weight_result: number | null; scaling_level: string | null; scaling_level_2?: string | null; scaling_level_3?: string | null; track?: number | null; result_date?: string };

      const whiteboardNameMap: Record<string, string> = {};
      const memberIdNameMap: Record<string, string> = {};

      // Resolve names for member_id-only entries
      const unresolvedMemberIds = coachEntries
        .filter(ce => !ce.user_id && !ce.whiteboard_name && ce.member_id)
        .map(ce => ce.member_id!);
      if (unresolvedMemberIds.length > 0) {
        const { data: memberRows } = await supabase
          .rpc('get_member_names', { member_ids: unresolvedMemberIds });
        if (memberRows) {
          for (const m of memberRows as { id: string; display_name: string | null; name: string | null }[]) {
            memberIdNameMap[m.id] = m.display_name || m.name || 'Unknown';
          }
        }
      }

      // Coach entries take priority: exclude benchmark_results for users that have coach entries
      const coachUserIds = new Set(
        coachEntries.filter(ce => ce.user_id).map(ce => ce.user_id)
      );
      const mergedBm: BmEntry[] = (bmResults || []).filter(r => !coachUserIds.has(r.user_id));

      // Best per user from coach entries (keep only the best per synthetic user_id)
      for (const ce of coachEntries) {
        let syntheticUserId = ce.user_id;
        if (!syntheticUserId && ce.whiteboard_name) {
          syntheticUserId = `wb:${ce.whiteboard_name}`;
        } else if (!syntheticUserId && ce.member_id) {
          syntheticUserId = `member:${ce.member_id}`;
        } else if (!syntheticUserId) {
          syntheticUserId = `unknown:${ce.id}`;
        }
        if (ce.user_id && ce.whiteboard_name) {
          whiteboardNameMap[ce.user_id] = ce.whiteboard_name;
        } else if (!ce.user_id && ce.whiteboard_name) {
          whiteboardNameMap[`wb:${ce.whiteboard_name}`] = ce.whiteboard_name;
        }
        mergedBm.push({
          id: ce.id,
          user_id: syntheticUserId,
          time_result: ce.time_result ?? null,
          reps_result: ce.reps_result ?? null,
          rounds_result: ce.rounds_result ?? null,
          weight_result: ce.weight_result ?? null,
          scaling_level: ce.scaling_level ?? null,
          scaling_level_2: ce.scaling_level_2 ?? null,
          scaling_level_3: ce.scaling_level_3 ?? null,
          track: ce.track ?? null,
          result_date: ce.workout_date ?? undefined,
        });
      }

      if (mergedBm.length === 0) {
        setEntries([]);
        setLoading(false);
        return;
      }

      // Filter by scaling
      let filtered = mergedBm;
      if (scalingFilter === 'rx') {
        filtered = filtered.filter(r => isRxLevel(r.scaling_level));
      } else if (scalingFilter === 'scaled') {
        filtered = filtered.filter(r => r.scaling_level && !isRxLevel(r.scaling_level));
      }

      // Resolve names
      const allUserIds = [...new Set(filtered.map(r => r.user_id))];
      const realUserIds = allUserIds.filter(id => !id.includes(':'));
      const memberNames: Record<string, string> = {};
      const memberGenders: Record<string, string | null> = {};
      const memberAges: Record<string, number | null> = {};
      if (realUserIds.length > 0) {
        const { data: members } = await supabase
          .rpc('get_member_names', { member_ids: realUserIds });
        if (members) {
          for (const m of members as { id: string; display_name: string | null; name: string | null; gender: string | null; age: number | null }[]) {
            memberNames[m.id] = m.display_name || m.name || 'Unknown';
            memberGenders[m.id] = m.gender;
            memberAges[m.id] = m.age ?? null;
          }
        }
      }
      // Inject whiteboard name fallbacks
      for (const [uid, wbName] of Object.entries(whiteboardNameMap)) {
        if (!memberNames[uid]) memberNames[uid] = wbName;
      }
      for (const [memberId, name] of Object.entries(memberIdNameMap)) {
        memberNames[`member:${memberId}`] = name;
      }

      const ranked = rankBenchmarkResults(filtered, memberNames, selectedBenchmark.type, memberGenders, memberAges, rankBy);
      setEntries(ranked);

      if (ranked.length > 0) {
        fetchReactions(ranked.map(e => ({ targetType: 'benchmark_result', targetId: e.id })));
      }
    } catch (err) {
      console.error('Error loading benchmark leaderboard:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedBenchmark, scalingFilter, fetchReactions, rankBy]);

  useEffect(() => { loadResults(); }, [loadResults]);

  return (
    <div className='space-y-3'>
      {/* Benchmark picker */}
      <BenchmarkDropdown benchmarks={benchmarks} selectedBenchmark={selectedBenchmark} onSelect={setSelectedBenchmark} />

      {/* Benchmark detail: description */}
      {selectedBenchmark?.description?.trim() && (
        <div className='bg-gray-600 rounded-lg px-3 py-2 text-sm text-white max-h-[160px] overflow-y-auto space-y-1'>
          <div className='whitespace-pre-wrap text-gray-200'>{selectedBenchmark.description}</div>
        </div>
      )}

      {/* Filters row */}
      <div className='flex items-center gap-3'>
        <div className='flex gap-1'>
          {(['all', 'rx', 'scaled'] as ScalingFilter[]).map(f => (
            <button
              key={f}
              onClick={() => setScalingFilter(f)}
              className={`px-3 py-1 rounded text-xs font-medium transition ${
                scalingFilter === f
                  ? f === 'rx' ? 'bg-green-100 text-green-800 border border-green-300' : f === 'scaled' ? 'bg-orange-100 text-orange-800 border border-orange-300' : 'bg-[#178da6] text-white border border-[#178da6]'
                  : f === 'rx' ? 'bg-gray-200 text-gray-600 border border-transparent hover:bg-green-50 hover:text-green-700 hover:border-green-200' : f === 'scaled' ? 'bg-gray-200 text-gray-600 border border-transparent hover:bg-orange-50 hover:text-orange-700 hover:border-orange-200' : 'bg-gray-200 text-gray-600 border border-transparent hover:bg-gray-300'
              }`}
            >
              {f === 'all' ? 'All' : f === 'rx' ? 'Rx' : 'Scaled'}
            </button>
          ))}
        </div>
        <div className='flex gap-1'>
          {(['all', 'M', 'F'] as const).map(f => (
            <button
              key={f}
              onClick={() => setGenderFilter(f)}
              className={`px-3 py-1 rounded text-xs font-medium transition ${
                genderFilter === f
                  ? f === 'M' ? 'bg-blue-200 text-blue-800 border border-blue-300' : f === 'F' ? 'bg-pink-200 text-pink-800 border border-pink-300' : 'bg-[#178da6] text-white border border-[#178da6]'
                  : f === 'M' ? 'bg-gray-200 text-gray-600 border border-transparent hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200' : f === 'F' ? 'bg-gray-200 text-gray-600 border border-transparent hover:bg-pink-50 hover:text-pink-700 hover:border-pink-200' : 'bg-gray-200 text-gray-600 border border-transparent hover:bg-gray-300'
              }`}
            >
              {f === 'all' ? 'All' : f}
            </button>
          ))}
        </div>
      </div>

      {/* Results table */}
      {(() => {
        const displayEntries = genderFilter === 'all'
          ? entries
          : entries
              .filter(e => e.gender === genderFilter)
              .map((e, i) => ({ ...e, rank: i + 1 }));

        return loading ? (
        <div className='flex justify-center py-8'>
          <div className='animate-spin rounded-full h-6 w-6 border-b-2 border-[#178da6]' />
        </div>
      ) : displayEntries.length === 0 ? (
        <div className='bg-white rounded-lg shadow-sm p-6 text-center'>
          <Trophy size={32} className='mx-auto text-gray-400 mb-2' />
          <p className='text-gray-500 text-sm'>No results logged for this benchmark yet.</p>
        </div>
      ) : (
        <div className='bg-white rounded-lg shadow-sm overflow-visible'>
          <table className='w-full'>
            <thead>
              <tr className='bg-gray-50 text-xs text-gray-500 uppercase rounded-t-lg'>
                <th className='px-3 py-2 text-left w-10 rounded-tl-lg'>#</th>
                <th className='px-3 py-2 text-left w-full'>Athlete</th>
                <th className='px-3 py-2 text-right whitespace-nowrap'>
                  <button
                    type='button'
                    onClick={() => setRankBy('best')}
                    className={`uppercase transition ${rankBy === 'best' ? 'text-[#178da6] font-bold underline underline-offset-4' : 'text-gray-500 hover:text-gray-700'}`}
                    title='Rank by best result'
                  >
                    Best
                  </button>
                </th>
                <th className='pl-2 pr-3 py-2 text-right whitespace-nowrap'>
                  <button
                    type='button'
                    onClick={() => setRankBy('last')}
                    className={`uppercase transition ${rankBy === 'last' ? 'text-[#178da6] font-bold underline underline-offset-4' : 'text-gray-500 hover:text-gray-700'}`}
                    title='Rank by last result'
                  >
                    Last
                  </button>
                </th>
                <th className='px-1 py-2 text-right w-14 rounded-tr-lg'></th>
              </tr>
            </thead>
            <tbody>
              {displayEntries.map(entry => {
                const isMe = entry.userId === userId;
                const reaction = getReaction(entry.id);
                return (
                  <tr
                    key={entry.id}
                    className={`border-t border-gray-100 ${isMe ? 'bg-amber-50' : ''}`}
                  >
                    <td className='px-3 py-2.5'>
                      <span className={`text-sm font-bold ${entry.rank <= 3 ? 'text-amber-600' : 'text-gray-400'}`}>
                        {entry.rank}
                      </span>
                    </td>
                    <td className='px-3 py-2.5'>
                      <span className={`text-sm ${isMe ? 'font-bold text-gray-900' : 'text-gray-700'}`}>
                        {isMe ? 'You' : entry.memberName}
                      </span>
                    </td>
                    <td className='px-3 py-2.5 text-right align-top'>
                      {entry.dnf ? (
                        <span className='text-xs font-bold text-red-500 bg-red-50 px-1.5 py-0.5 rounded'>DNF</span>
                      ) : (
                        <div className='flex items-start justify-end gap-2'>
                          <div className='flex items-center gap-0.5 flex-wrap justify-end pt-0.5'>
                            {entry.scalingLevel && (
                              <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                                isRxLevel(entry.scalingLevel) ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'
                              }`}>
                                {renderScalingText(entry.scalingLevel)}
                              </span>
                            )}
                            {entry.scalingLevel2 && (
                              <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                                isRxLevel(entry.scalingLevel2) ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'
                              }`}>
                                {renderScalingText(entry.scalingLevel2)}
                              </span>
                            )}
                            {entry.scalingLevel3 && (
                              <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                                isRxLevel(entry.scalingLevel3) ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'
                              }`}>
                                {renderScalingText(entry.scalingLevel3)}
                              </span>
                            )}
                            {entry.track && (
                              <span className={`text-[10px] font-bold px-1 py-0.5 rounded ${
                                entry.track === 1 ? 'bg-[#178da6]/10 text-[#178da6]'
                                : entry.track === 2 ? 'bg-amber-100 text-amber-700'
                                : 'bg-gray-100 text-gray-500'
                              }`}>
                                T{entry.track}
                              </span>
                            )}
                          </div>
                          <div className='flex flex-col items-end'>
                            <span className='text-sm font-medium text-gray-900 whitespace-nowrap'>
                              {formatBenchmarkResult(entry, selectedBenchmark?.type)}
                              {entry.modified && (
                                <span className='group relative ml-1 inline-block cursor-help align-baseline'>
                                  <span className='font-extrabold text-red-500'>!</span>
                                  <span className='pointer-events-none absolute bottom-full right-0 z-50 mb-1 hidden w-max max-w-[200px] whitespace-normal rounded bg-gray-900 px-2 py-1 text-left text-[11px] font-normal leading-snug text-white shadow-lg group-hover:block'>
                                    {entry.modifiedNote ? `Movement adapted: ${entry.modifiedNote}` : 'Movement adapted for mobility — see whiteboard'}
                                  </span>
                                </span>
                              )}
                            </span>
                            {entry.resultDate && (
                              <span className='text-[10px] text-gray-500 whitespace-nowrap'>
                                {new Date(entry.resultDate + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className='pl-2 pr-3 py-2.5 text-right align-top'>
                      {entry.lastResult && entry.lastResult !== '-' ? (
                        <div className='flex items-start justify-end gap-2'>
                          <div className='flex items-center gap-0.5 flex-wrap justify-end pt-0.5'>
                            {entry.lastScalingLevel && (
                              <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                                isRxLevel(entry.lastScalingLevel) ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'
                              }`}>
                                {renderScalingText(entry.lastScalingLevel)}
                              </span>
                            )}
                            {entry.lastScalingLevel2 && (
                              <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                                isRxLevel(entry.lastScalingLevel2) ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'
                              }`}>
                                {renderScalingText(entry.lastScalingLevel2)}
                              </span>
                            )}
                            {entry.lastScalingLevel3 && (
                              <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                                isRxLevel(entry.lastScalingLevel3) ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'
                              }`}>
                                {renderScalingText(entry.lastScalingLevel3)}
                              </span>
                            )}
                            {entry.lastTrack && (
                              <span className={`text-[10px] font-bold px-1 py-0.5 rounded ${
                                entry.lastTrack === 1 ? 'bg-[#178da6]/10 text-[#178da6]'
                                : entry.lastTrack === 2 ? 'bg-amber-100 text-amber-700'
                                : 'bg-gray-100 text-gray-500'
                              }`}>
                                T{entry.lastTrack}
                              </span>
                            )}
                          </div>
                          <div className='flex flex-col items-end'>
                            <span className='text-sm font-medium text-gray-900 whitespace-nowrap'>{entry.lastResult}</span>
                            {entry.lastResultDate && (
                              <span className='text-[10px] text-gray-500 whitespace-nowrap'>
                                {new Date(entry.lastResultDate + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className='text-xs text-gray-400'>—</span>
                      )}
                    </td>
                    <td className='px-1 py-2.5 text-right'>
                      <div className='flex items-center justify-end gap-0.5'>
                        {isMe && selectedBenchmark && (
                          <ShareButton
                            data={{
                              type: 'benchmark',
                              athleteName: entry.memberName,
                              date: entry.resultDate || '',
                              resultLabel: selectedBenchmark.name,
                              resultValue: formatBenchmarkResult(entry, selectedBenchmark.type),
                              resultSubLabel: selectedBenchmark.type,
                              isPR: entry.rank === 1,
                              scalingLevel: entry.scalingLevel,
                            }}
                          />
                        )}
                        <FistBumpButton
                          targetType='benchmark_result'
                          targetId={entry.id}
                          count={reaction.count}
                          userReacted={reaction.userReacted}
                          reactors={reaction.reactors}
                          onToggle={toggleReaction}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
      })()}
    </div>
  );
}
