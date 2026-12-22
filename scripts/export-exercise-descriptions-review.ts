/**
 * Review file of ALL exercise descriptions, straight from the live library (S449).
 * One section per category, exercises A–Z, name + description.
 *
 *   npx tsx scripts/export-exercise-descriptions-review.ts
 *
 * Writes: Chris Notes/Forge app documentation/Exercise descriptions review.md
 * Read-only on the database. Re-run any time to refresh the file.
 */
import { writeFileSync } from 'fs';
import * as dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.local' });

const OUT = 'Chris Notes/Forge app documentation/Exercise descriptions review.md';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Missing Supabase env vars');
const db = createClient(url, key);

interface Row {
  name: string;
  display_name: string | null;
  category: string | null;
  description: string | null;
}

async function main() {
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from('exercises')
      .select('name, display_name, category, description')
      .order('id')
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }

  const byCategory = new Map<string, Row[]>();
  for (const r of rows) {
    const cat = r.category?.trim() || 'Uncategorised';
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat)!.push(r);
  }
  const title = (r: Row) => (r.display_name?.trim() || r.name).trim();
  const categories = [...byCategory.keys()].sort((a, b) => a.localeCompare(b));

  const today = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
  const empty = rows.filter((r) => !r.description?.trim()).length;

  const out: string[] = [
    '# Exercise descriptions — review',
    '',
    `Generated ${today} from the live Exercise Library: ${rows.length} exercises, ${empty} without a description.`,
    'To refresh, ask Claude to re-run `scripts/export-exercise-descriptions-review.ts`. Edits go in the app, not in this file.',
    '',
    '## Contents',
    '',
    ...categories.map((c) => `- ${c} (${byCategory.get(c)!.length})`),
    '',
  ];

  for (const cat of categories) {
    const list = byCategory.get(cat)!.sort((a, b) => title(a).localeCompare(title(b)));
    out.push('---', '', `## ${cat} (${list.length})`, '');
    for (const r of list) {
      const text = r.description?.trim().replace(/\s*\n\s*/g, ' / ') || '_(no description)_';
      out.push(`**${title(r)}**`, text, '');
    }
  }

  writeFileSync(OUT, out.join('\n'));
  console.log(`Wrote ${OUT}: ${rows.length} exercises, ${categories.length} categories, ${empty} empty`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
