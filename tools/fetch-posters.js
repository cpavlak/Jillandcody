// Finds and downloads the Wikipedia poster for every movie review that has no image yet.
// Run from the site folder:   node tools/fetch-posters.js           (look only, change nothing)
//                             node tools/fetch-posters.js --apply   (download and set "image")
// A poster is accepted only from a Wikipedia film article filed under films of the review's year (give or take one).
// If it picks the wrong page or finds nothing, map the title to the exact Wikipedia page in
// tools/poster-overrides.json, e.g. { "Michael": "Michael (2026 film)" }, and run it again.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const dir = path.join(root, 'content', 'movies'), out = path.join(root, 'public', 'img', 'movies');
const UA = { 'User-Agent': 'JillAndCodyReviews-PosterFetch/1.0' };
const API = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&';
const ovFile = path.join(__dirname, 'poster-overrides.json');
const overrides = fs.existsSync(ovFile) ? JSON.parse(fs.readFileSync(ovFile, 'utf8').replace(/^\uFEFF/, '')) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(q) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(API + q, { headers: UA, signal: AbortSignal.timeout(15000) }); if (r.ok) return await r.json(); } catch {}
    await sleep(1500);
  }
  return null;
}
async function pages(titles) {
  const found = [];
  for (const t of titles) {
    const r = await api('action=query&redirects=1&prop=pageimages|categories&piprop=original&pilicense=any&cllimit=max&clshow=!hidden&titles=' + encodeURIComponent(t));
    for (const p of (r && r.query && r.query.pages) || []) if (!p.missing && !found.some((x) => x.title === p.title)) found.push(p);
    await sleep(200);
  }
  return found;
}
const isFilmOf = (p, year) => (p.categories || []).some((c) => {
  const m = c.title.match(/\b(\d{4})\b.*\bfilms\b/); return m && Math.abs(Number(m[1]) - year) <= 1;
});

async function find(title, year) {
  if (overrides[title]) { const [p] = await pages([overrides[title]]); return p && p.original ? p : null; }
  const tries = [`${title} (${year} film)`, `${title} (film)`, title];
  for (const p of await pages(tries)) if (p.original && isFilmOf(p, year)) return p;
  const s = await api('action=query&list=search&srlimit=5&srsearch=' + encodeURIComponent(`${title} ${year} film`));
  const hits = s ? s.query.search.map((h) => h.title) : [];
  const ps = await pages(hits);
  for (const h of hits) { const p = ps.find((x) => x.title === h); if (p && p.original && isFilmOf(p, year)) return p; }
  return null;
}

(async () => {
  const apply = process.argv.includes('--apply');
  fs.mkdirSync(out, { recursive: true });
  let todo = 0;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const fp = path.join(dir, f), raw = fs.readFileSync(fp, 'utf8').replace(/^\uFEFF/, ''), d = JSON.parse(raw);
    if (d.image) continue;
    todo++;
    const year = Number(String(d.date || '').slice(0, 4)) || new Date().getFullYear();
    const p = await find(String(d.title).trim(), year);
    if (!p) { console.log(`NOT FOUND  ${d.title}  (add it to tools/poster-overrides.json)`); continue; }
    const src = p.original.source.split('?')[0];
    const ext = (path.extname(decodeURIComponent(src)) || '.jpg').toLowerCase().replace('.jpeg', '.jpg');
    const slug = f.replace(/\.json$/, '');
    console.log(`FOUND      ${d.title}  <=  Wikipedia: ${p.title}`);
    if (!apply) continue;
    let buf = null;
    for (let i = 0; i < 3 && !buf; i++) {
      try { const r = await fetch(src, { headers: UA, signal: AbortSignal.timeout(30000) }); if (r.ok) buf = Buffer.from(await r.arrayBuffer()); } catch {}
      if (!buf) await sleep(3000);
    }
    if (!buf) { console.log(`DOWNLOAD FAILED  ${d.title} (run it again in a minute)`); continue; }
    fs.writeFileSync(path.join(out, slug + ext), buf);
    d.image = `/img/movies/${slug}${ext}`;
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    fs.writeFileSync(fp, JSON.stringify(d, null, 2).replace(/\n/g, eol) + eol);
    console.log(`           saved ${d.image}`);
    await sleep(2500);
  }
  if (!todo) console.log('Every movie already has a poster.');
})();
