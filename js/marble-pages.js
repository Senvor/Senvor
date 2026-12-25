// The marble run look, part 1: its pages. They are read from the normal pages, so every text, link and picture is written only once.
// The classes say what a thing is on the wall: .run is lettering that marbles roll through, .drop a funnel with a hole, .ball a big glass marble, .key a push button.
// js/marble.js looks where the browser puts them and builds the parts there.
(() => {
'use strict';
const { h, build: deepBuild } = window.deepPages;
const all = (el, q) => el ? [...el.querySelectorAll(q)] : [], say = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1), copyOf = el => [...el.childNodes].map(n => n.cloneNode(true));
const out = (href, text, more) => h('a', { href, target: '_blank', rel: 'noopener', ...more }, text), touch = matchMedia('(hover: none)');
const drop = (href, name, tells, more) => h('a', { class: 'drop', href, ...more }, h('i', { class: 'hole', 'aria-hidden': true }), h('b', {}, name), tells && h('span', {}, tells));
const key = a => { a.classList.add('key'); return a; };
const page = (key, title, ...kids) => ({ key, title, el: h('section', { class: 'page ' + key }, ...kids) });

/* ---------- The home page becomes four pages ---------- */
function homePages(d, deep) {
  const t = q => say(d.querySelector(q)), hire = d.querySelector('.cta a[href^="http"]'), mail = d.querySelector('.cmail')?.dataset.copy || '', face = d.querySelector('.avatar img'), name = t('.who h1') || 'Senvor';
  const cards = all(d, '.proj').map(c => ({ name: say(c.querySelector('h3')), href: c.querySelector('.links a')?.href, kind: c.dataset.cat || '', state: say(c.querySelector('.badge')).toLowerCase(), line: say(c.querySelector('.tagline')), made: all(c, '.tech li:not(.more-n)').map(say), pic: c.querySelector('.media img')?.src }));
  const count = s => cards.filter(c => c.state === s).length, tally = list([['live', 'live'], ['in progress', 'in progress'], ['up next', 'up next']].map(([s, w]) => [count(s), w]).filter(([n]) => n).map(([n, w]) => `${n} ${w}`));
  const words = d.querySelector('.typed')?.getAttribute('aria-label')?.replace(/\.$/, ''), links = all(d, '#connect .clinks a'), foot = all(d, 'footer p').map(say);
  const home = page('home', d.title,
    h('h1', { class: 'run', 'data-open': true }, name),
    h('div', { class: 'says roof' }, face && h('img', { class: 'ball face', src: face.src, alt: face.alt, width: 288, height: 288 }), h('p', { class: 'role' }, t('.role')), words && h('p', {}, words + '.'), hire && h('p', { class: 'hire' }, 'Open to work: ', out(hire.href, say(hire)), '.'),
      h('p', { class: 'how' }, touch.matches ? 'Tap the wall to drop a marble. Draw a line sideways and they roll along it.' : 'Press the wall to drop a marble. Draw a line and they roll along it.')),
    h('nav', { class: 'drops', 'aria-label': 'Ways on' }, drop('#work', t('#work h2') || 'Work', `${cards.length} projects: ${tally}`), drop('#about', t('#about h2') || 'About', 'Who I am and what I can do'), drop('#connect', t('#connect h2') || 'Contact', `My email and ${links.length} profiles`)));
  const work = page('work', `${t('#work h2') || 'Work'} \u2014 Senvor`,
    h('h1', { class: 'hid' }, t('#work h2') || 'Work'),
    h('ul', { class: 'balls' }, cards.map(c => h('li', { 'data-state': c.state.replace(/\W+/g, '-') }, h('a', { class: 'glassy', href: c.href, 'data-line': c.line, 'data-made': list(c.made) }, h('img', { class: 'ball', src: c.pic, alt: '', width: 256, height: 256 }), h('span', { class: 'label' }, h('b', {}, c.name), h('small', {}, (({ web: 'web', hardware: 'hardware', games: 'game', apps: 'app' })[c.kind] || c.kind) + (c.state === 'live' ? '' : ', ' + c.state))))))),
    h('p', { class: 'says', id: 'told', 'data-says': `${cards.length} projects: ${tally}. ${touch.matches ? 'Tap a marble and ride along with it.' : 'Point at a marble to look into it, click it and ride along.'}` }));

  const about = deep.about.el, contact = deep.contact.el, tale = about.querySelector('.tale'), [build, , activity] = all(about, '.foot > div'); tale.querySelector('img')?.remove();
  const chips = s => all(d, `#skills .chips .${s}`).map(say), legend = all(d, '#skills .legend b').map(say);
  const me = page('about', deep.about.title, h('h1', { class: 'hid' }, t('#about h2') || 'About'), h('p', { class: 'tale' }, ...copyOf(tale)),
    build && h('div', { class: 'now-on' }, ...copyOf(build)),
    h('div', { class: 'cups' }, h('h2', {}, t('#skills h2')), h('ul', {}, chips('solid').map(s => h('li', {}, h('i', { class: 'cup full', 'aria-hidden': true }), s)), chips('learning').map(s => h('li', { class: 'soft' }, h('i', { class: 'cup', 'aria-hidden': true }), s))), h('p', { class: 'key-to' }, `A marble in the cup: ${(legend[0] || 'comfortable').toLowerCase()}. An empty cup: ${(legend[1] || 'still learning').toLowerCase()}.`)),
    h('div', { class: 'activity' }, ...copyOf(activity)));

  const [who, where] = mail.split('@'), quote = d.querySelector('.quote');
  const reach = page('contact', deep.contact.title, h('h1', { class: 'hid' }, t('#connect h2') || 'Contact'),
    h('div', { class: 'mail' }, h('a', { class: 'post', href: 'mailto:' + mail }, h('span', {}, who + '@'), h('span', {}, where)), h('p', { class: 'acts' }, key(h('button', { type: 'button', 'data-copy': mail }, t('#copy-email') || 'Copy email')), hire && key(out(hire.href, say(hire))))),
    h('div', { class: 'galton' }, h('ul', { class: 'bins' }, links.map(a => h('li', {}, out(a.href, say(a), { class: 'bin' }))))),
    h('div', { class: 'says' }, h('p', {}, t('#still .lead').replace(/scrolled all the way down/, 'rolled all the way down')), h('p', { class: 'how' }, `${links.length} profiles, ${links.length} slots. ${touch.matches ? 'Tap' : 'Press'} above the pins to drop marbles: most land in the middle, and nobody can say which one goes where.`), quote && h('p', { class: 'quote' }, say(quote.querySelector('p')), ' ', h('cite', {}, say(quote.querySelector('cite')))), h('p', { class: 'made' }, foot.join('. ').replace(/ \u00b7 /g, '. ') + '.')));
  return [home, work, me, reach];
}

/* ---------- A project page: its title as a run, its marble, and a sheet of paper with everything about it ---------- */
function projectPage(d, deep) {
  const el = deep.el, q = s => el.querySelector(s), t = s => say(d.querySelector(s)), name = t('.pj-head h1'), kind = t('.pj-kicker span'), state = t('.pj-stats li b'), stack = all(d, '.pj-side .chips li').map(say), next = d.querySelector('.pj-nav [rel=next]'), prev = d.querySelector('.pj-nav [rel=prev]');
  const parts = all(el, '.part'), hero = q('.hero img'), size = k => d.querySelector('.pj-hero img')?.getAttribute(k), acts = all(el, '.lead .acts a');
  const p = page('project', deep.title,
    h('div', { class: 'head' }, h('h1', { class: 'run' }, name), h('p', { class: 'line-up' }, t('.pj-tagline'))),
    h('div', { class: 'own' }, hero && h('img', { class: 'ball', src: hero.src, alt: '', width: 256, height: 256 }), h('dl', {}, h('dt', {}, 'Type'), h('dd', {}, kind), h('dt', {}, 'Status'), h('dd', {}, state), stack.length > 0 && [h('dt', {}, 'Made with'), h('dd', {}, list(stack))])),
    h('p', { class: 'acts' }, acts.map(key)),
    h('div', { class: 'sheet', tabindex: 0, role: 'region', 'aria-label': 'About ' + name }, hero && h('img', { class: 'hero', src: hero.src, alt: hero.alt, width: size('width'), height: size('height') }), ...parts),
    h('nav', { class: 'drops', 'aria-label': 'More projects' }, prev && drop(prev.href, say(prev.querySelector('b')), 'Previous project', { rel: 'prev' }), next && drop(next.href, say(next.querySelector('b')), 'Next project', { rel: 'next' })));
  return [{ ...p, key: deep.key }];
}
function build(d, from) {
  const deep = Object.fromEntries(deepBuild(d, from).map(p => [p.key, p]));   // the second look has already sorted out most of it
  return deep.home ? homePages(d, deep) : projectPage(d, Object.values(deep)[0]);
}
window.marblePages = { build };
})();
