// Small answers to what a visitor does: point, press, copy, type, wait. The looks of it are in css/motion.css, this file only moves things.
// Nobody needs any of this to use the site, and people who ask their system for less motion get none of it.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)'), all = (q, el = document) => [...el.querySelectorAll(q)], rand = (a, b) => a + Math.random() * (b - a);
  const make = (tag, cls, inside = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = inside; return e; };
  const OUT = 'cubic-bezier(.22,1,.36,1)', can = Element.prototype.animate && !still.matches;

  /* A number changes: only the digits that are new move, one after the other. always: move all of them, for a first appearance, after so many ms */
  function digits(el, text, always, wait = 0) {
    text = String(text); const old = el.dataset.now ?? el.textContent; el.dataset.now = text; if (old === text && !always) return; if (!can) { el.textContent = text; return; }
    const before = old.match(/\d+/g) || []; let i = 0, n = 0; el.textContent = '';
    for (const part of text.split(/(\d+)/)) {
      if (!/\d/.test(part)) { el.append(part); continue; } const was = always ? '' : before[n] || ''; n++;   // number by number, compared from the right, the way digits line up on paper
      [...part].forEach((c, k) => { const o = was[was.length - part.length + k]; if (o === c) { el.append(c); return; } const s = make('span', 'dg', '<span></span>'); s.firstChild.textContent = c; s.style.setProperty('--i', i++); if (wait) s.style.setProperty('--w', wait + 'ms'); if (o) s.dataset.was = o; el.append(s); });
    }
    clearTimeout(el.calm); el.calm = setTimeout(() => { el.textContent = text; }, 650 + i * 55 + wait);
  }

  const tick = () => { const s = make('span', '', '<svg class="tick" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.6l3.4 3.4L13 4.8"/></svg>'); return s.firstChild; };

  /* A label changes: the old words blur away upwards, the new ones come from below, and the button takes its new width */
  function label(el, text, good) {
    if (!can) { el.textContent = text; return; } let lab = el.querySelector(':scope > .lab');
    if (!lab) { lab = make('span', 'lab'); const s = make('span', ''); s.append(...el.childNodes); lab.append(s); el.append(lab); } else lab.getAnimations({ subtree: true }).forEach(a => a.finish());
    all(':scope > .old', lab).forEach(o => o.remove()); const old = lab.firstElementChild, w = lab.offsetWidth, fresh = make('span', ''); fresh.append(text); if (good) fresh.prepend(tick()); lab.replaceChildren(fresh); const w2 = lab.offsetWidth;
    old.className = 'old'; old.setAttribute('aria-hidden', 'true'); lab.append(old); lab.animate([{ width: w + 'px' }, { width: w2 + 'px' }], { duration: 340, easing: OUT });
    old.animate({ opacity: [1, 0], transform: ['none', 'translateY(-.6em)'], filter: ['blur(0)', 'blur(5px)'] }, { duration: 170, easing: 'ease-in', fill: 'forwards' }).onfinish = () => old.remove();
    fresh.animate({ opacity: [0, 1], transform: ['translateY(.6em)', 'none'], filter: ['blur(5px)', 'blur(0)'] }, { duration: 320, delay: 80, easing: OUT, fill: 'backwards' });
  }
  /* For the tiles in Contact: the name says Copied and the icon becomes a tick, then both change back */
  function copied(el, said = 'Copied') {
    const name = el.querySelector('span:not(.lab):not(.lab *)') || el, icon = el.querySelector('.ci'), was = el.dataset.name ??= name.textContent.trim(); clearTimeout(el.back); label(name, said, !icon);
    if (icon && !el.querySelector(':scope > .tick')) { const t = tick(); el.append(t); if (can) { t.style.left = icon.offsetLeft - .8 + 'px'; t.style.top = icon.offsetTop + icon.offsetHeight / 2 - 8.8 + 'px'; } el.classList.add('done'); }
    el.back = setTimeout(() => { label(name, was); el.classList.remove('done'); el.querySelector(':scope > .tick')?.remove(); }, 1900);
  }

  /* Something is wrong here */
  function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); el.addEventListener('animationend', () => el.classList.remove('shake'), { once: true }); }

  /* Confetti out of a button. Some of it comes back down and stays lying on the button for a moment */
  function confetti(btn) {
    if (!can) return; const r = btn.getBoundingClientRect(), W = Math.min(560, innerWidth), up = 300, H = up + r.height + 150, left = Math.max(0, Math.min(innerWidth - W, r.left + r.width / 2 - W / 2)), c = make('canvas', 'confetti'), g = c.getContext('2d'), q = Math.min(2, devicePixelRatio || 1);
    c.width = W * q; c.height = H * q; c.style.cssText = `left:${left}px;top:${r.top + scrollY - up}px;width:${W}px;height:${H}px`; document.body.append(c); g.scale(q, q);
    const css = getComputedStyle(document.documentElement), ink = ['--gold', '--sky', '--green', '--ink', '--gold-light'].map(v => css.getPropertyValue(v).trim()).concat('#ff7ab8', '#9b5cff'), x0 = r.left - left, cap = r.height / 2;
    const top = x => { const d = Math.max(x0 + cap - x, x - (x0 + r.width - cap), 0); return d > cap ? 1e4 : up + cap - Math.sqrt(cap * cap - d * d); };   // the upper edge of the button, round at both ends
    const bits = Array.from({ length: 54 }, (_, i) => { const a = rand(-2.45, -.69), v = rand(430, 860); return { x: x0 + r.width * rand(.25, .75), y: up + 4, vx: Math.cos(a) * v * .72, vy: Math.sin(a) * v, w: rand(5, 9), h: rand(4, 7), a: rand(0, 6), va: rand(-9, 9), f: rand(0, 6), vf: rand(7, 15), ink: ink[i % ink.length], lands: Math.random() < .8, down: 0 }; });
    let last = performance.now(), age = 0; const frame = now => {
      const dt = Math.min(.033, (now - last) / 1000); last = now; age += dt; g.clearRect(0, 0, W, H);
      for (const b of bits) {
        if (!b.down) {
          const slow = Math.exp(-dt * (b.vy > 0 ? 2.9 : 1.5)); b.vx = b.vx * slow + Math.sin(age * 5 + b.f) * 26 * dt; b.vy = b.vy * slow + 1350 * dt; const y = b.y; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; b.f += b.vf * dt;
          const edge = top(b.x) - 1.5; if (b.lands && b.vy > 0 && y <= edge && b.y >= edge) { b.down = age; b.y = edge; b.a = Math.round(b.a / Math.PI) * Math.PI + rand(-.25, .25); b.f = 1.25; }
        }
        g.save(); g.globalAlpha = b.down ? Math.max(0, 1 - Math.max(0, age - Math.max(b.down + .7, 1.9)) * 2.2) : Math.max(0, 1 - Math.max(0, age - 1.7) * 2); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, Math.max(.22, Math.abs(Math.cos(b.f)))); g.fillStyle = b.ink; g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); g.restore();
      }
      if (age < 3) requestAnimationFrame(frame); else c.remove();
    }; requestAnimationFrame(frame);
  }

  /* A panel grows out of its button and goes back into it */
  function grow(from, panel, open) {
    const at = { clipPath: getComputedStyle(panel).clipPath, transform: getComputedStyle(panel).transform }, moving = panel.getAnimations().length > 0 && !panel.hidden; panel.getAnimations().forEach(a => a.cancel()); if (!can) { panel.hidden = !open; return; } panel.hidden = false;
    const a = from.getBoundingClientRect(), b = panel.getBoundingClientRect(), small = { clipPath: `inset(0px ${Math.max(0, b.right - a.right)}px ${Math.max(0, b.height - a.height)}px ${Math.max(0, a.left - b.left)}px round 18px)`, transform: `translateY(${a.top - b.top}px)` }, full = { clipPath: `inset(0px 0px 0px 0px round 18px)`, transform: 'translateY(0px)' };
    const run = panel.animate([moving ? at : open ? small : full, open ? full : small], open ? { duration: 420, easing: 'cubic-bezier(.3,1.28,.5,1)' } : { duration: 170, easing: 'cubic-bezier(.5,0,.8,.4)' });
    if (open) [...panel.children].forEach((k, i) => k.animate({ opacity: [0, 1], transform: ['translateY(-8px)', 'none'], filter: ['blur(5px)', 'blur(0)'] }, { duration: 300, delay: 70 + i * 45, easing: OUT, fill: 'backwards' }));
    else { [...panel.children].forEach(k => k.animate({ opacity: [1, 0], filter: ['blur(0)', 'blur(4px)'] }, { duration: 90, fill: 'forwards' })); run.onfinish = () => { panel.hidden = true; [...panel.children].forEach(k => k.getAnimations().forEach(a => a.cancel())); }; }
  }

  /* The words of a search field come loose and drift away when it is cleared */
  function dissolve(field, wrap) {
    const text = field.value; field.value = ''; if (!can || !text.trim()) return; wrap.querySelector('.pal-gone')?.remove(); const gone = make('div', 'pal-gone'); gone.setAttribute('aria-hidden', 'true'); const words = text.match(/\s*\S+/g); words.forEach((w, i) => { const s = make('span', ''); s.textContent = w; s.style.setProperty('--i', words.length - 1 - i); gone.append(s); });
    gone.style.left = -field.scrollLeft + 'px'; wrap.append(gone); wrap.classList.add('clearing'); setTimeout(() => { wrap.classList.remove('clearing'); gone.remove(); }, 420 + words.length * 38);
  }

  /* One message at a time, bottom right */
  let note = null, noteEnds = 0;
  function toast(text, good = true) {
    if (!note) { note = make('div', 'toast'); note.setAttribute('role', 'status'); document.body.append(note); void note.offsetWidth; } note.replaceChildren(...(good && can ? [tick()] : []), text); note.classList.add('show'); clearTimeout(noteEnds); noteEnds = setTimeout(() => note.classList.remove('show'), 2400);
  }
  /* Wait with it until it can be seen */
  function seen(el, then) { if (!('IntersectionObserver' in window) || !can) { then(); return; } const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); then(); } }, { rootMargin: '0px 0px -6% 0px' }); io.observe(el); }

  window.senvorToast = toast; window.motion = { digits, label, copied, shake, confetti, grow, dissolve, toast, seen };

  /* Pictures lean towards the pointer, wherever on their card it is */
  if (can && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let card = null, art = null, at = null, soon = false;
    const flat = () => { if (art) { art.classList.remove('tilt'); art.style.removeProperty('--rx'); art.style.removeProperty('--ry'); } card = art = null; };
    const lean = () => { soon = false; if (!art) return; const r = card.getBoundingClientRect(), m = art.getBoundingClientRect(), x = (at.clientX - r.left) / r.width * 2 - 1, y = (at.clientY - r.top) / r.height * 2 - 1; art.style.setProperty('--ry', (x * 8).toFixed(2) + 'deg'); art.style.setProperty('--rx', (y * -6.5).toFixed(2) + 'deg'); art.style.setProperty('--gx', (at.clientX - m.left).toFixed(0) + 'px'); art.style.setProperty('--gy', (at.clientY - m.top).toFixed(0) + 'px'); };
    document.addEventListener('pointermove', e => { const c = e.target.closest?.('.proj,.pj-cards a,.avatar') || null; if (c !== card) { flat(); card = c; art = c && (c.matches('.avatar') ? c : c.querySelector('.media,.pic')); art?.classList.add('tilt'); } if (!art) return; at = e; if (!soon) { soon = true; requestAnimationFrame(lean); } }, { passive: true });
    document.addEventListener('pointerleave', flat); addEventListener('blur', flat);

    /* In a row of skills the one under the pointer rises, and its neighbours follow, each less than the one before */
    all('.chips').forEach(row => {
      const rest = () => { row.classList.remove('lift'); for (const li of row.children) { li.style.removeProperty('--up'); li.style.removeProperty('--big'); } };
      row.addEventListener('pointerover', e => { const li = e.target.closest('li'); if (!li) return; row.classList.add('lift'); const near = [...row.children].filter(k => !k.hidden && k.offsetTop === li.offsetTop), n = near.indexOf(li); for (const k of row.children) { const i = near.indexOf(k), f = i < 0 ? 0 : .45 ** Math.abs(i - n); if (f > .05) { k.style.setProperty('--up', (-6 * f).toFixed(2) + 'px'); k.style.setProperty('--big', (1 + .08 * f).toFixed(3)); } else { k.style.removeProperty('--up'); k.style.removeProperty('--big'); } } });
      row.addEventListener('pointerleave', rest);
    });
  }

  /* On a phone nobody hovers: the pile of photos opens when it comes into view, and closes when it leaves */
  if ('IntersectionObserver' in window && matchMedia('(hover: none)').matches) { const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('fan', e.isIntersecting)), { rootMargin: '-28% 0px -28% 0px' }); all('.stack').forEach(s => io.observe(s)); }

  /* The dots around the star, each with its own way to go */
  all('.star .st').forEach(st => { for (let i = 0; i < 10; i++) { const b = document.createElement('i'); b.style.cssText = `--a:${i * 36 + rand(-14, 14) | 0}deg;--f:${rand(13, 27) | 0}px;--d:${rand(2.5, 5).toFixed(1)}px;animation-delay:${rand(0, .07).toFixed(2)}s`; st.append(b); } });
})();
