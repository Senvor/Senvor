// The bottomless look, part 1: its pages. They are read from the normal pages, so every text, link and picture is written only once.
// build() turns a normal page into pages of the new look, dress() makes their buttons work, visit() asks GitHub for the numbers.
// Only the normal look has the recent commits, the GitHub activity, the live demos and the two little tools: they do not suit the other ones.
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
    h('div', { class: 'foot two' },
      build && h('div', {}, h('h2', {}, t('#building h2')), h('p', {}, h('a', { href: now?.querySelector('a')?.href }, say(build.querySelector('h3'))), '. ', ...(now ? copyOf(now) : [])), all(build, '.now ~ p').map(p => h('p', {}, ...copyOf(p)))),
      h('div', {}, h('h2', {}, t('#skills h2')), chips('solid').length > 0 && h('p', {}, `${legend[0] || 'Comfortable'} with ${list(chips('solid'))}.`), chips('learning').length > 0 && h('p', {}, `${legend[1] || 'Still learning'} ${list(chips('learning'))}.`))));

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
  const shots = all(d, '.pj-gallery figure'), plain = s => s.replace(/\s*[\u2190-\u21ff\u25a0-\u25ff]\s*/g, ' ').trim();
  const el = h('article', { class: 'page project' },
    h('h1', { class: 'big', 'data-tall': .42 }, name),
    h('div', { class: 'lead' },
      h('div', {}, h('p', { class: 'tag' }, t('.pj-tagline')), h('p', { class: 'acts' }, all(d, '.pj-actions a').map(a => out(a.href, plain(say(a)))), (extra.get(from) || []).map(([href, t]) => out(href, t)))),
      h('dl', { class: 'facts', 'data-facts': repo }, h('dt', {}, 'Type'), h('dd', {}, t('.pj-kicker span')), h('dt', {}, 'Status'), h('dd', {}, t('.pj-stats li b')), stack.length > 0 && [h('dt', {}, 'Made with'), h('dd', {}, stack.join(', '))])),
    hero && h('figure', { class: 'hero' }, h('img', { src: hero.src, alt: hero.alt })),
    all(d, '.pj-body > section').filter(s => s.querySelector(':scope > h2 > i') && !s.matches('.pj-demo')).map(s => part(title(s), ...all(s, ':scope > p, :scope > ul').map(e => h(e.localName, {}, ...copyOf(e))))),
    shots.length > 0 && part('Gallery', h('div', { class: 'shots' }, shots.map(f => { const i = f.querySelector('img'); return h('figure', {}, h('button', { type: 'button', 'data-view': true }, h('img', { src: i.src, alt: i.alt, loading: 'lazy' })), h('figcaption', {}, say(f.querySelector('figcaption')))); }))),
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

/* ---------- Putting it on a page ---------- */
const visited = new WeakSet();
function dress(page) {
  all(page, '[data-copy]').forEach(copier); view(all(page, '[data-view]'));
}
function visit(page) {                   // resolves when the numbers are in; the page is fine without them
  if (visited.has(page)) return Promise.resolve(false); visited.add(page);
  const jobs = all(page, '[data-facts]').map(facts);
  return Promise.allSettled(jobs).then(() => jobs.length > 0);
}
window.deepPages = { h, build, dress, visit };
})();
