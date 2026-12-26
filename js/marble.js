// The marble run look, part 2: the run. The whole site hangs on a wall as one 3D-printed marble run, like Marbew, and marbles roll through it.
// js/look.js loads this file when somebody picks the theme. Without WebGL 2 the look still works, only nothing rolls.
(() => {
'use strict';
const root = document.documentElement, HOME = window.look.home, { h, dress } = window.deepPages, pagesFrom = window.marblePages.build;   // HOME: the address of the site itself
const { min, max, abs, floor, ceil, round, exp, sqrt, hypot, sign, sin, cos, tan, atan2, acos, PI } = Math;
const clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, any = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const ease = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const make = (tag, more) => Object.assign(document.createElement(tag), more);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const box = h('div', { id: 'marble', hidden: true }), bar = h('header'), main = h('main'), $ = id => box.querySelector('#' + id), canvas = h('canvas', { id: 'wall', 'aria-hidden': 'true' });
let gl = null, lighting = null, ready = 0;

let open = false;                        // is this look on?
let W = 1, H = 1, dpr = 1, top = 52, DIST = 1300, HZ = 1;   // the window, how much of it the bar covers, how far away the eye is, how much smaller everything is on a small screen
let clock = 0;

/* ---------- 1. The pages. js/marble-pages.js makes them from the normal ones. ---------- */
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
const around = () => ['home', 'work', ...projects, 'about', 'contact'];   // one long way down the whole run
const nextOf = key => { const all = around(), i = all.indexOf(key); return i < 0 ? 'work' : all[(i + 1) % all.length]; }, lastOf = key => { const all = around(), i = all.indexOf(key); return i < 0 ? 'home' : all[(i + all.length - 1) % all.length]; };
async function load(key) {
  if (pages.has(key)) return pages.get(key);
  const path = fileOf(key), text = await window.look.get(path);
  if (!pages.has(key)) for (const p of pagesFrom(new DOMParser().parseFromString(text, 'text/html'), HOME + path)) if (!pages.has(p.key)) {
    p.el.tabIndex = -1; pages.set(p.key, p); main.append(p.el); dress(p.el); if (p.key === 'work') projects = [...p.el.querySelectorAll('.balls a')].map(a => keyOf(a.href)).filter(Boolean);
  }
  if (!pages.has(key)) throw Error('there is no page called ' + key);
  return pages.get(key);
}

/* ---------- 2. Paths: straight pieces and round corners ---------- */
function trace(pts, closed, R) {         // [ax, ay, bx, by] is a straight piece, [cx, cy, r, mx, my, sin, cos] an arc around (cx, cy), open towards m
  const n = pts.length, at = i => pts[(i + n) % n], out = [], q = pts.map((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) return { a: p, b: p }; const a = at(i - 1), b = at(i + 1), la = hypot(a[0] - p[0], a[1] - p[1]), lb = hypot(b[0] - p[0], b[1] - p[1]), ux = (a[0] - p[0]) / la, uy = (a[1] - p[1]) / la, vx = (b[0] - p[0]) / lb, vy = (b[1] - p[1]) / lb, th = acos(clamp(ux * vx + uy * vy, -1, 1));
    if (th > 3.1) return { a: p, b: p }; const k = tan(th / 2), room = min(closed || i > 1 ? la / 2 : la * .92, closed || i < n - 2 ? lb / 2 : lb * .92), t = min((p[2] ?? R) / k, room), r = t * k, mx = ux + vx, my = uy + vy, l = hypot(mx, my) || 1, far = r / sin(th / 2);
    return { a: [p[0] + ux * t, p[1] + uy * t], b: [p[0] + vx * t, p[1] + vy * t], arc: [p[0] + mx / l * far, p[1] + my / l * far, r, -mx / l, -my / l, cos(th / 2), sin(th / 2)] };
  });
  for (let i = 0; i < n; i++) { if (q[i].arc) out.push(q[i].arc); if (i < n - 1 || closed) { const a = q[i].b, b = q[(i + 1) % n].a; if (hypot(a[0] - b[0], a[1] - b[1]) > .01) out.push([a[0], a[1], b[0], b[1]]); } } return out;
}

/* ---------- 3. The field: how far it is from every point of the wall to the nearest piece of plastic. The graphics card draws from it, and the marbles feel their way with it. ---------- */
const FAR = 34, RAIL = 0, PIN = 1, CAP = 2, PLATE = 3;   // four kinds of plastic: high rails, lower pins and extra rails, caps to press, thin plates
class Field {
  constructor(w, tall) { const m = this.m = min(2, 2600 / w, 4000 / tall, sqrt(1.5e6 / (w * tall))); this.w = ceil(w * m) + 1; this.h = ceil(tall * m) + 1; this.d = new Float32Array(this.w * this.h * 4).fill(FAR); this.r = new Float32Array(this.w * this.h).fill(FAR); }   // r: the rails as the marbles feel them, with the ways in and out of the letters
  window(x0, y0, x1, y1) { const m = this.m, a = clamp(floor(x0 * m), 0, this.w), b = clamp(floor(y0 * m), 0, this.h), c = clamp(ceil(x1 * m) + 1, 0, this.w), d = clamp(ceil(y1 * m) + 1, 0, this.h); return { x: a, y: b, w: max(0, c - a), h: max(0, d - b) }; }
  near(prims, reach) {                   // distance to the middle of a path, in a window around it
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const box = prims.map(p => { const b = p.length === 4 ? [min(p[0], p[2]), min(p[1], p[3]), max(p[0], p[2]), max(p[1], p[3])] : [p[0] - p[2], p[1] - p[2], p[0] + p[2], p[1] + p[2]]; x0 = min(x0, b[0]); y0 = min(y0, b[1]); x1 = max(x1, b[2]); y1 = max(y1, b[3]); return b; });
    const v = this.window(x0 - reach, y0 - reach, x1 + reach, y1 + reach), m = this.m, buf = v.buf = new Float32Array(v.w * v.h).fill(1e4);
    prims.forEach((p, i) => {
      const b = box[i], u = this.window(b[0] - reach, b[1] - reach, b[2] + reach, b[3] + reach), X0 = max(u.x, v.x), X1 = min(u.x + u.w, v.x + v.w), Y0 = max(u.y, v.y), Y1 = min(u.y + u.h, v.y + v.h);
      if (p.length === 4) { const [ax, ay, bx, by] = p, dx = bx - ax, dy = by - ay, ll = dx * dx + dy * dy || 1; for (let y = Y0; y < Y1; y++) { const py = y / m - ay; let k = (y - v.y) * v.w + X0 - v.x; for (let x = X0; x < X1; x++, k++) { const px = x / m - ax; let t = (px * dx + py * dy) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = px - dx * t, ey = py - dy * t, d = sqrt(ex * ex + ey * ey); if (d < buf[k]) buf[k] = d; } } }
      else { const [cx, cy, r, mx, my, sn, cs] = p; for (let y = Y0; y < Y1; y++) { const py = y / m - cy; let k = (y - v.y) * v.w + X0 - v.x; for (let x = X0; x < X1; x++, k++) { const px = x / m - cx, u = abs(px * my - py * mx), w = px * mx + py * my; let d; if (cs * u > sn * w) { const ex = u - sn * r, ey = w - cs * r; d = sqrt(ex * ex + ey * ey); } else d = abs(sqrt(px * px + py * py) - r); if (d < buf[k]) buf[k] = d; } } }
    }); return v;
  }
  put(ch, v, f, gone = null) { const { d, r, w } = this; for (let y = 0; y < v.h; y++) for (let x = 0, k = y * v.w, j = (v.y + y) * w + v.x, i = j * 4 + ch; x < v.w; x++, k++, j++, i += 4) { let q = f(v.buf[k], k); if (q < d[i]) d[i] = q; if (ch === RAIL) { if (gone && -gone[k] > q) q = -gone[k]; if (q < r[j]) r[j] = q; } } return v; }
  solid(ch, prims, half) { return this.put(ch, this.near(prims, half + FAR), q => q - half); }
  shell(ch, prims, half, thick, cuts = []) {   // two walls along a path. cuts: where they let marbles through. They are drawn whole, or the letters look broken
    const v = this.near(prims, half + thick + FAR), gone = new Float32Array(v.buf.length).fill(1e4);
    for (const [ax, ay, bx, by, more = 1] of cuts) { const inner = (half - thick / 2 - .6) * more; const dx = bx - ax, dy = by - ay, ll = dx * dx + dy * dy || 1, m = this.m; for (let y = 0, k = 0; y < v.h; y++) for (let x = 0; x < v.w; x++, k++) { const px = (x + v.x) / m - ax, py = (y + v.y) / m - ay, t = clamp((px * dx + py * dy) / ll, 0, 1), q = hypot(px - dx * t, py - dy * t) - inner; if (q < gone[k]) gone[k] = q; } }
    return this.put(ch, v, q => abs(q - half) - thick / 2, gone);
  }
  disc(ch, x, y, r, hole = 0) { const v = this.window(x - r - FAR, y - r - FAR, x + r + FAR, y + r + FAR), m = this.m; v.buf = { length: v.w * v.h }; return this.put(ch, v, (_, k) => { const q = hypot((v.x + k % v.w) / m - x, (v.y + floor(k / v.w)) / m - y); return hole ? abs(q - (r + hole) / 2) - (r - hole) / 2 : q - r; }); }
  slab(ch, x, y, hx, hy, r = 6) { const v = this.window(x - hx - FAR, y - hy - FAR, x + hx + FAR, y + hy + FAR), m = this.m; v.buf = { length: v.w * v.h }; return this.put(ch, v, (_, k) => { const px = abs((v.x + k % v.w) / m - x) - hx + r, py = abs((v.y + floor(k / v.w)) / m - y) - hy + r; return min(max(px, py), 0) + hypot(max(px, 0), max(py, 0)) - r; }); }
  solidAt(k) { return min(this.r[k], this.d[k * 4 + PIN], this.d[k * 4 + CAP]); }
  settle() { const s = this.s = new Float32Array(this.r.length); for (let k = 0; k < s.length; k++) s[k] = this.solidAt(k); return this; }   // what marbles bump into
  kindAt(x, y) { const k = (clamp(round(y * this.m), 0, this.h - 1) * this.w + clamp(round(x * this.m), 0, this.w - 1)) * 4, d = this.d; return d[k + PIN] < d[k] && d[k + PIN] < d[k + CAP] ? PIN : d[k] <= d[k + CAP] ? RAIL : CAP; }
  feel(x, y, out) {                      // the distance at a point, and which way leads out
    const { m, w, h, s } = this, fx = clamp(x * m, 0, w - 1.001), fy = clamp(y * m, 0, h - 1.001), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * w + i, a = s[k], b = s[k + 1], c = s[k + w], d = s[k + w + 1];
    const gx = (b - a) * (1 - v) + (d - c) * v, gy = (c - a) * (1 - u) + (d - b) * u, l = sqrt(gx * gx + gy * gy) || 1; out[0] = gx / l; out[1] = gy / l; return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
}

/* ---------- 4. Lettering that marbles roll through. x to the right, y down, 1 is the width of a letter. ---------- */
// open: where a letter lets marbles in at the top and out at the bottom. Every piece leads down, so whatever falls in rolls out again.
const TALL = 1.42, CH = .118, RIM = .042, SPACE = .27;   // height, half the width of a channel, how thick its walls are, the gap to the next letter
const RUN = {
  S: { path: [[[.93, .06], [.12, .17], [.12, .61], [.88, .76], [.88, 1.22], [.06, 1.36]]], open: [[.93, .06, 0, -1, 1.2], [.06, 1.36, 0, 1]] },
  E: { path: [[[.92, .06], [.12, .17], [.12, 1.23], [.94, 1.36]], [[.80, .64], [.12, .75]]], open: [[.92, .06, 0, -1, 1.2], [.94, 1.36, 0, 1]] },
  N: { path: [[[.12, 1.36], [.12, .06]], [[.12, .06], [.88, 1.36]], [[.88, .06], [.88, 1.36]]], open: [[.12, .06, 0, -1, 1.2], [.88, .06, 0, -1, 1.2], [.12, 1.36, 0, 1], [.88, 1.36, 0, 1], [.70, .72, .3, .45, 1.3]] },   // the last one lets marbles out of the corner in the middle
  V: { path: [[[.06, .06], [.5, 1.36], [.94, .06]]], open: [[.06, .06, 0, -1, 1.2], [.94, .06, 0, -1, 1.2], [.5, .82, 0, .5, 1.3], [.5, 1.27, 0, 1, 2]], r: .1 },
  O: { path: [[[.12, .06], [.88, .06], [.88, 1.36], [.12, 1.36]]], closed: true, open: [[.5, .06, 0, -1, 1.2], [.5, 1.36, 0, 1, 1.2]], r: .38 },
  R: { path: [[[.12, 1.36], [.12, .06], [.88, .12], [.88, .64], [.12, .76]], [[.40, .72], [.92, 1.36]]], open: [[.22, .1, 0, -1, 1.5], [.62, .1, 0, -1, 1.2], [.12, 1.36, 0, 1], [.92, 1.36, 0, 1]] }
};
// The other letters, for the titles of the projects. Here y goes up and 1 is the height.
const DRAIN = { H: [[.33, .5, 0, 1], [.33, .5, 0, -1]], M: [[.49, .34, 0, 1], [.49, .34, 0, -1]], N: [[.66, 0, 0, 1], [.50, .49, .3, .45]], U: [[.33, 0, 0, 1], [.33, 0, 0, -1]], V: [[.37, 0, 0, 1], [.37, .42, 0, .5]], W: [[.27, 0, 0, 1], [.79, 0, 0, 1], [.27, .46, 0, .5], [.79, .46, 0, .5]], J: [[.33, 0, 0, 1], [.33, 0, 0, -1]], K: [[.16, .68, 0, .5]], X: [[.35, .74, 0, .5]], Y: [[.36, .76, 0, .5]] };   // where marbles would collect there is a way out
const REST = (() => {
  const w = .66, g = .2, v = w - g, L = {
    A: [w, [[0, 0], [0, 1], [w, 1], [w, 0]], [[0, .42], [w, .42]]], B: [w, 0, [[0, 0, .05], [0, 1, .05], [w, 1], [w, 0]], [[0, .52], [w, .52]]], C: [w, [[w, .9], [w, 1], [0, 1], [0, 0], [w, 0], [w, .1]]], D: [w, 0, [[0, 0, .05], [0, 1, .05], [w, 1, .32], [w, 0, .32]]], E: [w, [[w, 1], [0, 1], [0, 0], [w, 0]], [[0, .5], [w * .86, .5]]], F: [w, [[w, 1], [0, 1], [0, 0]], [[0, .5], [w * .82, .5]]],
    G: [w, [[w, .9], [w, 1], [0, 1], [0, 0], [w, 0], [w, .46], [.38, .46]]], H: [w, [[0, 1], [0, 0]], [[w, 1], [w, 0]], [[0, .5], [w, .5]]], I: [0, [[0, 1], [0, 0]]], J: [w, [[w, 1], [w, 0], [0, 0], [0, .3]]], K: [.68, [[0, 1], [0, 0]], [[.68, 1], [.02, .46]], [[.22, .60], [.68, 0]]], L: [w * .92, [[0, 1], [0, 0], [w * .92, 0]]], M: [.98, [[0, 0], [0, 1, .02], [.49, .34, .02], [.98, 1, .02], [.98, 0]]], N: [w, [[0, 0], [0, 1, .02], [w, 0, .02], [w, 1]]],
    O: [w, 0, [[0, 0, .33], [0, 1, .33], [w, 1, .33], [w, 0, .33]]], P: [w, [[0, 0], [0, 1], [w, 1], [w, .44], [0, .44]]], Q: [w, 0, [[0, 0, .33], [0, 1, .33], [w, 1, .33], [w, 0, .33]], 1, [[.40, .24], [.70, -.04]]], R: [.7, [[0, 0], [0, 1], [w, 1], [w, .46], [0, .46]], [[.30, .46], [.7, 0]]], S: [w, [[w, 1], [0, 1], [0, .52], [w, .52], [w, 0], [0, 0]]], T: [.74, [[0, 1], [.74, 1]], [[.37, 1], [.37, 0]]], U: [w, [[0, 1], [0, 0, .33], [w, 0, .33], [w, 1]]], V: [.74, [[0, 1], [.37, 0, .06], [.74, 1]]],
    W: [1.06, [[0, 1], [.27, 0, .05], [.53, .74, .05], [.79, 0, .05], [1.06, 1]]], X: [.7, [[0, 1], [.7, 0]], [[.7, 1], [0, 0]]], Y: [.72, [[0, 1], [.36, .46]], [[.72, 1], [.36, .46], [.36, 0]]], Z: [.64, [[0, 1], [.64, 1, .04], [0, 0, .04], [.64, 0]]], '-': [.36, [[0, .5], [.36, .5]]],
    0: [w, 0, [[0, 0, .33], [0, 1, .33], [w, 1, .33], [w, 0, .33]]], 1: [.24, [[0, .8], [.24, 1], [.24, 0]]], 2: [w, [[0, .86], [0, 1], [w, 1], [w, .5], [0, 0, .06], [w, 0]]], 3: [w, [[0, 1], [w, 1], [w, 0], [0, 0]], [[.14, .5], [w, .5]]], 4: [w, [[.4, 1], [0, .3], [w, .3]], [[.44, .5], [.44, 0]]], 5: [w, [[w, 1], [0, 1], [0, .55], [w, .55], [w, 0], [0, 0]]], 6: [w, [[w * .9, 1], [0, 1], [0, 0], [w, 0], [w, .5], [0, .5]]], 7: [w, [[0, 1], [w, 1], [.24, 0]]], 8: [w, 0, [[0, 0], [0, 1], [w, 1], [w, 0]], 1, [[0, .5], [w, .5]]], 9: [w, [[w, .5], [0, .5], [0, 1], [w, 1], [w, 0], [.06, 0]]] };
  const out = {}; for (const [c, [wide, ...rest]] of Object.entries(L)) { const path = [], round = []; let closed = false; for (const r of rest) if (r === 0) closed = true; else if (r === 1) closed = false; else { path.push(r.map(([x, y, k]) => [.12 + x * 1.1515, .06 + (1 - y) * 1.3, k === undefined ? undefined : k * 1.2])); round.push(closed); closed = false; }
    const legs = path.flatMap((p, i) => p.flatMap((a, k) => k ? [[p[k - 1], a, i, k]] : [])), off = ([[ax, ay], [bx, by]], x, y) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); return hypot(x - ax - dx * t, y - ay - dy * t); };
    const open = path.flatMap((p, i) => round[i] ? [] : [[p[0], p[1], 1], [p.at(-1), p.at(-2), p.length - 1]].map(([a, b, k]) => { const l = hypot(a[0] - b[0], a[1] - b[1]); return legs.some(g => (g[2] !== i || g[3] !== k) && off(g, a[0], a[1]) < .13) ? null : [a[0], a[1], (a[0] - b[0]) / l, (a[1] - b[1]) / l]; }).filter(Boolean));   // a stroke that ends in the open is an open channel
    for (const [x, y, dx, dy] of DRAIN[c] || []) open.push([.12 + x * 1.1515, .06 + (1 - y) * 1.3, dx, dy, 1.25]); out[c] = { path, round, wide: .24 + wide * 1.1515, open }; } return out;
})();
const letterOf = (c, own) => own && RUN[c] || REST[c], lengthOf = (row, own) => [...row].reduce((x, c) => x + (c === ' ' ? .5 : (letterOf(c, own)?.wide ?? 1) + SPACE), -SPACE);

