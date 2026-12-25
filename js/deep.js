// The bottomless look, part 2: the fall. Every page lies inside the page before it.
// Page > one letter > its points and curves > pixels > red, green and blue lights > ones and zeros > the file > the next page.
// js/look.js loads this file when somebody presses the water drop. Without WebGL 2 the look still works, its links just open the page.
(() => {
'use strict';
const root = document.documentElement, HOME = window.look.home, { h, build: pagesFrom, dress, visit } = window.deepPages;   // HOME: the address of the site itself
const { min, max, abs, floor, ceil, round, log2, exp, sqrt, hypot, sign, PI } = Math;
const clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const make = (tag, more) => Object.assign(document.createElement(tag), more);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const box = h('div', { id: 'deep', hidden: true }), bar = h('header'), main = h('main'), $ = id => box.querySelector('#' + id);
const canvas = h('canvas', { id: 'light', 'aria-hidden': 'true' }), paperEl = h('canvas', { id: 'paper', 'aria-hidden': 'true' }), paper = paperEl.getContext('2d');
let gl = null, lighting = null;          // opened when somebody comes near the button, not for everyone who reads the normal pages

let open = false;                        // is this look on?
let W = 1, H = 1, dpr = 1, top = 52;     // the window, and how much of it the bar covers
let clock = 0;

/* Light and dark. This look keeps its own choice, apart from the one of the normal look. */
const tone = { night: false, paper: '#ffffff', ink: '#000000', link: '0,0,238', g: 255 };
try { tone.night = localStorage.getItem('deep-theme') === 'dark'; } catch {}
function setTone(night) {
  Object.assign(tone, night ? { night, paper: '#000000', ink: '#ffffff', link: '158,158,255', g: 0 } : { night, paper: '#ffffff', ink: '#000000', link: '0,0,238', g: 255 }); BLANK = blank();
  box.classList.toggle('night', night); if (open) root.style.setProperty('background', tone.paper, 'important'); $('tone')?.setAttribute('aria-pressed', night);
}
function switchTone() {
  const go = () => { setTone(!tone.night); try { localStorage.setItem('deep-theme', tone.night ? 'dark' : 'light'); } catch {} if (!inkOwn) $('ink').value = tone.ink; reset(); if (at !== null) { drop.state = 'away'; drop.t = -.4; } };
  if (document.startViewTransition && !still.matches && at !== null) document.startViewTransition(go); else go();
}

/* ---------- 1. Fonts. The site opens its own font files to find the real points of each letter. ---------- */
function along(pts, line, curve) {       // walk around one outline, the way a font means it
  const m = pts.length, half = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  let s = pts.findIndex(q => q.on), start = s < 0 ? half(pts[0], pts[m - 1]) : pts[s], from = start; if (s < 0) s = m - 1;
  for (let k = 1; k <= m; k++) {
    const a = pts[(s + k) % m], b = pts[(s + k + 1) % m];
    if (a.on) { line(from, a); from = a; }
    else { const e = k === m ? start : b.on ? b : half(a, b); curve(from, a, e); from = e; if (b.on) k++; }
  }
  return start;
}
function trace(path, loops) {
  for (const pts of loops) {
    let first = true; const go = a => { if (first) { path.moveTo(a.x, a.y); first = false; } };
    along(pts, (a, b) => { go(a); path.lineTo(b.x, b.y); }, (a, c, b) => { go(a); path.quadraticCurveTo(c.x, c.y, b.x, b.y); });
    path.closePath();
  }
}
function openFont(buffer) {
  const u8 = new Uint8Array(buffer), d = new DataView(buffer), at = {}, u16 = p => d.getUint16(p), i16 = p => d.getInt16(p);
  for (let i = 0; i < u16(4); i++) { const p = 12 + 16 * i; at[String.fromCharCode(...u8.subarray(p, p + 4))] = d.getUint32(p + 8); }
  const em = u16(at.head + 18), long = u16(at.head + 50), nh = u16(at.hhea + 34);
  let sub = 0;
  for (let i = 0; i < u16(at.cmap + 2); i++) { const s = at.cmap + d.getUint32(at.cmap + 8 + 8 * i); if (u16(s) === 4) sub = s; }
  const n = u16(sub + 6) / 2;
  const find = c => {
    for (let i = 0; i < n; i++) {
      if (c > u16(sub + 14 + 2 * i)) continue;
      const first = u16(sub + 16 + 2 * n + 2 * i); if (c < first) return 0;
      const r = sub + 16 + 6 * n + 2 * i, ro = u16(r);
      return ro ? u16(r + ro + 2 * (c - first)) : (c + u16(sub + 16 + 4 * n + 2 * i)) & 65535;
    }
    return 0;
  };
  const place = k => long ? d.getUint32(at.loca + 4 * k) : 2 * u16(at.loca + 2 * k), seen = {};
  const glyph = ch => {
    if (seen[ch]) return seen[ch];
    const id = find(ch.charCodeAt(0)), from = place(id), to = place(id + 1);
    const g = { ch, adv: u16(at.hmtx + 4 * min(id, nh - 1)) / em, box: [0, 0, 0, 0], loops: [], count: 0, path: new Path2D() };
    if (id && to > from) {
      let p = at.glyf + from; const loops = i16(p), ends = [];
      g.box = [2, 4, 6, 8].map(k => i16(p + k) / em); p += 10;
      for (let i = 0; i < loops; i++, p += 2) ends.push(u16(p));
      p += 2 + u16(p); g.count = ends[loops - 1] + 1;
      const flag = [];
      while (flag.length < g.count) { const f = u8[p++]; flag.push(f); if (f & 8) for (let r = u8[p++]; r--;) flag.push(f); }
      const read = (short, same) => { let v = 0; return flag.map(f => { if (f & short) v += f & same ? u8[p++] : -u8[p++]; else if (!(f & same)) { v += i16(p); p += 2; } return v / em; }); };
      const xs = read(2, 16), ys = read(4, 32);
      let i = 0;
      for (const end of ends) { const pts = []; for (; i <= end; i++) pts.push({ x: xs[i], y: ys[i], on: flag[i] & 1 }); g.loops.push(pts); }
      trace(g.path, g.loops);
    }
    return seen[ch] = g;
  };
  return { glyph, up: i16(at.hhea + 4) / em, down: -i16(at.hhea + 6) / em, has: ch => find(ch.charCodeAt(0)) > 0 };
}
let BOLD, PLAIN;

/* ---------- 2. The pages. js/deep-pages.js makes them from the normal ones, which are fetched when somebody heads for them. ---------- */
const PART = { home: '', work: '#work', about: '#about', contact: '#connect' };   // the same addresses as in the normal look
const ALSO = { top: 'home', work: 'work', about: 'about', connect: 'contact', contact: 'contact', still: 'contact', skills: 'about', building: 'about', activity: 'about', bloodline: 'evogen' };
const pages = new Map(), asked = new Map(), texts = new Map(); let projects = [];
const paths = !window.claude;            // real addresses, or #names where the page is shown inside something else
function keyOf(href) {                   // which page an address belongs to; null when it leads away from the site
  let u; try { u = new URL(href, HOME); } catch { return null; } if (!u.href.startsWith(HOME)) return null;
  const path = u.href.slice(HOME.length).replace(/[?#][\s\S]*$/, '').replace(/index\.html$/, ''), name = u.hash.slice(1), m = /^projects\/([\w-]+)\/$/.exec(path);
  return m ? m[1] : path ? null : ALSO[name] || (projects.includes(name) ? name : 'home');
}
const fileOf = key => (key in PART ? '' : `projects/${key}/`) + 'index.html';
const addressOf = key => paths ? HOME + (PART[key] ?? `projects/${key}/`) : key in PART ? PART[key] || '#top' : '#' + key;
const nextOf = key => { const all = ['home', 'work', ...projects, 'about', 'contact'], i = all.indexOf(key); return i < 0 ? 'work' : all[(i + 1) % all.length]; };   // one long way through the whole site
const aboveOf = key => ({ home: 'contact', work: 'home', about: 'work', contact: 'about' })[key] || 'work';
function get(path) {
  if (!asked.has(path)) asked.set(path, window.look.get(path).then(t => { texts.set(path, t); return t; }).catch(e => { asked.delete(path); throw e; }));
  return asked.get(path);
}
async function load(key) {
  if (pages.has(key)) return pages.get(key);
  const path = fileOf(key), text = await get(path);
  if (!pages.has(key)) for (const p of pagesFrom(new DOMParser().parseFromString(text, 'text/html'), HOME + path)) if (!pages.has(p.key)) {
    p.drop = p.el.dataset.drop || ''; p.el.tabIndex = -1; pages.set(p.key, p); main.append(p.el); dress(p.el);
    if (p.key === 'work') projects = [...p.el.querySelectorAll('.names a')].map(a => keyOf(a.href)).filter(Boolean);
    if (p.key === 'home') { $('mine').value = word; $('ink').value = inkOwn || tone.ink; own(); }
    if (open) fit(p);
    if (p.key === 'contact' && open) for (const q of pages.values()) if (!(q.key in PART)) { fit(q); fresh(q.el); }   // now it is known which project is the last one
  }
  if (!pages.has(key)) throw Error('there is no page called ' + key);
  return pages.get(key);
}
/* The big words: broken into the rows that let them be as big as possible. */
function fitBig(el) {
  const into = el.querySelector('a') || el, t = el.dataset.text ||= el.textContent.trim(), cuts = el.dataset.cuts?.split('|'), parts = cuts || t.split(' '), page = el.closest('.page'), pad = parseFloat(getComputedStyle(page).paddingLeft), wide = page.clientWidth - 2 * pad, foot = el.parentElement === page && page.querySelector(':scope > .foot'), tall = min(H * el.dataset.tall, foot ? max(H * .24, H - top - foot.offsetHeight - 40) : H), ways = [];
  for (let m = 0; m < 2 ** min(6, parts.length - 1); m++) { const r = [parts[0]]; for (let i = 1; i < parts.length; i++) if (m >> i - 1 & 1) r.push(parts[i]); else r[r.length - 1] += (cuts ? '' : ' ') + parts[i]; ways.push(r); }
  if (el.id === 'word') for (let n = 2; n <= 3 && t.length >= n * 2; n++) { const k = ceil(t.length / n), r = []; for (let i = 0; i < t.length; i += k) r.push(t.slice(i, i + k)); ways.push(r); }   // only here may a word itself be cut
  const width = s => [...s].reduce((a, c) => a + (BOLD.has(c) ? BOLD.glyph(c).adv : .7), 0) - max(0, BOLD.glyph(s[0]).box[0]); let best = null;
  for (const r of ways.sort((a, b) => a.length - b.length)) { const size = min(wide / max(.5, ...r.map(width)), tall / (.9 * r.length)) * .995; if (!best || size > best.size * (r.length > best.r.length ? 1.14 : 1)) best = { r, size }; }
  el.style.fontSize = best.size.toFixed(2) + 'px'; into.replaceChildren(...best.r.map(s => { const e = make('span', { textContent: s }); e.style.marginLeft = -max(0, BOLD.glyph(s[0]).box[0]).toFixed(3) + 'em'; return e; }));
  if (into === el) el.setAttribute('aria-label', t);
}
function fit(p) {
  const door = p.el.querySelector('.door .big'), to = nextOf(p.key); if (door && projects.length && keyOf(door.firstElementChild.href) !== to) { door.firstElementChild.href = HOME + (PART[to] ?? `projects/${to}/`); door.dataset.text = to === 'about' ? 'About' : [...pages.get('work').el.querySelectorAll('.names a')].find(a => keyOf(a.href) === to)?.textContent || to; if (to === 'about') door.previousElementSibling.textContent = 'That was all of them. Next: me.'; }
  p.el.querySelectorAll('.big').forEach(fitBig);
  const el = p.el.querySelector('[data-fit]'); if (!el) return;   // running text: the biggest size that needs no scrolling
  const [lo, hi] = el.dataset.fit.split(' ').map(Number), ok = px => { el.style.fontSize = px + 'px'; return p.el.scrollHeight <= p.el.clientHeight && el.scrollWidth <= el.clientWidth + 1; };
  if (!ok(lo)) { el.style.fontSize = ''; return; }
  let a = lo, b = hi; while (b - a > .4) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m; } ok(a);
}

/* ---------- 3. Reading a page: every letter, line, box and picture on the screen, where the browser put it. ---------- */
const lines = new Map();
function toLine(cs) {                    // from the top of a text box down to the line its letters stand on; browsers round this differently
  const key = cs.fontWeight + cs.fontSize;
  if (!lines.has(key)) {
    const d = make('div'); d.style.cssText = `position:fixed;left:0;top:0;visibility:hidden;white-space:pre;line-height:3;font:${cs.fontWeight} ${cs.fontSize} Tinos,"Times New Roman",serif`;
    d.innerHTML = '<span>x</span><i style="display:inline-block;width:1px;height:1px"></i>'; box.append(d);
    lines.set(key, d.lastChild.getBoundingClientRect().bottom - d.firstChild.getBoundingClientRect().top); d.remove();
  }
  return lines.get(key);
}
const clear = c => c === 'transparent' || /^rgba\(.*, 0\)$/.test(c);
function read(page) {
  const sh = { glyphs: [], words: [], boxes: [], pics: [], top: page.scrollTop }, range = document.createRange();
  const text = (node, cs, link, under) => {
    const size = parseFloat(cs.fontSize), bold = cs.fontWeight >= 600, font = bold ? BOLD : PLAIN, down = toLine(cs), color = cs.color, mine = [];
    if (clear(color)) return;
    for (const m of node.data.matchAll(/\S+/g)) {
      let word = null, k = m.index;
      for (const c of m[0]) {
        range.setStart(node, k); range.setEnd(node, k += c.length);
        const r = range.getClientRects()[0]; if (!r || !r.width) continue;
        const y = r.top + down;
        if (!word || abs(word.y - y) > size * .4) mine.push(word = { t: '', x: r.left, y, w: 0, size, bold, color });
        word.t += c; word.w = r.right - word.x; sh.glyphs.push({ g: font.has(c) ? font.glyph(c) : null, c, x: r.left, y, size, bold, color, link });
      }
    }
    if (under) for (let i = 0; i < mine.length;) {   // an underline runs through a whole line of words
      const a = mine[i]; let b = a; while (++i < mine.length && abs(mine[i].y - a.y) < 1) b = mine[i];
      sh.boxes.push({ x: a.x, y: a.y + parseFloat(under.textUnderlineOffset), w: b.x + b.w - a.x, h: parseFloat(under.textDecorationThickness) || 1, c: color });
    }
    sh.words.push(...mine);
  };
  const look = (el, link, under) => {
    const r = el.getBoundingClientRect(); if (el !== page && (r.bottom < -4 || r.top > H + 4 || r.width <= 1 && r.height <= 1)) return;
    const cs = getComputedStyle(el); if (cs.display === 'none') return;
    if (el.href) link = el; if (cs.textDecorationLine.includes('underline')) under = cs;
    if (el !== page) {
      if (!clear(cs.backgroundColor)) sh.boxes.push({ x: r.left, y: r.top, w: r.width, h: r.height, c: cs.backgroundColor });
      for (const [s, x, y, w, h] of [['Top', 0, 0, 1, 0], ['Bottom', 0, 1, 1, 0], ['Left', 0, 0, 0, 1], ['Right', 1, 0, 0, 1]]) {
        const t = parseFloat(cs[`border${s}Width`]); if (t) sh.boxes.push({ x: r.left + x * (r.width - t), y: r.top + y * (r.height - t), w: w ? r.width : t, h: h ? r.height : t, c: cs[`border${s}Color`] });
      }
    }
    const tag = el.tagName;
    if (tag === 'IMG' || tag === 'CANVAS') sh.pics.push({ el, x: r.left, y: r.top, w: r.width, h: r.height, hard: tag === 'CANVAS' });
    else if (tag === 'INPUT' && el.type === 'color') sh.boxes.push({ x: r.left + 6, y: r.top + 6, w: r.width - 12, h: r.height - 12, c: el.value });
    else if (tag === 'INPUT') { const size = parseFloat(cs.fontSize); sh.words.push({ t: el.value, x: r.left + 1 + parseFloat(cs.paddingLeft), y: r.top + r.height / 2 + (PLAIN.up - PLAIN.down) / 2 * size, w: r.width, size, bold: false, color: cs.color }); }
    else for (const c of el.childNodes) c.nodeType === 1 ? look(c, link, under) : c.nodeType === 3 && text(c, cs, link, under);
  };
  look(page, null, null); return sh;
}

/* Draws what was read, s canvas px to a page px, with the page's corner at (ox, oy). P: canvas px to a screen px. */
const SMALL = 44;                        // letters bigger than this are drawn from their own points
function draw(g, sh, s, ox, oy, P, bones = 0) {
  const w = g.canvas.width, h = g.canvas.height, open = [], seen = (x, y, a, b) => ox + x * s < w && ox + (x + a) * s > 0 && oy + y * s < h && oy + (y + b) * s > 0;
  g.setTransform(s, 0, 0, s, ox, oy); g.textBaseline = 'alphabetic';
  for (const b of sh.boxes) if (seen(b.x, b.y, b.w, b.h)) { g.fillStyle = b.c; g.fillRect(b.x, b.y, b.w, b.h); }
  for (const p of sh.pics) if (seen(p.x, p.y, p.w, p.h) && (p.hard || p.el.complete && p.el.naturalWidth)) { g.imageSmoothingEnabled = !p.hard; g.drawImage(p.el, p.x, p.y, p.w, p.h); }
  let font = '';
  for (const t of sh.words) {
    if (t.size * s / P > SMALL || !seen(t.x, t.y - t.size, t.w, t.size * 1.4)) continue;
    const f = `${t.bold ? 700 : 400} ${t.size}px Tinos,"Times New Roman",serif`; if (f !== font) g.font = font = f;
    g.fillStyle = t.color; g.fillText(t.t, t.x, t.y);
  }
  for (const l of sh.glyphs) {
    const f = l.size * s, px = f / P; if (px <= SMALL || !seen(l.x - l.size * .2, l.y - l.size, l.size * 1.4, l.size * 1.35)) continue;
    if (!l.g) { g.setTransform(s, 0, 0, s, ox, oy); g.font = `${l.bold ? 700 : 400} ${l.size}px "Times New Roman",serif`; g.fillStyle = l.color; g.fillText(l.c, l.x, l.y); continue; }
    const a = bones && bones * ease(230, 420, px); if (a > 0) { open.push([l, a]); continue; }
    g.setTransform(f, 0, 0, -f, ox + l.x * s, oy + l.y * s); g.fillStyle = l.color; g.fill(l.g.path);
  }
  return open;                           // the letters that are big enough to show what they are made of
}

/* ---------- 4. Where to fall: a half-dark pixel on the edge of a letter, with a 1 near the middle of its green light. ---------- */
const HALF = { x: .1367, y: .455 }, CROP = 640, cut = make('canvas', { width: CROP, height: CROP }).getContext('2d', { willReadFrequently: true });
const slotOf = v => [4, 3, 5, 2, 6, 1, 7, 0].find(b => v >> b & 1) ?? -1;   // the 1 closest to the middle of the light
function pin(spot, cx, cy, v) {          // the 1 sits in one of eight places inside the green light, in the middle of the pixel
  const b = slotOf(v); Object.assign(spot, { cx, cy, v, row: (7 - b) >> 1, col: (7 - b) & 1 });
  spot.ix = .5 + (spot.col - .5) * HALF.x; spot.iy = .5 + (spot.row - 1.5) * HALF.y / 2; spot.x = (cx + spot.ix) / dpr; spot.y = (cy + spot.iy) / dpr;
  return spot;
}
const boxOf = l => ({ x0: l.x + l.g.box[0] * l.size, x1: l.x + l.g.box[2] * l.size, y0: l.y - l.g.box[3] * l.size, y1: l.y - l.g.box[1] * l.size });
function expose(n, x, y) {               // the pixels around a point, exactly as the screen has to fill them
  const ox = round(x * dpr) - CROP / 2, oy = round(y * dpr) - CROP / 2; cut.setTransform(1, 0, 0, 1, 0, 0); cut.fillStyle = tone.paper; cut.fillRect(0, 0, CROP, CROP); draw(cut, sheetOf(n), dpr, -ox, -oy, dpr);
  const px = cut.getImageData(0, 0, CROP, CROP).data; let plain = true;
  for (let b = CROP / 2 - 70; plain && b < CROP / 2 + 70; b++) for (let a = CROP / 2 - 70; a < CROP / 2 + 70; a++) { const i = 4 * (b * CROP + a); if (abs(px[i] - px[i + 1]) > 5 || abs(px[i + 1] - px[i + 2]) > 5) { plain = false; break; } }
  const c = { x: ox, y: oy, px, plain }; crops.set(n, c); return c;
}
const greenAt = (c, x, y) => { x -= c.x; y -= c.y; return x < 0 || y < 0 || x >= CROP || y >= CROP ? tone.g : c.px[4 * (y * CROP + x) + 1]; };
function aim(n, { x, y, link } = {}) {   // x, y: where somebody points. link: what they clicked
  const inside = l => { if (!l.g || !l.g.count) return false; const b = boxOf(l), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; return cx > 0 && cx < W && cy > top && cy < H; };
  const seen = sheetOf(n).glyphs.filter(inside); let list = link ? seen.filter(l => l.link === link) : []; if (!list.length) list = seen;
  const spot = { l: null }; if (!list.length) { const c = expose(n, W / 2, H / 2); return pin(spot, round(W * dpr / 2), round(H * dpr / 2), greenAt(c, round(W * dpr / 2), round(H * dpr / 2)) || 255); }
  let l; if (x == null) { const big = max(...list.map(q => q.size)); l = list.find(q => q.size > big * .98); const b = boxOf(l); x = mix(b.x0, b.x1, .1); y = mix(b.y0, b.y1, .3); }
  else { const far = q => { const b = boxOf(q); return (hypot(max(b.x0 - x, 0, x - b.x1), max(b.y0 - y, 0, y - b.y1)) + .15 * hypot(x - (b.x0 + b.x1) / 2, y - (b.y0 + b.y1) / 2)) / sqrt(q.size); }; let d = 1e9; for (const q of list) { const f = far(q); if (f < d) { d = f; l = q; } } }
  // the closest point on its outline; curves make better pixels than straight stems
  let edge = { x: l.x, y: l.y }, near = 1e9; const S = l.size;
  const test = (px, py, k) => { const X = l.x + px * S, Y = l.y - py * S; if (X < 4 || X > W - 4 || Y < top + 4 || Y > H - 4) return; const d = hypot(X - x, Y - y) * k; if (d < near) { near = d; edge = { x: X, y: Y }; } };
  for (const pts of l.g.loops) along(pts, (a, b) => { for (let t = .1; t < 1; t += .1) test(mix(a.x, b.x, t), mix(a.y, b.y, t), abs(a.x - b.x) < .002 || abs(a.y - b.y) < .002 ? 2.2 : 1.2); }, (a, c, b) => { for (let t = .1; t < 1; t += .1) test(mix(mix(a.x, c.x, t), mix(c.x, b.x, t), t), mix(mix(a.y, c.y, t), mix(c.y, b.y, t), t), 1); });
  const c = expose(n, edge.x, edge.y), mid = CROP / 2; let best = -1e9; spot.l = l; pin(spot, c.x + mid, c.y + mid, greenAt(c, c.x + mid, c.y + mid) || 255);
  for (const R of [26, 90, 240]) {
    for (let b = mid - R; b < mid + R; b++) for (let a = mid - R; a < mid + R; a++) {
      const v = c.px[4 * (b * CROP + a) + 1]; if (v < 50 || v > 210 || !(v & 60)) continue;
      let ones = 0; for (let k = 0; k < 8; k++) ones += v >> k & 1; if (ones < 3 || ones > 6) continue;
      const X = a + c.x, Y = b + c.y, sx = abs(greenAt(c, X - 4, Y) - greenAt(c, X + 4, Y)), sy = abs(greenAt(c, X, Y - 4) - greenAt(c, X, Y + 4)), score = min(sx, sy) / 230 - hypot(a - mid, b - mid) / 60 - abs(v - 150) / 400;
      if (score > best) { best = score; pin(spot, X, Y, v); }
    }
    if (best > -1e9) break;
  }
  return spot;
}

/* ---------- 5. The wall: the site's own files, coloured and set in columns. ---------- */
const SIZE = 1024, COL = 128, TEXT = 116, HERE = 3, MID = 512, TALL = 15;
const CHAR = .026 / 220;                 // 220 characters fit across a 1
let hole = { w: 14, h: 5 };
const PALETTE = [[176, 250, 196], [122, 176, 255], [255, 132, 110], [255, 218, 108], [84, 150, 106], [150, 166, 170]];
const ascii = t => t.replace(/[^\n -~]/g, c => ({ '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2014': '-', '\u2026': '.' })[c] || ' ');
function colours(t) {
  const c = new Uint8Array(t.length), re = /(\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?:^|\s)\/\/[^\n]*)|('[^'\n]*'|"[^"\n]*"|`[^`\n]*`)|(<\/?[a-z][\w-]*|\b(?:const|let|for|if|else|return|function|new|of|in|while|async|await|uniform|float|vec[234]|ivec[234]|int|bool|void|out|precision|highp|true|false|null)\b)|(#[0-9a-f]{3,8}\b|\b\d*\.?\d+(?:px|em|rem|vw|vh|s)?\b)|([{}()[\];:,.<>=+\-*\/&|!?%])/gm;
  let m; while (m = re.exec(t)) { const k = m[1] ? 4 : m[2] ? 2 : m[3] ? 1 : m[4] ? 3 : 5; c.fill(k, m.index, re.lastIndex); }
  return c;
}
function ink(code, tone, i, ch, k) {
  if (ch < 32 || ch > 126) return;
  code[i] = ch; code[i + 1] = k; const b = ch === 32 ? .16 : .56 + (ch * 7 % 5) * .035; for (let j = 0; j < 3; j++) tone[i + j] = PALETTE[k][j] * b;
}
const FILES = ['index.html', 'css/deep.css', 'js/deep-pages.js', 'js/deep.js'];
function hang() {                        // put the wall up
  const all = ascii(FILES.map(f => texts.get(f)).filter(Boolean).join('\n') || window.look.open.toString().repeat(9)), tint = colours(all), code = new Uint8Array(SIZE * SIZE * 4), tone = new Uint8Array(SIZE * SIZE * 4), rows = []; let from = 0;
  for (let i = 3; i < tone.length; i += 4) tone[i] = 255;
  for (let i = 0; i <= all.length; i++) if (i === all.length || all[i] === '\n' || i - from >= TEXT) { rows.push([from, i]); from = all[i] === '\n' ? i + 1 : i; }
  for (let c = 0; c < SIZE / COL; c++) for (let y = 0; y < SIZE; y++) { const [a, b] = rows[(((c - HERE) * SIZE + y) % rows.length + rows.length) % rows.length]; for (let i = a; i < b; i++) ink(code, tone, 4 * (y * SIZE + c * COL + 6 + i - a), all.charCodeAt(i), tint[i]); }
  bind(tex.file); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, code);
  bind(tex.tint); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, tone); gl.generateMipmap(gl.TEXTURE_2D);
  framed = null;
}
let framed = null;
function frameWith(p) {                  // around the small page runs the code that makes it, with its heading right above it
  if (framed === p.key + word) return; framed = p.key + word;
  let t = ascii(texts.get(fileOf(p.key)) || p.el.outerHTML).replace(/<svg[\s\S]*?<\/svg>/g, '<svg>...</svg>'); if (p.key === 'home') t = t.replace(/<h1>[^<]*/, () => '<h1>' + word.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
  const tint = colours(t), flow = [], head = max(0, t.indexOf({ work: 'id="work"', about: 'id="about"', contact: 'id="connect"' }[p.key] || '<h1')); let gap = false, start = 0;
  for (let i = 0; i < t.length; i++) { const blank = t.charCodeAt(i) <= 32; if (blank && gap) continue; gap = blank; if (i === head) start = flow.length; flow.push([blank ? 32 : t.charCodeAt(i), tint[i]]); }
  const w = TEXT, h = 2 * TALL, code = new Uint8Array(w * h * 4), tone = new Uint8Array(w * h * 4), x0 = COL / 2 - 6, up = floor(TALL - hole.h / 2 - .2), low = ceil(TALL + hole.h / 2 + .2); for (let i = 3; i < tone.length; i += 4) tone[i] = 255;
  let i = start + 34 - ((up - 1) * w + w / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (y >= up && y < low && abs(x + .5 - x0) < hole.w / 2 + 1) continue; const [c, k] = flow[(i++ % flow.length + flow.length) % flow.length]; ink(code, tone, 4 * (y * w + x), c, k); }
  for (const [t2, d] of [[tex.file, code], [tex.tint, tone]]) { bind(t2); gl.texSubImage2D(gl.TEXTURE_2D, 0, HERE * COL + 6, MID - TALL, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); }
  gl.generateMipmap(gl.TEXTURE_2D);
}
const wallAt = [HERE * COL + COL / 2, MID];

/* ---------- 6. WebGL ---------- */
let wide = 1.5, tex = {}, prog = {}, ready = 0;   // 1: the water can be drawn, 2: everything can
function build(src, def = '') {          // starts compiling; the graphics driver finishes on its own time
  const p = gl.createProgram(), parts = [[gl.VERTEX_SHADER, 'out vec2 at; void main(){ at = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2.; gl_Position = vec4(at * 2. - 1., 0., 1.); }'], [gl.FRAGMENT_SHADER, src]].map(([type, s]) => { const h = gl.createShader(type); gl.shaderSource(h, '#version 300 es\n' + def + s); gl.compileShader(h); gl.attachShader(p, h); return h; });
  gl.linkProgram(p); return { p, parts };
}
function finish(q) {
  if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw Error(q.parts.map(h => gl.getShaderInfoLog(h)).join() + gl.getProgramInfoLog(q.p));
  q.u = {}; for (let i = 0; i < gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(q.p, i).name; q.u[n] = gl.getUniformLocation(q.p, n); }
}
function texture(unit, near, mips, wrap) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
  for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); return { t, unit };
}
const bind = t => { gl.activeTexture(gl.TEXTURE0 + t.unit); gl.bindTexture(gl.TEXTURE_2D, t.t); };
const pause = ms => new Promise(r => setTimeout(r, ms));
async function light() {
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float'); const side = gl.getExtension('KHR_parallel_shader_compile');
  gl.bindVertexArray(gl.createVertexArray()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  prog = { drop: build(GLASS, '#define LENS\n'), scene: build(GLASS), glow: build(GLOW), post: build(LENS) };
  tex = { page: texture(0, false, true), crop: texture(1, true), file: texture(2, true, false, true), tint: texture(3, false, true, true), type: texture(4, false, true), out: texture(5, false, true), picA: texture(6, false, true), picB: texture(7, false, true), glow: texture(8, false, false) };
  tex.fbo = gl.createFramebuffer(); tex.glowTo = gl.createFramebuffer(); shot = crop = framed = null;
  const done = async q => { if (side) while (!gl.getProgramParameter(q.p, side.COMPLETION_STATUS_KHR)) await pause(20); finish(q); };
  await done(prog.drop); ready = 1; if (open) { sizeLight(); wake(); }   // the water does not wait for the rest
  // the alphabet, 96 px wide per character
  const mono = new FontFace('Cousine', await window.look.get('assets/fonts/cousine.woff2', 'arrayBuffer')); await mono.load(); document.fonts.add(mono);
  const c = make('canvas', { width: 1536, height: 960 }), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1536, 960);
  g.fillStyle = '#fff'; g.font = '152px Cousine,monospace'; g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  for (let k = 0; k < 95; k++) { g.save(); g.beginPath(); g.rect(k % 16 * 96, floor(k / 16) * 160, 96, 160); g.clip(); g.fillText(String.fromCharCode(32 + k), k % 16 * 96 + 48, floor(k / 16) * 160 + 121); g.restore(); }
  bind(tex.type); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  for (const q of [prog.scene, prog.glow, prog.post]) await done(q);
  ready = 2; if (open) sizeLight();
}
let shot = null, snap = null, snapR = 1;
function photograph(n) {                 // the whole page as a picture, for the drop and for the small page in the code
  snapR = min(dpr, 2, 4096 / W, 4096 / H); snap = snap || make('canvas'); snap.width = round(W * snapR); snap.height = round(H * snapR);
  const g = snap.getContext('2d'); g.fillStyle = tone.paper; g.fillRect(0, 0, snap.width, snap.height); draw(g, sheetOf(n), snapR, 0, 0, snapR); shot = n;
  bind(tex.page); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, snap); gl.generateMipmap(gl.TEXTURE_2D);
}
let crop = null;
function sendCrop(c) { if (crop === c) return; crop = c; bind(tex.crop); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, CROP, CROP, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(c.px.buffer)); }
function sizeLight() {
  canvas.width = round(W * wide); canvas.height = round(H * wide);
  const deep = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); tex.small = [max(1, canvas.width >> 2), max(1, canvas.height >> 2)];
  for (const [t, to, w, h] of [[tex.out, tex.fbo, canvas.width, canvas.height], [tex.glow, tex.glowTo, ...tex.small]]) {
    bind(t); gl.texImage2D(gl.TEXTURE_2D, 0, deep ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, deep ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
function common(P) {
  gl.useProgram(P.p); const u = P.u;
  gl.uniform1i(u.uPage, 0); gl.uniform1i(u.uCrop, 1); gl.uniform1i(u.uFile, 2); gl.uniform1i(u.uTint, 3); gl.uniform1i(u.uType, 4); gl.uniform1i(u.uPicA, 6); gl.uniform1i(u.uPicB, 7);
  gl.uniform2f(u.uView, W, H); gl.uniform1f(u.uScale, wide); gl.uniform1f(u.uTime, still.matches ? 3 : clock % 600); const p = tone.g / 255; gl.uniform3f(u.uPaper, p, p, p);
  return u;
}

/* ---------- 7. Depth. It counts doublings; from one page down to the next it is LAP doublings. ---------- */
let depth = 0, goal = 0, speed = 0, LAP = 19.6;
let at = 0;                              // the level of the page we stand on, null while falling
let base = 0;                            // the level of the page above us
let way = 1;                             // 1 down, -1 up
const route = new Map(), sheets = new Map(), spots = new Map(), crops = new Map();
const NOWHERE = { l: null, cx: 0, cy: 0, v: 255, ix: .5, iy: .5, x: 0, y: 0 }, blank = () => ({ x: 0, y: 0, px: new Uint8ClampedArray(CROP * CROP * 4).fill(tone.g), plain: true });
let BLANK;
function keyAt(n) {                      // which page lies at a level; unknown ones follow the order of the site
  if (!route.has(n)) { if (route.has(n - 1)) route.set(n, nextOf(route.get(n - 1))); else if (route.has(n + 1)) route.set(n, aboveOf(route.get(n + 1))); }
  return route.get(n);
}
const pageAt = n => pages.get(keyAt(n));
const sheetOf = n => { if (!sheets.has(n)) sheets.set(n, read(pageAt(n).el)); return sheets.get(n); };
function spotOf(n) {
  if (spots.has(n)) return spots.get(n); const p = pageAt(n); if (!p) return NOWHERE;
  const to = keyAt(n + 1), link = [...p.el.querySelectorAll('a[href]')].find(a => keyOf(a.href) === to && a.offsetWidth > 1);
  if (link && !sheets.has(n)) { p.el.scrollTop = 0; const r = link.getBoundingClientRect(); if (r.bottom > H) p.el.scrollTop = r.top + r.height / 2 - H / 2; }   // coming from below: come out of the link that leads here
  spots.set(n, aim(n, { link })); return spots.get(n);
}
function forget(n) { for (const m of [sheets, spots, crops]) m.delete(n); if (shot === n) shot = null; }
function fresh(el) {                     // a page changed while it was somewhere below or right under us
  for (const [n, key] of route) if (pages.get(key)?.el === el) { if (n === at || at === null && n === base + 1) { sheets.delete(n); if (shot === n) shot = null; painted = ''; wake(); } }
}
function reset() {
  W = box.clientWidth; H = box.clientHeight; dpr = clamp(devicePixelRatio || 1, 1, 3); top = bar.offsetHeight; box.style.setProperty('--bar', top + 'px');
  const old = LAP, z = depth - base * old, across = clamp(sqrt(76 * W / (.6 * H)), 6, 26); hole.w = 2 * round(across / 2); hole.h = hole.w * .6 * H / W;
  LAP = log2(W / (hole.w * CHAR / dpr)); depth = goal = base * LAP + (at !== null ? 0 : z > old - 6 ? LAP - (old - z) : min(z, LAP - .01)); ride = null;
  const P = min(dpr, slow ? 1 : 3); paperEl.width = round(W * P); paperEl.height = round(H * P); painted = '';   // sizing a canvas wipes it
  lines.clear(); setWord(); for (const p of pages.values()) fit(p);
  sheets.clear(); spots.clear(); crops.clear(); shot = crop = framed = null;
  if (ready) { wide = min(dpr, slow ? .6 : W * H > 1.6e6 ? 1 : 1.5); sizeLight(); }
  spray.length = 0; if (!mouse.on) { [drop.tx, drop.ty] = wander(); drop.x = drop.tx; drop.y = drop.ty; } wake();
}

/* Standing on a page, and leaving it */
let auto = 0, ride = null, will = 0, touchedAt = -9, held = false, waited = 0, landings = 0;
function settle(n) {
  const p = pageAt(n), sh = sheets.get(n); at = base = n; depth = goal = n * LAP; speed = 0; auto = 0; ride = null; will = 0; held = true; waited = 0; pan.x = pan.y = 0;
  for (const q of pages.values()) q.el.classList.toggle('now', q === p);
  if (sh) p.el.scrollTop = sh.top; sheets.delete(n); spots.delete(n);
  box.classList.remove('falling', 'pick', 'quiet'); $('label').hidden = true; stage = -1; buttons();
  for (const a of bar.querySelectorAll('nav a')) { const k = keyOf(a.href); if (k === p.key) a.setAttribute('aria-current', 'page'); else if (k === 'work' && !(p.key in PART)) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
  document.title = p.title; if (keyOf(location.href) !== p.key) try { if (paths) history[landings ? 'pushState' : 'replaceState'](null, '', addressOf(p.key)); else location.hash = addressOf(p.key); } catch {}
  if (n > deepest) { deepest = n; if (p.key === 'home') homecoming(); } for (const x of p.el.querySelectorAll('[data-size]')) x.textContent = n > 0 ? `You are ${n === 1 ? 'one page' : n + ' pages'} deep. ${scale()}` : '';
  clearTimeout(resting); resting = setTimeout(() => { if (at !== null) audio?.ctx.suspend(); }, 1500);
  visit(p.el).then(changed => { if (changed) { if (open) fit(p); fresh(p.el); } }); if (landings++ && keys) p.el.focus({ preventScroll: true }); drop.state = 'away'; drop.t = -.15; names.at = -1;
  // the pages people usually go to next can come already
  if (landings === 1) setTimeout(() => load('home').catch(() => {}), 600); setTimeout(() => { if (at === n) load(nextOf(p.key)).catch(() => {}); }, 900);
}
let deepest = 0, keys = false, resting = 0;
function under() {                       // what the visitor is pointing at
  const p = pageAt(at), f = fingers.length ? { x: fingers[0].x0, y: fingers[0].y0 } : mouse.on ? { x: mouse.x, y: mouse.y } : drop.state === 'here' ? { x: drop.x, y: drop.y } : {};
  if (f.x != null) { const e = document.elementFromPoint(f.x, f.y); if (e && main.contains(e)) f.link = e.closest('a[href]'); else if (e && bar.contains(e)) f.y = top + 1; }
  if (p.drop === 'names' && !f.link && names.at >= 0) f.link = names.list[names.at].querySelector('a'); return f;
}
function leave(dir, from = {}) {         // from: where to fall in, and optionally which page to
  const n = at, p = pageAt(n); forget(n); sheetOf(n);
  if (dir > 0) {
    const spot = aim(n, from), own = spot.l && spot.l.link && keyOf(spot.l.link.href), to = from.to || (own && own !== p.key ? own : null) || (p.key === 'home' && leadsTo(word)) || nextOf(p.key);
    for (const k of [...route.keys()]) if (k > n) { route.delete(k); forget(k); } route.set(n + 1, to); spots.set(n, spot); base = n;
    if (pages.has(to)) pages.get(to).el.scrollTop = 0;
  } else base = n - 1;
  p.el.dispatchEvent(new Event('leave')); clearTimeout(resting); listen(); way = dir; at = null; will = 0; waited = 0; painted = ''; box.classList.add('falling'); load(keyAt(dir > 0 ? n + 1 : n - 1)).catch(() => { waited = 99; });
}

const pan = { x: 0, y: 0 };
function place(spot, z) {                // the target starts where it is on the page and drifts to the middle
  const k = clamp(z / 3.2, 0, 1), g = 1 + k * k * (2 * k - 3) + (k - 2 * k * k + k * k * k) * Math.LN2 * 3.2;
  return [W / 2 + (spot.x - W / 2) * g, H / 2 + (spot.y - H / 2) * g];
}
function dive(px, py) {                  // fall into the pixel under the pointer instead
  const z = depth - base * LAP, s = 2 ** z, c = s / dpr, old = spotOf(base); if (log2(c) < 3.3 || log2(c) > 8.6 || !crops.has(base)) return false;
  const [bx, by] = place(old, z), ax = bx + pan.x, ay = by + pan.y, map = crops.get(base);
  const cx = old.cx + floor(old.ix + (px - ax) / c), cy = old.cy + floor(old.iy + (py - ay) / c); let best = null, near = 1e9;
  for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) { const d = x * x + y * y; if (d < near && slotOf(greenAt(map, cx + x, cy + y)) >= 0) { near = d; best = [cx + x, cy + y]; } }   // black has no 1 to fall into: take the closest that does
  if (!best) return false;
  const now = pin({ l: old.l }, best[0], best[1], greenAt(map, ...best)), [nx, ny] = place(now, z); spots.set(base, now); if (hypot(now.cx - map.x - CROP / 2, now.cy - map.y - CROP / 2) > 60) expose(base, now.x, now.y);
  if (!still.matches) { pan.x = ax + (now.x - old.x) * s - nx; pan.y = ay + (now.y - old.y) * s - ny; }
  return true;
}

/* ---------- 8. The water. One big drop that is soft and heavy, and the small ones it leaves behind. ---------- */
const mouse = { x: 0, y: 0, on: false, over: null }, drop = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, wob: 0, wv: 0, state: 'away', t: -1.1, high: 1, trail: 0 }, spray = [], blobs = new Float32Array(48);
const names = { list: [], at: -1, since: 0, pic: null, a: 0, mix: 1, on: 0 };
let idle = 0;
const bigR = () => pageAt(base)?.drop === 'names' ? clamp(min(W, H) * .15, 44, 130) : clamp(min(W, H) * .15, 44, 118);
function wander() {                      // where an undisturbed drop drifts to
  const p = at === null ? null : pageAt(at); if (!p || !p.drop) return [W / 2, H / 2]; const t = clock * .16 + .3;
  if (p.drop === 'names') { const li = names.list[max(0, names.at)]; if (!li) return [W / 2, H / 2]; const q = [...li.querySelector('a').getClientRects()].at(-1), R = bigR(); return beside(q.right - q.width * .3, q.top + q.height * .3, q.bottom - q.height * .3, R); }
  const b = [...p.el.querySelectorAll('.big span')].map(s => s.getBoundingClientRect()), x0 = min(...b.map(q => q.left)), x1 = max(...b.map(q => q.right)), y0 = min(...b.map(q => q.top)), y1 = max(...b.map(q => q.bottom)), R = bigR();
  return [mix(x0 + R, x1 - R, .5 - .5 * Math.cos(t)), mix(y0, y1, .5 + .22 * Math.sin(t * 2.3 - .9))];
}
function beside(x, up, low, R) {          // next to a name, never on it: above, or below when there is no room above
  const side = x + R * 1.5 > W ? -1 : 1, over = up - R * 1.15; drop.tx = clamp(x + side * R * .6, R * .7, W - R * .7); drop.ty = over > top + R * .7 ? over : low + R * 1.2; return [drop.tx, drop.ty];
}
function shed(x, y, full, life) { if (spray.length > 10) spray.shift(); spray.push({ x, y, full, life, r: 0, t: -Math.random() * .07 }); }
function pour(dt) {
  const p = at === null ? null : pageAt(at), R = bigR(), calm = still.matches, small = p && p.drop === 'word' && mouse.on && mouse.over?.closest('.foot,header,input'), want = p && p.drop && !small && (p.key !== 'contact' || mouse.on && idle < 9) && document.activeElement !== $('mine') && !document.querySelector('dialog[open]');
  if (p && p.drop === 'names') visitNames(dt);
  if (drop.state === 'away') {
    if (want && ready) { drop.t += dt / .46; if (calm) drop.t = 1; if (drop.t > 0) { drop.state = 'falling'; if (!mouse.on) [drop.tx, drop.ty] = wander(); drop.x = drop.tx; drop.y = drop.ty; drop.vx = drop.vy = 0; } }
  } else if (!want) { drop.state = 'away'; drop.t = -.15; drop.high = 1; if (p && spray.length < 6) for (let i = 0; i < 4; i++) { const a = Math.random() * 2 * PI; shed(drop.x + Math.cos(a) * R * .5, drop.y + Math.sin(a) * R * .5, mix(4, 13, Math.random()), .1 + Math.random() * .3); } }
  if (drop.state === 'falling') {
    drop.t += dt / .46; const t = clamp(drop.t, 0, 1); drop.high = 1 - t * t;
    if (drop.t >= 1) { drop.state = 'here'; drop.high = 0; if (!calm) { drop.wv = 1.5; plip(1); for (let i = 0; i < 8; i++) { const a = Math.random() * 2 * PI, d = R * mix(1.2, 2.05, Math.random()); shed(drop.x + Math.cos(a) * d, drop.y + Math.sin(a) * d, mix(3, 15, Math.random() ** 2), mix(4, 11, Math.random())); } } }
  }
  // it follows the pointer; left alone, it wanders over the letters
  if (p && p.drop) {
    if (mouse.on && idle < 9) { if (p.drop === 'names') beside(mouse.x, mouse.y, mouse.y, R); else { drop.tx = mouse.x; drop.ty = mouse.y; } }
    else if (!calm) [drop.tx, drop.ty] = wander();
  }
  const pull = calm ? 400 : 60, drag = calm ? 40 : 11; drop.vx += ((drop.tx - drop.x) * pull - drop.vx * drag) * dt; drop.vy += ((drop.ty - drop.y) * pull - drop.vy * drag) * dt; drop.x += drop.vx * dt; drop.y += drop.vy * dt;
  const v = hypot(drop.vx, drop.vy); drop.wv += (-drop.wob * 190 - drop.wv * 4.6 + (v > 260 ? 2.2 : 0)) * dt; drop.wob = clamp(drop.wob + drop.wv * dt, -.07, .07);
  if (drop.state === 'here' && v > 480 && !calm) { drop.trail += v * dt; if (drop.trail > R * 1.15) { drop.trail = 0; const q = (Math.random() - .5) * R * .9; shed(drop.x - drop.vx / v * R * .92 - drop.vy / v * q, drop.y - drop.vy / v * R * .92 + drop.vx / v * q, mix(2.5, 8, Math.random()), mix(2, 5, Math.random())); } } else drop.trail = max(0, drop.trail - dt * 40);
  // small drops land, get swallowed by the big one, or dry up
  for (let i = spray.length; i--;) {
    const d = spray[i]; d.t += dt; const met = drop.state === 'here' && d.t > .3 && hypot(d.x - drop.x, d.y - drop.y) < R * .96;
    if (met) { if (!d.met) { d.met = 1; drop.wv += d.full * .02; } d.full *= exp(-dt * 11); } else if (d.t > d.life) d.full -= dt * 5;
    d.r = d.full * clamp(d.t / .1, 0, 1) * (1 + .4 * Math.sin(PI * clamp(d.t / .3, 0, 1))); if (d.full < .7) spray.splice(i, 1);
  }
}
function wet(f) {                        // pack the drops for the graphics card, and say which part of the screen they cover
  const R = bigR(), big = drop.state === 'here' || drop.state === 'falling' && drop.t > 0, list = [[drop.x, drop.y, big ? R * f * (1 + drop.high * 1.5) : -80], ...spray.map(d => [d.x, d.y, d.r * f])];
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9, n = 0; blobs.fill(0);
  for (const [x, y, r] of list) { blobs.set([x, y, r, 0], 4 * n++); if (r <= 0) continue; const m = r * (1.25 + drop.high * 1.6) + 8; a = min(a, x - m); b = min(b, y - m); c = max(c, x + m + r * .4); d = max(d, y + m + r * .6); }
  return { n, box: [a, b, c, d], any: c > a };
}

/* Work: the drop shows the project somebody points at. Left alone it looks at them one by one. */
const pictures = new Map();
function picture(url) {                  // cut to a square; flat backgrounds keep their whole motif, photos fill the drop
  if (!pictures.has(url)) pictures.set(url, (async () => {
    const im = make('img', { src: url }); await im.decode(); const S = 512, g = make('canvas', { width: S, height: S }).getContext('2d'), w = im.naturalWidth, h = im.naturalHeight, t = make('canvas', { width: 2, height: 2 }).getContext('2d', { willReadFrequently: true });
    t.fillStyle = '#fff'; t.fillRect(0, 0, 2, 2); for (const [i, x, y] of [[0, 0, 0], [1, w - 4, 0], [2, 0, h - 4], [3, w - 4, h - 4]]) t.drawImage(im, x, y, 4, 4, i % 2, i >> 1, 1, 1);
    const c = t.getImageData(0, 0, 2, 2).data, flat = [1, 2, 3].every(i => [0, 1, 2].every(k => abs(c[4 * i + k] - c[k]) < 7)), k = flat ? max(S / w, min(S / h, S * 1.22 / w)) : max(S / w, S / h);
    g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect(0, 0, S, S); g.drawImage(im, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k); return g.canvas;
  })().catch(() => null));
  return pictures.get(url);
}
function visitNames(dt) {
  if (!names.list.length || !names.list[0].isConnected) names.list = [...pageAt(at).el.querySelectorAll('.names li')];
  const over = mouse.on && mouse.over ? names.list.indexOf(mouse.over.closest('.names li')) : -1, focus = names.list.indexOf(document.activeElement?.closest?.('.names li'));
  names.since += dt; if (focus >= 0 && keys) show(focus); else if (over >= 0) show(over); else if (names.at < 0 || names.since > 3.4 && (!mouse.on || idle > 9) && !still.matches) show((names.at + 1) % names.list.length);
  names.mix = min(1, names.mix + dt / .22); names.on = clamp(names.on + (names.pic ? dt : -dt) / .22, 0, 1);
}
function show(i) {
  if (i === names.at) { if (names.list[i].contains(mouse.over)) names.since = 0; return; } names.at = i; names.since = 0; const li = names.list[i], url = li.dataset.pic;
  names.list.forEach((q, k) => q.classList.toggle('on', k === i)); $('told').replaceChildren(make('b', { textContent: li.querySelector('a').textContent }), li.querySelector('.what').textContent);
  if (!url) { names.pic = null; return; }
  picture(url).then(c => {
    if (names.at !== i || !c || !ready) return; [tex.picA, tex.picB] = [tex.picB, tex.picA]; bind(tex.picB); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    names.mix = names.pic ? 0 : 1; names.pic = url; if (!still.matches) drop.wv += .9; wake();
  });
}

/* ---------- 9. One frame ---------- */
const turnAt = () => 3.55 - .6 * clamp((1300 - W) / 900, 0, 1);
const PX = .0254 / 96;                   // a css pixel, in metres
let lit = false, painted = '';
const eye = { x: 0, y: 0, tx: 0, ty: 0, seen: -9, x0: 0, y0: 0, px: 0, py: 0, on: 0 };
function frame(dt) {
  clock += dt;
  const z = depth - base * LAP, spot = at === null ? spotOf(base) : NOWHERE, s = 2 ** z, c = s / dpr, lc = log2(c), w = CHAR * c, left = LAP - z, small = 2 ** -left;   // small: size of the next page inside the code
  const below = left < LAP * .28 ? pageAt(base + 1) : null; if (ready) { if (below && shot !== base + 1) photograph(base + 1); if (below) frameWith(below); else if (at !== null && pageAt(at).drop && shot !== at && drop.t > -.1) photograph(at); }
  pan.x *= exp(-dt * 3.4); pan.y *= exp(-dt * 3.4);
  const [bx, by] = place(spot, z), ax = bx + pan.x, ay = by + pan.y, P = paperEl.width / W, cells = lc - 3.05;

  // paper: the page itself, sharp at any size
  const seen = [depth, W, H, spot.x, spot.y, pan.x, eye.on && z < 3.4 + log2(dpr) && z > .3 ? eye.x0 + eye.y0 * 9999 : 0].join();
  if (at === null && (cells < 1.75 || left < 1.4) && seen !== painted) {
    painted = seen; paper.setTransform(1, 0, 0, 1, 0, 0); paper.fillStyle = tone.paper; paper.fillRect(0, 0, paperEl.width, paperEl.height);
    if (left < 1.4) { if (below) draw(paper, sheetOf(base + 1), P * small, P * W / 2 * (1 - small), P * H / 2 * (1 - small), P); }
    else if (pageAt(base)) { const x = ax - spot.x * s, y = ay - spot.y * s, open = draw(paper, sheetOf(base), P * s, P * x, P * y, P, still.matches && z < .5 ? 0 : ease(.3, 1.05, z)); if (open.length) skeleton(open, s, x, y, P, z); }
  }
  if (ready) {
    const on = at === null && cells > 0, dark = ease(6.4, 7.7, lc) * ease(.5, 1.7, left), soak = z < 1 ? 1 - ease(0, .3, z) : 0, water = !on && soak > .02 && pageAt(base)?.drop ? wet(soak) : { any: false };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0);
    if (on) {
      const map = crops.get(base) || BLANK, u = common(prog.scene), T = tilt(dark), across = .026 * c; sendCrop(map);
      gl.uniform2f(u.uAt, ax, ay); gl.uniform2i(u.uCell, spot.cx, spot.cy); gl.uniform2f(u.uIn, spot.ix, spot.iy); gl.uniform4i(u.uGrid, map.x, map.y, CROP, CROP); gl.uniform1f(u.uPlain, map.plain ? 1 : 0);
      gl.uniform1f(u.uC, c); gl.uniform1f(u.uW, w); gl.uniform2f(u.uO, ...wallAt); gl.uniform1f(u.uWall, ease(6.4, 8.9, log2(across))); gl.uniform1f(u.uTurn, turnAt());
      gl.uniform2f(u.uWin, below ? W / 2 * small : 0, H / 2 * small); gl.uniform1f(u.uHole, ease(1.35, .95, left)); gl.uniform1f(u.uDrawn, clamp((4.5 - left) / 2.3, 0, 1)); gl.uniform2f(u.uTilt, ...T); gl.uniform4f(u.uPeek, eye.x0 - ax, eye.y0 - ay, clamp(min(W, H) * .26, 110, 230), eye.on);
      for (const t of ['page', 'crop', 'file', 'tint', 'type']) bind(tex[t]);
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, tex.fbo); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3);
      bind(tex.out); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, dark > 0 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (dark > 0) gl.generateMipmap(gl.TEXTURE_2D);
      const bloom = dark * mix(.60, .34, ease(13, 15, lc)) * ease(.9, 2.2, left); if (bloom > 0) { const q = prog.glow; gl.useProgram(q.p); gl.uniform1i(q.u.uS, 5); gl.uniform2f(q.u.uRes, canvas.width, canvas.height); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, tex.glowTo); gl.viewport(0, 0, ...tex.small); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.viewport(0, 0, canvas.width, canvas.height); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); const q = prog.post; gl.useProgram(q.p); bind(tex.glow);
      gl.uniform1i(q.u.uS, 5); gl.uniform1i(q.u.uG, 8); gl.uniform2f(q.u.uRes, canvas.width, canvas.height); gl.uniform2f(q.u.uMid, ax / W, 1 - ay / H); gl.uniform1f(q.u.uTime, clock % 60);
      gl.uniform1f(q.u.uDark, dark); gl.uniform2f(q.u.uCard, small * .5, small * .5); gl.uniform1f(q.u.uBloom, bloom);
      gl.uniform1f(q.u.uBlur, still.matches ? 0 : clamp(abs(speed) * .055 - .03, 0, .5) * dark); gl.uniform1f(q.u.uSoft, dark * 2.6 * (1 - ease(15.5, 17, lc)));
      gl.drawArrays(gl.TRIANGLES, 0, 3); lit = true;
    } else if (water.any && shot !== null) {
      const u = common(prog.drop), e = clamp(hypot(drop.vx, drop.vy) / 5200, 0, .16), [x0, y0, x1, y1] = water.box; gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4fv(u['uBlob[0]'], blobs); gl.uniform1i(u.uBlobs, water.n); gl.uniform2f(u.uLens, snapR, drop.high); gl.uniform1f(u.uC, 25 * snapR); gl.uniform4f(u.uWob, Math.atan2(drop.vy, drop.vx), e, drop.wob, clock * 3.1);
      gl.uniform2f(u.uPic, pageAt(base).drop === 'names' ? names.on : 0, names.mix); gl.uniform1i(u.uPicA, tex.picA.unit); gl.uniform1i(u.uPicB, tex.picB.unit); for (const t of ['page', 'type', 'picA', 'picB']) bind(tex[t]);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x0 * wide, (H - y1) * wide, (x1 - x0) * wide, (y1 - y0) * wide); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); lit = true;
    } else if (lit) { gl.clear(gl.COLOR_BUFFER_BIT); lit = false; }
  }
  if (at === null) tellAll(z, lc, w, left, spot);
}
function tilt(a) {
  const own = clock - eye.seen < 3 ? 0 : 1, sx = Math.sin(clock * .31) * .75, sy = Math.cos(clock * .23) * .6;
  eye.x += ((own ? sx : eye.tx) - eye.x) * .05; eye.y += ((own ? sy : eye.ty) - eye.y) * .05;
  return still.matches ? [0, 0] : [eye.x * a, eye.y * a];
}
/* The letter without its ink: outline, points and handles, straight from the font file. */
function skeleton(open, s, x0, y0, P, z) {
  const pull = still.matches ? 0 : eye.on * (1 - ease(2.5, 3.3, z - log2(dpr))), g = paper, blue = t => `rgba(${tone.link},${t})`, late = 1 - ease(4.2, 5.2, z - log2(dpr)), rows = new Set();
  g.setTransform(P, 0, 0, P, 0, 0); g.font = '14px Tinos,serif'; g.textBaseline = 'alphabetic';
  for (const [l, a] of open) if (!rows.has(l.y)) {
    rows.add(l.y); g.strokeStyle = blue(.35 * a * late); g.lineWidth = 1; g.fillStyle = blue(a * late);
    for (const [v, name] of [[0, 'baseline'], [.459, 'x-height'], [.655, 'cap height']]) { const y = round(y0 + (l.y - v * l.size) * s) + .5; if (y < -20 || y > H + 20) continue; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.fillText(name, 16, y - 5); }
  }
  for (const [l, a] of open) {
    // points near the pointer lean towards it and drag the outline along
    const x = x0 + l.x * s, y = y0 + l.y * s, f = l.size * s, loops = l.g.loops.map(pts => pts.map(p => {
      const X = x + p.x * f, Y = y - p.y * f, dx = eye.x0 - X, dy = eye.y0 - Y, k = pull * max(0, 1 - hypot(dx, dy) / 240) ** 2 * .62;
      return { x: X + dx * k, y: Y + dy * k, on: p.on, was: p };
    }));
    g.beginPath(); trace(g, loops); g.fillStyle = g.strokeStyle = l.color; g.globalAlpha = mix(1, .07, a); g.fill(); g.globalAlpha = a; g.lineWidth = 1.6; g.stroke(); g.globalAlpha = 1;
    const grow = min(ease(.45, 1.7, z), ease(.05, .9, a)), total = l.g.count; let i = 0;
    for (const pts of loops) pts.forEach((p, k) => {
      const show = ease(i / total * .7, i / total * .7 + .3, grow); i++; if (show <= 0) return;
      const q = pts[(k + 1) % pts.length], X = p.x, Y = p.y;
      if (!p.on || !q.on) { g.strokeStyle = blue(.75 * show); g.lineWidth = 1; g.beginPath(); g.moveTo(X, Y); g.lineTo(q.x, q.y); g.stroke(); }
      if (X < -40 || X > W + 40 || Y < -40 || Y > H + 40) return;
      const r = (p.on ? 4 : 3.6) * (1 + (1 - show) * 2.5); g.fillStyle = p.on ? blue(show) : tone.paper; g.strokeStyle = blue(show); g.lineWidth = 1.5; g.beginPath();
      if (p.on) g.rect(X - r, Y - r, 2 * r, 2 * r); else g.arc(X, Y, r, 0, 7); g.fill(); g.stroke();
      if (z > .9) { g.fillStyle = blue(ease(.9, 1.6, z) * show * late); g.fillText(`${round(p.was.x * 2048)}, ${round(p.was.y * 2048)}`, X + 9, Y - 8); }
    });
  }
}

