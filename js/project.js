// Project pages: live GitHub stats, live demo loader, gallery lightbox, progress bar, keyboard nav.
(function () {
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- reading progress ----------
  var bar = document.querySelector(".pj-progress");
  if (bar) {
    var upd = function () {
      var h = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = "scaleX(" + (h > 0 ? Math.min(1, scrollY / h) : 0) + ")";
    };
    addEventListener("scroll", upd, { passive: true }); upd();
  }

  // ---------- copy link ----------
  var share = document.querySelector(".pj-share");
  if (share) share.addEventListener("click", function () {
    var done = function () { if (window.motion) motion.copied(share); else share.textContent = "Copied"; };
    if (navigator.share && matchMedia("(pointer:coarse)").matches) navigator.share({ title: document.title, url: location.href }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(done, done);
  });

  // ---------- arrow keys: previous / next project ----------
  addEventListener("keydown", function (e) {
    if (e.target.closest && e.target.closest("input,textarea,select,iframe") || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector(".lb.open")) return;
    var pal = document.getElementById("pal"); if (pal && !pal.hidden) return;
    var a = e.key === "ArrowLeft" ? document.querySelector('a[rel="prev"]') : e.key === "ArrowRight" ? document.querySelector('a[rel="next"]') : null;
    if (a) location.href = a.href;
  });

  // ---------- scroll reveal ----------
  var items = document.querySelectorAll(".pj-body section, .pj-stats li, .pj-cards a, .pj-hire");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    items.forEach(function (el, i) { el.classList.add("rv"); el.style.transitionDelay = (i % 6) * 50 + "ms"; io.observe(el); });
  }

  // ---------- live demo, loaded only when asked ----------
  document.querySelectorAll(".pj-frame").forEach(function (box) {
    var btn = box.querySelector("button");
    btn.addEventListener("click", function () {
      // The demo runs at a real desktop size (1280x800) and is scaled down to fit, so its layout
      // looks exactly like the real site instead of squashing into a narrow column.
      var f = document.createElement("iframe"), stage = document.createElement("div");
      f.src = box.dataset.src; f.title = "Live demo"; f.allow = "microphone; autoplay; fullscreen";
      stage.className = "pj-stage"; stage.appendChild(f);
      // While it loads: a grey box with colour running along its edge. The demo fades through it when it is there.
      var hold = document.createElement("div"), wait = document.createElement("div"), aura = document.createElement("i"); hold.className = "pj-hold"; hold.appendChild(stage); aura.className = "pj-aura"; wait.className = "pj-wait"; wait.innerHTML = '<span class="shine on">Loading the live demo</span>';
      var here = function () { setTimeout(function () { box.classList.remove("wait"); }, 350); }; f.addEventListener("load", here); setTimeout(here, 12000);
      var open = document.createElement("a"); open.className = "pj-open"; open.href = box.dataset.src; open.target = "_blank"; open.rel = "noopener"; open.textContent = "Open full size ↗";
      box.innerHTML = ""; box.append(aura, hold, wait, open); box.classList.add("on", "wait");
      var fit = function () { stage.style.transform = "scale(" + box.clientWidth / 1280 + ")"; };
      fit(); if ("ResizeObserver" in window) new ResizeObserver(fit).observe(box); else addEventListener("resize", fit);
    });
  });

  // ---------- gallery lightbox ----------
  var imgs = Array.prototype.slice.call(document.querySelectorAll("img[data-zoom]"));
  if (imgs.length) {
    var lb = document.createElement("div"); lb.className = "lb"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true");
    lb.innerHTML = '<button class="lb-x" aria-label="Close">×</button><button class="lb-p" aria-label="Previous image">‹</button><figure><img alt=""><figcaption></figcaption></figure><button class="lb-n" aria-label="Next image">›</button>';
    document.body.appendChild(lb);
    var cur = 0, big = lb.querySelector("img"), cap = lb.querySelector("figcaption"), last = null;
    var show = function (i) {
      cur = (i + imgs.length) % imgs.length; big.src = imgs[cur].src; big.alt = imgs[cur].alt;
      cap.textContent = imgs[cur].alt + (imgs.length > 1 ? "  ·  " + (cur + 1) + "/" + imgs.length : "");
    };
    var close = function () { lb.classList.remove("open"); document.body.style.overflow = ""; if (last) last.focus(); };
    imgs.forEach(function (im, i) {
      im.tabIndex = 0; im.setAttribute("role", "button");
      var open = function () { last = im; show(i); lb.classList.add("open"); document.body.style.overflow = "hidden"; lb.querySelector(".lb-x").focus(); };
      im.addEventListener("click", open);
      im.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    });
    lb.addEventListener("click", function (e) { if (e.target === lb || e.target.classList.contains("lb-x")) close(); });
    lb.querySelector(".lb-p").addEventListener("click", function () { show(cur - 1); });
    lb.querySelector(".lb-n").addEventListener("click", function () { show(cur + 1); });
    if (imgs.length < 2) { lb.querySelector(".lb-p").hidden = true; lb.querySelector(".lb-n").hidden = true; }
    addEventListener("keydown", function (e) {
      if (!lb.classList.contains("open")) return;
      if (e.key === "Escape") close(); else if (e.key === "ArrowLeft") show(cur - 1); else if (e.key === "ArrowRight") show(cur + 1);
    });
  }

  // ---------- GitHub: stats + recent commits (cached an hour; the public API allows ~60 calls/hour) ----------
  var OWNER = "Senvor", TTL = 36e5;
  function gh(path) {
    var key = "gh2:" + path;
    try { var c = JSON.parse(localStorage.getItem(key)); if (c && Date.now() - c.t < TTL) return Promise.resolve(c.d); } catch (e) {}
    return fetch("https://api.github.com/repos/" + OWNER + "/" + path).then(function (r) {
      if (!r.ok) throw new Error(r.status); return r.json();
    }).then(function (d) { try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {} return d; });
  }
  function ago(iso) {
    var d = Math.floor((Date.now() - new Date(iso)) / 864e5);
    if (d < 1) return "today"; if (d === 1) return "yesterday"; if (d < 30) return d + " days ago";
    var m = Math.floor(d / 30); return m < 12 ? m + " mo ago" : Math.floor(m / 12) + " y ago";
  }
  var stats = document.querySelector("[data-repo-stats]");
  if (stats) {
    var repo = stats.dataset.repoStats, asked = performance.now(), late = function () { return performance.now() - asked > 60; };
    var set = function (k, v) { var el = stats.querySelector('[data-gh="' + k + '"]'); if (!el) return; el.textContent = v; if (late()) el.classList.add("arrive"); };
    stats.querySelectorAll("[data-gh]").forEach(function (el) { el.innerHTML = '<span class="bone"></span>'; });
    gh(repo).then(function (r) {
      set("pushed", ago(r.pushed_at)); set("language", r.language || "—"); set("stars", r.stargazers_count);
    }).catch(function () { set("pushed", "—"); set("language", "—"); set("stars", "—"); });
    var list = document.querySelector("[data-commits]");
    if (list) list.innerHTML = [0, 1, 2, 3, 4].map(function (i) { return '<li class="bones" style="--i:' + i + '"><i class="bone"></i><i class="bone"></i></li>'; }).join("");
    if (list) gh(repo + "/commits?per_page=5").then(function (cs) {
      list.innerHTML = "";
      if (!cs.length) { list.innerHTML = '<li class="muted">No commits yet</li>'; return; }
      cs.forEach(function (c, i) {
        var li = document.createElement("li"); if (late()) { li.className = "arrive"; li.style.setProperty("--i", i); }
        var a = document.createElement("a"), s = document.createElement("small");
        a.href = c.html_url; a.textContent = c.commit.message.split("\n")[0]; a.title = c.commit.message;
        s.textContent = ago(c.commit.author.date); li.appendChild(a); li.appendChild(s); list.appendChild(li);
      });
    }).catch(function () { list.innerHTML = '<li class="muted">Open the repository for history</li>'; });
  }
})();
