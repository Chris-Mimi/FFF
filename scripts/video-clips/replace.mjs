// Replaces videos. Args: file.json = [{name, old, url}]. Refuses unless the current link matches `old`
// AND the old video id is already in Chris's list (hard rule: never lose a replaced link).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(process.cwd() + '/package.json');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local', quiet: true });
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const list = fs.readFileSync('Chris Notes/AA frequently used files/Showcase videos with timestamps.md', 'utf8');
const rows = must(await supabase.from('exercises').select('id, name, video_url').in('name', plan.map(p => p.name)));
if (rows.length !== plan.length) throw new Error(`Expected ${plan.length} exercises, found ${rows.length}`);
for (const p of plan) {
  const r = rows.find(x => x.name === p.name);
  if (r.video_url !== p.old) throw new Error(`${p.name}: current video is ${r.video_url}`);
  const id = p.old.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/)?.[1];
  if (!id || !list.includes(id)) throw new Error(`${p.name}: old link is not in the list yet`);
}
for (const p of plan) {
  const done = must(await supabase.from('exercises').update({ video_url: p.url }).eq('name', p.name).select('display_name, video_url'));
  if (done.length !== 1) throw new Error(`${p.name}: updated ${done.length} rows`);
  console.log(`${done[0].display_name} | ${done[0].video_url}`);
}
