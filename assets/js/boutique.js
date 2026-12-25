/* Neige de la boutique, seulement en habit de Noël et si l'appareil accepte les animations. */
(function () {
  "use strict";
  const toile = document.getElementById("neige");
  if (!toile || !document.documentElement.classList.contains("noel")) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = toile.getContext("2d");
  let l = 0, h = 0, flocons = [], avant = 0, visible = true;
  const hasard = (a, b) => a + Math.random() * (b - a);
  const neuf = (y) => ({ x: hasard(0, l), y, r: hasard(1, 3.2), v: hasard(18, 48), d: hasard(0, 6.28), o: hasard(0.45, 0.95) });
  function taille() {
    const k = Math.min(window.devicePixelRatio || 1, 2);
    l = toile.clientWidth; h = toile.clientHeight;
    toile.width = l * k; toile.height = h * k;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    flocons = Array.from({ length: Math.min(110, Math.round(l / 11)) }, () => neuf(hasard(0, h)));
  }
  function image(t) {
    if (!visible) { avant = 0; return; }
    const dt = avant ? Math.min((t - avant) / 1000, 0.05) : 0;
    avant = t;
    ctx.clearRect(0, 0, l, h);
    ctx.fillStyle = "#fff";
    for (const f of flocons) {
      f.y += f.v * dt; f.x += Math.sin(t / 1400 + f.d) * 12 * dt;
      if (f.y > h + 4) Object.assign(f, neuf(-4));
      ctx.globalAlpha = f.o;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29); ctx.fill();
    }
    requestAnimationFrame(image);
  }
  taille();
  window.addEventListener("resize", taille);
  new IntersectionObserver((e) => {
    const v = e[0].isIntersecting;
    if (v && !visible) { visible = true; requestAnimationFrame(image); } else visible = v;
  }).observe(toile);
  requestAnimationFrame(image);
})();
