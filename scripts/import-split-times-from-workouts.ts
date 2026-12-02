/**
 * S440 — copy coach-entered workout scores into Toolkit → Split Times
 * (pacing_tasks + pacing_scores). Reusable for any movement: one JSON config
 * per run in `split-times/`.
 *
 *   npx tsx scripts/import-split-times-from-workouts.ts split-times/<file>.json            # dry run
 *   npx tsx scripts/import-split-times-from-workouts.ts split-times/<file>.json --commit   # writes
 *
 * Config:
 * {
 *   "title": "Row 2km, Ski 2km or Airbike 5km Speed Test",  // part of the workout name (case-insensitive)
 *   "since": "2026-10-01", "until": "2026-12-31",           // optional date window
 *   "category": "Ergs",                                      // Split Times category for NEW tasks
 *   "round_phase": "single", "round_place": null,            // optional, default "single" / null (= No rounds)
 *   "tasks": [
 *     { "source": "Concept 2 SkiErg: 2km", "movement": "C2 SkiErg", "amount": "2000 m" },
 *     { "sectionType": "WOD Pt.2", "movement": "C2 Rower", "amountF": "800 m", "amountM": "1000 m", "note": "…" }
 *   ]
 * }
 *  - `source` = name of a Forge Benchmark / Benchmark / Lift attached to the section (preferred).
 *    `sectionType` = the section heading ("WOD Pt.1"), for workouts with nothing attached.
 *  - `movement` must be an Exercise Library name. An existing task with the same movement + amounts
 *    is reused; otherwise a new one is created.
 *
 * Calorie tasks + scores read from a whiteboard photo (S440):
 *   task: { "key": "ski", "movement": "C2 SkiErg", "amount": "3 min", "scoreType": "calories",
 *           "round_phase": "first", "round_place": "first" }      // per-task "when" overrides the top-level one
 *   "manual": [ { "task": "ski", "member": "Irene Koffler", "value": 31, "date": "2026-11-30", "scaling": null } ]
 *   `value` = calories (or seconds for a time task). `title` may be left out when only `manual` is used.
 *
 * Rules (Split Times, S421): members only — scores without a member (whiteboard names) are skipped
 * and listed. Times use `time_result`; tenths are rounded to the nearest second (the column holds
 * whole seconds). Scaling is copied as entered (blank = Rx). Insert-only, and a score already in
 * Split Times (same task, athlete, date, seconds) is skipped, so re-running is safe.
 */
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { readFileSync } from 'fs';

dotenv.config({ path: '.env.local', quiet: true } as never);
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const COMMIT = process.argv.includes('--commit');
const configPath = process.argv.slice(2).find(a => !a.startsWith('--'));

interface TaskCfg {
  key?: string; source?: string; sectionType?: string;
  movement: string; amount?: string; amountF?: string; amountM?: string; note?: string;
  scoreType?: 'time' | 'calories'; round_phase?: string | null; round_place?: string | null;
}
interface ManualScore { task: string; member: string; value: number; date: string; scaling?: string | null }
interface Config {
  title?: string; since?: string; until?: string; category: string;
  round_phase?: string | null; round_place?: string | null; tasks: TaskCfg[]; manual?: ManualScore[];
}
interface Section {
  id: string; type: string;
  lifts?: { name: string }[]; benchmarks?: { name: string }[]; forge_benchmarks?: { name: string }[];
}

