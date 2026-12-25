// The circuit board look, part 2: the board. Every page is a piece of it, every link is copper, and a click is a pulse of electricity that you ride along.
// js/look.js loads this file when somebody presses the chip. Without WebGL 2 the look still works, its links just open the page.
(() => {
'use strict';
const root = document.documentElement, HOME = window.look.home, { h, dress, visit } = window.deepPages, pagesFrom = window.boardPages.build;   // HOME: the address of the site itself
const { min, max, abs, floor, ceil, round, exp, sqrt, hypot, sign, sin, cos, tan, atan2, PI } = Math;
const clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const make = (tag, more) => Object.assign(document.createElement(tag), more);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const box = h('div', { id: 'board', hidden: true }), bar = h('header'), main = h('main'), $ = id => box.querySelector('#' + id), canvas = h('canvas', { id: 'pcb', 'aria-hidden': 'true' });
let gl = null, lighting = null, ready = 0;

let open = false;                        // is this look on?
let W = 1, H = 1, dpr = 1, top = 52;     // the window, and how much of it the bar covers
let clock = 0;

/* ---------- 1. The pages. js/board-pages.js makes them from the normal ones. ---------- */
const PART = { home: '', work: '#work', about: '#about', contact: '#connect' };   // the same addresses as in the normal look
const ALSO = { top: 'home', work: 'work', about: 'about', connect: 'contact', contact: 'contact', still: 'contact', skills: 'about', building: 'about', activity: 'about', bloodline: 'evogen' };
const pages = new Map(); let projects = [];
const paths = !window.claude;            // real addresses, or #names where the page is shown inside something else
function keyOf(href) {                   // which page an address belongs to; null when it leads away from the site
  let u; try { u = new URL(href, HOME); } catch { return null; } if (!u.href.startsWith(HOME)) return null;
  const path = u.href.slice(HOME.length).replace(/[?#][\s\S]*$/, '').replace(/index\.html$/, ''), name = u.hash.slice(1), m = /^projects\/([\w-]+)\/$/.exec(path);
  return m ? m[1] : path ? null : ALSO[name] || (projects.includes(name) ? name : 'home');
}
const fileOf = key => (key in PART ? '' : `projects/${key}/`) + 'index.html';
const addressOf = key => paths ? HOME + (PART[key] ?? `projects/${key}/`) : key in PART ? PART[key] || '#top' : '#' + key;
const nextOf = key => { const all = ['home', 'work', ...projects, 'about', 'contact'], i = all.indexOf(key); return i < 0 ? 'work' : all[(i + 1) % all.length]; };   // one long way around the whole board
const lastOf = key => { const all = ['home', 'work', ...projects, 'about', 'contact'], i = all.indexOf(key); return i < 0 ? 'home' : all[(i + all.length - 1) % all.length]; };
async function load(key) {
  if (pages.has(key)) return pages.get(key);
  const path = fileOf(key), text = await window.look.get(path);
  if (!pages.has(key)) for (const p of pagesFrom(new DOMParser().parseFromString(text, 'text/html'), HOME + path)) if (!pages.has(p.key)) {
    p.el.tabIndex = -1; pages.set(p.key, p); main.append(p.el); dress(p.el);
    if (p.key === 'work') { projects = [...p.el.querySelectorAll('.chips a')].map(a => keyOf(a.href)).filter(Boolean); display(p.el, p.el.querySelector('.chips .ic')); }
  }
  for (const p of pages.values()) if (!(p.key in PART) && projects.length && !p.led) { p.led = true; const a = p.el.querySelector('[rel=next]'); if (a && nextOf(p.key) === 'about') { a.href = HOME + PART.about; a.querySelector('b').textContent = 'About'; a.querySelector('span').textContent = 'That was all of them. Next: me'; fresh(p); } }
  if (!pages.has(key)) throw Error('there is no page called ' + key);
  return pages.get(key);
}

/* ---------- 2. Lettering made of copper. A letter is one or two paths; the board runs a whole bundle of lines along each. ---------- */
// x, y from the bottom left, 1 is the height. Corners are cut at 45 degrees, like on a real board. A third number is the size of the cut.
const LETTERS = (() => {
  const w = .66, g = .2, v = w - g, L = {
    A: [w, [[0, 0], [0, 1], [w, 1], [w, 0]], [[g, .42], [v, .42]]], B: [w, [[g, .5], [w, .5], [w, 1], [0, 1, .06], [0, 0, .06], [w, 0], [w, .305]]], C: [w, [[w, 1], [0, 1], [0, 0], [w, 0]]],
    D: [w, 0, [[0, 0, .06], [0, 1, .06], [w, 1, .3], [w, 0, .3]]], E: [w, [[w, 1], [0, 1], [0, 0], [w, 0]], [[g, .5], [w * .9, .5]]], F: [w, [[w, 1], [0, 1], [0, 0]], [[g, .5], [w * .85, .5]]],
    G: [w, [[w, 1], [0, 1], [0, 0], [w, 0], [w, .5], [.36, .5]]], H: [w, [[0, 1], [0, 0]], [[w, 1], [w, 0]], [[g, .5], [v, .5]]], I: [0, [[0, 1], [0, 0]]], J: [w, [[w, 1], [w, 0], [0, 0], [0, .34]]],
    K: [.72, [[0, 1], [0, 0]], [[.72, 1], [.22, .5], [.72, 0]]], L: [w * .92, [[0, 1], [0, 0], [w * .92, 0]]], M: [1, [[0, 0], [0, 1], [1, 1], [1, 0]], [[.5, .8], [.5, 0]]], N: [w, [[0, 0], [0, 1], [w, 1], [w, 0]]],
    O: [w, 0, [[0, 0], [0, 1], [w, 1], [w, 0]]], P: [w, [[0, 0], [0, 1], [w, 1], [w, .44], [g, .44]]], Q: [w, 0, [[0, 0], [0, 1], [w, 1], [w, 0]]], R: [.7, [[0, 0], [0, 1], [w, 1], [w, .5], [g, .5]], [[.37, .2], [.6, -.03], [.6, -.12]]],
    S: [w, [[w, 1], [0, 1], [0, .5], [w, .5], [w, 0], [0, 0]]], T: [.8, [[0, 1], [.8, 1]], [[.4, .8], [.4, 0]]], U: [w, [[0, 1], [0, 0], [w, 0], [w, 1]]], V: [.76, [[0, 1], [0, .38], [.38, 0, .12], [.76, .38], [.76, 1]]],
    W: [1, [[0, 1], [0, 0], [1, 0], [1, 1]], [[.5, .2], [.5, .82]]], X: [.93, [[0, 1], [.5, .5, .3], [0, 0]], [[.93, 1], [.43, .5, .3], [.93, 0]]], Y: [w, [[0, 1], [0, .46], [v, .46]], [[w, 1], [w, 0], [.04, 0]]],
    Z: [.62, [[0, 1], [.62, 1, .14], [.62, .81], [0, .19], [0, 0, .14], [.62, 0]]], 0: [w, 0, [[0, 0], [0, 1], [w, 1], [w, 0]]], 1: [.2, [[0, .8], [.2, 1], [.2, 0]]], 2: [w, [[0, 1], [w, 1], [w, .5], [0, .5], [0, 0], [w, 0]]],
    3: [w, [[0, 1], [w, 1], [w, 0], [0, 0]], [[.1, .5], [v, .5]]], 4: [w, [[0, 1], [0, .42], [v, .42]], [[w, 1], [w, 0]]], 5: [w, [[w, 1], [0, 1], [0, .5], [w, .5], [w, 0], [0, 0]]], 6: [w, [[w, 1], [0, 1], [0, 0], [w, 0], [w, .5], [g, .5]]],
    7: [w, [[0, 1], [w, 1], [w, .62], [.3, .26], [.3, 0]]], 8: [w, 0, [[0, 0], [0, 1], [w, 1], [w, 0]], 1, [[g, .5], [v, .5]]], 9: [w, [[v, .5], [0, .5], [0, 1], [w, 1], [w, 0], [0, 0]]], '-': [.42, [[0, .5], [.42, .5]]] };
  const out = {}; for (const [c, [wide, ...rest]] of Object.entries(L)) { const strokes = []; let closed = false; for (const r of rest) { if (r === 0) closed = true; else if (r === 1) closed = false; else { strokes.push({ pts: r, closed }); closed = false; } } out[c] = { wide, strokes }; } return out;
})();
const THICK = .3, GAP = .45;             // how wide the bundle of a letter is, and how far the next letter starts
const wideOf = word => { let x = 0; for (const c of word) x += c === ' ' ? .55 : (LETTERS[c]?.wide ?? 0) + GAP; return x - GAP + THICK; };

function cut(pts, closed, k) {           // every sharp corner becomes two soft ones
  const n = pts.length, res = [];
  pts.forEach((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) { res.push([p[0], p[1]]); return; }
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = hypot(a[0] - p[0], a[1] - p[1]), lb = hypot(b[0] - p[0], b[1] - p[1]), ux = (a[0] - p[0]) / la, uy = (a[1] - p[1]) / la, vx = (b[0] - p[0]) / lb, vy = (b[1] - p[1]) / lb;
    if (ux * vx + uy * vy < -.5) { res.push([p[0], p[1]]); return; }   // already soft
    const c = min(p[2] ?? k, la * .5 - .001, lb * .5 - .001); res.push([p[0] + ux * c, p[1] + uy * c], [p[0] + vx * c, p[1] + vy * c]);
  });
  return res;
}
function beside(pts, d, closed) {        // the same path, d to its right
  const n = pts.length, dir = i => { const a = pts[(i + n) % n], b = pts[(i + 1 + n) % n], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const q = pts.map((p, i) => {
    const a = closed || i > 0 ? dir(i - 1) : dir(i), b = closed || i < n - 1 ? dir(i) : a, k = 1 + a[0] * b[0] + a[1] * b[1];
    return [p[0] - (a[1] + b[1]) / k * d, p[1] + (a[0] + b[0]) / k * d];
  });
  for (let i = closed ? 0 : 1; i < (closed ? n : n - 2); i++) {   // a piece that got shorter than nothing is swallowed by its corner: the pieces around it meet
    const j = (i + 1) % n, u = dir(i); if ((q[j][0] - q[i][0]) * u[0] + (q[j][1] - q[i][1]) * u[1] >= 0) continue;
    const a = dir(i - 1), b = dir(i + 1), x = b[0] * a[1] - b[1] * a[0]; if (abs(x) < 1e-6) continue; const t = ((q[j][1] - q[i][1]) * b[0] - (q[j][0] - q[i][0]) * b[1]) / x; q[i] = q[j] = [q[i][0] + a[0] * t, q[i][1] + a[1] * t];
  }
  return q;
}

/* ---------- 3. What lies on a board. Everything is measured in css pixels of its page: x to the right, y down, z up. ---------- */
const UNDER = 0, GOLD = 1, SILK = 2, HOLE = 3, TIN = 4;                          // flat things: copper under the paint, bare gold, white print, a drilled hole, solder
const M = { epoxy: 0, tin: 1, gold: 2, tan: 3, dark: 4, white: 5, steel: 6, glass: 7, light: 8, paint: 9, fr4: 10, can: 11, clay: 12, flex: 13, blue: 14, bore: 15 };   // solid things
const len = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };
function tidy(pts) { return pts.filter((p, i) => !i || hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > .05); }
class Plan {
  constructor() { this.seg = []; this.dot = []; this.high = []; this.box = []; this.cyl = []; this.ball = []; this.tube = []; this.wire = []; this.shade = []; this.glow = []; this.far = []; this.lines = []; this.nets = []; this.taken = []; this.up = []; this.bundles = []; }
  line(pts, hw, kind, { closed = false, z = 0, born = 0, live = kind === GOLD } = {}) {   // one trace
    pts = tidy(pts); if (closed) pts = [...pts, pts[0]]; const n = pts.length, id = live ? this.lines.length : -1; let s = 0; if (n < 2) return -1;
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i], b = pts[i + 1], o = i ? pts[i - 1] : closed ? pts[n - 2] : a, c = i < n - 2 ? pts[i + 2] : closed ? pts[1] : b;
      this.seg.push(o[0], o[1], a[0], a[1], b[0], b[1], c[0], c[1], hw, s, id, kind, z, born); s += hypot(b[0] - a[0], b[1] - a[1]);
    }
    if (live) this.lines.push({ pts, len: s, hw, closed }); return id;
  }
  dotAt(x, y, hx, hy, r, hole, kind, { id = -1, z = 0, born = 0, turn = 0 } = {}) { (z > 1 ? this.high : this.dot).push(x, y, hx, hy, r, hole, kind, id, z, born, cos(turn), sin(turn)); }
  via(x, y, r, id = -1, born = 0) { this.dotAt(x, y, r, r, r, r * .46, GOLD, { id, born }); }
  solid(mesh, x, y, z, hx, hy, hz, mat, { bevel = 1.5, turn = 0, id = -1, tint = 0, text = 0, born = 0, seed = 0 } = {}) { this[mesh].push(x, y, z, bevel, hx, hy, hz, mat, cos(turn), sin(turn), id, tint, text, born, seed, 0); }
  shadow(x, y, hx, hy, r, height, dark = .62, turn = 0) { this.shade.push(x, y, hx, hy, r, height, dark, turn); }
  light(x, y, z, r, colour, power, id = -1, list = this.glow) { list.push(x, y, z, r, ...colour, power, id, 0, 0, 0); }
  keep(x0, y0, x1, y1) { this.taken.push([x0, y0, x1, y1]); }

  /* A chip: black plastic, metal legs, a dot at leg 1. sides: how many legs on the left, bottom, right and top. */
  chip(x, y, hx, hy, { high = 22, sides = [0, 6, 0, 6], gap = 13, mat = M.epoxy, leg = 9, text = 1, pin = M.tin, born = 0, bevel = 3, lift = 3 } = {}) {
    this.shadow(x, y, hx, hy, 6, high + lift); this.solid('box', x, y, lift, hx, hy, high, mat, { bevel, text, born }); const feet = [[], [], [], []];
    sides.forEach((n, s) => {
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * gap, up = s % 2 === 1, dir = s === 0 || s === 3 ? -1 : 1, px = up ? x + o : x + dir * hx, py = up ? y + dir * hy : y + o, w = min(gap * .23, 4), long = leg / 2;
        const at = (d, z, l, t) => up ? this.solid('box', px, py + dir * d, z, w, l, t, pin, { bevel: .6, born }) : this.solid('box', px + dir * d, py, z, l, w, t, pin, { bevel: .6, born });
        at(leg * .28, high * .42 + lift, leg * .34, 2); at(leg * .62, .8, 1.3, high * .42 + lift - .6); at(leg * 1.02, .6, leg * .46, 2);
        const fx = up ? px : px + dir * leg * 1.05, fy = up ? py + dir * leg * 1.05 : py; this.dotAt(fx, fy, up ? w * 1.35 : long * 1.25, up ? long * 1.25 : w * 1.35, 1.6, 0, GOLD, { born }); feet[s].push([fx, fy]);
      }
    });
    return feet;
  }
  can(x, y, r) { const high = r * 2.1; this.dotAt(x, y, r + 5, r + 5, 5, 0, SILK); this.dotAt(x, y, r + 4, r + 4, 4, 0, HOLE); this.shadow(x, y, r, r, r, high, .7); this.solid('box', x, y, .3, r + 1, r + 1, 3.5, M.epoxy, { bevel: 1 }); this.solid('cyl', x, y, 3, r, r, high, M.can, { bevel: 2.2, turn: -.8 }); }
  crystal(x, y) { this.shadow(x, y, 20, 8, 8, 12); for (const d of [-1, 1]) this.dotAt(x + d * 22, y, 5, 6, 1.5, 0, GOLD); this.solid('box', x, y, .5, 21, 8.5, 3, M.steel, { bevel: 1 }); this.solid('box', x, y, 3, 18, 6.6, 9, M.steel, { bevel: 2.4 }); }
  /* A row of holes for pins, in black plastic. */
  socket(xs, y, tall, gap) {
    const x = (xs[0] + xs.at(-1)) / 2, hx = (xs.at(-1) - xs[0] + gap) / 2, hy = tall / 2, high = 24; this.shadow(x, y + hy, hx, hy, 2, high); this.solid('box', x, y + hy, .5, hx, hy, high, M.epoxy, { bevel: 1.6 });
    for (const q of xs) { this.dotAt(q, y + hy, gap * .30, gap * .30, 1.2, 0, GOLD, { z: high + .5 }); this.dotAt(q, y + hy, gap * .2, gap * .2, .8, 0, HOLE, { z: high + .7 }); this.dotAt(q, y - 1, gap * .26, 6, 1.5, 0, GOLD); }
  }
  /* Legs that lead nowhere on this side go through the board right away. */
  fan(feet, dx, dy, size = 3.6) { feet.forEach(([x, y], i) => { const d = i % 2 ? 27 : 17, a = x + dx * d, b = y + dy * d; this.line([[x, y], [a, b]], 1.5, UNDER); this.via(a, b, size); }); }
  raise(el, z) { this.up.push({ el, z }); }   // text on top of a part moves with it
  footprint(x, y, hx, hy, sides, gap) {   // a chip that is not soldered on yet: bare gold and a printed frame
    const feet = [[], [], [], []]; sides.forEach((n, s) => { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * gap, up = s % 2 === 1, d = s === 0 || s === 3 ? -1 : 1, fx = up ? x + o : x + d * (hx + 9), fy = up ? y + d * (hy + 9) : y + o; this.dotAt(fx, fy, up ? 3.6 : 6, up ? 6 : 3.6, 1.6, 0, GOLD); feet[s].push([fx, fy]); } });
    const c = 9; this.line([[x - hx + c, y - hy], [x + hx, y - hy], [x + hx, y + hy], [x - hx, y + hy], [x - hx, y - hy + c]], .8, SILK, { closed: true }); this.shade.push(x, y, 0, 0, 0, 0, 0, 0); this.keep(x - hx - 12, y - hy - 12, x + hx + 12, y + hy + 12); return feet;
  }
  /* The tiny parts: two solder ends and a body. kind: r, c or d */
  chiplet(x, y, l, w, kind, turn = 0, born = 0) {
    const c = cos(turn), s = sin(turn), tall = kind === 'c' ? w * 1.5 : w * .8, end = l * .24; this.shadow(x, y, abs(c) * l + abs(s) * w, abs(s) * l + abs(c) * w, 2, tall);
    for (const d of [-1, 1]) { this.dotAt(x + c * d * (l + 2), y + s * d * (l + 2), l * .46, w * 1.12, 2, 0, GOLD, { turn, born }); this.solid('box', x + c * d * (l - end), y + s * d * (l - end), .6, end, w * 1.02, tall + .5, M.tin, { turn, bevel: 1.2, born }); }
    this.solid('box', x, y, .8, l - end * 1.6, w, tall, kind === 'c' ? M.tan : M.dark, { turn, bevel: .8, born });
  }
}
/* The bundles: n lines side by side. */
const rowOf = (n, pitch) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * pitch);

