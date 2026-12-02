// Popover tertambat: nonmodal, geometri visualViewport, animasi yang dapat dibalik.
window.buatPopoverTertambat = (panel, tombol) => {
  let animasi = null, menutup = false, frame = 0, jejak = '', versi = 0;
  const redup = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  tombol.setAttribute('aria-controls', panel.id);
  tombol.setAttribute('aria-expanded', 'false');
  function posisi() {
    const r = tombol.getBoundingClientRect(), v = window.visualViewport;
    const batasKolom = Math.min(r.top, tombol.closest('form')?.getBoundingClientRect().top ?? r.top);
    const kiri = (v?.offsetLeft || 0) + 12, atas = (v?.offsetTop || 0) + 12;
    const kanan = kiri + (v?.width || innerWidth) - 24, bawah = atas + (v?.height || innerHeight) - 24;
    if (!r.width || !r.height || r.bottom < atas || r.top > bawah) { tutup(false, true); return; }
    panel.style.width = Math.min(300, kanan - kiri) + 'px';
    const ruangAtas = Math.max(0, batasKolom - atas - 10), ruangBawah = Math.max(0, bawah - r.bottom - 10);
    const naik = ruangAtas >= Math.min(panel.scrollHeight, 180) || ruangAtas >= ruangBawah;
    const ruang = naik ? ruangAtas : ruangBawah;
    if (ruang < 60) { tutup(false, true); return; }
    panel.style.maxHeight = ruang + 'px';
    const w = panel.offsetWidth, h = panel.offsetHeight;
    const x = Math.max(kiri, Math.min(r.left - 12, kanan - w));
    const y = naik ? batasKolom - 10 - h : r.bottom + 10;
    panel.style.left = x + 'px'; panel.style.top = y + 'px';
    panel.style.transformOrigin = `${Math.max(0, Math.min(w, r.left + r.width / 2 - x))}px ${r.top + r.height / 2 - y}px`;
    panel.dataset.arah = naik ? 'atas' : 'bawah';
  }
  function lacak() {
    if (!panel.open) return;
    const r = tombol.getBoundingClientRect(), v = window.visualViewport;
    const baru = [r.x, r.y, r.width, r.height, tombol.closest('form')?.getBoundingClientRect().top, v?.width, v?.height, v?.offsetLeft, v?.offsetTop].join(',');
    if (baru !== jejak) { jejak = baru; posisi(); }
    if (panel.open) frame = requestAnimationFrame(lacak);
  }
  function gerak(tutupAnimasi, selesai) {
    const token = ++versi;
    const saatIni = animasi ? { opacity: getComputedStyle(panel).opacity, transform: getComputedStyle(panel).transform } : null;
    animasi?.cancel(); animasi = null;
    if (redup() || !panel.animate) { selesai?.(); return; }
    const kecil = { opacity: 0, transform: `translateY(${panel.dataset.arah === 'atas' ? 7 : -7}px) scale(.94)` };
    const penuh = { opacity: 1, transform: 'translateY(0) scale(1)' };
    animasi = panel.animate([saatIni || (tutupAnimasi ? penuh : kecil), tutupAnimasi ? kecil : penuh], {
      duration: tutupAnimasi ? 160 : 220, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both',
    });
    animasi.finished.then(() => {
      if (token !== versi) return;
      animasi?.cancel(); animasi = null; selesai?.();
    }).catch(() => {});
  }
  function buka() {
    if (panel.open && !menutup) return;
    menutup = false;
    if (!panel.open) panel.show();
    posisi();
    if (!panel.open) return;
    tombol.setAttribute('aria-expanded', 'true');
    cancelAnimationFrame(frame); jejak = ''; frame = requestAnimationFrame(lacak);
    gerak(false);
    panel.querySelector('#btn-gaya')?.focus({ preventScroll: true });
  }
  function tutup(fokus = true, langsung = false) {
    if (!panel.open || (menutup && !langsung)) return;
    menutup = true; tombol.setAttribute('aria-expanded', 'false');
    const selesai = () => {
      panel.close(); menutup = false; cancelAnimationFrame(frame);
      if (fokus && tombol.isConnected) tombol.focus({ preventScroll: true });
    };
    if (langsung) { ++versi; animasi?.cancel(); animasi = null; selesai(); }
    else gerak(true, selesai);
  }
  const ukuran = new ResizeObserver(() => { if (panel.open && !menutup) posisi(); });
  ukuran.observe(panel);
  document.addEventListener('pointerdown', e => {
    if (panel.open && !panel.contains(e.target) && !tombol.contains(e.target)) tutup(false);
  }, true);
  document.addEventListener('focusin', e => {
    if (panel.open && !panel.contains(e.target) && e.target !== tombol) tutup(false);
  });
  document.addEventListener('keydown', e => {
    if (panel.open && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); tutup(); }
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) tutup(false, true); });
  window.addEventListener('pagehide', () => tutup(false, true));
  return { buka, tutup, ganti: () => panel.open && !menutup ? tutup() : buka() };
};
