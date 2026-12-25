// The bottomless look, part 1: its pages. They are read from the normal pages, so every text, link and picture is written only once.
// build() turns a normal page into pages of the new look, dress() makes their buttons work, visit() asks GitHub for the numbers.
(() => {
'use strict';
const h = (tag, more = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(more)) if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v); e.append(...kids.flat().filter(k => k != null && k !== false && k !== '')); return e; };
const all = (el, q) => el ? [...el.querySelectorAll(q)] : [], say = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1), first = t => t && t[0].toUpperCase() + t.slice(1);
const out = (href, text, more) => h('a', { href, target: '_blank', rel: 'noopener', ...more }, text);
const copyOf = el => [...el.cloneNode(true).childNodes];
const touch = matchMedia('(hover: none)');
const whole = t => t.split(/(\S*-\S*)/).map(w => w.includes('-') ? h('span', { style: 'white-space:nowrap' }, w) : w);   // Non-Linear stays on one line

const extra = new Map(), bare = u => (u || '').replace(/index\.html$/, '');

/* ---------- The home page becomes four pages ---------- */
function homePages(d) {
  const t = q => say(d.querySelector(q)), hire = d.querySelector('.cta a[href^="http"]'), mail = d.querySelector('.cmail')?.dataset.copy || '', cards = all(d, '.proj');
  const page = (key, title, drop, ...kids) => ({ key, title, el: h('section', { class: 'page ' + key, 'data-drop': drop }, ...kids) });
  const words = [t('.role'), d.querySelector('.typed')?.getAttribute('aria-label')].filter(Boolean).map(s => s.replace(/\.$/, '') + '.').join(' ');
  const home = page('home', d.title, 'word',
    h('h1', { class: 'big', id: 'word', 'data-tall': .62 }, t('.who h1') || 'Senvor'),
    h('div', { class: 'foot' },
      h('div', { class: 'says' }, h('p', {}, words), hire && h('p', {}, 'Open to work: ', out(hire.href, say(hire)), '.'),
        h('p', { id: 'how' }, `This page has no bottom. ${touch.matches ? 'Swipe up on a letter' : 'Put the water drop on a letter and scroll'}, and you fall in. My work is down there.`)),
      h('p', { id: 'own' }, h('label', { for: 'mine' }, 'Write your own word'), h('input', { id: 'mine', type: 'text', maxlength: 14, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }), h('input', { id: 'ink', type: 'color', 'aria-label': 'Ink colour', title: 'Ink colour' }))));

  for (const c of cards) { const [own, ...more] = all(c, '.links a'); extra.set(bare(own?.href), more.filter(a => !/^(live site|repository|play)$/i.test(say(a))).map(a => [a.href, say(a)])); }
  const kind = c => ({ web: 'web', hardware: 'hardware', games: 'game', apps: 'app' })[c] || c || '', state = c => say(c.querySelector('.badge')).toLowerCase(), count = s => cards.filter(c => state(c) === s).length;
  const tally = list([['live', 'live'], ['in progress', 'in progress'], ['up next', 'up next']].map(([s, w]) => [count(s), w]).filter(([n]) => n).map(([n, w]) => `${n} ${w}`));
  const work = page('work', `${t('#work h2') || 'Work'} \u2014 Senvor`, 'names',
    h('h1', { class: 'hid' }, t('#work h2') || 'Work'),
    h('ul', { class: 'names', 'data-fit': '30 190' }, cards.map(c => {
      const made = all(c, '.tech li:not(.more-n)').map(say), s = state(c);
      return [h('li', { 'data-pic': c.querySelector('.media img')?.src }, h('a', { href: c.querySelector('.links a')?.href }, whole(say(c.querySelector('h3')))), h('sup', {}, h('small', {}, kind(c.dataset.cat) + (s && s !== 'live' ? ', ' + s : ''))), h('span', { class: 'what' }, say(c.querySelector('.tagline')) + (made.length ? ` Made with ${list(made)}.` : ''))), ' '];
    }).flat()),
    h('div', { class: 'foot' }, h('p', { class: 'says', id: 'told' }, `${cards.length} projects: ${tally}. ${touch.matches ? 'Tap one to fall in.' : 'Point at one to see it, click it to fall in.'}`)));

  const chips = s => all(d, `#skills .chips .${s}`).map(say), legend = all(d, '#skills .legend b').map(say), build = d.querySelector('#building .build'), now = build?.querySelector('.now');
  const face = d.querySelector('.avatar img'), tale = h('p', { class: 'tale', 'data-fit': '21 76' }, face && h('img', { src: face.src, alt: face.alt, width: 288, height: 288 }));
  for (const li of all(d, '#about .bullets li')) tale.append(' ', ...copyOf(li)); without(tale);
  const about = page('about', `${t('#about h2') || 'About'} \u2014 Senvor`, null, h('h1', { class: 'hid' }, t('#about h2') || 'About'), tale,
    h('div', { class: 'foot three' },
      build && h('div', {}, h('h2', {}, t('#building h2')), h('p', {}, h('a', { href: now?.querySelector('a')?.href }, say(build.querySelector('h3'))), '. ', ...(now ? copyOf(now) : [])), all(build, '.now ~ p').map(p => h('p', {}, ...copyOf(p)))),
      h('div', {}, h('h2', {}, t('#skills h2')), chips('solid').length > 0 && h('p', {}, `${legend[0] || 'Comfortable'} with ${list(chips('solid'))}.`), chips('learning').length > 0 && h('p', {}, `${legend[1] || 'Still learning'} ${list(chips('learning'))}.`)),
      h('div', {}, h('h2', {}, t('#activity h2')), h('div', { class: 'days', 'data-days': OWNER, 'data-from': '2026-05-24' }), h('p', { 'data-days-said': true }, out('https://github.com/' + OWNER, 'See my activity on GitHub')))));

  const [who, where] = mail.split('@'), dot = where ? where.lastIndexOf('.') : 0, quote = d.querySelector('.quote');
  const contact = page('contact', `${t('#connect h2') || 'Contact'} \u2014 Senvor`, 'word',
    h('h1', { class: 'big', 'data-tall': .62, 'data-text': mail, 'data-cuts': where && [who + '@', where.slice(0, dot), where.slice(dot)].join('|') }, h('a', { href: 'mailto:' + mail, 'aria-label': mail }, mail)),
    h('div', { class: 'foot' },
      h('div', { class: 'says' }, h('p', {}, t('#still .lead').replace(/scrolled/, 'fell')), h('p', { class: 'acts' }, h('button', { type: 'button', 'data-copy': mail }, t('#copy-email') || 'Copy email'), hire && out(hire.href, say(hire))),
        quote && h('p', {}, say(quote.querySelector('p')), ' ', h('cite', {}, say(quote.querySelector('cite'))))),
      h('div', {}, h('ul', { class: 'links' }, all(d, '#connect .clinks a').map(a => h('li', {}, out(a.href, say(a))))), h('p', { class: 'made' }, all(d, 'footer p').map(say).join('. ').replace(/ \u00b7 /g, '. ') + '.'))));
  return [home, work, about, contact];
}
// The big text leaves out the age. A number like that does not have to fill a screen.
const without = el => { for (const n of el.childNodes) if (n.nodeType === 3) n.data = n.data.replace(/\b(an? )\d+[- ]year[- ]old /i, '$1'); };

