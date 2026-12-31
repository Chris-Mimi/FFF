// Read-only: YouTube title + channel for a list of video ids.
for (const id of process.argv.slice(2)) {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) { console.log(`${id} | FAILED ${res.status}`); continue; }
    const j = await res.json();
    console.log(`${id} | ${j.title} | ${j.author_name}`);
  } catch (e) { console.log(`${id} | no answer`); }
}