/* ---------- 10. Words ---------- */
const STOPS = ['Page', 'Letter', 'Pixels', 'Light', 'Bits', 'File', 'Browser'];
const stopAt = [() => 0, () => { const S = spotOf(base).l?.size || 300; return clamp(log2(min(H * 1.05 / (S * .69), W * .92 / (S * .56))), 1.2, 3.2 + log2(dpr)); }, () => log2(52 * dpr), () => log2(205 * dpr), () => log2(1420 * dpr), () => min(turnAt() + .2 + log2(dpr / CHAR), LAP - 2.7), () => LAP - 1.6];
const PACE = [.95, .92, 1, .8, 1, 1.35, .95];   // doublings a second when you just let yourself fall
const number = n => round(n).toLocaleString('en');
function metres(m) {
  const cut = v => v >= 100 ? number(Number(v.toPrecision(2))) : String(Number(v.toPrecision(2)));
  const ly = m / 9.461e15, km = m / 1000;
  if (ly >= 1e9) return cut(ly / 1e9) + ' billion light-years'; if (ly >= 1e6) return cut(ly / 1e6) + ' million light-years'; if (ly >= 1) return cut(ly) + (ly < 1.05 ? ' light-year' : ' light-years');
  if (km >= 1e12) return cut(km / 1e12) + ' trillion km'; if (km >= 1e9) return cut(km / 1e9) + ' billion km'; if (km >= 1e6) return cut(km / 1e6) + ' million km'; if (km >= 1) return cut(km) + ' km';
  if (m >= 1) return cut(m) + ' m'; if (m >= .01) return cut(m * 100) + ' cm'; if (m >= .001) return cut(m * 1000) + ' mm'; if (m >= 1e-6) return cut(m * 1e6) + ' thousandths of a millimetre'; if (m >= 1e-9) return cut(m * 1e9) + ' millionths of a millimetre';
  return '';
}
const BIGGER = [[2, 'longer than a bed'], [4.5, 'longer than a car'], [12, 'longer than a bus'], [30, 'longer than a blue whale'], [105, 'longer than a football pitch'], [828, 'longer than the Burj Khalifa is tall'], [8849, 'wider than Everest is tall'], [3.214e6, 'longer than India from north to south'], [3.475e6, 'wider than the Moon'], [1.2742e7, 'wider than the Earth'], [1.43e8, 'wider than Jupiter'], [3.844e8, 'more than the distance to the Moon'], [1.3927e9, 'wider than the Sun'], [2.992e11, 'wider than Earth\'s path around the Sun'], [8.99e12, 'wider than the orbit of Neptune'], [4.0e16, 'more than the distance to the next star'], [9.461e20, 'wider than the Milky Way'], [2.365e22, 'more than the distance to the Andromeda galaxy'], [8.8e26, 'wider than the universe we can see']];
const SMALLER = [[.1, 'smaller than your hand'], [.01, 'smaller than a fingernail'], [5e-5, 'thinner than a hair'], [7e-6, 'smaller than a red blood cell'], [1e-6, 'smaller than a bacterium'], [2e-8, 'smaller than a virus'], [2e-9, 'thinner than a strand of DNA'], [1e-10, 'smaller than an atom'], [1.7e-15, 'smaller than a proton'], [1.6e-35, 'smaller than anything physics can measure']];
function scale() {
  const m = W * PX * 2 ** depth, list = depth >= 0 ? BIGGER.filter(b => m > b[0]) : SMALLER.filter(b => m < b[0]), like = list.at(-1), size = metres(m);
  return `The page you started on is now ${[size && size + ' wide', like && like[1]].filter(Boolean).join(', ')}.`;
}
let stage = -1, told = '', sized = 0, steps = [];
function tellAll(z, lc, w, left, spot) {
  const i = left < .3 || z < .5 ? 0 : lc < 3.75 ? 1 : lc < 6.55 ? 2 : lc < 9.2 ? 3 : lc < 13.3 ? 4 : w < 2 ** (turnAt() + 1.04) && left > 1.9 ? 5 : 6, l = spot.l, ch = l ? l.g.ch : 'o', map = crops.get(base) || BLANK, next = pageAt(base + 1);
  box.classList.toggle('pick', lc > 3.6 && lc < 8.4 && !ride); $('label').hidden = i === 0 || ride && !ride.stage;   // no time to read on a quick trip
  if (i !== stage) { stage = i; sized = 0; steps.forEach((a, k) => k + 1 === i ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')); }
  const read = [...texts.values()].reduce((a, t) => a + t.length, 0) || 1000;
  const t = i === 1 ? `The ${ch} is not a picture. It is ${l ? l.g.count : 0} points and the ${!l || l.g.loops.some(p => p.some(q => !q.on)) ? 'curves' : 'lines'} between them.`
    : i === 2 ? `A screen cannot draw a curve. It fills squares, each with ${map.plain ? 'a number from 0 for black to 255 for white' : 'three numbers for red, green and blue'}. Pick one to fall into it.`
    : i === 3 ? `Look closer and the ${map.plain ? 'white is gone' : 'colour falls apart'}. On most screens each square is three tiny lights: red, green and blue.`
    : i === 4 ? `This green light is set to ${spot.v} out of 255. In ones and zeros that is ${spot.v.toString(2).padStart(8, '0')}.`
    : i === 5 ? `It all started as text in a file. Eight ones and zeros make one letter, and what you are looking at took about ${number(round(read / 1000) * 1000)} letters.`
    : i === 6 ? `Your browser reads the file from top to bottom and draws what it says${next ? `. This one is ${nameOf(next)}.` : '.'}` : told;
  if (t !== told) $('tell').textContent = told = t;
  if (i && clock > sized) { $('size').textContent = scale(); sized = clock + .16; }
}
const nameOf = p => p.key === 'home' ? 'the first page' : p.title.replace(/ [\u2014|-] .*$/, '');

/* The word on the first page can be anybody's word. */
let word = 'Senvor', inkOwn = null, gilded = false, how = null;
const cleaned = t => [...t].filter(c => c === ' ' || BOLD.has(c)).join('').replace(/\s+/g, ' ').trimStart().slice(0, 14);
const leadsTo = t => { const k = t.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'); return ['work', 'about', 'contact', ...projects].find(p => p === k || p.split('-')[0] === k && k.length > 3); };
function setWord() { const el = $('word'); if (!el) return; el.dataset.text = word.trim(); el.style.color = inkOwn || ''; if (open) fitBig(el); }
function tellHow(text) { const p = $('how'); if (!p) return; how ??= p.textContent; p.textContent = text || how; }
const homecoming = () => tellHow('You fell all the way through this site and landed back on its first page. You never turned around.');
function setInk(c, by) { c = /^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : null; inkOwn = c === tone.ink ? null : c; $('ink').value = inkOwn || tone.ink; gilded = by === 'gold'; }
function write(t, c) {                   // new word or new ink: everything below is made of it
  if (c !== undefined) setInk(c); const best = /^ht1$/i.test(t.trim()); if (best && !inkOwn) setInk('#ffaa00', 'gold'); else if (!best && gilded) setInk(null);   // high tier one is gold
  word = t.trim() ? t : 'Senvor'; setWord(); const to = leadsTo(word); tellHow(to ? `${word.trim()} is a real place on this site. ${matchMedia('(hover: none)').matches ? 'Swipe up on it' : 'Put the water drop on it and scroll'}, and that is where you land.` : ''); fresh(pages.get('home').el);
}
let linking = 0, linked = '';
function own() {
  const field = $('mine'), swatch = $('ink');
  const link = () => { clearTimeout(linking); linking = setTimeout(() => { if (!open || at === null || keyAt(at) !== 'home') return; const t = word.trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''), h = !t || word === 'Senvor' && !inkOwn ? '#top' : !inkOwn ? '#w-' + t : `#c-${inkOwn.slice(1)}-${t}`; try { if (location.hash !== h && (location.hash || h !== '#top')) location.replace(linked = h); } catch {} }, 700); };
  field.addEventListener('input', () => { const raw = field.value, t = cleaned(raw); if (t !== raw) field.value = t; write(t); if ([...raw].some(c => c !== ' ' && !BOLD.has(c))) tellHow('This page only knows Latin letters, numbers and signs.'); link(); });
  field.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') field.blur(); }); swatch.addEventListener('input', () => { gilded = false; write(word, swatch.value); link(); });
}
function fromLink() {                    // #w-Hello and #c-ffaa00-Hello bring a word along
  const m = /^#(?:w|c-([0-9a-f]{6}))-(.+)$/i.exec(location.hash); if (!m || !$('mine') || location.hash === linked) return; linked = ''; const t = cleaned(m[2].replace(/-/g, ' ')); if (!t.trim()) return;
  $('mine').value = t; write(t, m[1] ? '#' + m[1] : null);
}

/* ---------- 11. Moving ---------- */
let slow = 0;                            // 1: this machine cannot keep up, so links just open their page
try { slow = +sessionStorage.getItem('slow') || 0; } catch {}
const plainly = () => still.matches || slow > 1 || ready < 2;
async function jump(key) {               // no fall, just the page
  const p = await load(key).catch(() => null); if (!p) { location.href = window.deep.address(key); return; }
  const n = (at ?? base) + 1; for (const k of [...route.keys()]) if (k >= n) { route.delete(k); forget(k); } route.set(n, key); p.el.scrollTop = 0; base = n; settle(n); wake();
}
function travel(key, from = {}) {        // every link on the site is a fall
  if (plainly()) return jump(key);
  if (at !== null) { if (keyAt(at) === key) { pageAt(at).el.scrollTo({ top: 0, behavior: 'smooth' }); return; } leave(1, { ...from, to: key }); }
  else if (keyAt(base + 1) !== key || way < 0) { if (depth - base * LAP > LAP - 7) { after = key; } else { route.set(base + 1, key); forget(base + 1); framed = null; way = 1; load(key).catch(() => { waited = 99; }); } }
  begin((base + 1) * LAP);
}
let after = null, rides = 0;
function begin(to, len) { auto = 0; will = 0; const far = abs(to - depth) / LAP; ride = { from: depth, to, t: 0, len: len || max(.7, (rides++ ? rides > 4 ? 1.7 : 2.2 : 3.2) * far ** .6) }; wake(); }
function push(d) {                       // a scroll or a swipe, in doublings
  if (ride) { if (ride.stage) ride = null; else return; } if (at !== null) leave(sign(d), under());
  if (auto && d * auto < 0) { auto = 0; will = 0; goal = depth; } will = d * will < 0 ? d : will + d; touchedAt = clock; goal = clamp(goal + d, base * LAP, (base + 1) * LAP);
  if (abs(will) > .75) auto = sign(will); buttons(); wake();
}
function buttons() { const b = $('fall'); if (!b) return; const go = at === null && auto; b.textContent = go ? 'Stop' : still.matches ? 'Look inside' : 'Fall'; b.setAttribute('aria-pressed', !!go); }
function toggle() {
  if (still.matches) { const n = at === null ? stage + 1 : 1; if (at !== null) leave(1, under()); if (n > 6) { goal = depth = (base + 1) * LAP; settle(base + 1); wake(); } else { depth = goal = base * LAP + stopAt[n](); wake(); } return; }
  if (ride && !ride.stage) return; if (at === null && auto) { auto = 0; goal = depth; } else { if (at !== null) leave(1, under()); ride = null; auto = 1; } buttons(); wake();
}
function visitStage(i) { const to = base * LAP + stopAt[i](); if (still.matches) { depth = goal = to; wake(); return; } begin(to, clamp(abs(to - depth) * .3, .8, 3)); ride.stage = true; buttons(); }

const scrolls = (el, d) => d > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1.5 : el.scrollTop > 0;
let wheeled = 0;
addEventListener('wheel', e => {
  if (!open || e.target.closest?.('dialog,select')) return; const p = at === null ? null : pageAt(at), now = performance.now(), gap = now - wheeled; wheeled = now; idle = 0; wake();
  const d = clamp((e.ctrlKey ? -e.deltaY * 5 : e.deltaY) * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 300 : 1), -260, 260) * .0036; if (gap > 170) held = false;
  if (p) { if (e.ctrlKey && (!p.drop || plainly())) return; if (!e.ctrlKey && scrolls(p.el, d)) { held = true; return; } }   // the page has more to show, or the browser wants to zoom
  e.preventDefault(); if (held || !d || plainly()) return; push(d);
}, { passive: false });

const fingers = []; let pinch = 0, flick = 0, swipe = null, tapped = 0, swiped = 0;
addEventListener('touchstart', e => { if (!open) return; idle = 0; wake(); mouse.on = false; tapped = performance.now(); fingers.length = 0; for (const t of e.touches) fingers.push({ id: t.identifier, x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, t: e.timeStamp }); swipe = null; pinch = 0; flick = 0; if (e.target !== $('mine')) $('mine')?.blur(); }, { passive: true });
addEventListener('touchmove', e => {
  if (!open || e.target.closest?.('dialog,input,select')) return; const p = at === null ? null : pageAt(at), f = fingers[0], t = [...e.touches].find(q => q.identifier === f?.id); if (!t) return; idle = 0;
  if (e.touches.length > 1) { if (p && !p.drop || plainly()) return; e.preventDefault(); const a = e.touches[0], b = e.touches[1], d = hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) push(log2(d / pinch) * 1.5); pinch = d; return; }
  const dy = f.y - t.clientY; if (swipe === null) { const far = f.y0 - t.clientY; if (abs(far) < 5) return; swipe = p && scrolls(p.el, far) ? 'page' : 'fall'; }
  if (swipe === 'page') return; if (e.cancelable) e.preventDefault(); if (plainly()) return; flick = mix(flick, dy / max(8, e.timeStamp - f.t), .6); f.x = t.clientX; f.y = t.clientY; f.t = e.timeStamp; push(dy / 95);   // flick: px a millisecond
}, { passive: false });
const lift = e => { if (!open) return; if (swipe) swiped = performance.now(); if (swipe === 'fall' && !e.touches.length && !plainly() && at === null && e.timeStamp - fingers[0]?.t < 120) push(clamp(flick * 2.4, -4, 4)); if (!e.touches.length) fingers.length = 0; swipe = null; };
addEventListener('touchend', lift); addEventListener('touchcancel', lift);

