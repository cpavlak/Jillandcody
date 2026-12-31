// Builds the Jill & Cody Reviews site into ./dist. No dependencies: run `node build.js`.
// Each review is one JSON file in content/<category>/, created by the admin (Pages CMS).
const fs = require('fs');
const path = require('path');

const SITE = JSON.parse(fs.readFileSync('site.json', 'utf8'));
const CATEGORIES = {
  movies:      { label: 'Movies',      one: 'movie',      schema: 'Movie',      rows: [['story', 'Story'], ['rewatch', 'Watch again?']] },
  restaurants: { label: 'Restaurants', one: 'restaurant', schema: 'Restaurant', rows: [['food', 'Food'], ['service', 'Service'], ['atmosphere', 'Atmosphere'], ['value', 'Value']] },
  cruises:     { label: 'Cruises',     one: 'cruise',     schema: 'Product',    rows: [['ship', 'Ship'], ['food', 'Food'], ['ports', 'Ports'], ['value', 'Value']] }
};
const OUT = 'dist';

// ---------- Load content ----------
// Scores are 0 to 10 with one decimal place (9.9 stays 9.9). Final scores are worked out as the average of the
// category scores (see below). A score left empty
// (for example Jill has not scored the movie yet) is null and shows as "–".
const score = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))) ? null
  : Math.max(0, Math.min(10, Math.round(Number(v) * 10) / 10));
// One decimal place, rounding halves up (toFixed alone turns 8.45 into 8.4).
const r1 = (x) => (Math.round((x + 1e-9) * 10) / 10).toFixed(1);
// Every final score is shown as x.x out of 10 (7 shows as 7.0).
const f1 = (n) => n === null ? '–' : n.toFixed(1);
// Category scores (Story, Watch again...) left at 0 mean "not scored yet" and show as "–".
const cf = (n) => n ? n.toFixed(1) : '–';
const items = [];
// Each cruise line's own website, used on its cruises unless a review gives its own link.
const LINE_SITES = { 'Norwegian': 'https://www.ncl.com', 'Virgin Voyages': 'https://www.virginvoyages.com', 'Royal Caribbean': 'https://www.royalcaribbean.com', 'Carnival': 'https://www.carnival.com', 'Holland America': 'https://www.hollandamerica.com', 'Ritz-Carlton Yacht Collection': 'https://www.ritzcarltonyachtcollection.com', 'Princess': 'https://www.princess.com', 'MSC': 'https://www.msccruises.com' };
// Each cruise line's logo for that bar, where we have one (files in public/img/cruises/lines/).
const LINE_LOGOS = { 'Virgin Voyages': '/img/cruises/lines/virgin-voyages.png', 'Royal Caribbean': '/img/cruises/lines/royal-caribbean.png', 'Norwegian': '/img/cruises/lines/norwegian.png', 'Holland America': '/img/cruises/lines/holland-america.png', 'Carnival': '/img/cruises/lines/carnival.png', 'Ritz-Carlton Yacht Collection': '/img/cruises/lines/ritz-carlton-yacht-collection.png', 'Princess': '/img/cruises/lines/princess.png', 'MSC': '/img/cruises/lines/msc.png' };
// A cruise's animated route map (the `route` field, a .../route.mp4 file) is always the second slide, after the first photo.
const withRoute = (list, d) => { const r = String(d.route || '').trim(); if (!/^\/img\/[\w\-./]+route\.mp4$/.test(r)) return list;
  const base = (list.length ? list : (d.image ? [String(d.image)] : [])).filter((p) => p !== r); return base.length ? [base[0], r, ...base.slice(1)] : [r]; };
for (const cat of Object.keys(CATEGORIES)) {
  const dir = path.join('content', cat);
  if (!fs.existsSync(dir)) continue;
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')); } catch (e) { console.warn('Skipped unreadable file: ' + file); continue; }
    if (!d || !d.title) continue;
    const date = String(d.date || '').slice(0, 10) || '1970-01-01';
    // A person's final score is the average of their category scores (ones left at 0 or empty don't count).
    // With no category scores at all, the final score typed into the form is used instead.
    // An "override" score, when filled in, beats both.
    const rows = CATEGORIES[cat].rows.map(([key]) => [score(d['jill_' + key]), score(d['cody_' + key])]);
    // Movies: Story and Watch again are sub-scores only; the main score is the one we give. Everything else averages its category scores.
    const final = (i, typed) => { const v = rows.map((r) => r[i]).filter((x) => x), mean = v.length ? Number(r1(v.reduce((a, b) => a + b, 0) / v.length)) : null; return cat === 'movies' ? (score(typed) ?? mean) : (mean ?? score(typed)); };
    const J = score(d.jill_override) ?? final(0, d.jill_score), Cd = score(d.cody_override) ?? final(1, d.cody_score);
    if (process.env.SCORE_DIFF && (J !== score(d.jill_score) || Cd !== score(d.cody_score))) console.log(`DIFF\t${cat}\t${d.title}\tJill ${score(d.jill_score)} -> ${J}\tCody ${score(d.cody_score)} -> ${Cd}`);
    items.push({
      cat, id: file.replace(/\.json$/, ''), title: String(d.title), kind: String(d.kind || ''), date, year: Number(date.slice(0, 4)),
      img: d.image ? String(d.image) : '', gallery: withRoute((Array.isArray(d.gallery) ? d.gallery : []).map((g) => String(g && typeof g === 'object' ? g.photo || '' : g)).filter(Boolean), d), j: J, c: Cd,
      rows,
      jq: String(d.jill_verdict || ''), cq: String(d.cody_verdict || ''), jr: String(d.jill_review || '').replace(/\*\*/g, ''), cr: String(d.cody_review || '').replace(/\*\*/g, ''), jrx: String(d.jill_review || ''), crx: String(d.cody_review || ''),
      sample: d.sample === true,
      // A review can rename a category for itself, e.g. "food_label": "Coffee" on a coffee shop.
      names: CATEGORIES[cat].rows.map(([key, name]) => String(d[key + '_label'] || '').trim() || name),
      // draft: true keeps a page out of Google and the sitemap (test scores, unfinished write-ups).
      draft: d.draft === true,
      // "Did not review": that person shows N/A and the other person's score stands on its own.
      skipJ: d.jill_skip === true && J === null, skipC: d.cody_skip === true && Cd === null,
      // Optional link to our YouTube vlog; shows a "Watch the vlog" bar on the review page.
      websiteName: String(d.website_name || '').trim(),
      websiteLogo: /^\/img\/[\w\-./]+\.(png|jpe?g|webp|svg)$/i.test(String(d.website_logo || '').trim()) ? String(d.website_logo).trim() :(cat === 'cruises' && LINE_LOGOS[String(d.line || '').trim()]) || '',
      website: /^https:\/\/[^\s"'<>]+$/.test(String(d.website || '').trim()) ? String(d.website).trim() : (cat === 'cruises' && LINE_SITES[String(d.line || '').trim()]) || '',
      vlog: /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(String(d.vlog || '').trim()) ? String(d.vlog).trim() : '',
      // Optional wording for the vlog bar (for example: Watch the Azores Vlog); 'Watch the vlog' when left empty.
      vlogTitle: String(d.vlog_title || '').trim(),
      // Optional page theme. 'halloween' gives that one review page the night-sky look with the haunted ship; 'wedding' gives the champagne-sunset look with the Norwegian Spirit; 'mexico' gives the Mexico look with the zip-line jungle scene; 'christmas' gives the candy-cane look with falling snow, for Christmas movies (files: themes/<name>.json, public/assets/<name>.css).
      theme: ['halloween', 'wedding', 'mexico', 'christmas'].includes(String(d.theme || '').trim().toLowerCase()) ? String(d.theme).trim().toLowerCase() : '',
      // Cruises only: length in days, cruise line and ship, used for the "days cruised" totals.
      counts: Math.max(1, Math.round(Number(d.counts)) || 1), days: Number.isFinite(Number(d.days)) ? Math.max(0, Math.round(Number(d.days))) : 0, line: String(d.line || ''), ship: String(d.ship || ''), part: /^\d{1,2} of \d{1,2}$/i.test(String(d.part || '').trim()) ? String(d.part).trim().toLowerCase() : ''
    });
  }
}

