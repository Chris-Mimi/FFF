const ids = process.argv.slice(2);
for (const id of ids) {
  const r = await fetch(`https://www.youtube.com/watch?v=${id}`, { headers: { 'Accept-Language': 'en', Cookie: 'SOCS=CAI' } });
  const h = await r.text();
  const pub = h.match(/"publishDate":"([^"]+)"/)?.[1] ?? h.match(/itemprop="datePublished" content="([^"]+)"/)?.[1];
  const up = h.match(/"uploadDate":"([^"]+)"/)?.[1];
  const title = h.match(/<title>(.*?)<\/title>/)?.[1];
  console.log(id, '| published', pub, '| uploaded', up, '|', title, '| http', r.status);
}