/* ---------- A project page stays one page ---------- */
function projectPage(d, key, from) {
  const t = q => say(d.querySelector(q)), name = t('.pj-head h1'), repo = d.querySelector('[data-repo-stats]')?.dataset.repoStats, stack = all(d, '.pj-side .chips li').map(say), hero = d.querySelector('.pj-hero img'), hire = d.querySelector('.pj-hire'), next = d.querySelector('.pj-nav [rel=next]'), prev = d.querySelector('.pj-nav [rel=prev]');
  const part = (title, ...kids) => h('section', { class: 'part' }, h('h2', {}, title), h('div', {}, ...kids)), title = el => [...el.querySelector('h2').childNodes].filter(n => n.nodeType === 3).map(n => n.data).join('').trim();
  const demo = d.querySelector('.pj-frame'), shots = all(d, '.pj-gallery figure'), plain = s => s.replace(/\s*[\u2190-\u21ff\u25a0-\u25ff]\s*/g, ' ').trim();
  const el = h('article', { class: 'page project' },
    h('h1', { class: 'big', 'data-tall': .42 }, name),
    h('div', { class: 'lead' },
      h('div', {}, h('p', { class: 'tag' }, t('.pj-tagline')), h('p', { class: 'acts' }, all(d, '.pj-actions a').map(a => out(a.href, plain(say(a)))), (extra.get(from) || []).map(([href, t]) => out(href, t)))),
      h('dl', { class: 'facts', 'data-facts': repo }, h('dt', {}, 'Type'), h('dd', {}, t('.pj-kicker span')), h('dt', {}, 'Status'), h('dd', {}, t('.pj-stats li b')), stack.length > 0 && [h('dt', {}, 'Made with'), h('dd', {}, stack.join(', '))])),
    hero && h('figure', { class: 'hero' }, h('img', { src: hero.src, alt: hero.alt })),
    all(d, '.pj-body > section').filter(s => s.querySelector(':scope > h2 > i') && !s.matches('.pj-demo')).map(s => part(title(s), ...all(s, ':scope > p, :scope > ul').map(e => h(e.localName, {}, ...copyOf(e))))),
    key === 'evogen' && h('section', { class: 'part toy', 'data-toy': 'bloodline' }, h('h2', {}, 'Bloodline, a demo'), h('div', {}, h('p', {}, 'A tiny taste of EvoGen: each life passes its traits on, with a few mutations. Pick a creature to look at it.'), h('div', { class: 'tree' }), h('p', { class: 'line', role: 'status' }), h('p', { class: 'acts' }, [['next', 'Pass it on'], ['new', 'New lineage'], ['save', 'Save as a picture']].map(([k, w]) => h('button', { type: 'button', 'data-do': k }, w))))),
    key === 'devruler' && h('section', { class: 'part toy', 'data-toy': 'converter' }, h('h2', {}, 'Unit converter'), h('div', {}, h('p', {}, 'Uses exact conversion factors, so results can differ slightly from the rounded numbers printed on the ruler.'), h('div', { class: 'convert' }), h('p', { class: 'answer', role: 'status' }))),
    demo && h('section', { class: 'part demo' }, h('h2', {}, title(d.querySelector('.pj-demo'))), h('div', { 'data-demo': demo.dataset.src }, h('p', {}, say(demo.querySelector('small'))), h('button', { type: 'button' }, plain(say(demo.querySelector('button')))))),
    shots.length > 0 && part('Gallery', h('div', { class: 'shots' }, shots.map(f => { const i = f.querySelector('img'); return h('figure', {}, h('button', { type: 'button', 'data-view': true }, h('img', { src: i.src, alt: i.alt, loading: 'lazy' })), h('figcaption', {}, say(f.querySelector('figcaption')))); }))),
    repo && h('section', { class: 'part' }, h('h2', {}, 'Recent commits'), h('div', { 'data-commits': repo }, h('p', {}, out(`https://github.com/${OWNER}/${repo}`, `${OWNER}/${repo} on GitHub`)))),
    hire && part('Hire me', h('p', {}, say(hire.querySelector('p')), ' ', out(hire.querySelector('a').href, plain(say(hire.querySelector('a')))), '.')),
    h('nav', { class: 'door', 'aria-label': 'Next' }, h('p', {}, 'Next project'), next && h('p', { class: 'big', 'data-tall': .42 }, h('a', { rel: 'next', href: next.href }, say(next.querySelector('b')))), h('p', { class: 'line' }, prev && ['Previous project: ', h('a', { rel: 'prev', href: prev.href }, say(prev.querySelector('b'))), '. '], h('span', { 'data-size': true }))));
  return [{ key, title: d.title, el }];
}
function build(d, from) {                // d: a normal page, from: its address
  for (const a of ['href', 'src', 'data-src']) for (const x of all(d, `[${a}]`)) { try { x.setAttribute(a, new URL(x.getAttribute(a), from).href); } catch {} }
  const m = /projects\/([\w-]+)\//.exec(from); return m ? projectPage(d, m[1], bare(from)) : homePages(d);
}