// ---------- Helpers ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
// A review is complete once both of them have a final score.
const both = (m) => m.j !== null && m.c !== null;
// Movies: when only one of us has scored it, the JC score is that one score (and the other name shows N/A).
const solo = (m) => m.cat === 'movies' && (m.j === null) !== (m.c === null);
const avg = (m) => both(m) ? r1((m.j + m.c) / 2) : (m.skipJ || solo(m)) && m.c !== null ? r1(m.c) : (m.skipC || solo(m)) && m.j !== null ? r1(m.j) : '–';
const fj = (m) => m.skipJ || (solo(m) && m.j === null) ? 'N/A' : f1(m.j), fc = (m) => m.skipC || (solo(m) && m.c === null) ? 'N/A' : f1(m.c);
// Ranking key: the JC score, or the one score there is while the other is pending.
const rank = (m) => both(m) ? (m.j + m.c) / 2 : (m.j ?? m.c ?? 0);
const verdict = (m) => m.j === null && m.c === null ? 'Not scored yet' : m.skipJ && m.c !== null ? 'Cody only' : m.skipC && m.j !== null ? 'Jill only' : !both(m) ? (m.j === null ? 'Awaiting Jill' : 'Awaiting Cody') : Math.abs(m.j - m.c) <= 2 ? 'Agreed' : 'Split';
// What we show beside a review: only when one of us has not scored it (the old Agreed / Split wording is gone; the JC score says it).
const status = (m) => { const v = verdict(m); return v === 'Agreed' || v === 'Split' ? '' : v; };
// Newest first; reviews on the same day show the highest score first.
const byDate = (list) => [...list].sort((a, b) => b.date.localeCompare(a.date) || rank(b) - rank(a) || a.title.localeCompare(b.title));
const inCat = (cat) => items.filter((m) => m.cat === cat);
const years = (list) => [...new Set(list.map((m) => m.year))].sort((a, b) => b - a);
const mean = (list, key) => { const v = list.map((m) => m[key]).filter((x) => x !== null); return v.length ? r1(v.reduce((s, x) => s + x, 0) / v.length) : '–'; };
const url = (m) => `/${m.cat}/${m.id}/`;
const pic = (m, cls = '', alt = '') => m.img ? `<img class="${cls}" src="${esc(m.img)}" alt="${esc(alt)}" loading="lazy">` : `<div class="ph ${cls}">${esc(m.title)}</div>`;
// Review photo: a click/swipe gallery when there are several photos, otherwise the single cover picture.
// A gallery entry ending in .mp4 is shown as a video (tap to play, with sound); its still picture is the .jpg of the same name.
function gallery(m, cls) {
  let photos = [...new Set(m.gallery)];
  if (photos.length < 2) return pic(m, cls || '', m.title);
  // On a cruise's own page the route map comes first (in the tilted frame on the main pages it stays second, after the cover photo).
  if (!cls) photos = [...photos.filter((p) => /route\.mp4$/i.test(p)), ...photos.filter((p) => !/route\.mp4$/i.test(p))];
  // In the tilted poster frame the first slide is the cover picture, which is already cropped to that tall shape.
  if (cls === 'poster' && m.img) photos[0] = m.img;
  const n = photos.length;
  return `<div class="gal${cls ? ' ' + cls : ''}" role="region" aria-roledescription="carousel" aria-label="${esc(m.title)} photos" tabindex="0">
    <div class="gal-track">${photos.map((p, i) => /\.(mp4|webm)$/i.test(p)
      ? (/route\.mp4$/i.test(p)
        // A route map animation: silent, no controls, plays by itself each time its slide comes into view.
        ? `<video class="auto" src="${esc(p)}" poster="${esc(p.replace(/\.mp4$/i, '.jpg'))}" muted playsinline preload="metadata" aria-label="${esc(m.title)} animated route map"></video>`
        : `<video src="${esc(p)}" poster="${esc(p.replace(/\.(mp4|webm)$/i, '.jpg'))}" controls playsinline preload="none" aria-label="${esc(m.title)} video ${i + 1} of ${n}"></video>`)
      : `<img src="${esc(p)}" alt="${esc(m.title)} photo ${i + 1} of ${n}"${i ? ' loading="lazy"' : ''}>`).join('')}</div>
    <button class="gal-btn prev" type="button" aria-label="Previous photo">&#8249;</button><button class="gal-btn next" type="button" aria-label="Next photo">&#8250;</button>
    <span class="gal-n" aria-live="polite">1 / ${n}</span></div>`;
}
const GALLERY_JS = `<script>document.querySelectorAll('.gal').forEach(function(g){var t=g.querySelector('.gal-track'),n=t.children.length,c=g.querySelector('.gal-n');
function cur(){return Math.round(t.scrollLeft/t.clientWidth)}function go(i){i=(i+n)%n;t.scrollTo({left:i*t.clientWidth,behavior:'smooth'})}
g.querySelector('.prev').onclick=function(){go(cur()-1)};g.querySelector('.next').onclick=function(){go(cur()+1)};
g.addEventListener('keydown',function(e){if(e.key==='ArrowLeft'){go(cur()-1);e.preventDefault()}if(e.key==='ArrowRight'){go(cur()+1);e.preventDefault()}});
t.addEventListener('scroll',function(){var k=cur();c.textContent=(k+1)+' / '+n;[].forEach.call(t.children,function(el,i){if(i!==k&&el.tagName==='VIDEO'&&!el.paused)el.pause()});auto(k)},{passive:true});
var last=-1;function auto(k){if(k===last)return;last=k;var v=t.children[k];if(v&&v.tagName==='VIDEO'&&v.classList.contains('auto')){try{v.currentTime=0}catch(e){}var p=v.play();if(p&&p.catch)p.catch(function(){})}}
[].forEach.call(t.querySelectorAll('video.auto'),function(v){v.onclick=function(){v.currentTime=0;v.play()}});auto(cur());});</script>`;
const sampleTag = (m) => m.sample ? '<span class="sample">SAMPLE</span>' : '';
const paragraphs = (text, fallback) => (text.trim() ? text.trim().split(/\n\s*\n/) : [fallback]).map((p) => `<p>${esc(p).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>`).join('');

function tape(m) {
  // The breakdown: per category, Jill's bar then Cody's, both filling left to right, score at the bar's end.
  const bar = (who, cls, v) => {
    const w = (v || 0) * 10, out = !v || v < 3;
    return `<div class="fb" aria-label="${who} ${cf(v)} out of 10"><em>${who}</em><i class="${cls}" style="width:${w}%">${out ? '' : `<b>${cf(v)}</b>`}</i>${out ? `<b class="out" style="left:max(calc(${w}% + 8px),64px)">${cf(v)}</b>` : ''}</div>`;
  };
  return `<div class="tape">${m.names.map((name, i) => {
    const [j, c] = m.rows[i];
    return `<div><div class="lab cond">${name}</div>${m.skipJ ? '' : bar('Jill', 'j', j)}${m.skipC ? '' : bar('Cody', 'c', c)}</div>`;
  }).join('')}</div>`;
}
const fxByValue = (t) => { const v = Number(t); if (t === '–' || Number.isNaN(v)) return ['', '']; const n = v >= 10 ? '' : v >= 8 ? 'fire-' + (80 + Math.min(19, Math.round((v - 8) * 10))) : v < 5.5 ? 'ice-full' : v < 6.4 ? 'ice-' + Math.round(v * 10) : '';
  return [v >= 10 ? ' p10' : n.startsWith('fire') ? ' fire' : n ? ' ice' : '', n ? `<video class="fx lz" muted loop playsinline preload="none" poster="/img/fx/${n}.jpg" src="/img/fx/${n}.mp4" aria-hidden="true"></video>` : '']; };
const fxLazy = (m) => { const f = fireLv(m, m.cat), i = iceLv(m, m.cat), n = f !== null ? 'fire-' + f : i !== null ? 'ice-' + i : ''; return n ? `<video class="fx lz" muted loop playsinline preload="none" poster="/img/fx/${n}.jpg" src="/img/fx/${n}.mp4" aria-hidden="true"></video>` : ''; };
const fxCls = (m) => avg(m) === '10.0' && !m.sample && !m.draft ? ' p10' : fireLv(m, m.cat) !== null ? ' fire' : iceLv(m, m.cat) !== null ? ' ice' : '';
const row = (m) => `<a class="row" href="${url(m)}">${pic(m)}<span class="t"><b>${esc(m.title)}</b><span>${esc(m.kind)}${m.kind ? ' · ' : ''}${m.year}</span></span>
  ${status(m) ? `<span class="pill">${status(m)}</span>` : ''}<span class="sc" aria-label="Jill ${fj(m)}, Cody ${fc(m)}, JC score ${avg(m)}"><span class="sj">${fj(m)}</span><span class="scd">${fc(m)}</span><span class="sjc${fxCls(m)}">${fxLazy(m)}<b>${avg(m)}</b></span></span></a>`;
