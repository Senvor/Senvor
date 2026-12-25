// The other looks of this site. The buttons beside the light/dark button switch to them and back:
//   deep:  one text a page, as big as the screen, and no bottom (the water drop)
//   board: the whole site is one circuit board, and you are the electricity (the chip)
// This file is all the normal look needs to know: it remembers the choice and fetches a look's own files when somebody wants it.
(function () {
  var root = document.documentElement, home = document.currentScript.src.replace(/js\/look\.js.*$/, ''), here = location.pathname, coming = {}, on = '', busy = false, next = null;
  var LOOKS = {                          // name: its files, what else it needs at once, and the addresses that ask for it
    deep: { css: 'css/deep.css', js: ['js/deep-pages.js', 'js/deep.js'], need: [['assets/fonts/tinos-bold.ttf', 'arrayBuffer'], ['assets/fonts/tinos.ttf', 'arrayBuffer']], at: /^#(bottomless$|w-.|c-[0-9a-f]{6}-.)/i },   // or a link with somebody's own word
    board: { css: 'css/board.css', js: ['js/deep-pages.js', 'js/board-pages.js', 'js/board.js'], need: [['assets/fonts/silk.woff2', 'arrayBuffer']], at: /^#circuit$/i }
  };
  var saved = null; try { saved = localStorage.getItem('look'); } catch (e) {}
  var asked = Object.keys(LOOKS).filter(function (n) { return LOOKS[n].at.test(location.hash); })[0], first = asked || LOOKS[saved] && saved;   // senvor.dev/#bottomless, senvor.dev/#circuit
  var save = function (v) { try { localStorage.setItem('look', v); } catch (e) {} };
  var css = document.createElement('style');
  css.textContent = 'html.look-soon body{visibility:hidden}' +
    'html.pouring::view-transition-old(root),html.pouring::view-transition-new(root){animation:none;mix-blend-mode:normal}' +
    'html.pouring.out::view-transition-old(root){z-index:1}html.pouring.out::view-transition-new(root){z-index:0}';
  document.head.appendChild(css);

  // Files are asked for once and shared: a look finds the ones it needs already on their way.
  var files = {}, scripts = {}, rush = false;
  function get(path, how) {
    if (!files[path]) { files[path] = fetch(home + path, { priority: rush ? 'high' : 'low' }).then(function (r) { if (!r.ok) throw Error(r.status); return r[how || 'text'](); }); files[path].catch(function () { delete files[path]; }); }
    return files[path];
  }
  function script(f) {
    return scripts[f] = scripts[f] || new Promise(function (ok, no) { var s = document.createElement('script'); s.src = home + f; s.async = false; s.fetchPriority = rush ? 'high' : 'low'; s.onload = ok; s.onerror = function (e) { delete scripts[f]; s.remove(); no(e); }; document.head.appendChild(s); });
  }
  function fetchLook(name, now) {        // once; resolves with the look itself, window.deep or window.board. now: somebody is waiting for it
    rush = rush || !!now;
    if (!coming[name]) {
      var L = LOOKS[name];
      L.need.concat([['index.html']], partOf(here) ? [['projects/' + partOf(here) + '/index.html']] : []).forEach(function (f) { get(f[0], f[1]).catch(function () {}); });
      coming[name] = Promise.all(L.js.map(script).concat(new Promise(function (ok, no) {
        var link = document.createElement('link'); link.rel = 'stylesheet'; link.href = home + L.css; link.media = 'not all'; link.id = name + '-css'; link.fetchPriority = rush ? 'high' : 'low'; link.onload = ok; link.onerror = function (e) { link.remove(); no(e); }; document.head.appendChild(link);
      }))).then(function () { if (!window[name]) throw Error('the look did not load'); return window[name]; }).catch(function (e) { coming[name] = null; throw e; });
    }
    return coming[name];
  }
  function dressAs(name) {               // one set of styles at a time; no name: the normal ones
    Array.prototype.forEach.call(document.styleSheets, function (s) { if (s.href && s.href.indexOf(home + 'css/') === 0 && !/-css$/.test(s.ownerNode.id)) s.disabled = !!name; });
    Object.keys(LOOKS).forEach(function (n) { var link = document.getElementById(n + '-css'); if (link) link.media = n === name ? 'all' : 'not all'; root.classList.toggle(n, n === name); }); root.classList.remove('look-soon');
  }
  // The new look spreads from the button like spilled water, and runs back into it.
  function pour(flip, button, out) {
    if (!document.startViewTransition || !button || matchMedia('(prefers-reduced-motion: reduce)').matches) { flip(); return Promise.resolve(); }
    var r = button.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 1.16, frames = [];
    for (var i = 0; i < 30; i++) {
      var k = i / 29, size = far * (out ? Math.pow(k, 1.7) : k * k * (3 - 2 * k)), rough = Math.min(size * .16, 54), p = [];
      for (var j = 0; j < 80; j++) { var a = j / 80 * 2 * Math.PI, d = size + rough * (Math.sin(3 * a + 1 + 2.4 * k) + .6 * Math.sin(5 * a - 2 - 4 * k) + .45 * Math.sin(8 * a + 4 + 5 * k)) * .55; p.push((x + Math.cos(a) * d).toFixed(1) + 'px ' + (y + Math.sin(a) * d).toFixed(1) + 'px'); }
      frames.push('polygon(' + p.join() + ')');
    }
    root.classList.add('pouring'); root.classList.toggle('out', !!out);
    var early = null, keep = function (e) { early = e; }; addEventListener('click', keep, true);   // the browser lets no press through while it pours, so a link pressed too early is followed afterwards
    var t = document.startViewTransition(flip);
    t.ready.then(function () { root.animate({ clipPath: out ? frames.reverse() : frames }, { duration: out ? 560 : 800, fill: 'both', pseudoElement: out ? '::view-transition-old(root)' : '::view-transition-new(root)' }); }).catch(function () {});
    return t.finished.catch(function () {}).then(function () { root.classList.remove('pouring', 'out'); removeEventListener('click', keep, true); if (early) setTimeout(function () { var e = document.elementFromPoint(early.clientX, early.clientY), a = e && e.closest('a[href]'); if (a) a.click(); }, 80); });
  }

  // Which page of the new look belongs to the part of the normal page on screen, and the other way round.
  var PARTS = { top: 'home', about: 'about', work: 'work', bloodline: 'work', building: 'about', skills: 'about', activity: 'about', connect: 'contact', still: 'contact' };
  function partOf(path) { var m = /projects\/([\w-]+)\//.exec(path); return m && m[1]; }
  function partAsked() { var name = location.hash.slice(1); return partOf(here) || (asked ? 'home' : PARTS[name] || window.claude && name || 'home'); }   // by the address
  function partNow() {                   // by what is on screen
    if (partOf(here)) return partOf(here); var best = 'home'; if (scrollY < innerHeight * .4) return best;
    document.querySelectorAll('main section[id]').forEach(function (s) { if (s.getBoundingClientRect().top < innerHeight * .5 && PARTS[s.id]) best = PARTS[s.id]; }); return best;
  }
  function free() { busy = false; var f = next; next = null; if (f) f(); }   // a press that came too early is not lost
  function open(button, name, key) {     // from the normal look, or straight from another one
    if (busy) { next = function () { open(button, name, key); }; return Promise.resolve(); } if (on === name) return Promise.resolve(); busy = true; if (button) button.classList.add('busy'); var old = on && window[on];
    return fetchLook(name, true).then(function (look) { return look.prepare(key || (old ? old.key() : partNow())).then(function (key) {
      if (button) look.lights().catch(function () {});
      return pour(function () { if (old) old.hide(); on = name; dressAs(name); look.show(key); }, button).then(function () { if (button) save(name); look.begin(); });
    }); }).catch(function (e) {          // whatever goes wrong, the normal site is still there
      console.error(e); if (old && on !== name) return; on = ''; dressAs(''); if (window[name]) window[name].hide(); save('');
    }).then(function () { if (button) button.classList.remove('busy'); free(); });
  }
  function close(button) {
    if (busy) { next = function () { close(button); }; return; } if (!on) return; busy = true; save(''); var look = window[on], menu = document.getElementById('pal'); if (menu) menu.hidden = true; var key = look.key(), part = { home: 'top', work: 'work', about: 'about', contact: 'connect' }[key], same = !here.match(/projects\//) === !!part && (part || partOf(here) === key);
    if (!same) { location.pathname === here ? location.assign(look.address(key)) : location.reload(); return; }   // that page lives in another file
    pour(function () { on = ''; look.hide(); dressAs(''); var s = part && part !== 'top' && document.getElementById(part); if (s) { document.querySelectorAll('.reveal').forEach(function (e) { e.classList.add('is-visible'); }); s.scrollIntoView({ behavior: 'instant' }); } else scrollTo({ top: 0, behavior: 'instant' }); }, button, true).then(free);
  }

  // Sound may only start inside a click, so the press on the button opens it. js/deep.js decides what is heard.
  var ear = null, sound = function () { if (!ear) ear = new (window.AudioContext || window.webkitAudioContext)(); return ear; };

  window.look = { home: home, get: get, sound: sound, get heard() { return !!ear; }, open: open, close: close, get on() { return on; } };
  if (first) { root.classList.add('look-soon'); fetchLook(first, true).catch(function () {}); setTimeout(function () { root.classList.remove('look-soon'); }, 4000); }   // on a slow line, show the normal page meanwhile
  // Get everything ready before anybody asks: the files and pages once the normal page is done and idle, the graphics when a pointer comes near a button.
  function warm(name, near) { return fetchLook(name, near).then(function (d) { return d.prepare(partNow()).then(function () { if (near) return d.lights(); }); }).catch(function () {}); }
  var line = navigator.connection || {}, spare = !line.saveData && !/2g/.test(line.effectiveType || ''), idle = function (f) { (window.requestIdleCallback || setTimeout)(f, { timeout: 3000 }); };
  addEventListener('load', function () { if (spare && !on && !busy) setTimeout(function () { idle(function () { if (!on && !busy) warm('board').then(function () { idle(function () { if (!on && !busy) warm('deep'); }); }); }); }, 900); });
  document.addEventListener('DOMContentLoaded', function () {
    // On phones both buttons share one place: the first tap opens it, the second one chooses.
    var box = document.querySelector('.looks'), small = matchMedia('(max-width:600px)'), shut = 0, main = document.querySelector('[data-look]'), label = main && main.getAttribute('aria-label');
    function fold(wide) {
      if (!box) return; wide = wide === true; clearTimeout(shut); box.classList.toggle('open', wide); if (wide) shut = setTimeout(fold, 7000);
      if (small.matches) main.setAttribute('aria-expanded', wide); else main.removeAttribute('aria-expanded'); main.setAttribute('aria-label', small.matches && !wide ? 'Other looks' : label);
    }
    fold(); small.addEventListener('change', fold); document.addEventListener('click', function (e) { if (box && !box.contains(e.target)) fold(); });
    document.querySelectorAll('[data-look]').forEach(function (b) {
      var name = b.dataset.look; b.addEventListener('click', function () { if (box && small.matches && !box.classList.contains('open')) { fold(true); return; } fold(); try { if (localStorage.getItem(name + '-sound') !== 'off') sound().resume(); } catch (e) {} open(b, name); });
      ['pointerenter', 'focus', 'touchstart'].forEach(function (t) { b.addEventListener(t, function () { warm(name, true); }, { passive: true, once: true }); });
    });
    if (first) open(null, first, partAsked());
  });
  // The new look changes the address without loading a page. Back in the normal look, an address of another file has to load for real.
  addEventListener('popstate', function () { if (!on && location.pathname !== here) location.reload(); });
})();