/* ---------- 4. The copper word on a page ---------- */
function word(plan, el, { lines = 7, born = 0 } = {}) {
  const r = place(el), text = el.textContent.trim().toUpperCase(), rows = el.dataset.rows ? el.dataset.rows.split('|') : [text], u = +el.dataset.unit, pitch = THICK * u / (lines - 1), hw = pitch * .28, strokes = [];
  rows.forEach((row, k) => {
    const base = r.y + (THICK / 2 + 1 + k * +el.dataset.lead) * u; let x = r.x + THICK / 2 * u;
    [...row].forEach((c, i) => {
      if (c === ' ') { x += .55 * u; return; } const L = LETTERS[c]; if (!L) return;
      for (const s of L.strokes) {
        const mid = cut(s.pts, s.closed, .21).map(p => [x + p[0] * u, base - p[1] * u]), offs = rowOf(lines, pitch), paths = offs.map(o => beside(mid, o, s.closed)), n = mid.length;
        const end = at => { const a = mid[at ? n - 1 : 0], b = mid[at ? n - 2 : 1], l = hypot(a[0] - b[0], a[1] - b[1]); return { at, x: a[0], y: a[1], dx: (a[0] - b[0]) / l, dy: (a[1] - b[1]) / l, low: a[1] >= base - .5 && k === rows.length - 1, tight: !s.pts[at ? s.pts.length - 1 : 0].some((v, i) => i < 2 && (v === 0 || v === 1 || v === L.wide)), used: false }; };
        strokes.push({ mid, paths, born: born + i * 150 + k * 90, closed: s.closed, ends: s.closed ? [] : [end(0), end(1)], first: i === 0, last: i === row.length - 1, u });
      }
      x += (L.wide + GAP) * u;
    });
  });
  return { strokes, pitch, hw, lines, u, born, box: r };
}
const xsOf = (s, e) => s.paths.map(p => p[e.at ? p.length - 1 : 0]);
function extend(s, e, more, mid) {       // the lines run on: more[i] are the next points of line i
  e.used = true; s.paths.forEach((p, i) => { if (e.at) p.push(...more[i]); else p.unshift(...more[i].slice().reverse()); }); if (e.at) s.mid.push(...mid); else s.mid.unshift(...mid.slice().reverse());
}
function follow(s, e, centre) {          // the whole bundle follows a path that starts at the end e
  const xs = xsOf(s, e), dirx = e.dx, diry = e.dy, full = [[e.x - dirx * 9, e.y - diry * 9], ...centre], more = xs.map(q => { const d = (q[0] - e.x) * -diry + (q[1] - e.y) * dirx; return beside(full, d, false).slice(1); }); extend(s, e, more, centre);
}
function funnel(s, e, to, y0, y1) {      // from the spacing of the letters to the spacing of a connector, straight down
  const xs = xsOf(s, e), order = xs.map((_, i) => i).sort((a, b) => xs[a][0] - xs[b][0]), more = []; order.forEach((i, r) => { const x = xs[i][0], d = abs(to[r] - x); more[i] = d < .3 ? [[to[r], y1]] : [[x, y0], [to[r], y0 + d], [to[r], y1]]; });
  extend(s, e, more, [[(to[0] + to.at(-1)) / 2, y1]]); return order;
}
function solder(plan, w) {               // lays the word down; ends that lead nowhere go through the board
  for (const s of w.strokes) {
    s.ids = s.paths.map((p, i) => {
      const q = p.map(a => [a[0], a[1]]), o = (i - (w.lines - 1) / 2) * w.pitch, spots = [];
      for (const e of s.ends) if (!e.used) {   // a slanted row of holes, or a zigzag where there is no room
        const k = e.at ? q.length - 1 : 0, d = e.tight ? w.pitch > 7 ? i % 2 * -1.15 * w.pitch : 0 : -o * .9 * (e.at ? 1 : -1); q[k] = [q[k][0] + e.dx * d, q[k][1] + e.dy * d]; if (!e.tight || w.pitch > 7) spots.push(q[k]);
      }
      const net = plan.nets.find(n => n.s === s), mine = net && i === (w.lines - 1) / 2; let big = null;
      if (mine) { const k = net.end ? 0 : q.length - 1, e = s.ends.find(x => x.at !== net.end); if (e && !e.used) { q[k] = [q[k][0] + e.dx * w.pitch * 1.7, q[k][1] + e.dy * w.pitch * 1.7]; spots.length = 0; big = q[k]; } else { let hi = 1; for (let j = 1; j < q.length; j++) if (q[j][1] + q[j - 1][1] < q[hi][1] + q[hi - 1][1]) hi = j; big = [(q[hi][0] + q[hi - 1][0]) / 2, (q[hi][1] + q[hi - 1][1]) / 2]; net.cut = true; } net.out = [...big, max(5, w.pitch * .95)]; }
      const id = plan.line(q, w.hw, GOLD, { closed: s.closed, born: s.born }); if (big) plan.via(big[0], big[1], net.out[2], id, s.born); for (const v of spots) plan.via(v[0], v[1], w.pitch * .56, id, s.born); s.paths[i] = q; return id;
    });
  }
}

/* ---------- 5. WebGL ---------- */
let prog = {}, mesh = {}, tex = {}, wide = 1;
const pause = ms => new Promise(r => setTimeout(r, ms));
function build(vs, fs) {                 // starts compiling; the graphics driver finishes on its own time
  const p = gl.createProgram(), parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, LIGHT + fs]].map(([type, s]) => { const o = gl.createShader(type); gl.shaderSource(o, HEAD + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
  gl.linkProgram(p); return { p, parts };
}
function finish(q) {
  if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw Error(q.parts.map(o => gl.getShaderInfoLog(o)).join() + gl.getProgramInfoLog(q.p));
  q.F = gl.getUniformLocation(q.p, 'F'); q.uMsg = gl.getUniformLocation(q.p, 'uMsg'); gl.useProgram(q.p); for (const [n, u] of [['uLines', 0], ['uPhoto', 1], ['uNames', 2]]) { const at = gl.getUniformLocation(q.p, n); if (at) gl.uniform1i(at, u); }
}
/* The shapes. Every corner has a place, a way to go in for the bevel, and a direction it faces. */
function shapes() {
  const boxy = [], corner = (sx, sy, sz, face, n) => boxy.push(sx, sy, sz, face === 0 ? 0 : sx, face === 1 ? 0 : sy, sz && face !== 2 ? 1 : 0, ...n), R = Math.SQRT1_2, T = 1 / sqrt(3), tri = (...q) => q.forEach(c => corner(...c)), quad = (a, b, c, d) => tri(a, b, c, a, c, d);
  quad([-1, -1, 1, 2, [0, 0, 1]], [1, -1, 1, 2, [0, 0, 1]], [1, 1, 1, 2, [0, 0, 1]], [-1, 1, 1, 2, [0, 0, 1]]);
  for (const s of [-1, 1]) {
    quad([s, -1, 0, 0, [s, 0, 0]], [s, 1, 0, 0, [s, 0, 0]], [s, 1, 1, 0, [s, 0, 0]], [s, -1, 1, 0, [s, 0, 0]]); quad([-1, s, 0, 1, [0, s, 0]], [1, s, 0, 1, [0, s, 0]], [1, s, 1, 1, [0, s, 0]], [-1, s, 1, 1, [0, s, 0]]);
    const a = [s * R, 0, R], b = [0, s * R, R]; quad([s, -1, 1, 0, a], [s, 1, 1, 0, a], [s, 1, 1, 2, a], [s, -1, 1, 2, a]); quad([-1, s, 1, 1, b], [1, s, 1, 1, b], [1, s, 1, 2, b], [-1, s, 1, 2, b]);
    for (const t of [-1, 1]) { const c = [s * R, t * R, 0], d = [s * T, t * T, T]; quad([s, t, 0, 0, c], [s, t, 0, 1, c], [s, t, 1, 1, c], [s, t, 1, 0, c]); tri([s, t, 1, 0, d], [s, t, 1, 1, d], [s, t, 1, 2, d]); }
  }
  const lathe = (rings, N) => { const v = [], at = (q, a) => v.push(cos(a) * q[0], sin(a) * q[0], q[1], cos(a) * q[2], sin(a) * q[2], q[3], cos(a) * q[4], sin(a) * q[4], q[5]); for (let k = 0; k < rings.length; k += 2) for (let i = 0; i < N; i++) { const a = i / N * 2 * PI, b = (i + 1) / N * 2 * PI, [p, q] = [rings[k], rings[k + 1]]; at(p, a); at(p, b); at(q, b); at(p, a); at(q, b); at(q, a); } return v; };
  const ball = []; for (let k = 0; k < 12; k++) for (const j of [k, k + 1]) { const t = j / 12 * PI; ball.push([sin(t), .5 - .5 * cos(t), 0, 0, sin(t), -cos(t)]); }
  const hose = [], ring = (i, a) => hose.push(i / 18, cos(a), sin(a), 0, 0, 0, 0, 0, 0); for (let i = 0; i < 18; i++) for (let j = 0; j < 7; j++) { const a = j / 7 * 2 * PI, b = (j + 1) / 7 * 2 * PI; ring(i, a); ring(i, b); ring(i + 1, b); ring(i, a); ring(i + 1, b); ring(i + 1, a); }
  return { box: boxy, cyl: lathe([[1, 0, 0, 0, 1, 0], [1, 1, 0, 1, 1, 0], [1, 1, 0, 1, R, R], [1, 1, 1, 0, R, R], [1, 1, 1, 0, 0, 1], [0, 1, 0, 0, 0, 1]], 22), ball: lathe(ball, 26), tube: lathe([[1, 0, 0, 0, -1, 0], [1, 1, 0, 0, -1, 0]], 24), wire: hose };
}
function buffer(data, use = gl.STATIC_DRAW) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), use); return b; }
function texture(unit, filter) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR);
  for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); return { t, unit };
}
const bind = t => { gl.activeTexture(gl.TEXTURE0 + t.unit); gl.bindTexture(gl.TEXTURE_2D, t.t); };
const SHAPES = { seg: [4, 4, 4, 2], dot: [4, 4, 4], high: [4, 4, 4], box: [4, 4, 4, 4], cyl: [4, 4, 4, 4], ball: [4, 4, 4, 4], tube: [4, 4, 4, 4], wire: [4, 4], shade: [4, 4], glow: [4, 4, 4], far: [4, 4, 4] };   // the numbers one piece brings along
const TRAIL = 6;
async function light() {
  const side = gl.getExtension('KHR_parallel_shader_compile'); prog = { sky: build(SKYV, SKYF), plane: build(FLAT, PLANE), seg: build(SEGV, SEGF), dot: build(DOTV, DOTF), solid: build(SOLIDV, SOLIDF), wire: build(WIREV, SOLIDF), shade: build(SHADEV, SHADEF), glow: build(GLOWV, GLOWF) };
  const s = shapes(); mesh = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, { b: buffer(v), n: v.length / 9 }])); mesh.quad = { b: buffer([-1, -1, 1, -1, -1, 1, 1, 1]), n: 4 };
  tex.fine = gl.getExtension('EXT_texture_filter_anisotropic'); for (const [k, u] of [['photo', 1], ['photo2', 1], ['names', 2]]) { tex[k] = texture(u, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
  for (const q of Object.values(prog)) { if (side) while (!gl.getProgramParameter(q.p, side.COMPLETION_STATUS_KHR)) await pause(20); finish(q); }
  ready = 1;
}
function seal(plan) {                    // hands a plan to the graphics card
  const s = { plan, n: {}, vao: {}, buf: [] };
  for (const [k, sizes] of Object.entries(SHAPES)) {
    const step = sizes.reduce((a, b) => a + b), data = plan[k]; s.n[k] = data.length / step; if (!data.length) continue;
    const v = s.vao[k] = gl.createVertexArray(); gl.bindVertexArray(v); const flat = !mesh[k], m = mesh[flat ? 'quad' : k]; gl.bindBuffer(gl.ARRAY_BUFFER, m.b); let at = 0;
    for (const w of flat ? [2] : [3, 3, 3]) { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, w, gl.FLOAT, false, flat ? 0 : 36, at * 12); at++; }
    const b = buffer(data); s.buf.push(b); let off = 0; for (const w of sizes) { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, w, gl.FLOAT, false, step * 4, off); gl.vertexAttribDivisor(at, 1); at++; off += w * 4; }
  }
  s.rows = max(1, plan.lines.length); s.trail = new Float32Array(s.rows * TRAIL * 4); s.turn = new Uint8Array(s.rows); gl.bindVertexArray(null);
  s.lines = texture(0, gl.NEAREST).t; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TRAIL, s.rows, 0, gl.RGBA, gl.FLOAT, s.trail); return s;
}
function drop(s) { if (!s) return; for (const v of Object.values(s.vao)) gl.deleteVertexArray(v); for (const b of s.buf) gl.deleteBuffer(b); gl.deleteTexture(s.lines); }

/* ---------- 6. The current. Every bare trace remembers the last few pulses on it; the graphics card moves them. ---------- */
function pulse(s, id, at, speed, power = 1, wait = 0) {   // a pulse on one line: from where, how fast (px a second, minus is backwards), how bright
  if (id < 0 || id >= s.rows) return; const k = s.turn[id] = (s.turn[id] + 1) % (TRAIL - 1), i = (id * TRAIL + 1 + k) * 4; s.trail[i] = at; s.trail[i + 1] = clock + wait; s.trail[i + 2] = speed; s.trail[i + 3] = power; s.dirty = true;
}
function warm(s, id, v) { const i = id * TRAIL * 4; if (s.trail[i] !== v) { s.trail[i] = v; s.dirty = true; } }   // a steady glow along a whole line

/* ---------- 7. The camera ---------- */
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hypot(...a) || 1; return a.map(v => v / l); };
const F = new Float32Array(48); let DIST = 1300;   // how far the eye is from the board while you read; further on big screens, so that tall parts do not lean over
function look(eye, fwd, up, tx, ty, cx = 0, cy = 0, near = 60, far = 4000) {
  const f = unit(fwd), r = unit(cross(up, f)), u = cross(f, r), A = (far + near) / (far - near), B = -2 * far * near / (far - near), col = k => [(r[k] - cx * f[k]) / tx, (u[k] - cy * f[k]) / ty, f[k] * A, f[k]];
  F.set(col(0), 0); F.set(col(1), 4); F.set(col(2), 8); const x = dot3(r, eye), y = dot3(u, eye), z = dot3(f, eye); F.set([-(x - cx * z) / tx, -(y - cy * z) / ty, B - z * A, -z], 12); F.set(eye, 16);
}

