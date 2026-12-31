// Turns "Showcase videos with timestamps.md" into a coloured HTML page next to it,
// and into lib/coach/own-videos.json for the "My Videos" section on the Refs page.
// The .md is the source: edit that, then run `node scripts/build-video-list-page.mjs`.
import fs from 'node:fs';

const BASE = 'Chris Notes/AA frequently used files/Showcase videos with timestamps';
const lines = fs.readFileSync(`${BASE}.md`, 'utf8').split('\n');

const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const link = (url, text, cls) => `<a class="${cls}" href="${url}" target="_blank" rel="noopener">${text}</a>`;

// Named links are other channels' videos (unless marked "own clip"), bare links are always Chris's own.
const inline = s => esc(s).replace(
  /\[([^\]]+)\]\((https:[^)]+)\)|(https:\/\/[^\s|)]+)|\[(\d+:\d+)\]|\*\*(.+?)\*\*/g,
  (_, text, url, bare, time, bold) => {
    if (url) return link(url, text, text.includes('own clip') ? 'own' : 'ext');
    if (bare) return link(bare, bare, 'own');
    if (time) return `<span class="time">[${time}]</span>`;
    return `<strong>${bold}</strong>`;
  });

const html = [];
let open = null; // 'ul' | 'table'
const close = () => {
  if (open) html.push(open === 'table' ? '</tbody></table></div>' : '</ul>');
  open = null;
};
for (const line of lines) {
  const heading = line.match(/^(#+) (.*)/);
  if (line.startsWith('|')) {
    if (/^\|:?-/.test(line)) continue;
    const cells = line.slice(1, line.lastIndexOf('|')).split('|').map(c => inline(c.trim()));
    if (open !== 'table') {
      close();
      open = 'table';
      html.push(`<div class="scroll"><table class="c${cells.length}"><thead><tr>${cells.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>`);
    } else html.push(`<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`);
  } else if (line.startsWith('- ')) {
    if (open !== 'ul') { close(); open = 'ul'; html.push('<ul>'); }
    html.push(`<li>${inline(line.slice(2))}</li>`);
  } else {
    close();
    if (heading) html.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
    else if (line.trim() && line !== '---') html.push(`<p>${inline(line)}</p>`);
  }
}
close();

const key = '<p class="key"><strong>Colours:</strong> <span class="own">my YouTube links</span> · <span class="time">[start time]</span> · <span class="ext">videos from other channels</span></p>';
html.splice(1, 0, key);

fs.writeFileSync(`${BASE}.html`, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Own videos with timestamps</title>
<style>
  body { font: 13px/1.4 system-ui, sans-serif; color: #1f2937; background: #fff; max-width: 1150px; margin: 0 auto; padding: 16px; }
  h1 { margin-top: 32px; font-size: 20px; border-bottom: 2px solid #0f766e; }
  h1:first-child { margin-top: 0; }
  h2 { margin: 22px 0 2px; font-size: 15px; }
  h2 + p { margin: 0 0 6px; }
  .scroll { overflow-x: auto; }
  table { width: 100%; min-width: 760px; border-collapse: collapse; table-layout: fixed; }
  th, td { text-align: left; vertical-align: top; padding: 3px 8px; border: 1px solid #d1d5db; }
  th { background: #f3f4f6; }
  td:first-child { font-weight: 600; }
  .c3 th:nth-child(1) { width: 34%; } .c3 th:nth-child(2) { width: 30%; }
  .own { color: #0f766e; }
  .time { color: #c2410c; font-weight: 600; white-space: nowrap; }
  .ext { color: #7e22ce; }
</style>
</head>
<body>
${html.join('\n')}
</body>
</html>
`);
console.log(`Written: ${BASE}.html`);

// Data for the app
const parts = { showcase: [], securityCam: [] };
let part = null;
let group = null;
for (const line of lines) {
  if (line.startsWith('# Part A')) part = parts.showcase;
  else if (line.startsWith('# Part B')) part = parts.securityCam;
  else if (line.startsWith('## ')) part.push(group = { title: line.slice(3), rows: [] });
  else if (group && line.startsWith('Posted: ')) {
    [, group.posted, group.url] = line.match(/^Posted: (\S+)\. Full video: (\S+)$/);
  } else if (line.startsWith('| ') && line.includes('https://') && part) {
    const [name, own, old] = line.slice(1, line.lastIndexOf('|')).split('|').map(c => c.trim());
    const [, url, time, note] = own.match(/^(\S+)(?: \[(\d+:\d+)\])?(?: (.+))?$/);
    const row = { name, url, ...(time && { time }), ...(note && { note }) };
    if (old !== '–') {
      const [, title, oldUrl] = old.match(/^\[([^\]]+)\]\((\S+)\)$/);
      row.replaced = { title, url: oldUrl, own: title.includes('own clip') };
    }
    group.rows.push(row);
  }
}
const all = [...parts.showcase, ...parts.securityCam].flatMap(g => g.rows);
const expected = lines.filter(l => /^\| .*https:/.test(l)).length;
if (all.length !== expected) throw new Error(`app copy has ${all.length} rows, the list has ${expected}`);
fs.writeFileSync('lib/coach/own-videos.json', JSON.stringify(parts, null, 1) + '\n');
console.log(`Written: lib/coach/own-videos.json (${all.length} rows, ${all.filter(r => r.replaced).length} replaced videos)`);