/* ---------- Copy ---------- */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const t = h('textarea', { readonly: true, style: 'position:fixed;opacity:0' }); t.value = text; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} t.remove(); return ok;   // older browsers
}
function copier(button) {
  const text = button.textContent; let back;
  button.addEventListener('click', async () => { button.style.minWidth = button.offsetWidth + 'px'; button.textContent = await copy(button.dataset.copy) ? 'Copied' : 'Please copy it by hand'; clearTimeout(back); back = setTimeout(() => { button.textContent = text; }, 1800); });
}

/* ---------- GitHub. Answers are kept for a while, because the public API allows about 60 questions an hour. ---------- */
const OWNER = 'Senvor';
async function ask(url, key, hours) {    // same keys and shapes as the normal look, so each question is asked once for both
  try { const old = JSON.parse(localStorage.getItem(key)); if (old && Date.now() - old.t < hours * 36e5) return old.d; } catch {}
  const r = await fetch(url); if (!r.ok) throw Error(r.status); const d = await r.json();
  try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d })); } catch {}
  return d;
}
const repo = path => ask(`https://api.github.com/repos/${OWNER}/${path}`, 'gh2:' + path, 1);
function ago(iso) {
  const d = Math.floor((Date.now() - new Date(iso)) / 864e5), m = Math.floor(d / 30), y = Math.floor(d / 365);
  return d < 1 ? 'today' : d < 2 ? 'yesterday' : d < 30 ? `${d} days ago` : m < 2 ? 'a month ago' : m < 12 ? `${m} months ago` : y < 2 ? 'a year ago' : `${y} years ago`;
}
async function facts(box) {
  const r = await repo(box.dataset.facts), add = (a, b) => box.append(h('dt', {}, a), h('dd', {}, b));
  add('Last push', ago(r.pushed_at)); if (r.language) add('Main language', r.language); if (r.stargazers_count) add('Stars', String(r.stargazers_count));
}
async function commits(box) {
  const got = await repo(box.dataset.commits + '/commits?per_page=5'); if (!got.length) return;
  box.prepend(h('ol', { class: 'commits' }, got.map(c => h('li', {}, out(c.html_url, c.commit.message.split('\n')[0]), h('span', {}, ago(c.commit.author.date)))))); box.lastElementChild.classList.add('line');
}
const DAY = 864e5, dayOf = s => Date.parse(s + 'T00:00:00Z');
function blankDays(box) {                // seven squares a week, from the first day until today
  const from = dayOf(box.dataset.from), until = Math.floor(Date.now() / DAY) * DAY;
  for (let i = new Date(from).getUTCDay(); i--;) box.append(h('i', { class: 'off' })); for (let t = from; t <= until; t += DAY) box.append(h('i'));
}
async function days(box) {
  const said = box.parentElement.querySelector('[data-days-said]'), cells = all(box, 'i:not(.off)'), from = dayOf(box.dataset.from); let sum = 0;
  try {
    const d = await ask(`https://github-contributions-api.jogruber.de/v4/${box.dataset.days}?y=last`, 'gh:contrib2', 6);
    for (const c of d.contributions) { const i = Math.round((dayOf(c.date) - from) / DAY); if (i < 0 || !cells[i]) continue; sum += c.count; cells[i].className = 'l' + Math.max(0, Math.min(4, c.level | 0)); cells[i].title = `${c.count} on ${c.date}`; }
    said.replaceChildren(out('https://github.com/' + box.dataset.days, `${sum.toLocaleString('en')} contributions`), ` since ${new Date(from).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}. One square is one day.`);
  } catch { box.remove(); return; }
  const u = await ask('https://api.github.com/users/' + box.dataset.days, 'gh:user', 1); said.append(` ${u.public_repos} public repos.`);
}

