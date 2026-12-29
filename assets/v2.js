// 「#works」などを直接開いたとき、その場所へ確実に着く（Safari は、読み込み中のなめらか移動が途中で止まり、トップに残る）。
// なめらかな移動は、着いてから有効にする。先に自分で動かした人のじゃまはしない
(() => {
  const root = document.documentElement; let moved = false;
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => addEventListener(t, () => { moved = true; }, { passive: true, once: true }));
  const land = () => { const id = decodeURIComponent(location.hash.slice(1)), el = id && id !== 'top' && document.getElementById(id); if (el && !moved) el.scrollIntoView({ behavior: 'instant', block: 'start' }); };
  const ready = () => { land(); document.fonts.ready.then(() => { land(); setTimeout(() => { land(); root.classList.add('is-ready'); }, 300); }); };
  if (document.readyState === 'complete') ready(); else addEventListener('load', ready);
})();

// 見比べ：つまみ・マウスで、2つの入口を見比べる
(() => {
  const fig = document.getElementById('compare'); if (!fig) return;
  const range = fig.querySelector('.compare__range');
  const set = (v) => { fig.style.setProperty('--pos', `${v}%`); fig.dataset.side = v < 15 ? 'after' : v > 85 ? 'before' : ''; range.value = Math.round(v); };
  range.addEventListener('input', () => set(+range.value));
  fig.querySelector('.compare__frame').addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect(); set(Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100))); });
})();

/* サンプルのPC枠・スマホ枠：指で触る端末では、画面に入っているあいだだけ中のLPをスクロールさせる */
(function () {
  var mats = document.querySelectorAll('.mat--dev');
  if (!mats.length || !('IntersectionObserver' in window)) return;
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  if (matchMedia('(hover:hover) and (pointer:fine)').matches) return;   // マウスのある端末は CSS の :hover で動かす
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { e.target.classList.toggle('is-on', e.isIntersecting); });
  }, { threshold: 0.3 });
  mats.forEach(function (m) { io.observe(m); });
})();

/* スマホのサンプル：何本目か・進み具合・矢印。最初に画面へ入ったとき、少しだけ横にずらして「横に動く」と見せる（2026-12-13） */
(function () {
  var row = document.querySelector('.tiles.samples');
  var nav = document.querySelector('.samples-nav');
  if (!row || !nav) return;
  var tiles = row.querySelectorAll('.tile');
  var n = tiles.length;
  if (n < 2) return;
  var sp = matchMedia('(max-width:599px)');
  var cur = nav.querySelector('.samples-nav__cur');
  var bar = nav.querySelector('.samples-nav__bar i');
  var prev = nav.querySelector('[data-dir="-1"]');
  var next = nav.querySelector('[data-dir="1"]');
  nav.querySelector('.samples-nav__total').textContent = n;
  nav.hidden = false;
  var reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;

  function step() { return tiles.length > 1 ? tiles[1].offsetLeft - tiles[0].offsetLeft : row.clientWidth; }
  function update() {
    var max = row.scrollWidth - row.clientWidth;
    var i = Math.min(n - 1, Math.round(row.scrollLeft / step()));
    if (row.scrollLeft >= max - 4) i = n - 1;
    cur.textContent = i + 1;
    bar.style.setProperty('--w', (100 / n) + '%');
    bar.style.setProperty('--x', (i * 100) + '%');
    prev.disabled = row.scrollLeft <= 4;
    next.disabled = row.scrollLeft >= max - 4;
    row.classList.toggle('is-end', row.scrollLeft >= max - 4);
  }
  var raf;
  row.addEventListener('scroll', function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true });
  addEventListener('resize', update);
  [prev, next].forEach(function (b) {
    b.addEventListener('click', function () {
      row.scrollBy({ left: step() * Number(b.dataset.dir), behavior: reduce ? 'auto' : 'smooth' });
    });
  });
  update();

  // 一度だけ、右へ少しずらして戻す（横に動くことを目で見せる）
  if (reduce || !('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (es) {
    if (!es[0].isIntersecting || !sp.matches || row.scrollLeft > 4) return;
    io.disconnect();
    setTimeout(function () {
      if (row.scrollLeft > 4) return;   // もう自分で動かしていたら何もしない
      row.style.scrollSnapType = 'none';
      row.scrollTo({ left: 64, behavior: 'smooth' });
      setTimeout(function () {
        row.scrollTo({ left: 0, behavior: 'smooth' });
        setTimeout(function () { row.style.scrollSnapType = ''; }, 500);
      }, 550);
    }, 400);
  }, { threshold: 0.6 });
  io.observe(row);
})();

// 追従バー：ラボを抜けたら出す。相談・診断のボタンが見えているあいだは引っ込める
(() => {
  const bar = document.getElementById('fbar'), lab = document.querySelector('.lab'); if (!bar || !lab) return;
  const hide = new Set(); let past = false; const show = () => { const on = past && !hide.size; bar.classList.toggle('is-on', on); bar.inert = !on; };
  new IntersectionObserver(([e]) => { past = e.boundingClientRect.bottom < innerHeight * 0.5; show(); }, { threshold: [0, 0.25, 0.5, 0.75, 1] }).observe(lab);
  addEventListener('scroll', () => { const p = lab.getBoundingClientRect().bottom < innerHeight * 0.5; if (p !== past) { past = p; show(); } }, { passive: true });
  const io = new IntersectionObserver((es) => { es.forEach((e) => e.isIntersecting ? hide.add(e.target) : hide.delete(e.target)); show(); });
  document.querySelectorAll('.ask,.soudan,.partner,.letters,.foot').forEach((n) => io.observe(n)); show();
})();

// スマホのメニュー：行き先を押したら閉じる
document.querySelectorAll('#menu a').forEach((a) => a.addEventListener('click', () => document.getElementById('menu').hidePopover()));