/* ---------- 8. From a page to a board: looks where the browser put everything and builds the parts there ---------- */
const place = el => { const r = el.getBoundingClientRect(), s = el.closest('.page')?.scrollTop || 0; return { x: r.left, y: r.top + s, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + s + r.height / 2, r: r.right, b: r.bottom + s }; };
function fitWord(el, wide, tall) {       // the copper word: as big as its place allows, in one row or more
  const text = el.textContent.trim().toUpperCase(), words = text.split(/\s+/), ways = []; for (let m = 0; m < 2 ** (words.length - 1); m++) { const r = [words[0]]; for (let i = 1; i < words.length; i++) if (m >> i - 1 & 1) r.push(words[i]); else r[r.length - 1] += ' ' + words[i]; ways.push(r); }
  const lead = 1 + THICK + .14; let best = null; for (const r of ways) { const u = min(wide / max(...r.map(wideOf)), tall / ((r.length - 1) * lead + 1 + THICK)); if (!best || u > best.u * (r.length > best.r.length ? 1.12 : 1)) best = { u, r }; }
  el.dataset.unit = best.u; el.dataset.rows = best.r.join('|'); el.dataset.lead = lead; el.style.height = ((best.r.length - 1) * lead + 1 + THICK) * best.u + 'px'; el.style.fontSize = best.u * 1.05 + 'px'; return best;
}
function jog(x0, y0, x1, y1, first) {    // from one spot straight down to another: down, across at 45 degrees, down
  const d = abs(x1 - x0), room = y1 - y0 - first, a = y0 + first, s = sign(x1 - x0); if (d < 1) return [[x1, y1]];
  return d <= room ? [[x0, a], [x1, a + d], [x1, y1]] : [[x0, a], [x0 + s * room / 2, a + room / 2], [x1 - s * room / 2, a + room / 2], [x1, a + room], [x1, y1]];
}
function lamps(p, el) {                  // the small lights: green is live, amber is being built
  el.querySelectorAll('.led').forEach(e => { const r = place(e), wait = e.classList.contains('wait'), c = wait ? [1, .42, .06] : [.10, 1, .28]; p.shadow(r.cx, r.cy, 7, 4, 1, 5); for (const d of [-1, 1]) { p.dotAt(r.cx + d * 8, r.cy, 3.6, 5, 1, 0, GOLD); p.solid('box', r.cx + d * 6, r.cy, .5, 1.6, 4.2, 3, M.tin, { bevel: .6 }); } p.solid('box', r.cx, r.cy, .5, 5, 4.2, 4, M.white, { bevel: .8 }); p.solid('box', r.cx, r.cy, 3, 3.4, 3.2, 3, M.light, { tint: wait ? 0 : 1, seed: 1.1, bevel: 1.2 }); p.light(r.cx, r.cy, 6, 30, c, .55); });
}
function ref(el, text, x, y, more = '') { el.append(h('i', { class: 'ref ' + more, 'aria-hidden': true, style: `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px` }, text)); }   // the small print beside a part
/* What fills the empty places of a real board: thin copper under the paint, and small parts. The same page always gets the same ones. */
function dice(text) { let a = 2166136261; for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const EIGHT = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
function furnish(plan, p, el) {
  const G = 11, w = ceil(W / G) + 1, t = ceil(plan.tall / G) + 1, busy = new Uint8Array(w * t), any = dice(p.key + (W < 700 ? 'small' : '')), pick = n => floor(any() * n);
  const block = (x0, y0, x1, y1, m) => { for (let y = max(0, floor((y0 - m) / G)); y <= min(t - 1, (y1 + m) / G); y++) for (let x = max(0, floor((x0 - m) / G)); x <= min(w - 1, (x1 + m) / G); x++) busy[y * w + x] = 1; };
  const free = (x, y, rx, ry) => { for (let b = floor((y - ry) / G); b <= (y + ry) / G; b++) for (let a = floor((x - rx) / G); a <= (x + rx) / G; a++) if (a < 0 || b < 5 || a >= w || b >= t || busy[b * w + a]) return false; return true; };
  block(0, 0, W, top, 0); for (const l of plan.lines) for (let i = 1; i < l.pts.length; i++) { const [a, b] = [l.pts[i - 1], l.pts[i]], n = ceil(hypot(b[0] - a[0], b[1] - a[1]) / 9); for (let k = 0; k <= n; k++) block(mix(a[0], b[0], k / n), mix(a[1], b[1], k / n), mix(a[0], b[0], k / n), mix(a[1], b[1], k / n), 7); }
  for (let i = 0; i < plan.shade.length; i += 8) block(plan.shade[i] - plan.shade[i + 2], plan.shade[i + 1] - plan.shade[i + 3], plan.shade[i] + plan.shade[i + 2], plan.shade[i + 1] + plan.shade[i + 3], 9); for (let i = 0; i < plan.dot.length; i += 12) block(plan.dot[i], plan.dot[i + 1], plan.dot[i], plan.dot[i + 1], 6);
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange(); while (walk.nextNode()) { if (!walk.currentNode.data.trim() || walk.currentNode.parentElement.closest('.bus,.hid')) continue; range.selectNodeContents(walk.currentNode); for (const q of range.getClientRects()) block(q.left, q.top + el.scrollTop, q.right, q.bottom + el.scrollTop, 9); }
  for (const k of plan.taken) block(...k, 4);
  // the big ones first
  const area = W * plan.tall / 1e6, parts = [];
  const put = (rx, ry, make) => { for (let k = 0; k < 70; k++) { const x = round(any() * W / G) * G, y = round(any() * plan.tall / G) * G; if (x < rx + 14 || x > W - rx - 14 || y > plan.tall - ry - 14 || !free(x, y, rx + 8, ry + 8)) continue; block(x - rx, y - ry, x + rx, y + ry, 7); make(x, y); return; } };
  for (let i = 0; i < area * 2.4; i++) { const r = 15 + pick(3) * 4; put(r + 4, r + 4, (x, y) => { plan.can(x, y, r); parts.push([x, y]); }); }
  for (let i = 0; i < area * 1.6; i++) put(27, 13, (x, y) => plan.crystal(x, y));
  for (let i = 0; i < area * 3; i++) { const n = 2 + pick(3), up = any() < .5; put(up ? n * 7 : 15, up ? 15 : n * 7, (x, y) => { for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * 14; plan.chiplet(x + (up ? o : 0), y + (up ? 0 : o), 8, 4.4, any() < .55 ? 'c' : 'r', up ? PI / 2 : 0); } }); }
  // then copper that feels its way through what is left
  for (let k = 0; k < area * 95; k++) {
    const n = 2 + pick(4), half = n * 3.2 + 3, pts = []; let x = pick(w) * G, y = pick(t) * G, d = pick(8), run = 0; if (!free(x, y, half, half)) continue;
    const cells = [[x, y]]; pts.push([x, y]);
    for (let i = 0; i < 70; i++) {
      const ok = q => { const [a, b] = EIGHT[q]; for (let j = 1; j < 4; j++) if (!free(x + a * G * j, y + b * G * j, half, half)) return false; return true; }, sides = any() < .5 ? [1, 7] : [7, 1]; let turn = run > 5 && any() < .09 ? sides[0] : 0;
      if (turn && !ok((d + turn) % 8)) turn = 0; if (!ok((d + turn) % 8)) { if (run < 3) break; const other = sides.find(q => ok((d + q) % 8)); if (!other) break; turn = other; }
      if (turn) { pts.push([x, y]); d = (d + turn) % 8; run = 0; } x += EIGHT[d][0] * G; y += EIGHT[d][1] * G; run++; cells.push([x, y]);
    }
    pts.push([x, y]); if (cells.length < 9) continue; for (const c of cells) block(c[0] - half, c[1] - half, c[0] + half, c[1] + half, 0);
    rowOf(n, 6.4).forEach((o, i) => { const q = beside(pts, o, false), a = q[0], b = q.at(-1); plan.line(q, 1.5, UNDER); plan.via(a[0], a[1], 2.5); plan.via(b[0], b[1], 2.5); });
  }
}
const plans = {
  home(p, el) {
    const w = word(p, el.querySelector('.bus'), { lines: W < 560 ? 5 : 7 }), n = w.lines, ports = [...el.querySelectorAll('.port')], rom = el.querySelector('.eprom'), small = W < 560;
    const legs = w.strokes.flatMap(s => s.ends.filter(e => e.low && e.dy > .9).map(e => ({ s, e, x: e.x }))).sort((a, b) => a.x - b.x), first = w.strokes.find(s => s.first && s.ends.some(e => e.low && e.dx < -.9));
    if (first) { const e = first.ends.find(q => q.low && q.dx < -.9); follow(first, e, [[-40, e.y]]); }
    // each connector gets the nearest leg of a letter, in order, so that no two bundles ever have to cross
    const goals = [rom && W > 999 && { rom, x: place(rom).x - 40 }, ...ports.map(a => ({ a, x: place(a.querySelector('.fingers')).x + 30 }))].filter(Boolean).sort((a, b) => a.x - b.x), cost = [[0]], from = [];
    for (let j = 1; j <= legs.length; j++) cost[j] = [0]; for (let i = 1; i <= goals.length; i++) { cost[0][i] = 1e9; for (let j = 1; j <= legs.length; j++) { const take = cost[j - 1][i - 1] + abs(goals[i - 1].x - legs[j - 1].x), skip = cost[j - 1][i]; cost[j][i] = min(take, skip); (from[j] ??= [])[i] = take < skip; } }
    for (let i = goals.length, j = legs.length; i > 0 && j > 0; j--) if (from[j][i]) goals[--i].leg = legs[j - 1];
    const finger = small ? 9 : 12;
    goals.filter(q => q.a).forEach((g, k) => {
      const f = place(g.a.querySelector('.fingers')), xs = rowOf(n, finger).map(o => f.x + (n * finger) / 2 + o), mid = (xs[0] + xs[n - 1]) / 2, y1 = f.y - (small ? 30 : 52);
      if (g.leg) { const { s, e } = g.leg; follow(s, e, jog(e.x, e.y, mid, y1 - 14, small ? 10 : 30)); funnel(s, e, xs, y1 - 12, f.y + 10); g.net = s; }
      p.socket(xs, f.y, f.h, finger); xs.forEach(x => p.chiplet(x, f.y - (small ? 16 : 22), small ? 5.5 : 8, small ? 2.5 : 3.6, 'r', PI / 2)); if (!small) { ref(el, `J${k + 1}`, f.x - 25, f.y + 3); ref(el, `R${k * n + 1}`, f.x - 25, f.y - 30); }
      p.nets.push({ a: g.a, s: g.net, end: g.leg?.e.at });
    });
    if (rom) {
      const r = place(rom), feet = p.chip(r.cx, r.cy, r.w / 2, r.h / 2, { high: 26, sides: [n + 5, 0, n + 5, 0], gap: (r.h - 26) / (n + 5), mat: M.clay, leg: 13, bevel: 4 }), g = goals.find(q => q.rom), img = place(rom.querySelector('img')); p.raise(rom, 29); if ([...ports, el.querySelector('.says')].map(place).every(q => q.x < r.cx || q.b < r.y || q.y > r.b || q.x - r.r > 70)) p.fan(feet[2], 1, 0);   // only where nothing is printed
      p.solid('cyl', img.cx, img.cy, 28, img.w / 2 + 7, img.w / 2 + 7, 2.2, M.gold, { bevel: 1 }); p.solid('cyl', img.cx, img.cy, 28, img.w / 2, img.w / 2, 2.6, M.glass, { bevel: .3, text: 1 }); 
      if (g?.leg) {                      // down beside the chip, then one line into each leg
        const { s, e } = g.leg, pitch = 8, far = r.x - 26 - (n - 1) / 2 * pitch, near = min(e.x, far), col = far - near < 60 ? near : far, dx = col - e.x, lev = e.y + 30; follow(s, e, dx ? [[e.x, lev], [col, lev + abs(dx)], [col, lev + abs(dx) + 20]] : [[col, lev + 20]]);
        const ends = xsOf(s, e), order = ends.map((_, i) => i).sort((a, b) => ends[b][0] - ends[a][0]), more = []; order.forEach((i, k) => { const [x] = ends[i], X = col + ((n - 1) / 2 - k) * pitch, t = feet[0][k + 1], y0 = lev + abs(dx) + 24, d = abs(X - x); more[i] = [[x, y0], [X, y0 + d], [X, t[1] - 9], [X + 9, t[1]], [t[0] + 4, t[1]]]; }); extend(s, e, more, [[col, feet[0][ceil(n / 2)][1] - 9], [r.x - 9, feet[0][ceil(n / 2)][1]]]); p.fan([feet[0][0], ...feet[0].slice(n + 1)], -1, 0);
      } else if (!small) p.fan(feet[0], -1, 0);
      ref(el, 'U1', r.x + 2, r.y - 21);
    }
    lamps(p, el); p.viaSize = w.pitch * .56; solder(p, w); p.bundles.push(...w.strokes);
  },
  work(p, el) {                          // every project is a chip, and all of them talk to the display
    const lcd = el.querySelector('.lcd'), show = lcd.offsetWidth > 0 && screen_(p, lcd), all = [...el.querySelectorAll('.chips li')], rows = []; for (const li of all) { const r = place(li.firstElementChild); (rows.find(q => abs(q.y - r.y) < 9) || rows[rows.push({ y: r.y, list: [] }) - 1]).list.push({ li, r }); }
    rows.forEach((row, k) => {
      const lane = (rows[k + 1]?.y ?? row.y + row.list[0].r.h + (rows[1] ? rows[1].y - rows[0].y - row.list[0].r.h : 60)) - row.y - row.list[0].r.h, n = row.list.length, small = W < 720, per = small || lane < 78 ? 2 : 3, pitch = clamp((lane - (small ? 32 : 47)) / (n * per - 1), 3.6, 6.4), low = row.y + row.list[0].r.h, end = show ? show.x - 12 : W + 40;
      row.list.forEach(({ li, r }, c) => {
        const a = li.firstElementChild, kind = li.dataset.kind, gap = 13, wait = li.dataset.state !== 'live', fits = v => max(3, floor((v - 16) / gap)), feet = kind === 'web' ? [fits(r.h), fits(r.w), fits(r.h), fits(r.w)] : kind === 'games' ? [0, 3, 0, 0] : [0, fits(r.w), 0, fits(r.w)];
        const legs = wait ? p.footprint(r.cx, r.cy, r.w / 2, r.h / 2, feet, gap) : p.chip(r.cx, r.cy, r.w / 2, r.h / 2, { sides: feet, gap, high: 20, text: 1 }); if (!wait) p.raise(a, 23);
        const mid = legs[1].length >> 1, ids = [], paths = [], z = [legs[1][mid - 1], legs[1][mid], legs[1][mid + 1]].slice(0, per);
        z.forEach(([x, y], j) => { const t = (n - 1 - c) * per + (per - 1 - j), Y = low + (small ? 17 : 19) + t * pitch, k2 = min(9, Y - y - 3), q = [[x, y], [x, Y - k2], [x + k2, Y], [show ? end - (t % 2 ? 11 : 0) : end + (n - 1 - c) * 28, Y]]; paths.push(q); ids.push(p.line(q, min(1.8, pitch * .3), GOLD)); const v = j === per >> 1; if (show || v) p.via(q[3][0], Y, show ? v ? 4.6 : min(3.4, pitch * .56) : 9, ids[j]); });
        p.nets.push({ a, s: { ids, paths }, end: 0, out: [...paths[per >> 1][3], show ? 4.6 : 9] }); p.bundles.push({ ids });
      });
    }); p.viaSize = 3.4; lamps(p, el);
  },
  project(p, el) {
    const w = word(p, el.querySelector('.bus'), { lines: 5 }), ic = el.querySelector('.ic'), r = place(ic), wait = !!ic.querySelector('.wait'), n = max(5, floor((r.h - 24) / 15)), m = max(6, floor((r.w - 24) / 15)), lcd = screen_(p, el.querySelector('.lcd'));
    const feet = p.chip(r.cx, r.cy, r.w / 2, r.h / 2, { sides: [n, m, n, m], gap: 15, high: 26, leg: 11 }); p.raise(ic, 29); ref(el, 'U1', r.x + 2, r.y - 33);
    const labels = [...el.querySelectorAll('.legs li')].map(li => { const q = place(li), c = document.createRange(); c.selectNodeContents(li); const t = c.getBoundingClientRect(); return { l: t.left, r: t.right, y: q.cy, half: t.height / 2, left: q.cx < r.cx }; });
    for (const left of [true, false]) { const list = labels.filter(q => q.left === left), side = feet[left ? 0 : 2]; let used = -1; list.forEach((q, i) => {   // every name gets the leg nearest to it, in order
      let b = used + 1; for (let j = b; j <= side.length - list.length + i; j++) if (abs(side[j][1] - q.y) < abs(side[b][1] - q.y)) b = j; used = b; const [x, y] = side[min(b, side.length - 1)], e = left ? q.r + 11 : q.l - 11, d = abs(q.y - y), dir = left ? -1 : 1, near = abs(e - x) < d + 6; p.line(near ? [[x, y], [e, q.y]] : [[x, y], [x + dir * 6, y], [x + dir * (6 + d), q.y], [e, q.y]], 1.6, GOLD); p.via(e, q.y, 3.6); }); }
    if (lcd && lcd.x > r.r) {            // the chip feeds the display
      const top = feet[3], y0 = r.y - 26, under = place(el.querySelector('.tag') || ic).b, k = clamp(floor((y0 - 8 - under) / 6), 0, min(7, top.length - 1)), ids = [], paths = [];
      const side = feet[2].filter(([, y]) => !labels.some(t => !t.left && abs(t.y - y) < t.half + 5)), add = q => { paths.push(q); ids.push(p.line(q, 1.8, GOLD)); p.via(...q.at(-1), 3.4, ids.at(-1)); };
      if (k < 2 && side.length > 1) for (const [x, y] of side) add([[x, y], [lcd.x - 12, y]]);   // no room above: the free legs on the side do it, or else the ones below
      else if (k < 2) for (let i = 0; i < 2; i++) { const [x, y] = feet[1].at(-1 - i); add([[x, y], [x, y + 1 + i * 6], [x + 8, y + 9 + i * 6], [lcd.x - 12 - i * 11, y + 9 + i * 6]]); }
      else for (let i = 0; i < k; i++) { const [x, y] = top[top.length - 1 - i], Y = y0 - i * 6 - 6, q = [[x, y], [x, Y + 9], [x + 9, Y], [lcd.x - 12 - i % 2 * 11, Y]]; add(q); } p.bundles.push({ ids });
    }
    ports(p, el, 5); buttons(p, el); lamps(p, el); p.viaSize = 5.2; solder(p, w); p.bundles.push(...w.strokes);
  },
  about(p, el) {                         // what is mastered is soldered in; what is still being learned is an open hole
    ports(p, el, 5); matrix(p, el); lamps(p, el); buttons(p, el); el.querySelectorAll('.cap').forEach(e => { const r = place(e); p.via(r.cx, r.cy, 5.6); if (e.classList.contains('full')) p.dotAt(r.cx, r.cy, 4.3, 4.3, 4.3, 0, TIN); });
  },
  contact(p, el) {
    const all = [...el.querySelectorAll('.pins .pin')], at = all.map(place), l = at.filter((_, i) => i % 2 === 0), r = at.filter((_, i) => i % 2); if (l.length && r.length) {
      const x0 = max(...l.map(q => q.r)), x1 = min(...r.map(q => q.x)), X = (x0 + x1) / 2, two = x1 > x0, y0 = min(...at.map(q => q.cy)), y1 = max(...at.map(q => q.cy)), gap = l[1] ? l[1].cy - l[0].cy : 30;
      if (two) { p.shadow(X, (y0 + y1) / 2, 25, (y1 - y0 + gap) / 2, 2, 20); p.solid('box', X, (y0 + y1) / 2, .5, 25, (y1 - y0 + gap) / 2, 15, M.epoxy, { bevel: 2 }); at.forEach((q, i) => { const d = i % 2 ? 1 : -1, x = X + d * 12.5, e = i % 2 ? q.x - 9 : q.r + 9; p.solid('box', x, q.cy, 8, 3.6, 3.6, 46, M.gold, { bevel: 1.4 }); const id = p.line([[X + d * 25, q.cy], [e, q.cy]], 1.8, GOLD); p.via(e, q.cy, 3.8, id); p.nets.push({ a: all[i], s: { ids: [id], paths: [[[X + d * 25, q.cy], [e, q.cy]]] }, end: 1 }); p.bundles.push({ ids: [id] }); }); ref(el, 'J1', X - 6, y0 - gap / 2 - 17); }
    }
    ports(p, el, 5); buttons(p, el); lamps(p, el); p.viaSize = 5.2;
  }
};
function ports(p, el, n) {               // sockets whose copper goes up a little and then through the board
  const small = W < 560, finger = small ? 9 : 12, keys = [...el.querySelectorAll('.acts .key')].map(place);
  [...el.querySelectorAll('.port')].forEach((a, k) => {
    const f = place(a.querySelector('.fingers')), xs = rowOf(n, finger).map(o => f.x + n * finger / 2 + o), over = max(0, ...keys.filter(q => q.b < f.y + 9 && q.x < xs[n - 1] + 9 && q.r > xs[0] - 9).map(q => q.b)), up = small ? f.y - 40 : clamp(over + 24, f.y - 62, f.y - 40), s = { ids: [], paths: [] }; p.socket(xs, f.y, f.h, finger); xs.forEach((x, i) => { p.chiplet(x, f.y - 20, small ? 5.5 : 7.5, small ? 2.5 : 3.6, 'r', PI / 2); const c = i === (n - 1) / 2, q = [[x, f.y + 8], [x, c ? up - (small ? 9 : 14) : up + (i % 2 ? 12 : 0)]]; s.paths.push(q); s.ids.push(p.line(q, 2.4, GOLD)); p.via(...q[1], c ? small ? 7 : 9 : small ? 4 : 5.2, s.ids[i]); });
    p.nets.push({ a, s, end: 0, out: [...s.paths[(n - 1) / 2][1], small ? 7 : 9] }); p.bundles.push(s); if (!small) ref(el, 'J' + (k + 1 + (p.nets.length > 9 ? 1 : 0)), f.x + n * finger + 11, f.y + 4);
  });
}
function buttons(p, el) {                // push buttons: a steel case, four legs and a cap you can press
  el.querySelectorAll('.push').forEach(e => { const r = place(e), q = r.w / 2, k = q / 15; p.shadow(r.cx, r.cy, q, q, 3, 16); for (const x of [-1, 1]) for (const y of [-1, 1]) { p.dotAt(r.cx + x * (q + 3 * k), r.cy + y * 8 * k, 5 * k, 3 * k, 1, 0, GOLD); p.solid('box', r.cx + x * (q + 2 * k), r.cy + y * 8 * k, .5, 4 * k, 1.8 * k, 3, M.tin, { bevel: .6 }); } p.solid('box', r.cx, r.cy, .6, q, q, 9, M.steel, { bevel: 1.6 }); p.solid('cyl', r.cx, r.cy, 9, q * .62, q * .62, 7, M.dark, { bevel: 1.6 }); });
}
function screen_(p, lcd) {               // a display on its own little board: four screws, a metal frame, black glass
  const g = place(lcd.querySelector('.glass')), b = 13, r = { x: g.x - b, y: g.y - b, w: g.w + 2 * b, h: g.h + 2 * b }; if (!g.w) return null;
  p.shadow(g.cx, g.cy, r.w / 2, r.h / 2, 5, 15); p.solid('box', g.cx, g.cy, -4, g.w / 2 + 2, g.h / 2 + 2, 4.4, M.glass, { bevel: .1, text: 1 });
  for (const d of [-1, 1]) { p.solid('box', g.cx, g.cy + d * (r.h / 2 - 4), 0, r.w / 2, 4.2, 6, M.blue, { bevel: 1 }); p.solid('box', g.cx + d * (r.w / 2 - 4), g.cy, 0, 4.2, r.h / 2, 6, M.blue, { bevel: 1 }); p.solid('box', g.cx, g.cy + d * (g.h / 2 + 2.6), 0, g.w / 2 + 5.4, 2.7, 11, M.dark, { bevel: 1.2 }); p.solid('box', g.cx + d * (g.w / 2 + 2.6), g.cy, 0, 2.7, g.h / 2 + 5.4, 11, M.dark, { bevel: 1.2 }); }
  for (const x of [-1, 1]) for (const y of [-1, 1]) p.solid('cyl', g.cx + x * (r.w / 2 - 6.5), g.cy + y * (r.h / 2 - 6.5), 5, 4.6, 4.6, 3, M.steel, { bevel: 1.2 }); return r;
}
function matrix(p, el) {                 // one light a day
  const C = [[0, 0, 0], [.05, .34, .12], [.06, .55, .17], [.08, .85, .24], [.16, 1, .36]], all = el.querySelector('.days'); if (!all?.firstElementChild) return; const q = place(all); p.taken.push([q.x, q.y, q.r, q.b]);
  el.querySelectorAll('.days i:not(.off)').forEach(e => { const r = place(e), l = +(/l(\d)/.exec(e.className) || [0, 0])[1], q = r.w / 2; p.solid('box', r.cx, r.cy, .4, q, q, 3, M.dark, { bevel: .6 }); p.solid('box', r.cx, r.cy, 1.6, q * .74, q * .74, 2.6, M.light, { tint: 1, seed: [0, .16, .36, .7, 1.25][l], bevel: .8 }); if (l > 1) p.light(r.cx, r.cy, 5, r.w * 1.5, C[l], .22 * l); });
}

