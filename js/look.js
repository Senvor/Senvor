// The second look of this site: one text a page, as big as the screen, and no bottom.
// The water drop button beside the light/dark button switches to it and back. This file is all the normal look needs to know:
// it remembers the choice and fetches the rest (css/deep.css, js/deep-pages.js, js/deep.js) only when somebody wants it.
(function () {
  var root = document.documentElement, home = document.currentScript.src.replace(/js\/look\.js.*$/, ''), here = location.pathname, coming = null, on = false, busy = false;
  var saved = null; try { saved = localStorage.getItem('look'); } catch (e) {}
  var asked = /^#(bottomless$|w-.|c-[0-9a-f]{6}-.)/i.test(location.hash);   // senvor.dev/#bottomless, or a link with somebody's own word
  var save = function (v) { try { localStorage.setItem('look', v); } catch (e) {} };
  var css = document.createElement('style');
  css.textContent = 'html.deep-soon body{visibility:hidden}' +
    'html.pouring::view-transition-old(root),html.pouring::view-transition-new(root){animation:none;mix-blend-mode:normal}' +
    'html.pouring.out::view-transition-old(root){z-index:1}html.pouring.out::view-transition-new(root){z-index:0}';
  document.head.appendChild(css);

  // Files are asked for once and shared: js/deep.js finds the ones it needs already on their way.
  var files = {}, rush = false, NEED = [['assets/fonts/tinos-bold.ttf', 'arrayBuffer'], ['assets/fonts/tinos.ttf', 'arrayBuffer'], ['index.html']];
  function get(path, how) {
    if (!files[path]) { files[path] = fetch(home + path, { priority: rush ? 'high' : 'low' }).then(function (r) { if (!r.ok) throw Error(r.status); return r[how || 'text'](); }); files[path].catch(function () { delete files[path]; }); }
    return files[path];
  }
  function fetchLook(now) {              // once; resolves when window.deep is there. now: somebody is waiting for it
    rush = rush || !!now;
    if (!coming) coming = new Promise(function (ok, no) {
      NEED.concat(partOf(here) ? [['projects/' + partOf(here) + '/index.html']] : []).forEach(function (f) { get(f[0], f[1]).catch(function () {}); });
      var left = 3, done = function () { if (!--left) window.deep ? ok(window.deep) : no(Error('the look did not load')); };
      var link = document.createElement('link'); link.rel = 'stylesheet'; link.href = home + 'css/deep.css'; link.media = 'not all'; link.id = 'deep-css'; link.fetchPriority = rush ? 'high' : 'low'; link.onload = done; link.onerror = no; document.head.appendChild(link);
      ['js/deep-pages.js', 'js/deep.js'].forEach(function (f) { var s = document.createElement('script'); s.src = home + f; s.async = false; s.fetchPriority = rush ? 'high' : 'low'; s.onload = done; s.onerror = no; document.head.appendChild(s); });
    }).catch(function (e) { coming = null; throw e; });
    return coming;
  }
  function dressAs(deep) {               // one set of styles at a time
    Array.prototype.forEach.call(document.styleSheets, function (s) { if (s.href && s.href.indexOf(home + 'css/') === 0 && s.ownerNode.id !== 'deep-css') s.disabled = deep; });
    document.getElementById('deep-css').media = deep ? 'all' : 'not all'; root.classList.toggle('deep', deep); root.classList.remove('deep-soon');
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
    var t = document.startViewTransition(flip);
    t.ready.then(function () { root.animate({ clipPath: out ? frames.reverse() : frames }, { duration: out ? 560 : 800, fill: 'both', pseudoElement: out ? '::view-transition-old(root)' : '::view-transition-new(root)' }); }).catch(function () {});
    return t.finished.catch(function () {}).then(function () { root.classList.remove('pouring', 'out'); });
  }

  // Which page of the new look belongs to the part of the normal page on screen, and the other way round.
  var PARTS = { top: 'home', about: 'about', work: 'work', bloodline: 'work', building: 'about', skills: 'about', activity: 'about', connect: 'contact', still: 'contact' };
  function partOf(path) { var m = /projects\/([\w-]+)\//.exec(path); return m && m[1]; }
  function partAsked() { var name = location.hash.slice(1); return partOf(here) || (asked ? 'home' : PARTS[name] || window.claude && name || 'home'); }   // by the address
  function partNow() {                   // by what is on screen
    if (partOf(here)) return partOf(here); var best = 'home'; if (scrollY < innerHeight * .4) return best;
    document.querySelectorAll('main section[id]').forEach(function (s) { if (s.getBoundingClientRect().top < innerHeight * .5 && PARTS[s.id]) best = PARTS[s.id]; }); return best;
  }
  function open(button, key) {
    if (on || busy) return Promise.resolve(); busy = true; if (button) button.classList.add('busy');
    return fetchLook(true).then(function (deep) { return deep.prepare(key || partNow()).then(function (key) {
      if (button) deep.lights().catch(function () {});
      return pour(function () { on = true; dressAs(true); deep.show(key); }, button).then(function () { if (button) save('deep'); deep.begin(); });
    }); }).catch(function (e) {          // whatever goes wrong, the normal site is still there
      console.error(e); on = false; if (document.getElementById('deep-css')) dressAs(false); root.classList.remove('deep-soon'); if (window.deep) window.deep.hide(); save('');
    }).then(function () { busy = false; if (button) button.classList.remove('busy'); });
  }
  function close(button) {
    if (!on || busy) return; busy = true; save(''); var menu = document.getElementById('pal'); if (menu) menu.hidden = true; var key = window.deep.key(), part = { home: 'top', work: 'work', about: 'about', contact: 'connect' }[key], same = !here.match(/projects\//) === !!part && (part || partOf(here) === key);
    if (!same) { location.pathname === here ? location.assign(window.deep.address(key)) : location.reload(); return; }   // that page lives in another file
    pour(function () { on = false; window.deep.hide(); dressAs(false); var s = part && part !== 'top' && document.getElementById(part); if (s) { document.querySelectorAll('.reveal').forEach(function (e) { e.classList.add('is-visible'); }); s.scrollIntoView({ behavior: 'instant' }); } else scrollTo({ top: 0, behavior: 'instant' }); }, button, true).then(function () { busy = false; });
  }

  // Sound may only start inside a click, so the press on the button opens it. js/deep.js decides what is heard.
  var ear = null, sound = function () { if (!ear) ear = new (window.AudioContext || window.webkitAudioContext)(); return ear; };

  window.look = { home: home, get: get, sound: sound, get heard() { return !!ear; }, open: open, close: close, get on() { return on; }, toggle: function () { on ? close(document.getElementById('look-back')) : open(document.getElementById('look')); } };
  if (saved === 'deep' || asked) { root.classList.add('deep-soon'); fetchLook(true).catch(function () {}); setTimeout(function () { root.classList.remove('deep-soon'); }, 4000); }   // on a slow line, show the normal page meanwhile
  // Get everything ready before anybody asks: the files and pages once the normal page is done and idle, the graphics when a pointer comes near the button.
  function warm(near) { fetchLook(near).then(function (d) { return d.prepare(partNow()).then(function () { if (near) d.lights(); }); }).catch(function () {}); }
  var line = navigator.connection || {}, spare = !line.saveData && !/2g/.test(line.effectiveType || '');
  addEventListener('load', function () { if (spare && !on && !busy) setTimeout(function () { (window.requestIdleCallback || setTimeout)(function () { if (!on && !busy) warm(); }, { timeout: 3000 }); }, 900); });
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('look');
    if (b) { b.addEventListener('click', function () { try { if (localStorage.getItem('deep-sound') !== 'off') sound().resume(); } catch (e) {} open(b); }); ['pointerenter', 'focus', 'touchstart'].forEach(function (t) { b.addEventListener(t, function () { warm(true); }, { passive: true, once: true }); }); }
    if (saved === 'deep' || asked) open(null, partAsked());
  });
  // The new look changes the address without loading a page. Back in the normal look, an address of another file has to load for real.
  addEventListener('popstate', function () { if (!on && location.pathname !== here) location.reload(); });
})();
