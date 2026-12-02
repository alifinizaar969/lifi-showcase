// Maskot Li-Fi (chibi): dua mode (Skena / Santri), 6 ekspresi, aktivitas sepanjang hari.
// Gambar WebP transparan di /maskot/. Mode ditentukan jadwal ibadah (lihat modeKarakter di app.js).

const MASCOT_STATES_META = {
  diam: { label: 'Santai', pose: 'santai' },
  mendengar: { label: 'Mendengar', pose: 'santai' },
  berpikir: { label: 'Mikir', pose: 'mikir' },
  menjawab: { label: 'Santai', pose: 'santai' },
  senang: { label: 'Senang', pose: 'senang' },
  khawatir: { label: 'Panik', pose: 'panik' },
  ngantuk: { label: 'Tidur', pose: 'tidur' },
  pusing: { label: 'Pusing', pose: 'pusing' },
  berkedip: { label: 'Berkedip', pose: 'berkedip' },
};

// Aktivitas per bagian hari (04-10 pagi, 10-15 siang, 15-18 sore, 18-23 malam, 23-04 tidur)
const AKTIVITAS = {
  skena: { pagi: 'pagi-ikat-sneaker', siang: 'siang-coffeeshop', sore: 'sore-musik', malam: 'malam-laptop', tidur: 'tidur' },
  santri: { pagi: 'pagi-mengaji', siang: 'siang-mencatat', sore: 'sore-tasbih', malam: 'malam-kitab', tidur: 'tidur' },
};

// Netral memakai maskot Skena
const mode = () => (typeof window !== 'undefined' && window.MODE_KARAKTER !== 'netral' && window.MODE_KARAKTER) || 'skena';

function urlPose(nama, m) {
  return `/maskot/${m || mode()}-${nama}.webp`;
}

function bagianHari(jam) {
  if (jam >= 23 || jam < 4) return 'tidur';
  return jam >= 4 && jam < 10 ? 'pagi' : jam >= 10 && jam < 15 ? 'siang' : jam >= 15 && jam < 18 ? 'sore' : 'malam';
}

function urlBagian(bagian, m) {
  const md = m || mode();
  return `/maskot/${md}-${AKTIVITAS[md][bagian]}.webp`;
}

function urlAktivitas(jam, m) {
  return urlBagian(bagianHari(jam), m);
}

// Pose "interaksi" aslinya hanya ada versi Skena. Di mode Santri dipakai pose Santri pengganti
// (sampai ilustrasi Santri khusus tersedia). Gerak CSS mengikuti nama logis, bukan nama berkas.
const INTERAKSI = {
  'dasbor-sapa': { skena: 'interaksi-dasbor-sapa', santri: 'santri-senang' },
  'dasbor-seruput': { skena: 'interaksi-dasbor-seruput', santri: 'santri-santai' },
  'pasang-kacamata': { skena: 'interaksi-pasang-kacamata', santri: 'santri-senang' },
  'pengaturan-montir': { skena: 'interaksi-pengaturan-montir', santri: 'santri-mikir' },
  'pengaturan-terbalik': { skena: 'interaksi-pengaturan-terbalik', santri: 'santri-pusing' },
  'tema-silau': { skena: 'interaksi-tema-silau', santri: 'santri-berkedip' },
};

function urlInteraksi(nama, m) {
  const e = INTERAKSI[nama];
  return `/maskot/${e ? e[m || mode()] : nama}.webp`;
}

// Satu pintu untuk semua gambar maskot yang bergantung pada mode. jenis: pose | aktivitas | interaksi
function urlGambar(jenis, nama, m) {
  if (jenis === 'aktivitas') return urlBagian(nama, m);
  if (jenis === 'interaksi') return urlInteraksi(nama, m);
  return urlPose(nama, m);
}

// <img> bertanda supaya bisa diganti otomatis saat mode berubah (lihat segarkanPose) dan digerakkan CSS
function imgPose(jenis, nama, kelas = '') {
  return `<img src="${urlGambar(jenis, nama)}" alt="" class="${kelas}" data-pose-jenis="${jenis}" data-pose-nama="${nama}" draggable="false" decoding="async">`;
}

function segarkanPose(akar) {
  (akar || document).querySelectorAll('img[data-pose-jenis]').forEach((im) => {
    const u = urlGambar(im.dataset.poseJenis, im.dataset.poseNama);
    if (!im.src.endsWith(u)) im.src = u;
  });
}

// Muat semua pose lebih awal (mode aktif dulu) supaya pergantian pose tidak berjeda
function semuaUrlPose(m) {
  const u = new Set();
  Object.values(MASCOT_STATES_META).forEach((x) => u.add(urlPose(x.pose, m)));
  Object.keys(AKTIVITAS[m]).forEach((b) => u.add(urlBagian(b, m)));
  u.add(urlPose('mengintip-v2', m));
  Object.keys(INTERAKSI).forEach((n) => u.add(urlInteraksi(n, m)));
  return [...u];
}

