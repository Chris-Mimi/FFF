/**
 * Read-only: exercises whose video can't play inside the app (opens in a new
 * tab instead), grouped by site. Uses the app's own getEmbedUrl check.
 *
 * Usage: npx tsx scripts/list-unplayable-videos.ts
 */

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { getEmbedUrl } from '../utils/video-helpers';

dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

interface Row { name: string; display_name: string | null; category: string | null; video_url: string }

function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^(www|m)\./, '');
  } catch {
    return '(not a web link)';
  }
}

async function main() {
  const rows: Row[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('exercises')
      .select('name, display_name, category, video_url')
      .not('video_url', 'is', null)
      .neq('video_url', '')
      .order('name')
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data as Row[]));
    if (data.length < PAGE) break;
  }

  const bySite = new Map<string, Row[]>();
  for (const row of rows) {
    if (getEmbedUrl(row.video_url).type !== 'unknown') continue;
    const site = siteOf(row.video_url);
    bySite.set(site, [...(bySite.get(site) ?? []), row]);
  }

  const shorts = rows.filter(r => getEmbedUrl(r.video_url).isPortrait);
  const total = [...bySite.values()].reduce((sum, list) => sum + list.length, 0);
  console.log(`With video: ${rows.length} · Shorts: ${shorts.length} · can't play in app: ${total}`);
  console.log(`Shorts sample: ${shorts.slice(0, 2).map(r => `${r.name} → ${getEmbedUrl(r.video_url).embedUrl}`).join(' | ')}`);
  for (const [site, list] of [...bySite].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`\n${site} (${list.length})`);
    for (const r of list) {
      console.log(`  ${r.display_name || r.name}${r.display_name && r.display_name !== r.name ? ` {${r.name}}` : ''} [${r.category ?? '-'}] ${r.video_url}`);
    }
  }
}

main().catch(err => { console.error(err); process.exit(1); });