addEventListener('pointermove', e => {
  if (!open || e.pointerType !== 'mouse' || performance.now() - tapped < 900 || !e.movementX && !e.movementY && !mouse.on) return;   // some browsers report a mouse at 0, 0 on load
  if (!mouse.on && at !== null) { drop.vx += 1; } mouse.on = true; mouse.x = e.clientX; mouse.y = e.clientY; mouse.over = e.target.closest ? e.target : null; idle = 0; keys = false; wake();
  if (clock - eye.seen > 2 && eye.on < .05) { eye.x0 = e.clientX; eye.y0 = e.clientY; } eye.seen = clock; eye.px = e.clientX; eye.py = e.clientY; eye.tx = e.clientX / W * 2 - 1; eye.ty = e.clientY / H * 2 - 1;
  const a = e.target.closest?.('.page a[href]'), k = a && keyOf(a.href); if (k && a !== hovered) { hovered = a; setTimeout(() => { if (hovered === a) load(k).catch(() => {}); }, 90); } else if (!a) hovered = null;
});
let hovered = null;
document.addEventListener('pointerleave', () => { mouse.on = false; });
addEventListener('click', e => {
  if (!open || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !e.target.closest) return; idle = 0; wake(); const a = e.target.closest('a[href]');
  if (a) { const key = !a.target && keyOf(a.href); if (!key) return; e.preventDefault(); keys = !e.detail; const r = a.getBoundingClientRect(), p = e.detail ? { x: e.clientX, y: e.clientY } : { x: r.left + r.width * .1, y: r.top + r.height * .5 }; travel(key, main.contains(a) ? { ...p, link: a } : { x: p.x, y: top + 1 }); return; }
  if (e.target.closest('header,button,input,label,select,dialog,aside,iframe')) return;
  if (performance.now() - swiped < 400) return;   // the end of a swipe is not a tap
  if (at === null) { if (ride) ride.len = min(ride.len, .5); else if (!dive(e.clientX, e.clientY)) toggle(); return; }
  if (pageAt(at).drop === 'word' && !e.target.closest('.foot')) { if (still.matches) toggle(); else if (!plainly()) { leave(1, { x: e.clientX, y: e.clientY }); auto = 1; buttons(); } }
});
document.addEventListener('keydown', e => {
  if (!open) return; e.stopPropagation();   // the shortcuts of the normal look listen further out and must not hear this
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; idle = 0; keys = true; wake();
  const d = { ArrowDown: .5, ArrowUp: -.5, PageDown: 1.6, PageUp: -1.6, ' ': e.shiftKey ? -1.6 : 1.6 }[e.key];
  if (e.key === '/' && $('mine') && at !== null && keyAt(at) === 'home') { e.preventDefault(); $('mine').focus(); $('mine').select(); return; }
  if (e.key === 'Escape' && at === null) { if (!ride) begin((way > 0 ? base + 1 : base) * LAP, 1); return; }
  if (!d || e.key === ' ' && e.target.closest('a,button')) return;
  if (at === null) { e.preventDefault(); if (ride) return; if (e.key === ' ') toggle(); else push(d); return; }
  const el = pageAt(at).el; if (!scrolls(el, d) && !plainly()) { e.preventDefault(); if (!e.repeat) push(d); } else if (document.activeElement !== el && !el.contains(document.activeElement)) { e.preventDefault(); el.scrollBy({ top: sign(d) * (abs(d) > 1 ? H * .85 : 60), behavior: 'smooth' }); }
});
addEventListener('popstate', () => {     // the browser's Back button climbs back up
  if (!open) return; const key = keyOf(location.href); if (at !== null && keyAt(at) === key) { fromLink(); return; } if (plainly()) { jump(key); return; }
  if (at !== null && route.has(at - 1) && keyAt(at - 1) === key) { leave(-1); begin(base * LAP, 1.9); } else travel(key);
});