/* ---------- 5. What hangs on the wall of one page. Everything is measured in css pixels of that page. ---------- */
class Plan {
  constructor(tall) { this.tall = tall; this.field = new Field(W, tall); this.feeds = []; this.holes = []; this.stay = []; this.moving = []; this.nets = []; this.up = []; this.grid = W < 700 ? 34 : 46; }
  rail(pts, half = 6 * HZ, ch = RAIL, R = 30) { this.field.solid(ch, trace(pts, false, R), half); return this; }
  pin(x, y, r = 5.5 * HZ) { this.field.disc(PIN, x, y, r); }
  pins(x0, y0, x1, y1, g = this.grid) { for (let y = y0, k = 0; y < y1; y += g * .8, k++) for (let x = x0 + (k % 2) * g / 2; x < x1; x += g) if (this.moving.every(q => hypot(q.x - x, q.y - y) > q.r + q.half + 27 * HZ)) this.pin(x, y, 5 * HZ); }
  hole(x, y, r, a = null) { this.field.disc(PLATE, x, y, r + 7 * HZ, r); this.holes.push({ x, y, r, a, hit: -9 }); }
  clear(x, y, r) { const f = this.field, k = (clamp(round(y * f.m), 0, f.h - 1) * f.w + clamp(round(x * f.m), 0, f.w - 1)) * 4; return x > r && x < W - r && min(f.d[k], f.d[k + 1], f.d[k + 2], f.d[k + 3]) > r && this.stay.every(b => hypot(b.x - x, b.y - y) > b.r + r); }
  wheel(x, y, r, { arms = 5, w = 0 } = {}) { this.moving.push({ x, y, r, arms, a: any(6), w, kind: 0, half: 4 * HZ, up: 1 }); }
  ball(el, src, more = {}) { const q = place(el), r = q.w / 2, b = { x: q.cx, y: q.cy, z: r * .55 + 8 * HZ, r, q: [0, 0, 0, 1], c1: [1, 1, 1], c2: [1, 1, 1], slot: src ? slotOf(src) : 0, kind: 3, grow: 1, a: null, ...more }; this.stay.push(b); this.cup(b.x, b.y, r); return b; }
  cup(x, y, r, half = 5 * HZ, wide = 1.12) { this.field.solid(RAIL, [[x, y, r + half + 1, 0, 1, sin(wide), cos(wide)]], half); }
  socket(x, y, r) { this.field.disc(CAP, x, y, r + 4 * HZ, r + .5); }
  label(el, pad = 9) { const q = place(el); this.field.slab(CAP, q.cx, q.cy, q.w / 2 + pad, q.h / 2 + pad * .45, 8 * HZ); this.lift(el, 13); return q; }
  lift(el, z) { const q = place(el); this.up.push({ el, z: z * HZ, cx: q.cx, cy: q.cy }); }   // print that sits on top of something moves with it
  gate(x, y, half) { const g = { x, y, r: half, arms: 1, a: 0, w: 0, kind: 1, half: 4 * HZ, up: 1 }; this.moving.push(g); return g; }
}
function place(el) { const p = el.closest('.page'), r = el.getBoundingClientRect(), q = p.getBoundingClientRect(), x = r.left - q.left, y = r.top - q.top + p.scrollTop; return { x, y, w: r.width, h: r.height, cx: x + r.width / 2, cy: y + r.height / 2, r: x + r.width, b: y + r.height }; }
function fitRun(el, wide, tall) {        // breaks the word into rows so that its letters get as big as they can
  const text = el.textContent.trim().toUpperCase(), n = text.length, own = 'open' in el.dataset, words = text.split(' '), unit = rows => min(wide / (max(...rows.map(r => lengthOf(r, own))) + 2 * (CH + RIM)), tall / (rows.length * (TALL + 2 * (CH + RIM)) + (rows.length - 1) * .16));
  const rowsOf = k => { if (own) { const c = ceil(n / k), r = []; for (let i = 0; i < n; i += c) r.push(text.slice(i, i + c)); return r; } if (words.length < k) return [text]; const r = Array.from({ length: k }, () => ''), goal = n / k; let i = 0; for (const w of words) { if (r[i] && r[i].length + w.length / 2 > goal && i < k - 1) i++; r[i] += (r[i] ? ' ' : '') + w; } return r.filter(Boolean); };
  let best = [text], u = unit(best); for (const k of [2, 3]) { const r = rowsOf(k), v = unit(r); if (v > u * 1.12) { best = r; u = v; } } el.dataset.rows = best.join('|'); el.dataset.unit = u; el.style.height = u * (best.length * (TALL + 2 * (CH + RIM)) + (best.length - 1) * .16) + 'px'; return u;
}
function letters(plan, el) {             // hangs up the word; tells where marbles go in and come out
  const r = place(el), u = +el.dataset.unit, rows = el.dataset.rows.split('|'), own = 'open' in el.dataset, F = plan.field, ins = [], half = CH * u, thick = RIM * u, off = CH + RIM;
  rows.forEach((row, k) => { let x = 0; for (const c of row) {
    const L = letterOf(c, own); if (!L) { x += .5; continue; } const x0 = r.x + (off + x) * u, y0 = r.y + (off + k * (TALL + 2 * off + .16)) * u, prims = L.path.flatMap((p, i) => trace(p.map(q => [x0 + q[0] * u, y0 + q[1] * u, q[2] === undefined ? undefined : q[2] * u]), L.closed || L.round?.[i], (L.r ?? .2) * u)); x += (L.wide ?? 1) + SPACE;
    F.solid(PLATE, prims, half + thick / 2); F.shell(RAIL, prims, half, thick, L.open.map(([x, y, dx, dy, more]) => [x0 + x * u, y0 + y * u, x0 + (x + dx * .4) * u, y0 + (y + dy * .4) * u, more]));
    for (const [a, b, , dy] of L.open) if (b < .11 && dy < 0) ins.push([x0 + a * u, y0 + b * u, k]);
  } }); return { ins, u, half, box: r, rows: rows.length };
}

const plans = {
  home(plan, el) {
    const w = letters(plan, el.querySelector('.run')), r = plan.size = clamp(w.u * .072, 5, 13), says = place(el.querySelector('.says')), drops = [...el.querySelectorAll('.drop')].map(a => ({ a, ...place(a), hole: place(a.querySelector('.hole')) }));
    w.ins.filter(q => q[2] === 0).forEach(([x], i) => plan.feeds.push({ x, y: -30, every: 2.6, wait: 1.3 + i * .47 % 2.6 }));
    // the roof over the text leads everything that falls on it to the funnels
    const low = w.box.b + 14 * HZ, x0 = max(8, says.x - 14), x1 = says.r + 26 * HZ; if (drops[0].x > says.r) plan.rail([[x0, says.y - 64 * HZ], [x1, says.y - 22 * HZ]], 6 * HZ);
    drops.forEach((d, i) => {            // a funnel over every hole
      const c = d.hole.cx, y = d.hole.cy, R = d.hole.w / 2, neck = R + 9 * HZ, rim = y - 104 * HZ, left = i ? (drops[i - 1].hole.cx + c) / 2 : max(c - 150, min(c - 60, x1 + 14)), right = i < drops.length - 1 ? (drops[i + 1].hole.cx + c) / 2 : min(W - 14, c + 150);
      plan.hole(c, y, R, d.a); plan.nets.push({ a: d.a, x: c, y }); plan.rail([[left + 4, rim], [c - neck, y - 40 * HZ], [c - neck, y - 4]], 5 * HZ, RAIL, 26); plan.rail([[right - 4, rim], [c + neck, y - 40 * HZ], [c + neck, y - 4]], 5 * HZ, RAIL, 26);
    });
    const g = plan.grid, rim = drops[0].hole.cy - 104 * HZ, from = drops[0].x > says.r ? x1 + 20 : 20, room = rim - low; if (room > 116 * HZ) for (const d of drops) plan.wheel(d.hole.cx, low + room * .5, min(50 * HZ, room * .30), { arms: 5 });
    plan.pins(from, low + 20 * HZ, W - 20, rim - 18 * HZ);
  },
  work(plan, el) {                       // small marbles fall through between the big ones
    const all = [...el.querySelectorAll('.glassy')]; plan.size = 8.5 * HZ; for (const a of all) { const b = plan.ball(a.querySelector('.ball'), a.querySelector('.ball').src, { a }); plan.label(a.querySelector('.label')); plan.nets.push({ a, x: b.x, y: b.y, ball: b }); }
    const box = place(el.querySelector('.balls')), n = max(1, round(box.w / place(all[0].closest('li')).w)), step = box.w / n, rows = [...new Set(plan.stay.map(b => round(b.y)))], R = plan.stay[0].r, u = 21 * HZ;
    for (const [k, y] of rows.entries()) { const up = k ? y - rows[k - 1] : y - top, here = plan.stay.filter(b => abs(b.y - y) < 2); for (let i = 0; i <= n; i++) { const x = box.x + i * step; for (const [dx, dy] of [[0, -2.1], [-1.1, -.9], [1.1, -.9], [0, .3], [-1.1, 1.5], [1.1, 1.5]]) if (plan.clear(x + dx * u, y + dy * u, 17 * HZ)) plan.pin(x + dx * u, y + dy * u, 4.5 * HZ); }
      for (let i = 0; i < n; i++) { const x = box.x + (i + .5) * step; if (here.every(b => abs(b.x - x) > step * .8) && up > R) plan.wheel(x, y, min(R * .95, 52 * HZ), { arms: i % 2 ? 5 : 6 }); } }
    for (let i = 0; i < n; i++) plan.feeds.push({ x: box.x + (i || .06) * step, y: -30, every: 2.7, wait: 1.3 + i * .61 % 2.6 }); plan.feeds.push({ x: box.x + (n - .06) * step, y: -30, every: 3.1, wait: 2 });
  },
  about(plan, el) {
    plan.size = 9 * HZ; for (const c of el.querySelectorAll('.cup')) { const q = place(c), r = q.w / 2; plan.socket(q.cx, q.cy, r); if (c.matches('.full')) { const g = glassy[plan.stay.length % glassy.length]; plan.stay.push({ x: q.cx, y: q.cy, z: 14 * HZ, r: r * .92, q: spin(), c1: g[0], c2: g[1], slot: 0, kind: 0, grow: 1 }); } }
    const tale = place(el.querySelector('.tale')), now = place(el.querySelector('.now-on')), cups = place(el.querySelector('.cups'));
    if (now.x > tale.r) { const lane = [tale.r + 14, now.x - 14], mid = (lane[0] + lane[1]) / 2; plan.rail([[max(8, tale.x - 20), tale.y - 34 * HZ], [lane[0] + 4, tale.y - 14 * HZ]]); plan.rail([[W - 10, now.y - 34 * HZ], [lane[1] - 4, now.y - 14 * HZ]]); const g = (lane[1] - lane[0]) / 2.2, y0 = now.b + 40 * HZ, room = cups.y - 34 * HZ - y0, R = min(room / 2, 74 * HZ), x0 = lane[0] - 4, x1 = min(W - 60 * HZ, now.r) - R;
      if (room > 120 * HZ) {               // there is a free place on the right: once across and back
        const slope = 26 * HZ, top_ = y0 - slope; plan.pins(lane[0] + 6, tale.y + 40, lane[1], top_ - 40 * HZ, g); plan.pins(lane[0] + 6, cups.y + 20 * HZ, lane[1], plan.tall - 30, g);
        plan.rail([[x0, top_ - 14 * HZ], [lane[1] + 10, top_ + 8 * HZ], [x1, y0]], 5 * HZ, RAIL, 60); plan.rail([[x1 + 4 * HZ, y0 - 44 * HZ], [x1 + R, y0 - 44 * HZ], [x1 + R, y0 + room], [x1 - 30, y0 + room], [lane[0] + 34 * HZ, y0 + room + slope]], 5 * HZ, RAIL, R);
        const x = (lane[1] + x1) / 2, y = y0 + room * .5 - 2 * HZ, r = min(room * .5 - 18 * HZ, 60 * HZ); if (r > 26 * HZ) for (const k of [-1, 0, 1]) plan.wheel(x + k * (x1 - lane[1]) * .30, y + k * -6 * HZ, r * .8, { arms: 6 });
      } else plan.pins(lane[0] + 6, tale.y + 40, lane[1], plan.tall - 30, g); plan.feeds.push({ x: tale.x + 60, y: -30, every: 1.5, wait: 1.2 }, { x: now.r - 40, y: -30, every: 2.1, wait: 1.6 }); }
    else for (const q of [tale, now, cups]) plan.rail([[10, q.y - 26 * HZ], [W - 40, q.y - 12 * HZ]], 5 * HZ), plan.feeds.length || plan.feeds.push({ x: 60, y: -30, every: 1.6, wait: 1.2 });
  },
  contact(plan, el) {                    // a Galton board: at every pin a marble goes left or right, and in the end they pile up into a hill
    for (const k of el.querySelectorAll('.key')) plan.label(k, 10); const g = place(el.querySelector('.galton')), bins = [...el.querySelectorAll('.bin')].map(a => ({ a, ...place(a) })), n = bins.length, step = bins[0].w, floor_ = bins[0].y - 8, x0 = bins[0].x, x1 = bins[n - 1].r, deep = clamp(g.h * .25, 84, 150); plan.size = min(step * .29, 11 * HZ); plan.most = W < 700 ? 60 : 84; plan.keep = true;
    for (let i = 0; i <= n; i++) plan.rail([[x0 + i * step, floor_ - deep], [x0 + i * step, floor_]], (i % n ? 2 : 4) * HZ);
    const top_ = max(g.y + 56 * HZ, top + 60 * HZ), low = floor_ - deep - step * .82, rise = step * .86, rows = max(4, floor((low - top_) / rise)); for (let k = 0; k < rows; k++) for (let i = 0; i <= n; i++) { const x = x0 + (i + (k % 2 ? 0 : .5)) * step; if (x > x0 + step * .3 && x < x1 - step * .3) plan.pin(x, low - k * rise, max(2.6, 4 * HZ)); }
    const mid = (x0 + x1) / 2, y = low - (rows - 1) * rise - step * .9; plan.rail([[x0 - 4, floor_ + 2], [x0 - 4, y + 20], [mid - step * 2.6, y - 34 * HZ]], 4 * HZ); plan.rail([[x1 + 4, floor_ + 2], [x1 + 4, y + 20], [mid + step * 2.6, y - 34 * HZ]], 4 * HZ);
    plan.floor = plan.gate(mid, floor_ + 2 * HZ, (x1 - x0) / 2); plan.bins = { all: bins, step, x0, y: floor_, full: W < 700 ? 40 : 58, deep, count: new Array(n).fill(0), room: floor(deep * .92 / (plan.size * 1.75)) * max(1, floor((step - 4 * HZ) / (2 * plan.size))) }; plan.feeds.push({ x: mid, y: -20, every: .62, wait: 1.3, wild: step * .5 });
  },
  project(plan, el, p) {
    const w = letters(plan, el.querySelector('.run')), tag = place(el.querySelector('.line-up')), sheet = place(el.querySelector('.sheet')), pic = el.querySelector('.ball'), drops = [...el.querySelectorAll('.drop')].map(a => ({ a, hole: place(a.querySelector('.hole')) })), beside = sheet.x > tag.r - 40; plan.size = clamp(w.u * .074, 3.6, 10); for (const k of el.querySelectorAll('.key')) plan.label(k, 10);
    if (pic) plan.own = plan.ball(pic, picOf(p) || pic.src); plan.lift(el.querySelector('.sheet'), 5); plan.field.slab(PLATE, sheet.cx, sheet.cy, sheet.w / 2 + 7 * HZ, sheet.h / 2 + 7 * HZ, 8); for (const [x, y] of [[sheet.x + 14, sheet.y + 2], [sheet.r - 14, sheet.y + 2]]) plan.pin(x, y - 8 * HZ, 5 * HZ);
    const end = beside ? sheet.x - 46 * HZ : W - 26; plan.rail([[max(6, tag.x - 14), tag.y - 32 * HZ], [end, tag.y - 12 * HZ]], 5 * HZ); if (beside) { const x = sheet.x - 24 * HZ; for (let y = tag.y + 40, i = 0; y < plan.tall - 40; y += 58, i++) plan.pin(x + (i % 2 ? 11 : -11) * HZ, y, 4.5 * HZ); }
    drops.forEach((d, i) => { const c = d.hole.cx, y = d.hole.cy, R = d.hole.w / 2, wide = min(96 * HZ, place(d.a).w / 2), neck = R + 8 * HZ; plan.hole(c, y, R, d.a); plan.nets.push({ a: d.a, x: c, y }); plan.rail([[c - wide, y - 60 * HZ], [c - neck, y - 22 * HZ], [c - neck, y]], 4.5 * HZ, RAIL, 18); plan.rail([[c + wide, y - 60 * HZ], [c + neck, y - 22 * HZ], [c + neck, y]], 4.5 * HZ, RAIL, 18); plan.feeds.push({ x: c, y: y - 74 * HZ, every: 5, wait: 2 + i, small: true }); });
    const n = max(1, round(w.box.w / 150)); for (let i = 0; i < n; i++) plan.feeds.push({ x: w.box.x + (i + .5) * w.box.w / n, y: -30, every: 2.6, wait: 1.3 + i * .57 % 2.4 });
  }
};
const picOf = p => [...(pages.get('work')?.el.querySelectorAll('.glassy') || [])].find(a => keyOf(a.href) === p.key)?.querySelector('.ball').src;   // the same picture as in its marble on Work
const spin = () => { let l = 0; const q = [0, 0, 0, 0].map(() => { const v = any(-1, 1); l += v * v; return v; }); return q.map(v => v / sqrt(l)); };

/* ---------- 6. The marbles ---------- */
const MOST = 90, G = 1500;               // how many at once; how fast they fall (px per second per second, a slow and heavy world)
const M = { n: 0, x: new Float32Array(MOST), y: new Float32Array(MOST), z: new Float32Array(MOST), vx: new Float32Array(MOST), vy: new Float32Array(MOST), vz: new Float32Array(MOST), w: new Float32Array(MOST), r: new Float32Array(MOST), q: new Float32Array(MOST * 4), kind: new Uint8Array(MOST), tint: new Uint8Array(MOST), born: new Float32Array(MOST), slow: new Float32Array(MOST), tries: new Uint8Array(MOST), home: new Uint8Array(MOST), own: new Uint8Array(MOST), into: new Int16Array(MOST) };
const deepOf = () => 17 * HZ;            // how far in front of the wall they roll
function put(x, y, r, { vx = 0, vy = 0, z = deepOf(), kind = 0, tint = floor(any(paint.glass.length)), vz = 0, own = 0 } = {}) {
  if (M.n >= MOST - 1) take(0); const i = M.n++; M.x[i] = x; M.y[i] = y; M.z[i] = z; M.vx[i] = vx; M.vy[i] = vy; M.vz[i] = vz; M.w[i] = 0; M.r[i] = r; M.kind[i] = kind; M.tint[i] = tint; M.born[i] = clock; M.slow[i] = 0; M.tries[i] = 0; M.home[i] = 0; M.own[i] = own; M.into[i] = -1; stir = 1;
  let l = 0; const q = [0, 0, 0, 0].map(() => { const v = any(-1, 1); l += v * v; return v; }); for (let k = 0; k < 4; k++) M.q[i * 4 + k] = q[k] / sqrt(l); return i;
}
function take(i) { const j = --M.n; if (i === j) return; for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'w', 'r', 'kind', 'tint', 'born', 'slow', 'tries', 'home', 'own', 'into']) M[k][i] = M[k][j]; for (let k = 0; k < 4; k++) M.q[i * 4 + k] = M.q[j * 4 + k]; if (held.i === j) held.i = i; else if (held.i === i) held.i = -1; }
const held = { i: -1, x: 0, y: 0 }, nrm = [0, 0], STEP = 1 / 240; let left = 0, rolling = 0;
function hitWall(i, plan, dt) {          // plastic: a little bounce, a lot of grip, so that a marble rolls instead of sliding
  const r = M.r[i], d = plan.field.feel(M.x[i], M.y[i], nrm) - r; if (d >= 0) return; const nx = nrm[0], ny = nrm[1]; M.x[i] -= nx * d; M.y[i] -= ny * d;
  const vn = M.vx[i] * nx + M.vy[i] * ny, tx = -ny, ty = nx; if (vn < 0) { const e = vn < -70 ? .30 : 0; if (vn < -90) clack(M.x[i], -vn, r, M.own[i], plan.field.kindAt(M.x[i] - nx * r, M.y[i] - ny * r) === PIN); const jn = -(1 + e) * vn; M.vx[i] += jn * nx; M.vy[i] += jn * ny; const vt = M.vx[i] * tx + M.vy[i] * ty, slip = vt - M.w[i] * r, grip = .45 * (jn + G * dt), j = clamp(-slip / 3.5, -grip, grip); M.vx[i] += j * tx; M.vy[i] += j * ty; M.w[i] -= j * 2.5 / r; }
  rolling += abs(M.w[i]) * r;
}
function hitBall(i, b) {                 // the big ones do not move
  if (b.gone) return; const dx = M.x[i] - b.x, dy = M.y[i] - b.y, l = hypot(dx, dy) || 1, R = b.r + M.r[i]; if (l >= R) return; const nx = dx / l, ny = dy / l; M.x[i] = b.x + nx * R; M.y[i] = b.y + ny * R; const vn = M.vx[i] * nx + M.vy[i] * ny; if (vn < 0) { const e = vn < -60 ? .55 : 0; if (vn < -70) { clink(b.x, -vn, b.r, M.own[i]); b.hit = 1; b.push = clamp((M.vx[i] * -ny + M.vy[i] * nx) * .4 + nx * vn * .3, -160, 160); } M.vx[i] -= (1 + e) * vn * nx; M.vy[i] -= (1 + e) * vn * ny; }
}
function hitArm(i, q) {                  // a wheel with arms, or a gate that lies across. It gives way, and passes its swing on
  if (q.kind && q.up < .5) return; const dx = M.x[i] - q.x, dy = M.y[i] - q.y, r = M.r[i], l = hypot(dx, dy); if (l > q.r + r + q.half) return; const part = 2 * PI / q.arms, g = atan2(dy, dx) - q.a, near = q.kind ? 0 : round(g / part) * part, c = cos(q.a + near), s = sin(q.a + near);
  const lx = dx * c + dy * s, ly = dy * c - dx * s, t = clamp(lx, q.kind ? -q.r : 0, q.r), ex = lx - t, ey = ly, hub = l - q.r * .26 - r; let d = hypot(ex, ey) - q.half - r, nx, ny; if (!q.kind && hub < d) { d = hub; nx = dx / (l || 1); ny = dy / (l || 1); } else { const m = hypot(ex, ey) || 1; nx = (ex * c - ey * s) / m; ny = (ex * s + ey * c) / m; } if (d >= 0) return;
  M.x[i] -= nx * d; M.y[i] -= ny * d; const cx = dx - nx * r, cy = dy - ny * r, vx = M.vx[i] + q.w * cy, vy = M.vy[i] - q.w * cx, vn = vx * nx + vy * ny; if (vn >= 0) return; const arm = cx * ny - cy * nx, mass = (r / 11) ** 2, heavy = 2.2 * q.r * q.r, j = -(1 + (vn < -80 ? .25 : 0)) * vn / (1 / mass + (q.kind ? 0 : arm * arm / heavy));
  if (vn < -80) clack(M.x[i], -vn, r, M.own[i]); M.vx[i] += j / mass * nx; M.vy[i] += j / mass * ny; if (!q.kind) q.w = clamp(q.w - j * arm / heavy, -16, 16);
}
function physics(dt, plan) {
  left += min(dt, .05); let n = 0; const F = plan.field, holes = plan.holes;
  while (left >= STEP && n++ < 14) {
    left -= STEP; const h = STEP;
    for (let i = 0; i < M.n; i++) {
      const k = M.into[i]; if (k >= 0) { const o = holes[k]; M.vz[i] -= 900 * h; M.z[i] += M.vz[i] * h; const t = min(1, h * 16); M.x[i] += (o.x - M.x[i]) * t; M.y[i] += (o.y - M.y[i]) * t; continue; }   // it falls into the wall
      if (M.vz[i] || M.z[i] > deepOf() + .5) { M.vz[i] -= 1700 * h; M.z[i] += M.vz[i] * h; if (M.z[i] <= deepOf()) { M.z[i] = deepOf(); if (M.vz[i] < -60) { clack(M.x[i], -M.vz[i] * .6, M.r[i], M.own[i]); M.vz[i] *= -.3; } else M.vz[i] = 0; } }
      if (i === held.i) { const ax = held.x - M.x[i], ay = held.y - M.y[i]; M.vx[i] = clamp(ax * 22, -2600, 2600); M.vy[i] = clamp(ay * 22, -2600, 2600); } else { M.vy[i] += G * h; M.vx[i] *= .9998; M.vy[i] *= .9998; }
      M.x[i] += M.vx[i] * h; M.y[i] += M.vy[i] * h; if (M.z[i] < 60 * HZ) { hitWall(i, plan, h); hitWall(i, plan, h); }
      for (let q = 0; q < holes.length; q++) if (i !== held.i && hypot(M.x[i] - holes[q].x, M.y[i] - holes[q].y) < holes[q].r * .62) { M.into[i] = q; M.vz[i] = 0; holes[q].hit = clock; plop(holes[q].x, M.own[i]); break; }
    }
    for (const b of plan.stay) for (let i = 0; i < M.n; i++) if (M.into[i] < 0 && M.z[i] < 60 * HZ) hitBall(i, b);
    for (const q of plan.moving) { q.a += q.w * h; q.w *= .9988; q.w -= clamp(q.w, -.3 * h, .3 * h); for (let i = 0; i < M.n; i++) if (M.into[i] < 0 && M.z[i] < 60 * HZ) hitArm(i, q); }
    for (let i = 0; i < M.n; i++) for (let j = i + 1; j < M.n; j++) {   // marbles against each other
      const dx = M.x[j] - M.x[i], R = M.r[i] + M.r[j]; if (dx > R || dx < -R) continue; const dy = M.y[j] - M.y[i], d = dx * dx + dy * dy; if (d >= R * R || d < 1e-6 || abs(M.z[i] - M.z[j]) > R || M.into[i] >= 0 || M.into[j] >= 0) continue;
      const l = sqrt(d), nx = dx / l, ny = dy / l, mi = M.r[i] ** 3, mj = M.r[j] ** 3, a = mj / (mi + mj), b = 1 - a, over = (R - l) * .9; M.x[i] -= nx * over * a; M.y[i] -= ny * over * a; M.x[j] += nx * over * b; M.y[j] += ny * over * b;
      const vn = (M.vx[j] - M.vx[i]) * nx + (M.vy[j] - M.vy[i]) * ny; if (vn < 0) { const e = vn < -60 ? .72 : .1, q = -(1 + e) * vn; if (vn < -70) clink(M.x[i], -vn, min(M.r[i], M.r[j]), M.own[i] || M.own[j]); M.vx[i] -= q * a * nx; M.vy[i] -= q * a * ny; M.vx[j] += q * b * nx; M.vy[j] += q * b * ny; }
    }
    for (let i = 0; i < M.n; i++) {      // they turn as they roll
      const a = M.w[i] * h * .5, s = sin(a), c = cos(a), k = i * 4, x = M.q[k], y = M.q[k + 1], z = M.q[k + 2], w = M.q[k + 3]; M.q[k] = c * x - s * y; M.q[k + 1] = c * y + s * x; M.q[k + 2] = c * z + s * w; M.q[k + 3] = c * w - s * z;
    }
  }
  if (n >= 14) left = 0; stir = 0; for (let i = 0; i < M.n; i++) if (abs(M.vx[i]) + abs(M.vy[i]) > 6 || M.into[i] >= 0) stir++; for (const q of plan.moving) if (abs(q.w) > .02) stir++;
  for (let i = M.n - 1; i >= 0; i--) { const v = hypot(M.vx[i], M.vy[i]); M.slow[i] = v < 24 && i !== held.i && M.into[i] < 0 && !plan.keep ? M.slow[i] + dt : 0; if (v > 330) M.tries[i] = 0; if (M.slow[i] > 1.1) { M.slow[i] = .1; if (++M.tries[i] > 3) { M.tries[i] = 0; M.vz[i] = 560 * sqrt(HZ); M.vx[i] = any(-280, 280) * HZ; M.vy[i] = -any(120, 260); } else { M.vx[i] += any(-160, 160); M.vy[i] -= any(60, 190); } }   // stuck: a little push, and when that does not help, a jump over the rails
    if (M.y[i] > plan.tall + 60 || M.x[i] < -80 || M.x[i] > W + 80 || M.z[i] < -52) take(i); }
}
function slots_(plan, dt) {              // Contact: which profile did it land on? When the bins are full, the floor opens
  const b = plan.bins, g = plan.floor; let n = 0; b.count.fill(0); for (let i = 0; i < M.n; i++) if (M.y[i] > b.y - b.deep && M.y[i] < b.y) { const k = clamp(floor((M.x[i] - b.x0) / b.step), 0, b.all.length - 1); n++; b.count[k]++; if (!M.home[i]) { M.home[i] = 1; const a = b.all[k].a; a.classList.add('won'); clearTimeout(a.off); a.off = setTimeout(() => a.classList.remove('won'), 700); if (may()) bar_(M.x[i], .5, M.own[i]); } }
  if (!b.open && (n >= b.full || max(...b.count) >= b.room)) b.open = clock + 1.5; g.up = clamp(g.up + (b.open > clock ? -8 : 6) * dt, 0, 1); if (b.open && b.open < clock) b.open = 0;
}
function feed(plan) {                    // new marbles come in at the top
  if (still.matches || clock - touched > LONG) return; for (const f of plan.feeds) if (clock > (f.next ??= born + f.wait)) { f.next = clock + f.every * any(.8, 1.2); if (M.n < plan.most) put(f.x + any(-1, 1) * (f.wild || 2), f.y, plan.size * (plan.keep ? 1 : any(.94, 1.06)), { vx: any(-12, 12) }); }
}