/* ---------- 9. The board of a page is built once for a window size, and again when the page changed. ---------- */
let at = null, now = null, scene = null, born = -99, ride = null, calmed = false;
const mouse = { x: 0, y: 0, on: false }, eye = { x: 0, y: 0 }, lamp = { x: 0, y: 0 };
function planOf(p) {
  const plan = new Plan(), el = p.el, scroll = el.scrollTop; el.scrollTop = 0; el.querySelectorAll('.ref').forEach(e => e.remove()); el.querySelectorAll('[data-up]').forEach(e => { e.style.transform = ''; });
  for (const b of el.querySelectorAll('.bus')) { const r = b.parentElement, c = getComputedStyle(r); fitWord(b, r.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), H * (W < 560 ? .3 : p.key === 'home' ? .36 : .2)); }
  (plans[p.key] || plans.project || (() => {}))(plan, el); plan.tall = max(H, el.scrollHeight); furnish(plan, p, el);
  const late = (list, step, b, x, y) => { for (let i = 0; i < list.length; i += step) if (!list[i + b]) list[i + b] = list[i + x] * .55 + list[i + y] * .3 + 200; }; late(plan.dot, 12, 9, 0, 1); late(plan.high, 12, 9, 0, 1); for (const k of ['box', 'cyl', 'ball']) late(plan[k], 16, 13, 0, 1); for (const u of plan.up) { u.el.dataset.up = ''; u.at = place(u.el); u.lands = (u.at.cx * .55 + u.at.cy * .3 + 1100) / 1900; } el.scrollTop = scroll; return plan;
}
const scene_ = () => now?.board?.scene, sizeOf = p => [W, H, p.changed || 0].join(), plotted = p => p.plan?.size === sizeOf(p) ? p.plan : p.plan = Object.assign(planOf(p), { size: sizeOf(p) });
function boardOf(p) { const size = sizeOf(p); if (p.board?.size !== size) { drop(p.board?.scene); p.board = { size, scene: seal(plotted(p)) }; } return p.board; }
function fresh(p) { p.changed = (p.changed || 0) + 1; if (p === now && !ride && open && ready) { scene = boardOf(p).scene; wake(); } }

const lines = new Map();
function toLine(size) {                  // from the top of a text box down to the line its letters stand on
  if (!lines.has(size)) { const d = h('div', { style: `position:fixed;left:0;top:0;visibility:hidden;white-space:pre;line-height:3;font-size:${size}px` }); d.innerHTML = '<span>x</span><i style="display:inline-block;width:1px;height:1px"></i>'; box.append(d); lines.set(size, d.lastChild.getBoundingClientRect().bottom - d.firstChild.getBoundingClientRect().top); d.remove(); } return lines.get(size);
}
/* The printed words and pictures of a page as one picture. During a ride the browser's own text cannot tilt, so the board carries this. */
function photo(p) {
  const b = boardOf(p); if (b.photo) return b.photo; const el = p.el, t = b.scene.plan.tall, s = min(dpr, 2, 4096 / W, 4096 / t), c = make('canvas', { width: ceil(W * s), height: ceil(t * s) }), g = c.getContext('2d'), range = document.createRange(), scroll = el.scrollTop; el.scrollTop = 0; for (const u of b.scene.plan.up) u.el.style.transform = u.el.style.opacity = '';
  g.scale(s, s); g.textBaseline = 'alphabetic'; const clear = v => v === 'transparent' || /, 0\)$/.test(v);
  const walk = (e, show) => {
    const cs = getComputedStyle(e), r = e.getBoundingClientRect(); if (cs.display === 'none' || r.width < 2 || cs.opacity === '0' || e.matches('.hid,.bus')) return; g.save();
    if (e.matches('.glass')) { g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip(); }
    if (!clear(cs.backgroundColor) && e !== el) { g.fillStyle = cs.backgroundColor; g.beginPath(); g.roundRect(r.left, r.top, r.width, r.height, min(parseFloat(cs.borderTopLeftRadius) || 0, r.height / 2)); g.fill(); }
    if (parseFloat(cs.borderTopWidth) && !clear(cs.borderTopColor)) { g.strokeStyle = cs.borderTopColor; g.lineWidth = parseFloat(cs.borderTopWidth); g.beginPath(); g.roundRect(r.left + .5, r.top + .5, r.width - 1, r.height - 1, min(parseFloat(cs.borderTopLeftRadius) || 0, r.height / 2)); g.stroke(); }
    if (e.tagName === 'IMG' && e.complete && e.naturalWidth) { g.beginPath(); g.roundRect(r.left, r.top, r.width, r.height, cs.borderTopLeftRadius.includes('%') ? r.width / 2 : parseFloat(cs.borderTopLeftRadius) || 0); g.clip(); const k = max(r.width / e.naturalWidth, r.height / e.naturalHeight), w = r.width / k, q = r.height / k; g.drawImage(e, (e.naturalWidth - w) / 2, (e.naturalHeight - q) / 2, w, q, r.left, r.top, r.width, r.height); }
    if (e.tagName === 'CANVAS') g.drawImage(e, r.left, r.top, r.width, r.height);
    for (const n of e.childNodes) if (n.nodeType === 1) walk(n); else if (n.nodeType === 3 && n.data.trim() && !clear(cs.color)) {
      const size = parseFloat(cs.fontSize), up = cs.textTransform === 'uppercase', down = toLine(size); g.font = `${size}px "Senvor Silk"`; g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing; g.fillStyle = cs.color;
      for (const m of n.data.matchAll(/[^\s-]+-*|-+/g)) { range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length); const q = range.getClientRects()[0]; if (!q) continue; g.fillText(up ? m[0].toUpperCase() : m[0], q.left, q.top + down); if (cs.textDecorationLine.includes('underline')) g.fillRect(q.left, q.top + down + size * .2, q.width, 1); }
    }
    g.restore();
  };
  walk(el); el.scrollTop = scroll; return b.photo = c;
}
function names() {                       // the marks on the chips you race past: his own projects
  const list = [...(pages.get('work')?.el.querySelectorAll('.chips b') || [])].map(e => e.textContent.toUpperCase()), c = make('canvas', { width: 512, height: 1024 }), g = c.getContext('2d'); g.fillStyle = '#b9bbb6'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (!list.length) list.push('SENVOR'); for (let i = 0; i < 16; i++) { const t = list[i % list.length]; let s = 54; do g.font = `${s -= 2}px "Senvor Silk"`; while (g.measureText(t).width > 470); g.fillText(t, 256, i * 64 + 34); } names.n = min(16, list.length); return c;
}

/* Without WebGL the same plan is drawn flat, once, by the ordinary canvas. */
let flatEl = null;
function plain(p) {
  box.classList.remove('bare'); if (!flatEl) { flatEl = h('canvas', { id: 'flat', 'aria-hidden': 'true' }); canvas.after(flatEl); } const q = plotted(p), t = q.tall, s = min(dpr, 2), c = flatEl, g = c.getContext('2d'), gold = '#d9a94f', silk = MASKS[mask][1], round_ = (x, y, hx, hy, r) => { g.beginPath(); g.roundRect(x - hx, y - hy, 2 * hx, 2 * hy, max(0, r)); };
  c.width = round(W * s); c.height = round(t * s); c.style.height = t + 'px'; p.el.prepend(c); g.scale(s, s); g.lineJoin = g.lineCap = 'round';
  for (let i = 0; i < q.seg.length; i += 14) { const [, , ax, ay, bx, by, , , hw, , , kind] = q.seg.slice(i, i + 12); g.strokeStyle = kind === GOLD ? gold : kind === SILK ? silk : 'rgba(128,132,126,.22)'; g.lineWidth = hw * 2; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); }
  for (const list of [q.dot, q.high]) for (let i = 0; i < list.length; i += 12) { const [x, y, hx, hy, r, hole, kind, , z, , co, si] = list.slice(i, i + 12); if (z > 1) continue; g.save(); g.translate(x, y); g.rotate(atan2(si, co)); g.fillStyle = kind === SILK ? silk : kind === HOLE ? '#050505' : gold; round_(0, 0, hx, hy, r); g.fill(); if (hole) { g.fillStyle = '#0a0806'; g.beginPath(); g.arc(0, 0, hole, 0, 7); g.fill(); } g.restore(); }
  const body = { [M.epoxy]: '#26292a', [M.tin]: '#b9bcbe', [M.gold]: gold, [M.tan]: '#9a7350', [M.dark]: '#1d1f24', [M.white]: '#d2d2cc', [M.steel]: '#a9adb0', [M.glass]: '#030404', [M.light]: '#42e06a', [M.can]: '#8f9396', [M.clay]: '#6f656d', [M.blue]: '#1c3565' };
  for (const list of [q.box, q.cyl]) for (let i = 0; i < list.length; i += 16) { const [x, y, z, bevel, hx, hy, hz, mat, co, si, , tint] = list.slice(i, i + 12); g.save(); g.translate(x, y); g.rotate(atan2(si, co)); g.fillStyle = mat === M.light && !tint ? '#ff9d3c' : body[mat] || '#444'; if (z < 1 && hz > 6 && mat !== M.glass) { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 12 * s; g.shadowOffsetY = 4 * s; } round_(0, 0, hx, hy, list === q.cyl ? hx : max(1, bevel)); g.fill(); g.restore(); }
}