/* ---------- 12. Sound: a tone that always falls and never gets lower (a Shepard-Risset glissando). ---------- */
// It is on unless somebody turned it off. Browsers allow sound only after a click, so js/look.js opens it with the press on the water drop.
let audio = null, loud = true; try { loud = localStorage.getItem('deep-sound') !== 'off'; } catch {}
function sound() {                       // the button
  loud = !loud; try { localStorage.setItem('deep-sound', loud ? 'on' : 'off'); } catch {} hear(); wake();
}
function hear() {
  $('sound')?.setAttribute('aria-pressed', loud); if (!loud || !open) { audio?.ctx.suspend(); return; }
  if (!audio) try {
    const ctx = window.look.sound(), out = ctx.createGain(), soft = ctx.createBiquadFilter(), N = 9;
    soft.type = 'lowpass'; soft.frequency.value = 2400; out.gain.value = 0; out.connect(soft).connect(ctx.destination);
    const voices = Array.from({ length: N * 2 }, (_, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); g.gain.value = 0; o.detune.value = i < N ? -4 : 5; o.connect(g).connect(out); o.start(); return { o, g, i: i % N, last: -1 }; });
    audio = { ctx, out, voices, N };
  } catch { loud = false; $('sound').disabled = true; $('sound').title = 'No sound in this browser'; $('sound').setAttribute('aria-pressed', false); return; }
  listen();
}
let hush = 0; const listen = () => { hush = 0; if (audio && loud && open && audio.ctx.state !== 'running') audio.ctx.resume().catch(() => {}); };
for (const t of ['pointerup', 'touchend', 'keydown', 'click']) addEventListener(t, () => { if (open && loud && gl && audio?.ctx.state !== 'running') hear(); }, true);   // a visit that starts in this look: the first touch opens the sound
function plip(k) {                       // a drop landing
  if (!audio || !loud) return; listen();
  const c = audio.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.connect(g).connect(c.destination);
  o.frequency.setValueAtTime(420 * k, t); o.frequency.exponentialRampToValueAtTime(1350 * k, t + .075); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + .17); o.start(t); o.stop(t + .2);
}
function tune(dt) {                      // silent on a page, louder the faster you fall
  if (!audio || audio.ctx.state !== 'running') return;
  const t = audio.ctx.currentTime, { N, voices, out } = audio; out.gain.setTargetAtTime(at !== null || still.matches ? 0 : .06 + .3 * min(1, abs(speed) * .9), t, .14); if (at !== null && (hush += dt) > 1.4) { audio.ctx.suspend(); return; }   // nothing to hear: rest
  for (const v of voices) {
    const p = (((v.i - depth * .24) % N) + N) % N, hz = 27.5 * 2 ** p, a = exp(-(((p - 3.6) / 1.75) ** 2)) * .16;
    if (abs(p - v.last) > N / 2) v.o.frequency.setValueAtTime(hz, t); else v.o.frequency.setTargetAtTime(hz, t, .025);
    v.g.gain.setTargetAtTime(a, t, .03); v.last = p;
  }
}