/* ---------- 7. WebGL ---------- */
let prog = {}, tex = {}, vao = {}, wide = 1, cache = null, inst = null;
const pause = ms => new Promise(r => setTimeout(r, ms)), BALL = 16, stock = new Float32Array(MOST * BALL * 2);
function build(vs, fs) {                 // starts compiling; the graphics driver finishes on its own time
  const p = gl.createProgram(), parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, s]) => { const o = gl.createShader(type); gl.shaderSource(o, HEAD + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
  ['at', 'A', 'Q', 'C', 'E', 'P', 'N', 'D'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); return { p, parts };
}
function finish(q) {
  if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw Error(q.parts.map(o => gl.getShaderInfoLog(o)).join() + gl.getProgramInfoLog(q.p));
  q.F = gl.getUniformLocation(q.p, 'F'); q.K = gl.getUniformLocation(q.p, 'K'); gl.useProgram(q.p); for (const [n, u] of [['uField', 0], ['uWall', 1], ['uPics', 2], ['uFree', 3], ['uShot', 4], ['uSun', 6]]) { const at = gl.getUniformLocation(q.p, n); if (at) gl.uniform1i(at, u); }
}
function texture(unit, filter = gl.LINEAR) { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); return { t, unit }; }
const bind = t => { gl.activeTexture(gl.TEXTURE0 + t.unit); gl.bindTexture(gl.TEXTURE_2D, t.t); };
async function light() {
  const side = gl.getExtension('KHR_parallel_shader_compile'); prog = { wall: build(FLATV, WALLF), copy: build(FLATV, COPYF), hole: build(SPOTV, HOLEF), part: build(PARTV, PARTF), shade: build(SHADEV, SHADEF), ball: build(BALLV, BALLF) };
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, stock.byteLength, gl.DYNAMIC_DRAW);
  vao.quad = gl.createVertexArray(); gl.bindVertexArray(vao.quad); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  vao.ball = gl.createVertexArray(); gl.bindVertexArray(vao.ball); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, inst); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, BALL * 4, i * 16); gl.vertexAttribDivisor(i + 1, 1); } gl.bindVertexArray(null);
  tex.pics = texture(2, gl.LINEAR_MIPMAP_LINEAR); gl.texStorage2D(gl.TEXTURE_2D, 9, gl.RGBA8, SIDE_BY * 256, SIDE_BY * 256);
  for (const q of Object.values(prog)) { if (side) while (!gl.getProgramParameter(q.p, side.COMPLETION_STATUS_KHR)) await pause(20); finish(q); } ready = 1; for (const [src, i] of slots) pics.set(src, picture(src, i));
  tex.fine = gl.getExtension('EXT_texture_filter_anisotropic'); const more = { words: build(FLATV, WORDSF), sky: build(SKYV, HALL + SKYF), pane: build(PANEV, HALL + PANEF), solid: build(SOLIDV, HALL + SOLIDF), dusk: build(DUSKV, 'void main() {}') };
  for (const q of Object.values(more)) { if (side) while (!gl.getProgramParameter(q.p, side.COMPLETION_STATUS_KHR)) await pause(20); finish(q); } Object.assign(prog, more); for (const b of pages.get('work')?.el.querySelectorAll('.glassy .ball') || []) slotOf(b.src);   // the big marbles stand along the way
}
const SIDE_BY = 6, slots = new Map();    // pictures inside marbles: 6 x 6 places in one texture, so there is room for 35 projects and a portrait. The shaders know the 6 too
const pics = new Map(); function slotOf(src) { if (!slots.has(src)) { slots.set(src, slots.size % SIDE_BY ** 2); if (ready) pics.set(src, picture(src, slots.get(src))); } return slots.get(src); }
async function picture(src, i) {
  const img = new Image(); img.src = src; try { await img.decode(); } catch { return; } const c = make('canvas', { width: 256, height: 256 }), g = c.getContext('2d'), iw = img.naturalWidth, ih = img.naturalHeight, cover = 256 / min(iw, ih), k = mix(256 / max(iw, ih), cover, src.includes('avatar') ? 1 : .14), w = iw * k, q = ih * k, x = (256 - w) / 2, y = (256 - q) / 2; g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); g.imageSmoothingQuality = 'high'; g.drawImage(img, x, y, w, q);
  if (y > 0) { g.drawImage(img, 0, 0, iw, 2, x, -1, w, y + 2); g.drawImage(img, 0, ih - 2, iw, 2, x, y + q - 1, w, 257 - y - q); } if (x > 0) { g.drawImage(img, 0, 0, 2, ih, -1, y, x + 2, q); g.drawImage(img, iw - 2, 0, 2, ih, x + w - 1, y, 257 - x - w, q); }   // its edges run on
  if (flat) { faces.set(i, c); for (const p of pages.values()) if (p.plan?.sheet) seat(p.plan); wake(); return; } if (!ready) return; bind(tex.pics); gl.texSubImage2D(gl.TEXTURE_2D, 0, i % SIDE_BY * 256, floor(i / SIDE_BY) * 256, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); wake();
}
function seal(plan) {                    // hands a plan to the graphics card
  if (flat) { plan.field.settle(); plan.tex = {}; plan.freeTex = {}; bake(plan); return plan; }
  const f = plan.field.settle(), t = texture(0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, f.w, f.h, 0, gl.RGBA, gl.FLOAT, f.d); plan.tex = t; const c = plan.free, u = plan.freeTex = texture(3, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, c.w, c.h, 0, gl.RED, gl.UNSIGNED_BYTE, c.d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); return plan;
}
function patch(plan, v) {                // only a part of it changed
  if (flat) { for (let y = v.y; y < v.y + v.h; y++) for (let x = v.x, k = y * plan.field.w + x, f = plan.field; x < v.x + v.w; x++, k++) f.s[k] = f.solidAt(k); clearTimeout(plan.soon); plan.soon = setTimeout(() => { bake(plan); wake(); }, 60); return; }
  const f = plan.field; bind(plan.tex); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, f.w); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, v.x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, v.y); gl.texSubImage2D(gl.TEXTURE_2D, 0, v.x, v.y, v.w, v.h, gl.RGBA, gl.FLOAT, f.d); for (const k of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) gl.pixelStorei(k, 0);
  for (let y = v.y; y < v.y + v.h; y++) for (let x = v.x, k = y * f.w + x; x < v.x + v.w; x++, k++) f.s[k] = f.solidAt(k); stale = true;
}
const drop = plan => { if (plan?.tex) { if (plan.tex.t) gl.deleteTexture(plan.tex.t); if (plan.freeTex.t) gl.deleteTexture(plan.freeTex.t); plan.tex = null; } };

/* ---------- 8. The colours: rolls of filament ---------- */
const linear = c => c.match(/[0-9a-f]{2}/gi).map(v => (parseInt(v, 16) / 255) ** 2.2);
const ROLLS = {                          // wall, rails, pins, caps, plates, text, quiet text, text on caps, paper; sun, light in the room, how much the plastic glows by itself; marbles
  marbew: { wall: '#0b7f7a', rail: '#ff7a1f', pin: '#ffe9c4', cap: '#ffe9c4', plate: '#c94e0a', ink: '#fff3dc', dim: '#bfe6dc', dark: '#073f3c', paper: '#fff4df', sun: 1.5, room: .5, glow: 0, glass: [['#ffffff', '#ff7a1f'], ['#ffd23f', '#ff3d2e'], ['#aef5ea', '#0a6bff'], ['#fff1d6', '#18b7a8'], ['#ff9ec4', '#ffffff'], ['#c7ff5e', '#0f8f5b']] },
  glow: { wall: '#1a2150', rail: '#9dff7a', pin: '#86f3ff', cap: '#e9ecff', plate: '#3c9b4a', ink: '#eef1ff', dim: '#aab4ea', dark: '#141a42', paper: '#eceefc', sun: .55, room: .34, glow: .62, glass: [['#ffffff', '#8affc1'], ['#ff7ad9', '#7a5cff'], ['#ffe45e', '#ff6b3d'], ['#b8f3ff', '#2f7bff'], ['#d9ffb0', '#1fae5b'], ['#ffffff', '#ff4f7b']] },
  candy: { wall: '#f79cc0', rail: '#e3263f', pin: '#fff8f2', cap: '#fff8f2', plate: '#9c1230', ink: '#4a0820', dim: '#7b2345', dark: '#4a0820', on: '#fff8f2', paper: '#fff6ef', sun: 1.42, room: .54, glow: 0, glass: [['#ffffff', '#e3263f'], ['#fff3a8', '#ff8a1f'], ['#bff6ff', '#2b74ff'], ['#e2ffd1', '#1da05f'], ['#ffffff', '#7b3cff'], ['#ffd9ea', '#ff2f7d']] },
  cobalt: { wall: '#2447d8', rail: '#f3f2ec', pin: '#ffc62e', cap: '#fff6d8', plate: '#9aa3c4', ink: '#ffffff', dim: '#c9d5ff', dark: '#142a86', paper: '#fdfbf3', sun: 1.36, room: .52, glow: 0, glass: [['#ffffff', '#ffc62e'], ['#ffd23f', '#ff3d2e'], ['#ffffff', '#19c2a5'], ['#ffb3d6', '#ff2f7d'], ['#d9ffb0', '#1fae5b'], ['#ffffff', '#ff7a1f']] }
};
let roll = 'marbew'; try { if (ROLLS[localStorage.getItem('marble-roll')]) roll = localStorage.getItem('marble-roll'); } catch {} let paint = ROLLS[roll], coat = {}, glassy = []; const coatOf = p => ({ wall: linear(p.wall), rail: linear(p.rail), pin: linear(p.pin), cap: linear(p.cap), plate: linear(p.plate), sun: p.sun, room: p.room, glow: p.glow });
const NAMED = { marbew: 'orange on teal', glow: 'glow in the dark', candy: 'candy', cobalt: 'white on blue' };
function wear(name) {
  roll = name; paint = ROLLS[name]; coat = coatOf(paint); glassy = paint.glass.map(p => p.map(linear)); for (const [k, v] of [['wall', paint.wall], ['rail', paint.rail], ['pin', paint.pin], ['ink', paint.ink], ['dim', paint.dim], ['dark', paint.dark], ['paper', paint.paper]]) box.style.setProperty('--' + k, v); box.dataset.roll = name; if (open) dressRoot(); stale = true;
  const b = $('roll'); if (b) { b.title = 'Filament: ' + NAMED[name]; b.setAttribute('aria-label', b.title); }
}
const dressRoot = (on = true) => { root.style[on ? 'setProperty' : 'removeProperty']('background', paint.wall, 'important'); for (const [k, v] of [['--rail', paint.rail], ['--wall', paint.wall], ['--print', paint.on || paint.dark]]) if (on) root.style.setProperty(k, v); else root.style.removeProperty(k); };   // the theme button is made of the same filament
function nextRoll() { const all = Object.keys(ROLLS); wear(all[(all.indexOf(roll) + 1) % all.length]); try { localStorage.setItem('marble-roll', roll); } catch {} inked = clock; wake(); }   // the whole run is printed again in the next colour