/* ---------- Live demo: a real desktop-sized window, scaled down to fit ---------- */
function demo(box) {
  const before = [...box.childNodes]; box.closest('.page').addEventListener('leave', () => box.replaceChildren(...before));   // it stops when you go
  box.querySelector('button').addEventListener('click', () => {
    const stage = h('div', { class: 'stage' }), f = h('iframe', { src: box.dataset.demo, title: 'Live demo', allow: 'microphone; autoplay; fullscreen' });
    const fit = () => { const w = box.clientWidth, k = Math.min(1, w / 1280); f.style.width = Math.max(w, 1280) + 'px'; f.style.transform = `scale(${k})`; stage.style.height = 800 * k + 'px'; };
    stage.append(f); box.replaceChildren(stage); fit(); new ResizeObserver(fit).observe(box);
  });
}

/* ---------- Pictures ---------- */
function view(buttons) {
  buttons.forEach((b, i) => b.addEventListener('click', () => {
    let at = i; const img = h('img'), d = h('dialog', { class: 'view' }, h('form', { method: 'dialog' }, h('button', {}, 'Close')), img);
    const show = n => { at = (n + buttons.length) % buttons.length; const from = buttons[at].querySelector('img'); img.src = from.src; img.alt = from.alt; d.setAttribute('aria-label', from.alt); };
    show(i); b.closest('#deep,#board,#marble').append(d); d.showModal(); d.addEventListener('close', () => { d.remove(); b.focus(); });
    d.addEventListener('click', e => { if (e.target === d || e.target === img) d.close(); });
    d.addEventListener('keydown', e => { if (e.key === 'ArrowRight') show(at + 1); if (e.key === 'ArrowLeft') show(at - 1); });
  }));
}