/* ---------- 10. The ride. A click sends you along the copper to a hole, through the board, and down a road on the other side to the next page. ---------- */
class Way {                              // a path you can ask for any place on it, also a bit before and after
  constructor(pts) { this.pts = pts = tidy(pts); this.s = [0]; for (let i = 1; i < pts.length; i++) this.s.push(this.s[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this.len = this.s.at(-1); }
  at(s) { const p = this.pts, n = p.length; let i = 1; while (i < n - 1 && this.s[i] < s) i++; const a = p[i - 1], b = p[i], t = (s - this.s[i - 1]) / (this.s[i] - this.s[i - 1]); return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; }
  soft(s, w) { let x = 0, y = 0; for (let k = -3; k <= 3; k++) { const [a, b] = this.at(s + k * w / 3); x += a; y += b; } return [x / 7, y / 7]; }
}
const LOW = 58, DEEP = 46, ROAD = 7, GATE = 9.5;     // how high you fly, how thick the board is, how many lines the road has. Seven lines carry one letter at a time: ASCII is a seven bit code
function road(p, seed) {                 // the other side of the board: a street of parts that ends at the page p
  const plan = new Plan(), any = dice(seed), pick = n => floor(any() * n), end = [W / 2, p.board.scene.plan.tall + 70], pts = [end], far = W < 700 ? 3000 : 3700; let [x, y] = end, side = any() < .5 ? -1 : 1, long = 0; const y1 = y;
  for (let k = 0; long < far; k++) { const go = k ? 460 + pick(5) * 90 : 980, step = 170 + pick(4) * 50; y += go; pts.push([x, y]); x += side * step; y += step; pts.push([x, y]); long += go + step * 1.41; side = any() < .72 ? -side : side; } y += 520; pts.push([x, y]); pts.reverse();
  const y0 = y, mid = new Way(pts), span = (a, b) => { let lo = 1e9, hi = -1e9; for (let i = 1; i < pts.length; i++) { const [p, q] = [pts[i - 1], pts[i]], t0 = max(min(p[1], q[1]), a), t1 = min(max(p[1], q[1]), b); if (t0 > t1) continue; for (const t of [t0, t1]) { const v = p[1] === q[1] ? p[0] : mix(p[0], q[0], (t - p[1]) / (q[1] - p[1])); lo = min(lo, v); hi = max(hi, v); } } return [lo, hi]; };
  const pitch = 10, first = plan.lines.length, main = rowOf(ROAD, pitch).map(o => plan.line(beside(pts, o, false), 2.7, GOLD)); main.forEach((id, i) => { const q = plan.lines[id].pts; plan.via(q[0][0], q[0][1], i === 3 ? GATE : 5.6, id); plan.via(q.at(-1)[0], q.at(-1)[1], 5.6, id); });
  for (const [o, n, kind, w] of [[-78, 5, UNDER, 2], [76, 4, GOLD, 1.9], [-128, 3, GOLD, 1.6]]) for (const q of rowOf(n, 8)) plan.line(beside(pts, o + q, false), w, kind);
  // things overhead come first, they need a straight piece of road
  const taken = [], clear = (a, b) => !taken.some(([c, d]) => a < d && b > c), kinds = any() < .5 ? ['wires', 'bga', 'wires'] : ['wires', 'wires', 'bga'];
  { const X = pts[0][0], Y = y0 - 170, n = 4; for (let j = 0; j < n; j++) plan.wire.push(X - 230 - j * 30, Y - j * 60, X + 250 + pick(4) * 30, Y - j * 60 - 40, 210 + j * 46, 7, [2, 3, 4, 7][(j + pick(4)) % 4], 0); }
  for (let i = pts.length - 1, k = 0; i > 0 && k < 3; i--) {
    const [a, b] = [pts[i - 1], pts[i]]; if (a[0] !== b[0] || a[1] - b[1] < 380) continue; const X = a[0], Y = i === pts.length - 1 ? b[1] + 560 : (a[1] + b[1]) / 2, kind = kinds[k++];
    if (kind === 'bga') { taken.push([Y - 300, Y + 300]); plan.solid('box', X, Y, 104, 330, 240, 22, M.epoxy, { bevel: 5 }); plan.shadow(X, Y, 330, 240, 10, 60, .8); for (const u of [-270, -125, 125, 270]) for (const v of [-165, 0, 165]) { plan.dotAt(X + u, Y + v, 52, 52, 52, 0, GOLD); plan.solid('ball', X + u, Y + v, 0, 60, 60, 105, M.tin, { bevel: 0 }); } }
    else { taken.push([Y - 90, Y + 90]); const n = 3 + pick(3); for (let j = 0; j < n; j++) { const v = Y + (j - (n - 1) / 2) * 46, l = 190 + pick(5) * 30; plan.wire.push(X - l, v, X + l + pick(3) * 30, v + (any() - .5) * 60, 170 + pick(6) * 34, 7, [2, 3, 4, 5, 7, 0][(j + pick(3)) % 6], 0); for (const d of [-1, 1]) plan.solid('box', X + d * l, v, 0, 11, 11, 26, M.epoxy, { bevel: 1 }); } }
  }
  const things = {
    chip(d, y) { const s = 120 + pick(3) * 28, high = 40 + pick(4) * 12, legs = floor(s / 13), [lo, hi] = span(y - 2 * s - 60, y); const x = (d > 0 ? hi : lo) + d * (s + 150); plan.chip(x, y - s - 30, s, s, { high, sides: [legs, legs, legs, legs], gap: 24, leg: 20, text: 2 + pick(16), bevel: 5, lift: 7 }); return 2 * s + 70; },
    cans(d, y) { const n = 2 + pick(3), r = 34 + pick(3) * 9, len = n * (2 * r + 26), [lo, hi] = span(y - len, y), x = (d > 0 ? hi : lo) + d * (r + 142); for (let i = 0; i < n; i++) plan.can(x, y - (i + .5) * (2 * r + 26), r); return len; },
    small(d, y) { const n = 6 + pick(5), len = n * 34, [lo, hi] = span(y - len, y), x = (d > 0 ? hi : lo) + d * 168, rows = 2 + pick(3); for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) plan.chiplet(x + d * j * 66, y - (i + .5) * 34, 20, 10, (j + i * 7 + pick(2)) % 3 ? 'r' : 'c'); return len; },
    pins(d, y) { const n = 7 + pick(5), g = 40, len = n * g, [lo, hi] = span(y - len, y), x = (d > 0 ? hi : lo) + d * 160; plan.shadow(x, y - len / 2, 40, len / 2, 2, 26); plan.solid('box', x, y - len / 2, 0, 40, len / 2, 26, M.epoxy, { bevel: 2 }); for (let i = 0; i < n; i++) for (const e of [-1, 1]) plan.solid('box', x + e * 20, y - (i + .5) * g, 20, 6.5, 6.5, 112, M.gold, { bevel: 3 }); return len; },
    fins(d, y) { const n = 6, hy = 130 + pick(3) * 30, [lo, hi] = span(y - 2 * hy, y), x = (d > 0 ? hi : lo) + d * 150; plan.shadow(x + d * 66, y - hy, 80, hy, 3, 90); plan.solid('box', x + d * 66, y - hy, 0, 78, hy, 16, M.dark, { bevel: 1 }); for (let i = 0; i < n; i++) plan.solid('box', x + d * i * 26, y - hy, 14, 4, hy, 120 + pick(2) * 30, M.steel, { bevel: 1.2 }); return 2 * hy; },
    rom(d, y) { const hx = 74, hy = 200, [lo, hi] = span(y - 2 * hy, y), x = (d > 0 ? hi : lo) + d * (hx + 150); plan.chip(x, y - hy, hx, hy, { high: 44, sides: [13, 0, 13, 0], gap: 29, leg: 24, mat: M.clay, bevel: 7 }); plan.solid('cyl', x, y - hy, 46, 46, 46, 4, M.gold, { bevel: 2 }); plan.solid('cyl', x, y - hy, 47, 40, 40, 4, M.glass, { bevel: 1 }); return 2 * hy; }
  }, deck = Object.keys(things); let last = '';
  for (const d of [-1, 1]) for (let y = y0 - 330; y > y1 + 260;) { const hit = taken.find(([a, b]) => y > a && y - 420 < b); if (hit) { y = hit[0] - 20; continue; } let k; do k = deck[pick(deck.length)]; while (k === last); last = k; y -= things[k](d, y) + 50 + pick(4) * 30; }
  for (let s = 260, i = 0; s < mid.len - 300; s += 104, i++) for (const d of [-1, 1]) { const [a, b] = [mid.at(s - 1), mid.at(s + 1)], l = hypot(b[0] - a[0], b[1] - a[1]), X = a[0] - (b[1] - a[1]) / l * d * 47, Y = a[1] + (b[0] - a[0]) / l * d * 47; plan.solid('box', X, Y, 0, 5, 5, 4, M.white, { bevel: 1 }); plan.solid('box', X, Y, 3, 3.6, 3.6, 4, M.light, { tint: 0, seed: .9, bevel: 1.5 }); plan.light(X, Y, 8, 46, [1, .45, .10], .34, 1); }
  for (let i = 0; i < 230; i++) { const d = any() < .5 ? -1 : 1, Y = mix(y1 - 200, y0 - 300, any()), [lo, hi] = span(Y, Y + 1), X = (d > 0 ? hi : lo) + d * (620 + any() * any() * 3200), c = [[1, .5, .16], [.2, 1, .4], [1, .16, .08], [.3, .55, 1], [1, .9, .7]][pick(5)]; plan.light(X, Y, 6 + any() * 60, 26 + any() * 30, c, .9, -1, plan.far); }
  plan.solid('tube', pts[0][0], pts[0][1], -DEEP, GATE * .474, GATE * .474, DEEP, M.bore); plan.tall = y0; return { plan, way: mid, first, y0, y1 };
}
function leaveBy(p, link) {              // the copper that starts at a link; if it has none, some is laid on the spot
  const net = p.board.scene.plan.nets.find(n => n.a === link && n.s), extra = new Plan(); let pts, id = -1, back = false, size = 9;
  if (net) { const s = net.s, m = s.ids.length >> 1, q = s.paths[m]; id = s.ids[m]; back = net.end !== 0; pts = back ? q.slice().reverse() : q.slice(); if (net.out) { size = net.out[2]; if (net.cut) { const i = pts.findIndex((v, j) => j && abs(hypot(v[0] - net.out[0], v[1] - net.out[1]) + hypot(pts[j - 1][0] - net.out[0], pts[j - 1][1] - net.out[1]) - hypot(v[0] - pts[j - 1][0], v[1] - pts[j - 1][1])) < .5); if (i > 0) pts = [...pts.slice(0, i), net.out.slice(0, 2)]; } } }
  else { const r = link ? place(link) : { cx: mouse.on ? mouse.x : W / 2, y: H * .7 }, up = max(r.y - p.el.scrollTop, 60) + p.el.scrollTop, d = r.cx < W / 2 ? 1 : -1; pts = [[r.cx, up], [r.cx, up - 130], [r.cx + d * 90, up - 220], [r.cx + d * 90, up - 420]]; rowOf(ROAD, 9).forEach((o, i) => { const q = beside(i === 3 ? [...pts.slice(0, 3), pts[3] = [pts[3][0], pts[3][1] - 16]] : pts, o, false), id = extra.line(q, 2.4, GOLD), e = q.at(-1); extra.via(e[0], e[1], i === 3 ? 9 : 5.2, id); if (i === 3) extra.mine = id; }); }
  const via = pts.at(-1), r = size * .46; extra.solid('tube', via[0], via[1], -DEEP, r * 1.03, r * 1.03, DEEP, M.bore); extra.tall = H; return { way: new Way(pts), id, back, extra, via, r, net };
}
const T1 = 1.12, T2 = 2.3;
function plot(from, to, link, q = 0) {   // gets everything for a ride ready. q: 0 at the start, 1 to begin at the far end
  const a = pages.get(from), b = pages.get(to); if (!a || !b) return null; boardOf(a); boardOf(b); const out = leaveBy(a, link), r = road(b, from + '>' + to); if (!tex.named) { bind(tex.names); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, names()); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); tex.named = true; }
  for (const [t, p] of [['photo', a], ['photo2', b]]) { bind(tex[t]); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, photo(p)); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (tex.fine) gl.texParameterf(gl.TEXTURE_2D, tex.fine.TEXTURE_MAX_ANISOTROPY_EXT, min(8, gl.getParameter(tex.fine.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
  return { a, b, from, to, link, out, road: r, extra: seal(out.extra), street: seal(r.plan), t: q * (T1 + T2), way: 1, pace: 1, sc: a.el.scrollTop, words: decodeURI(new URL(window.board.address(to)).pathname + new URL(window.board.address(to)).hash).replace(/index\.html$/, '') || '/' };
}
const DEG = PI / 180;
function reading(sc) { const ex = W / 2 + eye.x * W * .62, ey = H / 2 + sc + eye.y * H * .62; return { x: ex, y: ey, z: DIST, turn: 0, pitch: -90 * DEG, roll: 0, tan: H / 2 / DIST, cx: (W / 2 - ex) / DIST, cy: (ey - sc - H / 2) / DIST }; }
function chase(way, s, high = LOW) {     // right behind the pulse, looking down the road
  const back = way.soft(s - high * 1.9, 70), ahead = way.soft(s + high * 3.4, 90), turn = atan2(ahead[0] - back[0], -(ahead[1] - back[1])), later = way.soft(s + high * 6.5, 90), next = atan2(later[0] - ahead[0], -(later[1] - ahead[1])); let bend = next - turn; bend = atan2(sin(bend), cos(bend));
  return { x: back[0], y: back[1], z: high, turn: turn + bend * .18, pitch: -17 * DEG, roll: clamp(bend * .4, -.3, .3), tan: max(.60, .46 * H / W), cx: 0, cy: 0 };
}
function between(a, b, k, kz = k, kp = k) { let d = b.turn - a.turn; d = atan2(sin(d), cos(d)); return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: exp(mix(Math.log(max(a.z, .1)), Math.log(max(b.z, .1)), kz)), turn: a.turn + d * k, pitch: mix(a.pitch, b.pitch, kp), roll: mix(a.roll, b.roll, k), tan: mix(a.tan, b.tan, k), cx: mix(a.cx, b.cx, k), cy: mix(a.cy, b.cy, k) }; }
function aim(c) {
  const d = [sin(c.turn), -cos(c.turn)], cp = cos(c.pitch), sp = sin(c.pitch), f = [d[0] * cp, d[1] * cp, sp], u = [-d[0] * sp, -d[1] * sp, cp], r = cross(u, f), k = cos(c.roll), l = sin(c.roll);
  look([c.x, c.y, c.z], f, u.map((v, i) => v * k + r[i] * l), c.tan * W / H, c.tan, c.cx, c.cy, clamp(abs(c.z) * .06, .12, 60), 5200);
}
function rideCamera(R) {                 // where you are at any moment of the ride; everything follows from R.t, so it runs backwards just as well
  const t = R.t, lean = [eye.x * 26, eye.y * -14];
  if (t < T1) {
    const u = t / T1, way = R.out.way, s = way.len * ease(.05, .84, u) ** 1.1, high = clamp(way.len / 9, 26, 50), k = ease(0, .60, u), c = between(reading(R.sc), chase(way, s, high), k, ease(0, .56, u), ease(.05, .66, u)), n = ease(.56, .80, u), via = R.out.via;
    if (n > 0) { c.x = mix(c.x, via[0], n); c.y = mix(c.y, via[1], n); c.pitch = mix(c.pitch, -90 * DEG, n); c.roll *= 1 - n; c.z = u < .9 ? exp(mix(Math.log(c.z), Math.log(2), ease(.70, .9, u))) : mix(2, -DEEP / 2, (u - .9) / .1); }
    return { c, s, leg: 1, glow: ease(.02, .3, u) };
  }
  const v = clamp((t - T1) / T2, 0, 1), way = R.road.way, s = way.len * clamp((v - .06) / .74, 0, 1.2) ** 1.16, go = chase(way, s, LOW), via = way.pts[0]; let c = go; c.x += lean[0] * cos(c.turn); c.z += lean[1]; const out = ease(.045, .16, v);
  if (v < .2) { c.x = mix(via[0], c.x, ease(.06, .2, v)); c.y = mix(via[1], c.y, ease(.06, .2, v)); c.z = v < .06 ? mix(-DEEP / 2, 2, v / .06) : exp(mix(Math.log(2), Math.log(c.z), ease(.06, .19, v))); c.pitch = mix(90 * DEG, c.pitch, out); }
  const k = ease(.63, .985, v); if (k > 0) c = between(c, reading(0), k, ease(.64, .985, v), ease(.60, .97, v)); return { c, s, leg: 2, glow: 1 - ease(.86, 1, v), v };
}

/* ---------- 11. One frame ---------- */
let plane = null;
function draw(list) {
  const each = (k, q, mode = gl.TRIANGLE_STRIP) => { let set = false; for (const s of list) if (s.n[k]) { if (!set) { gl.useProgram(q.p); gl.uniform4fv(q.F, F); set = true; } if (s.lines) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.lines); } if (q.uMsg) gl.uniform1fv(q.uMsg, s.msg || NOMSG); gl.bindVertexArray(s.vao[k]); gl.drawArraysInstanced(mode, 0, mode === gl.TRIANGLES ? mesh[k].n : 4, s.n[k]); } };
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 6);
  if (ride) { gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.useProgram(prog.sky.p); gl.uniform4fv(prog.sky.F, F); gl.bindVertexArray(plane); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); }
  gl.useProgram(prog.plane.p); gl.uniform4fv(prog.plane.F, F); gl.bindVertexArray(plane); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); each('seg', prog.seg); each('dot', prog.dot); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); each('shade', prog.shade);
  gl.disable(gl.BLEND); gl.depthMask(true); for (const k of ['box', 'cyl', 'ball', 'tube']) each(k, prog.solid, gl.TRIANGLES); each('wire', prog.wire, gl.TRIANGLES);
  gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); each('high', prog.dot); gl.blendFunc(gl.ONE, gl.ONE); each('far', prog.glow); gl.disable(gl.DEPTH_TEST); each('glow', prog.glow); gl.depthMask(true); gl.disable(gl.BLEND);
}
const NOMSG = new Float32Array(36), send = s => { if (s.dirty) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.lines); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TRAIL, s.rows, gl.RGBA, gl.FLOAT, s.trail); s.dirty = false; } };
function frame(dt) {
  clock += dt; if (!ready || !now && !ride) return;
  if (!plane) { plane = gl.createVertexArray(); gl.bindVertexArray(plane); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.quad.b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
  const k = 1 - exp(-dt * 7), tx = mouse.on ? mouse.x : W * (.5 + .34 * cos(clock * .23)), ty = mouse.on ? mouse.y : H * (.42 + .25 * sin(clock * .31)); lamp.x += (tx - lamp.x) * k; lamp.y += (ty - lamp.y) * k; eye.x += ((lamp.x / W - .5) - eye.x) * k; eye.y += ((lamp.y / H - .5) - eye.y) * k;
  let list, sc = 0, shine = 1, bolt = [0, 0, 0, 0], hole = [0, 0, 0, 0], print = 0, fog = 0, tall;
  if (ride) {
    const R = ride, { c, s, leg, glow, v } = rideCamera(R), way = leg === 1 ? R.out.way : R.road.way, p = way.at(clamp(s, 0, way.len)); aim(c); print = 1; bolt = [p[0], p[1], 9, 1.5 * glow]; fog = .00058 * min(1, 60 / max(c.z, 1) + .12) * glow; shine = mix(1, .5, glow); sc = leg === 1 ? R.sc : 0; $('hud').style.opacity = leg === 1 ? ease(.3, .65, R.t / T1) : 1 - ease(.64, .78, v);
    if (leg === 1) { list = [R.a.board.scene, R.extra]; hole = [...R.out.via, R.out.r, 0]; tall = list[0].plan.tall; const own = R.out.net ? list[0] : R.extra, id = R.out.net ? R.out.id : R.extra.plan.mine, l = own.plan.lines[id]; head(own, id, R.out.back ? l.len - s : s, R.out.back ? -1500 : 1500, 1.6); bind(tex.photo); }
    else { list = [R.b.board.scene, R.street]; hole = [...R.road.way.pts[0], GATE * .46, 0]; tall = list[0].plan.tall; for (let i = 0; i < ROAD; i++) head(R.street, R.road.first + i, s - abs(i - 3) * 16, 2600, 1.1); spell(R, s); bind(tex.photo2); }
  } else { list = [now.board.scene]; sc = now.el.scrollTop; tall = list[0].plan.tall; flow(list[0]); if (arc) { list.push(...arcing()); if (arc) bolt = [arc.x, arc.y, 16, .8 * arc.v]; } aim(reading(sc)); const ex = F[16], ey = F[17], age = still.matches ? 9 : clock - born; for (const u of list[0].plan.up) { const k = DIST / (DIST - u.z); if (age < 4 || u.el.style.opacity) u.el.style.opacity = age < 4 ? ease(u.lands - .1, u.lands + .14, age).toFixed(2) : '';   // the print comes down with its chip
      u.el.style.transform = `translate(${((u.at.cx - ex) * (k - 1)).toFixed(2)}px,${((u.at.cy - ey) * (k - 1)).toFixed(2)}px) scale(${k.toFixed(4)})`; } }
  const dim = min(1, bolt[3]) * (ride ? 1 : .3); F.set([lamp.x, lamp.y + sc, 430, mood.sun * mix(1, .30, dim)], 20); F.set(bolt, 24); F.set([mood.room * mix(1, .62, dim), shine, mood.day, clock], 28); F.set([...mood.paint, 11], 32); F.set([...mood.fog, fog], 36); F.set([W, tall, still.matches || ride ? 1e6 : (clock - born) * 1900, print], 40); F.set(hole, 44); for (const s of list) send(s);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(...mood.fog.map(v => v ** (1 / 2.2)), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); draw(list); gl.bindVertexArray(null);
}
function head(s, id, at, speed, power) { const i = (id * TRAIL + 1) * 4; s.trail[i] = at; s.trail[i + 1] = clock; s.trail[i + 2] = speed; s.trail[i + 3] = power; s.dirty = true; }
function spell(R, s) {                   // the address of the page, one letter a row, lit on the seven lines ahead of you
  const t = R.words.slice(0, 32), m = R.street.msg ??= new Float32Array(36), gap = (R.road.way.len - 900) / t.length; if (!m[1]) { m[0] = R.road.first; m[1] = t.length; m[3] = gap; for (let i = 0; i < t.length; i++) m[4 + i] = t.charCodeAt(i) & 127; } m[2] = 420; const n = clamp(floor((s - 420) / gap) + 1, 0, t.length); if (n !== R.read) { R.read = n; tell(R, t, n); }
}

/* ---------- 12. Going somewhere ---------- */
let landings = 0, keys = false, rides = 0, slow = 0; const been = []; try { slow = +sessionStorage.getItem('board-slow') || 0; } catch {}
const plainly = () => still.matches || slow > 1 || !ready;
function settle(key, scroll = 0) {       // stand on a page
  const p = now = pages.get(key); at = key; ride = null; pull = 0; pan.v = 0; box.classList.remove('riding'); $('hud').hidden = true; for (const q of pages.values()) q.el.classList.toggle('now', q === p); p.el.scrollTop = scroll; document.title = p.title; if (been.at(-2) === key) been.pop(); else if (been.at(-1) !== key) been.push(key);
  for (const a of bar.querySelectorAll('nav a')) { const k = keyOf(a.href); if (k === key) a.setAttribute('aria-current', 'page'); else if (k === 'work' && !(key in PART)) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
  if (keyOf(location.href) !== key) try { if (paths) history[landings ? 'pushState' : 'replaceState'](null, '', addressOf(key)); else location.hash = addressOf(key); } catch {}
  if (ready) boardOf(p); else if (dead) plain(p); if (landings++ && keys) p.el.focus({ preventScroll: true }); visit(p.el).then(changed => { if (changed) fresh(p); }); wake(); setTimeout(() => { if (!ride) rest(); }, 1600);
  setTimeout(() => { if (now === p && !ride) for (const k of [nextOf(key), lastOf(key)]) load(k).catch(() => {}); }, 700);
}
const linkTo = (p, key) => [...p.el.querySelectorAll('.port,.chips .ic,a[href]')].find(a => !a.target && keyOf(a.href) === key && a.offsetWidth > 1);
async function go(key, link = null, back = false) {   // a click, or the wheel. back: the way you came, in reverse
  if (ride) { ride.pace = 4; return; } if (key === at) { pan.to = 0; return; }
  const from = at; let p; try { p = await load(key); } catch { location.href = window.board.address(key); return; } if (ride || at !== from) return;
  if (plainly()) { const flip = () => { settle(key); born = clock; }; if (document.startViewTransition && !still.matches) document.startViewTransition(flip); else flip(); return; }
  if (back) start(plot(key, from, linkTo(p, from), 1), -1); else start(plot(from, key, link && main.contains(link) ? link : linkTo(now, key))); rides++;
}
function start(R, way = 1) {
  if (!R) return; if (arc) { drop(arc.scene); arc = null; } ride = R; R.way = way; R.pace = rides > 2 ? 1.2 : 1; now.el.dispatchEvent(new Event('leave')); now = null; at = null; hot = null; box.classList.add('riding'); const px = R.out.way.len + R.road.way.len, m = px * .0254 / 96, ns = m / 1.65e8 * 1e9;   // a css pixel is 1/96 of an inch; on a board a signal runs at a bit over half the speed of light
  $('fact').textContent = `This road is ${m.toFixed(1)} m of copper. A real signal is through in ${ns.toFixed(0)} billionths of a second.`; $('hud').hidden = false; $('hud').style.opacity = 0; R.read = -1; tell(R, R.words, way > 0 ? 0 : R.words.length); hear(); wake();
}
function tell(R, t, n) {                 // which letter of the address goes by, and its seven bits
  const e = $('sent'); e.replaceChildren(t.slice(0, n), h('span', {}, t.slice(n))); const c = t.charCodeAt(max(0, n - 1)) & 127; $('bits').textContent = n ? `${t[n - 1]} = ${c.toString(2).padStart(7, '0')}` : ''; if (n && R.t > T1) chirp(c);
}
function move(dt) {                      // the ride goes on
  const R = ride; if (!R) return; const was = R.t; R.pace += (max(1, R.pace > 3.5 ? 4 : 1) - R.pace) * min(1, dt * .8); R.t += dt * R.pace * R.way;
  if (R.way > 0 && was < T1 + T2 * .74 && R.t >= T1 + T2 * .74) { wave(R.b.board.scene); chord(); }
  if (R.t >= T1 + T2) land(R, R.to); else if (R.t <= 0) land(R, R.from, R.sc);
}
function land(R, key, sc) { held = performance.now(); settle(key, sc); born = -99; drop(R.extra); drop(R.street); }
function wave(s) { for (const [id, l] of s.plan.lines.entries()) { const a = l.pts[0], b = l.pts.at(-1), low = a[1] >= b[1]; pulse(s, id, low ? 0 : l.len, low ? 1500 : -1500, 1.3, max(0, (H - max(a[1], b[1])) / 2600)); } }   // the page lights up from below
/* Something is always flowing. */
let nextWave = 0, turnOf = 0;
function flow(s) {
  if (clock < nextWave || still.matches || !s.plan.bundles.length) return; const all = s.plan.bundles, b = all[turnOf++ * 5 % all.length]; nextWave = clock + .42;
  b.ids.forEach((id, i) => { const l = s.plan.lines[id]; if (l) pulse(s, id, 0, 720, .8, i * .05); });
}
/* The traces are strings: run over them and the current jumps both ways from where you touched. */
function touchLines(x0, y0, x1, y1) {
  const s = now?.board?.scene; if (!s || ride) return; const hits = [], sc = now.el.scrollTop; y0 += sc; y1 += sc;
  s.plan.lines.forEach((l, id) => {
    let d = 0; for (let i = 1; i < l.pts.length; i++) {
      const [ax, ay] = l.pts[i - 1], [bx, by] = l.pts[i], n = hypot(bx - ax, by - ay), rx = x1 - x0, ry = y1 - y0, sx = bx - ax, sy = by - ay, k = rx * sy - ry * sx;
      if (abs(k) > 1e-6) { const t = ((ax - x0) * sy - (ay - y0) * sx) / k, u = ((ax - x0) * ry - (ay - y0) * rx) / k; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { hits.push([t, id, d + u * n, l]); break; } } d += n;
    }
  });
  hits.sort((a, b) => a[0] - b[0]).forEach(([t, id, at, l], i) => { if (clock - (l.struck || -9) < .07) return; l.struck = clock; pluck(id, i * .012); for (const v of [1050, -1050]) { pulse(s, id, at, v, 1.1); if (l.closed) pulse(s, id, v > 0 ? 0 : l.len, v, 1, (v > 0 ? l.len - at : at) / 1050); } });
}
/* Press on the bare board and you jump across to the nearest copper. */
let arc = null;
function spark(x, y) {
  const s = now?.board?.scene; if (!s || ride) return; y += now.el.scrollTop; const near = [], ends = [];
  s.plan.lines.forEach((l, id) => {      // where on this line is it closest?
    let best = [280], d = 0; for (let i = 1; i < l.pts.length; i++) { const [ax, ay] = l.pts[i - 1], [bx, by] = l.pts[i], n = hypot(bx - ax, by - ay) || 1, t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (n * n), 0, 1), px = mix(ax, bx, t), py = mix(ay, by, t), far = hypot(px - x, py - y); if (far < best[0]) best = [far, id, d + t * n, px, py]; d += n; }
    if (best[0] < 280) near.push(best);
  });
  for (const q of near.sort((a, b) => a[0] - b[0])) if (ends.length < 3 && ends.every(e => hypot(e[3] - q[3], e[4] - q[4]) > 70)) ends.push(q);
  zap(); ends.forEach(([, id, at], i) => { pluck(id, .02 + i * .04); for (const v of [1300, -1300]) pulse(s, id, at, v, 1.5); });
  while (ends.length < 2) { const a = Math.random() * 2 * PI, d = 50 + Math.random() * 70; ends.push([d, -1, 0, x + cos(a) * d, y + sin(a) * d]); }   // the rest of it fizzles out
  if (still.matches) return; drop(arc?.scene); arc = { x, y, ends, page: now, t: clock, next: 0, scene: null, v: 1 }; wake();
}
function arcing() {                      // the lightning, drawn anew about twenty times a second
  const u = (clock - arc.t) / .38; if (u >= 1 || arc.page !== now) { drop(arc.scene); arc = null; return []; } arc.v = (1 - u) ** .8 * (.7 + .3 * Math.random());
  if (clock >= arc.next) {
    arc.next = clock + .048; const p = new Plan(), wild = () => Math.random() - .5, crooked = (x0, y0, x1, y1, z) => { const d = hypot(x1 - x0, y1 - y0) || 1, n = max(2, ceil(d / 15)), nx = (y0 - y1) / d, ny = (x1 - x0) / d, bend = wild() * d * .3; return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, o = i && i < n ? bend * sin(t * PI) + wild() * z : 0; return [mix(x0, x1, t) + nx * o, mix(y0, y1, t) + ny * o]; }); };
    for (const [d, id, , ex, ey] of arc.ends) { const q = crooked(arc.x, arc.y, ex, ey, 17); p.line(q, id < 0 ? .7 : 1.1, GOLD, { z: 5 }); const [bx, by] = q[floor(q.length * (.3 + Math.random() * .5))], a = Math.atan2(ey - arc.y, ex - arc.x) + wild() * 2; p.line(crooked(bx, by, bx + cos(a) * d * .34, by + sin(a) * d * .34, 10), .5, GOLD, { z: 5 }); if (id >= 0) p.light(ex, ey, 6, 46, [1, .55, .2], .8 * arc.v); }
    p.light(arc.x, arc.y, 8, 110, [1, .46, .12], .7 * arc.v); drop(arc.scene); arc.scene = seal(p);
  }
  arc.scene.plan.lines.forEach((l, i) => warm(arc.scene, i, arc.v * (i % 2 ? .9 : 2.4))); return [arc.scene];
}
let shown = null, showing = 0;
function display(el, a) { const lcd = el.querySelector('.lcd.show'); if (!a) return; lcd.querySelector('img').src = a.dataset.pic; lcd.querySelector('h2').textContent = a.querySelector('b').textContent; lcd.querySelector('p').textContent = a.dataset.line + (a.dataset.made ? ` Made with ${a.dataset.made}.` : ''); }
function show(a, byHand) {               // the display on Work shows the chip you point at; left alone, it goes through all of them
  const lcd = now?.el.querySelector('.lcd.show'); if (!lcd || !a || shown === a || ride) return; const s = now.board?.scene; now.el.querySelectorAll('.ic.on').forEach(q => q.classList.remove('on')); shown = a; a.classList.add('on'); now.board && (now.board.photo = null); showing = clock + (byHand ? 8 : 3.4);
  display(now.el, a); const net = s?.plan.nets.find(q => q.a === a); if (net && !byHand) net.s.ids.forEach((id, i) => pulse(s, id, 0, 1500, 1.1, i * .04));
}
let hot = null;
function hover(a) {                      // the copper of the link you point at glows
  if (a === hot) return; const s = now?.board?.scene; if (s) for (const [n, v] of [[hot, 0], [a, .34]]) { const net = n && s.plan.nets.find(q => q.a === n && q.s); if (net) net.s.ids.forEach((id, i) => { warm(s, id, v); if (v) pulse(s, id, net.end ? s.plan.lines[id].len : 0, net.end ? -1300 : 1300, 1.2, i * .03); }); }
  hot = a; if (a?.matches('.chips .ic')) show(a, true); if (a && keyOf(a.href)) { const k = keyOf(a.href); setTimeout(() => { if (hot === a) load(k).then(p => { if (hot === a && ready && !ride) setTimeout(() => { if (hot === a && !ride) photo(p); }, 60); }).catch(() => {}); }, 80); }
}

