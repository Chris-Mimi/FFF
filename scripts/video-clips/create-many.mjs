// Creates exercises from a JSON file [{group, row}] and adds each to its Planner group. All checks run before any write.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(process.cwd() + '/package.json');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local', quiet: true });
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const items = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const dup = must(await supabase.from('exercises').select('name').in('name', items.map(i => i.row.name)));
if (dup.length) throw new Error('Already exists: ' + dup.map(d => d.name).join(', '));
const gid = {};
for (const { group, row } of items) {
  for (const eq of row.equipment) {
    if (!must(await supabase.from('exercises').select('id').contains('equipment', [eq]).limit(1)).length) throw new Error(`Unknown equipment ${eq}`);
  }
  const g = must(await supabase.from('movement_patterns').select('id').eq('name', group));
  if (g.length !== 1) throw new Error(`${group}: found ${g.length}`);
  gid[group] = g[0].id;
}
for (const { group, row } of items) {
  const made = must(await supabase.from('exercises').insert(row).select('id').single());
  const last = must(await supabase.from('movement_pattern_exercises').select('sort_order').eq('pattern_id', gid[group])
    .order('sort_order', { ascending: false, nullsFirst: false }).limit(1));
  must(await supabase.from('movement_pattern_exercises').insert({ pattern_id: gid[group], exercise_id: made.id, sort_order: (last[0]?.sort_order ?? 0) + 1 }).select('id'));
  const b = must(await supabase.from('exercises').select('display_name, video_url, description, movement_pattern_exercises(movement_patterns(name))').eq('id', made.id).single());
  console.log(`${b.display_name} | ${b.video_url} | ${b.movement_pattern_exercises.map(m => m.movement_patterns.name).join(', ')}\n    ${b.description}`);
}