const _sudahDimuat = new Set();
function prapemuat() {
  const m = mode();
  const lain = m === 'skena' ? 'santri' : 'skena';
  const muat = (daftar) => daftar.forEach((u) => {
    if (_sudahDimuat.has(u)) return;
    _sudahDimuat.add(u);
    const im = new Image();
    im.decoding = 'async';
    im.src = u;
    if (im.decode) im.decode().catch(() => {});
  });
  muat(semuaUrlPose(m));
  const nanti = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
  nanti(() => muat(semuaUrlPose(lain)));
}

// Gambar penuh (dipakai Dasbor dan lainnya). Nama lama dipertahankan supaya pemanggil lama tetap jalan.
function getPapanSvg(expr = 'diam') {
  const meta = MASCOT_STATES_META[expr] || MASCOT_STATES_META.diam;
  return imgPose('pose', meta.pose, 'mascot-img');
}

// Kepala saja (lingkaran), untuk header dan samping bubble chat
function kepalaHtml(expr = 'diam', ukuran = 'sedang') {
  const meta = MASCOT_STATES_META[expr] || MASCOT_STATES_META.diam;
  return `<span class="kepala kepala-${ukuran}" data-ekspresi="${expr}"><img src="${urlPose(meta.pose)}" alt="" draggable="false" decoding="async"></span>`;
}

// Pasang gambar baru di atas yang lama lalu pudarkan silang; yang lama dibuang setelah selesai.
// Gambar baru didecode dulu, jadi tidak ada momen kosong atau putih. Panggilan basi dibatalkan lewat nomor giliran.
function sapuGambar(wadah, giliran) {
  if (wadah._giliran !== giliran) return;
  wadah.querySelectorAll('img.pose-keluar').forEach((x) => x.remove());
  wadah.querySelectorAll('img.pose-masuk').forEach((x) => x.classList.remove('pose-masuk', 'pose-tampil'));
}

function silangGambar(wadah, buat, url, selesai) {
  const giliran = (wadah._giliran = (wadah._giliran || 0) + 1);
  const pra = new Image();
  pra.src = url;
  const pasang = () => {
    if (wadah._giliran !== giliran) return;
    // Semua gambar yang sedang tampil jadi "keluar"; dibuang setelah gambar baru selesai memudar masuk
    wadah.querySelectorAll('img:not(.pose-keluar)').forEach((x) => x.classList.add('pose-keluar'));
    const im = buat();
    im.classList.add('pose-masuk');
    wadah.appendChild(im);
    void im.offsetWidth;
    im.classList.add('pose-tampil');
    if (selesai) selesai();
    setTimeout(() => sapuGambar(wadah, giliran), 260);
  };
  (pra.decode ? pra.decode() : Promise.resolve()).then(pasang, pasang);
}

// Ganti ekspresi kepala yang sudah ada (header, samping bubble) tanpa membongkar elemennya
function ubahKepala(el, expr) {
  if (!el || !MASCOT_STATES_META[expr]) return;
  if ((el._target || el.dataset.ekspresi) === expr) return; // sudah menuju ekspresi ini
  el._target = expr;
  const url = urlPose(MASCOT_STATES_META[expr].pose);
  const tampil = [...el.querySelectorAll('img:not(.pose-keluar)')].pop();
  if (tampil && tampil.src.endsWith(url)) {
    // gambarnya sudah benar (mis. diam/menjawab sama-sama santai, atau kembali ke pose semula): batalkan perubahan tertunda
    const giliran = (el._giliran = (el._giliran || 0) + 1);
    el.dataset.ekspresi = expr;
    setTimeout(() => sapuGambar(el, giliran), 300);
    return;
  }
  silangGambar(el, () => {
    const im = document.createElement('img');
    im.alt = ''; im.draggable = false; im.src = url;
    return im;
  }, url, () => { el.dataset.ekspresi = expr; });
}

// Ganti pose gambar besar di sebuah wadah (Dasbor dll.) dengan pudar silang; pose yang sama tidak disentuh
function silangPose(wadah, jenis, nama, kelas = '') {
  const tampil = [...wadah.querySelectorAll('img[data-pose-jenis]:not(.pose-keluar)')].pop();
  if (tampil && tampil.dataset.poseJenis === jenis && tampil.dataset.poseNama === nama) {
    const giliran = (wadah._giliran = (wadah._giliran || 0) + 1); // batalkan perubahan tertunda ke pose lain
    setTimeout(() => sapuGambar(wadah, giliran), 300);
    return;
  }
  const url = urlGambar(jenis, nama);
  silangGambar(wadah, () => {
    const im = document.createElement('img');
    im.alt = ''; im.draggable = false; im.src = url; im.className = kelas;
    im.dataset.poseJenis = jenis; im.dataset.poseNama = nama;
    return im;
  }, url);
}
