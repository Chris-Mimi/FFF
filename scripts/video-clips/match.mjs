// Read-only: exercises matching a pattern, with description, tags and Planner groups.
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local', quiet: true });
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const re = new RegExp(process.argv[2], 'i');
const all = [];
for (let from = 0; ; from += 1000) {
  const d = must(await supabase.from('exercises').select('*').order('id').range(from, from + 999));
  all.push(...d);
  if (d.length < 1000) break;
}
const inText = process.argv.includes('--text');
const hits = all.filter(e => re.test(e.name) || re.test(e.display_name ?? '') || (inText && re.test(e.description ?? '')));
const links = must(await supabase.from('movement_pattern_exercises').select('exercise_id, movement_patterns(name)').in('exercise_id', hits.map(h => h.id)));
console.log(`${all.length} exercises, ${hits.length} hits`);
for (const e of hits) {
  const g = links.filter(l => l.exercise_id === e.id).map(l => l.movement_patterns?.name).join(', ') || 'no group';
  console.log(`\n${e.display_name} {${e.name}} [${e.category} / ${e.subcategory}] group: ${g}\n  video: ${e.video_url || 'NONE'}\n  tags: ${JSON.stringify(e.tags)} parts: ${JSON.stringify(e.body_parts)} ${e.difficulty} warmup:${e.is_warmup} stretch:${e.is_stretch}\n  ${e.description ?? 'NO DESCRIPTION'}`);
}
