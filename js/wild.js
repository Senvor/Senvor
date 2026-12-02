// Wild layer (see css/wild.css). Cursor spotlight, art parallax and a "decrypt" intro for the hero name.
(function () {
  var fine = matchMedia("(hover:hover) and (pointer:fine)").matches;
  var calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

  if (fine && !calm) {
    // Spotlight follows the mouse; one write per animation frame.
    var root = document.documentElement, raf = 0;
    addEventListener("pointermove", function (e) {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        root.style.setProperty("--mx", e.clientX + "px");
        root.style.setProperty("--my", e.clientY + "px");
      });
    }, { passive: true });

    // Pixel art parallax inside each project card (up to 10px either way).
    document.querySelectorAll(".proj").forEach(function (card) {
      card.addEventListener("pointermove", function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty("--px", ((e.clientX - r.left) / r.width - .5) * -20 + "px");
        card.style.setProperty("--py", ((e.clientY - r.top) / r.height - .5) * -20 + "px");
      }, { passive: true });
      card.addEventListener("pointerleave", function () {
        card.style.removeProperty("--px"); card.style.removeProperty("--py");
      });
    });
  }

  // Hero name "decrypts" from random glyphs on load (about 0.7s). Screen readers keep the real name.
  var h1 = document.querySelector(".hero h1");
  if (h1 && !calm) {
    var real = h1.textContent, glyphs = "01<>/{}#$%&*+=?", frame = 0, total = 18;
    h1.setAttribute("aria-label", real);
    var timer = setInterval(function () {
      frame++;
      var out = "";
      for (var i = 0; i < real.length; i++) {
        out += (i < (frame / total) * real.length) ? real[i] : glyphs[Math.floor(Math.random() * glyphs.length)];
      }
      h1.textContent = out;
      if (frame >= total) { clearInterval(timer); h1.textContent = real; }
    }, 40);
  }
})();
