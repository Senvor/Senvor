// The button in the top right corner. It is a drop of liquid with one bead for every theme of this site. Press it and the beads flow out,
// press one and the page turns into that theme. It sits in the same place in every theme, and js/look.js does the actual switching.
// Quick way: press, slide to a theme, let go. The liquid is plain geometry, a few curves in one SVG path, so it costs next to nothing.
(() => {
  const look = window.look; if (!look) return;
  const THEMES = [['', 'Normal'], ['deep', 'Bottomless'], ['board', 'Circuit board'], ['marble', 'Marble run']], { PI, sin, cos, hypot, atan2, acos, min, max, abs, exp } = Math;
  const ICON = {
    '': '<rect x="7.5" y="7.5" width="9" height="9" rx="1.5"/>',
    deep: '<path d="M12 3.2c3 3.5 6.2 7.2 6.2 10.8a6.2 6.2 0 0 1-12.4 0c0-3.6 3.2-7.3 6.2-10.8z"/>',
    board: '<rect x="7.5" y="7.5" width="9" height="9" rx="1.2"/><path d="M10 7.5V4M14 7.5V4M10 20v-3.5M14 20v-3.5M7.5 10H4M7.5 14H4M20 10h-3.5M20 14h-3.5"/>',
    marble: '<circle cx="8.8" cy="9.2" r="4.1"/><path d="M3 12.9l18 6M15.2 6.6l5.8-2"/>'
  };
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), box = document.createElement('div'); box.id = 'looks';
  box.innerHTML = '<svg class="liq" aria-hidden="true"><path/><ellipse class="shine-spot" rx="6.5" ry="3.4"/></svg>' +
    '<button id="looks-btn" type="button" aria-label="Themes" aria-expanded="false" aria-controls="looks-list"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button><span class="tag tip" aria-hidden="true">' + THEMES.length + ' themes</span>' +
    '<div id="looks-list" role="group" aria-label="Themes">' + THEMES.map(([n, t]) => `<button type="button" data-look="${n}"><span class="tag">${t}</span><span class="disc"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg></span></button>`).join('') + '</div>';
  const bar = document.querySelector('header.top'); if (bar) bar.after(box); else document.body.append(box);   // for the Tab key it comes right after the bar
  const main = box.querySelector('#looks-btn'), list = box.querySelector('#looks-list'), options = [...box.querySelectorAll('[data-look]')], discs = options.map(o => o.querySelector('.disc')), path = box.querySelector('.liq path'), spot = box.querySelector('.shine-spot');

  /* ---------- The liquid ---------- */
  const BIG = 24, BALL = 23, RIM = 3, STEP = 62, BEAD = 3.6, drop = (r = 0) => ({ x: 0, y: 0, r, vx: 0, vy: 0, vr: 0 });
  const heart = drop(BIG), feeler = drop(), balls = THEMES.map(() => drop(BEAD)), mouse = { x: 0, y: 0, near: 0 };
  let open = false, over = -1, chosen = -1, down = false, tack = 0, since = 0, running = false, last = 0, spin = 0, clock = 0, play = 0;
  const haste = o => min(.2, hypot(o.vx, o.vy) / 2600), round = (o, grow = 0) => {   // a circle, a little longer in the direction it moves
    const s = haste(o), a = atan2(o.vy, o.vx), r = o.r + grow, p = [], k = .5523;
    for (const [x, y] of [[1, 0], [1, k], [k, 1], [0, 1], [-k, 1], [-1, k], [-1, 0], [-1, -k], [-k, -1], [0, -1], [k, -1], [1, -k], [1, 0]]) { const u = x * r * (1 + s), w = y * r * (1 - s * .7); p.push((o.x + u * cos(a) - w * sin(a)).toFixed(2) + ' ' + (o.y + u * sin(a) + w * cos(a)).toFixed(2)); }
    return `M${p[0]}C${p.slice(1, 4).join()}C${p.slice(4, 7).join()}C${p.slice(7, 10).join()}C${p.slice(10).join()}Z`;
  };
  // What hangs between two drops: a neck with a waist that gets thinner, then it snaps, and both ends draw back into their drop
  const ties = [...THEMES, 'feeler'].map(() => ({ tip: 0 })), num = v => v.map(q => q.toFixed(2)).join(' ');
  function neck(tie, a, b, ra, rb, reach) {
    const dx = b.x - a.x, dy = b.y - a.y, d = hypot(dx, dy); if (ra < 1 || rb < 1 || d <= abs(ra - rb) + .5) { tie.whole = d <= abs(ra - rb) + .5; return ''; }
    const ux = dx / d, uy = dy / d, gap = d - ra - rb, thick = 1 - max(0, gap) / reach, to = (o, along, side) => [o.x + ux * along - uy * side, o.y + uy * along + ux * side];
    if (tie.whole && thick < .1) { tie.whole = false; tie.tip = gap / 2; } else if (!tie.whole && gap < 2) tie.whole = true;
    // where the skin of a drop leaves its circle: f, measured from the line between both. Drops that overlap start where they cross
    const cross = gap < 0, ca = cross ? acos(max(-1, min(1, (d * d + ra * ra - rb * rb) / (2 * d * ra)))) : 0, cb = cross ? acos(max(-1, min(1, (d * d + rb * rb - ra * ra) / (2 * d * rb)))) : 0;
    const side = (o, r, dir, f, waist, end, soft) => s => {   // one of the four curves: from the circle to the waist, or to the tip
      const q = haste(o), c = q && ((o.vx * ux + o.vy * uy) / hypot(o.vx, o.vy)) ** 2, x = r * cos(f) * (1 + q * (1.7 * c - .7)), y = r * sin(f) * (1 + q * (1 - 1.7 * c));   // the circle may be stretched
      const long = end - x, k = min(long * .62 / max(.3, sin(f)), max(0, y - waist) / max(.12, cos(f)));
      return [to(o, dir * x, s * y), to(o, dir * (x + sin(f) * k), s * (y - cos(f) * k)), to(o, dir * (end - long * soft), s * waist), to(o, dir * end, s * waist)];
    };
    const there = c => 'C' + [c[1], c[2], c[3]].map(num).join(), back = c => 'C' + [c[2], c[1], c[0]].map(num).join();
    if (!tie.whole) {                    // two tips on their way back
      if (tie.tip < .4) return ''; let s = ''; for (const [o, r, dir] of [[a, ra, 1], [b, rb, -1]]) { const c = side(o, r, dir, .34 + min(.45, tie.tip / 30), 0, r + min(tie.tip, max(0, gap / 2)), .7), up = c(-dir), low = c(dir); s += `M${num(up[0])}${there(up)}${back(low)}Z`; } return s;
    }
    if (max(ca, cb) > PI / 2) return ''; const wide = .38 + .5 * thick, fa = ca + min(wide, (PI / 2 - ca) * .85), fb = cb + min(wide, (PI / 2 - cb) * .85), ha = ra * sin(fa), hb = rb * sin(fb), chord = cross ? ra * sin(ca) : 0, waist = chord + (min(ha, hb) - chord) * .8 * thick ** 1.1, m = (ra * cos(fa) + d - rb * cos(fb)) / 2;
    const one = side(a, ra, 1, fa, waist, m, .55), two = side(b, rb, -1, fb, waist, d - m, .55), u1 = one(-1), u2 = two(-1), l2 = two(1), l1 = one(1);
    return `M${num(u1[0])}${there(u1)}${back(u2)}L${num(l2[0])}${there(l2)}${back(l1)}Z`;   // the same way round as the circles, so that they add up
  }
  const pullTo = (o, x, y, r, k, c, dt) => { o.vx += ((x - o.x) * k - o.vx * c) * dt; o.vy += ((y - o.y) * k - o.vy * c) * dt; o.vr += ((r - o.r) * k - o.vr * c) * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.r = max(0, o.r + o.vr * dt); };
  function step(dt) {
    since += dt; clock += dt; for (const t of ties) t.tip *= exp(-dt * 15); tack = open ? exp(-since * 4.2) : min(1, tack + dt * 6); spin += dt * (mouse.near * 1.5 + play * 9); play *= exp(-dt * 1.9);
    const d = hypot(mouse.x, mouse.y) || 1, ux = mouse.x / d, uy = mouse.y / d, lean = open ? 0 : mouse.near * min(5, d * .12), on = !open && mouse.near && d < BIG;
    pullTo(heart, ux * lean * .5, uy * lean * .5, (open ? 21 : BIG) - (down ? 3 : 0) + (on ? 1.5 : 0), 260, 17, dt);
    const far = !open && mouse.near && !on ? min(BIG + 13, d - 12) : 0; pullTo(feeler, ux * far, uy * far, far ? 8.5 : 5, 150, 15, dt);   // it reaches for the pointer
    balls.forEach((b, i) => {
      if (open) { if (since < (balls.length - 1 - i) * .035) return; const push = over < 0 || over === i ? 0 : (i < over ? -1 : 1) * 4 / abs(i - over); pullTo(b, 0, STEP * (i + 1) + push, BALL + (over === i ? 3 : 0) + (chosen === i ? 4 + 2 * sin(clock * 12) : 0), 190, 15.5, dt); }   // the chosen one boils until its theme is there
      else { const a = spin + i * 2 * PI / balls.length - PI / 2; pullTo(b, heart.x + cos(a) * 8.6 + ux * lean * .5, heart.y + sin(a) * 8.6 + uy * lean * .5, BEAD, 330, 27, dt); }
    });
  }
  function draw() {
    const all = balls.map(b => b.r + RIM * min(1, b.r / 14)), reach = 8 + 54 * tack; let s = round(heart) + (feeler.r > .5 ? round(feeler) + neck(ties.at(-1), heart, feeler, heart.r, feeler.r, 22) : '');
    if (open || balls.some(b => b.r > BEAD + 1.5)) balls.forEach((b, i) => { s += round(b, all[i] - b.r) + neck(ties[i], i ? balls[i - 1] : heart, b, i ? all[i - 1] : heart.r, all[i], reach); });
    path.setAttribute('d', s); spot.setAttribute('transform', `translate(${(heart.x - heart.r * .34).toFixed(1)} ${(heart.y - heart.r * .56).toFixed(1)}) rotate(-28) scale(${(heart.r / BIG).toFixed(2)})`);
    balls.forEach((b, i) => { discs[i].style.transform = `translate(${b.x.toFixed(2)}px,${(b.y - STEP * (i + 1)).toFixed(2)}px) scale(${(b.r / BALL).toFixed(3)})`; });
  }
  const quiet = () => (open || !mouse.near) && chosen < 0 && play < .02 && [heart, feeler, ...balls].every(o => abs(o.vx) + abs(o.vy) + abs(o.vr) < .8) && !(open && since < 1);
  function tick(t) { const dt = min(.034, (t - last) / 1000 || .016); last = t; for (let n = 3; n--;) step(dt / 3); draw(); if (quiet()) { running = false; return; } requestAnimationFrame(tick); }
  function run() { if (calm.matches) { for (let i = 0; i < 400; i++) step(.02); draw(); return; } if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); } }

  /* ---------- Open, choose, close ---------- */
  function show(v) {
    if (open === v) return; open = v; since = 0; tack = v ? 1 : .4; if (v) { for (const t of ties) t.whole = true; try { localStorage.setItem('looks-known', known = 1); } catch {} } point(-1); chosen = -1; box.classList.remove('going'); box.classList.toggle('open', v); main.setAttribute('aria-expanded', v); main.setAttribute('aria-label', v ? 'Close' : 'Themes');
    if (!v && list.contains(document.activeElement)) { if (keys) main.focus(); else document.activeElement.blur(); } list.inert = !v; run();
  }
  let hint = 0, keys = false, fresh = 0, known = false; list.inert = true;   // keys: somebody uses the keyboard. fresh: opened by this very press, so the click that follows must not close it again
  function point(i) { if (over === i) return; over = i; options.forEach((o, k) => o.classList.toggle('over', k === i)); clearTimeout(hint); if (i >= 0 && THEMES[i][0] && THEMES[i][0] !== look.on) hint = setTimeout(() => look.warm(THEMES[i][0], true), 110); run(); }   // whoever points at a theme will probably press it, so it gets ready
  function choose(i) {
    const name = THEMES[i][0]; if (name === look.on) { show(false); return; } chosen = i; box.classList.add('going'); run();
    if (name) { try { if (localStorage.getItem(name + '-sound') !== 'off') look.sound().resume(); } catch {} look.open(discs[i], name).then(() => show(false)); } else look.close(discs[i]);
  }
  const mark = () => options.forEach((o, i) => o.setAttribute('aria-pressed', THEMES[i][0] === look.on));
  document.addEventListener('look', () => { mark(); if (open) setTimeout(() => show(false), 140); }); mark();

  box.addEventListener('keydown', () => { keys = true; }, true); box.addEventListener('pointerdown', () => { keys = false; }, true);
  main.addEventListener('pointerdown', e => { if (e.button) return; down = true; fresh = open ? 0 : performance.now(); if (!open) show(true); else run(); if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId); if (e.pointerType === 'touch') navigator.vibrate?.(8); });
  main.addEventListener('click', () => { const own = performance.now() - fresh < 900 && !keys; fresh = 0; if (own) return; show(!open); if (open && keys) (options.find(o => o.getAttribute('aria-pressed') === 'true') || options[0]).focus(); });
  addEventListener('pointerup', e => { if (!down) return; down = false; run(); const i = options.indexOf(e.target.closest?.('[data-look]')); if (open && i >= 0) choose(i); }, true);   // press, slide, let go
  addEventListener('pointercancel', () => { down = false; }, true);
  options.forEach((o, i) => {
    o.addEventListener('click', () => { if (chosen !== i) choose(i); }); o.addEventListener('pointerenter', () => point(i)); o.addEventListener('focus', () => point(i)); o.addEventListener('pointerleave', () => { if (over === i) point(-1); }); o.addEventListener('blur', () => { if (over === i) point(-1); });
  });
  document.addEventListener('pointerdown', e => { if (open && !box.contains(e.target)) show(false); }, true);
  box.addEventListener('keydown', e => {
    if (!open) return; const i = options.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { options[(i + d + options.length) % options.length].focus(); e.preventDefault(); } else if (e.key === 'Escape') { show(false); main.focus(); } else return; e.stopPropagation();
  });
  for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) box.addEventListener(t, e => e.stopPropagation(), { passive: true });   // a finger on the button does not move the page under it
  box.addEventListener('focusout', e => { if (open && e.relatedTarget && !box.contains(e.relatedTarget)) show(false); });
  const away = () => { if (mouse.near) { mouse.near = 0; box.classList.remove('near'); run(); } };
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !calm.matches) document.addEventListener('pointermove', e => {   // it notices a pointer that comes close
    if (e.clientX < innerWidth - 220 || e.clientY > 190) { away(); return; }
    const r = box.getBoundingClientRect(); mouse.x = e.clientX - r.left - r.width / 2; mouse.y = e.clientY - r.top - r.height / 2; const near = hypot(mouse.x, mouse.y) < 118 ? 1 : 0; if (near !== mouse.near) box.classList.toggle('near', !!near); if (near || mouse.near) { mouse.near = near; run(); }
  }, { passive: true });
  document.addEventListener('pointerleave', away);

  if (calm.matches) run(); else { heart.r = 0; balls.forEach(b => { b.r = 0; }); run(); }   // it drops into the corner when the page opens

  // Until somebody has opened it once, it draws attention to itself once a page: a hop, the beads run round, and on wide screens it says what it has
  try { known = !!localStorage.getItem('looks-known'); } catch {}
  if (!known && !calm.matches) setTimeout(() => { if (open || known || document.hidden) return; play = 1; heart.vy = -170; heart.vr = 60; box.classList.add('near'); run(); setTimeout(() => { if (!mouse.near) box.classList.remove('near'); }, 3200); }, 2600);
  look.drop = { step(dt) { running = true; for (let n = 4; n--;) step(dt / 4); draw(); }, show, get open() { return open; } };   // for tests
})();