/* ---------- 9. One frame ---------- */
let at = null, now = null, born = -99, inked = -99, ride = null, stale = true; const seen = [0, 0, 0, null];
const mouse = { x: 0, y: 0, on: false }, eye = { x: 0, y: 0 }, U = new Float32Array(64), LAMP = [-.55, -.78], SUNNY = [-.3994, -.5664, .7261];   // the way to the light, also as a direction of length 1
const run = (q, v, n = 0) => { gl.useProgram(q.p); gl.uniform4fv(q.F, U); gl.bindVertexArray(v); if (n) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); else gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
function screens() {                     // the wall itself is painted into a picture first, because most of the time only the marbles move
  if (cache && cache.w === canvas.width && cache.h === canvas.height) return; if (cache) { gl.deleteTexture(cache.tex.t); gl.deleteFramebuffer(cache.fb); }
  const t = texture(1), fb = gl.createFramebuffer(), w = canvas.width, q = canvas.height; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, q, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0); cache = { tex: t, fb, w, h: q }; stale = true;
}
const fill = list => { gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, stock, 0, list * BALL); return list; };
function gather(plan, rolling) {         // all marbles as numbers for the graphics card; the big ones that stay are first
  let n = 0; const add = (x, y, z, r, q, c1, kind, c2, slot) => { stock.set([x, y, z, r, ...q, ...c1, kind, ...c2, slot], n++ * BALL); };
  for (const b of plan.stay) if (!b.gone) add(b.x, b.y, b.z + (b.grow - 1) * b.r * 2.4, b.r * b.grow, b.q, b.c1, b.kind, b.c2, b.slot);
  if (rolling) for (let i = 0; i < M.n; i++) { const g = glassy[M.tint[i] % glassy.length], k = i * 4; add(M.x[i], M.y[i], M.z[i], M.r[i], M.q.subarray(k, k + 4), g[0], M.kind[i], g[1], 0); } return fill(n);
}
function rise(plan, ex, ey) { for (const u of plan.up) { const q = DIST / (DIST - u.z) - 1, x = (u.cx - ex) * q, y = (u.cy - ey) * q; if (abs(x - (u.x ?? 99)) + abs(y - (u.y ?? 99)) > .06) { u.x = x; u.y = y; u.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`; } } }   // the print moves with the plate it is on
function picture_(plan, sc, ex, ey, age, out, rolling) {   // paints a page as somebody at (ex, ey) sees it, on the screen or into a texture
  screens(); const f = plan.field, wave = age < 4 ? age * 1500 : 1e6; rise(plan, ex, ey);
  U.set([ex, ey, DIST, clock, W, H, sc, 1 / (dpr * wide), 34 * HZ, 24 * HZ, 13 * HZ, 5 * HZ, f.m, f.w, f.h, plan.grid, ...LAMP, coat.sun, coat.room, ...coat.wall, coat.glow, ...coat.rail, wave, ...coat.pin, W / 2 % plan.grid, ...coat.cap, 0, ...coat.plate, HZ, 0, 0, 0, 0, ...SUNNY, 0], 0);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.viewport(0, 0, canvas.width, canvas.height); bind(plan.tex); bind(plan.freeTex); bind(cache.tex);
  if (stale || seen[0] !== ex || seen[1] !== ey || seen[2] !== sc || seen[3] !== plan || age < 4) {
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, cache.fb); run(prog.wall, vao.quad);
    if (plan.holes.length) { plan.holes.forEach((o, i) => stock.set([o.x, o.y, 0, o.r, exp((o.hit - clock) * 5), 0, 0, 0], i * BALL)); run(prog.hole, vao.ball, fill(plan.holes.length)); } bind(cache.tex); seen[0] = ex; seen[1] = ey; seen[2] = sc; seen[3] = plan; stale = false;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, out); run(prog.copy, vao.quad); gl.enable(gl.BLEND);
  if (plan.moving.length) { plan.moving.forEach((q, i) => stock.set([q.x, q.y, q.r, q.half, q.a, q.arms, q.kind, q.up * min(1, max(0, (wave - q.x * .55 - q.y * .4) / 460))], i * BALL)); fill(plan.moving.length); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); run(prog.part, vao.ball, plan.moving.length); }
  const n = gather(plan, rolling); if (n) { gl.blendFunc(gl.ONE, gl.SRC_ALPHA); run(prog.shade, vao.ball, n); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); bind(tex.pics); run(prog.ball, vao.ball, n); } gl.disable(gl.BLEND); gl.bindVertexArray(null);
}
let resting = false;                     // a slow machine: the eye keeps still, so the wall is painted only once and can stay sharp
const eyeAt = () => resting ? [W / 2, H / 2] : [round((W / 2 + eye.x * W * .62) / 3) * 3, round((H / 2 + eye.y * H * .62) / 3) * 3];   // in small steps: nobody sees them, and the wall is painted only when one is made
function frame(dt) {
  clock += dt; if (!ready) return; if (ride) { drawRide(ride); return; } if (!now?.plan?.tex) return; const plan = now.plan, sc = now.el.scrollTop, age = still.matches ? 99 : clock - born;
  if (age > .9) { feed(plan); physics(dt, plan); if (plan.bins) slots_(plan, dt); }
  for (const b of plan.stay) if (b.kind === 3) {   // the big ones: the one you point at comes forward, and all of them wobble when something hits them
    const want = b.a && b.a === hot ? 1.14 : 1; b.vg = (b.vg || 0) + ((want - b.grow) * 260 - (b.vg || 0) * 15) * dt; b.grow += b.vg * dt; if (b.hit) { b.vt = (b.vt || 0) + b.push * .012; b.hit = 0; } b.vt = (b.vt || 0) + (-(b.turn || 0) * 120 - (b.vt || 0) * 5) * dt; b.turn = clamp((b.turn || 0) + b.vt * dt, -.5, .5); b.q[2] = sin(b.turn / 2); b.q[3] = cos(b.turn / 2);
  }
  const k = 1 - exp(-dt * 6), tx = mouse.on ? mouse.x / W - .5 : .36 * cos(clock * .21), ty = mouse.on ? mouse.y / H - .5 : .24 * sin(clock * .29); if (!still.matches) { eye.x += (tx - eye.x) * k; eye.y += (ty - eye.y) * k; }
  if (flat) { paintFlat(plan, sc); return; }
  const [ex, ey] = eyeAt(); picture_(plan, sc, ex, ey + sc, still.matches || resting ? 99 : clock - max(born, inked), null, true);
}

/* ---------- 9b. Without WebGL 2, or on a very slow machine: the same wall, shaded once by the processor, and marbles drawn by the ordinary canvas ---------- */
let flat = null;                         // its canvas, when it is in use
const shine = c => { c = c / (1 + max(c - .8, 0) * .55); return 255 * clamp(c, 0, 1) ** (1 / 2.2); }, css = (c, a = 1) => `rgba(${c.map(v => round(shine(v))).join()},${a})`;
function bake(plan) {                    // one dot of the field is one dot of the picture
  const f = plan.field, { w, h: q, d, m } = f, c = plan.sheet ??= make('canvas', { width: w, height: q }), g = c.getContext('2d'), img = g.createImageData(w, q), o = img.data, [lx, ly] = LAMP, high = [34, 24, 13, 5, 0].map(v => v * HZ), far = Array.from({ length: 64 }, (_, t) => (round(lx * t * m) + round(ly * t * m) * w) * 4);   // so far away lies what may throw a shadow from t higher up
  const tones = [coat.rail, coat.pin, coat.cap, coat.plate, coat.wall].map((k, i) => Array.from({ length: 65 }, (_, n) => { const l = n / 32; return k.map(v => shine(v * (coat.sun * .726 * l + coat.room * min(1, .4 + .6 * l)) + (i === 0 ? v * coat.glow : 0))); })), n = d.length;
  for (let k = 0, i = 0; k < w * q; k++, i += 4) {
    const a = d[i], b = d[i + 1], e = d[i + 2], p = d[i + 3], hit = a < 0 ? 0 : b < 0 ? 1 : e < 0 ? 2 : p < 0 ? 3 : 4; let l = 1; if (hit < 4) { const in_ = -d[i + hit]; if (in_ < 2.6 && i > w * 4 && i < n - w * 4 - 4) { const gx = d[i + 4 + hit] - d[i - 4 + hit], gy = d[i + w * 4 + hit] - d[i - w * 4 + hit]; l += (gx * lx + gy * ly) / (hypot(gx, gy) || 1) * .62 * (1 - in_ / 2.6); } }
    if (hit) { let s = 1; const z = high[hit], end = high[0] - z; for (let up = 1.5; up < end;) { const j = i + far[up | 0]; if (j < 0) break; let v = d[j]; if (z + up <= high[1] && d[j + 1] < v) v = d[j + 1]; if (z + up <= high[2] && d[j + 2] < v) v = d[j + 2]; const e = (v + 1.4) / (.13 * up + 2.2); if (e < s) { s = e; if (s <= 0) break; } up += v > 10.6 ? 9 : v < 2 ? 1.7 : v * .85; } l *= .22 + .78 * clamp(s, 0, 1); if (hit === 4) l *= .62 + .38 * clamp((min(a, b + 4) + 1) / 20, 0, 1); }
    const t = tones[hit][clamp(round(l * 32), 0, 64)]; o[i] = t[0]; o[i + 1] = t[1]; o[i + 2] = t[2]; o[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); g.save(); g.scale(m, m); const u = plan.grid, ox = W / 2 % u, r = u * .085; for (let j = 1; j < plan.free.h; j++) for (let i = 1; i < plan.free.w; i++) { if (!plan.free.d[j * plan.free.w + i]) continue; const x = ox + (i - .5) * u, y = (j - .5) * u, at_ = (min(q - 1, round(y * m)) * w + min(w - 1, round(x * m))) * 4; if (min(d[at_], d[at_ + 1], d[at_ + 2], d[at_ + 3]) < r) continue; g.fillStyle = 'rgba(0,0,0,.72)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r, .3, 1.9); g.stroke(); }
  for (const k of plan.holes) { const v = g.createRadialGradient(k.x - k.r * .2, k.y - k.r * .3, k.r * .2, k.x, k.y, k.r); v.addColorStop(0, '#000'); v.addColorStop(.7, '#000'); v.addColorStop(1, css(coat.rail.map(z => z * .4))); g.fillStyle = v; g.beginPath(); g.arc(k.x, k.y, k.r, 0, 7); g.fill(); } g.restore(); seat(plan, true); return c;
}
function seat(plan, first) { const g = plan.sheet.getContext('2d'), m = plan.field.m; g.setTransform(m, 0, 0, m, 0, 0); for (const b of plan.stay) big(plan, b, (c, x, y, r) => g.drawImage(c, x - r, y - r, 2 * r, 2 * r), first); g.setTransform(1, 0, 0, 1, 0, 0); }   // the marbles that stay belong to the wall
function big(plan, b, put_, shade = true) { const r = b.r * b.grow; if (shade) put_(sprite('shade', r), b.x + r * .34, b.y + r * .46, r * 1.16); put_(b.kind === 3 ? face(b) : sprite(plan.stay.indexOf(b) % glassy.length, r), b.x, b.y, r, b.turn || 0); put_(sprite('light', b.r), b.x, b.y, r); }
const sprites = new Map(), faces = new Map();
function sprite(kind, r) {               // the turning part of a glass marble, and the light on it that stays where it is
  const k = kind + ':' + round(r * 2) + roll; if (sprites.has(k)) return sprites.get(k); const s = max(8, ceil(r * dpr)), c = make('canvas', { width: s * 2, height: s * 2 }), g = c.getContext('2d'); g.translate(s, s); g.scale(s, s); g.beginPath(); g.arc(0, 0, .985, 0, 7); g.clip();
  if (kind === 'light') { let v = g.createRadialGradient(0, 0, .55, 0, 0, 1); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.42)'); g.fillStyle = v; g.fillRect(-1, -1, 2, 2); v = g.createRadialGradient(-.36, -.42, 0, -.36, -.42, .42); v.addColorStop(0, 'rgba(255,255,255,.95)'); v.addColorStop(.25, 'rgba(255,255,255,.5)'); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.fillRect(-1, -1, 2, 2); }
  else if (kind === 'shade') { const v = g.createRadialGradient(0, 0, .2, 0, 0, 1); v.addColorStop(0, 'rgba(0,0,0,.5)'); v.addColorStop(.55, 'rgba(0,0,0,.28)'); v.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = v; g.fillRect(-1, -1, 2, 2); }
  else { const [a, b] = glassy[kind]; g.fillStyle = css(coat.wall.map((v, i) => mix(v, (a[i] + b[i]) / 2, .35) * 1.2)); g.fillRect(-1, -1, 2, 2); g.lineWidth = .34; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.rotate(2 * PI / 3); g.strokeStyle = css(i ? a : b); g.beginPath(); g.moveTo(.06, -.05); g.bezierCurveTo(.3, -.5, .6, -.35, .62, .12); g.stroke(); g.lineWidth = .16; g.strokeStyle = css(i ? b : a); g.beginPath(); g.moveTo(.1, .02); g.bezierCurveTo(.3, -.3, .46, -.2, .46, .16); g.stroke(); g.lineWidth = .34; } }
  if (sprites.size > 60) sprites.clear(); sprites.set(k, c); return c;
}
function face(b) {                       // a big marble with its picture
  const im = faces.get(b.slot), k = 'face' + b.slot + !!im + ':' + round(b.r) + roll; if (sprites.has(k)) return sprites.get(k); const s = ceil(b.r * dpr), c = make('canvas', { width: s * 2, height: s * 2 }), g = c.getContext('2d'); g.translate(s, s); g.scale(s, s); g.beginPath(); g.arc(0, 0, .985, 0, 7); g.clip(); g.fillStyle = css(coat.wall.map(v => v * 1.3 + .05)); g.fillRect(-1, -1, 2, 2); if (im) { g.beginPath(); g.arc(0, 0, .95, 0, 7); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(im, -1, -1, 2, 2); } sprites.set(k, c); return c;
}
function paintFlat(plan, sc) {
  const g = flat.getContext('2d'), k = plan.field.m; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.drawImage(plan.sheet, 0, sc * k, W * k, H * k, 0, 0, W, H); g.translate(0, -sc); const put_ = (c, x, y, r, a = 0) => { if (y < sc - r || y > sc + H + r) return; if (a) { g.save(); g.translate(x, y); g.rotate(a); g.drawImage(c, -r, -r, 2 * r, 2 * r); g.restore(); } else g.drawImage(c, x - r, y - r, 2 * r, 2 * r); };
  for (const q of plan.moving) for (const under of [1, 0]) { g.save(); g.translate(q.x + under * 11 * HZ, q.y + under * 15 * HZ); g.rotate(q.a); g.lineCap = 'round'; g.lineWidth = q.half * 2; g.strokeStyle = g.fillStyle = under ? 'rgba(0,0,0,.3)' : css(coat.pin.map(v => v * 1.2)); if (q.kind) { if (q.up > .5) { g.beginPath(); g.moveTo(-q.r, 0); g.lineTo(q.r, 0); g.stroke(); } } else { for (let i = 0; i < q.arms; i++) { g.rotate(2 * PI / q.arms); g.beginPath(); g.moveTo(0, 0); g.lineTo(q.r, 0); g.stroke(); } g.beginPath(); g.arc(0, 0, q.r * .26, 0, 7); g.fill(); if (!under) { g.fillStyle = css(coat.rail.map(v => v * 1.3)); g.beginPath(); g.arc(0, 0, q.r * .13, 0, 7); g.fill(); } } g.restore(); }
  for (const b of plan.stay) if (abs(b.grow - 1) + abs(b.turn || 0) > .004) big(plan, b, put_);
  for (let i = 0; i < M.n; i++) { const r = M.r[i] * (M.into[i] >= 0 ? clamp(1 + M.z[i] / 60, .2, 1) : 1), up = max(0, M.z[i] - deepOf()) * .55; if (M.into[i] < 0) put_(sprite('shade', M.r[i]), M.x[i] + r * .5 + up, M.y[i] + r * .7 + up * 1.4, r * 1.2); M.w2[i] = (M.w2[i] || 0) + M.w[i] / 60; put_(sprite(M.tint[i] % glassy.length, M.r[i]), M.x[i], M.y[i], r, M.w2[i] || .01); put_(sprite('light', M.r[i]), M.x[i], M.y[i], r); }
}
M.w2 = [];
function flatten() {                     // from now on without the graphics card
  if (flat) return; flat = h('canvas', { id: 'flat', 'aria-hidden': 'true' }); canvas.after(flat); canvas.hidden = true; ready = 1; for (const p of pages.values()) { drop(p.plan); for (const u of p.plan?.up || []) u.el.style.transform = ''; p.plan = null; } for (const [src, i] of slots) pics.set(src, picture(src, i)); reset(); if (now) { inked = -99; wake(); }
}

/* ---------- 10. The wall of a page is built once for a window size, and again when the page changed. ---------- */
const sizeOf = p => [W, H, p.changed || 0].join();
function planOf(p) {
  const el = p.el, scroll = el.scrollTop; el.scrollTop = 0; for (const b of el.querySelectorAll('.run')) { const c = getComputedStyle(b.parentElement), wide = b.parentElement.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); fitRun(b, wide, H * (W < 560 ? .44 : p.key === 'home' ? .40 : .265)); }
  const plan = new Plan(max(H, el.scrollHeight)); plan.size = 11 * HZ; plan.most = W < 700 ? 24 : 40; for (const e of el.querySelectorAll('.lifted')) e.style.transform = ''; (plans[p.key] || plans.project)(plan, el, p); for (const u of plan.up) u.el.classList.add('lifted'); plan.free = freeHoles(plan, el); el.scrollTop = scroll; return plan;
}
function freeHoles(plan, el) {           // which holes of the pegboard are drawn: none where words are
  const g = plan.grid, ox = W / 2 % g, w = ceil(W / g) + 3, q = ceil(plan.tall / g) + 3, d = new Uint8Array(w * q).fill(255), range = document.createRange(), base = el.getBoundingClientRect();
  const clear = (x0, y0, x1, y1) => { for (let j = max(0, floor(y0 / g - .5) + 1); j <= min(q - 1, floor(y1 / g - .5) + 2); j++) for (let i = max(0, floor((x0 - ox) / g - .5) + 1); i <= min(w - 1, floor((x1 - ox) / g - .5) + 2); i++) { const x = ox + (i - .5) * g, y = (j - .5) * g; if (x > x0 && x < x1 && y > y0 && y < y1) d[j * w + i] = 0; } };
  for (const root of [el, bar]) { const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const n = walk.currentNode; if (!n.data.trim() || n.parentElement.closest('.run,.hid,.sheet')) continue; range.selectNodeContents(n); for (const r of range.getClientRects()) clear(r.left - base.left - 9, r.top - base.top + (root === el ? el.scrollTop : 0) - 4, r.right - base.left + 9, r.bottom - base.top + (root === el ? el.scrollTop : 0) + 4); } } return { w, h: q, d };
}
const lately = []; function wallOf(p) { const size = sizeOf(p), i = lately.indexOf(p); if (i >= 0) lately.splice(i, 1); lately.unshift(p); while (lately.length > 3) { const q = lately.pop(); if (q !== now && !(ride && (ride.a === q || ride.b === q))) { drop(q.plan); q.plan = null; } } if (p.plan?.wallFor !== size) { drop(p.plan); p.plan = Object.assign(planOf(p), { wallFor: size }); if (ready) seal(p.plan); } else if (ready && !p.plan.tex) seal(p.plan); return p.plan; }
function fresh(p) { p.changed = (p.changed || 0) + 1; if (p === now && !ride && open && ready) { wallOf(p); stale = true; wake(); } }

/* ---------- 11. The ride. The walls of the two pages hang in one big room. The marble drops off the first, runs down a track and jumps up to its place on the second. ---------- */
// x goes to the right, y down, z towards you, like on the pages. Everything follows from R.t, so a ride also runs backwards.
const DEG = PI / 180, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], blend = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const dice = seed => { let s = 2166136261; for (const c of seed) s = Math.imul(s ^ c.charCodeAt(0), 16777619); return () => { s = Math.imul(s ^ s >>> 15, 2246822519); s = Math.imul(s ^ s >>> 13, 3266489917); return ((s ^= s >>> 16) >>> 0) / 4294967296; }; };
const PIPE = 1.6, V0 = 26, PULL = 118;   // in marble radii: how wide the track is, how fast a ride starts, how strongly things fall
function track(R, from, any) {           // walks along and turns: every piece of track is a few numbers
  const ds = R * .25, P = [], rings = [], names = []; let p = from, yaw = 0, pitch = -38 * DEG, roll = 0, side = any() < .5 ? -1 : 1;
  const point = open => { const sy = sin(yaw), cy = cos(yaw), sp = sin(pitch), cp = cos(pitch), cr = cos(roll), sr = sin(roll), f = [sy * cp, -sp, -cy * cp], r0 = [cy, 0, sy], u0 = [-sy * sp, -cp, cy * sp]; P.push({ p, f, u: [u0[0] * cr + r0[0] * sr, u0[1] * cr, u0[2] * cr + r0[2] * sr], r: [r0[0] * cr - u0[0] * sr, -u0[1] * sr, r0[2] * cr - u0[2] * sr], s: P.length * ds, open, yaw }); };
  const even = (t, a = .28) => t < a ? t * t / (2 * a * (1 - a)) : t < 1 - a ? (t - a / 2) / (1 - a) : 1 - (1 - t) ** 2 / (2 * a * (1 - a)), hump = (t, a = .28) => ease(0, a, t) * (1 - ease(1 - a, 1, t));
  const go = (long, { turn = 0, to = pitch, bank = 0, drift = 0, open = false, loop = 0 } = {}) => { const n = max(2, round(long * R / ds)), y0 = yaw, q0 = pitch; let was = 0; for (let i = 1; i <= n; i++) { const t = i / n, e = t * t * (3 - 2 * t); yaw = y0 + turn * even(t); pitch = loop ? q0 + 2 * PI * (t - sin(2 * PI * t) * .06) * loop + (to - q0) * e : mix(q0, to, e); roll = bank * hump(t); point(open); p = plus(p, P.at(-1).f, ds); if (drift) { const k = e - was; was = e; p = [p[0] + cos(yaw) * drift * R * k, p[1], p[2] + sin(yaw) * drift * R * k]; } } pitch = loop ? to : pitch; roll = 0; };
  const ring = (back = 0) => rings.push(P.length - 1 - round(back * R / ds)), parts = {
    curves() { const a = (52 + any() * 26) * DEG * side; go(20, { turn: a, bank: 50 * DEG * side, to: -8 * DEG }); go(24, { turn: -a * 1.2, bank: -52 * DEG * side, to: -9 * DEG }); side = -side; },
    loop() { go(6, { to: 0 }); go(50, { loop: 1, drift: 4.6 * side }); go(5, { to: -7 * DEG }); },
    helix() { go(4, { to: -13 * DEG }); go(52, { turn: 2 * PI * side, bank: 54 * DEG * side, to: -16 * DEG }); go(6, { to: -6 * DEG }); },
    jump() { go(10, { to: 17 * DEG }); ring(); go(11, { to: -4 * DEG, open: true }); ring(); go(10, { to: -27 * DEG, open: true }); ring(); go(11, { to: -7 * DEG }); },
    hills() { go(9, { to: 13 * DEG }); go(12, { to: -20 * DEG }); go(10, { to: 11 * DEG }); ring(5); go(11, { to: -15 * DEG }); }
  };
  go(9); go(9, { to: -61 * DEG }); go(7); go(14, { to: -4 * DEG }); const deck = Object.keys(parts), first = any() < .5 ? 'loop' : 'helix'; deck.splice(deck.indexOf(first), 1); if (first === 'helix') deck.splice(deck.indexOf('loop'), 1); else deck.splice(deck.indexOf('helix'), 1); const second = deck.splice(floor(any() * deck.length), 1)[0]; for (const k of [first, second, deck[floor(any() * deck.length)]]) { names.push(k); parts[k](); }
  go(8, { to: 0 }); go(9, { to: 26 * DEG }); point();
  // how fast it is everywhere: what it falls, it gains. And how it swings up the sides of the track.
  let tau = 0, phi = 0, w = 0; const y0 = P[0].p[1]; for (let i = 0; i < P.length; i++) { const q = P[i], v = q.v = sqrt(max(24 * 24, V0 * V0 + 2 * PULL * (q.p[1] - y0) / R)), dt = .25 / v; q.t = tau; tau += dt; const a = P[max(0, i - 3)].f, b = P[min(P.length - 1, i + 3)].f, bend = [0, 1, 2].map(k => (b[k] - a[k]) / 1.5), g = [-v * v * bend[0], PULL - v * v * bend[1], -v * v * bend[2]], ar = dot(g, q.r), au = dot(g, q.u); if (!q.open) w += ((ar * cos(phi) + au * sin(phi)) * .714 / (PIPE - 1) - 7 * w) * dt; phi = clamp(phi + w * dt, -1.25, 1.25); q.phi = phi; }
  return { P, ds, rings, names, len: (P.length - 1) * ds, time: tau };
}
const spot = (T, s) => { const n = T.P.length - 1, i = s / T.ds; if (i <= 0) return { ...T.P[0], p: plus(T.P[0].p, T.P[0].f, s) }; if (i >= n) { const e = T.P[n], f = [sin(e.yaw), 0, -cos(e.yaw)]; return { ...e, p: plus(e.p, f, s - T.len) }; } const a = T.P[floor(i)], b = T.P[floor(i) + 1], k = i - floor(i); return { p: blend(a.p, b.p, k), f: blend(a.f, b.f, k), u: blend(a.u, b.u, k), r: blend(a.r, b.r, k), phi: mix(a.phi, b.phi, k), v: mix(a.v, b.v, k) }; };
class Mesh {                             // everything that stands in the room is one list of triangles
  constructor() { this.v = []; this.i = []; }
  skin(rows, kind, wrap = false) { const n = rows[0].length, at = this.v.length / 12; for (const row of rows) for (const q of row) this.v.push(...q, kind); for (let j = 0; j < rows.length - (wrap ? 0 : 1); j++) for (let k = 0; k < n - 1; k++) { const a = at + j * n + k, b = at + (j + 1) % rows.length * n + k; this.i.push(a, b, a + 1, a + 1, b, b + 1); } }   // a corner: place, direction, how dark it is there, two numbers for the pattern, two spare ones, what it is made of
  lathe(x, y, z, line, kind, a = 0, b = 0, sides = 18) { this.skin(line.map(([r, h, nr, nh, dark = 1]) => Array.from({ length: sides + 1 }, (_, k) => { const c = cos(k / sides * 2 * PI), s = sin(k / sides * 2 * PI); return [x + r * c, y - h, z + r * s, nr * c, -nh, nr * s, dark, h, a, b, 0]; })), kind); }
  hoop(c, u, r, big, thin, kind) { const f = cross(r, u); this.skin(Array.from({ length: 41 }, (_, j) => { const a = j / 40 * 2 * PI, d = plus(r.map(v => v * cos(a)), u, sin(a)); return Array.from({ length: 11 }, (_, k) => { const b = k / 10 * 2 * PI, n = plus(d.map(v => v * cos(b)), f, sin(b)); return [...plus(plus(c, d, big), n, thin), ...n, 1, a * 6, 0, 0, 0]; }); }), kind); }
}
const TRACK = 0, POST = 1, HOOP = 2, GLASS = 4, SIDE = 5;
function profile() {                     // the track cut across: inside, round edge, outside, round edge
  const wall = .25, out = [], A = 84 * DEG, add = (x, y, nx, ny, dark, u) => out.push([x, y, nx, ny, dark, u]); for (let i = 0; i <= 12; i++) { const a = mix(-A, A, i / 12); add(sin(a) * PIPE, -cos(a) * PIPE, -sin(a), cos(a), mix(.62, 1, abs(a / A) ** 1.5), a * PIPE); }
  const lip = (s, from) => { for (let i = 1; i < 4; i++) { const b = mix(0, PI, i / 4), m = PIPE + wall / 2, dx = sin(A) * s, dy = -cos(A), k = from ? cos(b) : -cos(b), up = sin(b), nx = -dx * k * -1 * (from ? -1 : 1), ny = 0; const t = [cos(A) * s, sin(A)], n = [-dx * cos(from ? b : PI - b) + t[0] * up, -dy * cos(from ? b : PI - b) + t[1] * up]; add(dx * m + n[0] * wall / 2, dy * m + n[1] * wall / 2, n[0], n[1], 1, 3 + i * .1); } };
  lip(1, true); for (let i = 0; i <= 10; i++) { const a = mix(A, -A, i / 10); add(sin(a) * (PIPE + wall), -cos(a) * (PIPE + wall), sin(a), -cos(a), .82, 4 + a * PIPE); } lip(-1, false); out.push(out[0]); return out;
}
const PROFILE = profile();
function build3d(R, T, wallA, wallB, any, who) {
  const m = new Mesh(), { P, ds, rings } = T, tall = P.reduce((v, q) => max(v, q.p[1]), 0), floor_ = max(tall, wallB.o[1] + H) + 9 * R; let run_ = [];
  const flush = () => { if (run_.length > 1) m.skin(run_, TRACK); run_ = []; };
  P.forEach((q, i) => { if (q.open && !(P[i - 1] && !P[i - 1].open)) { flush(); return; } if (i % 2 && i !== P.length - 1 && !q.open) return; const c = plus(q.p, q.u, (PIPE - 1) * R); run_.push(PROFILE.map(([x, y, nx, ny, dark, u]) => { const n = [0, 1, 2].map(k => q.r[k] * nx + q.u[k] * ny); return [c[0] + (q.r[0] * x + q.u[0] * y) * R, c[1] + (q.r[1] * x + q.u[1] * y) * R, c[2] + (q.r[2] * x + q.u[2] * y) * R, ...n, dark, u, q.s / R, 0, 0]; })); if (q.open) flush(); }); flush();
  const near = (x, z, y, i, room) => P.some((q, j) => (j & 1) === 0 && abs(j - i) > 16 && q.p[1] > y - 2 * R && (q.p[0] - x) ** 2 + (q.p[2] - z) ** 2 < room * room);
  for (let i = 8, last = -99; i < P.length; i++) { const q = P[i]; if (q.open || (i - last) * .25 < 9 || q.u[1] > -.72 || near(q.p[0], q.p[2], q.p[1], i, 3.2 * R)) continue; last = i; const c = -q.u[1], h = floor_ - q.p[1] - ((PIPE - 1 + .65) / c + .75 * sqrt(1 / (c * c) - 1) + .04) * R;   // it ends right under the track, also where that is steep
    m.lathe(q.p[0], floor_, q.p[2], [[1.5 * R, 0, 1, 0, .6], [1.5 * R, .3 * R, 1, 0], [1.5 * R, .3 * R, 0, 1], [.42 * R, .5 * R, .5, .85, .8], [.42 * R, .5 * R, 1, 0, .8], [.42 * R, h - .9 * R, 1, 0], [.42 * R, h - .9 * R, .8, -.6], [.75 * R, h - .25 * R, .8, -.6], [.75 * R, h, 1, 0]], POST); }
  for (const i of rings) { const q = P[i]; m.hoop(plus(q.p, q.u, 2.4 * R), q.u, q.r, 6 * R, .34 * R, HOOP); }
  for (const w of [wallA, wallB]) for (const [x0, y0, x1, y1] of [[0, 0, W, 0], [W, 0, W, H], [W, H, 0, H], [0, H, 0, 0]]) { const n = plus(w.r.map(v => v * sign(y1 - y0)), w.d, -sign(x1 - x0)); m.skin([0, -.5 * R].map(z => [[x0, y0], [x1, y1]].map(([x, y]) => [...plus(plus(plus(w.o, w.r, x), w.d, y), w.n, z), ...n, 1, 0, 0, 0, 0])), SIDE); }
  // his other projects stand along the way
  const all = [...(pages.get('work')?.el.querySelectorAll('.glassy') || [])].filter(a => keyOf(a.href) !== who).map(a => a.querySelector('.ball')), put_ = []; for (let i = all.length - 1; i > 0; i--) { const j = floor(any() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; } for (let k = 0, tries_ = 0; k < min(9, all.length) && tries_ < 90; tries_++) { const q = P[floor(any() * P.length)], b = 3 * R + any() * 1.7 * R, d = (any() < .5 ? -1 : 1) * (b + 5 * R + any() * 9 * R), h = unit([q.f[0], 0, q.f[2]]), x = q.p[0] - h[2] * d, z = q.p[2] + h[0] * d, y = q.p[1] - (any() * 7 - 3) * R; if (P.some((v, j) => (j & 3) === 0 && hypot(v.p[0] - x, v.p[1] - y, v.p[2] - z) < b + 5.4 * R) || put_.some(v => hypot(v[0] - x, v[2] - z) < (b + v[3]) * 1.4)) continue;
    const to = [x - wallB.eye[0], 0, z - wallB.eye[2]], far = dot(to, wallB.n); if (far > -2 * DIST && far < DIST * 1.3 && abs(dot(to, wallB.r)) < W * .8 || z > -6 * R) continue; put_.push([x, y, z, b]); const slot = slotOf(all[k++].src), h_ = floor_ - y - b; m.lathe(x, y, z, Array.from({ length: 23 }, (_, j) => { const a = -PI / 2 + j / 22 * PI; return [b * cos(a), b * sin(a), cos(a), sin(a), 1]; }), GLASS, slot, b, 44); m.lathe(x, floor_, z, [[2.4 * R, 0, 1, 0, .6], [2.4 * R, .4 * R, 1, 0], [2.4 * R, .4 * R, 0, 1], [.7 * R, .8 * R, .5, .85, .8], [.7 * R, .8 * R, 1, 0, .8], [.7 * R, h_ - R, 1, 0], [b * .62, h_ + .15 * b, .7, -.7]], POST); m.lathe(x, floor_, z, Array.from({ length: 9 }, (_, j) => { const a = j / 8 * 2 * PI; return [b * .66 + .34 * R * cos(a), h_ + .22 * b + .34 * R * sin(a), cos(a), sin(a), 1]; }), TRACK, 1e4, 0, 30); }
  return { v: new Float32Array(m.v), i: new Uint32Array(m.i), floor: floor_ };
}
/* The words of a page as a picture: while the walls are out in the room, the browser's own text cannot come along. */
const lines = new Map();
function toLine(font, size) { const k = font + size; if (!lines.has(k)) { const d = h('div', { style: `position:fixed;left:0;top:0;visibility:hidden;white-space:pre;line-height:3;font:${font}` }); d.style.lineHeight = 3; d.innerHTML = '<span>x</span><i style="display:inline-block;width:1px;height:1px"></i>'; box.append(d); lines.set(k, d.lastChild.getBoundingClientRect().bottom - d.firstChild.getBoundingClientRect().top); d.remove(); } return lines.get(k); }
function words(p) {
  const el = p.el, s = min(dpr, 2), c = make('canvas', { width: ceil(W * s), height: ceil(H * s) }), g = c.getContext('2d'), range = document.createRange(), clear = v => v === 'transparent' || /, 0\)$/.test(v); g.scale(s, s); g.textBaseline = 'alphabetic';
  const walk = e => {
    const cs = getComputedStyle(e), r = e.getBoundingClientRect(); if (cs.display === 'none' || r.width < 2 || r.bottom < -40 || r.top > H + 40 || cs.opacity === '0' || e.matches('.hid,.run,.ball,.hole,.cup')) return; g.save(); if (e.matches('.sheet')) { g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip(); } const round_ = parseFloat(cs.borderTopLeftRadius) || 0;
    if (!clear(cs.backgroundColor) && e !== el) { g.fillStyle = cs.backgroundColor; g.beginPath(); g.roundRect(r.left, r.top, r.width, r.height, cs.borderTopLeftRadius.includes('%') ? r.width / 2 : min(round_, r.height / 2)); g.fill(); } if (parseFloat(cs.borderTopWidth) && !clear(cs.borderTopColor)) { g.strokeStyle = cs.borderTopColor; g.lineWidth = parseFloat(cs.borderTopWidth); g.beginPath(); g.roundRect(r.left + 1, r.top + 1, r.width - 2, r.height - 2, min(round_, r.height / 2)); g.stroke(); }
    if (e.tagName === 'IMG' && e.complete && e.naturalWidth) { const fit = cs.objectFit === 'contain' ? min : max, k = fit(r.width / e.naturalWidth, r.height / e.naturalHeight), w = e.naturalWidth * k, q = e.naturalHeight * k; g.beginPath(); g.roundRect(r.left, r.top, r.width, r.height, round_); g.clip(); g.drawImage(e, r.left + (r.width - w) / 2, r.top + (r.height - q) / 2, w, q); } if (e.tagName === 'CANVAS' && e.width) g.drawImage(e, r.left, r.top, r.width, r.height);
    for (const n of e.childNodes) if (n.nodeType === 1) walk(n); else if (n.nodeType === 3 && n.data.trim() && !clear(cs.color)) {
      const size = parseFloat(cs.fontSize), font = `${cs.fontWeight} ${size}px "Senvor Jost"`, down = toLine(font, size), side = cs.writingMode.startsWith('vertical'); g.font = font; g.fillStyle = cs.color; const under = getComputedStyle(e.closest('a,b') || e);
      if (side) { range.selectNodeContents(n); const q = range.getBoundingClientRect(); g.save(); g.translate(q.left + q.width / 2, q.top); g.rotate(PI / 2); g.textBaseline = 'middle'; g.fillText(n.data.trim(), 0, 0); g.restore(); continue; }
      for (const m of n.data.matchAll(/[^\s-]+-*|-+/g)) { range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length); const q = range.getClientRects()[0]; if (!q || q.bottom < 0 || q.top > H) continue; g.fillText(m[0], q.left, q.top + down); }
      if (under.textDecorationLine.includes('underline')) { range.selectNodeContents(n); g.fillStyle = under.textDecorationColor; for (const q of range.getClientRects()) g.fillRect(q.left, q.top + down + size * .17, q.width, parseFloat(under.textDecorationThickness) || 1.5); }
    }
    g.restore();
  };
  walk(el); return c;
}
const shots = [], room_ = {};
function shoot(i, p, sc, ex, ey, age, rolling) {   // one page, printed words and all, as a picture on the wall of the room
  const w = canvas.width, q = canvas.height; let s = shots[i]; if (!s || s.w !== w || s.h !== q) { if (s) { gl.deleteTexture(s.tex.t); gl.deleteFramebuffer(s.fb); } const t = texture(4, gl.LINEAR_MIPMAP_LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, q, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const more = tex.fine; if (more) gl.texParameterf(gl.TEXTURE_2D, more.TEXTURE_MAX_ANISOTROPY_EXT, min(8, gl.getParameter(more.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0); s = shots[i] = { tex: t, fb, w, h: q }; }
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null); picture_(p.plan, sc, ex, ey, age, s.fb, rolling);
  const t = room_.words ??= texture(4); bind(t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, words(p)); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); run(prog.words, vao.quad); gl.disable(gl.BLEND); bind(s.tex); gl.generateMipmap(gl.TEXTURE_2D); return s;
}
function hall() {                        // the picture the room is painted into, with smooth edges
  const w = canvas.width, q = canvas.height; if (room_.w === w && room_.h === q) return; for (const k of ['fb', 'flat']) if (room_[k]) gl.deleteFramebuffer(room_[k]); for (const k of ['color', 'depth']) if (room_[k]) gl.deleteRenderbuffer(room_[k]); if (room_.tex) gl.deleteTexture(room_.tex.t);
  const n = min(4, gl.getParameter(gl.MAX_SAMPLES)); room_.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, room_.fb); for (const [k, form, at_] of [['color', gl.RGBA8, gl.COLOR_ATTACHMENT0], ['depth', gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { room_[k] = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, room_[k]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, form, w, q); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at_, gl.RENDERBUFFER, room_[k]); }
  room_.tex = texture(1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, q, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); room_.flat = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, room_.flat); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, room_.tex.t, 0); room_.w = w; room_.h = q;
}
const K = new Float32Array(80), HIGHNOON = unit([-.46, -1, .40]);   // the lamp of the room
function hang(R) {                       // hands the room to the graphics card, and paints its shadows once: nothing in it moves but the marble
  const { v, i } = R.mesh, a = unit(cross(HIGHNOON, [0, 0, 1])), b = cross(HIGHNOON, a), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < v.length; k += 12) for (const [n, d] of [a, b, HIGHNOON].entries()) { const q = v[k] * d[0] + v[k + 1] * d[1] + v[k + 2] * d[2]; if (q < lo[n]) lo[n] = q; if (q > hi[n]) hi[n] = q; }
  R.sun = [a, b, HIGHNOON.map(q => -q)].map((d, n) => { const l = n === 2 ? -hi[2] : lo[n], u = n === 2 ? -lo[2] : hi[n], pad = (u - l) * .01 + 2, k = 1 / (u - l + 2 * pad); return [d[0] * k, d[1] * k, d[2] * k, (pad - l) * k]; });
  const V = room_.vao ??= gl.createVertexArray(), B = room_.vb ??= gl.createBuffer(), I = room_.ib ??= gl.createBuffer(); gl.bindVertexArray(V); gl.bindBuffer(gl.ARRAY_BUFFER, B); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, I); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); for (const [at_, n, off] of [[5, 3, 0], [6, 3, 12], [7, 4, 24], [4, 2, 40]]) { gl.enableVertexAttribArray(at_); gl.vertexAttribPointer(at_, n, gl.FLOAT, false, 48, off); } R.count = i.length;
  const size = W < 700 ? 1024 : 2048; if (!room_.sun) { const t = room_.sun = texture(6); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); room_.sunfb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, room_.sunfb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); t.size = size; }
  R.sun.forEach((q, n) => K.set(q, (13 + n) * 4)); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, room_.sunfb); gl.viewport(0, 0, room_.sun.size, room_.sun.size); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); gl.useProgram(prog.dusk.p); gl.uniform4fv(prog.dusk.K, K); gl.drawElements(gl.TRIANGLES, R.count, gl.UNSIGNED_INT, 0); gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
const FLY = .56;                         // seconds from the end of the track to the wall
function plot(from, to, link, way = 1) { // gets everything for a ride ready
  const a = pages.get(from), b = pages.get(to); if (!a || !b) return null; wallOf(a); wallOf(b); const any = dice(from + '>' + to), R = 44 * HZ, sc = a.el.scrollTop, work = pages.get('work'), mid_ = [W / 2, H / 2], eyeA = way > 0 ? eyeAt() : mid_, eyeB = way > 0 ? mid_ : eyeAt(); if (way > 0) b.el.scrollTop = 0; const sb = b.el.scrollTop, isWork = k => !(k in PART), ballOf = (p, key) => p.key === 'work' ? p.plan.stay.find(s => s.a && keyOf(s.a.href) === key) : p.key === key ? p.plan.own : null;
  // which marble goes: a project's own one, or one of glass
  const who = isWork(to) ? to : isWork(from) ? from : null, start = who && ballOf(a, who), end = who && ballOf(b, who), pic = who && [...(work?.el.querySelectorAll('.glassy') || [])].find(q => keyOf(q.href) === who)?.querySelector('.ball').src, tint = floor(any() * glassy.length), hole = !start && link && a.plan.holes.find(o => o.a === link), at_ = link && !start && !hole ? link.closest('.page') ? place(link) : link.getBoundingClientRect() : null;
  const P0 = start ? [start.x, start.y - sc, start.z] : hole ? [hole.x, hole.y - sc, -10] : at_ ? [at_.x + (at_.w ?? at_.width) / 2, at_.cx ? at_.cy - sc : at_.y + at_.height / 2, 20] : [W / 2 + (any() - .5) * W * .3, -60, 40], r0 = start ? start.r : hole ? hole.r * .7 : at_ ? 14 * HZ : R * .8, xs = clamp(P0[0], W * .2, W * .8), z0 = (hole ? -1.3 : 1.2) * R, from_ = [xs, H + 7 * R - 3 * R * .616, z0 + 3 * R * .788], T = track(R, from_, any), E = T.P.at(-1), fh = [sin(E.yaw), 0, -cos(E.yaw)], rh = [cos(E.yaw), 0, sin(E.yaw)];
  const gap = max(16 * R, DIST * .5), mid = plus(E.p, fh, gap); mid[1] = E.p[1] - H / 2 - 2.4 * R; const wall = (o, r, n) => ({ o, r, d: [0, 1, 0], n }), A = wall([0, 0, 0], [1, 0, 0], [0, 0, 1]), n = fh.map(v => -v), B = wall(plus(plus(mid, rh, -W / 2), [0, 1, 0], -H / 2), rh, n); B.eye = plus(mid, n, DIST);
  const feed_ = b.plan.feeds[0], P1 = end ? [end.x, end.y - sb, end.z] : [clamp(feed_?.x ?? W / 2, 30, W - 30), top + 34 * HZ, deepOf()], r1 = end ? end.r : b.plan.size, onB = q => plus(plus(plus(B.o, B.r, q[0]), B.d, q[1]), B.n, q[2]), land_ = 3 * R, i0 = round(land_ / T.ds), t0 = T.P[i0].t, tl = .44 + .2 * clamp((from_[1] - P0[1]) / 900, 0, 1), speed = max(.9, T.time - t0) / clamp(T.len / R / 68, 1.7, 2.6), te = tl + (T.time - t0) / speed;
  if (start) start.gone = true; shoot(0, a, sc, eyeA[0], eyeA[1] + sc, 99, way > 0); if (end) end.gone = true; shoot(1, b, sb, eyeB[0], eyeB[1] + sb, 99, way < 0); stale = true;
  const me = { a, b, from, to, link, R, T, A, B, P0, P1: onB(P1), at1: P1, r0, r1, start, end, hole, tl, te, t0, i0, speed, sc, sb, eyeA, eyeB, gap, end_: te + FLY + .2, who, slot: pic ? slotOf(pic) : 0, tint, t: 0, way, pace: rides > 6 ? 1.5 : rides > 2 ? 1.25 : 1 }; me.mesh = build3d(R, T, A, B, any, who); hall(); hang(me); if (way < 0) me.t = me.end_; me.drop = (E.p[1] - from_[1]) / R; me.low = T.P.reduce((v, q) => max(v, q.p[1]), 0); return me;
}
const along = (R, t) => {                // where on the track the marble is at a moment, also a bit before and after
  const P = R.T.P; if (t <= R.tl) return 3 * R.R - (R.tl - t) * R.speed * P[R.i0].v * R.R; const u = R.t0 + (t - R.tl) * R.speed; if (t >= R.te) return R.T.len + (t - R.te) * R.speed * P.at(-1).v * R.R * .8; let lo = 0, hi = P.length - 1; while (hi - lo > 1) { const m = lo + hi >> 1; if (P[m].t <= u) lo = m; else hi = m; } return R.T.ds * (lo + clamp((u - P[lo].t) / (P[hi].t - P[lo].t || 1), 0, 1));
};
function heroAt(R, t) {                  // the marble you follow
  const S = R.R, s = along(R, t), q = spot(R.T, clamp(s, 0, R.T.len)), phi = q.phi || 0, on = [0, 1, 2].map(k => q.p[k] + q.u[k] * (PIPE - 1) * S + (q.r[k] * sin(phi) - q.u[k] * cos(phi)) * (PIPE - 1) * S); let p = on, r = S, seen_ = true;
  if (t < R.tl) { const u = clamp(t / R.tl, 0, 1), to = R.T.P[R.i0].p, hop = R.hole ? 0 : 1.3 * S; p = [mix(R.P0[0], to[0], u), R.P0[1] + (to[1] - R.P0[1]) * u * u - hop * 4 * u * (1 - u) * (1 - u), mix(R.P0[2], to[2], ease(0, 1, u)) + (R.hole ? 0 : 2.6 * S * sin(PI * min(1, u * 1.15)) * (u < .87 ? 1 : 0))]; r = mix(R.r0, S, ease(.05, .7, u)); seen_ = !R.hole || p[1] > H - r; }
  else if (t > R.te) { const u = clamp((t - R.te) / FLY, 0, 1), a = R.T.P.at(-1).p; p = blend(a, R.P1, u); p[1] -= 4 * u * (1 - u) * 2.2 * S; r = mix(S, R.r1, ease(.1, 1, u)); }
  return { p, r, s, seen: seen_, q };
}
const between = (a, b, k) => k <= 0 ? a : k >= 1 ? b : { p: blend(a.p, b.p, k), f: unit(blend(a.f, b.f, k)), u: blend(a.u, b.u, k), F: exp(mix(Math.log(a.F), Math.log(b.F), k)), x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) };
const facing = (w, ex, ey) => ({ p: plus(plus(plus(w.o, w.r, ex), w.d, ey), w.n, DIST), f: w.n.map(v => -v), u: [0, -1, 0], F: DIST, x: ex - W / 2, y: ey - H / 2 });
function camera(R, t) {
  const S = R.R, s = along(R, t), end = R.T.len - DIST + R.gap, w = 5 * S, x = (end - s + 8.6 * S) / w, from = end - (x > 30 ? x : Math.log(1 + exp(x))) * w, back = [0, 0, 0], up = [0, 0, 0]; for (let k = -2; k <= 2; k++) { const q = spot(R.T, from + k * 1.1 * S); for (let i = 0; i < 3; i++) { back[i] += q.p[i] / 5; up[i] += q.u[i] / 5; } } const later = spot(R.T, s + (W < H ? 1.5 : 5.5) * S), u = unit(plus(up, [0, -1, 0], .4)), p = plus(back, u, 4.1 * S), aim = plus(later.p, later.u, .6 * S); let c = { p, f: unit(plus(aim, p, -1)), u, F: max(.62 * W, .52 * H), x: 0, y: 0 };
  const k0 = ease(.02, R.tl + .24, t), k1 = ease(R.te - .5, R.te + FLY + .10, t); if (k0 < 1) { const a = facing(R.A, ...R.eyeA), me = heroAt(R, t); c = between(a, c, k0); const look = unit(plus(me.p, c.p, -1)); c.f = unit(blend(c.f, look, .55 * sin(PI * k0) * (me.seen ? 1 : .4))); } const k2 = ease(R.te - 1.1, R.te - .25, t); if (k2 > 0) { const me = heroAt(R, t), goal = plus(plus(R.B.o, R.B.r, W / 2), R.B.d, H * .5), to = q => unit(plus(q, c.p, -1)); c = { ...c, f: unit(blend(c.f, blend(to(me.p), to(goal), .5), k2)) }; } if (k1 > 0) c = between(c, facing(R.B, ...R.eyeB), k1); return c;
}
function drawRide(R) {
  $('hud').style.opacity = (ease(.45, .85, R.t) * (1 - ease(R.te - .4, R.te, R.t))).toFixed(2);
  const c = camera(R, R.t), me = heroAt(R, R.t), f = c.f, r = unit(cross(c.u, f)), d = cross(r, f).map(v => v), down = dot(d, c.u) > 0 ? d.map(v => -v) : d, S = R.R, px = 1 / (dpr * wide), fog = coat.wall.map(v => v * .60);
  K.set([...c.p, c.F, ...r, W, ...down, H, ...f, dot(plus(me.p, c.p, -1), f), c.x, c.y, px, clock, ...HIGHNOON, coat.sun, ...fog, 1 / (150 * S), ...me.p, me.seen ? me.r : .001, ...coat.rail, coat.room, ...coat.pin, R.mesh.floor, ...coat.cap, S, ...coat.plate, 4.4 * S, ...coat.wall, coat.glow], 0); R.sun.forEach((q, n) => K.set(q, (13 + n) * 4));
  const use = q => { gl.useProgram(q.p); gl.uniform4fv(q.K, K); }; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); bind(room_.sun); bind(tex.pics); gl.bindFramebuffer(gl.FRAMEBUFFER, room_.fb); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); use(prog.sky); gl.bindVertexArray(vao.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  use(prog.pane); for (const [w, s] of [[R.A, shots[0]], [R.B, shots[1]]]) { K.set([...w.o, 0, ...w.r, 0, ...w.n, 0], 64); gl.uniform4fv(prog.pane.K, K); bind(s.tex); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } use(prog.solid); gl.bindVertexArray(room_.vao); gl.drawElements(gl.TRIANGLES, R.count, gl.UNSIGNED_INT, 0); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, room_.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, room_.flat); gl.blitFramebuffer(0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); bind(room_.tex);
  const see = v => [dot(v, r), dot(v, down), -dot(v, f)], [X, Y, Z] = see(plus(me.p, c.p, -1)), ex = W / 2 + c.x, ey = H / 2 + c.y, sun = see(HIGHNOON); U.set([ex, ey, c.F, clock, W, H, 0, px, 0, 0, 0, 0, 1, 1, 1, 1, ...LAMP, coat.sun, coat.room, ...coat.wall, coat.glow, ...coat.rail, 1e6, ...coat.pin, 0, ...coat.cap, 0, ...coat.plate, HZ, 1, 0, 0, 0, ...sun, 0], 0); run(prog.copy, vao.quad);
  if (!me.seen || -Z < 14) return; const a = -me.s / S, q = me.q, ca = cos(a), sa = sin(a), y_ = see(plus(q.u.map(v => -v * ca), q.f, sa)), z_ = see(plus(q.f.map(v => -v * ca), q.u, -sa)), x_ = see(q.r), g = glassy[R.tint]; stock.set([ex + X, ey + Y, c.F + Z, me.r, ...(R.who ? tilt(R, me, see) : turnOf(x_, y_, z_)), ...(R.who ? [1, 1, 1] : g[0]), R.who ? 3 : 0, ...(R.who ? [1, 1, 1] : g[1]), R.slot], 0);
  fill(1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); run(prog.ball, vao.ball, 1); gl.disable(gl.BLEND); gl.bindVertexArray(null);
}
const tilt = (R, me, see) => { const u = see(me.q.u), on = ease(R.tl * .5, R.tl, R.t) * (1 - ease(R.te, R.te + FLY * .7, R.t)), a = atan2(u[0], -u[1]) * on * .8; return [0, 0, sin(a / 2), cos(a / 2)]; };
function turnOf(x, y, z) {               // three directions as one rotation
  const t = x[0] + y[1] + z[2]; let q; if (t > 0) { const s = .5 / sqrt(t + 1); q = [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, .25 / s]; } else if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * sqrt(max(1e-6, 1 + x[0] - y[1] - z[2])); q = [.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } else if (y[1] > z[2]) { const s = 2 * sqrt(max(1e-6, 1 + y[1] - x[0] - z[2])); q = [(y[0] + x[1]) / s, .25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } else { const s = 2 * sqrt(max(1e-6, 1 + z[2] - x[0] - y[1])); q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, .25 * s, (x[1] - y[0]) / s]; } const l = hypot(...q) || 1; return q.map(v => v / l);
}
function start(R) {
  if (!R) return; ride = R; now = null; at = null; hot = null; hand = null; box.classList.add('riding'); for (const q of pages.values()) q.el.classList.remove('now'); const drop_ = R.drop * .8, v = sqrt(10 / 7 * 9.81 * drop_ / 100);   // the marbles are 16 mm across, like the ones you can buy
  $('goal').textContent = R.way > 0 ? R.b.el.querySelector('h1').textContent : R.a.el.querySelector('h1').textContent; $('fact').textContent = `This track drops ${drop_.toFixed(0)} cm. A 16 mm glass marble reaches ${v.toFixed(1)} m/s on it, and a heavier one would be no faster.`; $('hud').hidden = false; hear(); wake();
}
function move(dt) {                      // the ride goes on
  const R = ride; if (!R) return; const was = R.t; R.pace += (R.pace > 3.5 ? 4 - R.pace : R.pace > 1.5 ? 1.5 - R.pace : 0) * min(1, dt * .8); R.t += dt * R.pace * R.way; const by = v => was < v && R.t >= v || was > v && R.t <= v;
  if (by(R.tl)) thud(.8); if (by(R.te + FLY)) thud(1); for (const i of R.T.rings) if (by(R.tl + (R.T.P[i].t - R.t0) / R.speed)) whoosh(); if (R.t >= R.end_) land(R, R.to, R.sb); else if (R.t <= 0) land(R, R.from, R.sc);
}
function land(R, key, sc) {              // and is over
  since = performance.now(); const there = key === R.to, e = there ? R.eyeB : R.eyeA; eye.x = (e[0] - W / 2) / (W * .62); eye.y = (e[1] - H / 2) / (H * .62); settle(key, sc); born = -99; for (const f of now.plan.feeds) f.next = clock + f.every * any(.2, 1);
  if (there && !R.end && ready) put(R.at1[0], R.at1[1], R.r1, { vx: any(-20, 20), tint: R.tint, own: 1 });
}

/* ---------- 12. Going somewhere ---------- */
let landings = 0, keys = false, rides = 0, slow = 0; const been = []; try { slow = +sessionStorage.getItem('marble-slow') || 0; } catch {}
const plainly = () => still.matches || slow > 1 || !ready || !!flat;
function settle(key, scroll = 0) {       // stand on a page
  const p = now = pages.get(key); at = key; ride = null; pull = 0; pan.v = 0; pan.to = null; M.n = 0; held.i = -1; hand = null; hot = null; box.classList.remove('riding'); $('hud').hidden = true; for (const q of pages.values()) q.el.classList.toggle('now', q === p); p.el.scrollTop = scroll; document.title = p.title; if (been.at(-2) === key) been.pop(); else if (been.at(-1) !== key) been.push(key);
  for (const a of bar.querySelectorAll('nav a')) { const k = keyOf(a.href); if (k === key) a.setAttribute('aria-current', 'page'); else if (k === 'work' && !(key in PART)) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
  if (keyOf(location.href) !== key) try { if (paths) history[landings ? 'pushState' : 'replaceState'](null, '', addressOf(key)); else location.hash = addressOf(key); } catch {}
  const told = p.el.querySelector('#told'); if (told) told.textContent = says(told); wallOf(p); for (const f of p.plan.feeds) f.next = undefined; for (const b of p.plan.stay) b.gone = false; stale = true; if (landings++ && keys) p.el.focus({ preventScroll: true }); touched = clock; wake();
  setTimeout(() => { if (now === p && !ride) for (const k of [nextOf(key), lastOf(key)]) load(k).catch(() => {}); }, 700); if (ready && wide < SOFT) sharp(SOFT);   // the ride is over
}
const says = e => still.matches || flat ? e.dataset.says.replace(/,? (click it )?and ride along.*$/, ', $1to open it.').replace('marble, to', 'marble to') : e.dataset.says;   // no ride, no promise
const linkTo = (p, key) => [...p.el.querySelectorAll('.glassy,.drop,a[href]')].find(a => !a.target && keyOf(a.href) === key && a.offsetWidth > 1);
async function go(key, link = null, back = false) {   // a click, or the wheel. back: the way you came, in reverse
  if (ride) { ride.pace = 4; return; } if (key === at) { pan.to = 0; return; }
  const from = at; let p; try { p = await load(key); } catch { location.href = window.marble.address(key); return; } if (ride || at !== from) return;
  if (plainly()) { const flip = () => { settle(key); born = clock; }; if (document.startViewTransition && !still.matches) document.startViewTransition(flip); else flip(); return; }
  await Promise.race([Promise.all([...pics.values(), ...[...p.el.querySelectorAll('.hero')].map(i => i.decode().catch(() => {}))]), pause(400)]); if (ride || at !== from) return;
  if (!prog.solid) { settle(key); born = clock; return; }   // the big room is still being got ready
  if (back) start(plot(key, from, linkTo(p, from), -1)); else start(plot(from, key, link && (main.contains(link) || bar.contains(link)) ? link : null)); rides++;
}

/* ---------- 13. Hands: pointer, wheel, fingers, keys ---------- */
let hot = null, touched = 0;             // the link under the hand; when somebody last did something
function point(a, byFinger) {
  if (a === hot) return; hot = a; const told = $('told'); if (told && at === 'work' && !byFinger) { const g = a?.matches('.glassy') ? a : null; told.replaceChildren(...(g ? [h('b', {}, g.querySelector('b').textContent), ' ' + g.dataset.line + (g.dataset.made ? ' Made with ' + g.dataset.made + '.' : '')] : [says(told)])); } if (a?.matches('.drop') && !byFinger && now?.plan && ready && !still.matches && M.n < now.plan.most) { const o = now.plan.holes.find(q => q.a === a); if (o) put(o.x + any(-8, 8), o.y - 96 * HZ, now.plan.size, { z: 120 * HZ, vz: -120, own: 1 }); }   // point at a funnel and a marble falls in
  if (a) { const k = keyOf(a.href); if (k) setTimeout(() => { if (hot === a) load(k).catch(() => {}); }, 90); } wake();
}
const linkAt = e => e.target.closest?.('.glassy,.drop,.bin') || null, bare = t => !!t.closest?.('#marble') && !t.closest('a,button,input,select,label,dialog,.sheet,header,p,h2,dt,dd,.cups li');   // the wall itself, not a text or a button
box.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) point(linkAt(e)); }); box.addEventListener('focusout', () => point(null));
const scrolls = (el, d) => d > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1.5 : el.scrollTop > 0;
const pan = { to: null, v: 0 }; let pull = 0, pulled = 0, since = 0;
function onward(d) { const to = d > 0 ? nextOf(at) : been.at(-2) || at !== 'home' && lastOf(at); if (to) go(to, null, d < 0); }   // the wheel goes on down the run, or back the way you came
let hand = null;                         // it presses the wall: a marble drops. It draws: a rail. It takes a marble and throws it.
function press(id, x, y, near) {
  if (!now?.plan || ride || !ready) return; y += now.el.scrollTop; let i = -1, best = near; for (let k = 0; k < M.n; k++) { const d = hypot(M.x[k] - x, M.y[k] - y) - M.r[k]; if (M.into[k] < 0 && d < best) { best = d; i = k; } } hand = { id, x, y, pts: [[x, y]], grab: i }; if (i >= 0) { held.i = i; held.x = x; held.y = y; }
}
function reach(x, y) { y += now.el.scrollTop; if (hand.grab >= 0) { held.x = x; held.y = y; return; } const l = hand.pts.at(-1); if (hypot(x - l[0], y - l[1]) > 5) { hand.pts.push([x, y]); if (hand.pts.length > 2) lay(hand.pts, true); } }
function letGo() { const g = hand; hand = null; held.i = -1; if (!g || !now?.plan || g.grab >= 0) return; if (g.pts.length > 3) lay(g.pts); else if (g.pts.length < 3) put(g.x, g.y, now.plan.size * (now.plan.keep ? 1 : any(1, 1.25)), { z: 150 * HZ, vz: -200, own: 1 }); wake(); }
addEventListener('pointermove', e => {
  if (!open || e.pointerType === 'touch') return; mouse.on = true; mouse.x = e.clientX; mouse.y = e.clientY; touched = clock; if (hand && !ride) reach(e.clientX, e.clientY); else point(linkAt(e)); wake();
});
document.addEventListener('pointerleave', () => { mouse.on = false; point(null); });
addEventListener('pointerdown', e => { if (!open) return; hear(); touched = clock; const to = !ride && ready && !plainly() && e.target.closest?.('a[href]:not([target])'), key = to && keyOf(to.href); if (key && key !== at && pages.has(key)) setTimeout(() => { if (!ride && pages.has(key)) wallOf(pages.get(key)); }, 0);   // a press is a click soon: build that wall already
  if (e.pointerType !== 'touch' && !e.button && bare(e.target) && getSelection().isCollapsed) press(e.pointerId, e.clientX, e.clientY, 8); wake(); }, true);
addEventListener('pointerup', e => { if (hand && hand.id === e.pointerId) letGo(); }); addEventListener('pointercancel', e => { if (hand && hand.id === e.pointerId) { hand = null; held.i = -1; } });
addEventListener('wheel', e => {
  if (!open || e.ctrlKey || e.target.closest?.('dialog,select')) return; const d = clamp(e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 300 : 1), -260, 260), t = performance.now(); touched = clock; wake(); if (!d) return;
  if (ride) { e.preventDefault(); if (t - since < 260) { since = t; return; } ride.way = sign(d); ride.pace = min(2.4, ride.pace + abs(d) * .004); return; }
  if (!now) return; const inner = sheetOf(e.target); if (inner && scrolls(inner, d)) { since = t; if (!inner.contains(e.target)) { e.preventDefault(); inner.scrollTop += d; } return; }
  e.preventDefault(); if (scrolls(now.el, d)) { since = t; pan.to = clamp((pan.to ?? now.el.scrollTop) + d, 0, now.el.scrollHeight - now.el.clientHeight); return; }
  if (t - since < 340) { since = t; return; } if (t - pulled > 500 || d * pull < 0) pull = 0; pulled = t; pull += d; if (abs(pull) > 210) { since = t; onward(pull); pull = 0; }   // the rest of a long scroll does not start a ride
}, { passive: false });
const sheetOf = t => { const s = t?.closest?.('.sheet') || now?.el.querySelector('.sheet'); return s && s.scrollHeight > s.clientHeight + 2 && getComputedStyle(s).overflowY !== 'visible' ? s : null; };
let finger = null, swiped = 0;
addEventListener('touchstart', e => { if (!open || e.touches.length > 1) { hand = null; held.i = -1; return; } const t = e.touches[0]; pan.v = 0; pan.to = null; touched = clock; finger = { x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, t: e.timeStamp, v: 0, way: null, over: 0, inner: e.target.closest?.('.sheet') && sheetOf(e.target) }; const a = linkAt(e); if (a) point(a, true); if (bare(e.target)) press('touch', t.clientX, t.clientY, 15); wake(); }, { passive: true });
addEventListener('touchmove', e => {
  if (!open || !finger || e.target.closest?.('dialog,input,select')) return; const t = e.touches[0], f = finger, dy = f.y - t.clientY; touched = clock;
  if (!f.way) { const dx = t.clientX - f.x0, up = f.y0 - t.clientY; if (hypot(dx, up) < 7) return; f.way = hand && (hand.grab >= 0 || abs(dx) > abs(up)) ? 'hand' : f.inner && scrolls(f.inner, up) ? 'inner' : 'page'; f.edge = !!now && !scrolls(now.el, up); if (f.way !== 'hand') { hand = null; held.i = -1; } point(null); }   // sideways draws a rail, up and down moves the page. edge: it was at its end already, so this swipe means the next one
  f.x = t.clientX; f.y = t.clientY; if (f.way === 'inner') return; if (e.cancelable) e.preventDefault(); if (!now) return; if (f.way === 'hand') { if (hand) reach(t.clientX, t.clientY); wake(); return; }
  f.v = mix(f.v, dy / max(6, e.timeStamp - f.t), .5); f.t = e.timeStamp; if (scrolls(now.el, dy)) now.el.scrollTop += dy; else f.over += dy; wake();
}, { passive: false });
const lift = e => { const f = finger; finger = null; if (!open || !f) return; if (ride) { if (f.way) ride.way = f.y0 > f.y ? 1 : -1; return; } if (f.way) swiped = performance.now(); if (hand) letGo(); if (f.way === 'page' && now) { if (f.edge && abs(f.over) > 64) onward(f.over); else pan.v = e.timeStamp - f.t < 60 ? f.v : 0; } setTimeout(() => { if (!finger) point(null); }, 700); };
addEventListener('touchend', lift); addEventListener('touchcancel', () => { finger = null; hand = null; held.i = -1; });
function glide(dt) {                     // the page moves together with the wall behind it, in the same frame
  if (!now) return; const el = now.el; box.classList.toggle('moved', el.scrollTop > 6); if (pan.to !== null) { const d = pan.to - el.scrollTop, n = d * (1 - exp(-dt * 13)); if (abs(d) < 1) { el.scrollTop = pan.to; pan.to = null; } else el.scrollTop += abs(n) < 1 ? sign(d) : n; } else if (abs(pan.v) > .02) { const n = el.scrollTop + pan.v * dt * 1000; el.scrollTop = n; pan.v *= exp(-dt * 2.6); if (n <= 0 || n >= el.scrollHeight - el.clientHeight) pan.v = 0; }
}
addEventListener('click', e => {
  if (!open || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !e.target.closest) return; const a = e.target.closest('a[href]'); if (ride) { ride.pace = 4; if (a) e.preventDefault(); return; }
  if (performance.now() - swiped < 350 && !a?.target) { e.preventDefault(); return; } if (e.target.closest('.key,button')) knock(); if (!a) return; const key = !a.target && keyOf(a.href); if (!key) return; e.preventDefault(); keys = !e.detail; go(key, a);
});
document.addEventListener('keydown', e => {
  if (!open) return; e.stopPropagation(); touched = clock;   // the shortcuts of the normal look listen further out and must not hear this
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; wake();
  if (ride) { if (/^(Escape|Enter| )$/.test(e.key)) { e.preventDefault(); ride.pace = 4; } else if (/^Arrow(Up|Left)$|^PageUp$/.test(e.key)) ride.way = -1; else if (/^Arrow(Down|Right)$|^PageDown$/.test(e.key)) ride.way = 1; return; }
  const d = { ArrowDown: 70, ArrowUp: -70, PageDown: H * .8, PageUp: -H * .8, ' ': e.shiftKey ? -H * .8 : H * .8, ArrowRight: 1e4, ArrowLeft: -1e4 }[e.key]; if (!d || !now || e.key === ' ' && e.target.closest('a,button')) return; keys = true;
  if (abs(d) < 9999) { const inner = sheetOf(); if (inner && scrolls(inner, d)) { e.preventDefault(); inner.scrollBy({ top: d, behavior: 'smooth' }); return; } if (scrolls(now.el, d)) { e.preventDefault(); pan.to = clamp((pan.to ?? now.el.scrollTop) + d, 0, now.el.scrollHeight - now.el.clientHeight); return; } }
  e.preventDefault(); if (!e.repeat) onward(d);
});
addEventListener('popstate', () => { if (!open) return; const key = keyOf(location.href); if (!key || key === at) return; if (ride) { land(ride, key); return; } go(key, null, been.at(-2) === key); });
const MINE = 6;                          // so many of your own rails can hang at once
function lay(pts, soft = false) {        // a rail where you drew one
  const plan = now.plan, F = plan.field, mine = plan.mine ??= []; if (plan.pen) mine.pop(); plan.pen = soft; const q = [pts[0]]; for (const p of pts) if (hypot(p[0] - q.at(-1)[0], p[1] - q.at(-1)[1]) > 9) q.push(p); if (q.length < 2) q.push(pts.at(-1)); const prims = []; for (let i = 1; i < q.length; i++) prims.push([...q[i - 1], ...q[i]]);
  mine.push(prims); if (mine.length > MINE) mine.shift(); redraw(plan);
}
function redraw(plan) {                  // puts back what was there and hangs your rails on it again
  plan.fixed ??= plan.field.d.filter((_, i) => (i & 3) === PIN);
  const F = plan.field, old = plan.touched || [], half = 5 * HZ; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of [...old, ...plan.mine].flat()) { x0 = min(x0, p[0], p[2]); y0 = min(y0, p[1], p[3]); x1 = max(x1, p[0], p[2]); y1 = max(y1, p[1], p[3]); } if (x0 > x1) return; const v = F.window(x0 - half - FAR, y0 - half - FAR, x1 + half + FAR, y1 + half + FAR);
  for (let y = v.y; y < v.y + v.h; y++) for (let x = v.x, k = y * F.w + x; x < v.x + v.w; x++, k++) F.d[k * 4 + PIN] = plan.fixed[k]; for (const prims of plan.mine) F.solid(PIN, prims, half); plan.touched = plan.mine.slice(); patch(plan, v);
}

/* ---------- 14. Sound ---------- */
// Pins are tuned like the bars of a glockenspiel, low on the left and high on the right, so falling marbles play a little tune. Plastic clacks, glass clinks.
let audio = null, loud = true, spent = 0, spell = 0; try { loud = localStorage.getItem('marble-sound') !== 'off'; } catch {}
const sounding = () => loud && open && audio && audio.ctx.state === 'running', sideOf = x => clamp((x / W - .5) * 1.3, -.75, .75), scaleOf = n => 392 * 2 ** ([0, 2, 4, 7, 9][n % 5] / 12 + floor(n / 5));
function hear() {                        // browsers allow sound only after a click; js/look.js opens it with the press on its button
  $('sound')?.setAttribute('aria-pressed', loud); if (!loud || !open || !window.look.heard && !navigator.userActivation?.isActive) { if (!loud) audio?.ctx.suspend(); return; }
  if (!audio) try {
    const ctx = window.look.sound(), out = ctx.createGain(), limit = ctx.createDynamicsCompressor(); out.gain.value = .85; out.connect(limit).connect(ctx.destination);
    const n = ctx.sampleRate, buf = ctx.createBuffer(1, n, ctx.sampleRate), b = buf.getChannelData(0); for (let i = 0; i < n; i++) b[i] = Math.random() * 2 - 1; const air = ctx.createBufferSource(), band = ctx.createBiquadFilter(), roll_ = ctx.createGain(); air.buffer = buf; air.loop = true; band.type = 'lowpass'; band.Q.value = .3; roll_.gain.value = 0; air.connect(band).connect(roll_).connect(out); air.start(); audio = { ctx, out, buf, band, roll: roll_, busy: 0 };
  } catch { loud = false; return; }
  audio.busy = max(audio.busy, audio.ctx.currentTime + .5); if (audio.ctx.state !== 'running') audio.ctx.resume().catch(() => {});
}
const may = (cost = 1) => { if (!sounding()) return false; const t = audio.ctx.currentTime; if (t - spell > .06) { spell = t; spent = 0; } return (spent += cost) <= 7; };   // never more than a few at once
function out_(x, g) { const { ctx, out } = audio; if (!ctx.createStereoPanner) return g.connect(out); const p = ctx.createStereoPanner(); p.pan.value = sideOf(x); g.connect(p).connect(out); }
function tone(f, gain, long, x = W / 2, { to = f, wait = 0, type = 'sine' } = {}) { const { ctx } = audio, t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .003); g.gain.exponentialRampToValueAtTime(.0002, t + long); o.connect(g); out_(x, g); o.start(t); o.stop(t + long + .02); audio.busy = max(audio.busy, t + long); }
function puff(f, gain, long, x = W / 2, { q = 2.4, to = f, wait = 0 } = {}) { const { ctx, buf } = audio, t = ctx.currentTime + wait, n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = buf; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to !== f) b.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0003, t + long); n.connect(b).connect(g); out_(x, g); n.start(t, Math.random() * .8); n.stop(t + long + .02); audio.busy = max(audio.busy, t + long); }
const soft = own => own ? 1 : .36;       // the ones you dropped yourself are the loud ones
function bar_(x, v, own) { const f = scaleOf(clamp(floor(x / W * 15), 0, 14)), g = (.012 + .05 * v) * soft(own); tone(f, g, 1.1, x); tone(f * 2.756, g * .35, .3, x); tone(f * 5.404, g * .16, .1, x); }   // the partials of a struck metal bar
function clack(x, v, r, own, pin) { v = min(1, v / 900); if (!may()) return; const k = soft(own); if (pin) bar_(x, v, own); else { puff(1500 + 900 * Math.random(), (.05 + .22 * v) * k, .03, x); tone(2100 / sqrt(r), (.02 + .07 * v) * k, .05, x, { type: 'triangle' }); } }
function clink(x, v, r, own) { v = min(1, v / 900); if (!may()) return; const k = soft(own), f = 9200 / sqrt(max(r, 3)) * (.96 + .08 * Math.random()); tone(f, (.012 + .05 * v) * k, .09, x); tone(f * 1.51, (.008 + .03 * v) * k, .05, x); }
function plop(x, own) { if (!may()) return; const k = soft(own); tone(330, .16 * k, .16, x, { to: 120 }); puff(700, .09 * k, .10, x, { to: 240, q: 1.2 }); }
function knock() { hear(); if (sounding()) { puff(2300, .16, .022); tone(250, .12, .05, W / 2, { type: 'triangle' }); } }
function thud(v) { if (!sounding()) return; puff(1300, .30 * v, .05, W / 2, { to: 500 }); tone(170, .28 * v, .14, W / 2, { to: 90, type: 'triangle' }); [0, 4, 7].forEach((n, i) => tone(scaleOf(n + 5), .03 * v, .7, W * (.3 + i * .2), { wait: .02 + i * .05 })); }
function whoosh() { if (sounding()) puff(300, .12, .3, W / 2, { to: 800, q: 1.1 }); }
function drone() {                       // marbles that roll make a noise, and on the ride it is loud. Called every frame
  const t = audio.ctx.currentTime, on = sounding(); let v = 0, f = 220; if (ride && on) { const R = ride, u = ease(R.tl * .9, R.tl + .1, R.t) * (1 - ease(R.te - .02, R.te + .05, R.t)), q = spot(R.T, clamp(along(R, R.t), 0, R.T.len)); v = u * (q.open ? .25 : 1) * min(1.4, R.pace); f = min(380, 170 + (q.v || 40) * 2); } else if (on) { v = min(.22, rolling / 14 / 5200 * .5); f = 260; } rolling = 0;
  audio.roll.gain.setTargetAtTime(v * .2, t, .12); audio.band.frequency.setTargetAtTime(f, t, .15);   // a soft low rumble: louder or higher and it hisses, which hurts if (v > .003) audio.busy = t + .4; if (audio.ctx.state === 'running' && !ride && audio.busy + 2.5 < t) audio.ctx.suspend(); else if (on === false && loud && open && (v || M.n) && audio.ctx.state === 'suspended' && (window.look.heard || navigator.userActivation?.hasBeenActive) && !document.hidden) { audio.ctx.resume().catch(() => {}); audio.busy = t + .5; }
}
function sound() { loud = !loud; try { localStorage.setItem('marble-sound', loud ? 'on' : 'off'); } catch {} hear(); if (loud) setTimeout(() => sounding() && [0, 4, 7].forEach((n, i) => tone(scaleOf(n + 3), .06, .7, W * (.3 + i * .2), { wait: i * .07 })), 60); }

/* ---------- 15. On and off. js/look.js calls these. ---------- */
const icon = (id, title, inside, press) => { const b = make('button', { id, type: 'button', className: 'icon', title, onclick: press }); b.setAttribute('aria-label', title); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>`; return b; };
let made = null;
async function setUp() {
  const f = new FontFace('Senvor Jost', await window.look.get('assets/fonts/jost.woff2', 'arrayBuffer'), { weight: '100 900' }); await f.load(); document.fonts.add(f);
  bar.append(h('nav', { 'aria-label': 'Main' }, [['home', 'Home'], ['work', 'Work'], ['about', 'About'], ['contact', 'Contact']].map(([k, t]) => h('a', { href: HOME + PART[k] }, t))),
    h('div', { id: 'tools' }, icon('sound', 'Sound', '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z"/><path class="on" d="M15.4 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="off" d="M16 9.7l4.6 4.6M20.6 9.7L16 14.3"/>', sound), icon('roll', 'Filament', '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="5.6" class="wound"/><circle cx="12" cy="12" r="1.9"/><path d="M20.4 14c0 4-1.6 5.6-4.6 6.4"/>', nextRoll)));
  box.append(canvas, bar, main, h('aside', { id: 'hud', hidden: true }, h('p', { id: 'goal' }), h('p', { id: 'fact' }))); document.body.append(box); wear(roll); $('sound').setAttribute('aria-pressed', loud);
  let later = 0; addEventListener('resize', () => { clearTimeout(later); later = setTimeout(() => open && reset(), 90); }); main.addEventListener('load', e => { const el = e.target.tagName === 'IMG' && !e.target.matches('.ball') && e.target.closest('.page'); if (el) for (const p of pages.values()) if (p.el === el) { clearTimeout(p.soon); p.soon = setTimeout(() => fresh(p), 120); } }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) audio?.ctx.suspend(); else if (open) wake(); }); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = 0; }); canvas.addEventListener('webglcontextrestored', () => { cache = null; for (const p of pages.values()) p.plan = null; light().then(reset); });
}
function reset() {
  W = box.clientWidth; H = box.clientHeight; DIST = max(1200, W * .92); HZ = clamp(sqrt(W / 1280), .62, 1.15); dpr = clamp(devicePixelRatio || 1, 1, W * H > 9e5 ? 1.5 : 2); top = bar.offsetHeight; if (!ready) return;
  if (flat) { flat.width = round(W * dpr); flat.height = round(H * dpr); } else { canvas.width = round(W * dpr * wide); canvas.height = round(H * dpr * wide); } if (now) wallOf(now); stale = true; wake();
}
let asleep = true, last = 0, silent = false, busy = 0, frames = 0, easy = 0, tries = 0, crawl = 0;
const SOFT = .7;                         // fewer dots than this and the letters look broken; only a ride may go lower, there everything moves
function sharp(v) { if (flat) return; wide = v; canvas.width = round(W * dpr * wide); canvas.height = round(H * dpr * wide); stale = true; frame(0); }
function step(dt) { move(dt); glide(dt); if (audio) drone(); frame(dt); }
const quiet = () => !ride && !hand && pan.to === null && abs(pan.v) < .02 && clock - born > (still.matches ? .5 : 4) && (still.matches || clock - touched > LONG) && !stir;   // nobody has touched anything for a while and the last marble has rolled out
const LONG = 24; let stir = 0;
function tick(t) {
  if (!open || silent || document.hidden || quiet()) { asleep = true; if (open && still.matches) frame(.001); return; } requestAnimationFrame(tick); const real = (t - last) / 1000 || .016; last = t; step(clamp(real, .001, .05));
  if (real > .6) return; busy += real; if (++frames < 14) return; const each = busy / frames; busy = frames = 0; if (!ready) return;   // slow machine? draw fewer dots. Fast again? Try more, twice
  if (each > .034) { easy = 0; if (!ride && !resting && !flat) { resting = stale = true; return; } if (wide > (ride ? .45 : SOFT + .01)) sharp(max(ride ? .42 : SOFT, wide * .8)); else if (!ride && !flat && each > .07 && ++crawl > 4) flatten(); else if (ride && each > .11 && ++slow > 1) try { sessionStorage.setItem('marble-slow', 2); } catch {} } else if (each < (resting ? .021 : .0175) && wide < 1 && !ride && tries < 3 && ++easy > (resting ? 3 : 8)) { easy = 0; tries++; sharp(resting ? 1 : min(1, wide / .75)); }
}
function wake() { if (asleep && open && !silent && ready && !pouring) { asleep = false; last = performance.now(); busy = frames = 0; requestAnimationFrame(tick); } }
let pouring = false;                     // the new look still runs over the old one
window.marble = {
  async prepare(key) { await (made ??= setUp().catch(e => { made = null; throw e; })); try { await Promise.all([load(key), load('home').catch(() => {})]); } catch { key = 'home'; await load(key); } return key; },
  show(key) { open = pouring = true; box.hidden = false; landings = 0; been.length = 0; mouse.on = false; history.scrollRestoration = 'manual'; wear(roll); reset(); settle(key); born = clock; },
  async begin() { pouring = false; hear(); try { await this.lights(); } catch (e) { console.error(e); } if (!open) return; if (!ready) flatten(); reset(); born = clock; touched = clock; wake(); },
  lights: () => lighting ??= (gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })) ? light() : Promise.resolve(),
  hide() { open = false; ride = null; audio?.ctx.suspend(); box.hidden = true; dressRoot(false); },
  key: () => at || ride && ride.to, address: key => HOME + (PART[key] ?? `projects/${key}/`) + (paths || key in PART ? '' : 'index.html'),
  // for trying things out in the console
  M, put, pages, frame, step, go, camera, heroAt, plot, sharp, load, lay, wake, wear, mouse, get able() { return !!prog.solid; }, flatten, get flat() { return !!flat; }, calm(dt) { clock += dt; feed(now.plan); physics(dt, now.plan); if (now.plan.bins) slots_(now.plan, dt); }, ride_: (to, way) => start(way < 0 ? plot(to, at, linkTo(pages.get(to), at), -1) : plot(at, to, linkTo(now, to))), get now() { return now; }, get ride() { return ride; }, get ready() { return ready > 0; }, get page() { return at; }, get info() { return { wide, slow, at, asleep, n: M.n, clock }; }, hush(v = true) { silent = v; if (!v) { asleep = true; wake(); } }, reborn() { born = clock; }, dirty() { stale = true; }, feel: (x, y) => { const o = [0, 0]; return [now.plan.field.feel(x, y, o), ...o]; }
};