/* ---------- 13. Hands: pointer, wheel, fingers, keys ---------- */
const scrolls = (el, d) => d > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1.5 : el.scrollTop > 0;
const pan = { to: null, v: 0 }; let pull = 0, pulled = 0, held = 0;
function onward(d) { const to = d > 0 ? nextOf(at) : been.at(-2) || at !== 'home' && lastOf(at); if (to) go(to, null, d < 0); }   // the wheel goes on around the board, or back the way you came
addEventListener('pointermove', e => {
  if (!open || e.pointerType === 'touch') return; const was = mouse.on ? [mouse.x, mouse.y] : null; mouse.on = true; mouse.x = e.clientX; mouse.y = e.clientY; if (was && !ride) touchLines(...was, mouse.x, mouse.y); hover(e.target.closest?.('.page a[href]') || null); wake();
});
document.addEventListener('pointerleave', () => { mouse.on = false; hover(null); });
addEventListener('wheel', e => {
  if (!open || e.ctrlKey || e.target.closest?.('dialog,select')) return; const d = clamp(e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 300 : 1), -260, 260), t = performance.now(); wake(); if (!d) return;
  if (ride) { e.preventDefault(); if (t - held < 260) { held = t; return; } ride.way = sign(d); ride.pace = min(2.4, ride.pace + abs(d) * .004); return; }
  if (!now) return; const inner = e.target.closest?.('.glass') || now.el.querySelector('.glass'); if (inner && scrolls(inner, d)) { held = t; if (!inner.contains(e.target)) { e.preventDefault(); inner.scrollTop += d; } return; }
  e.preventDefault(); if (scrolls(now.el, d)) { held = t; pan.to = clamp((pan.to ?? now.el.scrollTop) + d, 0, now.el.scrollHeight - now.el.clientHeight); return; }
  if (t - held < 340) { held = t; return; } if (t - pulled > 500 || d * pull < 0) pull = 0; pulled = t; pull += d; if (abs(pull) > 210) { held = t; onward(pull); pull = 0; }   // the rest of a long scroll does not start a ride
}, { passive: false });
let finger = null;
addEventListener('touchstart', e => { if (!open || e.touches.length > 1) return; const t = e.touches[0]; pan.v = 0; pan.to = null; finger = { x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, t: e.timeStamp, v: 0, way: null, over: 0, inner: e.target.closest?.('.glass') }; mouse.on = true; mouse.x = t.clientX; mouse.y = t.clientY; const a = e.target.closest?.('.page a[href]'); if (a) hover(a); wake(); }, { passive: true });
addEventListener('touchmove', e => {
  if (!open || !finger || e.target.closest?.('dialog,input,select')) return; const t = e.touches[0], f = finger, dy = f.y - t.clientY; mouse.x = t.clientX; mouse.y = t.clientY; if (now && !ride) touchLines(f.x, f.y, t.clientX, t.clientY);
  if (!f.way) { if (hypot(t.clientX - f.x0, t.clientY - f.y0) < 7) return; f.way = f.inner && scrolls(f.inner, f.y0 - t.clientY) ? 'inner' : abs(t.clientX - f.x0) > abs(t.clientY - f.y0) * 1.3 ? 'side' : 'page'; f.edge = !!now && !scrolls(now.el, f.y0 - t.clientY); hover(null); }   // edge: the page was at its end already, so this swipe means the next one
  f.x = t.clientX; f.y = t.clientY; if (f.way === 'inner') return; if (e.cancelable) e.preventDefault(); if (f.way === 'side' || !now) return; f.v = mix(f.v, dy / max(6, e.timeStamp - f.t), .5); f.t = e.timeStamp; if (scrolls(now.el, dy)) now.el.scrollTop += dy; else f.over += dy; wake();
}, { passive: false });
const lift = e => { const f = finger; finger = null; if (!open || !f) return; if (ride) { if (f.way) ride.way = f.y0 > f.y ? 1 : -1; return; } if (f.way) { swiped = performance.now(); if (f.way === 'page' && now) { if (f.edge && abs(f.over) > 64) onward(f.over); else pan.v = e.timeStamp - f.t < 60 ? f.v : 0; } } setTimeout(() => { mouse.on = false; }, 900); };
let swiped = 0; addEventListener('touchend', lift); addEventListener('touchcancel', lift);
function glide(dt) {                     // the page moves together with the board under it, in the same frame
  if (!now) return; const el = now.el; box.classList.toggle('moved', el.scrollTop > 6); if (pan.to !== null) { const d = pan.to - el.scrollTop, n = d * (1 - exp(-dt * 13)); if (abs(d) < 1) { el.scrollTop = pan.to; pan.to = null; } else el.scrollTop += abs(n) < 1 ? sign(d) : n; } else if (abs(pan.v) > .02) { const n = el.scrollTop + pan.v * dt * 1000; el.scrollTop = n; pan.v *= exp(-dt * 2.6); if (n <= 0 || n >= el.scrollHeight - el.clientHeight) pan.v = 0; }
}
addEventListener('click', e => {
  if (!open || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !e.target.closest) return; const a = e.target.closest('a[href]'); if (ride) { ride.pace = 4; if (a) e.preventDefault(); return; }
  if (performance.now() - swiped < 350 && !a?.target) { e.preventDefault(); return; }
  if (a) { const key = !a.target && keyOf(a.href); if (e.target.closest('.key,.pin')) tick_(); if (!key) return; e.preventDefault(); keys = !e.detail; go(key, a); } else if (e.target.closest('button')) tick_(); else if (!e.target.closest('dialog,.glass,input,select,label,header') && getSelection().isCollapsed) spark(e.clientX, e.clientY);
});
addEventListener('pointerdown', () => { if (open) hear(); }, true);
document.addEventListener('keydown', e => {
  if (!open) return; e.stopPropagation();   // the shortcuts of the normal look listen further out and must not hear this
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; wake();
  if (ride) { if (/^(Escape|Enter| )$/.test(e.key)) { e.preventDefault(); ride.pace = 4; } else if (/^Arrow(Up|Left)$|^PageUp$/.test(e.key)) ride.way = -1; else if (/^Arrow(Down|Right)$|^PageDown$/.test(e.key)) ride.way = 1; return; }
  const d = { ArrowDown: 70, ArrowUp: -70, PageDown: H * .8, PageUp: -H * .8, ' ': e.shiftKey ? -H * .8 : H * .8, ArrowRight: 1e4, ArrowLeft: -1e4 }[e.key]; if (!d || !now || e.key === ' ' && e.target.closest('a,button')) return; keys = true;
  const inner = now.el.querySelector('.glass'); if (abs(d) < 9999) { if (inner && scrolls(inner, d)) { e.preventDefault(); inner.scrollBy({ top: d, behavior: 'smooth' }); return; } if (scrolls(now.el, d)) { e.preventDefault(); pan.to = clamp((pan.to ?? now.el.scrollTop) + d, 0, now.el.scrollHeight - now.el.clientHeight); return; } }
  e.preventDefault(); if (!e.repeat) onward(d);
});
addEventListener('popstate', () => { if (!open) return; const key = keyOf(location.href); if (!key || key === at) return; if (ride) { const R = ride; land(R, key); return; } go(key, null, been.at(-2) === key); });

