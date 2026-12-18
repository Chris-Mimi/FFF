/**
 * Exercise description rewrite (S445) — textbook style → how-to style.
 * Style guide + workflow: memory-bank/exercise-descriptions-todo.md
 *
 *   npx tsx scripts/exercise-descriptions.ts remaining
 *       counts per category
 *   npx tsx scripts/exercise-descriptions.ts remaining "Recovery & Stretching"
 *       names + current texts still to rewrite in that category
 *   npx tsx scripts/exercise-descriptions.ts save <drafts.md> [--commit]
 *       dry run by default; updates ONLY exercises.description, one row by id
 *
 * Draft format (notes after the closing ** are ignored):
 *   **1. Child's Pose**
 *   > Kneel on the floor ...
 *
 * An exercise counts as "remaining" while its live text still matches the old
 * text (hash in the backlog). Once rewritten — by us or by a coach in the app —
 * it drops off the list and `save` will not overwrite it.
 */
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import * as dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.local' });

interface BacklogRow {
  id: string;
  title: string;
  category: string;
  kind: 'rewrite' | 'mixed' | 'empty';
  oldHash: string;
}

const BACKLOG = 'memory-bank/exercise-descriptions-backlog.json';
const MAX_LENGTH = 1000; // limit of the Description field in the app

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Missing Supabase env vars');
const db = createClient(url, key);

const hash = (s: string | null) => createHash('md5').update(s ?? '').digest('hex');

async function fetchLive(): Promise<Map<string, string | null>> {
  const live = new Map<string, string | null>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('exercises').select('id, description').order('id').range(from, from + 999);
    if (error) throw error;
    for (const r of data) live.set(r.id, r.description);
    if (data.length < 1000) return live;
  }
}

async function main() {
  const [command, arg, flag] = process.argv.slice(2);
  const backlog: BacklogRow[] = JSON.parse(readFileSync(BACKLOG, 'utf8'));
  const live = await fetchLive();
  const open = backlog.filter((r) => live.has(r.id) && hash(live.get(r.id) ?? null) === r.oldHash);

  if (command === 'remaining') {
    if (!arg) {
      const counts = new Map<string, number>();
      for (const r of open) counts.set(r.category, (counts.get(r.category) ?? 0) + 1);
      for (const [category, n] of [...counts].sort()) console.log(`${n}\t${category}`);
      console.log(`${open.length}\tTOTAL (of ${backlog.length})`);
      return;
    }
    const rows = open.filter((r) => r.category === arg);
    rows.forEach((r, i) => console.log(`${i + 1}. ${r.title} [${r.kind}] ${(live.get(r.id) ?? '').replace(/\s*\n\s*/g, ' / ')}`));
    console.log(`${rows.length} remaining in ${arg}`);
    return;
  }

  if (command === 'save' && arg) {
    const drafts = [...readFileSync(arg, 'utf8').matchAll(/^\*\*\d+\. (.+?)\*\*[^\n]*\n> (.+)$/gm)];
    const headings = [...readFileSync(arg, 'utf8').matchAll(/^\*\*\d+\. /gm)].length;
    if (drafts.length === 0 || drafts.length !== headings) {
      throw new Error(`${headings} headings but ${drafts.length} texts — check the draft format`);
    }
    const plan = drafts.map(([, title, text]) => {
      const hits = backlog.filter((r) => r.title === title.trim());
      if (hits.length !== 1) throw new Error(`"${title}": ${hits.length} matches in the backlog`);
      if (text.trim().length > MAX_LENGTH) throw new Error(`"${title}": over ${MAX_LENGTH} characters`);
      return { row: hits[0], text: text.trim() };
    });
    if (new Set(plan.map((p) => p.row.id)).size !== plan.length) throw new Error('Same exercise twice in the draft');

    const commit = flag === '--commit';
    let done = 0;
    for (const { row, text } of plan) {
      if (!open.includes(row)) {
        console.log(`SKIPPED (already rewritten or edited): ${row.title}`);
        continue;
      }
      if (commit) {
        const { data, error } = await db.from('exercises').update({ description: text }).eq('id', row.id).select('description');
        if (error) throw error;
        if (data.length !== 1 || data[0].description !== text) throw new Error(`${row.title}: not saved as expected`);
      }
      done++;
    }
    console.log(`${commit ? 'SAVED + read back' : 'DRY RUN, ready'}: ${done}/${plan.length}`);
    return;
  }

  console.log('Usage: remaining [category] | save <drafts.md> [--commit]');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
