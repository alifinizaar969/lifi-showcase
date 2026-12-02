// Kepala semua lembar; isi hanya jika diaktifkan eksplisit. Handler tutup lama tetap dipakai.
window.pasangTarikLembar = (root, permukaan, kepala, tombolTutup, opsi = {}) => {
  let sentuh = null, animasi = null, offset = 0, versi = 0, cegahKlik = false, cegahKlikIsi = false;
  kepala.classList.add('kepala-bisa-ditarik');
  kepala.setAttribute('data-pegangan-lembar', root.id);
  const ringan = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function lepasCapture(s) { try { if (s?.capture?.hasPointerCapture(s.id)) s.capture.releasePointerCapture(s.id); } catch { /* Pointer sudah berakhir. */ } }
  function bersih() {
    const s = sentuh; sentuh = null; lepasCapture(s);
    ++versi; animasi?.cancel(); animasi = null; offset = 0;
    if (permukaan.classList.contains('lembar-ditarik')) permukaan.classList.remove('lembar-ditarik');
    if (permukaan.style.getPropertyValue('--tarikan-lembar')) permukaan.style.removeProperty('--tarikan-lembar');
  }
  function kembali() {
    if (!offset || ringan() || !permukaan.animate) { bersih(); return; }
    const token = ++versi;
    animasi?.cancel();
    animasi = permukaan.animate([{ translate: `0 ${offset}px` }, { translate: '0 0' }], {
      duration: 240, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both',
    });
    animasi.finished.then(() => { if (versi === token) bersih(); }).catch(() => {});
  }
  function batal(langsung = false) {
    const s = sentuh; sentuh = null; lepasCapture(s);
    if (langsung) bersih(); else kembali();
  }
  function mulai(e, jenis = 'kepala') {
    if (!e.isPrimary || e.button !== 0 || root.classList.contains('hidden') || root.classList.contains('menutup')) return;
    if (e.target.closest('button, a, input, select, textarea, [contenteditable=true]')) return;
    if (sentuh) { batal(); return; }
    if (animasi) {
      const nilai = getComputedStyle(permukaan).translate.split(' ');
      offset = parseFloat(nilai[1]) || 0;
      ++versi; animasi.cancel(); animasi = null;
      permukaan.style.setProperty('--tarikan-lembar', offset + 'px');
    }
    sentuh = { id: e.pointerId, jenis, capture: jenis === 'kepala' ? kepala : null, x: e.clientX, y: e.clientY, dasar: offset, aktif: false, titik: [{ y: e.clientY, t: e.timeStamp }] };
    sentuh.capture?.setPointerCapture(e.pointerId);
  }
  function gerak(e, jenis = 'kepala') {
    const s = sentuh; if (!s || e.pointerId !== s.id || s.jenis !== jenis) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.aktif) {
      const batas = jenis === 'isi' ? 4 : 8;
      if (Math.abs(dx) < batas && Math.abs(dy) < batas) return;
      if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) { batal(); return; }
      s.aktif = true;
    }
    e.preventDefault();
    offset = Math.max(0, Math.min(permukaan.offsetHeight * .7, s.dasar + dy * .85));
    permukaan.classList.add('lembar-ditarik');
    permukaan.style.setProperty('--tarikan-lembar', offset + 'px');
    const now = e.timeStamp;
    s.titik = s.titik.filter(p => now - p.t < 120);
    s.titik.push({ y: e.clientY, t: now });
  }
  function akhir(e, jenis = 'kepala') {
    const s = sentuh; if (!s || s.id !== e.pointerId || s.jenis !== jenis) return;
    sentuh = null; lepasCapture(s);
    if (!s.aktif) { kembali(); return; }
    cegahKlik = true; setTimeout(() => { cegahKlik = false; }, 400);
    if (jenis === 'isi') { cegahKlikIsi = true; setTimeout(() => { cegahKlikIsi = false; }, 400); }
    const now = e.timeStamp, awal = s.titik.find(p => now - p.t <= 120);
    const cepat = awal ? (e.clientY - awal.y) / Math.max(1, now - awal.t) : 0;
    const ambang = Math.min(120, Math.max(60, permukaan.offsetHeight * .2));
    if (offset >= ambang || (e.clientY - s.y > 32 && cepat > .55)) {
      tombolTutup.click();
      if (root.classList.contains('hidden')) bersih();
      else if (!root.classList.contains('menutup')) kembali(); // Guard pada tombol menolak penutupan.
    } else kembali();
  }
  kepala.addEventListener('pointerdown', e => mulai(e));
  kepala.addEventListener('pointermove', e => gerak(e));
  kepala.addEventListener('pointerup', e => akhir(e));
  kepala.addEventListener('pointercancel', () => batal());
  kepala.addEventListener('lostpointercapture', () => { if (sentuh?.jenis === 'kepala') batal(); });
  kepala.addEventListener('click', e => { if (cegahKlik && !e.target.closest('button')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('pointerdown', e => {
    cegahKlikIsi = false;
    if (sentuh && (sentuh.jenis === 'isi' || e.pointerId !== sentuh.id)) batal();
  }, true);
  if (opsi.isi) {
    permukaan.classList.add('isi-bisa-ditarik');
    permukaan.setAttribute('data-tarik-isi', root.id);
    const kontrol = 'button,a,input,select,textarea,label,summary,details,[contenteditable],[role=button],[role=slider],[role=tab],[data-no-tarik],canvas,svg,video,audio,pre,table';
    function bolehDariIsi(target) {
      if (permukaan.scrollTop > 1 || target.closest('.kepala-bisa-ditarik') || target.closest(kontrol)) return false;
      for (let el = target; el && el !== permukaan; el = el.parentElement) {
        const css = getComputedStyle(el);
        if ((/(auto|scroll)/.test(css.overflowY) && el.scrollHeight > el.clientHeight + 1) ||
            (/(auto|scroll)/.test(css.overflowX) && el.scrollWidth > el.clientWidth + 1)) return false;
      }
      return true;
    }
    const sentuhan = (e, t) => ({ pointerId: t.identifier, isPrimary: true, button: 0, target: e.target,
      clientX: t.clientX, clientY: t.clientY, timeStamp: e.timeStamp, preventDefault: () => e.preventDefault() });
    permukaan.addEventListener('touchstart', e => {
      if (e.touches.length !== 1) { if (sentuh) batal(); return; }
      // Keputusan ini hanya dibuat sekali di awal, bukan ketika scroll kemudian mencapai atas.
      if (bolehDariIsi(e.target)) mulai(sentuhan(e, e.touches[0]), 'isi');
    }, { passive: true });
    permukaan.addEventListener('touchmove', e => {
      if (sentuh?.jenis !== 'isi') return;
      if (e.touches.length !== 1 || !e.cancelable) { batal(); return; }
      const t = Array.from(e.touches).find(t => t.identifier === sentuh.id);
      if (t) gerak(sentuhan(e, t), 'isi');
    }, { passive: false });
    permukaan.addEventListener('touchend', e => {
      if (sentuh?.jenis !== 'isi') return;
      const t = Array.from(e.changedTouches).find(t => t.identifier === sentuh.id);
      if (t) akhir(sentuhan(e, t), 'isi');
    }, { passive: true });
    permukaan.addEventListener('touchcancel', () => { if (sentuh?.jenis === 'isi') batal(); }, { passive: true });
    permukaan.addEventListener('click', e => {
      if (cegahKlikIsi && e.isTrusted && e.detail) { cegahKlikIsi = false; e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) batal(true); });
  window.addEventListener('blur', () => batal(true));
  root.addEventListener('lembar:buka', bersih);
  new MutationObserver(() => { if (root.classList.contains('hidden')) bersih(); }).observe(root, { attributes: true, attributeFilter: ['class'] });
};