/* ---------- 16. What the graphics card does ---------- */
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec4 F[16];
#define EYE F[0].xy    // where the eye is, on the page
#define DIST F[0].z    // and how far in front of the wall
#define T F[0].w
#define SIZE F[1].xy
#define SCROLL F[1].z
#define PX F[1].w      // one dot of the screen
#define HIGH F[2]      // how high rails, pins, caps and plates are
#define LAMP F[4].xy   // the way to the light: this much sideways for every step away from the wall
#define SUN F[4].z
#define ROOM F[4].w
#define WALL F[5].rgb
#define GLOW F[5].w
#define RIDE F[10].x     // 1 while the marble is on its way through the big room
#define SUNNY F[11].xyz  // the way to the light as a direction
const float PI = 3.14159265;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 show(vec3 c) { c = c / (1. + max(c - .8, 0.) * .55); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
`;
const FLATV = `in vec2 at; out vec2 p; void main() { p = vec2((at.x * .5 + .5) * SIZE.x, (.5 - at.y * .5) * SIZE.y + SCROLL); gl_Position = vec4(at, 0, 1); }`;
const COPYF = `uniform sampler2D uWall; in vec2 p; out vec4 o; void main() { o = vec4(texelFetch(uWall, ivec2(gl_FragCoord.xy), 0).rgb, 1); }`;
const WALLF = `uniform sampler2D uField, uFree; in vec2 p; out vec4 o;
vec4 S(vec2 q) { return textureLod(uField, (q * F[3].x + .5) / F[3].yz, 0.); }
vec4 hi;
float shadow(vec2 q, float z) {          // walks towards the light and looks how close it gets to something
  float r = 1., up = 1.; for (int i = 0; i < 14; i++) { if (z + up > hi.x) break; vec4 s = S(q + LAMP * up); float zz = z + up, d = s.r; if (zz <= hi.y) d = min(d, s.g); if (zz <= hi.z) d = min(d, s.b); r = min(r, (d + 1.4) / (.13 * up + 2.2)); if (r < 0.) break; up += clamp(d * .85, 1.6, 9.); } return smoothstep(0., 1., r);
}
void main() {
  vec2 k = (EYE - p) / DIST; float kl = max(length(k), .001), b = clamp((F[6].w - p.x * .55 - (p.y - SCROLL) * .4) / 460., 0., 1.); b = b * b * (3. - 2. * b); hi = HIGH * b;   // a wave: the plastic grows out of the wall, layer by layer
  float z = hi.x, d = 1e3, lip = 2.6 * F[9].w, low = hi.x - 3.2 * F[9].w; int hit = -1; bool face = false; vec2 q = p; vec4 s;
  for (int i = 0; i < 13; i++) {
    q = p + k * z; s = S(q); d = 1e3; hit = -1; float a = s.r - (z > low + .01 ? lip : 0.);
    if (a < d) { d = a; hit = 0; } if (z <= hi.y + .01 && s.g < d) { d = s.g; hit = 1; } if (z <= hi.z + .01 && s.b < d) { d = s.b; hit = 2; } if (z <= hi.w + .01 && s.a < d) { d = s.a; hit = 3; }
    if (d < .25) { face = abs(z - (hit == 0 ? hi.x : hit == 1 ? hi.y : hit == 2 ? hi.z : hi.w)) < .03; break; }
    hit = -1; if (z <= 0.) break; float next = z > low + .01 ? low : z > hi.y + .01 ? hi.y : z > hi.z + .01 ? hi.z : z > hi.w + .01 ? hi.w : 0.; z = max(next, z - max(d, .4) / kl);
  }
  if (b < .004) { hit = -1; z = 0.; q = p; s = S(p); }
  vec3 L = normalize(vec3(LAMP, 1)), V = normalize(vec3(k, 1)), n = vec3(0, 0, 1), c; float fine = clamp(1.6 - PX * 1.4, .25, 1.), gloss = .0, ao = 1., walls = min(s.r, s.g + 4.);
  if (hit >= 0) {
    c = hit == 0 ? F[6].rgb : hit == 1 ? F[7].rgb : hit == 2 ? F[8].rgb : F[9].rgb; float e = .8 / F[3].x; vec2 g = vec2(S(q + vec2(e, 0))[hit] - S(q - vec2(e, 0))[hit], S(q + vec2(0, e))[hit] - S(q - vec2(0, e))[hit]) + 1e-5; g = normalize(g); gloss = .5;
    if (face) {
      float in_ = -d, t = clamp(1. - in_ / 2.2, 0., 1.), line = in_ < 8. ? cos(2. * PI * in_ / 2.5) : 0., fill = in_ >= 8. ? cos(2. * PI * (q.x + q.y) / 4.2) : 0.; n = normalize(vec3(g * (t * t * 1.5 + line * .11 * fine) + vec2(.7) * fill * .045 * fine * (hit == 3 ? .5 : 1.), 1.)); ao = hit == 3 ? mix(.5, 1., smoothstep(0., 15., s.r)) : 1.;
      if (b < .985 && in_ > 2.2) { vec2 w = abs(fract((q * mat2(.7071, -.7071, .7071, .7071)) / 7.) - .5); float rib = smoothstep(.30, .40, max(w.x, w.y)); c *= mix(.28, 1., rib); }   // not finished: you look into the infill
    } else { n = normalize(vec3(g, .16 + .34 * cos(2. * PI * z / 2.3) * fine)); ao = mix(.45, 1., smoothstep(0., hi.x, z)); gloss = .25; }
  } else {
    vec2 cell = (p - vec2(F[7].w, 0.)) / F[3].w, f = (fract(cell) - .5) * F[3].w; float R = F[3].w * .085, r = length(f) + 99. * step(texelFetch(uFree, ivec2(floor(cell)) + 1, 0).r, .5), in_ = smoothstep(R + PX, R - PX, r); c = WALL * (.965 + .07 * noise(p * .9) * fine + .05 * noise(p * .021)); ao = mix(1., mix(.42, 1., smoothstep(-1., 21., walls)), mix(.2, 1., b)) * mix(1., .72, smoothstep(R + 3., R, r));
    if (in_ > 0.) { float deep = length(f + k * 13.) / R; c = mix(c, WALL * mix(.16, .035, smoothstep(1.2, .5, deep)), in_); n = normalize(vec3(-f / R * .6 * in_, 1.)); }
  }
  float sh = hit == 0 && face ? 1. : shadow(q + (face || hit < 0 ? vec2(0) : n.xy * 1.2), z + .5), lit = max(dot(n, L), 0.) * sh; vec3 hv = normalize(L + V); vec2 m = (p - vec2(0, SCROLL)) / SIZE - vec2(.32, .2);
  vec3 own = hit == 0 ? c * GLOW * (face ? 1. : .8) : hit == 1 ? c * GLOW * .5 : F[6].rgb * GLOW * .30 * exp(-max(s.r, 0.) / 13.) * mix(.25, 1., smoothstep(40., 0., s.r)) * (hit < 0 ? .7 : .5);   // plastic that glows in the dark lights up what is near
  c = own + c * (SUN * lit * (1.06 - .34 * dot(m, m)) + ROOM * ao * mix(vec3(.82, .92, 1.08), vec3(1.06, 1., .92), .5 + .5 * n.y)) + gloss * sh * pow(max(dot(n, hv), 0.), 42.) * .55 * SUN;
  o = vec4(show(c), (z + 8.) / 48.);
}`;
const SPOTV = `in vec2 at; in vec4 A, Q; out vec2 p; flat out vec4 a; flat out float hit; void main() { a = A; hit = Q.x; p = A.xy + at * (A.w + 1.); gl_Position = vec4(p.x / SIZE.x * 2. - 1., 1. - (p.y - SCROLL) / SIZE.y * 2., 0, 1); }`;
const HOLEF = `in vec2 p; flat in vec4 a; flat in float hit; out vec4 o;
void main() { vec2 u = p - a.xy, k = (EYE - p) / DIST; float r = length(u); if (r > a.w) discard; float kk = max(dot(k, k), 1e-6), uk = dot(u, k), t = (uk + sqrt(uk * uk + kk * (a.w * a.w - r * r))) / kk; vec2 n = -(u - k * t) / a.w; float l = max(dot(normalize(vec3(n, .1)), normalize(vec3(LAMP, 1))), 0.);
  vec3 c = F[6].rgb * (.30 + 1.1 * l) * exp(-t / (a.w * 1.1)) * (.85 + .15 * cos(t * 2.7)); c = mix(c, vec3(0), smoothstep(40., 90., t)); c += F[6].rgb * hit * exp(-t / 20.) * 1.5; o = vec4(show(c), 0.); }`;
/* Wheels and gates move, so they are not in the field: each has its own little piece of the picture, with its own shadow. */
const PARTV = `in vec2 at; in vec4 A, Q; out vec2 p; flat out vec4 a, b; void main() { a = A; b = Q; vec2 far = vec2(A.z + A.w + 34. * F[9].w); p = A.xy + at * far - LAMP * 12. * F[9].w * step(0., at); if (Q.z > .5) p = A.xy + at * vec2(A.z + A.w + 30., A.w + 34.); gl_Position = vec4(p.x / SIZE.x * 2. - 1., 1. - (p.y - SCROLL) / SIZE.y * 2., 0, 1); }`;
const PARTF = `uniform sampler2D uWall; in vec2 p; flat in vec4 a, b; out vec4 o;
float sd(vec2 q) { q -= a.xy; float c = cos(b.x), s = sin(b.x); q = vec2(q.x * c + q.y * s, q.y * c - q.x * s); if (b.z > .5) return length(vec2(max(abs(q.x) - a.z, 0.), q.y)) - a.w; float l = length(q), part = 2. * PI / b.y, g = atan(q.y, q.x); g -= part * floor(g / part + .5); vec2 u = l * vec2(cos(g), sin(g)); float arm = length(vec2(u.x - clamp(u.x, 0., a.z), u.y)) - a.w, hub = l - a.z * .26, tip = length(u - vec2(a.z, 0)) - a.w * 1.5; return min(min(arm, hub), tip); }
void main() {
  float high = (b.z > .5 ? 24. : 28.) * F[9].w * b.w; if (high < .4) discard; vec2 k = (EYE - p) / DIST; float kl = max(length(k), .001), z = high, d = 9.; bool face = true; vec2 q = p + k * z; for (int i = 0; i < 12; i++) { q = p + k * z; d = sd(q); if (d < .25) break; face = false; z -= max(d, .4) / kl; if (z <= 0.) break; }
  if (d < .25 && z > 0.) {
    vec2 e = vec2(.7, 0), g = normalize(vec2(sd(q + e) - sd(q - e), sd(q + e.yx) - sd(q - e.yx)) + 1e-5); float in_ = -d, t = clamp(1. - in_ / 2.2, 0., 1.), fine = clamp(1.6 - PX * 1.4, .25, 1.), hub = length(q - a.xy); vec3 n = face ? normalize(vec3(g * (t * t * 1.5 + cos(2. * PI * in_ / 2.5) * .11 * fine), 1)) : normalize(vec3(g, .16 + .34 * cos(2. * PI * z / 2.3) * fine));
    vec3 c = F[7].rgb, L = normalize(vec3(LAMP, 1)), V = normalize(vec3(k, 1)); if (face && b.z < .5 && hub < a.z * .13) { c = F[6].rgb; n = normalize(vec3((q - a.xy) / (a.z * .13) * .7, 1)); } c = c * (SUN * max(dot(n, L), 0.) + ROOM * (face ? 1. : .6)) + pow(max(dot(n, normalize(L + V)), 0.), 42.) * .3 * SUN; o = vec4(show(c), 1); return;
  }
  float h = max(texelFetch(uWall, ivec2(gl_FragCoord.xy), 0).a * 48. - 8., 0.), r = 1., up = 1.; q = p + k * h; for (int i = 0; i < 11; i++) { if (h + up > high) break; float w = sd(q + LAMP * up); r = min(r, (w + 1.4) / (.13 * up + 2.2)); if (r < 0.) break; up += clamp(w * .85, 1.6, 9.); } o = vec4(0, 0, 0, (1. - smoothstep(0., 1., r)) * .62);
}`;
/* The shadow of a marble falls on whatever is under it. Glass gathers light: there is a bright spot in the middle. */
const SHADEV = `in vec2 at; in vec4 A, C, E; out vec2 p; flat out vec4 a, c; void main() { a = A; c = vec4(mix(C.rgb, E.rgb, .5), C.w); float z = max(A.z, 0.); p = A.xy - LAMP * z * .5 + at * (length(LAMP) * z * .5 + A.w * 1.7 + z * .12); gl_Position = vec4(p.x / SIZE.x * 2. - 1., 1. - (p.y - SCROLL) / SIZE.y * 2., 0, 1); }`;
const SHADEF = `uniform sampler2D uWall; in vec2 p; flat in vec4 a, c; out vec4 o;
void main() { float w = texelFetch(uWall, ivec2(gl_FragCoord.xy), 0).a, h = max(w * 48. - 8., 0.), up = a.z - h; if (a.z < 0. || w < .01 || up < -a.w * .4) { o = vec4(0, 0, 0, 1); return; } up = max(up, 0.);
  vec2 q = p + (EYE - p) / DIST * h, s = (q - a.xy + LAMP * up) / a.w; float d = length(s * vec2(1., .94)), b = .28 + up / a.w * .16, k = 1. - smoothstep(1. - b, 1. + b * .8, d); float solid = c.w == 1. ? 1. : .0; float m = 1. - k * mix(.60, .72, solid) / (1. + up * .006); vec2 u = s + LAMP * .16; o = vec4(c.rgb * (1. - solid) * exp(-dot(u, u) * 5.5) * k * .42, m); }`;
const BALLV = `in vec2 at; in vec4 A, Q, C, E; out vec2 q; flat out vec4 a, t, c, e; flat out vec2 mid; flat out float s;
void main() { a = A; t = Q; c = C; e = E; s = DIST / (DIST - A.z); mid = EYE + (A.xy - EYE) * s; q = at * (1. + 1.5 * PX / (A.w * s)); vec2 p = mid + q * A.w * s; gl_Position = vec4(p.x / SIZE.x * 2. - 1., 1. - (p.y - SCROLL) / SIZE.y * 2., 0, 1); }`;
const BALLF = `uniform sampler2D uWall, uPics; in vec2 q; flat in vec4 a, t, c, e; flat in vec2 mid; flat in float s; out vec4 o;
vec3 turn(vec4 r, vec3 v) { vec3 u = -r.xyz; return v + 2. * cross(u, cross(u, v) + r.w * v); }   // into the marble's own space
vec3 room(vec3 d) {                      // what a marble sees around it: a bright window on the left, a soft floor
  float up = -d.y; vec3 g = mix(WALL * .5 + .04, vec3(1.02, 1.06, 1.1), smoothstep(-.5, 1.1, up) * .5); vec3 l = normalize(vec3(-.62, -.62, .55)), x = normalize(cross(vec3(0, 1, 0), l)), y = cross(l, x); float f = dot(d, l); vec2 w = vec2(dot(d, x), dot(d, y)) / max(f, .01); vec2 i = abs(w); float pane = f > 0. ? smoothstep(.42, .36, i.x) * smoothstep(.50, .44, i.y) * smoothstep(.015, .035, i.x) * smoothstep(.015, .035, i.y) : 0.; return g * .55 + pane * 2.6 * (.7 + .3 * SUN / 1.5);
}
void main() {
  float rr = dot(q, q), r = sqrt(rr), edge = PX / (a.w * s), alpha = clamp((1. - r) / edge + .5, 0., 1.); if (alpha <= 0.) discard; vec3 n = vec3(q, sqrt(max(1. - rr, 0.))), V = normalize(vec3((EYE - a.xy) / (DIST - a.z), 1));
  vec2 uv = gl_FragCoord.xy; float front = texelFetch(uWall, ivec2(uv), 0).a; front = RIDE > .5 ? (front - .5) * 4. * a.w : front * 48. - 8. - a.z; if (RIDE > .5 || front + a.z > -7.5) alpha *= 1. - smoothstep(-.6, .6, front - n.z * a.w); if (alpha <= 0.) discard;
  vec3 L = SUNNY, R = refract(-V, n, .66), x1 = n, x2 = n + R * (-2. * dot(n, R)), out_ = refract(R, -x2, 1.5); if (dot(out_, out_) < .1) out_ = reflect(R, -x2);
  vec2 back = a.xy + (x2.xy + out_.xy / max(-out_.z, .25) * (max(a.z, 1.) / a.w + x2.z)) * a.w; back = clamp(back, vec2(1, SCROLL + 1.), SIZE + vec2(-1, SCROLL - 1.)); vec3 bg = pow(textureLod(uWall, vec2(back.x / SIZE.x, 1. - (back.y - SCROLL) / SIZE.y), 0.).rgb, vec3(2.2));
  vec3 c1 = c.rgb, c2 = e.rgb, col; float F0 = .04 + .96 * pow(1. - n.z, 5.), dif = max(dot(n, L), 0.);
  if (c.w > 2.5) {                       // a picture in the middle
    float k = (-.12 - x1.z) / R.z; vec2 u = (x1 + R * k).xy; vec3 w = turn(vec4(0, 0, t.z, t.w), vec3(u, 0)); float ring = length(w.xy); vec2 pic = w.xy / .86 * .5 + .5; vec2 slot = vec2(mod(e.w, 6.), floor(e.w / 6.)); vec3 im = pow(textureLod(uPics, (slot + clamp(pic, .01, .99)) / 6., max(0., log2(256. * PX / (a.w * s * 1.72)))).rgb, vec3(2.2)); float in_ = smoothstep(.86, .82, ring); col = mix(bg * mix(vec3(1), c1, .5) * (.95 - .4 * rr), im * (.62 + .5 * dif + .16 * ROOM), in_);
    col *= 1. - .35 * smoothstep(.80, .87, ring) * (1. - smoothstep(.87, .95, ring));
  } else if (c.w > 1.5) { col = mix(room(reflect(-V, n)), pow(textureLod(uWall, vec2(back.x / SIZE.x, 1. - (back.y - SCROLL) / SIZE.y), 0.).rgb, vec3(2.2)), .25) * .8; F0 = 0.; }
  else if (c.w > .5) { vec3 m = turn(t, n); float v = noise(vec2(m.x * 2.1 + noise(m.yz * 3.) * 2.2, m.y * 2.6 + m.z)); col = mix(c1, c2, smoothstep(.42, .58, v)) * (SUN * .8 * dif + ROOM * .9); }
  else {                                 // cat's eye: three twisted ribbons in clear glass
    float A = 0.; vec3 C = vec3(0); for (int i = 0; i < 8; i++) { vec3 m = turn(t, mix(x1, x2, (float(i) + .5) / 8.)); float w = length(m.xz), g = atan(m.z, m.x) - m.y * 2.3, v = abs(sin(g * 1.5)) * w; float dens = smoothstep(.20, .05, v) * smoothstep(.80, .60, w) * smoothstep(.93, .72, abs(m.y)); vec3 k = mix(c1, c2, smoothstep(-.3, .3, sin(g * 1.5 + w * 3.))); C += (1. - A) * dens * .55 * k; A += (1. - A) * dens * .55; }
    col = bg * mix(vec3(1), mix(c1, c2, .5), .34) * (1.02 - .5 * rr * rr) * (1. - A) + C * (.55 * ROOM + .75 * SUN * (.35 + .65 * dif) + GLOW * .7); vec2 far = q + L.xy * .85; col += mix(c1, vec3(1), .3) * exp(-dot(far, far) * 7.) * .30 * SUN;   // the light it gathered comes out on the other side
  }
  col = mix(col, room(reflect(-V, n)), F0 * .9); col += pow(max(dot(n, normalize(L + V)), 0.), 220.) * 1.6 * SUN; col += room(reflect(-V, n)) * .055; if (a.z < 0. && RIDE < .5) col *= clamp(1. + a.z / 34., 0., 1.); o = vec4(show(col) * alpha, alpha);
}`;
/* The big room of the ride. */
const HALLU = `uniform vec4 K[20];
#define CAM K[0].xyz
#define FOCUS K[0].w
#define RIGHT K[1].xyz
#define DOWN K[2].xyz
#define AHEAD K[3].xyz
#define DEEP_ K[3].w      // how far away the marble is
#define SHIFT K[4].xy
#define SUN_ K[5].xyz
#define FOG K[6]
#define HERO K[7]
`;
const PUT = `vec4 put(vec3 p) { vec3 v = p - CAM; float X = dot(v, RIGHT), Y = dot(v, DOWN), Z = dot(v, AHEAD); return vec4((X * FOCUS + Z * SHIFT.x) * 2. / K[1].w, -(Y * FOCUS + Z * SHIFT.y) * 2. / K[2].w, (24012. * Z - 288000.) / 23988., Z); }
`;
const HALL = HALLU + `uniform highp sampler2DShadow uSun;
float sunny(vec3 p, vec3 n) {            // is the lamp behind something, seen from here?
  vec3 q = p + n * K[10].w * .10; vec3 u = vec3(dot(K[13], vec4(q, 1)), dot(K[14], vec4(q, 1)), dot(K[15], vec4(q, 1))); float s = 0., e = .6 / float(textureSize(uSun, 0).x); if (min(u.x, u.y) < 0. || max(u.x, u.y) > 1.) return 1.;
  for (int i = 0; i < 4; i++) s += textureLod(uSun, u + vec3(float(i & 1) * 2. - 1., float(i >> 1) * 2. - 1., 0) * vec3(e, e, 0) - vec3(0, 0, .0008), 0.); vec3 h = HERO.xyz - p; float a = dot(h, SUN_), d = length(h - SUN_ * a) / HERO.w; return s * .25 * (a > 0. ? smoothstep(.72, 1.25, d) : 1.);
}
float near(vec3 p, vec3 n) { vec3 h = HERO.xyz - p; float d = length(h); return 1. - .75 * clamp(dot(n, h) / d, 0., 1.) * pow(clamp(HERO.w / d, 0., 1.), 2.); }   // it is darker right under the marble
vec4 done(vec3 c, float z) { float f = z * FOG.w; c = mix(c, FOG.rgb, 1. - exp(-f * f)); return vec4(show(c), clamp(.5 + (DEEP_ - z) / (4. * HERO.w), 0., 1.)); }
`;
const SKYV = HALLU + `in vec2 at; out vec3 way; void main() { way = RIGHT * ((at.x * .5 * K[1].w - SHIFT.x) / FOCUS) + DOWN * ((-at.y * .5 * K[2].w - SHIFT.y) / FOCUS) + AHEAD; gl_Position = vec4(at, 0, 1); }`;
const SKYF = `in vec3 way; out vec4 o;
void main() { vec3 d = normalize(way); float up = -d.y; vec3 c = mix(FOG.rgb, K[12].rgb * 1.25 + .05, smoothstep(0., .9, up)); float l = dot(d, SUN_); c += vec3(1., .93, .8) * (.35 * pow(max(l, 0.), 60.) + 1.2 * smoothstep(.995, .997, l));
  if (d.y > .0005) {                     // the floor is a pegboard too
    float t = (K[9].w - CAM.y) / d.y, z = t * dot(d, AHEAD); if (t > 0.) { vec3 p = CAM + d * t; vec2 g = p.xz / K[11].w, f = fract(g) - .5; float w = max(length(dFdx(g)), length(dFdy(g))), r = length(f), hole = smoothstep(.115 + w * .7, .115 - w * .7, r) * clamp(1.6 - w * 2.2, 0., 1.); vec3 b = K[12].rgb * (.92 + .10 * noise(p.xz * .02)) * mix(1., .955, clamp(w * 1.4 - .4, 0., 1.)); float s = sunny(p, vec3(0, -1, 0)); b = b * (K[5].w * -SUN_.y * s + K[8].w * .9) * near(p, vec3(0, -1, 0)); b = mix(b, K[12].rgb * .10, hole); o = done(b, z); return; }
  } o = vec4(show(c), 0.); }`;
const PANEV = HALLU + PUT + `in vec2 at; out vec2 uv; out float z; void main() { uv = at * .5 + .5; vec3 p = K[16].xyz + K[17].xyz * uv.x * SIZE_.x + vec3(0, 1, 0) * (1. - uv.y) * SIZE_.y; z = dot(p - CAM, AHEAD); gl_Position = put(p); }`.replaceAll('SIZE_', 'vec2(K[1].w, K[2].w)');
const PANEF = `uniform sampler2D uShot; in vec2 uv; in float z; out vec4 o; void main() { if (dot(CAM - K[16].xyz, K[18].xyz) < 0.) { o = done(K[12].rgb * .35, z); return; } vec3 c = texture(uShot, uv).rgb; float f = max(z - 2600., 0.) * FOG.w * 1.1; c = mix(c, show(FOG.rgb), 1. - exp(-f * f)); o = vec4(c, clamp(.5 + (DEEP_ - z) / (4. * HERO.w), 0., 1.)); }`;
const WORDSF = `uniform sampler2D uShot; in vec2 p; out vec4 o; void main() { o = texture(uShot, vec2(p.x / SIZE.x, (p.y - SCROLL) / SIZE.y)); }`;
const DUSKV = HALLU + `in vec3 P; void main() { vec4 q = vec4(P, 1); gl_Position = vec4(dot(K[13], q) * 2. - 1., dot(K[14], q) * 2. - 1., dot(K[15], q) * 2. - 1., 1); }`;
const SOLIDV = HALLU + PUT + `in vec3 P, N; in vec4 D; in vec2 E; out vec3 p, n; out vec4 d; flat out float kind; out float z; void main() { p = P; n = N; d = D; kind = E.y; z = dot(P - CAM, AHEAD); gl_Position = put(P); }`;
const SOLIDF = `uniform sampler2D uPics; in vec3 p, n; in vec4 d; flat in float kind; in float z; out vec4 o;
vec3 room(vec3 r) { float f = dot(r, normalize(vec3(-.62, -.62, .55))); vec2 w = abs(vec2(r.x + .62, r.y + .62)); return mix(K[12].rgb * .5 + .04, vec3(1.02, 1.06, 1.1), smoothstep(-.5, 1.1, -r.y) * .5) * .55 + (f > 0. ? 2.2 * smoothstep(.24, .20, w.x) * smoothstep(.28, .24, w.y) * smoothstep(.008, .02, w.x) * smoothstep(.008, .02, w.y) : 0.); }
void main() { int k = int(kind + .5); vec3 V = normalize(CAM - p), N = normalize(n); if (k != 4 && dot(N, V) < 0.) N = -N; float s = sunny(p, N), dif = max(dot(N, SUN_), 0.) * s, dark = d.x; vec3 c, h = normalize(SUN_ + V);
  if (k == 4) {                          // a big marble with a picture inside, like the ones on Work
    vec3 v = vec3(dot(V, RIGHT), dot(V, DOWN), -dot(V, AHEAD)), m = vec3(dot(N, RIGHT), dot(N, DOWN), -dot(N, AHEAD)), R = refract(-v, m, .66); vec2 u = (m + R * ((-.12 - m.z) / R.z)).xy; float ring = length(u); vec2 pic = u / .86 * .5 + .5; vec3 im = pow(texture(uPics, (vec2(mod(d.z + .5, 6.) - .5, floor((d.z + .5) / 6.)) + clamp(pic, .012, .988)) / 6.).rgb, vec3(2.2)); c = mix(K[12].rgb * .8 + .08, im, smoothstep(.87, .83, ring)) * (K[5].w * .62 * dif + K[8].w * 1.0); vec3 r = reflect(-v, m); c = mix(c, room(r), .04 + .8 * pow(1. - max(m.z, 0.), 5.)) + room(r) * .05 + pow(max(dot(N, h), 0.), 220.) * 1.4 * s; o = done(c, z); return;
  }
  c = k == 0 ? K[8].rgb : k == 1 ? K[9].rgb : k == 2 ? K[10].rgb : K[12].rgb * .7; float fine = 1.;
  if (k == 0) {                          // the lines of the printer run along the track; every nine marbles a new piece begins
    float l = d.y * 5.5, w = fwidth(l); fine = clamp(1.5 - w * 2.6, 0., 1.); N = normalize(N + (cos(l * 2. * PI) * .16 * fine) * normalize(cross(N, vec3(.3, .2, .9)) + 1e-4)); float g = d.z / 9., e = max(fwidth(g), .0015); c *= d.z > 9e3 ? 1. : 1. - .55 * smoothstep(e * 1.5 + .004, e * .5, abs(fract(g) - .5)); dif = max(dot(N, SUN_), 0.) * s;
  }
  float a = dark * near(p, N); c = c * (K[5].w * dif + K[8].w * a * mix(vec3(.80, .92, 1.10), vec3(1.06, 1., .92), .5 - .5 * N.y)) + pow(max(dot(N, h), 0.), 40.) * .35 * s * K[5].w + (k == 0 ? K[8].rgb * K[12].w : k == 2 ? K[10].rgb * K[12].w * .6 : vec3(0)); o = done(c, z);
}`;
})();