/* ---------- 14. Sound ---------- */
// The traces are tuned like strings, every letter of an address is sent as seven tones the way old modems did it, and the road hums.
let audio = null, loud = true; try { loud = localStorage.getItem('board-sound') !== 'off'; } catch {}
function hear() {                        // browsers allow sound only after a click; js/look.js opens it with the press on the chip
  $('sound')?.setAttribute('aria-pressed', loud); if (!loud || !open || !window.look.heard && !navigator.userActivation?.isActive) { if (!loud) audio?.ctx.suspend(); return; }
  if (!audio) try {
    const ctx = window.look.sound(), out = ctx.createGain(), limit = ctx.createDynamicsCompressor(); out.gain.value = .9; out.connect(limit).connect(ctx.destination);
    const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), b = buf.getChannelData(0); for (let i = 0; i < n; i++) b[i] = Math.random() * 2 - 1; const air = ctx.createBufferSource(), band = ctx.createBiquadFilter(), wind = ctx.createGain(); air.buffer = buf; air.loop = true; band.type = 'bandpass'; band.Q.value = .8; wind.gain.value = 0; air.connect(band).connect(wind).connect(out); air.start();
    const low = ctx.createBiquadFilter(), hum = ctx.createGain(); low.type = 'lowpass'; low.Q.value = 3; hum.gain.value = 0; low.connect(hum).connect(out); const motor = [1, 1.006, 2.01].map(k => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.connect(low); o.start(); return [o, k]; }); audio = { ctx, out, buf, band, wind, low, hum, motor, busy: 0 };
  } catch { loud = false; return; }
  audio.busy = max(audio.busy, audio.ctx.currentTime); if (audio.ctx.state !== 'running') audio.ctx.resume().catch(() => {});
}
function rest(after = 0) { if (audio && !ride && audio.ctx.state === 'running' && audio.busy + after < audio.ctx.currentTime) audio.ctx.suspend(); }   // nothing to hear: let the computer sleep
function soon(play) {                    // right now, or as soon as the browser has woken the speakers
  if (!loud || !open) return; if (sounding()) return play(); if (!window.look.heard && !navigator.userActivation?.hasBeenActive) return; hear(); const t = performance.now(); audio?.ctx.resume().then(() => { if (sounding() && performance.now() - t < 500) play(); }).catch(() => {});
}
function note(f, t, long, gain, type = 'triangle') { const { ctx, out } = audio, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .004); g.gain.exponentialRampToValueAtTime(.0004, t + long); o.connect(g).connect(out); o.start(t); o.stop(t + long + .02); audio.busy = max(audio.busy, t + long); }
const pitchOf = i => 146.83 * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12 + floor(i / 5) % 4);
const sounding = () => loud && open && audio && audio.ctx.state === 'running';
function pluck(id, wait = 0) { soon(() => { const t = audio.ctx.currentTime + wait, f = pitchOf(id % 20); note(f, t, .7, .055); note(f * 2.003, t, .28, .022, 'sine'); }); }
function zap() {                         // the crack of the spark
  soon(() => { const { ctx, out, buf } = audio, t = ctx.currentTime, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = buf; f.type = 'bandpass'; f.Q.value = .9; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(900, t + .22); g.gain.setValueAtTime(.26, t); for (let i = 1; i < 8; i++) g.gain.setValueAtTime((.05 + Math.random() * .2) * (1 - i / 9), t + i * .03); g.gain.linearRampToValueAtTime(0, t + .27); n.connect(f).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + .28); note(61, t, .24, .13, 'sawtooth'); });
}
function chirp(c) { if (!sounding()) return; const t = audio.ctx.currentTime; for (let i = 0; i < 7; i++) { const { ctx, out } = audio, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = c >> 6 - i & 1 ? 1270 : 1070; g.gain.setValueAtTime(.016, t + i * .011); g.gain.setValueAtTime(0, t + i * .011 + .010); o.connect(g).connect(out); o.start(t + i * .011); o.stop(t + i * .011 + .012); } }   // Bell 103: 1270 Hz is a one, 1070 Hz a zero
function chord() { soon(() => { const t = audio.ctx.currentTime; [0, 2, 3, 5, 7, 10].forEach((n, i) => { note(pitchOf(n), t + .1 + i * .055, 1.3, .04); note(pitchOf(n) * 2, t + .1 + i * .055, .8, .013, 'sine'); }); note(55, t + .05, .5, .18, 'sine'); }); }
function tick_() { soon(() => { const t = audio.ctx.currentTime; note(1900, t, .03, .05, 'square'); note(240, t, .06, .1, 'sine'); }); }
function drone() {                       // called every frame of a ride
  if (!audio) return; const t = audio.ctx.currentTime, on = ride && loud, u = on ? ride.t : 0, v = on ? (u < T1 ? ease(0, T1, u) : 1 - ease(T1 + T2 * .7, T1 + T2, u)) * min(1.6, ride.pace) : 0, bend = on ? 1 + .06 * sin(u * 9) : 1;
  audio.wind.gain.setTargetAtTime(v * .075, t, .08); audio.band.frequency.setTargetAtTime(300 + v * 1500, t, .1); audio.hum.gain.setTargetAtTime(v * .05, t, .08); audio.low.frequency.setTargetAtTime(120 + v * 700, t, .1); for (const [o, k] of audio.motor) o.frequency.setTargetAtTime((44 + v * 66) * k * bend, t, .09); if (v > 0) audio.busy = t + .6;
}
function sound() { loud = !loud; try { localStorage.setItem('board-sound', loud ? 'on' : 'off'); } catch {} hear(); if (loud) pluck(7); }

/* ---------- 15. The colours a board comes in. Every board house offers about these seven. ---------- */
const MASKS = { black: ['#141817', '#f1f2ec'], green: ['#0c4a2c', '#f4f6ee'], purple: ['#35195c', '#f6f2fa'], blue: ['#0d2f6e', '#f0f4fb'], red: ['#7a1019', '#fbf2ee'], yellow: ['#d6a516', '#17140a'], white: ['#e4e6e1', '#15181a'] };
const linear = c => c.match(/[0-9a-f]{2}/gi).map(v => (parseInt(v, 16) / 255) ** 2.2);
const mood = { room: .42, sun: 1.15, day: 0, paint: linear('#141817'), fog: linear('#050606') }; let mask = 'black', from = null, turned = 0; try { mask = MASKS[localStorage.getItem('board-mask')] ? localStorage.getItem('board-mask') : 'black'; } catch {}
function wear(name, now_ = true) {       // paints the board
  mask = name; const [paint, silk] = MASKS[name], pale = name === 'white' || name === 'yellow', to = { room: name === 'white' ? .70 : name === 'yellow' ? .58 : .42, sun: name === 'white' ? .40 : name === 'yellow' ? .72 : 1.15, day: name === 'yellow' ? 2 : pale ? 1 : 0, paint: linear(paint), fog: linear(paint).map(v => v * (name === 'white' ? .75 : name === 'black' ? .22 : .10)) };
  if (now_) Object.assign(mood, to); else { from = { ...mood }; turned = clock; mood.to = to; } box.style.setProperty('--silk', silk); box.style.setProperty('--mask', paint); box.dataset.mask = name; box.classList.toggle('pale', pale); if (open) root.style.setProperty('background', paint, 'important');
  const b = $('tone'); if (b) { b.title = `Board colour: ${name}`; b.setAttribute('aria-label', b.title); } for (const p of pages.values()) if (p.board) p.board.photo = null;
}
function drift() { if (!mood.to) return; const k = ease(0, .5, clock - turned); mood.room = mix(from.room, mood.to.room, k); mood.sun = mix(from.sun, mood.to.sun, k); mood.day = mix(from.day, mood.to.day, k); mood.paint = from.paint.map((v, i) => mix(v, mood.to.paint[i], k)); mood.fog = from.fog.map((v, i) => mix(v, mood.to.fog[i], k)); if (k >= 1) mood.to = null; }
function nextMask() { const all = Object.keys(MASKS), n = all[(all.indexOf(mask) + 1) % all.length]; wear(n, false); try { localStorage.setItem('board-mask', n); } catch {} wake(); }