// Movies with a JC score of 8.0 to 9.9 get fire behind the score; the flames grow with the score (clip fire-80 = 8.0 ... fire-99 = 9.9)
const fireLv = (m, cat) => { const v = Number(avg(m)); return !m.sample && !m.draft && v >= 8 && v < 10 ? 80 + Math.min(19, Math.round((v - 8) * 10)) : null; };
// Movies with a JC score below 6.4 get an ice cube with falling snow behind the score: the ice starts at 6.3 and rises each tenth to 5.5; below 5.5 the box is fully frozen
const iceLv = (m, cat) => { const t = avg(m), v = Number(t); return !m.sample && !m.draft && t !== '–' && !Number.isNaN(v) && v < 6.4 ? (v >= 5.5 ? String(Math.round(v * 10)) : 'full') : null; };
// The looping fire or ice clip that sits behind a movie's JC score (empty when the score is outside both ranges)
const fxVideo = (m) => { const f = fireLv(m, m.cat), i = iceLv(m, m.cat), n = f !== null ? 'fire-' + f : i !== null ? 'ice-' + i : ''; return n ? `<video class="fx" muted loop playsinline autoplay preload="auto" onloadeddata="if(matchMedia('(prefers-reduced-motion:reduce)').matches)this.pause()" poster="/img/fx/${n}.jpg" aria-hidden="true"><source src="/img/fx/${n}.mp4" type="video/mp4"></video>` : ''; };
// Movie cards: the score's colour shows the rating (white under 3, light blue 3 to 5.9, orange 6 to 7.9, red 8 and up, gold for a 10)
const heat = (v) => { const n = Number(v); return n >= 10 ? 'ht h10' : n >= 8 ? 'ht h8' : n >= 6 ? 'ht h6' : n >= 3 ? 'ht h3' : 'ht h0'; };
const cardScore = (m) => `${/fire|ice/.test(fxCls(m)) ? `<span class="cj${fxCls(m)}">${fxLazy(m)}<b>${avg(m)}</b></span>` : m.cat === 'movies' && (m.j ?? m.c) !== null ? `<span class="${heat(both(m) ? avg(m) : f1(m.j ?? m.c))}">${both(m) ? avg(m) : f1(m.j ?? m.c)}</span>` : both(m) ? avg(m) : `<span class="${m.j === null ? 'ct' : 'jt'}">${f1(m.j ?? m.c)}</span>`}`;
// One person's own score, drawn like the card score (used by the Jill's / Cody's favorites sort).
const solo1 = (m, k) => m[k] === null ? '<span class="ht h0">–</span>' : cardScore(k === 'j' ? { ...m, c: null, skipC: true, skipJ: false } : { ...m, j: null, skipJ: true, skipC: false });
// How many cruises a list holds: a back-to-back written up as one review can count as more than one (its "counts" field).
const cnt = (l) => l.reduce((s, m) => s + (m.counts || 1), 0);
const card = (m) => `<a class="card" href="${url(m)}" data-j="${m.j === null ? '' : m.j}" data-c="${m.c === null ? '' : m.c}">${pic(m)}${m.cat === 'cruises' && m.websiteLogo ? `<span class="lb${/msc\.png$/.test(m.websiteLogo) ? ' dk' : ''}"><img src="${esc(m.websiteLogo)}" alt="" loading="lazy"></span>` : ''}<span class="yr">${m.year}</span>${m.part ? `<span class="pt">${esc(m.part)}</span>` : ''}<span class="cap"><b>${esc(m.title)}</b><i>${cardScore(m)}</i>${m.cat === 'movies' ? `<i hidden>${solo1(m, 'j')}</i><i hidden>${solo1(m, 'c')}</i>` : ''}</span></a>`;
function tiles(list, noun) {
  return `<div class="tiles">
    <div class="tile"><b>${cnt(list)}</b><span>${noun}</span></div>
    <div class="tile" style="border-color:var(--jill)"><b>${mean(list, 'j')}</b><span>Jill's average</span></div>
    <div class="tile" style="border-color:var(--cody)"><b>${mean(list, 'c')}</b><span>Cody's average</span></div></div>`;
}
// Cruises: lifetime totals across the top of the cruises page, added up from each cruise's "days" field.
function cruiseTotals(list) {
  const days = list.reduce((s, m) => s + m.days, 0);
  if (!days) return '';
  const uniq = (key) => new Set(list.map((m) => m[key]).filter(Boolean)).size;
  return `<section class="totals" aria-label="Cruise totals"><div class="wrap">
    <div class="tot main"><b>${days}</b><span>Total days cruised</span></div>
    <div class="tot"><b>${cnt(list)}</b><span>Cruises</span></div>
    <div class="tot"><b>${uniq('line')}</b><span>Cruise lines</span></div>
    <div class="tot"><b>${uniq('ship')}</b><span>Ships</span></div>
    ${SITE.countries_visited ? `<div class="tot"><b>${esc(SITE.countries_visited)}</b><span>Countries</span></div>` : ''}</div></section>`;
}
// Yellow slanted "Watch the vlog" bar, only for reviews that have a YouTube link.
// A gold bar at the very bottom of a review that opens the company's own website in a new tab: "Visit <company>'s website".
const siteBar = (m, where) => {
  if (!m.website) return '';
  const name = m.websiteName || (m.cat === 'cruises' && m.line) || m.title, own = name + (/s$/i.test(name) ? '’' : '’s');
  return `<a class="vlog site ${where}" href="${esc(m.website)}" target="_blank" rel="noopener" aria-label="Visit ${esc(own)} website">${m.websiteLogo ? `<img class="vl" src="${esc(m.websiteLogo)}" alt="${esc(name)} logo" loading="lazy">` : '<span class="vd"></span>'}<span class="vx"><small>${esc(m.website.replace(/^https:\/\/(www\.)?/, '').replace(/\/.*$/, ''))}</small><b>Visit ${esc(own)} website</b></span><span class="vch" aria-hidden="true"><b>›</b><b>›</b><b>›</b></span></a>`;
};
const vlogBar = (m) => m.vlog ? `<a class="vlog${m.vlogTitle.length > 14 ? ' long' : ''}" href="${esc(m.vlog)}" target="_blank" rel="noopener" aria-label="Watch our vlog of ${esc(m.title)} on YouTube"><span class="vd"></span><span class="vx"><small>On YouTube</small><b>${esc(m.vlogTitle || 'Watch the vlog')}</b></span><span class="vch" aria-hidden="true"><b>›</b><b>›</b><b>›</b></span></a>` : '';
// Plain-language facts about our cruising, for readers, search engines and AI assistants alike.
function cruiseAbout(list) {
  if (!list.length) return null;
  const count = (key) => { const c = {}; for (const m of list) if (m[key]) c[m[key]] = (c[m[key]] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
  const lines = count('line'), ships = count('ship'), days = list.reduce((s, m) => s + m.days, 0), first = Math.min(...list.map((m) => m.year)), last = Math.max(...list.map((m) => m.year));
  const longest = [...list].sort((a, b) => b.days - a.days)[0];
  const qa = [
    ['How many cruises have Jill and Cody taken?', `${cnt(list)} cruises between ${first} and ${last}, adding up to ${days} days at sea. Our longest so far was ${longest.days} days (${longest.title}, ${longest.year}).`],
    ['Which cruise lines have you sailed with?', lines.map(([n, c]) => `${n} (${c})`).join(', ') + '.'],
    ['Which cruise ships have you been on?', ships.map(([n, c]) => c > 1 ? `${n} (${c} times)` : n).join(', ') + '.'],
    ['How do you score a cruise?', 'Jill and Cody each give every cruise their own final score out of ten, plus separate scores out of ten for the ship, the food, the ports and the value for money. The JC score is the average of our two final scores.'],
  ];
  return { html: `<section class="sec about"><div class="head"><h2>About our cruise reviews</h2></div>
    <p class="lede">We are Jill and Cody, a married couple. Every cruise on this page is one we took ourselves, and we each score it separately so you can see where we agreed and where we did not.</p>
    <div class="qa">${qa.map(([q, a]) => `<div><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join('')}</div></section>`,
    ld: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) } };
}
// Sorting on the scoreboard and ranked pages: tap JILL, CODY or JC to sort by that score, tap again to flip.
// Nothing is highlighted until someone taps. Reviews without that score always sit at the bottom.
const sortBtn = (key, label) => `<button class="sortb" type="button" data-sort="${key}" aria-label="Sort by ${label === 'JC' ? 'JC score' : label[0] + label.slice(1).toLowerCase() + "'s score"}">${label}</button>`;
const SORT_JS = `<script>(function(){var k=null,d='d',names={j:"Jill's ",c:"Cody's ",jc:''};
function num(r,key){var v=r.getAttribute('data-'+key);return v===''||v===null?NaN:parseFloat(v)}
document.addEventListener('click',function(e){var b=e.target.closest('.sortb');if(!b)return;var key=b.getAttribute('data-sort');
d=(k===key&&d==='d')?'a':'d';k=key;document.body.setAttribute('data-sorted',k);document.body.setAttribute('data-dir',d);
document.querySelectorAll('.sortb').forEach(function(x){x.setAttribute('aria-pressed',x.getAttribute('data-sort')===k?'true':'false')});
document.querySelectorAll('[data-sortlist]').forEach(function(list){var rows=[].slice.call(list.children);
rows.sort(function(a,b){var x=num(a,k),y=num(b,k);if(isNaN(x)&&isNaN(y))return a.getAttribute('data-i')-b.getAttribute('data-i');if(isNaN(x))return 1;if(isNaN(y))return -1;
return (d==='d'?y-x:x-y)||a.getAttribute('data-i')-b.getAttribute('data-i')});
rows.forEach(function(r,i){list.appendChild(r);var n=r.querySelector('[data-rk]');if(n)n.textContent=i+1})});
document.querySelectorAll('.rkby').forEach(function(x){x.textContent=names[k]+(d==='d'?'best to worst':'worst to best')})})})();</script>`;
// All movies: "best to worst" re-orders each year's cards by JC score. "Jill's favorites" and "Cody's favorites" drop the year breaks and rank every movie in one list by that person's score. Pressing the lit button goes back to newest first.
const SORTALL_JS = `<script>(function(){var bs=[].slice.call(document.querySelectorAll('.sortall'));if(!bs.length)return;var g=[].slice.call(document.querySelectorAll('.grid')),hs=[].slice.call(document.querySelectorAll('h2.yearhead')),tl=document.querySelector('[data-tl]'),cards=[];
g.forEach(function(x,gi){[].forEach.call(x.children,function(c,i){c.setAttribute('data-o',i);c.setAttribute('data-g',gi);var e=c.querySelector('.cap i'),n=e?parseFloat(e.textContent):NaN;c.setAttribute('data-s',isNaN(n)?'':n);cards.push(c)})});
var fh=document.createElement('h2');fh.className='yearhead';fh.style.display='none';hs[0].parentNode.insertBefore(fh,hs[0]);
var yt=document.createElement('div'),cur='';yt.className='ytabs';yt.style.display='none';yt.setAttribute('role','group');yt.setAttribute('aria-label','Show one year');
[['All','']].concat(tl?[].map.call(tl.querySelectorAll('.tls'),function(x){return[x.querySelector('b').textContent,x.getAttribute('data-y')]}):[]).forEach(function(a,i){var b=document.createElement('button');b.type='button';b.textContent=a[0];b.setAttribute('data-y',a[1]);b.setAttribute('aria-pressed',i?'false':'true');yt.appendChild(b)});
fh.parentNode.insertBefore(yt,fh);
function filt(){var b=yt.querySelector('[aria-pressed=true]'),set=b.getAttribute('data-y'),n=0;set=set?set.split(','):null;cards.forEach(function(c){var y=c.querySelector('.yr'),ok=!set||(y&&set.indexOf(y.textContent)>-1);c.style.display=ok?'':'none';if(ok)n++});
fh.textContent=(cur==='j'?"Jill's":"Cody's")+' favorites · '+(set?b.textContent+' · ':'all ')+n+' movie'+(n===1?'':'s')}
yt.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;[].forEach.call(yt.children,function(x){x.setAttribute('aria-pressed',x===b?'true':'false')});filt()});
function val(c,k){var v=c.getAttribute('data-'+k);return v===''||v===null?-1:parseFloat(v)}
function orig(p,q){return p.getAttribute('data-g')-q.getAttribute('data-g')||p.getAttribute('data-o')-q.getAttribute('data-o')}
bs.forEach(function(b){b.addEventListener('click',function(){var on=b.getAttribute('aria-pressed')!=='true',k=b.getAttribute('data-k'),all=on&&k!=='s';bs.forEach(function(x){x.setAttribute('aria-pressed','false')});b.setAttribute('aria-pressed',on);
cards.forEach(function(c){var is=c.querySelectorAll('.cap>i');if(is.length<3)return;is[0].hidden=all;is[1].hidden=!(all&&k==='j');is[2].hidden=!(all&&k==='c')});if(tl){tl.style.display=all?'none':'';[].forEach.call(tl.querySelectorAll('.tls'),function(x){x.setAttribute('aria-pressed','false')})}
hs.forEach(function(h){h.style.display=all?'none':''});g.forEach(function(x,i){x.style.display=all&&i?'none':''});
fh.style.display=all?'':'none';yt.style.display=all?'':'none';yt.className='ytabs'+(all?' y'+k:'');[].forEach.call(yt.children,function(x,i){x.setAttribute('aria-pressed',i?'false':'true')});cards.forEach(function(c){c.style.display=''});if(all){cur=k;filt()}
if(all){cards.slice().sort(function(p,q){return val(q,k)-val(p,k)||val(q,'s')-val(p,'s')||orig(p,q)}).forEach(function(c){g[0].appendChild(c)})}
else{cards.slice().sort(orig).forEach(function(c){g[c.getAttribute('data-g')].appendChild(c)});
if(on)g.forEach(function(x){[].slice.call(x.children).sort(function(p,q){return val(q,k)-val(p,k)||p.getAttribute('data-o')-q.getAttribute('data-o')}).forEach(function(c){x.appendChild(c)})})}})})})();</script>`;
// Year navigation: plain year buttons, or (movies, many years) a timeline bar: the two newest years on their own, then decades.
// Tapping a segment shows only that group; tapping it again shows everything.
const TL_JS = `<script>(function(){var t=document.querySelector('[data-tl]');if(!t)return;
function show(ys){[].slice.call(document.querySelectorAll('h2.yearhead[id^=y]')).forEach(function(h){var on=!ys||ys.indexOf(h.id.slice(1))>-1,e=h;while(e&&(e===h||!(e.matches&&e.matches('h2.yearhead')))){e.style.display=on?'':'none';e=e.nextElementSibling}})}
t.addEventListener('click',function(ev){var b=ev.target.closest('.tls');if(!b)return;var was=b.getAttribute('aria-pressed')==='true';[].forEach.call(t.querySelectorAll('.tls'),function(x){x.setAttribute('aria-pressed','false')});
if(was){show(null)}else{b.setAttribute('aria-pressed','true');show(b.getAttribute('data-y').split(','))}})})();</script>`;
function yearNav(cat, yrs, list) {
  const chips = `<div class="chips">${yrs.map((y) => `<a href="#y${y}">${y}</a>`).join('')}</div>`;
  if (yrs.length <= 6) return chips;
  const sorted = [...yrs].sort((a, b) => b - a), groups = sorted.slice(0, 2).map((y) => ({ label: String(y), ys: [y] }));
  for (const y of sorted.slice(2)) { const label = Math.floor(y / 10) * 10 + 's'; const g = groups.find((x) => x.label === label); if (g) g.ys.push(y); else groups.push({ label, ys: [y] }); }
  return `</div><div class="tl" data-tl style="grid-template-columns:repeat(${groups.length},1fr)">${groups.map((g) => { const n = cnt(list.filter((m) => g.ys.includes(m.year)));
    return `<button class="tls" type="button" aria-pressed="false" data-y="${g.ys.join(',')}"><i></i><b>${g.label}</b><small>${n}<span> ${C_ONE(cat, n)}</span></small></button>`; }).join('')}</div><div>${TL_JS}`;
}
const C_ONE = (cat, n) => n === 1 ? CATEGORIES[cat].one : CATEGORIES[cat].label.toLowerCase();
function subnav(cat, view) {
  const link = (v, text) => `<a href="/${cat}/${v ? v + '/' : ''}"${view === v ? ' aria-current="page"' : ''}>${text}</a>`;
  return `<div class="sub"><div class="wrap">${link('', 'Latest review')}${cat === 'movies' ? '' : link('scoreboard', 'Scoreboard')}${link('ranked', 'Ranked')}${cat === 'cruises' ? link('lines', 'Cruise lines') : ''}${link('all', 'All ' + CATEGORIES[cat].label.toLowerCase())}</div></div>`;
}
// The picture on a review's own page, in a thin white frame. (The round JC badge is only for the newest review on the front pages; here the JC score stays in its box beside Jill and Cody.)
const posterJC = (m) => `<div class="pw${new Set(m.gallery).size > 1 ? ' g' : ''}">${gallery(m)}</div>`;
function hero(m, tag, themed, bubble) {
  // Score boxes with our cut-out headshots popping out of the top (same look as the Instagram card).
  const box = (who, name, score, q) => `<div class="side ${who}"><div class="pbox"><a class="pl" href="/${name.toLowerCase()}/" aria-label="All of ${name}'s reviews"></a><img src="/img/people/${name.toLowerCase()}.webp" alt="${name}" width="600" height="600"><div class="ps"><span>${name.toUpperCase()}</span><b>${score}</b></div></div>${q ? `<div class="quote">“${esc(q)}”</div>` : ''}</div>`;
  // The round JC badge on the poster's corner is only for the main homepage (bubble = true); the section front pages show the JC score in a square box beside Jill and Cody.
  const JC = `<div class="jc${avg(m) === '10.0' && !m.sample && !m.draft ? ' star' : ''}${fireLv(m, m.cat) !== null ? ' fire' : ''}${iceLv(m, m.cat) !== null ? ' ice' : ''}">${fxVideo(m)}<span>JC SCORE</span> <b>${avg(m)}</b></div>`;
  // Poster (or cover photo) on the left with the round JC score on its top right corner; both score boxes, quotes and the gold button on the right.
  // The title is not shown (the poster carries it) but stays in the page for search engines and screen readers.
  return `<section class="hero v2${themed ? ' th' : ''}" aria-label="Latest review">
    <h1 class="vh">${esc(m.title)}</h1>
    <div class="h2g">
    <div class="mid h2p">${gallery(m, 'poster')}${!m.sample && !m.draft && (m.j === 10 || m.c === 10) ? '<a class="p10b" href="/perfect-10s/"><b>★</b><span>Perfect 10</span></a>' : ''}${bubble ? JC : ''}</div>
    <div class="h2r"><div class="h2l"><i></i><span>${esc(tag)}</span><i></i></div><div class="h2b${bubble ? '' : ' sq'}">${box('j', 'Jill', fj(m), m.jq)}${box('c', 'Cody', fc(m), m.cq)}${bubble ? '' : `<div class="side jcw">${JC}</div>`}</div><a class="hbtn" href="${url(m)}"><span>Read full review →</span></a></div>
    </div>
  </section>`;
}

// A page with nothing to say yet (no scores, no write-up), a sample or a draft stays out of search results.
const thin = (m) => m.sample || m.draft || (m.j === null && m.c === null && !m.jr.trim() && !m.cq.trim() && !m.cr.trim() && !m.jq.trim());
const abs = (p) => SITE.url + p;
const ORG = { '@type': 'Organization', '@id': abs('/#org'), name: SITE.name, alternateName: ['Jill and Cody', 'Jill & Cody', 'jillandcody.com'], url: abs('/'), logo: abs('/icon-512.png'), sameAs: ['https://www.instagram.com/jillandcody'] };

// ---------- Page shell ----------
// Changes whenever site.css changes, so phones never keep showing an old saved copy.
const CSS_VERSION = require('crypto').createHash('md5').update(fs.readFileSync(path.join('public', 'assets', 'site.css'))).digest('hex').slice(0, 8);
const THEMES = Object.fromEntries([['halloween', 'hw'], ['wedding', 'wd'], ['mexico', 'mx'], ['christmas', 'xm']].map(([name, cls]) => [name, { cls, ...JSON.parse(fs.readFileSync(path.join('themes', name + '.json'), 'utf8')),
  v: require('crypto').createHash('md5').update(fs.readFileSync(path.join('public', 'assets', name + '.css'))).digest('hex').slice(0, 8) }]));
const TH = (m) => ({ scene: '', head: '', pill: '', after: '', ...(THEMES[m.theme] || {}) });
// List rows: a fire or ice clip plays only while its row is on screen (and not at all when the visitor asks for reduced motion).
const FXLZ_JS = `<script>(function(){var v=document.querySelectorAll('video.lz');if(!v.length||!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion:reduce)').matches)return;var o=new IntersectionObserver(function(es){es.forEach(function(e){var x=e.target;if(e.isIntersecting){var p=x.play();if(p&&p.catch)p.catch(function(){})}else x.pause()})},{rootMargin:'120px'});[].forEach.call(v,function(x){o.observe(x)})})();</script>`;
// Google Analytics measurement ID (the JillandCody web stream). The tag goes on every page.
const GA_ID = 'G-YN356VENNM';
// Site search: the yellow round button in the header opens a field over the menu; results come from /search.json as you type.
const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 L21 21"/></svg>';
const SEARCH_JS = `(function(){var top=document.querySelector('header.top');if(!top)return;var wrap=top.querySelector('.wrap'),sb=top.querySelector('.srch'),sf=top.querySelector('.sf'),inp=sf.querySelector('input'),sr=sf.querySelector('.sr'),D=null,sel=-1,hits=[];
function norm(t){return (t||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim()}
function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function place(){var cs=getComputedStyle(wrap),pr=parseFloat(cs.paddingRight),pl=parseFloat(cs.paddingLeft),inner=wrap.clientWidth-pl-pr,w=Math.min(inner,innerWidth>760?560:inner);sf.style.width=w+'px';sf.style.right=pr+'px';sf.style.top=(sb.offsetTop+sb.offsetHeight/2-23)+'px'}
function open(){sf.hidden=false;top.classList.add('so');sb.setAttribute('aria-expanded','true');place();inp.focus();if(!D){D=[];fetch('/search.json').then(function(r){return r.json()}).then(function(d){D=d.map(function(x){x.n=norm(x.t);x.h=x.n+' '+norm(x.k);return x});run()}).catch(function(){})}}
function close(){sf.hidden=true;top.classList.remove('so');sb.setAttribute('aria-expanded','false');inp.value='';sr.innerHTML='';hits=[];sel=-1}
function run(){var q=norm(inp.value);sel=-1;if(!q||!D){sr.innerHTML='';hits=[];return}var ws=q.split(' ');
hits=D.filter(function(x){return ws.every(function(w){return x.h.indexOf(w)>-1})}).map(function(x){var r=x.n.indexOf(q)===0?0:(' '+x.n).indexOf(' '+q)>-1?1:x.n.indexOf(q)>-1?2:3;return [r,x]}).sort(function(a,b){return a[0]-b[0]||(a[1].d<b[1].d?1:-1)}).slice(0,8).map(function(a){return a[1]});
sr.innerHTML=hits.length?hits.map(function(x,i){return '<a role="option" href="'+x.u+'">'+(x.i?'<img src="'+esc(x.i)+'" alt="" loading="lazy">':'<i></i>')+'<span><b>'+esc(x.t)+'</b><small>'+esc(x.c)+' · '+x.y+'</small></span>'+(x.s?'<em>'+x.s+'</em>':'')+'</a>'}).join(''):'<p>No matches. Try a title, a place, a ship or a cruise line.</p>'}
function mark(){[].forEach.call(sr.querySelectorAll('a'),function(a,i){a.classList.toggle('on',i===sel)})}
sb.addEventListener('click',open);sf.querySelector('.sx').addEventListener('click',function(){close();sb.focus()});inp.addEventListener('input',run);
inp.addEventListener('keydown',function(e){if(e.key==='Escape'){close();sb.focus()}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(!hits.length)return;e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length;mark()}else if(e.key==='Enter'){var h=hits[sel<0?0:sel];if(h)location.href=h.u}});
document.addEventListener('click',function(e){if(!sf.hidden&&!sf.contains(e.target)&&!sb.contains(e.target))close()});addEventListener('resize',function(){if(!sf.hidden)place()});})();`;
function page({ pathname, title, description, nav, body, image, jsonld, noindex, crumbs, theme }) {
  if (body.includes('class="fx lz"')) body += FXLZ_JS;
  const canonical = SITE.url + pathname;
  // Breadcrumbs tell Google how the site is laid out (Home > Cruises > a review).
  const crumbLd = crumbs && crumbs.length > 1 ? { '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(p) })) } : null;
  const lds = [].concat(jsonld || [], crumbLd || []).filter(Boolean);
  const navLink = (cat) => `<a class="l" href="/${cat}/"${nav === cat ? ' aria-current="page"' : ''}>${CATEGORIES[cat].label}</a>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<!-- Google tag (gtag.js): Google Analytics -->
<script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}');</script>
<meta name="viewport" content="width=device-width, initial-scale=1">${pathname === '/' ? '\n<meta name="impact-site-verification" value="d68950a8-266c-4a46-9035-8ee34cee5ec8" content="d68950a8-266c-4a46-9035-8ee34cee5ec8">' : ''}
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
${noindex ? '<meta name="robots" content="noindex,follow">' : '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">'}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:locale" content="en_US">
<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
<meta property="og:url" content="${esc(canonical)}">
${image ? `<meta property="og:image" content="${esc(SITE.url + image)}">` : ''}
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#0b0b10">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;1,700;1,800&family=Barlow:wght@400;500;600&display=swap">
<link rel="stylesheet" href="/assets/site.css?v=${CSS_VERSION}">${THEMES[theme] ? `\n<link rel="stylesheet" href="/assets/${theme}.css?v=${THEMES[theme].v}">` : ''}
${lds.map((ld) => `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body${THEMES[theme] ? ` class="${THEMES[theme].cls}"` : ''}>
<header class="top"><div class="wrap">
  <a class="logo" href="/">Jill <span>&amp;</span> Cody</a>
  <nav class="nav" aria-label="Main">${Object.keys(CATEGORIES).map(navLink).join('')}<a class="l p10" href="/perfect-10s/"${nav === 'perfect' ? ' aria-current="page"' : ''}>Perfect 10s</a></nav>
  <button class="srch" type="button" aria-label="Search the site" aria-expanded="false">${SEARCH_ICON}</button>
  <div class="sf" role="search" hidden>${SEARCH_ICON}<input type="search" aria-label="Search movies, restaurants and cruises" placeholder="Search movies, restaurants, cruises…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><button class="sx" type="button" aria-label="Close search">✕</button><div class="sr" role="listbox" aria-label="Search results"></div></div>
</div></header>
<main>${body}</main>
<footer class="foot"><div class="wrap">© ${new Date().getFullYear()} ${esc(SITE.name)}. Every score is out of ten. <a href="https://www.instagram.com/jillandcody" target="_blank" rel="noopener">Contact us via Instagram</a></div></footer>
<script>${SEARCH_JS}</script>
</body>
</html>`;
}
function write(pathname, html) {
  const file = path.join(OUT, pathname, pathname.endsWith('/') ? 'index.html' : '');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}
const built = [];
function emit(opts) { write(opts.pathname, page(opts)); if (!opts.noindex) built.push(opts.pathname); }

// ---------- Build ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync('public', OUT, { recursive: true });

// Home
{
  // The headline review is the newest one that has a score; a page still waiting for scores doesn't take the top spot.
  const latest = byDate(items).find((m) => m.j !== null || m.c !== null) || byDate(items)[0];
  const sections = Object.keys(CATEGORIES).map((cat) => {
    const list = byDate(inCat(cat)), C = CATEGORIES[cat];
    return `<section class="sec"><div class="head"><h2>${C.label}</h2><a href="/${cat}/all/">All ${C.label.toLowerCase()} · ${list.length} reviewed</a></div>
      ${list.length ? `<div class="grid">${list.slice(0, 6).map(card).join('')}</div>` : `<p class="empty">No ${C.label.toLowerCase()} reviewed yet.</p>`}</section>`;
  }).join('');
  emit({ pathname: '/', nav: '', title: `${SITE.name} — movies, restaurants and cruises, scored out of ten`, description: SITE.description, image: latest && latest.img,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', '@id': abs('/#site'), name: SITE.name, alternateName: ['Jill and Cody', 'Jill & Cody'], url: abs('/'), description: SITE.description, inLanguage: 'en', publisher: { '@id': abs('/#org') } },
      Object.assign({ '@context': 'https://schema.org' }, ORG)],
    theme: latest && latest.theme,
    body: (latest ? hero(latest, 'LATEST REVIEW', !!latest.theme, true) : '') + `<div class="wrap">${sections}</div>` + (latest && new Set(latest.gallery).size > 1 ? GALLERY_JS : '') });
}

for (const cat of Object.keys(CATEGORIES)) {
  const C = CATEGORIES[cat], list = byDate(inCat(cat)), lower = C.label.toLowerCase();

  // Category front page
  const latest = list.find((m) => m.j !== null || m.c !== null) || list[0];
  const thisYear = latest ? list.filter((m) => m.year === latest.year) : [];
  const isCruise = cat === 'cruises', about = isCruise ? cruiseAbout(list) : null;
  emit({ pathname: `/${cat}/`, nav: cat, crumbs: [['Home', '/'], [C.label, `/${cat}/`]], image: latest && latest.img,
    title: isCruise ? `Cruise reviews by Jill & Cody: ${cnt(list)} cruises on ${new Set(list.map((m) => m.line).filter(Boolean)).size} cruise lines — ${SITE.name}` : `${C.label} reviews — ${SITE.name}`,
    description: isCruise ? `Honest cruise reviews from a couple who have spent ${list.reduce((s, m) => s + m.days, 0)} days at sea on ${cnt(list)} cruises. Jill and Cody each score the ship, food, ports and value out of ten.` : `Every ${C.one} Jill and Cody have reviewed, each scored out of ten by both of them.`,
    jsonld: about && about.ld,
    body: subnav(cat, '') + (cat === 'cruises' ? cruiseTotals(list) : '') + (latest ? hero(latest, 'LATEST ' + C.one.toUpperCase() + ' REVIEW') + `<div class="wrap"><section class="sec"><div class="cols">
      <div class="a"><div class="head"><h2>The breakdown</h2><a href="${url(latest)}">Full review</a></div>${tape(latest)}
        <div class="head" style="margin-top:40px"><h2>${latest.year} ${lower}</h2><a href="/${cat}/${cat === 'movies' ? 'ranked' : 'scoreboard'}/">${cat === 'movies' ? 'Ranked' : 'Scoreboard'}</a></div>${tiles(thisYear, C.label)}</div>
      <div class="b"><div class="head"><h2>Recent ${lower}</h2><a href="/${cat}/all/">All ${lower}</a></div>${list.filter((m) => m !== latest).slice(0, 5).map(row).join('') || '<p class="empty">Only one review so far.</p>'}</div>
    </div></section>${about ? about.html : ''}</div>` + (new Set(latest.gallery).size > 1 ? GALLERY_JS : '') : `<div class="wrap"><p class="empty">No ${lower} reviewed yet.</p></div>`) });

  // Scoreboard: one table per year
  const yrs = years(list);
  // Movies have no scoreboard page (the ranked page covers it); old links are sent to Ranked by public/_redirects.
  if (cat !== 'movies') emit({ pathname: `/${cat}/scoreboard/`, nav: cat, crumbs: [['Home', '/'], [C.label, `/${cat}/`], ['Scoreboard', `/${cat}/scoreboard/`]], title: `${C.label} scoreboard — ${SITE.name}`, description: `Jill and Cody's ${lower} ranked by combined score, year by year.`,
    body: subnav(cat, 'scoreboard') + `<div class="wrap"><section class="sec"><div class="head"><h1 style="font-size:44px">${C.label} scoreboard</h1>${yearNav(cat, yrs, list)}</div>
      ${yrs.length ? yrs.map((y) => {
        const yl = list.filter((m) => m.year === y).sort((a, b) => rank(b) - rank(a) || b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
        return `<h2 class="yearhead" id="y${y}">${y}</h2>${tiles(yl, C.label)}
        <div class="tablewrap" style="margin-top:22px"><table><thead><tr><th>RK</th><th>${C.one.toUpperCase()}</th><th class="n sth">${sortBtn('j', 'JILL')}</th><th class="n sth">${sortBtn('c', 'CODY')}</th><th class="n sth">${sortBtn('jc', 'JC')}</th><th class="n"></th></tr></thead>
        <tbody data-sortlist>${yl.map((m, i) => `<tr data-i="${i}" data-j="${m.j ?? ''}" data-c="${m.c ?? ''}" data-jc="${avg(m) === '–' ? '' : avg(m)}"><td data-rk>${i + 1}</td><td><a href="${url(m)}">${pic(m)}<span class="tn">${esc(m.title)}</span></a></td><td class="n jt${m.j === null ? ' dm' : ''}">${fj(m)}</td><td class="n ct${m.c === null ? ' dm' : ''}">${fc(m)}</td><td class="n g${avg(m) === '–' ? ' dm' : ''}${fxCls(m)}">${fxLazy(m)}<b>${avg(m)}</b></td><td class="n vd">${status(m) ? `<span class="pill">${status(m)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
      }).join('') : `<p class="empty">No ${lower} reviewed yet.</p>`}</section></div>` + SORT_JS });

  // Ranked: one line per review, best first, year by year
  const byRank = (a, b) => rank(b) - rank(a) || b.date.localeCompare(a.date) || a.title.localeCompare(b.title);
  const none = (m) => m.j === null && m.c === null;
  const rline = (m, i) => `<a class="rk${none(m) ? ' ns' : ''}" href="${url(m)}" data-i="${i}" data-j="${m.j ?? ''}" data-c="${m.c ?? ''}" data-jc="${none(m) ? '' : rank(m)}"><span class="n" data-rk>${i + 1}</span>${pic(m, 'p', m.title + ' poster')}
    <span class="t"><b>${esc(m.title)}</b><span>${esc(m.kind)}${m.kind ? ' · ' : ''}${m.year}${both(m) || none(m) ? '' : ' · ' + status(m)}</span></span>
    <span class="s j${m.j === null ? ' dim' : ''}" aria-label="Jill ${fj(m)}">${fj(m)}</span><span class="s c${m.c === null ? ' dim' : ''}" aria-label="Cody ${fc(m)}">${fc(m)}</span>
    <span class="s jc${avg(m) === '–' ? ' dim' : ''}${none(m) ? '' : fxCls(m)}" aria-label="JC ${none(m) ? 'not scored yet' : (avg(m) === '–' ? f1(rank(m)) : avg(m))}">${none(m) ? '' : fxLazy(m)}<b>${none(m) ? '–' : (avg(m) === '–' ? f1(rank(m)) : avg(m))}</b></span>${none(m) ? '<span class="pill nsp">Not scored yet</span>' : ''}</a>`;
  // Cruise lines ranked: each line's average across the cruises we have scored on it (podium for the top three)
  const linesRanked = () => {
    if (cat !== 'cruises') return '';
    const mean = (v) => v.length ? v.reduce((x, y) => x + y, 0) / v.length : null;
    const all = [...new Set(list.map((m) => m.line).filter(Boolean))].map((name) => {
      const ms = list.filter((m) => m.line === name), sc = ms.filter((m) => !none(m));
      const j = mean(sc.filter((m) => m.j !== null).map((m) => m.j)), c = mean(sc.filter((m) => m.c !== null).map((m) => m.c));
      const jc = j !== null && c !== null ? (j + c) / 2 : (j ?? c);
      return { name, n: cnt(ms), r: sc.length, j, c, jc, logo: LINE_LOGOS[name] || '' };
    }), U = all.filter((l) => !l.r).sort((x, y) => y.n - x.n || x.name.localeCompare(y.name)), L = all.filter((l) => l.r).sort((x, y) => Number(r1(y.jc)) - Number(r1(x.jc)) || (y.j !== null && y.c !== null) - (x.j !== null && x.c !== null) || y.r - x.r || x.name.localeCompare(y.name));
    if (!all.length) return '';
    const s1 = (v) => v === null ? '–' : r1(v);
    const lg = (l) => l.logo ? `<span class="lpl${/msc\.png$/.test(l.logo) ? ' dk' : ''}"><img src="${esc(l.logo)}" alt="${esc(l.name)} logo" loading="lazy"></span>` : '<span class="lpl"></span>';
    const meta = (l) => `${l.n} cruise${l.n === 1 ? '' : 's'} · ${l.r ? l.r + ' reviewed' : 'not scored yet'}`;
    const boxes = (l) => `<span class="lps j${l.j === null ? ' dim' : ''}" aria-label="Jill ${s1(l.j)}">${s1(l.j)}</span><span class="lps c${l.c === null ? ' dim' : ''}" aria-label="Cody ${s1(l.c)}">${s1(l.c)}</span>`;
    const pc = (l, i) => `<div class="lpc${i === 0 ? ' first' : ''}"><span class="lpn">#${i + 1}</span>${lg(l)}<span class="lpt"><b>${esc(l.name)}</b><span>${meta(l)}</span></span><span class="lpbig${fxByValue(s1(l.jc))[0]}" aria-label="JC ${s1(l.jc)}">${fxByValue(s1(l.jc))[1]}<b>${s1(l.jc)}</b></span><span class="lpjc">${boxes(l)}<span class="lps jc${fxByValue(s1(l.jc))[0]}" aria-hidden="true">${fxByValue(s1(l.jc))[1]}<b>${s1(l.jc)}</b></span></span></div>`;
    const top = L.slice(0, 3), order = top.length === 3 ? [1, 0, 2] : top.map((_, i) => i);
    return `<div class="lpod n${top.length}">${order.map((i) => pc(top[i], i)).join('')}</div>
      ${L.slice(3).map((l, i) => `<div class="lpr"><span class="lpn">${i + 4}</span>${lg(l)}<span class="lpt"><b>${esc(l.name)}</b><span>${meta(l)}</span></span>${boxes(l)}<span class="lps jc${fxByValue(s1(l.jc))[0]}">${fxByValue(s1(l.jc))[1]}<b>${s1(l.jc)}</b></span></div>`).join('')}
      ${U.length ? `<h2 class="yearhead lpu">Not scored yet · ${U.length} line${U.length === 1 ? '' : 's'}</h2>` + U.map((l) => `<div class="lpr ns"><span class="lpn">–</span>${lg(l)}<span class="lpt"><b>${esc(l.name)}</b><span>${meta(l)}</span></span>${boxes(l)}<span class="lps jc dim">–</span></div>`).join('') : ''}`;
  };
  if (cat === 'cruises') emit({ pathname: '/cruises/lines/', nav: cat, crumbs: [['Home', '/'], [C.label, '/cruises/'], ['Cruise lines', '/cruises/lines/']], title: `Cruise lines ranked — ${SITE.name}`, description: 'The cruise lines Jill and Cody have reviewed, ranked best to worst by the average score of the cruises they have taken on each.',
    body: subnav(cat, 'lines') + `<div class="wrap"><section class="sec"><div class="head"><h1 style="font-size:44px">Cruise lines ranked</h1></div>
      ${linesRanked() || '<p class="lpnote">No cruise lines scored yet.</p>'}</section></div>` });
  emit({ pathname: `/${cat}/ranked/`, nav: cat, crumbs: [['Home', '/'], [C.label, `/${cat}/`], ['Ranked', `/${cat}/ranked/`]], title: `${C.label} ranked — ${SITE.name}`, description: `Every ${C.one} Jill and Cody have reviewed, ranked best to worst.`,
    body: subnav(cat, 'ranked') + `<div class="wrap"><section class="sec"><div class="head"><h1 style="font-size:44px">${C.label} ranked</h1>${yearNav(cat, yrs, list)}</div>
      ${yrs.length ? yrs.map((y) => {
        const yl = list.filter((m) => m.year === y).sort(byRank);
        return `<h2 class="yearhead" id="y${y}">${y} · <span class="rkby">best to worst</span> · ${cnt(yl)} ${cnt(yl) === 1 ? C.one : lower}</h2>
        <div class="rkhead"><span>#</span><span></span><span>${C.one.toUpperCase()}</span><span class="sl">Sort by</span><span class="sb">${sortBtn('j', 'JILL')}</span><span class="sb">${sortBtn('c', 'CODY')}</span><span class="sb">${sortBtn('jc', 'JC')}</span></div>
        <div class="rklist" data-sortlist>${yl.map(rline).join('')}</div>`;
      }).join('') : `<p class="empty">No ${lower} reviewed yet.</p>`}</section></div>` + SORT_JS });

  // Christmas movies ranked (movies marked theme: christmas); the gift-box tag on those pages links here
  if (cat === 'movies') { const xl = list.filter((m) => m.theme === 'christmas').sort(byRank);
    emit({ pathname: '/movies/christmas/', nav: cat, theme: 'christmas', crumbs: [['Home', '/'], [C.label, '/movies/'], ['Christmas movies', '/movies/christmas/']], title: `Christmas movies ranked — ${SITE.name}`, description: 'Every Christmas movie Jill and Cody have reviewed, ranked best to worst by their combined JC score.',
      body: subnav(cat, 'christmas') + `<div class="wrap"><section class="sec"><div class="head"><h1 style="font-size:44px">Christmas movies ranked</h1></div>
        ${xl.length ? `<h2 class="yearhead"><span class="rkby">best to worst</span> · ${xl.length} ${xl.length === 1 ? C.one : lower}</h2>
        <div class="rkhead"><span>#</span><span></span><span>${C.one.toUpperCase()}</span><span class="sl">Sort by</span><span class="sb">${sortBtn('j', 'JILL')}</span><span class="sb">${sortBtn('c', 'CODY')}</span><span class="sb">${sortBtn('jc', 'JC')}</span></div>
        <div class="rklist" data-sortlist>${xl.map(rline).join('')}</div>` : '<p class="empty">No Christmas movies reviewed yet.</p>'}${THEMES.christmas.after}</section></div>` + SORT_JS }); }

  // All, grouped by year
  emit({ pathname: `/${cat}/all/`, nav: cat, crumbs: [['Home', '/'], [C.label, `/${cat}/`], [`All ${lower}`, `/${cat}/all/`]],
    jsonld: !list.some((m) => !thin(m)) ? null : { '@context': 'https://schema.org', '@type': 'ItemList', name: `${C.label} reviewed by Jill and Cody`, numberOfItems: list.filter((m) => !thin(m)).length,
      itemListElement: list.filter((m) => !thin(m)).map((m, i) => ({ '@type': 'ListItem', position: i + 1, name: m.title, url: abs(url(m)) })) }, title: `All ${lower} — ${SITE.name}`, description: `The full list of ${lower} reviewed by Jill and Cody, newest first, grouped by year.`,
    body: subnav(cat, 'all') + `<div class="wrap"><section class="sec"><div class="head"><h1 style="font-size:44px">All ${lower}</h1>${cat === 'movies' && yrs.length ? '<div class="chips sorts"><button class="sortall" type="button" data-k="s" aria-pressed="false">Sort: best to worst</button><button class="sortall sj" type="button" data-k="j" aria-pressed="false">Jill\'s favorites</button><button class="sortall sc" type="button" data-k="c" aria-pressed="false">Cody\'s favorites</button></div>' : ''}${yearNav(cat, yrs, list)}</div>
      ${yrs.length ? yrs.map((y) => `<h2 class="yearhead" id="y${y}">${y}${cat === 'cruises' ? ((n) => ` <span class="yc">– ${n} ${n === 1 ? C.one : lower}</span>`)(cnt(list.filter((m) => m.year === y))) : ''}</h2><div class="grid">${list.filter((m) => m.year === y).map(card).join('')}</div>`).join('') : `<p class="empty">No ${lower} reviewed yet.</p>`}</section></div>${cat === 'movies' ? SORTALL_JS : ''}` });

  // One page per review
  for (const m of list) {
    const reviewLd = (who, rating, text) => ({ '@type': 'Review', author: { '@type': 'Person', name: who }, publisher: { '@id': abs('/#org'), '@type': 'Organization', name: SITE.name }, datePublished: isCruise ? undefined : m.date, reviewBody: text || undefined,
      reviewRating: { '@type': 'Rating', ratingValue: rating, bestRating: 10, worstRating: 0 } });
    const facts = isCruise ? [m.line && m.line !== m.title.split(':')[0] ? m.line : '', m.days ? m.days + '-day cruise' : '', String(m.year)].filter(Boolean).join(', ') : m.kind;
    const scored = m.j !== null || m.c !== null;
    emit({ pathname: url(m), nav: cat, noindex: thin(m), image: m.img, crumbs: [['Home', '/'], [C.label, `/${cat}/`], [m.title, url(m)]],
      title: scored ? `${m.title} ${C.one} review: ${[m.j !== null && 'Jill ' + fj(m), m.c !== null && 'Cody ' + fc(m)].filter(Boolean).join(', ')} — ${SITE.name}` : `${m.title} ${C.one} review (coming soon) — ${SITE.name}`,
      description: `${m.title}${facts ? ' (' + facts + ')' : ''}: ` + (!scored ? `Jill and Cody's scores and full ${C.one} review are coming soon.` : both(m)
        ? `Jill gives it ${fj(m)}/10 and Cody gives it ${fc(m)}/10, for a JC score of ${avg(m)}.`
        : m.j === null ? `Cody gives it ${fc(m)}/10. ${m.skipJ ? 'Jill sat this one out.' : "Jill's score is coming soon."}` : `Jill gives it ${fj(m)}/10. ${m.skipC ? 'Cody sat this one out.' : "Cody's score is coming soon."}`),
      jsonld: thin(m) || !scored ? null : { '@context': 'https://schema.org', '@type': C.schema, name: isCruise ? `${m.title} cruise${m.ship && m.line ? ' on ' + m.ship + ' (' + m.line + ')' : ''}` : m.title, image: m.img ? SITE.url + m.img : undefined, url: abs(url(m)),
        category: isCruise ? 'Cruise' : undefined, brand: isCruise && m.line ? { '@type': 'Brand', name: m.line } : undefined,
        description: isCruise ? `${m.days ? m.days + '-day ' : ''}${m.line} cruise${m.ship ? ' aboard ' + m.ship : ''}, taken in ${m.year} and reviewed by Jill and Cody.` : undefined,
        aggregateRating: both(m) ? { '@type': 'AggregateRating', ratingValue: Number(avg(m)), bestRating: 10, worstRating: 0, reviewCount: 2 } : undefined,
        review: [m.j !== null && reviewLd('Jill', m.j, m.jr), m.c !== null && reviewLd('Cody', m.c, m.cr)].filter(Boolean) },
      body: subnav(cat, null) + `<div class="wrap"><article class="sec"><div class="detail">${m.website || m.theme ? `<div class="leftcol">${posterJC(m)}${m.website ? siteBar(m, 'side') : ''}${TH(m).scene}</div>` : posterJC(m)}<div class="info">
        <div class="cond" style="letter-spacing:4px;font-weight:700;color:var(--gold)">${C.one.toUpperCase()}${m.kind ? ' · ' + esc(m.kind).toUpperCase() : ''} · ${m.year}${status(m) ? ' · ' + status(m).toUpperCase() : ''}${TH(m).pill}</div>
        <h1>${esc(m.title)}${sampleTag(m)}</h1>${m.part ? `<div class="ptd"><span>Back-to-back cruise</span><b>${esc(m.part)}</b></div>` : ''}${!m.sample && !m.draft && (m.j === 10 || m.c === 10) ? '<a class="p10b" href="/perfect-10s/"><b>★</b><span>Perfect 10</span></a>' : ''}
        <div class="big"><div class="bj"><a class="pl" href="/jill/" aria-label="All of Jill's reviews"></a><img class="av" src="/img/people/jill.webp" alt="" width="600" height="600"><span>JILL</span><b>${fj(m)}</b></div><div class="bc"><a class="pl" href="/cody/" aria-label="All of Cody's reviews"></a><img class="av" src="/img/people/cody.webp" alt="" width="600" height="600"><span>CODY</span><b>${fc(m)}</b></div><div class="bb${avg(m) === '10.0' && !m.sample && !m.draft ? ' star' : ''}${fireLv(m, cat) !== null ? ' fire' : ''}${iceLv(m, cat) !== null ? ' ice' : ''}">${iceLv(m, cat) !== null ? `<video class="fx" muted loop playsinline autoplay preload="auto" onloadeddata="if(matchMedia('(prefers-reduced-motion:reduce)').matches)this.pause()" poster="/img/fx/ice-${iceLv(m, cat)}.jpg" aria-hidden="true"><source src="/img/fx/ice-${iceLv(m, cat)}.mp4" type="video/mp4"></video>` : ''}${fireLv(m, cat) !== null ? `<video class="fx" muted loop playsinline autoplay preload="auto" onloadeddata="if(matchMedia('(prefers-reduced-motion:reduce)').matches)this.pause()" poster="/img/fx/fire-${fireLv(m, cat)}.jpg" aria-hidden="true"><source src="/img/fx/fire-${fireLv(m, cat)}.mp4" type="video/mp4"></video>` : ''}<span>JC SCORE</span><b${cat === 'movies' && avg(m) !== '–' && avg(m) !== '10.0' ? ` class="${heat(avg(m)).replace('ht ', 'jch ')}"` : ''}>${avg(m)}</b></div></div>
        ${vlogBar(m)}<div class="head"><h2>The breakdown</h2>${TH(m).head}</div>${tape(m)}</div></div>
        <div class="rev"><article><h3><a href="/jill/">Jill's review</a></h3>${m.jq ? `<p class="rq"><strong>“${esc(m.jq)}”</strong></p>` : ''}${paragraphs(m.jrx, m.skipJ ? 'Jill sat this one out.' : 'Review coming soon.')}</article>
          <article><h3><a href="/cody/">Cody's review</a></h3>${m.cq ? `<p class="rq"><strong>“${esc(m.cq)}”</strong></p>` : ''}${paragraphs(m.crx, m.skipC ? 'Cody sat this one out.' : 'Review coming soon.')}</article></div>${siteBar(m, 'btm')}${TH(m).after}</article></div>` + (new Set(m.gallery).size > 1 ? GALLERY_JS : ''), theme: m.theme });
  }
}

const PYEAR_JS = `<script>(function(){var t=document.querySelector('.pyt');if(!t)return;var secs=[].slice.call(document.querySelectorAll('.psec')),none=document.querySelector('.pnone');
t.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;[].forEach.call(t.children,function(x){x.setAttribute('aria-pressed',x===b?'true':'false')});
var set=b.getAttribute('data-y'),tot=0;set=set?set.split(','):null;secs.forEach(function(s){var n=0;[].forEach.call(s.querySelectorAll('.card'),function(c){var ok=!set||set.indexOf(c.querySelector('.yr').textContent)>-1;c.style.display=ok?'':'none';if(ok)n++});
s.style.display=n?'':'none';s.querySelector('.pn').textContent=n+' reviewed';tot+=n});if(none)none.hidden=tot>0})})();</script>`;
// Jill's reviews and Cody's reviews: everything that person has scored, best to worst, with their own score on each card.
// Reached by clicking either face (the score boxes on the front pages and review pages, and the review headings).
for (const [k, name, other] of [['j', 'Jill', 'Cody'], ['c', 'Cody', 'Jill']]) {
  const mine = items.filter((m) => !m.sample && !m.draft && m[k] !== null);
  const pcard = (m) => `<a class="card" href="${url(m)}">${pic(m)}<span class="yr">${m.year}</span><span class="cap"><b>${esc(m.title)}</b><i>${solo1(m, k)}</i></span></a>`;
  const of = (cat) => mine.filter((m) => m.cat === cat).sort((a, b) => b[k] - a[k] || b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  const sec = (cat) => { const l = of(cat); return l.length ? `<section class="sec psec" id="${cat}"><div class="head"><h2>${CATEGORIES[cat].label}</h2><span class="pn">${l.length} reviewed</span></div><div class="grid">${l.map(pcard).join('')}</div></section>` : ''; };
  const cats = Object.keys(CATEGORIES).filter((c) => of(c).length), tens = mine.filter((m) => m[k] === 10).length;
  // Year tabs (same look as the favorites tabs on All Movies): the two newest years on their own, then decades.
  const ysorted = [...new Set(mine.map((m) => m.year))].sort((x, y) => y - x), ygroups = ysorted.slice(0, 2).map((y) => ({ label: String(y), ys: [y] }));
  for (const y of ysorted.slice(2)) { const label = Math.floor(y / 10) * 10 + 's'; const g = ygroups.find((x) => x.label === label); if (g) g.ys.push(y); else ygroups.push({ label, ys: [y] }); }
  emit({ pathname: `/${name.toLowerCase()}/`, nav: '', crumbs: [['Home', '/'], [`${name}'s reviews`, `/${name.toLowerCase()}/`]], image: '/img/people/' + name.toLowerCase() + '.webp',
    title: `${name}'s reviews: every score ${name} has given — ${SITE.name}`,
    description: `All ${mine.length} movies, restaurants and cruises ${name} has scored on ${SITE.name}, ranked from ${name}'s best to worst.`,
    body: `<div class="wrap"><div class="phead p${k}"><img src="/img/people/${name.toLowerCase()}.webp" alt="${name}" width="600" height="600"><div class="pt2"><h1>${name}'s reviews</h1><p>Everything ${name} has scored, best to worst.</p></div><a class="pswitch" href="/${other.toLowerCase()}/">${other}'s reviews →</a></div>
      <div class="ptiles">${cats.map((c) => `<a href="#${c}"><b>${of(c).length}</b><span>${CATEGORIES[c].label}</span></a>`).join('')}<a href="/perfect-10s/"><b>${tens}</b><span>Perfect 10s</span></a></div>
      ${ygroups.length > 1 ? `<div class="ytabs y${k} pyt" role="group" aria-label="Show one year"><button type="button" data-y="" aria-pressed="true">All</button>${ygroups.map((g) => `<button type="button" data-y="${g.ys.join(',')}" aria-pressed="false">${g.label}</button>`).join('')}</div>` : ''}
      ${cats.map(sec).join('')}<p class="empty pnone" hidden>Nothing scored in those years yet.</p></div>${ygroups.length > 1 ? PYEAR_JS : ''}` });
}

// 404, robots and sitemap
write('/404.html', page({ pathname: '/404.html', nav: '', noindex: true, title: `Page not found — ${SITE.name}`, description: 'That page does not exist.',
  body: '<div class="wrap"><section class="sec"><h1 style="font-size:60px">Page not found</h1><p class="empty"><a href="/">Back to the latest reviews</a></p></section></div>' }));
// ---------- Perfect 10s: every review where one of us gave a perfect 10.0, newest first ----------
{
  const tens = items.filter((m) => !m.sample && !m.draft && (m.j === 10 || m.c === 10)).sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  // One yellow banner per perfect 10, hanging from a gold rail, with red and blue tags for who gave the 10.
  const banner = (m) => `<a class="bn" href="${url(m)}" aria-label="${esc(m.title)}: ${m.j === 10 && m.c === 10 ? 'Jill and Cody both gave it a 10' : m.j === 10 ? 'Jill gave it a 10' : 'Cody gave it a 10'}">
    <span class="bn-date">${MON[Number(m.date.slice(5, 7)) - 1]} ${m.year}</span>
    <span class="bn-pic">${m.img ? `<img src="${esc(m.img)}" alt="" loading="lazy">` : `<span class="bn-ph">${esc(m.title)}</span>`}</span>
    <span class="bn-title">${esc(m.title)}</span>
    <span class="bn-kind">${esc(CATEGORIES[m.cat].one[0].toUpperCase() + CATEGORIES[m.cat].one.slice(1))}${m.kind ? ' · ' + esc(m.kind) : ''}</span>
    <span class="bn-ten">10</span>
    <span class="bn-tags">${m.j === 10 ? '<i class="tj">JILL 10</i>' : ''}${m.c === 10 ? '<i class="tc">CODY 10</i>' : ''}</span></a>`;
  emit({ pathname: '/perfect-10s/', nav: 'perfect', crumbs: [['Home', '/'], ['Perfect 10s', '/perfect-10s/']], image: tens.length ? tens[tens.length - 1].img : '',
    title: `Perfect 10s: everything Jill and Cody scored 10 out of 10 — ${SITE.name}`,
    description: `The ${tens.length} reviews where Jill or Cody gave a perfect 10 out of 10, newest first.`,
    jsonld: tens.length ? { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Perfect 10s', numberOfItems: tens.length, itemListElement: tens.map((m, i) => ({ '@type': 'ListItem', position: i + 1, name: m.title, url: abs(url(m)) })) } : null,
    body: `<div class="wrap"><section class="sec"><div class="head"><h1 style="font-size:44px">Perfect 10s</h1></div>
      <p class="p10lede">Everything one of us scored a perfect 10 out of 10, most recent first.</p>
      ${tens.length ? `<div class="bn-wrap"><div class="bn-rail"></div><div class="bn-row">${tens.map(banner).join('')}</div></div>` : '<p class="empty">No perfect 10s yet.</p>'}</section></div>` });
}

// Search engines and AI assistants are all welcome; only the admin page is off limits.
const BOTS = ['Googlebot', 'Bingbot', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended', 'CCBot', 'meta-externalagent'];
// What the header search looks through: every review's title, place, year, and for cruises the line and ship.
fs.writeFileSync(path.join(OUT, 'search.json'), JSON.stringify(items.filter((m) => !m.sample).map((m) => ({ t: m.title, u: url(m), c: CATEGORIES[m.cat].one, y: m.year, d: m.date, s: avg(m) === '–' ? '' : avg(m), i: m.img, k: [m.kind, m.line, m.ship, CATEGORIES[m.cat].one, m.year, m.theme].filter(Boolean).join(' ') }))));
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin/\n\n${BOTS.map((b) => `User-agent: ${b}`).join('\n')}\nAllow: /\nDisallow: /admin/\n\nSitemap: ${SITE.url}/sitemap.xml\n`);
// llms.txt: a plain-text guide to the site for AI assistants.
{
  const cr = inCat('cruises'), days = cr.reduce((s, m) => s + m.days, 0);
  const line = (m) => `- [${m.title}](${abs(url(m))}): ${[m.kind, String(m.year)].filter(Boolean).join(', ')}. ${[m.j !== null && 'Jill ' + fj(m) + '/10', m.c !== null && 'Cody ' + fc(m) + '/10', both(m) && 'JC score ' + avg(m) + '/10'].filter(Boolean).join(', ')}.`;
  const sec = (cat) => { const l = byDate(inCat(cat)).filter((m) => !thin(m)); return l.length ? `## ${CATEGORIES[cat].label} reviews\n\n${l.map(line).join('\n')}\n` : ''; };
  fs.writeFileSync(path.join(OUT, 'llms.txt'), `# ${SITE.name}\n\n> ${SITE.description}\n\nJill and Cody are a married couple who review the cruises they have taken, the movies they have watched and the restaurants they have eaten at. Each of them gives every review their own score out of ten; the JC score is the average of the two.\n\n## Sections\n\n- [Cruise reviews](${abs('/cruises/')}): ${cnt(cr)} cruises, ${days} days at sea, ${new Set(cr.map((m) => m.line).filter(Boolean)).size} cruise lines. Each cruise is scored on Ship, Food, Ports and Value.\n- [All cruises by year](${abs('/cruises/all/')})\n- [Cruises ranked](${abs('/cruises/ranked/')})\n- [Movie reviews](${abs('/movies/')})\n- [Restaurant reviews](${abs('/restaurants/')})\n\n## Cruises taken\n\n${byDate(cr).map((m) => `- ${m.year}: ${m.title}${m.kind ? ' (' + m.kind + ')' : ''}`).join('\n')}\n\n${sec('cruises')}\n${sec('restaurants')}\n${sec('movies')}`);
}
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${built.map((p) => `  <url><loc>${SITE.url}${p}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`Built ${built.length} pages from ${items.length} reviews into ${OUT}/`);