const toSeconds = (t: string): number | null => {
  const parts = t.trim().split(':');
  if (parts.length < 2 || parts.length > 3 || parts.some(p => p === '' || isNaN(Number(p)))) return null;
  const n = parts.map(Number);
  const s = n.length === 3 ? n[0] * 3600 + n[1] * 60 + n[2] : n[0] * 60 + n[1];
  return s > 0 ? Math.round(s) : null;
};
const isCals = (t: TaskCfg) => t.scoreType === 'calories';
const fmt = (s: number, t: TaskCfg) => (isCals(t) ? `${s} cal` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
const label = (t: TaskCfg) => `${t.movement} ${t.amountF || t.amountM ? `♀ ${t.amountF ?? '–'} · ♂ ${t.amountM ?? '–'}` : t.amount ?? ''}${isCals(t) ? ' (calories)' : ''}`.trim();

function sectionMatches(sec: Section, t: TaskCfg) {
  if (t.source) {
    const names = [...(sec.forge_benchmarks ?? []), ...(sec.benchmarks ?? []), ...(sec.lifts ?? [])].map(x => x.name);
    return names.includes(t.source);
  }
  return !!t.sectionType && sec.type === t.sectionType;
}

async function main() {
  if (!configPath) throw new Error('Usage: npx tsx scripts/import-split-times-from-workouts.ts split-times/<file>.json [--commit]');
  const cfg: Config = JSON.parse(readFileSync(configPath, 'utf8'));
  for (const t of cfg.tasks) {
    if (t.source && t.sectionType) throw new Error(`Task "${t.movement}": give only one of source / sectionType`);
    if (!t.source && !t.sectionType && !t.key) throw new Error(`Task "${t.movement}": needs source, sectionType or key (for manual scores)`);
  }
  const phaseOf = (t: TaskCfg) => (t.round_phase !== undefined ? t.round_phase : cfg.round_phase === undefined ? 'single' : cfg.round_phase);
  const placeOf = (t: TaskCfg) => (t.round_place !== undefined ? t.round_place : cfg.round_place ?? null);

  // Workouts
  let wodRows: { id: string; date: string; session_type: string; workout_name: string; sections: unknown }[] = [];
  if (cfg.title) {
    const pattern = `%${cfg.title.replace(/[%_\\]/g, m => '\\' + m)}%`;
    let q = sb.from('wods').select('id, date, session_type, workout_name, sections').ilike('workout_name', pattern).order('date');
    if (cfg.since) q = q.gte('date', cfg.since);
    if (cfg.until) q = q.lte('date', cfg.until);
    const wods = await q;
    if (wods.error) throw wods.error;
    wodRows = wods.data;
    console.log(`${wodRows.length} workout(s) match "${cfg.title}"`);
  }

  // Exercise library (paged — table is near the 1,000-row cap)
  const exercises: { id: string; name: string; display_name: string | null }[] = [];
  for (let f = 0; ; f += 1000) {
    const r = await sb.from('exercises').select('id, name, display_name').range(f, f + 999);
    if (r.error) throw r.error;
    exercises.push(...r.data);
    if (r.data.length < 1000) break;
  }
  const exerciseId = (name: string) => {
    const hits = exercises.filter(e => e.name === name || e.display_name === name);
    if (hits.length !== 1) throw new Error(`Exercise "${name}" matched ${hits.length} library rows`);
    return hits[0].id;
  };
  cfg.tasks.forEach(t => exerciseId(t.movement));

  type Row = { memberId: string; seconds: number; raw: string; scaling: string | null; date: string; wod: string };
  const byTask = new Map<TaskCfg, Row[]>(cfg.tasks.map(t => [t, []]));
  const problems: string[] = [];

  for (const wod of wodRows) {
    const where = `${wod.date} ${wod.session_type}`;
    const secTask = new Map<string, TaskCfg>();
    for (const sec of (wod.sections ?? []) as Section[]) {
      const hits = cfg.tasks.filter(t => (t.source || t.sectionType) && sectionMatches(sec, t));
      if (hits.length > 1) throw new Error(`${where}: section "${sec.type}" matches ${hits.length} tasks`);
      if (hits[0]) secTask.set(sec.id, hits[0]);
    }
    const wsr = await sb.from('wod_section_results')
      .select('section_id, member_id, whiteboard_name, time_result, scaling_level, workout_date')
      .eq('wod_id', wod.id);
    if (wsr.error) throw wsr.error;
    const unmapped = new Map<string, number>();
    for (const r of wsr.data) {
      const baseId = String(r.section_id).replace(/-content-\d+$/, '');
      const task = secTask.get(baseId);
      if (!task) { unmapped.set(baseId, (unmapped.get(baseId) ?? 0) + 1); continue; }
      if (isCals(task)) throw new Error(`Task "${label(task)}": calorie tasks can only take manual scores`);
      if (!r.member_id) { problems.push(`${where}: skipped "${r.whiteboard_name}" (no member) ${r.time_result ?? ''}`); continue; }
      const seconds = r.time_result ? toSeconds(r.time_result) : null;
      if (!seconds) { problems.push(`${where}: skipped member ${r.member_id} — no readable time ("${r.time_result ?? ''}")`); continue; }
      byTask.get(task)!.push({ memberId: r.member_id, seconds, raw: r.time_result, scaling: r.scaling_level ?? null, date: r.workout_date ?? wod.date, wod: where });
    }
    for (const [sid, n] of unmapped) {
      const type = ((wod.sections ?? []) as Section[]).find(s => s.id === sid)?.type ?? sid;
      problems.push(`${where}: ${n} score(s) in "${type}" not matched to any task — not imported`);
    }
  }

  // Members (paged) — names for the report + resolving manual scores
  const allMembers: { id: string; name: string; display_name: string | null }[] = [];
  for (let f = 0; ; f += 1000) {
    const r = await sb.from('members').select('id, name, display_name').range(f, f + 999);
    if (r.error) throw r.error;
    allMembers.push(...r.data);
    if (r.data.length < 1000) break;
  }
  const names = new Map(allMembers.map(x => [x.id, x.display_name || x.name]));

  for (const m of cfg.manual ?? []) {
    const task = cfg.tasks.find(t => t.key === m.task);
    if (!task) throw new Error(`Manual score for ${m.member}: no task with key "${m.task}"`);
    const hits = allMembers.filter(x => x.name === m.member || x.display_name === m.member);
    if (hits.length !== 1) throw new Error(`Manual score: member "${m.member}" matched ${hits.length} rows`);
    if (!(m.value > 0) || !Number.isInteger(m.value)) throw new Error(`Manual score for ${m.member}: value must be a whole number > 0`);
    byTask.get(task)!.push({ memberId: hits[0].id, seconds: m.value, raw: String(m.value), scaling: m.scaling ?? null, date: m.date, wod: `${m.date} (manual)` });
  }

  // Existing tasks + scores
  const existingTasks = await sb.from('pacing_tasks').select('id, movement, amount, amount_female, amount_male, score_type');
  if (existingTasks.error) throw existingTasks.error;
  const findTask = (t: TaskCfg) => existingTasks.data.find(x =>
    x.movement === t.movement && (x.score_type ?? 'time') === (t.scoreType ?? 'time') && (x.amount ?? null) === (t.amountF || t.amountM ? null : t.amount ?? null) &&
    (x.amount_female ?? null) === (t.amountF ?? null) && (x.amount_male ?? null) === (t.amountM ?? null));

  let toWrite = 0;
  const plan: { t: TaskCfg; taskId: string | null; rows: Row[] }[] = [];
  for (const t of cfg.tasks) {
    const existing = findTask(t);
    let rows = byTask.get(t)!;
    if (existing) {
      const s = await sb.from('pacing_scores').select('member_id, score_date, time_seconds, calories').eq('task_id', existing.id);
      if (s.error) throw s.error;
      const have = new Set(s.data.map(x => `${x.member_id}|${x.score_date}|${isCals(t) ? x.calories : x.time_seconds}`));
      const before = rows.length;
      rows = rows.filter(r => !have.has(`${r.memberId}|${r.date}|${r.seconds}`));
      if (before !== rows.length) problems.push(`${label(t)}: ${before - rows.length} score(s) already in Split Times — skipped`);
    }
    rows.sort((a, b) => (isCals(t) ? b.seconds - a.seconds : a.seconds - b.seconds));
    plan.push({ t, taskId: existing?.id ?? null, rows });
    toWrite += rows.length;
    console.log(`\n${label(t)} — ${existing ? 'existing task' : 'NEW task'} — ${rows.length} score(s) to add — when: ${phaseOf(t) ?? '–'} / ${placeOf(t) ?? '–'}`);
    if (t.note) console.log(`  note: ${t.note}`);
    for (const r of rows) {
      console.log(`  ${(names.get(r.memberId) ?? r.memberId).padEnd(26)} ${fmt(r.seconds, t).padStart(7)}  (${r.raw})  ${r.scaling ?? 'Rx'}  ${r.wod}`);
    }
  }
  if (problems.length) console.log('\nNOTES:\n  ' + problems.join('\n  '));
  console.log(`\nTOTAL: ${toWrite} score(s)`);
  if (!COMMIT) { console.log('Dry run. Re-run with --commit to write.'); return; }

  for (const p of plan) {
    if (!p.rows.length) continue;
    let taskId = p.taskId;
    if (!taskId) {
      const ins = await sb.from('pacing_tasks').insert({
        exercise_id: exerciseId(p.t.movement), movement: p.t.movement,
        amount: p.t.amountF || p.t.amountM ? null : p.t.amount ?? null,
        amount_female: p.t.amountF ?? null, amount_male: p.t.amountM ?? null,
        category: cfg.category, note: p.t.note ?? null,
        ...(isCals(p.t) ? { score_type: 'calories' } : {}),
      }).select('id').single();
      if (ins.error) throw ins.error;
      taskId = ins.data.id;
    }
    const s = await sb.from('pacing_scores').insert(p.rows.map(r => ({
      task_id: taskId, member_id: r.memberId,
      ...(isCals(p.t) ? { calories: r.seconds, time_seconds: null } : { time_seconds: r.seconds }),
      scaling: r.scaling, score_date: r.date, round_phase: phaseOf(p.t), round_place: placeOf(p.t),
    })));
    if (s.error) throw s.error;
    console.log(`Wrote ${label(p.t)}: ${p.rows.length}`);
  }
  console.log('Done.');
}

main().catch(err => { console.error(err); process.exit(1); });