/* ---------- 13. Every frame, as long as something moves ---------- */
let last = 0, busy = 0, frames = 0, asleep = true, silent = false;
function step(dt) {
  idle += dt;
  if (at === null) {
    const lo = base * LAP, hi = lo + LAP, end = way > 0 ? hi : lo, there = pageAt(base) && pageAt(base + 1); let z = depth - lo;
    if (ride) { ride.t += dt / ride.len; const k = clamp(ride.t, 0, 1), e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; goal = mix(ride.from, ride.to, e); }
    else if (auto) goal = clamp(goal + auto * dt * PACE[max(0, stage)] * (auto < 0 ? 1.5 : 1), lo, hi);
    else if (clock - touchedAt > .3) { if (z < .75) goal = lo; else if (z > LAP - .75) goal = hi; }   // a small push springs back
    if (!there) { waited += dt; const wait = hi - 6.2; if (way > 0 ? goal > wait : goal < wait) { goal = wait; if (ride && !ride.stage) Object.assign(ride, { from: wait, t: 0, len: 1.1 }); } if (waited > 9) { location.href = window.deep.address(keyAt(way > 0 ? base + 1 : base)); waited = -99; } }   // still reading the file
    const was = depth; depth = still.matches ? goal : depth + (goal - depth) * (1 - exp(-dt * (ride ? 30 : auto ? 14 : 9))); z = depth - lo; speed = mix(speed, (depth - was) / dt, .3);
    if (ride && ride.t >= 1) { if (ride.stage) ride = null; else depth = goal; }
    if (abs(goal - depth) < .004 && (goal === hi || goal === lo) && !still.matches) { const n = goal === hi ? base + 1 : base; if (pageAt(n)) { const from = way > 0 && n === base + 1; settle(n); if (from) shot = shot === n ? n : null; if (after) { const k = after; after = null; if (keyAt(n) !== k) travel(k); } } }
  } else speed = 0;
  const f = 1 - exp(-dt * 11); eye.x0 += (eye.px - eye.x0) * f; eye.y0 += (eye.py - eye.y0) * f; eye.on = mix(eye.on, clock - eye.seen < 2.4 && mouse.on ? 1 : 0, 1 - exp(-dt * 5)); if (eye.on < .004) eye.on = 0;
  pour(dt); box.classList.toggle('quiet', at === null && idle > 2.6 && !ride); box.classList.toggle('wet', drop.state !== 'away' && mouse.on && idle < 9);
  frame(dt); tune(dt);
}
function tick(now) {
  if (silent || !open) { asleep = true; return; }
  // nothing to do on a page without water, or when nobody has touched anything for a while
  if (at !== null && (!pageAt(at).drop && !lit || idle > 45 || document.hidden || still.matches && idle > 1.5) && !ride && painted !== null) { asleep = true; return; }
  requestAnimationFrame(tick); const real = (now - last) / 1000 || .016; last = now; step(clamp(real, .001, .05));
  // slow machine? draw fewer pixels
  if (real < .6) { busy += real; if (++frames >= 14) { if (busy / frames > .034 && ready) { if (wide > .42) { wide = max(.4, wide * .72); sizeLight(); frame(0); } else if (at === null && busy / frames > .11 && ++slow > 1) try { sessionStorage.setItem('slow', 2); } catch {} } busy = frames = 0; } }
}
let pouring = false;                     // the new look is still running over the old one: nothing moves yet
function wake() { if (asleep && !silent && open && !pouring) { asleep = false; last = performance.now(); busy = frames = 0; requestAnimationFrame(tick); } }