/* ---------- Bloodline: a tiny taste of EvoGen ---------- */
function bloodline(toy) {
  const TRAITS = ['Quick learner', 'Night owl', 'Stubborn', 'Lucky', 'Curious', 'Steady hands', 'Restless', 'Cheerful'], any = n => Math.floor(Math.random() * n);
  const tree = toy.querySelector('.tree'), says = toy.querySelector('[role=status]'); let line = [], born = 0, picked = 0;
  const founder = () => ({ bits: Array.from({ length: 32 }, () => Math.random() < .5), hue: any(360), trait: TRAITS[any(TRAITS.length)], founder: true });
  const child = p => { const changed = Math.random() < .35; return { bits: p.bits.map(b => Math.random() < .12 ? !b : b), hue: (p.hue + any(41) - 20 + 360) % 360, trait: changed ? TRAITS[any(TRAITS.length)] : p.trait, changed }; };
  const paint = (c, g) => { const x = c.getContext('2d'); x.clearRect(0, 0, 8, 8); x.fillStyle = `hsl(${g.hue} 70% 50%)`; g.bits.forEach((b, i) => { if (b) { x.fillRect(i % 4, i >> 2, 1, 1); x.fillRect(7 - i % 4, i >> 2, 1, 1); } }); x.fillStyle = '#0f0f0f'; x.fillRect(2, 3, 1, 1); x.fillRect(5, 3, 1, 1); };
  const add = g => { g.n = ++born; line.push(g); if (line.length > 6) line.shift(); };
  const pick = i => { picked = i; all(tree, 'button').forEach((b, k) => b.setAttribute('aria-pressed', k === i)); const g = line[i]; says.textContent = `Generation ${g.n} ${g.founder ? 'starts a new line' : g.changed ? 'mutated' : 'inherited'}: ${g.trait.toLowerCase()}. Colour hue ${g.hue}\u00b0.`; };
  const draw = () => { tree.replaceChildren(...line.map((g, i) => { const c = h('canvas', { width: 8, height: 8 }), b = h('button', { type: 'button', 'aria-label': `Generation ${g.n}, ${g.trait}` }, c); b.onclick = () => pick(i); paint(c, g); return b; })); pick(line.length - 1); };
  const start = () => { line = []; born = 0; add(founder()); add(child(line[0])); add(child(line[1])); draw(); };
  const act = { next() { add(child(line.at(-1))); draw(); }, new: start, save() {
    const c = h('canvas', { width: 256, height: 256 }), x = c.getContext('2d'), s = h('canvas', { width: 8, height: 8 }); paint(s, line[picked]); x.imageSmoothingEnabled = false; x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256); x.drawImage(s, 0, 0, 256, 256);
    c.toBlob(b => { const a = h('a', { href: URL.createObjectURL(b), download: `senvor-bloodline-gen-${line[picked].n}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); });
  } };
  all(toy, '[data-do]').forEach(b => b.addEventListener('click', () => act[b.dataset.do]())); start();
}

/* ---------- The table on DevRuler, for any number ---------- */
function converter(toy) {
  const SETS = {   // every unit as a factor to one base unit; temperature has formulas instead
    Length: { mm: .001, cm: .01, m: 1, km: 1000, in: .0254, ft: .3048, yd: .9144, mi: 1609.344 },
    Area: { 'cm\u00b2': 1e-4, 'm\u00b2': 1, 'km\u00b2': 1e6, 'in\u00b2': 6.4516e-4, 'ft\u00b2': .09290304, 'yd\u00b2': .83612736, acre: 4046.8564224 },
    Volume: { mL: .001, L: 1, 'fl oz': .0295735295625, cup: .2365882365, qt: .946352946, gal: 3.785411784 },
    Mass: { g: .001, kg: 1, oz: .028349523125, lb: .45359237 },
    Temperature: { '\u00b0C': 0, '\u00b0F': 0, K: 0 } };
  const FIRST = { Length: ['in', 'cm'], Area: ['ft\u00b2', 'm\u00b2'], Volume: ['L', 'qt'], Mass: ['kg', 'lb'], Temperature: ['\u00b0F', '\u00b0C'] };
  const box = toy.querySelector('.convert'), says = toy.querySelector('.answer');
  const field = (name, tag, more) => { const id = 'unit-' + name.toLowerCase(), e = h(tag, { id, ...more }); box.append(h('label', { for: id }, name, e)); return e; };
  const fill = (sel, names, now) => { sel.replaceChildren(...names.map(n => h('option', {}, n))); sel.value = now; };
  const kind = field('Type', 'select'), val = field('Value', 'input', { type: 'number', step: 'any', value: '1', inputmode: 'decimal' }), from = field('From', 'select'), to = field('To', 'select'), swap = h('button', { type: 'button' }, 'Swap'); box.append(swap);
  const show = n => n.toLocaleString('en', { maximumSignificantDigits: 6 });
  const work = () => {
    const v = parseFloat(val.value), set = SETS[kind.value]; if (!isFinite(v)) { says.textContent = 'Enter a number to convert.'; return; }
    let r; if (kind.value === 'Temperature') { const c = from.value === '\u00b0C' ? v : from.value === '\u00b0F' ? (v - 32) * 5 / 9 : v - 273.15; if (c < -273.15) { says.textContent = 'That is below absolute zero.'; return; } r = to.value === '\u00b0C' ? c : to.value === '\u00b0F' ? c * 9 / 5 + 32 : c + 273.15; }
    else r = v * set[from.value] / set[to.value];
    says.textContent = `${show(v)} ${from.value} = ${show(r)} ${to.value}`;
  };
  const load = () => { const n = Object.keys(SETS[kind.value]); fill(from, n, FIRST[kind.value][0]); fill(to, n, FIRST[kind.value][1]); work(); };
  fill(kind, Object.keys(SETS), 'Length'); kind.addEventListener('change', load); for (const e of [val, from, to]) e.addEventListener('input', work);
  swap.addEventListener('click', () => { [from.value, to.value] = [to.value, from.value]; work(); }); load();
}

/* ---------- Putting it on a page ---------- */
const visited = new WeakSet();
function dress(page) {
  all(page, '[data-copy]').forEach(copier); all(page, '[data-demo]').forEach(demo); view(all(page, '[data-view]')); all(page, '[data-days]').forEach(blankDays);
  all(page, '[data-toy]').forEach(t => ({ bloodline, converter })[t.dataset.toy](t));
}
function visit(page) {                   // resolves when the numbers are in; the page is fine without them
  if (visited.has(page)) return Promise.resolve(false); visited.add(page);
  const jobs = [...all(page, '[data-facts]').map(facts), ...all(page, '[data-commits]').map(commits), ...all(page, '[data-days]').map(days)];
  return Promise.allSettled(jobs).then(() => jobs.length > 0);
}
window.deepPages = { h, build, dress, visit };
})();
