/*! みつけるBOX（Drop. のLPサンプル）の動き：FVに、輪郭のないボケた白い泡がビールの泡のようにまっすぐ立ちのぼる */
(() => {
  const box = document.querySelector(".bbx .fv-bubbles");
  if (!box || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cv = document.createElement("canvas"), ctx = cv.getContext("2d");
  box.appendChild(cv);
  let W = 0, H = 0, dpr = 1, k = 1, ps = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const make = (y) => ({ x: rnd(0, W), y: y ?? rnd(0, H), r: rnd(4, 16), v: rnd(.5, 1.8), o: rnd(.25, .6), ph: rnd(0, 6.28), ps: rnd(.004, .012), oo: rnd(0, 6.28) });
  const size = () => {
    const r = box.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height; k = W / 440;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!ps.length) ps = Array.from({ length: 17 }, () => make());
  };
  size(); addEventListener("resize", size);
  let on = true;
  new IntersectionObserver(([e]) => { on = e.isIntersecting; }).observe(box);
  const tick = () => {
    if (on) {
      ctx.clearRect(0, 0, W, H);
      for (const p of ps) {
        p.y -= p.v * k * .9; p.ph += p.ps; p.oo += .006;
        const r = p.r * k * (1 + .15 * Math.sin(p.ph));
        if (p.y < -r * 2) Object.assign(p, make(H + r * 2));
        const a = p.o * (.75 + .25 * Math.sin(p.oo));
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.6);
        g.addColorStop(0, `rgba(255,250,240,${a})`); g.addColorStop(.6, `rgba(255,250,240,${a})`); g.addColorStop(1, "rgba(255,250,240,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.6, 0, 6.2832); ctx.fill();
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();
