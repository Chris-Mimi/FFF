// Links videos to exercises that have none. Args: name=url ... Stops before writing if any already has a video.
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local', quiet: true });
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const plan = new Map(process.argv.slice(2).map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
const rows = must(await supabase.from('exercises').select('id, name, video_url').in('name', [...plan.keys()]));
if (rows.length !== plan.size) throw new Error(`Expected ${plan.size} exercises, found ${rows.length}`);
for (const r of rows) if (r.video_url) throw new Error(`${r.name} already has a video: ${r.video_url}`);
for (const r of rows) {
  const done = must(await supabase.from('exercises').update({ video_url: plan.get(r.name) }).eq('id', r.id).select('display_name, video_url'));
  if (done.length !== 1) throw new Error(`${r.name}: updated ${done.length} rows`);
  console.log(`${done[0].display_name} | ${done[0].video_url}`);
}
