/* Antarmuka Ruang 360°: pilihan ruangan, remote tiap gorden/tirai, info motor, layar penuh. */
(function () {
  const ROOMS = [
    { id: 'tamu', name: 'Ruang tamu' }, { id: 'tidur', name: 'Kamar tidur' },
    { id: 'makan', name: 'Ruang makan & dapur' }, { id: 'kerja', name: 'Ruang kerja' },
  ];
  // Motor per penutup jendela. Angka hanya dari katalog R01 / brosur Movelite.
  const MOTOR = {
    'tamu:c1':  { kind: 'Gorden', name: 'Glydea™ ULTRA 35e RTS', href: 'produk-glydea-ultra-35e-rts.html', speed: '15 cm/s (pilihan 7,5–20 cm/s)', real: true },
    'tidur:r1': { kind: 'Tirai gulung', name: 'Sonesse® 40 RTS', href: '', speed: 'Motor tubular, katalog hal. 41–42', real: false },
    'tidur:c1': { kind: 'Gorden', name: 'Movelite™ 35 RTS', href: 'produk-movelite-35-rts.html', speed: '15 cm/s', real: true },
    'makan:r1': { kind: 'Tirai gulung kiri', name: 'Sonesse® 50 RTS', href: '', speed: 'Motor tubular, katalog hal. 35–36', real: false },
    'makan:r2': { kind: 'Tirai gulung kanan', name: 'Sonesse® 50 RTS', href: '', speed: 'Motor tubular, katalog hal. 35–36', real: false },
    'kerja:r1': { kind: 'Tirai gulung', name: 'Sonesse® ULTRA 30 WF RTS Li-ion', href: '', speed: 'Baterai Li-ion, katalog hal. 77–78', real: false },
  };
  const ICON = {
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fs: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  };

  function init(el) {
    const full = el.dataset.mode === 'full';
    el.innerHTML = `
      <div class="r5__gl"></div>
      <div class="r5__load" role="status"><span class="r5__spin"></span><span class="r5__lt">Menyiapkan ruangan…</span></div>
      <div class="r5__top">
        <button class="r5__ib" data-a="fs" aria-label="Layar penuh">${ICON.fs}</button>
        <div class="r5__seg" role="group" aria-label="Kecepatan gerak">
          <button data-sp="1">Waktu nyata</button><button data-sp="4" aria-pressed="true">Percepat 4×</button>
        </div>
      </div>
      <p class="r5__hint">Seret untuk melihat 360° · gulir atau cubit untuk zoom</p>
      <nav class="r5__rooms" aria-label="Pilih ruangan">${ROOMS.map(r => `<button data-room="${r.id}">${r.name}</button>`).join('')}</nav>
      <aside class="r5__panel" aria-label="Remote gorden dan tirai">
        <div class="r5__ph"><p class="kick">Remote</p><h3 class="r5__rn"></h3>
          <div class="r5__light"><span>Cahaya dari luar</span><b>100%</b><i><u></u></i></div></div>
        <div class="r5__covers"></div>
        <div class="r5__all"><button class="btn5 btn5--sm" data-all="up">Buka semua</button><button class="btn5 btn5--sm" data-all="down">Tutup semua</button></div>
        ${full ? '' : '<a class="link5 r5__open" href="ruang360.html">Buka Ruang 360° layar penuh</a>'}
      </aside>`;
    const gl = el.querySelector('.r5__gl');
    const loadEl = el.querySelector('.r5__load');
    let view = null, started = false;

    function start() {
      if (started) return; started = true;
      view = Ruang360.mount(gl, {});
      view.on('ready', r => { loadEl.hidden = true; renderCovers(r); });
      view.on('move', update);
      go(el.dataset.room || 'tamu');
    }
    function go(id) {
      el.dataset.room = id; loadEl.hidden = false;
      el.querySelectorAll('.r5__rooms button').forEach(b => b.setAttribute('aria-pressed', b.dataset.room === id));
      el.querySelector('.r5__rn').textContent = ROOMS.find(r => r.id === id).name;
      const o = el.querySelector('.r5__open'); if (o) o.href = 'ruang360.html?r=' + id;
      if (full) history.replaceState(null, '', '?r=' + id);
      view.load(id).catch(e => { loadEl.querySelector('.r5__lt').textContent = 'Ruangan gagal dimuat. ' + e.message; });
    }
    function renderCovers(r) {
      const box = el.querySelector('.r5__covers');
      box.innerHTML = view.covers().map(c => {
        const m = MOTOR[r.id + ':' + c.id] || { kind: c.type === 'curtain' ? 'Gorden' : 'Tirai gulung', name: '', speed: '' };
        return `<div class="r5c" data-id="${c.id}">
          <div class="r5c__t"><span class="rcard__tag">${m.kind}</span><b>${m.href ? `<a href="${m.href}">${m.name}</a>` : m.name}</b>
            <small>Kain ${c.label.toLowerCase()} · ${m.speed}</small></div>
          <div class="r5c__ctl">
            <div class="remote5" role="group" aria-label="Remote ${m.kind}">
              <button data-c="up" aria-label="Buka">${ICON.up}</button><button data-c="stop" class="my" aria-label="Berhenti (my)">my</button><button data-c="down" aria-label="Tutup">${ICON.down}</button>
            </div>
            <div class="r5c__pos"><span>Terbuka</span><b>100%</b><i><u></u></i></div>
          </div></div>`;
      }).join('');
      update(view.covers());
    }
    function update(cs) {
      cs.forEach(c => {
        const row = el.querySelector(`.r5c[data-id="${c.id}"]`); if (!row) return;
        const pct = Math.round(c.pos * 100);
        row.querySelector('.r5c__pos b').textContent = pct + '%';
        row.querySelector('.r5c__pos u').style.width = pct + '%';
      });
      // perkiraan cahaya masuk: sama dengan campuran lightmap di viewer
      let F = 1, Fc = 1; const meta = window.SOMFY_ROOMS[el.dataset.room].meta;
      cs.forEach(c => { const tr = meta.fabric[c.fabric].trans; F *= c.pos + (1 - c.pos) * tr; Fc *= tr; });
      const lp = Math.round(F * 100);
      el.querySelector('.r5__light b').textContent = lp + '%';
      el.querySelector('.r5__light u').style.width = lp + '%';
    }
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !view) return;
      if (b.dataset.room) return go(b.dataset.room);
      if (b.dataset.c) return view.cmd(b.closest('.r5c').dataset.id, b.dataset.c);
      if (b.dataset.all) return view.covers().forEach(c => view.cmd(c.id, b.dataset.all));
      if (b.dataset.sp) { view.speed = +b.dataset.sp; el.querySelectorAll('[data-sp]').forEach(x => x.setAttribute('aria-pressed', x === b)); return; }
      if (b.dataset.a === 'fs') {
        const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
        if (fsEl) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        else if (el.requestFullscreen) el.requestFullscreen().catch(() => el.classList.toggle('is-fs'));
        else el.classList.toggle('is-fs');
      }
    });
    if (full) start();
    else new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { start(); io.disconnect(); } }, { rootMargin: '600px' }).observe(el);
    return { start, go, get view() { return view; } };
  }
  window.R360UI = { init };
})();