/* ---------- 14. On and off. js/look.js calls these. ---------- */
const icon = (id, title, inside, press) => { const b = make('button', { id, type: 'button', className: 'icon', title, onclick: press }); b.setAttribute('aria-label', title); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>`; return b; };
let made = null;
async function setUp() {                 // once: fonts, the bar, the label
  const files = await Promise.all(['tinos-bold.ttf', 'tinos.ttf'].map(f => window.look.get('assets/fonts/' + f, 'arrayBuffer')));
  const faces = [['Tinos', { weight: '700' }], ['Tinos', { weight: '400' }]].map(([n, o], i) => new FontFace(n, files[i].slice(0), o)); await Promise.all(faces.map(f => f.load())); faces.forEach(f => document.fonts.add(f)); [BOLD, PLAIN] = files.map(openFont);
  const button = (id, t, f) => { const b = make('button', { id, type: 'button', textContent: t, onclick: f }); b.setAttribute('aria-pressed', false); return b; };
  bar.append(h('nav', { 'aria-label': 'Main' }, [['home', 'Home'], ['work', 'Work'], ['about', 'About'], ['contact', 'Contact']].map(([k, t]) => h('a', { href: HOME + PART[k] }, t))),
    h('div', { id: 'tools' }, [button('fall', 'Fall', toggle), icon('sound', 'Sound', '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z"/><path class="on" d="M15.4 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="off" d="M16 9.7l4.6 4.6M20.6 9.7L16 14.3"/>', sound)],
      icon('tone', 'Light or dark', '<g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></g><path class="moon" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', switchTone),
      icon('look-other', 'Switch to the circuit board look', '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M9.5 7V3.5M14.5 7V3.5M9.5 20.5V17M14.5 20.5V17M7 9.5H3.5M7 14.5H3.5M20.5 9.5H17M20.5 14.5H17"/>', e => window.look.open(e.currentTarget, 'board')),
      icon('look-back', 'Back to the normal look', '<path class="full" d="M12 2.8c3.2 3.7 6.6 7.6 6.6 11.4a6.6 6.6 0 0 1-13.2 0c0-3.8 3.4-7.7 6.6-11.4z"/>', e => window.look.close(e.currentTarget))));
  steps = STOPS.slice(1).map((t, i) => { const a = h('a', { href: '#' + t.toLowerCase() }, t); a.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); if (at === null) visitStage(i + 1); }); return a; });
  box.append(bar, paperEl, main, canvas, h('aside', { id: 'label', hidden: true }, h('p', { id: 'tell' }), h('p', { id: 'size' }), h('nav', { id: 'steps', 'aria-label': 'Depth' }, steps))); document.body.append(box); setTone(tone.night); $('sound')?.setAttribute('aria-pressed', loud);
  let later = 0; const again = () => { clearTimeout(later); later = setTimeout(() => open && reset(), 90); }; addEventListener('resize', again); new ResizeObserver(() => { if (open && bar.offsetHeight !== top) again(); }).observe(bar);
  main.addEventListener('load', e => { if (e.target.tagName === 'IMG') { const el = e.target.closest('.page'); if (el) fresh(el); } }, true);
  main.addEventListener('scroll', e => { const p = at === null ? null : pageAt(at); if (p && e.target === p.el && p.drop) { drop.state = 'away'; drop.t = -.5; if (shot === at) shot = null; sheets.delete(at); wake(); } }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hushSound(); else if (open) { if (audio) hear(); wake(); } });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = 0; }); canvas.addEventListener('webglcontextrestored', () => light().then(() => { reset(); return hang(); }));
}
const hushSound = () => { audio?.ctx.suspend(); };
window.deep = {
  async prepare(key) { await (made ??= setUp().catch(e => { made = null; throw e; })); try { await load(key); } catch { key = 'home'; await load(key); } return key; },   // all that can be done before anybody sees it
  show(key) {                            // the styles of this look are on now
    open = pouring = true; box.hidden = false; root.style.setProperty('background', tone.paper, 'important'); history.scrollRestoration = 'manual'; for (const m of [route, sheets, spots, crops]) m.clear(); base = at = 0; depth = goal = 0; deepest = 0; landings = 0; route.set(0, key); pages.get(key).el.scrollTop = 0; fromLink(); reset(); settle(0); mouse.on = false; clock += .01;
  },
  async begin() {                        // it is on screen: get the lights ready
    pouring = false; wake(); if (ready) sizeLight(); try { await this.lights(); } catch (e) { console.error(e); return; }
    if (!gl) { $('fall').hidden = $('sound').hidden = true; if (window.look.heard) window.look.sound().suspend(); return; }
    box.classList.add('canfall'); if (window.look.heard) hear(); else $('sound').setAttribute('aria-pressed', loud); if (at !== null && keyAt(at) === 'home') { fit(pageAt(at)); fresh(pageAt(at).el); } wake();
    await Promise.allSettled(FILES.map(get)); await pause(250); hang();
  },
  lights: () => lighting ??= (gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' })) ? light() : Promise.resolve(),   // everything the graphics card needs; safe to call early
  hide() { open = false; hushSound(); box.hidden = true; root.style.removeProperty('background'); $('mine')?.blur(); },
  key: () => at === null ? keyAt(way > 0 ? base + 1 : base) : keyAt(at), address: key => HOME + (PART[key] ?? `projects/${key}/`) + (paths || key in PART ? '' : 'index.html'),
  // for trying things out in the console
  get depth() { return depth; }, get lap() { return LAP; }, get page() { return at === null ? null : keyAt(at); }, get ready() { return ready > 1; }, get water() { return ready > 0; }, get info() { return { at, wide, slow, base, auto, ride: !!ride, stage, shot, drop: drop.state, z: depth - base * LAP, spot: spots.get(base), route: [...route] }; },
  stops: () => stopAt.map(f => f()), travel, leave, push, toggle, step, hush(v = true) { silent = v; if (!v) { asleep = true; wake(); } }, sharp(v) { wide = v; sizeLight(); },
  look(z, t = 0, [x, y, v] = []) { if (at !== null) leave(1, {}); depth = goal = base * LAP + z; clock += t; if (x != null) { eye.x0 = x; eye.y0 = y; eye.on = 1; speed = v || 0; } else eye.on = speed = 0; painted = ''; frame(0); }, drop, names, mouse, pages, load, read
};

/* ---------- 15. What the graphics card does ---------- */
const GLASS = `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uPage, uCrop, uFile, uTint, uType, uPicA, uPicB;
uniform vec2 uView;     // screen, css px
uniform float uScale;   // canvas px per css px
uniform vec2 uAt;       // where the target sits on screen
uniform ivec2 uCell;    // the pixel we fall into
uniform vec2 uIn;       // and the spot inside it
uniform ivec4 uGrid;    // origin and size of the picture of the pixels
uniform float uPlain;   // 1: only greys, so one number a pixel is enough
uniform float uC;       // how wide one screen pixel now is, css px
uniform float uW;       // how wide one character of the file now is, css px
uniform vec2 uO;        // the target's place in the file wall
uniform vec2 uWin;      // half size of the small page inside the file
uniform float uHole;    // 1: let the sharp page behind show through
uniform float uWall;    // 0..1: ones turn into file
uniform float uTurn;    // character size, in doublings, at which dots become letters
uniform vec2 uTilt;
uniform float uTime;
uniform vec4 uPeek;     // the pointer: x, y, radius, strength. It always shows one level deeper
uniform float uDrawn;   // how much of the small page the browser has drawn, top to bottom
uniform vec4 uBlob[12]; // drops of water: x, y, radius; the first one is the big one
uniform int uBlobs;
uniform vec4 uWob;      // the big one: stretch angle and amount, ripple, ripple phase
uniform vec2 uLens;     // page pixels per css px, height above the page
uniform vec3 uPaper;    // white, or black at night
uniform vec2 uPic;      // how much of a project's picture is in the water, and how far the new one has replaced the old
out vec4 o;

const float CH = 1.6666667;                 // a character is 1 wide, this tall
const float WALL = 1024., COLUMN = 128.;
const vec2  BAR = vec2(.1367, .455);        // half size of one light, in pixels
const vec2  ONE = vec2(.013, .0705);        // half size of a 1
const vec2  NIL = vec2(.040, .0705);        // half size of a 0
const vec3  RED = vec3(1., .045, .03), GREEN = vec3(.035, 1., .13), BLUE = vec3(.05, .16, 1.);

float hash(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float box(vec2 p, vec2 b, float r){ vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
float peek(vec2 s){ return uPeek.w <= 0. ? 0. : uPeek.w * smoothstep(1., .25, length(s - uPeek.xy) / uPeek.z); }   // s: css px from the target

#ifndef LENS
vec3 tint(int k){
  return k == 1 ? vec3(.20, .46, 1.) : k == 2 ? vec3(1., .24, .16) : k == 3 ? vec3(1., .72, .16)
       : k == 4 ? vec3(.10, .34, .17) : k == 5 ? vec3(.34, .42, .44) : vec3(.42, .95, .55);
}
float type(int code, vec2 f, float wide){   // one character, wide = canvas px
  int k = code - 32; if(k < 0 || k > 94) return 0.;
  float l = max(0., log2(96. / wide)); vec2 m = exp2(l) * .7 / vec2(96., 160.);
  return textureLod(uType, (vec2(k % 16, k / 16) + clamp(f, m, 1. - m)) / vec2(16., 6.), l).r;
}

// ---------- the file, as a wall of characters ----------
vec3 wall(vec2 s){
  vec2 g = vec2(s.x / uW, s.y / (uW * CH)), w = g + uO;
  float col = floor(w.x / COLUMN);
  // a reader runs down every column, line by line, the way a browser does
  float place = floor(w.y) * COLUMN + mod(w.x, COLUMN), len = COLUMN * 74.;
  float lag = mod(uTime * 5200. + col * 3170. - place, len) / COLUMN;
  float read = exp(-lag * .55) * 2.6 + exp(-lag * .09) * .55;
  // the small page lights up the code around it
  vec2 aw = max(abs(s) - uWin, 0.);
  float lit = uWin.x > 1. ? exp(-length(aw) / (uWin.x * .55 + 8.)) * smoothstep(3., 34., uWin.x) : 0.;

  vec3 far = textureLod(uTint, w / WALL, max(0., -log2(uW * uScale))).rgb;
  vec3 c = lin(far) * 2.1;
  float near = smoothstep(3.6, 7., uW);
  if(near > 0.){
    ivec2 k = ivec2(floor(w)) & 1023;
    vec4 d = texelFetch(uFile, k, 0);
    int code = int(d.r * 255. + .5);
    vec3 t = tint(int(d.g * 255. + .5));
    vec2 f = fract(w);
    vec2 dg = vec2(f.x * 2., f.y * 4.), df = (fract(dg) - .5) * vec2(.5, CH * .25);
    int bit = 7 - (int(dg.y) * 2 + int(dg.x));
    float on = code > 0 ? float((code >> bit) & 1) : 0.;
    float e = .7 / (uW * uScale), r = mix(.055, .15, on);
    float dots = smoothstep(e, -e, length(df) - r) * (code > 0 ? mix(.12, 1., on) : 0.);
    float deep = peek((floor(w) + .5 - uO) * vec2(uW, uW * CH));
    float turn = smoothstep(0., 1., (log2(uW) + deep * 2.2 - uTurn - hash(vec2(k)) * .75) / .28);
    float ink = code > 32 ? type(code, f, uW * uScale) : 0.;
    c = mix(c, t * mix(dots * 1.25, ink * 1.5, turn), near);
  }
  return c * (.62 + read + peek(s) * .5) + (c * 1.6 + vec3(.012, .015, .017) * lit) * lit * mix(.3, 1., uPaper.r);
}

#endif

// ---------- one screen pixel: a number, then three lights, then eight bits ----------
vec4 cells(vec2 q, vec2 s, float lc, float w, bool lens){
  vec2 ci = floor(q), f = q - ci;
  ivec2 p = uCell + ivec2(ci);
  vec3 v;
  if(lens){ p = ivec2(ci); v = texelFetch(uPage, clamp(p, ivec2(0), textureSize(uPage, 0) - 1), 0).rgb; }
  else { ivec2 g = p - uGrid.xy; v = any(lessThan(g, ivec2(0))) || any(greaterThanEqual(g, uGrid.zw)) ? uPaper : texelFetch(uCrop, g, 0).rgb; }
  vec3 l = lin(v);
  float h = hash(vec2(p) + 7.), away = lens ? 0. : length(ci + .5 - uIn + (uAt - uView * .5) / uC);
  float look = lens ? 0. : peek((ci + .5 - uIn) * uC);

  // squares drop in one by one
  float pop = lens ? 1. : smoothstep(0., 1., (lc + look * .9 - 3.05 - min(away * .012, .5) - h * .7) / .45);
  vec2 e = abs(f - .5); float sq = max(e.x, e.y);
  float a = pop >= 1. ? 1. : pop <= 0. ? 0. : smoothstep(w, -w, sq - .5 * pop);
  if(a <= 0.) return vec4(0.);
  vec3 c = l;
  float edge = (.5 - sq) / w;
  c = mix(c, dot(v, vec3(.3, .59, .11)) > .5 ? l * .45 : l * .5 + .11, smoothstep(1.6, .4, edge) * smoothstep(3.6, 4.6, lc) * .55);

#ifndef LENS
  // the number in each square
  float na = lens ? 0. : smoothstep(5.0, 5.5, lc) * (1. - smoothstep(6.45, 6.95, lc + look * 1.7));
  if(na > 0.){
    bool plain = uPlain > .5;               // colours need three numbers
    float line = plain ? 1. : clamp(floor((f.y - .11) / .26), 0., 2.);
    float value = plain ? v.g : line < .5 ? v.r : line < 1.5 ? v.g : v.b;
    int n = int(value * 255. + .5), dn = n > 99 ? 3 : n > 9 ? 2 : 1;
    vec2 gw = plain ? vec2(.18, .30) : vec2(.144, .24), t = (f - vec2(.5, plain ? .5 : .24 + line * .26)) / gw + vec2(float(dn) * .5, .5);
    if(t.x > 0. && t.x < float(dn) && t.y > 0. && t.y < 1.){
      int k = dn - 1 - int(t.x), d = k == 2 ? n / 100 : k == 1 ? (n / 10) % 10 : n % 10;
      c = mix(c, vec3(dot(v, vec3(.3, .59, .11)) > .56 ? 0. : 1.), type(48 + d, vec2(fract(t.x), t.y), gw.x / w) * na);
    }
  }

#endif

  // three lights
  float sp = lens ? 1. : smoothstep(0., 1., (lc + look * smoothstep(4.4, 5.2, lc) * 2.4 - 6.15 - min(away * .13, 1.1)) / .9);
  if(sp > 0.){
    float ch = min(floor(f.x * 3.), 2.);
    vec2 b = vec2(f.x - (ch + .5) / 3., f.y - .5);
    vec3 hue = ch < .5 ? RED : ch < 1.5 ? GREEN : BLUE;
    float val = ch < .5 ? l.r : ch < 1.5 ? l.g : l.b, raw = ch < .5 ? v.r : ch < 1.5 ? v.g : v.b;
    float d = box(b, BAR, .040), open = smoothstep(w, -w, d);
    vec2 deep = b - uTilt * .055;
    float dl = box(deep, BAR, .040), lamp = smoothstep(.010, -.022, dl);
    float round_ = 1.12 - .42 * pow(abs(deep.x) / BAR.x, 3.) - .16 * pow(abs(deep.y) / BAR.y, 6.);
    // a screen redraws line by line; here is that, slowed down
    float beat = lens ? 1. : .80 + .34 * exp(-fract(uTime * .22 - float(p.y) * .031) * 5.);
    vec3 glow = hue * (val * round_ * beat * 1.35 + (lens ? .022 : .004));
    vec3 inside = glow * lamp + hue * .012 * (1. - lamp);
    float rim = smoothstep(.020, .0, abs(d)) * max(0., (box(b + vec2(.008, .012), BAR, .040) - d) / .0144);
    vec3 body = vec3(.0016) + vec3(.016, .018, .022) * rim * smoothstep(7., 8.4, lc);

#ifndef LENS
    // eight bits
    float bt = lens ? 0. : smoothstep(0., 1., (lc + peek((vec2(ci.x + (ch + .5) / 3., ci.y + .5) - uIn) * uC) * smoothstep(6.9, 7.6, lc) * 2.4 - 8.55) / 1.15);
    if(bt > 0. && d < .002){
      vec2 u = (b + BAR) / (2. * BAR) * vec2(2., 4.), k = clamp(floor(u), vec2(0.), vec2(1., 3.));
      vec2 r = (u - k - .5) * BAR * vec2(1., .5);
      int n = int(raw * 255. + .5), bit = 7 - int(k.y * 2. + k.x);
      bool on = ((n >> bit) & 1) == 1;
      float dd = on ? box(r, ONE, .006) : abs(box(r, NIL, .040)) - .0085;
      float ink = smoothstep(w, -w, dd);
      vec3 face = on ? hue * 1.9 + vec3(1.1) * smoothstep(-.001, -.012, dd) : hue * .30 + .010;
      float into = max(uWall, on ? peek(s) * smoothstep(6.3, 7.3, log2(uC * .026)) : 0.);
      if(into > 0. && ink > 0.) face = mix(face, wall(s) * (on ? 1. : .5), into);
      vec2 side = abs(r) / (BAR * vec2(.5, .25)); float calm = (1. - side.x * side.x) * (1. - side.y * side.y);
      vec3 pane = hue * (val * .045 * round_ + .003) + hue * (on ? .26 : .04) * exp(-max(dd, 0.) * 62.) * calm; pane *= 1. - .8 * uWall;
      inside = mix(inside, mix(pane * lamp, face, ink), bt);
    }
#endif
    c = mix(c, mix(body, inside, open), sp);
  }
  return vec4(c * a, a);
}

#ifdef LENS
// ---------- water lying on the page ----------
// Distance to the edge of the water, with the drops melting into each other where they touch.
float water(vec2 p, out vec2 n, out float R){
  float s = 0., rr = 0., near = 1e9; vec2 g = vec2(0.);
  for(int i = 0; i < uBlobs; i++){ float l = length(p - uBlob[i].xy) - uBlob[i].z; near = min(near, l); }
  for(int i = 0; i < uBlobs; i++){
    vec2 d = p - uBlob[i].xy; float l = length(d) + 1e-4, r = uBlob[i].z;
    if(i == 0){
      float th = atan(d.y, d.x);
      r *= 1. + .018 * cos(2. * th + 1.1) + .015 * cos(3. * th - .7) + .007 * cos(5. * th + 2.) + uWob.y * cos(2. * (th - uWob.x)) + uWob.z * cos(3. * th + uWob.w) + uWob.z * .7 * cos(2. * th - uWob.w * 1.3);
    }
    float w = exp(-(l - r - near) / 6.);
    s += w; g += d / l * w; rr += r * w;
  }
  R = rr / s; n = g / max(length(g), 1e-5); return near - 6. * log(s);
}
vec3 picture(vec2 p, float l){ p = p * .5 + .5; return lin(mix(textureLod(uPicA, p, l).rgb, textureLod(uPicB, p, l).rgb, uPic.y)); }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uView.y * uScale - gl_FragCoord.y) / uScale, n, m; float R, S, up = uLens.y;
  float d = water(px, n, R), r = 1. + d / R, e = .75 / uScale;
  vec4 c = vec4(0.);
  // a shadow, with the light that the water gathers inside it
  vec2 off = vec2(.20, .28) * R * (1. + up * 3.);
  float sd = water(px - off, m, S), sr = 1. + sd / S;
  if(sr < 1.3){
    float shade = .34 * (1. - .55 * up) * smoothstep(1.12 + up * .15, .55 - up * .3, sr);
    float gd = water(px - off * 2.2, m, S); shade *= 1. - .85 * smoothstep(.45, .05, 1. + gd / S);
    c = vec4(vec3(0.), shade);
  }
  if(d < e){
    vec2 u = n * clamp(r, 0., 1.);        // where we are in this drop: 0 in the middle, 1 at the rim
    float r1 = clamp(r, 0., 1.), bend = 1. + .35 * r1 * r1 + 1.5 * pow(r1, 7.);
    vec3 g = vec3(0.);
    if(uPic.x < 1.){
      vec2 q = (px - u * R + u * R / uC * bend) * uLens.x;   // squeezed towards the rim, like a real drop
      float wide = uC / uLens.x, w = .75 / (wide * uScale) * bend;
      g = min(cells(q, vec2(0.), log2(wide), w, true).rgb * 1.25 + .012, 1.);
    }
    if(uPic.x > 0.){                      // a project seen through the water; the rim splits its colours a little
      float k = .80 + .10 * r1 * r1 + .34 * pow(r1, 8.), t = .022 * r1 * r1 * r1, l = max(0., log2(float(textureSize(uPicB, 0).x) * .5 / (R * uScale)));   // the level of detail by hand: finding it inside a branch makes Windows drivers slow
      g = mix(g, vec3(picture(u * k * (1. - t), l).r, picture(u * k, l).g, picture(u * k * (1. + t), l).b), uPic.x);
    }
    // a dark lip on the lit side, light collected on the far side, a window reflected in the water
    float dir = dot(n, vec2(-.6, -.8));
    g *= 1. - .60 * smoothstep(.62, 1., r1) * smoothstep(-.9, .8, dir);
    g += vec3(.95, .98, 1.) * smoothstep(.74, .985, r1) * smoothstep(-.15, -.98, dir) * .50;
    vec2 hl = mat2(.80, -.60, .60, .80) * (u - vec2(-.36, -.46));
    g += vec3(1.) * smoothstep(.03, -.03, box(hl, vec2(.135, .060), .055)) * .90;
    g += vec3(1.) * smoothstep(.045, .0, length(u - vec2(-.615, -.20))) * .7;
    g = pow(min(g, 1.), vec3(1. / 2.2));
    float a = smoothstep(e, -e, d) * (1. - up * .75);
    c = vec4(g * a, a) + c * (1. - a);
  }
  o = c;
}
#else
void main(){
  vec2 px = vec2(gl_FragCoord.x, uView.y * uScale - gl_FragCoord.y) / uScale, s = px - uAt;
  s /= 1. + dot(s, uTilt) * .34 / max(uView.x, uView.y);
  float lc = log2(uC), w = .75 / (uC * uScale);
  vec4 c = uWall >= 1. && uC > 90000. ? vec4(wall(s), 1.) : cells(uIn + s / uC, s, lc, w, false);
  if(uWin.x > .4){
    vec2 a = abs(s) - uWin; float e = .6 / uScale, inn = smoothstep(e, -e, max(a.x, a.y)) * smoothstep(1.5, 5., uWin.x);
    vec2 at = s / (2. * uWin) + .5; float line = (uDrawn * 1.06 - at.y) * 2. * uWin.y;   // css px above the line being drawn
    vec3 pg = mix(uPaper, lin(textureLod(uPage, at, max(0., log2(float(textureSize(uPage, 0).x) * .5 / (uWin.x * uScale)))).rgb), step(0., line));
    if(uDrawn > 0. && uDrawn < 1.) pg = mix(pg, mix(vec3(.35, .35, 1.), vec3(0., 0., .85), uPaper.r), smoothstep(1.4, .4, abs(line)));
    c = mix(c, vec4(pg * (1. - uHole), 1. - uHole), inn);
  }
  o = c;
}
#endif
`;

const GLOW = `
precision highp float;
uniform sampler2D uS; uniform vec2 uRes; in vec2 at; out vec4 o;   // the light that spills over, at a quarter of the size
vec3 blur(float l){                    // four taps hide the squares in a mipmap
  vec2 e = exp2(l) * .5 / uRes;
  return (textureLod(uS, at + e * vec2(1., .4), l).rgb + textureLod(uS, at + e * vec2(-.4, 1.), l).rgb
        + textureLod(uS, at + e * vec2(-1., -.4), l).rgb + textureLod(uS, at + e * vec2(.4, -1.), l).rgb) * .25;
}
void main(){ o = vec4(blur(2.) * .30 + blur(3.) * .26 + blur(4.) * .22 + blur(5.) * .20 + blur(6.) * .18 + blur(7.) * .14, 1.); }
`;

const LENS = `
precision highp float;
uniform sampler2D uS, uG; uniform vec2 uRes, uMid; uniform vec2 uCard; uniform float uBloom, uBlur, uSoft, uDark, uTime; in vec2 at; out vec4 o;
float hash(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
void main(){
  float n = hash(gl_FragCoord.xy + fract(uTime) * 61.), soft = uSoft <= 0. ? 0. : uSoft * smoothstep(.34, 1.05, length((at - uMid) * vec2(uRes.x / uRes.y, 1.))); vec4 a = vec4(0.);
  if(uBlur > .004){
    for(int i = 0; i < 6; i++) a += textureLod(uS, uMid + (at - uMid) * exp2(-uBlur * (float(i) + n) / 6.), soft);
    a /= 6.;
  } else a = textureLod(uS, at, soft);
  if(a.a <= 0.){ o = vec4(0.); return; }
  vec3 c = a.rgb / a.a;
  float m = max(c.r, max(c.g, c.b)); vec2 on = smoothstep(uCard * 1.02 + 2. / uRes, uCard * .99, abs(at - uMid));
  if(uBloom > 0.) c += (1. - .94 * on.x * on.y) * (1. - .72 * smoothstep(.06, .7, m)) * textureLod(uG, at, 0.).rgb * uBloom;
  m = max(c.r, max(c.g, c.b)); c = mix(c, vec3(m), smoothstep(1.3, 6., m) * .5 * uDark);
  float r = length((at - .5) * vec2(1.1, .9));
  c *= 1. - uDark * .55 * smoothstep(.42, .95, r);
  c = pow(min(c, 1.), vec3(1. / 2.2));
  c += (n - .5) * .030 * uDark;
  o = vec4(c * a.a, a.a);
}
`;
})();
