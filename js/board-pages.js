// The circuit board look, part 1: its pages. They are read from the normal pages, so every text, link and picture is written only once.
// The classes say what a thing is on the board: .bus is lettering made of copper, .port a connector, .ic a chip, .lcd a display, .key a push button, .led a light.
// js/board.js looks where the browser puts them and builds the parts there.
(() => {
'use strict';
const { h, build: deepBuild } = window.deepPages;
const all = (el, q) => el ? [...el.querySelectorAll(q)] : [], say = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1), copyOf = el => [...el.childNodes].map(n => n.cloneNode(true));
const out = (href, text, more) => h('a', { href, target: '_blank', rel: 'noopener', ...more }, text), led = (state, more) => h('i', { class: 'led ' + state, 'aria-hidden': true, ...more });
const touch = matchMedia('(hover: none)');
const port = (href, name, tells, more) => h('a', { class: 'port', href, ...more }, h('i', { class: 'fingers', 'aria-hidden': true }), h('b', {}, name), tells && h('span', {}, tells));
const key = a => { a.classList.add('key'); a.prepend(h('i', { class: 'push', 'aria-hidden': true })); return a; };
const page = (key, title, ...kids) => ({ key, title, el: h('section', { class: 'page ' + key }, ...kids) });

/* ---------- The home page becomes four pages ---------- */
function homePages(d, deep) {
  const t = q => say(d.querySelector(q)), hire = d.querySelector('.cta a[href^="http"]'), mail = d.querySelector('.cmail')?.dataset.copy || '', face = d.querySelector('.avatar img'), name = t('.who h1') || 'Senvor';
  const cards = all(d, '.proj').map(c => ({ name: say(c.querySelector('h3')), href: c.querySelector('.links a')?.href, kind: c.dataset.cat || '', state: say(c.querySelector('.badge')).toLowerCase(), line: say(c.querySelector('.tagline')), made: all(c, '.tech li:not(.more-n)').map(say), pic: c.querySelector('.media img')?.src }));
  const count = s => cards.filter(c => c.state === s).length, tally = list([['live', 'live'], ['in progress', 'in progress'], ['up next', 'up next']].map(([s, w]) => [count(s), w]).filter(([n]) => n).map(([n, w]) => `${n} ${w}`));
  const words = d.querySelector('.typed')?.getAttribute('aria-label')?.replace(/\.$/, ''), links = all(d, '#connect .clinks a'), foot = all(d, 'footer p').map(say), made = /Made in [^\u00b7]+/.exec(foot.join(' ')), year = /\u00a9 ?(\d{4})/.exec(foot.join(' '));
  const home = page('home', d.title,
    h('h1', { class: 'bus' }, name),
    h('nav', { class: 'ports', 'aria-label': 'Connectors' }, port('#work', t('#work h2') || 'Work', `${cards.length} projects: ${tally}`), port('#about', t('#about h2') || 'About', 'Who I am and what I can do'), port('#connect', t('#connect h2') || 'Contact', `My email and ${links.length} profiles`)),
    face && h('figure', { class: 'eprom' }, h('img', { src: face.src, alt: face.alt, width: 288, height: 288 }), h('figcaption', {}, h('b', {}, name), h('span', {}, 'Self-taught'), made && h('span', {}, made[0].trim()))),
    h('div', { class: 'says' }, h('p', { class: 'role' }, t('.role')), words && h('p', {}, words + '.'), hire && h('p', { class: 'hire' }, led('live'), 'Open to work: ', out(hire.href, say(hire)), '.'),
      h('p', { class: 'how' }, `This whole site is one circuit board, and you are the electricity. ${touch.matches ? 'Tap' : 'Press'} a gold connector to travel, or bare board to spark.`)));

  const work = page('work', `${t('#work h2') || 'Work'} \u2014 Senvor`,
    h('h1', { class: 'hid' }, t('#work h2') || 'Work'),
    h('ul', { class: 'chips', style: `--in4:${Math.ceil(cards.length / 4)};--in3:${Math.ceil(cards.length / 3)}` }, cards.map(c => h('li', { 'data-kind': c.kind, 'data-state': c.state.replace(/\W+/g, '-') }, h('a', { class: 'ic', href: c.href, 'data-pic': c.pic, 'data-line': c.line, 'data-made': list(c.made) }, h('b', {}, c.name), h('small', {}, (({ web: 'web', hardware: 'hardware', games: 'game', apps: 'app' })[c.kind] || c.kind) + (c.state === 'live' ? '' : ', ' + c.state))), led(c.state === 'live' ? 'live' : 'wait', { title: c.state })))),
    h('div', { class: 'lcd show', 'aria-hidden': true }, h('div', { class: 'glass' }, h('img', { alt: '' }), h('h2', {}), h('p', {}))),
    h('p', { class: 'says', id: 'tally' }, `${cards.length} projects: ${tally}. ${touch.matches ? 'Tap a chip to go to it.' : 'Point at a chip to see it, click it to go there.'}`));

  const about = deep.about.el, contact = deep.contact.el, tale = about.querySelector('.tale'), [build, skills, activity] = all(about, '.foot > div');
  tale.querySelector('img')?.remove();
  const chips = s => all(d, `#skills .chips .${s}`).map(say), legend = all(d, '#skills .legend b').map(say);
  const me = page('about', deep.about.title, h('h1', { class: 'hid' }, t('#about h2') || 'About'), h('p', { class: 'tale' }, ...copyOf(tale)),
    build && h('div', { class: 'now' }, ...copyOf(build)),
    h('div', { class: 'bom' }, h('h2', {}, t('#skills h2')), h('ul', {}, chips('solid').map(s => h('li', {}, h('i', { class: 'cap full', 'aria-hidden': true }), s)), chips('learning').map(s => h('li', { class: 'soft' }, h('i', { class: 'cap half', 'aria-hidden': true }), s))), h('p', { class: 'key-to' }, h('span', {}, h('i', { class: 'cap full' }), (legend[0] || 'Comfortable')), h('span', {}, h('i', { class: 'cap half' }), (legend[1] || 'Still learning')))),
    h('div', { class: 'activity' }, ...copyOf(activity)));

  const [who, where] = mail.split('@'), quote = d.querySelector('.quote');
  const reach = page('contact', deep.contact.title, h('h1', { class: 'hid' }, t('#connect h2') || 'Contact'),
    h('div', { class: 'mail' }, h('a', { class: 'post', href: 'mailto:' + mail }, h('span', {}, who + '@'), h('span', {}, where)), h('p', { class: 'acts' }, key(h('button', { type: 'button', 'data-copy': mail }, t('#copy-email') || 'Copy email')), hire && key(out(hire.href, say(hire))))),
    h('ul', { class: 'pins' }, links.map((a, i) => h('li', {}, out(a.href, say(a), { class: 'pin' })))),
    h('div', { class: 'says' }, h('p', {}, t('#still .lead').replace(/scrolled all the way down/, 'went through the whole circuit')), quote && h('p', {}, say(quote.querySelector('p')), ' ', h('cite', {}, say(quote.querySelector('cite'))))),
    h('nav', { class: 'ports' }, port('#top', 'Home', 'Back to where the current starts')), h('p', { class: 'made' }, foot.join('. ').replace(/ \u00b7 /g, '. ') + '.'));
  return [home, work, me, reach];
}

/* ---------- A project page: the title, the chip, and a display with everything about it ---------- */
function projectPage(d, deep) {
  const el = deep.el, q = s => el.querySelector(s), t = s => say(d.querySelector(s)), name = t('.pj-head h1'), kind = t('.pj-kicker span'), state = t('.pj-stats li b'), stack = all(d, '.pj-side .chips li').map(say), next = d.querySelector('.pj-nav [rel=next]'), prev = d.querySelector('.pj-nav [rel=prev]');
  const parts = all(el, '.part'), hero = q('.hero img'), repo = q('[data-facts]')?.dataset.facts, acts = all(el, '.lead .acts a');
  const p = page('project', deep.title,
    h('div', { class: 'head' }, h('h1', { class: 'bus' }, name), h('p', { class: 'tag' }, t('.pj-tagline'))),
    h('div', { class: 'part-of' }, h('ul', { class: 'legs' }, stack.filter((_, i) => i % 2 === 0).map(s => h('li', {}, s))), h('div', { class: 'ic big' }, h('b', {}, name), h('small', {}, kind), h('small', {}, state, led(/progress/i.test(state) ? 'wait' : 'live')), h('small', { class: 'date', 'data-date': repo })), h('ul', { class: 'legs' }, stack.filter((_, i) => i % 2).map(s => h('li', {}, s)))),
    h('p', { class: 'acts' }, acts.map(key)),
    h('div', { class: 'lcd' }, h('div', { class: 'glass', tabindex: 0, role: 'region', 'aria-label': 'About ' + name }, hero && h('img', { class: 'hero', src: hero.src, alt: hero.alt }), ...parts)),
    h('nav', { class: 'ports', 'aria-label': 'More projects' }, next && port(next.href, say(next.querySelector('b')), 'Next project', { rel: 'next' }), prev && port(prev.href, say(prev.querySelector('b')), 'Previous project', { rel: 'prev' })));
  return [{ ...p, key: deep.key }];
}
function build(d, from) {
  const deep = Object.fromEntries(deepBuild(d, from).map(p => [p.key, p]));   // the second look has already sorted out most of it
  return deep.home ? homePages(d, deep) : projectPage(d, Object.values(deep)[0]);
}
window.boardPages = { build };
})();
