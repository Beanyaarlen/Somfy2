/* Beranda v5: film urutan-frame mengikuti scroll, ruang 360°, rel kartu motor, angka sejarah. */
(function () {
  const G = window.gsap, ST = window.ScrollTrigger;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- film ----------
  const film = document.getElementById('film');
  if (film) {
    const N = +film.dataset.frames, cv = film.querySelector('.film__cv'), cx = cv.getContext('2d');
    const poster = film.querySelector('.film__poster');
    const imgs = new Array(N); let shown = -1, want = 0;
    const src = i => 'film/f' + String(i).padStart(3, '0') + '.webp';
    // muat bertahap: frame kunci dulu, lalu sisanya
    const order = []; for (let s = 8; s >= 1; s >>= 1) for (let i = 0; i < N; i += s) if (!order.includes(i)) order.push(i);
    let q = 0;
    function pump() {
      for (let k = 0; k < 6 && q < order.length; k++, q++) {
        const i = order[q], im = new Image(); im.decoding = 'async'; im.src = src(i);
        im.onload = () => { imgs[i] = im; if (Math.abs(i - want) < 3) draw(want); }; imgs[i] = imgs[i] || null;
        if (k === 5) im.addEventListener('load', pump, { once: true });
      }
    }
    pump();
    function size() {
      const r = Math.min(devicePixelRatio, 2); cv.width = innerWidth * r; cv.height = innerHeight * r; shown = -1; draw(want);
    }
    function nearest(i) { for (let d = 0; d < N; d++) { if (imgs[i - d]) return imgs[i - d]; if (imgs[i + d]) return imgs[i + d]; } return null; }
    function draw(i) {
      const im = imgs[i] || nearest(i); if (!im) return;
      if (shown === i && imgs[i]) return; shown = imgs[i] ? i : -1;
      const s = Math.max(cv.width / im.naturalWidth, cv.height / im.naturalHeight);
      const w = im.naturalWidth * s, h = im.naturalHeight * s;
      cx.drawImage(im, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
      poster.style.opacity = 0;
    }
    addEventListener('resize', size); size();
    const caps = [...film.querySelectorAll('.film__cap')];
    const bar = film.querySelector('.film__bar i'), hint = film.querySelector('.film__hint');
    function onP(p) {
      want = Math.min(N - 1, Math.round(p * (N - 1))); draw(want);
      caps.forEach(c => {
        const a = +c.dataset.in, b = +c.dataset.out, f = 0.06;
        const v = p < a ? (a === 0 ? 1 : 0) : p < a + f ? (p - a) / f : p < b - f ? 1 : p < b ? (b - p) / f : 0;
        c.style.opacity = a === 0 && p < f ? 1 : v; c.style.transform = `translateY(${(1 - (a === 0 && p < f ? 1 : v)) * 24}px)`;
      });
      bar.style.transform = `scaleX(${p})`; hint.style.opacity = p > 0.03 ? 0 : 1;
      film.querySelector('.film__shade').style.opacity = 0.55 + 0.45 * Math.max(0, (p - 0.9) / 0.1);
    }
    if (G && ST && !reduce) {
      ST.create({ trigger: film, start: 'top top', end: 'bottom bottom', scrub: 0.4, onUpdate: s => onP(s.progress) });
    } else {
      addEventListener('scroll', () => { const r = film.getBoundingClientRect(); onP(Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)))); }, { passive: true });
    }
    onP(0);
  }

  // ---------- ruang 360 ----------
  document.querySelectorAll('.x360 .r360').forEach(el => window.R360UI && R360UI.init(el));

  // ---------- rel kartu motor (gulir horizontal saat di-pin) ----------
  const rail = document.querySelector('.rail');
  if (rail && G && ST && !reduce && innerWidth > 760) {
    const track = rail.querySelector('.rail__track'), cards = [...track.children];
    const dist = () => Math.max(0, track.scrollWidth - innerWidth + innerWidth * 0.08);
    G.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: rail, start: 'top top', end: () => '+=' + dist(), pin: rail.querySelector('.rail__pin'), scrub: 0.5, invalidateOnRefresh: true,
      onUpdate: () => cards.forEach(c => { const r = c.getBoundingClientRect(); const d = (r.left + r.width / 2 - innerWidth / 2) / innerWidth;
        c.style.transform = `perspective(1200px) rotateY(${-d * 28}deg) scale(${1 - Math.min(0.12, Math.abs(d) * 0.16)})`; c.style.opacity = 1 - Math.min(0.55, Math.abs(d) * 0.6); }) } });
  }

  // ---------- angka sejarah ----------
  document.querySelectorAll('[data-count]').forEach(b => {
    const end = +b.dataset.count, from = end > 1000 ? end - 60 : 0;
    const run = () => { const t0 = performance.now(); const step = now => { const k = Math.min(1, (now - t0) / 1400); const e = 1 - Math.pow(1 - k, 3);
      b.textContent = Math.round(from + (end - from) * e); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
    if (reduce) return;
    b.textContent = from;
    new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { run(); io.disconnect(); } }, { threshold: 0.6 }).observe(b);
  });
})();