/* ---------- 16. On and off. js/look.js calls these. ---------- */
const icon = (id, title, inside, press) => { const b = make('button', { id, type: 'button', className: 'icon', title, onclick: press }); b.setAttribute('aria-label', title); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>`; return b; };
let made = null;
async function setUp() {
  const f = new FontFace('Senvor Silk', await window.look.get('assets/fonts/silk.woff2', 'arrayBuffer')); await f.load(); document.fonts.add(f);
  bar.append(h('nav', { 'aria-label': 'Main' }, [['home', 'Home'], ['work', 'Work'], ['about', 'About'], ['contact', 'Contact']].map(([k, t]) => h('a', { href: HOME + PART[k] }, t))),
    h('div', { id: 'tools' }, icon('sound', 'Sound', '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z"/><path class="on" d="M15.4 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="off" d="M16 9.7l4.6 4.6M20.6 9.7L16 14.3"/>', sound), icon('tone', 'Board colour', '<circle class="paint" cx="12" cy="12" r="7.5"/>', nextMask),
      icon('look-other', 'Switch to the bottomless look', '<path d="M12 2.8c3.2 3.7 6.6 7.6 6.6 11.4a6.6 6.6 0 0 1-13.2 0c0-3.8 3.4-7.7 6.6-11.4z"/>', e => window.look.open(e.currentTarget, 'deep')), icon('look-back', 'Back to the normal look', '<rect class="full" x="7" y="7" width="10" height="10" rx="1.5"/><path d="M9.5 7V3.5M14.5 7V3.5M9.5 20.5V17M14.5 20.5V17M7 9.5H3.5M7 14.5H3.5M20.5 9.5H17M20.5 14.5H17"/>', e => window.look.close(e.currentTarget))));
  box.append(canvas, bar, main, h('aside', { id: 'hud', hidden: true }, h('p', { id: 'sent' }), h('p', { id: 'bits' }), h('p', { id: 'fact' }))); document.body.append(box); wear(mask); $('sound').setAttribute('aria-pressed', loud);
  let later = 0; addEventListener('resize', () => { clearTimeout(later); later = setTimeout(() => open && reset(), 90); }); main.addEventListener('load', e => { const el = e.target.tagName === 'IMG' && !e.target.closest('.show') && e.target.closest('.page'); if (el) for (const p of pages.values()) if (p.el === el) { clearTimeout(p.soon); p.soon = setTimeout(() => fresh(p), 120); } }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) audio?.ctx.suspend(); else if (open) wake(); }); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = 0; }); canvas.addEventListener('webglcontextrestored', () => { plane = null; tex.named = false; for (const p of pages.values()) p.board = null; light().then(reset); });
}
function reset() {
  W = box.clientWidth; H = box.clientHeight; DIST = max(1300, W * .95); dpr = clamp(devicePixelRatio || 1, 1, W * H > 9e5 ? 1.5 : 2); top = bar.offsetHeight; if (!ready) { if (now && (dead || flatEl)) plain(now); return; }
  canvas.width = round(W * dpr * wide); canvas.height = round(H * dpr * wide); if (now) boardOf(now); wake();
}
let asleep = true, last = 0, silent = false, busy = 0, frames = 0, easy = 0, tries = 0;
function sharp(v) { wide = v; canvas.width = round(W * dpr * wide); canvas.height = round(H * dpr * wide); frame(0); }
function step(dt) { if (now && at === 'work' && !hot && clock > showing && now.el.querySelector('.lcd.show').offsetWidth) { const all = [...now.el.querySelectorAll('.chips .ic')]; show(all[(all.indexOf(shown) + 1) % all.length]); } move(dt); glide(dt); drift(); if (audio) { drone(); rest(2); } frame(dt); }
function tick(t) {
  if (!open || silent || document.hidden || still.matches && !ride && clock - born > 2 && !mood.to && pan.to === null) { asleep = true; if (still.matches && open) frame(.016); return; } requestAnimationFrame(tick); const real = (t - last) / 1000 || .016; last = t; step(clamp(real, .001, .05));
  if (real > .6) return; busy += real; if (++frames < 14) return; const each = busy / frames; busy = frames = 0; if (!ready) return;   // slow machine? draw fewer pixels. Fast again? Try more, twice
  if (each > .034) { easy = 0; if (wide > .45) sharp(max(.42, wide * .75)); else if (ride && each > .11 && ++slow > 1) try { sessionStorage.setItem('board-slow', 2); } catch {} } else if (each < .0175 && wide < 1 && !ride && tries < 2 && ++easy > 8) { easy = 0; tries++; sharp(min(1, wide / .75)); }
}
let pouring = false, dead = false;       // pouring: the new look still runs over the old one. dead: no WebGL here
function wake() { if (asleep && open && !silent && ready && !pouring) { asleep = false; last = performance.now(); busy = frames = 0; requestAnimationFrame(tick); } }
window.board = {
  async prepare(key) { await (made ??= setUp().catch(e => { made = null; throw e; })); try { await load(key); } catch { key = 'home'; await load(key); } return key; },
  show(key) { open = pouring = true; box.hidden = false; box.classList.toggle('bare', !dead && !still.matches); landings = 0; been.length = 0; mouse.on = false; history.scrollRestoration = 'manual'; wear(mask); reset(); settle(key); born = clock; },
  async begin() {
    pouring = false; const slowly = setTimeout(() => { if (open && !ready && now) plain(now); }, 700); hear();   // the flat drawing helps out while the graphics card is still busy
    try { await this.lights(); } catch (e) { console.error(e); } clearTimeout(slowly); if (!open) return; box.classList.remove('bare'); if (!ready) { dead = true; $('sound').hidden = true; box.classList.add('flat'); if (now) plain(now); return; }
    const late = !!flatEl; flatEl?.remove(); flatEl = null; reset(); born = late ? -99 : clock; wake(); const key = at; setTimeout(() => { if (at === key && scene_()) { wave(scene_()); chord(); } setTimeout(rest, 2500); }, late ? 100 : 1250);
  },
  lights: () => lighting ??= (gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' })) ? light() : Promise.resolve(),
  hide() { open = false; box.classList.remove('bare'); if (arc) { drop(arc.scene); arc = null; } if (ride) { const R = ride; ride = null; drop(R.extra); drop(R.street); } audio?.ctx.suspend(); box.hidden = true; root.style.removeProperty('background'); },
  key: () => at || ride && ride.to, address: key => HOME + (PART[key] ?? `projects/${key}/`) + (paths || key in PART ? '' : 'index.html'),
  // for trying things out in the console
  reborn() { born = clock; }, pages, step, mouse, touch: touchLines, go, plot, start, wear, load, get ride() { return ride; }, get scene() { return now?.board?.scene; }, get ready() { return ready > 0; }, get page() { return at; }, get info() { return { wide, slow, at, ride: ride && [ride.from, ride.to, round(ride.t * 100) / 100, ride.way], clock }; }, spark, hush(v = true) { silent = v; if (!v) { asleep = true; wake(); } }, T: [T1, T2]
};

/* ---------- 17. What the graphics card does ---------- */
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec4 F[12];
#define VP mat4(F[0], F[1], F[2], F[3])
#define EYE F[4].xyz
#define LAMP F[5]      // where it hangs, how strong
#define BOLT F[6]      // the pulse you ride: where, how strong
#define ROOM F[7].x    // light from everywhere
#define SHINE F[7].y
#define DAY min(F[7].z, 1.)   // 1: a pale board, 2: a yellow one
#define COPPER (mix(vec3(1., .70, .30), vec3(.66, .27, .045), DAY) * (1. - .62 * max(F[7].z - 1., 0.)))
#define T F[7].w
#define PAINT F[8].rgb // the solder mask
#define SPREAD F[8].w  // how far a glowing line reaches
#define FOG F[9]
#define SIZE F[10].xy
#define GROW F[10].z   // px of copper laid since the page opened
#define PRINT F[10].w  // 1: the text of the page is drawn here, not by the browser
#define HOLE F[11]
`;
const LIGHT = `
out vec4 o;
float hash(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec3 seen(vec3 c, vec3 p){                    // fog, and back to what a screen wants
  float d = length(p - EYE); c = mix(FOG.rgb + vec3(.115, .046, .012) * exp(-max(p.z - EYE.z, 0.) / d * 8.) * BOLT.w, c, exp(-d * d * FOG.w * FOG.w)); return pow(max(c, 0.), vec3(1. / 2.2));
}
float studio(vec3 r){                         // what shiny things mirror: a soft sky and a strip light
  return mix(.03, .40, smoothstep(-.3, 1., r.z)) + 1.05 * smoothstep(.13, .02, abs(dot(r.xy, vec2(.55, .83)) + .30)) * smoothstep(.0, .5, r.z);
}
vec3 shade(vec3 p, vec3 n, vec3 base, float metal, float gloss){
  vec3 v = normalize(EYE - p), r = reflect(-v, n), l = LAMP.xyz - p, b = vec3(0., 0., 1.); float dl = length(l), hot = 0., pb = 0.; l /= dl;
  if(BOLT.w > 0.){ b = BOLT.xyz - p; float db = length(b); b /= max(db, 1e-3); hot = BOLT.w / (1. + db * db / 5200.); pb = pow(max(dot(r, b), 0.), gloss * .5 + 3.) * hot; }
  float fall = LAMP.w / (1. + dl * dl / 640000.), edge = pow(1. - max(dot(n, v), 0.), 5.), sky = studio(r) * SHINE, satin = mix(.10, .55, step(30., gloss));
  float ps = pow(max(dot(r, l), 0.), gloss) * (.3 + gloss * .03) * fall;
  vec3 fire = vec3(1., .56, .20);
  vec3 dull = base * (ROOM * (.55 + .45 * n.z) + max(dot(n, l), 0.) * fall + fire * (max(dot(n, b), 0.) * .8 + .2) * hot) + (ps * satin * SHINE + sky * (.010 + .06 * satin + .5 * edge)) + fire * pb * .35 + vec3(.62, .25, .07) * exp(-abs(r.z - .05) * 5.) * min(BOLT.w, 1.) * (.03 + .4 * edge);
  vec3 dusk = vec3(.62, .25, .07) * exp(-abs(r.z - .05) * 5.) * min(BOLT.w, 1.);
  vec3 bright = base * (dusk + sky * 1.25 + ps * 1.5 * SHINE + ROOM * .22 + max(dot(n, l), 0.) * fall * .25) + fire * (base * .7 + .3) * (pb * 1.7 + hot * .25);
  return mix(dull, bright, metal);
}
`;
const FLAT = `
layout(location = 0) in vec2 q; out vec3 P;
void main(){ vec2 m = BOLT.w > 0. ? vec2(5200.) : vec2(60.); vec2 c = BOLT.w > 0. ? EYE.xy : SIZE * .5, h = BOLT.w > 0. ? m : SIZE * .5 + m; P = vec3(c + q * h, 0.); gl_Position = VP * vec4(P, 1.); }
`;
const PLANE = `
in vec3 P; uniform sampler2D uPhoto;
void main(){
  if(HOLE.z > 0. && length(P.xy - HOLE.xy) < HOLE.z) discard;
  vec2 w = fwidth(P.xy); float far = max(w.x, w.y), near = smoothstep(.95, .3, far) * (BOLT.w > 0. ? .3 : 1.);   // glass cloth under the paint, when you are close
  vec3 n = normalize(vec3(cos(P.x * .9) * sin(P.y * .9) * near, sin(P.x * .9) * cos(P.y * .9) * near, 26.));
  vec3 c = shade(P, n, PAINT, 0., 22.);
  if(PRINT > 0.){ vec2 u = P.xy / SIZE; if(all(greaterThan(u, vec2(0.))) && all(lessThan(u, vec2(1.)))){ vec4 t = texture(uPhoto, u); c = mix(c, pow(t.rgb / max(t.a, 1e-3), vec3(2.2)) * (ROOM * 1.5 + .25 + BOLT.w * .5 / (1. + dot(P - BOLT.xyz, P - BOLT.xyz) / 9000.)), t.a * PRINT); } }
  o = vec4(seen(c, P), 1.);
}
`;
const SKYV = `
layout(location = 0) in vec2 q; out vec3 D;
void main(){ mat4 m = inverse(VP); vec4 a = m * vec4(q, 0., 1.), b = m * vec4(q, .9, 1.); D = b.xyz / b.w - a.xyz / a.w; gl_Position = vec4(q, .9999, 1.); }
`;
const SKYF = `
in vec3 D; void main(){
  vec3 d = normalize(D), c = FOG.rgb + vec3(.115, .046, .012) * exp(-max(d.z, 0.) * 8.) * BOLT.w;
  if(d.z > .05){ vec2 p = d.xy / d.z * 7., i = floor(p), f = fract(p) - .5 - (vec2(hash(i + 3.), hash(i + 9.)) - .5) * .7; float h = hash(i); if(h > .55) c += mix(vec3(1., .55, .2), h > .9 ? vec3(.3, 1., .5) : vec3(.55, .7, 1.), step(.75, h)) * exp(-dot(f, f) * 420.) * smoothstep(.05, .4, d.z) * .8 * BOLT.w; }   // another board hangs above this one, with its own lights
  o = vec4(pow(c, vec3(1. / 2.2)), 1.);
}
`;
const SEGV = `
layout(location = 0) in vec2 q; layout(location = 1) in vec4 a; layout(location = 2) in vec4 b; layout(location = 3) in vec4 c; layout(location = 4) in vec2 e;
uniform sampler2D uLines; out vec3 P; flat out vec4 A, B, C; flat out float born; flat out vec4 K0, K1, K2, K3, K4; flat out float level;
void main(){
  vec2 p1 = a.zw, p2 = b.xy, d = p2 - p1; float l = max(length(d), 1e-4); d /= l; vec2 n = vec2(-d.y, d.x);
  K0 = K1 = K2 = K3 = K4 = vec4(0.); level = 0.; float hot = 0.;
  if(c.z >= 0.){ int i = int(c.z); level = texelFetch(uLines, ivec2(0, i), 0).x; K0 = texelFetch(uLines, ivec2(1, i), 0); K1 = texelFetch(uLines, ivec2(2, i), 0); K2 = texelFetch(uLines, ivec2(3, i), 0); K3 = texelFetch(uLines, ivec2(4, i), 0); K4 = texelFetch(uLines, ivec2(5, i), 0); hot = 1.; }
  float m = c.x + (c.w < .5 ? 3. : c.w < 1.5 ? mix(1., SPREAD, hot) : 1.);
  P = vec3(mix(p1, p2, q.x * .5 + .5) + d * q.x * m + n * q.y * m, e.x); A = a; B = b; C = c; born = e.y; gl_Position = VP * vec4(P, 1.);
}
`;
const SEGF = `
in vec3 P; uniform float uMsg[36]; flat in vec4 A, B, C; flat in float born; flat in vec4 K0, K1, K2, K3, K4; flat in float level;
float comet(vec4 k, float s){ if(k.w <= 0.) return 0.; float v = abs(k.z), h = v * (T - k.y), x = (s - k.x) * sign(k.z); if(x < -4. || h < 0.) return 0.; float b = h - x; return k.w * (b > 0. ? exp(-b / (v * .085 + 10.)) : exp(b * .22)); }
void main(){
  vec2 p = P.xy, p1 = A.zw, p2 = B.xy; if(HOLE.z > 0. && length(p - HOLE.xy) < HOLE.z) discard;
  if(A.xy != A.zw && dot(p - p1, normalize(p1 - A.xy) + normalize(p2 - p1)) < 0.) discard;   // at a corner every piece draws its own side
  if(B.xy != B.zw && dot(p - p2, normalize(p2 - p1) + normalize(B.zw - p2)) >= 0.) discard;
  vec2 ba = p2 - p1, pa = p - p1; float l = length(ba), t = clamp(dot(pa, ba) / (l * l), 0., 1.); vec2 g = pa - ba * t; float r = length(g), s = C.y + t * l, hw = C.x; g = r > 1e-4 ? g / r : vec2(0.);
  if(s > GROW - born) discard;
  float w = max(length(vec2(dot(g, dFdx(p)), dot(g, dFdy(p)))), 1e-3), a = clamp((hw - r) / w + .5, 0., 1.) - clamp((-hw - r) / w + .5, 0., 1.);
  if(C.w < .5){                               // copper under the paint: only its edges catch the light
    float x = (r - hw) / 1.1, slope = exp(-x * x) * .62; vec3 n = normalize(vec3(g * slope, 1.)); float k = clamp((hw + 2.6 - r) / 1.4, 0., 1.); if(k <= 0.) discard;
    o = vec4(seen(shade(P, n, PAINT * mix(1., 1.35, smoothstep(.8, -.8, r - hw)) + .0012, 0., 26.), P), 1.) * k; return;
  }
  if(C.w > 1.5){ if(a <= 0.) discard; o = vec4(seen(vec3(.86, .87, .83) * mix(1., .02, DAY) * (ROOM + LAMP.w * .5 + .12), P), 1.) * a; return; }
  float e = clamp(r / hw, 0., 1.), k = level; if(C.z >= 0.) k += comet(K0, s) + comet(K1, s) + comet(K2, s) + comet(K3, s) + comet(K4, s);
  if(uMsg[1] > 0. && C.z >= uMsg[0] && C.z < uMsg[0] + 7.){   // the letters of the address: a lit piece is a one
    float row = (s - uMsg[2]) / uMsg[3]; int i = int(floor(row)); if(row >= 0. && i < int(uMsg[1])){ float x = fract(row) * uMsg[3]; int bit = (int(uMsg[4 + i]) >> (6 - int(C.z - uMsg[0]))) & 1; if(bit == 1) k += 1.1 * smoothstep(0., 6., x) * smoothstep(52., 44., x); }
  }
  vec3 c = shade(P, normalize(vec3(g * pow(e, 3.) * .85, 1.)), COPPER, 1., 34.), hot = vec3(0.); float stain = 0.;
  if(k > .003){ float core = smoothstep(1., .35, e), halo = exp(-max(r - hw * .4, 0.) * 6.2 / SPREAD); hot = (vec3(1., .36, .06) * halo * halo * .55 + mix(vec3(1., .50, .12), vec3(1., .93, .80), clamp(k * .75, 0., 1.)) * core * a * 1.5) * k; hot = pow(hot, vec3(1. / 2.2)) * smoothstep(1., .72, r / (hw + SPREAD)); stain = DAY * clamp(k * (halo * halo * .42 + core * a), 0., 1.) * smoothstep(1., .72, r / (hw + SPREAD)); }
  float thin = exp(-length(P - EYE) * FOG.w * .7); o = vec4(seen(c, P) * a + hot * thin * (1. - DAY), a); stain *= thin; o = o * (1. - stain) + vec4(1., .34, .02, 1.) * stain;   // on a pale board a pulse is a colour, not a light
}
`;
const DOTV = `
layout(location = 0) in vec2 q; layout(location = 1) in vec4 a; layout(location = 2) in vec4 b; layout(location = 3) in vec4 c;
uniform sampler2D uLines; out vec3 P; out vec2 U; flat out vec4 A, B; flat out float level;
void main(){ vec2 m = q * (a.zw + 1.5), r = vec2(m.x * c.z - m.y * c.w, m.x * c.w + m.y * c.z); U = m; A = a; B = b; P = vec3(a.xy + r, c.x + .1); level = b.w >= 0. ? texelFetch(uLines, ivec2(0, int(b.w)), 0).x : 0.; gl_Position = VP * vec4(P, 1.); if(c.y > GROW - (c.x > 1. ? 800. : 0.)) gl_Position = vec4(2., 2., 2., 1.); }
`;
const DOTF = `
in vec3 P; in vec2 U; flat in vec4 A, B; flat in float level;
void main(){
  if(HOLE.z > 0. && length(P.xy - HOLE.xy) < HOLE.z) discard;
  vec2 q = abs(U) - A.zw + B.x; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - B.x, w = max(length(fwidth(U)) * .7, 1e-3), a = clamp(.5 - d / w, 0., 1.); if(a <= 0.) discard;
  float r = length(U), in_ = B.y > 0. ? clamp((B.y - r) / w + .5, 0., 1.) : 0.; vec2 g = normalize(U + 1e-4);
  if(B.z > 1.5 && B.z < 2.5){ o = vec4(seen(vec3(.86, .87, .83) * mix(1., .02, DAY) * (ROOM + LAMP.w * .5 + .12), P), 1.) * a * (1. - in_); return; }
  if(B.z > 2.5 && B.z < 3.5){ o = vec4(seen(vec3(.004), P), 1.) * a; return; }
  float rim = smoothstep(-1.6, 0., d) - (B.y > 0. ? smoothstep(1.8, 0., r - B.y) : 0.);
  vec3 c = shade(P, normalize(vec3(g * rim * .7, 1.)), B.z > 3.5 ? vec3(.80, .82, .84) : COPPER, 1., 30.) + vec3(1., .55, .2) * level * .5;
  o = vec4(mix(seen(c, P), seen(vec3(.006, .005, .004), P), in_), 1.) * a;
}
`;
const SOLIDV = `
layout(location = 0) in vec3 aC; layout(location = 1) in vec3 aM; layout(location = 2) in vec3 aN; layout(location = 3) in vec4 a; layout(location = 4) in vec4 b; layout(location = 5) in vec4 c; layout(location = 6) in vec4 e;
uniform sampler2D uLines; out vec3 P, N, Q; flat out vec4 B, E; flat out vec3 X; flat out float level;
void main(){
  Q = aC * b.xyz - aM * min(a.w, min(b.x, b.y) * .9); float t = clamp((GROW - e.y) / 900., 0., 1.), fall = (1. - t) * (1. - t) * 260.;
  mat2 R = mat2(c.x, c.y, -c.y, c.x); P = vec3(a.xy + R * Q.xy, a.z + Q.z + fall); N = vec3(R * aN.xy, aN.z); B = b; E = e; X = vec3(c.w, a.xy); level = c.z >= 0. ? texelFetch(uLines, ivec2(0, int(c.z)), 0).x : 0.;
  gl_Position = t <= 0. ? vec4(2., 2., 2., 1.) : VP * vec4(P, 1.);
}
`;
const WIREV = `
layout(location = 0) in vec3 q; layout(location = 3) in vec4 a; layout(location = 4) in vec4 b;
out vec3 P, N, Q; flat out vec4 B, E; flat out vec3 X; flat out float level;
void main(){                                  // a jumper wire: an arc from one place to another
  float t = q.x, h = b.x * 4. * t * (1. - t), up = b.x * 4. * (1. - 2. * t); vec2 d = a.zw - a.xy; vec3 f = normalize(vec3(d, up)), s = normalize(vec3(-d.y, d.x, 0.)), u = cross(f, s); N = s * q.y + u * q.z; P = vec3(a.xy + d * t, 14. + h) + N * b.y; Q = q; B = vec4(1., 1., 1., 9.); E = vec4(0.); X = vec3(b.z, a.xy); level = 0.; gl_Position = VP * vec4(P, 1.);
}
`;
const SOLIDF = `
in vec3 P, N, Q; flat in vec4 B, E; flat in vec3 X; flat in float level; uniform sampler2D uPhoto, uNames;
const vec4 LOOK[16] = vec4[16](vec4(.020, .021, .022, 16.), vec4(.50, .52, .54, 34.), vec4(1., .70, .30, 40.), vec4(.36, .23, .13, 12.), vec4(.022, .024, .032, 20.), vec4(.62, .62, .58, 14.), vec4(.66, .68, .70, 60.), vec4(.004, .005, .006, 200.), vec4(.75, .75, .72, 20.), vec4(1., 1., 1., 18.), vec4(.30, .27, .12, 8.), vec4(.012, .014, .020, 30.), vec4(.135, .115, .130, 9.), vec4(.42, .15, .02, 26.), vec4(.008, .026, .085, 20.), vec4(1., .62, .22, 20.));
const vec3 TINT[8] = vec3[8](vec3(1., .62, .20), vec3(.12, 1., .28), vec3(1., .10, .05), vec3(.10, .35, 1.), vec3(1., .85, .10), vec3(.02, .02, .02), vec3(.80, .80, .78), vec3(.05, .55, .30));
void main(){
  int m = int(B.w + .5); vec4 k = LOOK[m]; vec3 n = normalize(N), base = k.rgb, extra = vec3(0.); float metal = m == 1 || m == 2 || m == 6 || m == 15 ? 1. : 0.;
  if(m == 15) extra = vec3(1., .42, .09) * (pow(.5 + .5 * sin(P.z * .85 + T * 26.), 9.) * 2.6 + .10) + vec3(1., .85, .6) * smoothstep(.8, .3, abs(mod(P.z, 13.3) - 6.6)) * .8;   // the wall of the hole, with the copper of the inner layers
  if(m == 9) base = TINT[int(X.x + .5)] * .5;
  if(m == 0 || m == 12){                      // the grain of the plastic, and the dot at leg 1
    vec2 grain = P.xy + P.z * vec2(1.7, 2.3); float g = hash(floor(grain * 1.4)) - .5; base *= 1. + g * .30; n = normalize(n + vec3(hash(floor(grain * .9)) - .5, hash(floor(grain.yx * .9) + 5.) - .5, 0.) * .05);
    if(n.z > .8 && B.x > 20.){ vec2 u = Q.xy + B.xy - vec2(12.); float d = length(u) - 4.2; base *= mix(.35, 1., smoothstep(-.6, .6, d)); n = normalize(n + vec3(u / 9. * smoothstep(1.4, 0., abs(d)), 0.)); }
  }
  if(m == 11){ float an = atan(Q.y, Q.x); if(N.z > .5) { base = vec3(.62); metal = 1.; float x = min(abs(Q.x), abs(Q.y)); n = normalize(n + vec3(0., 0., 0.) + .4 * smoothstep(1.4, 0., x) * vec3(sign(Q.xy), 0.)); } else base = mix(base, vec3(.42), smoothstep(.05, .0, abs(an) - .42)); }
  if(m == 8){ extra = TINT[int(X.x + .5)] * E.z; base *= min(1., .10 + E.z); }
  vec3 c = shade(P, n, base, metal, k.w) + extra + vec3(1., .5, .15) * level * metal;
  if(E.x > 0. && PRINT > 0. && N.z > .9 && (m != 12 || length(Q.xy) > 0.)){ vec4 t = E.x < 1.5 ? texture(uPhoto, P.xy / SIZE) : texture(uNames, vec2(Q.x / B.x * .5 + .5, (E.x - 2. + clamp(.5 + Q.y / B.x * 4., 0., 1.)) / 16.)); c = mix(c, pow(t.rgb / max(t.a, 1e-3), vec3(2.2)) * (ROOM * 1.4 + .16 + BOLT.w * .5 / (1. + dot(P - BOLT.xyz, P - BOLT.xyz) / 9000.)), t.a); }
  o = vec4(seen(c, P), 1.);
}
`;
const SHADEV = `
layout(location = 0) in vec2 q; layout(location = 1) in vec4 a; layout(location = 2) in vec4 b; out vec2 U; flat out vec4 A, B; out vec3 P;
void main(){ float blur = 3. + b.y * .55; vec2 off = clamp((a.xy - LAMP.xy) / max(LAMP.z, 60.), vec2(-1.1), vec2(1.1)) * b.y * .8, m = q * (a.zw + b.y * .35 + blur); U = m; A = a; B = vec4(b.x, blur, b.z * smoothstep(400., 1100., GROW - a.x * .55), b.y); P = vec3(a.xy + vec2(m.x * cos(b.w) - m.y * sin(b.w), m.x * sin(b.w) + m.y * cos(b.w)) + off, .15); gl_Position = VP * vec4(P, 1.); }
`;
const SHADEF = `
in vec2 U; flat in vec4 A, B; in vec3 P;
void main(){ vec2 h = A.zw + B.w * .10, q = abs(U) - h + B.x + 4.; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - B.x - 4.; o = vec4(0., 0., 0., B.z * smoothstep(B.y, -B.y, d) * exp(-length(P - EYE) * FOG.w * .5)); }
`;
const GLOWV = `
layout(location = 0) in vec2 q; layout(location = 1) in vec4 a; layout(location = 2) in vec4 b; layout(location = 3) in vec4 c; out vec2 U; flat out vec4 B; out vec3 P;
void main(){ vec3 f = normalize(EYE - a.xyz), r = normalize(cross(vec3(0., .013, 1.), f)), u = cross(f, r); U = q; B = b; B.w *= smoothstep(900., 1500., GROW - a.x * .55); P = a.xyz + (r * q.x + u * q.y) * a.w; gl_Position = VP * vec4(P, 1.); }
`;
const GLOWF = `
in vec2 U; flat in vec4 B; in vec3 P;
void main(){ float r = length(U); if(r > 1.) discard; float g = exp(-r * r * 5.) * (1. - r) + .5 * exp(-r * r * 60.); float near = mix(1., .30 + 2.6 * exp(-dot(P - BOLT.xyz, P - BOLT.xyz) / 90000.), min(BOLT.w, 1.)); o = vec4(B.rgb * g * B.w * near * exp(-length(P - EYE) * FOG.w * .8), 0.); }
`;
})();
