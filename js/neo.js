// Neo theme: tells each glass card where the pointer is, so its gold glow can follow it (see css/neo.css).
(function () {
  if (!matchMedia("(hover:hover) and (pointer:fine)").matches) return;
  document.addEventListener("pointermove", function (e) {
    var el = e.target.closest && e.target.closest(".proj, .clinks a");
    if (!el) return;
    var r = el.getBoundingClientRect();
    el.style.setProperty("--mx", e.clientX - r.left + "px");
    el.style.setProperty("--my", e.clientY - r.top + "px");
  }, { passive: true });
})();

// A tiny haptic tick on phones when a filter, the theme or "Pass it on" is pressed (Android only; iOS ignores it).
(function () {
  if (!navigator.vibrate || !matchMedia("(pointer:coarse)").matches) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest(".tabs button, #theme, #next")) navigator.vibrate(8);
  });
})();
