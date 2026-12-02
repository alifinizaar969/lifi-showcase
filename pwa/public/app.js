// Li-Fi PWA — logika tampilan (tahap 1: login, chat, riwayat)
'use strict';

const state = {
  obrolanId: '',
  mengirim: false,
  mascot: 'diam',
  tab: 'chat',
  timerMascot: null,
  timerToast: null,
  timerCari: null,
  timerTunggu: null,
  foto: null,
  fotoIngat: null,
  memori: { aktif: [], usulan: [] },
  memoriDimuat: false,
  usulanDikenal: new Set(),
  memoriDipakai: [],
  kategori: 'semua',
  editMemori: '',
  dasbor: null,
  pasangan: false,
  ibuPasangan: false,
};

const $ = (id) => document.getElementById(id);
let dikteChat = null;
let sesuaikanChat = null;
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const TEKS_TUNGGU = ['Li-Fi lagi baca Notion…', 'lagi mikir…', 'nyusun kata-kata…', 'bentar lagi, bos…'];
const KATEGORI = { tentang: 'Tentang kamu', preferensi: 'Preferensi', orang: 'Orang', proyek: 'Proyek', catatan: 'Catatan Li-Fi' };
// ---- Akun terbatas (Ibu, teman): halaman tampil utuh, datanya tidak pernah diambil dari server pemilik
const HARI_KOSONG = () => Array.from({ length: 7 }, (_, i) => {
  const d = new Date(Date.now() - (6 - i) * 86400000);
  return { tanggal: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, jumlah: 0 };
});
const DATA_KOSONG = {
  '/api/dasbor': () => ({ status_uang: 'aman', tagihan: [], ada_saldo: true, kuliah: { siap: true, hari_ini: [], besok: [] }, sholat: null, tugas: { jumlah: 0, daftar: [] }, catatan: '' }),
  '/api/dasbor/saldo': () => ({ total: 0, akun: [] }),
  '/api/dasbor/tagihan': () => ({ tagihan: [] }),
  '/api/dasbor/uang': () => ({ hari_ini: 0, batas_harian: 0, sisa: 0, per_kategori_hari_ini: [], tujuh_hari: HARI_KOSONG(), bulan_ini: { terpakai: 0, anggaran: 0 }, per_kategori_bulan: [] }),
  '/api/memori': () => ({ aktif: [], usulan: [] }),
  '/api/ringkasan': () => ({ ringkasan: [] }),
  '/api/obrolan': () => ({ obrolan: [] }),
  '/api/notif': () => ({ belum: 0, daftar: [] }),
  '/api/jadwal': () => ({ jadwal: [] }),
  '/api/pengingat': () => ({ pengingat: [] }),
  '/api/skills': () => ({ kategori: ['Produktivitas', 'Kritis & Riset', 'Kajian & Penulisan', 'Kreatif & Teknis'], skills: [] }),
  '/api/passkey': () => ({ daftar: [] }),
  '/api/info': () => ({ otak: 'Gemini (gratis)', privasi: 'ketat', claude: false, model: 'haiku' }),
};
// Mode teman: chat, riwayat + folder sendiri, profil, dan persetujuan privasi saja
const JALUR_TEMAN_ASLI = ['/api/chat', '/api/jadwal-saya', '/api/ajakan', '/api/push/kunci', '/api/push/langganan', '/api/push/berhenti', '/api/sesi', '/api/keluar', '/api/obrolan', '/api/teman/setuju', '/api/profil', '/api/panel', '/api/folder', '/api/folder/urutan', '/api/rumah-tamu'];
const jalurTemanBoleh = (path) => { const p = path.split('?')[0]; return JALUR_TEMAN_ASLI.includes(p) || /^\/api\/obrolan\/[a-zA-Z0-9-]{8,64}$/.test(p) || /^\/api\/folder\/[0-9a-f-]{36}$/.test(p) || /^\/api\/jadwal-saya\/[a-zA-Z0-9-]{8,64}$/.test(p) || /^\/api\/ajakan\/[0-9a-f-]{36}\/jawab$/.test(p); };
// Mode ibu: hanya rute ini yang sungguh ke server; sisanya dijawab kosong di HP (server juga menolaknya)
const JALUR_IBU_ASLI = ['/api/chat', '/api/sesi', '/api/keluar', '/api/ibu', '/api/ibu/setuju', '/api/obrolan', '/api/notif', '/api/notif/baca', '/api/push/kunci', '/api/push/langganan', '/api/push/berhenti', '/api/rumah-tamu'];
const jalurIbuBoleh = (path) => { const p = path.split('?')[0]; return JALUR_IBU_ASLI.includes(p) || /^\/api\/obrolan\/[a-zA-Z0-9-]{8,64}$/.test(p); };
// Mode pasangan: dasbor tanpa uang, chat, riwayat sendiri, dan persetujuan privasi saja
const JALUR_PASANGAN_ASLI = ['/api/chat', '/api/sesi', '/api/keluar', '/api/pasangan', '/api/pasangan/setuju', '/api/obrolan', '/api/rumah-tamu'];
const jalurPasanganBoleh = (path) => { const p = path.split('?')[0]; return JALUR_PASANGAN_ASLI.includes(p) || /^\/api\/obrolan\/[a-zA-Z0-9-]{8,64}$/.test(p); };
// Mode Ibu Pasangan: sama seperti pasangan — dasbor tanpa uang, chat, riwayat sendiri, persetujuan privasi saja
const JALUR_IBU_PASANGAN_ASLI = ['/api/chat', '/api/sesi', '/api/keluar', '/api/ibu-pasangan', '/api/ibu-pasangan/setuju', '/api/obrolan', '/api/rumah-tamu'];
const jalurIbuPasanganBoleh = (path) => { const p = path.split('?')[0]; return JALUR_IBU_PASANGAN_ASLI.includes(p) || /^\/api\/obrolan\/[a-zA-Z0-9-]{8,64}$/.test(p); };
const CHIPS_IBU = [['Raka di mana?', 'Raka sekarang ada di mana?'], ['Uangnya cukup?', 'Uang Raka masih cukup?'], ['Jadwal hari ini', 'Jadwal Raka hari ini apa saja?']];
const CHIPS_PASANGAN = [['Jadwal Raka hari ini', 'Jadwal Raka hari ini apa saja?'], ['Tugas Raka', 'Tugas Raka apa yang paling mendesak?'], ['Waktu sholat', 'Jam berapa sholat berikutnya?']];
const CHIPS_IBU_PASANGAN = [['Jadwal Raka hari ini', 'Jadwal Raka hari ini apa saja?'], ['Tugas Raka', 'Tugas Raka apa yang paling mendesak?'], ['Waktu sholat', 'Jam berapa sholat berikutnya?']];

// Dipanggil api() untuk akun terbatas: mengembalikan Response palsu (data kosong / penolakan) tanpa menyentuh server
function jawabTerbatas(path, opsi) {
  const kepala = { 'Content-Type': 'application/json' };
  const metode = String(opsi.method || 'GET').toUpperCase();
  const bersih = path.split('?')[0].replace(/\/obrolan\/[^/]+$/, '/obrolan');
  if (metode === 'GET' && DATA_KOSONG[bersih]) return new Response(JSON.stringify(DATA_KOSONG[bersih]()), { status: 200, headers: kepala });
  return new Response(JSON.stringify({ galat: state.ibu ? 'Bagian ini khusus raka.' : 'Bagian ini khusus pemilik Li-Fi.' }), { status: 403, headers: kepala });
}

function terapkanIbu() {
  state.ibu = true;
  window.MODE_KARAKTER = 'santri';
  document.documentElement.classList.add('ibu');
  terapkanHuruf();
  $('chat-input').placeholder = 'Tanyakan kabar Raka…';
  $('dasbor-salam').textContent = 'Halo, Ibu.';
  $('dasbor-ucapan').textContent = 'Memuat kabar Raka…';
  muatRiwayat();
  renderChips();
  sambutan();
  tampilkanPita();
  if (state.setujuIbu === false && !state.pratinjau) bukaLembar($('privasi-ibu-modal'));
}

function terapkanTeman(sesi) {
  state.teman = true;
  state.namaTeman = sesi.nama || 'Teman';
  document.documentElement.classList.add('teman');
  terapkanHuruf();
  terapkanMode(true);
  isiKepalaProfil({ panggilan: state.namaTeman });
  muatProfil();
  muatRiwayat();
  renderChips();
  sambutan();
  tampilkanPita();
  if (!sesi.setuju) bukaPrivasi();
}

function terapkanPasangan(sesi) {
  state.pasangan = true;
  document.documentElement.classList.add('pasangan');
  terapkanHuruf();
  $('chat-input').placeholder = 'Tulis ke Li-Fi…';
  $('dasbor-salam').textContent = 'Halo, kekasih bos.';
  $('dasbor-ucapan').textContent = 'Memuat kabar Raka…';
  muatRiwayat();
  renderChips();
  sambutan();
  tampilkanPita();
  if (!sesi.setuju && !state.pratinjau) bukaLembar($('privasi-pasangan-modal'));
}

function terapkanIbuPasangan(sesi) {
  state.ibuPasangan = true;
  document.documentElement.classList.add('ibu-pasangan');
  terapkanHuruf();
  $('chat-input').placeholder = 'Tulis ke Li-Fi…';
  $('dasbor-salam').textContent = 'Halo, Ibu Dinda.';
  $('dasbor-ucapan').textContent = 'Memuat kabar Raka…';
  muatRiwayat();
  renderChips();
  sambutan();
  tampilkanPita();
  if (!sesi.setuju && !state.pratinjau) bukaLembar($('privasi-ibu-pasangan-modal'));
}

// Kartu privasi: teman wajib setuju sebelum chat pertama (server juga menolak chat sebelum setuju)
// Pratinjau: pita di atas layar dan jalan kembali (server juga menolak semua perubahan selama pratinjau)
function tampilkanPita() {
  if (!state.pratinjau) return;
  document.documentElement.classList.add('pratinjau');
  $('pita-teks').textContent = `Pratinjau: akun ${state.pratinjau}`;
  $('pita-pratinjau').classList.remove('hidden');
}
async function selesaiPratinjau() {
  const b = $('btn-kembali-pratinjau');
  b.disabled = true;
  // fetch langsung: api() menolak rute pemilik selama mode Ibu/teman aktif
  try { await fetch('/api/pratinjau', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' }); } catch { /* tetap muat ulang */ }
  location.reload();
}
async function bukaPratinjau() {
  bukaLembar($('pratinjau-modal'));
  const ul = $('pratinjau-daftar');
  ul.innerHTML = '<li class="p-3 text-sm">Memuat…</li>';
  try {
    const d = await apiJson('/api/pratinjau');
    const baris = (untuk, nama) => `<li><button type="button" class="baris-pilih" data-untuk="${escapeHtml(untuk)}"><span class="flex-1">${escapeHtml(nama)}</span><svg class="panah-lipat" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></li>`;
    ul.innerHTML = (d.ibu ? baris('ibu', 'Ibu') : '') + (d.pasangan ? baris('pasangan', 'kekasih bos') : '') + (d.ibu_pasangan ? baris('ibu_pasangan', 'Ibu Dinda') : '') + d.teman.map((t) => baris(t.id, t.nama)).join('') || '<li class="p-3 text-sm">Belum ada akun.</li>';
  } catch (err) { ul.innerHTML = `<li class="p-3 text-sm">${escapeHtml(err.message)}</li>`; }
}
async function mulaiPratinjau(e) {
  const b = e.target.closest('[data-untuk]');
  if (!b) return;
  b.disabled = true;
  try { await apiJson('/api/pratinjau', { method: 'POST', body: JSON.stringify({ untuk: b.dataset.untuk }) }); location.reload(); }
  catch (err) { toast(err.message); b.disabled = false; }
}

// ------------------------------------------------------------------ jadwal teman
const WIB_MS = 7 * 3600 * 1000;
const keInput = (ms) => new Date(ms + WIB_MS).toISOString().slice(0, 16); // untuk <input type="datetime-local">, dalam WIB
const hariJadwal = (ms) => new Date(ms).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' });
const jamJadwal = (ms) => new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).replace('.', ':');
const rentangJadwal = (j) => `${jamJadwal(j.mulai)}–${jamJadwal(j.selesai)}`;
const kunciHari = (ms) => keInput(ms).slice(0, 10);

function kartuJadwalChat(v) {
  const el = document.createElement('div');
  el.className = 'kartu-jadwal-chat';
  const aksi = { tambah: 'Jadwal dicatat', ubah: 'Jadwal diubah', hapus: 'Jadwal dihapus' }[v.aksi] || 'Jadwal';
  el.innerHTML = `<span aria-hidden="true">📅</span><div><b>${escapeHtml(v.judul)}</b><small>${aksi} · ${escapeHtml(hariJadwal(v.mulai))}, ${escapeHtml(rentangJadwal(v))}</small></div>`;
  return el;
}

function renderJadwal() {
  const ul = $('jadwal-daftar');
  const daftar = state.jadwal || [];
  $('btn-jadwal-tambah').classList.toggle('hidden', !!state.pratinjau);
  $('jadwal-pengingat').disabled = !!state.pratinjau;
  if (!daftar.length) { ul.innerHTML = '<li class="p-3 text-sm">Belum ada jadwal.</li>'; return; }
  let hari = '';
  ul.innerHTML = daftar.map((j) => {
    const k = kunciHari(j.mulai);
    const kepala = k !== hari ? `<li class="hari-jadwal">${escapeHtml(hariJadwal(j.mulai))}</li>` : '';
    hari = k;
    return `${kepala}<li><button type="button" class="baris-jadwal" data-jadwal="${escapeHtml(j.id)}" ${state.pratinjau ? 'disabled' : ''}><span class="jam-jadwal">${escapeHtml(rentangJadwal(j))}</span><span class="judul-jadwal block">${escapeHtml(j.judul)}</span>${j.catatan ? `<span class="cat-jadwal block">${escapeHtml(j.catatan)}</span>` : ''}</button></li>`;
  }).join('');
}
async function muatJadwal() {
  try { const d = await apiJson('/api/jadwal-saya'); state.jadwal = d.jadwal; $('jadwal-pengingat').value = String(d.pengingat ?? 30); renderJadwal(); }
  catch (err) { $('jadwal-daftar').innerHTML = `<li class="p-3 text-sm">${escapeHtml(err.message)}</li>`; }
}
function bukaJadwal() {
  bukaLembar($('jadwal-modal'));
  $('jadwal-form').classList.add('hidden');
  $('jadwal-daftar').innerHTML = '<li class="p-3 text-sm">Memuat…</li>';
  muatJadwal();
}
function tampilForm(j) {
  state.jadwalSunting = j ? j.id : null;
  $('jadwal-judul').value = j ? j.judul : '';
  $('jadwal-mulai').value = j ? keInput(j.mulai) : keInput(Math.ceil((Date.now() + 1800000) / 3600000) * 3600000);
  $('jadwal-selesai').value = j ? keInput(j.selesai) : '';
  $('jadwal-catatan').value = j ? j.catatan : '';
  $('btn-jadwal-hapus').classList.toggle('hidden', !j);
  $('jadwal-form').classList.remove('hidden');
  $('btn-jadwal-tambah').classList.add('hidden');
  $('jadwal-judul').focus();
}
function tutupForm() { $('jadwal-form').classList.add('hidden'); $('btn-jadwal-tambah').classList.toggle('hidden', !!state.pratinjau); }
async function simpanJadwal(e) {
  e.preventDefault();
  const b = $('btn-jadwal-simpan');
  const isi = { judul: $('jadwal-judul').value, mulai: $('jadwal-mulai').value, catatan: $('jadwal-catatan').value };
  if ($('jadwal-selesai').value) isi.selesai = $('jadwal-selesai').value;
  b.disabled = true;
  try {
    await apiJson(state.jadwalSunting ? '/api/jadwal-saya/' + state.jadwalSunting : '/api/jadwal-saya', { method: state.jadwalSunting ? 'PATCH' : 'POST', body: JSON.stringify(isi) });
    tutupForm();
    await muatJadwal();
  } catch (err) { if (err.message !== 'belum masuk') toast(err.message); } finally { b.disabled = false; }
}
async function hapusJadwalUI() {
  if (!(await konfirmasi('Hapus jadwal ini?', 'Jadwal dihapus permanen.'))) return;
  try { await apiJson('/api/jadwal-saya/' + state.jadwalSunting, { method: 'DELETE' }); tutupForm(); await muatJadwal(); }
  catch (err) { if (err.message !== 'belum masuk') toast(err.message); }
}

function kartuAjakanChat(v) {
  const el = document.createElement('div');
  el.className = 'kartu-jadwal-chat';
  const teks = { kirim: `Ajakan terkirim ke ${v.nama || 'Raka'}`, terima: 'Ajakan diterima', tolak: 'Ajakan ditolak' }[v.aksi] || 'Ajakan';
  el.innerHTML = `<span aria-hidden="true">🤝</span><div><b>${escapeHtml(v.judul)}</b><small>${teks} · ${escapeHtml(hariJadwal(v.mulai))}, ${escapeHtml(rentangJadwal(v))}</small></div>`;
  return el;
}
async function simpanPengingat() {
  const el = $('jadwal-pengingat');
  try { await apiJson('/api/jadwal-saya', { method: 'PUT', body: JSON.stringify({ pengingat: Number(el.value) }) }); toast(el.value === '0' ? 'Pengingat dimatikan.' : `Diingatkan ${el.value} menit sebelumnya.`); }
  catch (err) { if (err.message !== 'belum masuk') toast(err.message); }
}

// Ajakan di Dasbor teman: masuk (Terima/Tolak) dan yang dikirim ke Raka (status jawabannya)
const LABEL_AJAKAN = { menunggu: 'Menunggu jawaban', terima: 'Diterima', tolak: 'Ditolak' };
// Dipakai Dasbor teman dan Dasbor pemilik. Mengembalikan jumlah ajakan yang tampil.
async function isiAjakan(wadah, pemilik = false) {
  let d;
  try { d = await apiJson('/api/ajakan'); } catch (err) { wadah.innerHTML = `<p class="dsb-kosong">${escapeHtml(err.message)}</p>`; return 1; }
  const waktu = (a) => `${escapeHtml(hariJadwal(a.mulai))}, ${escapeHtml(rentangJadwal(a))}${a.tempat ? ' · ' + escapeHtml(a.tempat) : ''}`;
  const masuk = d.masuk.map((a) => `<div class="ajakan-baris" data-ajakan="${escapeHtml(a.id)}" data-dari="${escapeHtml(a.dari)}"><b>${escapeHtml(a.judul)}</b><small>Dari ${escapeHtml(a.dari)} · ${waktu(a)}</small>
    ${a.catatan ? `<small>"${escapeHtml(a.catatan)}"</small>` : ''}
    <div class="aksi-ajakan"><button type="button" data-jawab="terima" ${state.pratinjau ? 'disabled' : ''}>Terima</button><button type="button" data-jawab="tolak" ${state.pratinjau ? 'disabled' : ''}>Tolak</button></div></div>`).join('');
  const kirim = pemilik ? d.keluar.filter((a) => a.mulai > Date.now()).slice(0, 5) : d.keluar.slice(0, 5);
  const keluar = kirim.map((a) => `<div class="ajakan-baris"><b>${escapeHtml(a.judul)}</b><small>Ke ${escapeHtml(a.untuk)} · ${waktu(a)}</small>
    <small class="status-ajakan ${a.status}">${LABEL_AJAKAN[a.status] || a.status}${a.balasan ? ` · "${escapeHtml(a.balasan)}"` : ''}</small></div>`).join('');
  wadah.innerHTML = (masuk || (pemilik ? '' : '<p class="dsb-kosong">Belum ada ajakan masuk.</p>')) + (keluar ? `<p class="sub-ajakan">${pemilik ? 'Ajakan yang kamu kirim' : 'Ajakanmu'}</p>${keluar}` : '');
  return d.masuk.length + kirim.length;
}
const isiAjakanTeman = () => isiAjakan($('dsb-teman-ajakan'));
async function isiAjakanPemilik() {
  const n = await isiAjakan($('dsb-ajakan-isi'), true);
  $('dasbor-ajakan').classList.toggle('hidden', !n);
}
async function jawabAjakanUI(e) {
  const b = e.target.closest('[data-jawab]');
  if (!b) return;
  const id = b.closest('[data-ajakan]').dataset.ajakan;
  const terima = b.dataset.jawab === 'terima';
  let catatan = '';
  const dari = b.closest('[data-ajakan]').dataset.dari || 'Raka';
  if (!terima) { catatan = await tanyaNama(`Catatan untuk ${dari} (boleh kosong)`, '', { tombol: 'Tolak', kosongBoleh: true }); if (catatan === null) return; }
  b.disabled = true;
  try { const r = await apiJson(`/api/ajakan/${id}/jawab`, { method: 'POST', body: JSON.stringify({ terima, catatan }) }); toast(r.pesan); if (state.teman) isiDasborTeman(); else isiAjakanPemilik(); }
  catch (err) { if (err.message !== 'belum masuk') toast(err.message); b.disabled = false; }
}
function bukaAjak() {
  ['ajak-judul', 'ajak-tempat', 'ajak-catatan', 'ajak-selesai'].forEach((id) => { $(id).value = ''; });
  $('ajak-mulai').value = keInput(Math.ceil((Date.now() + 3 * 3600000) / 3600000) * 3600000);
  bukaLembar($('ajak-modal'));
  $('ajak-judul').focus();
}
async function kirimAjakUI(e) {
  e.preventDefault();
  const b = $('btn-ajak-kirim');
  const isi = { judul: $('ajak-judul').value, mulai: $('ajak-mulai').value, tempat: $('ajak-tempat').value, catatan: $('ajak-catatan').value };
  if ($('ajak-selesai').value) isi.selesai = `${$('ajak-mulai').value.slice(0, 10)} ${$('ajak-selesai').value}`;
  b.disabled = true;
  try { await apiJson('/api/ajakan', { method: 'POST', body: JSON.stringify(isi) }); tutupLembar($('ajak-modal')); toast('Ajakan terkirim ke Raka 🤝'); isiDasborTeman(); }
  catch (err) { if (err.message !== 'belum masuk') toast(err.message); } finally { b.disabled = false; }
}

// Dasbor teman: jadwal hari ini dan 7 hari ke depan (hanya baca; mengelola lewat Jadwal saya)
async function isiDasborTeman() {
  const jam = new Date(Date.now() + WIB_MS).getUTCHours();
  $('dasbor-salam').textContent = `${jam < 4 ? 'Masih melek' : jam < 11 ? 'Pagi' : jam < 15 ? 'Siang' : jam < 18 ? 'Sore' : 'Malam'}, ${state.namaTeman}.`;
  $('dasbor-ucapan').textContent = 'Jadwalmu hari ini dan beberapa hari ke depan.';
  const hari = $('dsb-teman-hari'), nanti = $('dsb-teman-nanti');
  try { state.jadwal = (await apiJson('/api/jadwal-saya')).jadwal; }
  catch (err) { hari.innerHTML = `<p class="dsb-kosong">${escapeHtml(err.message)}</p>`; nanti.innerHTML = ''; return; }
  const kini = Date.now();
  const awal = Date.parse(kunciHari(kini) + 'T00:00:00+07:00');
  const HARI_MS = 86400000;
  const baris = (j, tanggal) => `<div class="dsb-jadwal ${j.selesai < kini ? 'lewat' : ''}"><span class="jam-jadwal">${tanggal ? escapeHtml(new Date(j.mulai).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })) + ' · ' : ''}${escapeHtml(tanggal ? jamJadwal(j.mulai) : rentangJadwal(j))}</span><b>${escapeHtml(j.judul)}</b></div>`;
  const iniHari = state.jadwal.filter((j) => j.mulai < awal + HARI_MS && j.selesai > awal);
  const depan = state.jadwal.filter((j) => j.mulai >= awal + HARI_MS && j.mulai < awal + 8 * HARI_MS).slice(0, 5);
  hari.innerHTML = iniHari.length ? iniHari.map((j) => baris(j, false)).join('') : '<p class="dsb-kosong">Hari ini kosong.</p>';
  isiAjakanTeman();
  nanti.innerHTML = depan.length ? depan.map((j) => baris(j, true)).join('') : '<p class="dsb-kosong">Belum ada jadwal 7 hari ke depan.</p>';
}

// Dasbor pasangan: jadwal + tugas Raka hari ini, sholat, dan dua kartu uang terkunci
// (angka uang tidak pernah dikirim server; yang tampil hanya pesan terkunci)
async function isiDasborPasangan() {
  const el = $('dasbor-pasangan');
  const isi = el.querySelector('.ibu-isi');
  try {
    const d = await apiJson('/api/pasangan');
    const jam = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).replace(':', '.');
    $('dasbor-ucapan').textContent = `Kabar Raka · diperbarui ${jam}`;
    const baris = (kiri, kanan) => `<div class="ibu-baris"><span>${escapeHtml(kiri)}</span><b>${escapeHtml(kanan)}</b></div>`;
    const kotak = (id, ikon, judul, utama, ket, rincian) => `
      <section class="ibu-kotak">
        <button type="button" class="ibu-kotak-kepala" aria-expanded="false" aria-controls="ibu-rinci-${id}">
          <span class="ibu-ikon" aria-hidden="true">${ikon}</span>
          <span class="ibu-teks"><small>${judul}</small><strong>${escapeHtml(utama)}</strong>${ket ? `<em>${escapeHtml(ket)}</em>` : ''}</span>
          <svg class="ibu-panah" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <div id="ibu-rinci-${id}" class="ibu-rinci" hidden>${rincian}</div>
      </section>`;
    const IKON_UANG = '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12.5h2"/><path d="M6 6l9-3 1 3"/></svg>';
    const IKON_HARI = '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>';
    const IKON_SHOLAT = '<svg viewBox="0 0 24 24"><path d="M12 3v18M5 8l7-5 7 5M7 21h10"/></svg>';
    const kunci = d.uang && d.uang.pesan ? d.uang.pesan : 'maaf yaa, hanya bos yang bisa membuka';
    const jadwal = d.jadwal_hari_ini || [];
    const tugas = (d.tugas && d.tugas.daftar) || [];
    const sholat = d.sholat;
    isi.innerHTML = `
      <p class="ibu-kalimat">Kabar Raka hari ini. Uangnya tidak bisa dibuka dari akun ini.</p>
      ${kotak('saldo', IKON_UANG, 'Saldo', kunci, '',
        '<p class="ibu-catatan">Saldo Raka hanya bisa dibuka Raka sendiri.</p>')}
      ${kotak('uang-hari', IKON_UANG, 'Pengeluaran hari ini', kunci, '',
        '<p class="ibu-catatan">Pengeluaran Raka hanya bisa dibuka Raka sendiri.</p>')}
      ${kotak('hari', IKON_HARI, 'Hari ini', jadwal.length ? jadwal[0].judul : 'Tidak ada jadwal', jadwal.length > 1 ? `${jadwal.length - 1} kegiatan lagi` : '',
        `${jadwal.map((j) => baris(j.judul, `${j.mulai || ''}${j.selesai ? '–' + j.selesai : ''}`.replace(/:/g, '.'))).join('') || '<p class="ibu-catatan">Tidak ada jadwal tercatat.</p>'}
         ${tugas.map((t) => baris('Tugas: ' + t.nama, t.sisa <= 0 ? 'hari ini' : t.sisa + ' hari lagi')).join('')}`)}
      ${kotak('sholat', IKON_SHOLAT, 'Sholat', sholat ? `${sholat.nama} ${String(sholat.jam || '').replace(':', '.')}` : 'Belum terbaca', sholat && sholat.menit_lagi != null ? `${sholat.menit_lagi} menit lagi` : '',
        `${(d.sholat_hari || []).map((s) => baris(s.nama, String(s.jam || '').replace(':', '.'))).join('') || '<p class="ibu-catatan">Jadwal sholat belum terbaca.</p>'}`)}
      <button type="button" class="ibu-tanya">Tanya Li-Fi tentang Raka</button>`;
    isi.querySelectorAll('.ibu-kotak-kepala').forEach((b) => b.addEventListener('click', () => {
      const buka = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(buka));
      $(b.getAttribute('aria-controls')).hidden = !buka;
    }));
    isi.querySelector('.ibu-tanya').addEventListener('click', () => { tutupDasbor(); setTimeout(() => $('chat-input').focus(), 320); });
  } catch (err) {
    isi.innerHTML = `<p class="ibu-kalimat">${escapeHtml(err.message || 'Kabar belum bisa dimuat. Coba lagi sebentar.')}</p>`;
  }
}

function bukaPrivasi() {
  bukaLembar($('privasi-modal'));
  $('btn-setuju-privasi').focus();
}
async function setujuPrivasi() {
  const b = $('btn-setuju-privasi');
  b.disabled = true;
  try {
    const res = await api('/api/teman/setuju', { method: 'POST', body: '{}' });
    if (!res.ok) throw new Error('Gagal menyimpan persetujuan.');
    tutupLembar($('privasi-modal'));
  } catch (err) { toast(err.message); } finally { b.disabled = false; }
}
// Dasbor Ibu Pasangan: jadwal + tugas Raka hari ini, sholat, dan dua kartu uang terkunci
// (angka uang tidak pernah dikirim server; yang tampil hanya pesan terkunci)
async function isiDasborIbuPasangan() {
  const el = $('dasbor-ibu-pasangan');
  const isi = el.querySelector('.ibu-isi');
  try {
    const d = await apiJson('/api/ibu-pasangan');
    const jam = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).replace(':', '.');
    $('dasbor-ucapan').textContent = `Kabar Raka · diperbarui ${jam}`;
    const baris = (kiri, kanan) => `<div class="ibu-baris"><span>${escapeHtml(kiri)}</span><b>${escapeHtml(kanan)}</b></div>`;
    const kotak = (id, ikon, judul, utama, ket, rincian) => `
      <section class="ibu-kotak">
        <button type="button" class="ibu-kotak-kepala" aria-expanded="false" aria-controls="ibu-rinci-${id}">
          <span class="ibu-ikon" aria-hidden="true">${ikon}</span>
          <span class="ibu-teks"><small>${judul}</small><strong>${escapeHtml(utama)}</strong>${ket ? `<em>${escapeHtml(ket)}</em>` : ''}</span>
          <svg class="ibu-panah" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <div id="ibu-rinci-${id}" class="ibu-rinci" hidden>${rincian}</div>
      </section>`;
    const IKON_UANG = '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12.5h2"/><path d="M6 6l9-3 1 3"/></svg>';
    const IKON_HARI = '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>';
    const IKON_SHOLAT = '<svg viewBox="0 0 24 24"><path d="M12 3v18M5 8l7-5 7 5M7 21h10"/></svg>';
    const kunci = d.uang && d.uang.pesan ? d.uang.pesan : 'maaf yaa, hanya bos yang bisa membuka';
    const jadwal = d.jadwal_hari_ini || [];
    const tugas = (d.tugas && d.tugas.daftar) || [];
    const sholat = d.sholat;
    isi.innerHTML = `
      <p class="ibu-kalimat">Kabar Raka hari ini. Uangnya tidak bisa dibuka dari akun ini.</p>
      ${kotak('saldo', IKON_UANG, 'Saldo', kunci, '',
        '<p class="ibu-catatan">Saldo Raka hanya bisa dibuka Raka sendiri.</p>')}
      ${kotak('uang-hari', IKON_UANG, 'Pengeluaran hari ini', kunci, '',
        '<p class="ibu-catatan">Pengeluaran Raka hanya bisa dibuka Raka sendiri.</p>')}
      ${kotak('hari', IKON_HARI, 'Hari ini', jadwal.length ? jadwal[0].judul : 'Tidak ada jadwal', jadwal.length > 1 ? `${jadwal.length - 1} kegiatan lagi` : '',
        `${jadwal.map((j) => baris(j.judul, `${j.mulai || ''}${j.selesai ? '–' + j.selesai : ''}`.replace(/:/g, '.'))).join('') || '<p class="ibu-catatan">Tidak ada jadwal tercatat.</p>'}
         ${tugas.map((t) => baris('Tugas: ' + t.nama, t.sisa <= 0 ? 'hari ini' : t.sisa + ' hari lagi')).join('')}`)}
      ${kotak('sholat', IKON_SHOLAT, 'Sholat', sholat ? `${sholat.nama} ${String(sholat.jam || '').replace(':', '.')}` : 'Belum terbaca', sholat && sholat.menit_lagi != null ? `${sholat.menit_lagi} menit lagi` : '',
        `${(d.sholat_hari || []).map((s) => baris(s.nama, String(s.jam || '').replace(':', '.'))).join('') || '<p class="ibu-catatan">Jadwal sholat belum terbaca.</p>'}`)}
      <button type="button" class="ibu-tanya">Tanya Li-Fi tentang Raka</button>`;
    isi.querySelectorAll('.ibu-kotak-kepala').forEach((b) => b.addEventListener('click', () => {
      const buka = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(buka));
      $(b.getAttribute('aria-controls')).hidden = !buka;
    }));
    isi.querySelector('.ibu-tanya').addEventListener('click', () => { tutupDasbor(); setTimeout(() => $('chat-input').focus(), 320); });
  } catch (err) {
    isi.innerHTML = `<p class="ibu-kalimat">${escapeHtml(err.message || 'Kabar belum bisa dimuat. Coba lagi sebentar.')}</p>`;
  }
}

function bukaPrivasi() {
  bukaLembar($('privasi-modal'));
  $('btn-setuju-privasi').focus();
}
async function setujuPrivasi() {
  const b = $('btn-setuju-privasi');
  b.disabled = true;
  try {
    const res = await api('/api/teman/setuju', { method: 'POST', body: '{}' });
    if (!res.ok) throw new Error('Gagal menyimpan persetujuan.');
    tutupLembar($('privasi-modal'));
  } catch (err) { toast(err.message); } finally { b.disabled = false; }
}
async function setujuPasangan() {
  const b = $('btn-setuju-pasangan');
  b.disabled = true;
  try {
    await apiJson('/api/pasangan/setuju', { method: 'POST', body: '{}' });
    tutupLembar($('privasi-pasangan-modal'));
  } catch (err) { toast(err.message); } finally { b.disabled = false; }
}

async function setujuIbuPasangan() {
  const b = $('btn-setuju-ibu-pasangan');
  b.disabled = true;
  try {
    await apiJson('/api/ibu-pasangan/setuju', { method: 'POST', body: '{}' });
    tutupLembar($('privasi-ibu-pasangan-modal'));
  } catch (err) { toast(err.message); } finally { b.disabled = false; }
}

const jamTgl = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d) ? String(iso) : d.toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
};

// Kabar untuk Ibu di panel kanan: paragraf kabar, tiga kotak status (ketuk = rincian), langkah, tombol tanya
// Rincian Uang untuk Ibu: transaksi hari ini, lalu tiap kategori bisa dibuka untuk melihat transaksinya bulan ini
function rincianUangIbu(u, trx, baris) {
  const tgl = (t) => new Date(t + 'T00:00:00+07:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' });
  const item = (t, denganTanggal) => baris(`${denganTanggal ? tgl(t.tanggal) + ' · ' : ''}${t.nama || 'Tanpa nama'} · ${t.akun || '-'}${t.jenis !== 'Pengeluaran' ? ' (' + t.jenis.toLowerCase() + ')' : ''}`, rupiah(t.jumlah));
  const kelompok = (judul, jumlah, daftar) => `<details class="ibu-kat"><summary>${baris(judul, rupiah(jumlah))}</summary>${daftar.map((t) => item(t, true)).join('') || '<p class="ibu-catatan">Belum ada transaksi.</p>'}</details>`;
  let html = `<p class="ibu-catatan">Terpakai bulan ini ${rupiah(u.terpakai_bulan_ini)}</p>`;
  if (!trx) return html + (u.kategori || []).map((x) => baris(x.kategori, rupiah(x.jumlah))).join('');
  const hariIni = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  const hari = trx.filter((t) => t.tanggal === hariIni);
  html += `<p class="ibu-sub">Hari ini</p>${hari.map((t) => item(t, false)).join('') || '<p class="ibu-catatan">Belum ada transaksi hari ini.</p>'}`;
  html += '<p class="ibu-sub">Bulan ini per kategori · ketuk untuk rincian</p>';
  const keluar = trx.filter((t) => t.jenis === 'Pengeluaran');
  const utama = (u.kategori || []).filter((x) => x.kategori !== 'Lainnya').map((x) => x.kategori);
  html += (u.kategori || []).map((x) => kelompok(x.kategori, x.jumlah,
    x.kategori === 'Lainnya' ? keluar.filter((t) => !utama.includes(t.kategori)) : keluar.filter((t) => t.kategori === x.kategori))).join('');
  const pindah = trx.filter((t) => t.jenis !== 'Pengeluaran');
  if (pindah.length) html += kelompok('Transfer & tabungan', pindah.reduce((a, t) => a + t.jumlah, 0), pindah);
  return html;
}

async function isiKartuIbu(el) {
  const isi = el.querySelector('.ibu-isi');
  try {
    const d = await apiJson('/api/ibu');
    const k = d.kabar || {};
    const jam = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).replace(':', '.');
    $('dasbor-ucapan').textContent = `Kabar ${k.nama || 'Raka'} · diperbarui ${jam}`;
    const baris = (kiri, kanan) => `<div class="ibu-baris"><span>${escapeHtml(kiri)}</span><b>${escapeHtml(kanan)}</b></div>`;
    const kotak = (id, ikon, judul, utama, ket, rincian, status = '') => `
      <section class="ibu-kotak ${status ? 'ibu-' + status : ''}">
        <button type="button" class="ibu-kotak-kepala" aria-expanded="false" aria-controls="ibu-rinci-${id}">
          <span class="ibu-ikon" aria-hidden="true">${ikon}</span>
          <span class="ibu-teks"><small>${judul}</small><strong>${escapeHtml(utama)}</strong>${ket ? `<em>${escapeHtml(ket)}</em>` : ''}</span>
          ${status ? `<span class="ibu-label">${escapeHtml(k.uang.label)}</span>` : ''}
          <svg class="ibu-panah" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <div id="ibu-rinci-${id}" class="ibu-rinci" hidden>${rincian}</div>
      </section>`;
    const p = k.posisi, u = k.uang, h = k.hari_ini || {};
    const IKON_POS = '<svg viewBox="0 0 24 24"><path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11Z"/><circle cx="12" cy="10" r="2.2"/></svg>';
    const IKON_UANG = '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12.5h2"/><path d="M6 6l9-3 1 3"/></svg>';
    const IKON_HARI = '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>';
    isi.innerHTML = `
      <p class="ibu-kalimat">${escapeHtml(k.kalimat || '')}</p>
      ${p ? kotak('posisi', IKON_POS, 'Posisi', p.label, p.lama ? p.sejak + ' · laporan terakhir sudah lama' : p.sejak,
        `${(p.riwayat || []).map((r) => baris(r.teks, r.waktu)).join('')}<p class="ibu-catatan">Dari laporan otomatis iPhone saat keluar atau masuk pondok, kampus, dan rumah. Bukan posisi langsung.</p>`)
        : kotak('posisi', IKON_POS, 'Posisi', 'Belum ada laporan', '', '<p class="ibu-catatan">Posisi muncul setelah iPhone melaporkan keluar atau masuk pondok, kampus, atau rumah.</p>')}
      ${u ? kotak('uang', IKON_UANG, 'Uang', rupiah(u.saldo), u.cukup ? 'Cukup untuk ' + u.cukup : '',
        rincianUangIbu(u, d.transaksi_bulan_ini, baris), u.status)
        : kotak('uang', IKON_UANG, 'Uang', 'Belum terbaca', '', '<p class="ibu-catatan">Coba lagi sebentar.</p>')}
      ${kotak('hari', IKON_HARI, 'Hari ini', h.label || 'Tidak ada jadwal', h.keterangan || '',
        `${(h.jadwal || []).map((j) => baris(j.judul, `${j.mulai || ''}${j.selesai ? '–' + j.selesai : ''}`.replace(/:/g, '.'))).join('') || '<p class="ibu-catatan">Tidak ada jadwal tercatat.</p>'}
         ${(h.tugas || []).map((t) => baris('Tugas: ' + t.tugas, t.sisa_hari <= 0 ? 'hari ini' : t.sisa_hari + ' hari lagi')).join('')}`)}
      ${k.langkah ? `<p class="ibu-langkah">${escapeHtml(k.langkah)}</p>` : ''}
      <button type="button" class="ibu-tanya">Tanya Li-Fi tentang ${escapeHtml(k.nama || 'Raka')}</button>
      ${'Notification' in window && Notification.permission !== 'granted' ? '<button type="button" class="ibu-notif">Aktifkan notifikasi</button>' : ''}`;
    isi.querySelectorAll('.ibu-kotak-kepala').forEach((b) => b.addEventListener('click', () => {
      const buka = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(buka));
      $(b.getAttribute('aria-controls')).hidden = !buka;
    }));
    isi.querySelector('.ibu-tanya').addEventListener('click', () => { tutupDasbor(); setTimeout(() => $('chat-input').focus(), 320); });
    const tb = isi.querySelector('.ibu-notif');
    if (tb) tb.addEventListener('click', async () => { await aktifkanPush(); if (Notification.permission === 'granted') tb.remove(); });
  } catch (err) {
    isi.innerHTML = `<p class="ibu-kalimat">${escapeHtml(err.message || 'Kabar belum bisa dimuat. Coba lagi sebentar.')}</p>`;
  }
}

// Ukuran huruf (Pengaturan, akun Ibu): disimpan di HP ini saja
const UKURAN_HURUF = ['normal', 'besar', 'sangat-besar'];
function terapkanHuruf() {
  let u = 'normal';
  try { u = localStorage.getItem('lifi-huruf') || 'normal'; } catch { /* mode privat */ }
  UKURAN_HURUF.forEach((x) => document.documentElement.classList.toggle('huruf-' + x, x === u));
  document.querySelectorAll('[data-huruf]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.huruf === u)));
}

const CHIPS_TEMAN = [['Jadwalku', 'Apa saja jadwalku minggu ini?'], ['Ide akhir pekan', 'Kasih aku 5 ide kegiatan seru akhir pekan ini.'], ['Cari berita', 'Cari dan rangkum berita penting hari ini.'], ['Bantu belajar', 'Bantu aku belajar sesuatu dengan cara yang mudah; tanya dulu topiknya apa.']];
const CHIPS = [['Bahas agenda', 'Bahas agenda hariku'], ['Bantu tugas', 'Tugas apa yang paling mendesak?'], ['Curhat dulu', 'Aku mau curhat dulu']];

// ------------------------------------------------------------------ maskot & mode karakter
function maskotIstirahat() {
  const jam = new Date().getHours();
  return jam >= 23 || jam < 4 ? 'ngantuk' : 'diam';
}

// Kedip acak saat menganggur (4-7 detik sekali), supaya karakter terasa hidup
function jadwalKedip() {
  clearTimeout(state.timerKedip);
  state.timerKedip = setTimeout(() => {
    if (!document.hidden && state.mascot === 'diam' && !state.mengirim) {
      setMascot('berkedip');
      setTimeout(() => { if (state.mascot === 'berkedip' && !state.timerMascot) setMascot(maskotIstirahat()); }, 220);
    }
    jadwalKedip();
  }, 4000 + Math.random() * 3000);
}

function setMascot(nama, kembaliSetelah) {
  if (!MASCOT_STATES_META[nama]) return;
  state.mascot = nama;
  const slot = $('header-mascot-slot');
  if (slot) {
    const kepala = slot.querySelector('.kepala');
    if (kepala) ubahKepala(kepala, nama); else slot.innerHTML = kepalaHtml(nama, 'header');
  }
  clearTimeout(state.timerMascot);
  state.timerMascot = null;
  if (kembaliSetelah) state.timerMascot = setTimeout(() => { state.timerMascot = null; setMascot(maskotIstirahat()); }, kembaliSetelah);
}

// Mode karakter: Santri di waktu-waktu ibadah, selain itu Skena.
// Jadwal: 5 waktu sholat (10 menit sebelum adzan sampai 30 menit sesudah), malam Rabu & malam Jumat
// (Maghrib sampai 21.00), Jumat 11.00-13.30, Ramadhan dan hari besar sepanjang hari.
const ibadah = { tanggal: '', sholat: null, ramadhan: false, hariBesar: false };

function menitDari(hhmm) {
  const [j, m] = String(hhmm).split('.').map(Number);
  return j * 60 + (m || 0);
}

function tentukanMode(d = new Date()) {
  const kini = d.getHours() * 60 + d.getMinutes();
  const hari = d.getDay();
  if (ibadah.ramadhan || ibadah.hariBesar) return 'santri';
  if (hari === 5 && kini >= 11 * 60 && kini < 13 * 60 + 30) return 'santri';
  const s = ibadah.sholat;
  if (s) {
    for (const nama of ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya']) {
      if (s[nama] && kini >= menitDari(s[nama]) - 10 && kini <= menitDari(s[nama]) + 30) return 'santri';
    }
    if ((hari === 3 || hari === 4) && s.Maghrib && kini >= menitDari(s.Maghrib) - 10 && kini < 21 * 60) return 'santri';
  }
  return 'skena';
}

async function muatIbadah() {
  const tgl = new Date().toDateString();
  if (ibadah.tanggal === tgl) return;
  try {
    const res = await fetch('/api/waktu-ibadah', { credentials: 'same-origin' });
    if (!res.ok) return;
    const d = await res.json();
    ibadah.sholat = d.sholat || null;
    ibadah.ramadhan = !!d.ramadhan;
    ibadah.hariBesar = !!d.hari_besar;
    ibadah.tanggal = tgl;
  } catch { /* tanpa jadwal: hanya aturan Jumat yang jalan */ }
}

function bacaPilihanMode() {
  try { const t = localStorage.getItem('lifi_mode'); return ['skena', 'santri', 'netral'].includes(t) ? t : 'auto'; } catch { return 'auto'; }
}

const URUT_NGOBROL = { auto: 'ngobrol', ngobrol: 'biasa', biasa: 'auto' };
function bacaNgobrol() {
  try { const t = localStorage.getItem('lifi_ngobrol'); return t in URUT_NGOBROL ? t : 'auto'; } catch { return 'auto'; }
}
function tandaiNgobrol() {
  const l = $('ngobrol-label');
  if (l) l.textContent = { auto: 'Otomatis', ngobrol: 'Selalu', biasa: 'Mati' }[bacaNgobrol()];
}

function pilihMode(pilihan) {
  try { localStorage.setItem('lifi_mode', pilihan); } catch { /* abaikan */ }
  terapkanMode(true);
  if (!$('settings-modal').classList.contains('hidden')) poseSetelan('pasang-kacamata', 1800);
}

function terapkanMode(paksa) {
  const pilihan = bacaPilihanMode();
  const baru = pilihan === 'auto' ? tentukanMode() : pilihan;
  if (window.MODE_KARAKTER === baru && !paksa) return;
  window.MODE_KARAKTER = baru;
  document.documentElement.dataset.mode = baru;
  setMascot(state.mascot || maskotIstirahat());
  const hero = document.querySelector('.hero-chat');
  if (hero) hero.replaceWith(buatHero());
  document.querySelectorAll('.kepala[data-ekspresi]').forEach((k) => {
    k.querySelector('img').src = urlPose(MASCOT_STATES_META[k.dataset.ekspresi].pose);
  });
  const g = $('lock-mascot-slot');
  if (g && !$('lock-screen-overlay').classList.contains('hidden')) g.innerHTML = imgPose('interaksi', 'pengaturan-terbalik', 'mascot-img');
  segarkanPose();
  tandaiTombolMode();
  prapemuat();
}

// Pilihan mode ada di dua tempat (Chat baru dan Pengaturan); keduanya dibaca dari satu penyimpanan
function tandaiTombolMode() {
  const pilihan = bacaPilihanMode();
  tandaiNgobrol();
  const gl = $('gaya-label');
  if (gl) gl.textContent = { auto: 'Otomatis', skena: 'Skena', santri: 'Santri', netral: 'Netral' }[pilihan] || 'Otomatis';
  document.querySelectorAll('[data-mode], [data-mode-setelan]').forEach((b) => {
    b.setAttribute('aria-pressed', (b.dataset.mode || b.dataset.modeSetelan) === pilihan ? 'true' : 'false');
  });  const pk = document.getElementById('profil-karakter');
  if (pk) pk.textContent = { auto: 'Otomatis', skena: 'Skena', santri: 'Santri', netral: 'Netral' }[pilihan] || 'Otomatis';
}

// ------------------------------------------------------------------ api
async function api(path, opsi = {}) {
  if (state.teman && !jalurTemanBoleh(path)) return jawabTerbatas(path, opsi);
  if (state.ibu && !jalurIbuBoleh(path)) return jawabTerbatas(path, opsi);
  if (state.pasangan && !jalurPasanganBoleh(path)) return jawabTerbatas(path, opsi);
  if (state.ibuPasangan && !jalurIbuPasanganBoleh(path)) return jawabTerbatas(path, opsi);
  const res = await fetch(path, {
    ...opsi,
    headers: { 'Content-Type': 'application/json', ...(opsi.headers || {}) },
    credentials: 'same-origin',
  });
  if (res.status === 401 && path !== '/api/masuk' && !path.startsWith('/api/passkey/masuk')) {
    tampilkanKunci('Sesi habis. Masuk lagi ya.');
    throw new Error('belum masuk');
  }
  return res;
}

async function apiJson(path, opsi) {
  const res = await api(path, opsi);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.galat || `Gagal (${res.status})`);
  return data;
}

// ------------------------------------------------------------------ kunci
function tampilkanKunci(pesan) {
  window.halamanLifi?.reset();
  dikteChat?.batal();
  sesuaikanChat?.tutup(false, true);
  $('lock-screen-overlay').classList.remove('hidden');
  $('lock-mascot-slot').innerHTML = imgPose('interaksi', 'pengaturan-terbalik', 'mascot-img');
  $('lock-mengintip').src = urlPose('mengintip-v2');
  $('lock-screen-overlay').classList.remove('sedang-ketik');
  $('form-masuk').classList.remove('hidden');
  $('lock-hint').textContent = pesan || 'Masukkan kata sandi untuk membuka Li-Fi.';
  $('passkey-galat').classList.add('hidden');
  // Ada passkey terdaftar + perangkat mendukung: Face ID jadi cara utama, kata sandi cadangan (tanpa membuka keyboard)
  const fokusSandi = () => setTimeout(() => $('input-sandi').focus(), 50);
  if (!window.PublicKeyCredential) return fokusSandi();
  fetch('/api/passkey/ada').then((r) => r.json()).then((d) => {
    $('masuk-passkey').classList.toggle('hidden', !d.ada);
    if (!d.ada) fokusSandi();
  }).catch(fokusSandi);
}

// ------------------------------------------------------------------ passkey (WebAuthn)
const keB64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dariB64u = (s) => {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(t + '='.repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
};
const pesanWebauthn = (err) => (err && err.name === 'NotAllowedError' ? 'Face ID dibatalkan atau waktunya habis.'
  : err && err.name === 'InvalidStateError' ? 'Passkey untuk perangkat ini sudah terdaftar.'
    : (err && err.message) || 'Passkey gagal.');

async function masukPasskey() {
  const btn = $('btn-passkey');
  const galat = $('passkey-galat');
  galat.classList.add('hidden');
  btn.disabled = true;
  try {
    const o = await (await api('/api/passkey/masuk/mulai', { method: 'POST', body: '{}' })).json();
    const kred = await navigator.credentials.get({ publicKey: {
      challenge: dariB64u(o.challenge), rpId: o.rpId, userVerification: o.userVerification, timeout: o.timeout,
    } });
    const r = kred.response;
    const res = await api('/api/passkey/masuk/selesai', { method: 'POST', body: JSON.stringify({
      id: keB64u(kred.rawId), clientDataJSON: keB64u(r.clientDataJSON),
      authenticatorData: keB64u(r.authenticatorData), signature: keB64u(r.signature),
    }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.galat || 'Passkey gagal.');
    bukaKunci();
  } catch (err) {
    galat.textContent = pesanWebauthn(err);
    galat.classList.remove('hidden');
  } finally {
    btn.disabled = false;
  }
}

function namaPerangkat() {
  const ua = navigator.userAgent;
  const jenis = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Macintosh/.test(ua) ? 'Mac' : /Android/.test(ua) ? 'Android' : 'Perangkat';
  return `${jenis} · ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

async function muatPasskey() {
  const ul = $('passkey-daftar');
  if (!window.PublicKeyCredential) {
    $('passkey-status').textContent = 'Perangkat ini belum mendukung passkey.';
    $('btn-passkey-tambah').classList.add('hidden');
    return;
  }
  try {
    const d = await apiJson('/api/passkey');
    ul.innerHTML = d.daftar.length ? d.daftar.map((k) => `<li class="flex items-center justify-between gap-2 garis-atas-putus pt-1.5">
      <div class="min-w-0"><p class="font-bold truncate">🔑 ${escapeHtml(k.nama || 'Passkey')}</p>
      <p class="text-xs" style="color: var(--text-muted);">${k.dipakai ? 'Terakhir dipakai ' + labelHari(k.dipakai) : 'Belum pernah dipakai'}</p></div>
      <button type="button" data-hapus-passkey="${escapeHtml(k.id)}" class="btn-kecil btn-garis-merah" style="flex:none;padding:0 12px">Hapus</button></li>`).join('')
      : '<li class="text-xs" style="color: var(--text-muted);">Belum ada passkey.</li>';
  } catch (err) {
    if (err.message !== 'belum masuk') ul.innerHTML = `<li class="text-xs">${escapeHtml(err.message)}</li>`;
  }
}

async function daftarPasskey() {
  const btn = $('btn-passkey-tambah');
  btn.disabled = true;
  try {
    const o = await apiJson('/api/passkey/daftar/mulai', { method: 'POST', body: '{}' });
    const kred = await navigator.credentials.create({ publicKey: {
      challenge: dariB64u(o.challenge),
      rp: o.rp,
      user: { ...o.user, id: dariB64u(o.user.id) },
      pubKeyCredParams: o.pubKeyCredParams,
      authenticatorSelection: o.authenticatorSelection,
      attestation: o.attestation,
      timeout: o.timeout,
      excludeCredentials: o.excludeCredentials.map((k) => ({ type: 'public-key', id: dariB64u(k.id) })),
    } });
    await apiJson('/api/passkey/daftar/selesai', { method: 'POST', body: JSON.stringify({
      id: keB64u(kred.rawId), nama: namaPerangkat(),
      clientDataJSON: keB64u(kred.response.clientDataJSON), attestationObject: keB64u(kred.response.attestationObject),
    }) });
    toast('Passkey tersimpan. Berikutnya cukup Face ID 🔑');
    muatPasskey();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(pesanWebauthn(err));
  } finally {
    btn.disabled = false;
  }
}

// Hapus pakai ketuk dua kali (tanpa dialog bawaan browser)
async function hapusPasskey(e) {
  const b = e.target.closest('[data-hapus-passkey]');
  if (!b) return;
  if (!b.dataset.yakin) {
    b.dataset.yakin = '1';
    b.textContent = 'Yakin?';
    setTimeout(() => { if (b.isConnected) { b.dataset.yakin = ''; b.textContent = 'Hapus'; } }, 3000);
    return;
  }
  try {
    await apiJson(`/api/passkey/${b.dataset.hapusPasskey}`, { method: 'DELETE' });
    toast('Passkey dihapus. Hapus juga dari Pengaturan iPhone → Kata Sandi kalau tidak dipakai lagi.');
    muatPasskey();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}

function bukaKunci(ibu = false, teman = null, pasangan = null, ibuPasangan = null) {
  $('lock-screen-overlay').classList.add('hidden');
  $('input-sandi').value = '';
  setMascot('senang', 1600);
  if (ibu) { terapkanIbu(); if (!state.pratinjau) sinkronPush(); return; }
  if (teman) { terapkanTeman(teman); if (!state.pratinjau) sinkronPush(); return; }
  if (pasangan) { terapkanPasangan(pasangan); return; } // tanpa push: tidak ada notifikasi untuk pasangan
  if (ibuPasangan) { terapkanIbuPasangan(ibuPasangan); return; } // tanpa push: tidak ada notifikasi untuk Ibu Pasangan
  // Siapkan data Notion sejak awal supaya pesan pertama tidak menunggu
  api('/api/hangat', { method: 'POST', body: '{}' }).catch(() => {});
  muatMemori().catch(() => {});
  muatNotif().catch(() => {});
  muatIbadah().then(terapkanMode);
  sinkronPush();
  // Dibuka dari notifikasi (aplikasi sebelumnya tertutup)
  const kunciBahas = new URLSearchParams(location.search).get('bahas');
  if (kunciBahas) { history.replaceState(null, '', '/'); bukaBahasUI(kunciBahas); }
  const idNotif = new URLSearchParams(location.search).get('notif');
  if (idNotif !== null) {
    history.replaceState(null, '', '/');
    bukaNotif(idNotif);
  }
}

async function masuk(e) {
  e.preventDefault();
  const btn = $('btn-masuk');
  const galat = $('masuk-galat');
  galat.classList.add('hidden');
  btn.disabled = true;
  btn.textContent = 'Mengecek…';
  try {
    const res = await api('/api/masuk', { method: 'POST', body: JSON.stringify({ sandi: $('input-sandi').value }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.galat || 'Gagal masuk.');
    if (data.ibu) { state.setujuIbu = (await apiJson('/api/sesi')).setuju; bukaKunci(true); }
    else if (data.teman) bukaKunci(false, await apiJson('/api/sesi'));
    else if (data.pasangan) bukaKunci(false, null, await apiJson('/api/sesi'));
    else if (data.ibu_pasangan) bukaKunci(false, null, null, await apiJson('/api/sesi'));
    else bukaKunci();
  } catch (err) {
    galat.textContent = err.message;
    galat.classList.remove('hidden');
    $('input-sandi').select();
    const slotKunci = $('lock-mascot-slot');
    slotKunci.innerHTML = getPapanSvg('khawatir');
    setTimeout(() => { if (slotKunci.isConnected) slotKunci.innerHTML = imgPose('interaksi', 'pengaturan-terbalik', 'mascot-img'); }, 2200);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Buka';
  }
}

function keluarAkunTerbatasUI() {
  if (!state.teman && !state.ibu && !state.pasangan && !state.ibuPasangan) return;
  location.reload(); // paling bersih: kembali ke keadaan awal tanpa sisa tampilan akun terbatas
}

async function keluar() {
  ++muatAgentUrutan;
  window.rumahLifi.bersih();
  $('agent-info').replaceChildren();
  tutupAgent();
  try { await api('/api/keluar', { method: 'POST', body: '{}' }); } catch { /* tetap kunci */ }
  tutupPengaturan();
  keluarAkunTerbatasUI();
  obrolanBaru();
  tampilkanKunci('Li-Fi sudah dikunci. Sampai jumpa!');
}

// ------------------------------------------------------------------ markdown ringan (aman)
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[m]);
}

function inline(s) {
  return s
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="underline font-bold">$1</a>')
    .replace(/`([^`]+)`/g, '<code class="px-1 bg-black/10 rounded">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,!?]|$)/g, '$1<em>$2</em>');
}

function renderMd(teks) {
  const baris = escapeHtml(teks).split('\n');
  const out = [];
  let daftar = null;
  let kode = null;
  const tutupDaftar = () => { if (daftar) { out.push(`</${daftar}>`); daftar = null; } };
  const selTabel = (b) => b.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((x) => x.trim());
  const garisTabel = (b) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(b);
  for (let i = 0; i < baris.length; i++) {
    const b = baris[i];
    // tabel markdown: baris "| a | b |" diikuti garis "|---|---|"
    if (kode === null && b.includes('|') && i + 1 < baris.length && garisTabel(baris[i + 1])) {
      tutupDaftar();
      const kepala = selTabel(b);
      const isi = [];
      i += 2;
      while (i < baris.length && baris[i].includes('|') && baris[i].trim()) { isi.push(selTabel(baris[i])); i++; }
      i--;
      const kolom = kepala.length;
      const sel = (r) => Array.from({ length: kolom }, (_, k) => r[k] ?? '');
      out.push(`<div class="tabel-md"><table><thead><tr>${kepala.map((x) => `<th>${inline(x)}</th>`).join('')}</tr></thead><tbody>${
        isi.map((r) => `<tr>${sel(r).map((x) => `<td>${inline(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (b.trim().startsWith('```')) {
      if (kode === null) { tutupDaftar(); kode = []; } else { out.push(`<pre class="my-2 p-2 bg-black/10 rounded text-xs overflow-x-auto"><code>${kode.join('\n')}</code></pre>`); kode = null; }
      continue;
    }
    if (kode !== null) { kode.push(b); continue; }
    const ul = b.match(/^\s*[-*•]\s+(.*)$/);
    const ol = b.match(/^\s*\d+[.)]\s+(.*)$/);
    const h = b.match(/^\s*#{1,6}\s+(.*)$/);
    if (ul || ol) {
      const jenis = ul ? 'ul' : 'ol';
      if (daftar !== jenis) { tutupDaftar(); out.push(jenis === 'ul' ? '<ul class="daftar-md list-disc pl-5">' : '<ol class="daftar-md list-decimal pl-5">'); daftar = jenis; }
      out.push(`<li>${inline((ul || ol)[1])}</li>`);
      continue;
    }
    tutupDaftar();
    if (h) out.push(`<p class="judul-md">${inline(h[1])}</p>`);
    else if (b.trim()) out.push(`<p class="mt-1.5 first:mt-0">${inline(b)}</p>`);
  }
  if (kode !== null) out.push(`<pre class="my-2 p-2 bg-black/10 rounded text-xs overflow-x-auto"><code>${kode.join('\n')}</code></pre>`);
  tutupDaftar();
  return out.join('');
}

// ------------------------------------------------------------------ chat
function jamPendek(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
}

function gelembungUser(teks, waktu, gambar) {
  const el = document.createElement('div');
  el.className = 'pesan-user';
  el.innerHTML = `
    <div class="bubble-user">
      ${gambar ? `<img src="${gambar}" alt="Gambar yang dikirim" class="mb-2 max-h-48 rounded-lg">` : ''}
      <p class="whitespace-pre-wrap break-words">${escapeHtml(teks)}</p>
    </div>`;
  return el;
}

function lencanaSkill(daftar) {
  if (!daftar || !daftar.length) return '';
  return '<div class="lifi-skill mt-2.5 pt-2 flex flex-wrap gap-1.5" style="border-top: 1px dashed var(--garis);" aria-label="Skill yang dipakai">'
    + daftar.map((x) => `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full" style="background: var(--kuning); color: #0E0E0E;">⚡ ${escapeHtml(x)}</span>`).join('') + '</div>';
}

// Jejak alat baca yang benar-benar dipakai Li-Fi di jawaban ini (mis. "📅 kalender dicek")
function lencanaAlat(daftar) {
  if (!daftar || !daftar.length) return '';
  return '<div class="lifi-alat" aria-label="Yang dicek Li-Fi">' + daftar.map((x) => `<span>${escapeHtml(x)}</span>`).join('') + '</div>';
}

function gelembungLifi(teks, label, skill, alat) {
  const el = document.createElement('div');
  el.className = 'pesan-lifi';
  el.innerHTML = `
    <div class="balasan-lifi">
      <div class="lifi-isi break-words"></div>
      <div class="lifi-skill-wadah">${lencanaSkill(skill)}</div>
      <div class="lifi-alat-wadah">${lencanaAlat(alat)}</div>
      <div class="lifi-label stempel-jam">${escapeHtml(label || '')}</div>
    </div>`;
  el.querySelector('.lifi-isi').innerHTML = renderMd(teks);
  return el;
}

function sapaanHari(d = new Date()) {
  const jam = d.getHours();
  return jam < 4 ? 'Masih melek' : jam < 11 ? 'Pagi' : jam < 15 ? 'Siang' : jam < 18 ? 'Sore' : 'Malam';
}

// Latar hero: dinding bata, lampu gantung, tanaman, poster, meja. Karakter ditumpuk di atasnya.
// Hero Chat baru mengikuti jam: pose aktivitas berganti sendiri (tidur 23.00-04.00) tanpa reload
const namaSapa = () => (state.ibu ? 'Ibu' : state.ibuPasangan ? 'Ibu Dinda' : state.pasangan ? 'kekasih bos' : state.teman ? state.namaTeman : 'raka');

function segarkanHero() {
  const kotak = document.querySelector('.hero-gambar-kotak');
  if (!kotak) return;
  const b = bagianHari(new Date().getHours());
  silangPose(kotak, 'aktivitas', b, 'hero-maskot');
  const h1 = document.querySelector('.hero-salam h1');
  if (h1) h1.textContent = `${sapaanHari(new Date())}, ${namaSapa()}.`;
}

function buatHero() {
  const d = new Date();
  const el = document.createElement('div');
  el.className = 'hero-chat';
  el.innerHTML = `
    <div class="hero-gambar-kotak">${imgPose('aktivitas', bagianHari(d.getHours()), 'hero-maskot')}</div>
    <div class="hero-salam">
      <h1>${sapaanHari(d)}, ${namaSapa()}.</h1>
      <p>${state.ibu ? 'Mau tahu kabar Raka? Tanyakan saja.' : state.ibuPasangan ? 'Mau ngobrol apa hari ini?' : state.pasangan ? 'Mau ngobrol apa hari ini?' : state.teman ? 'Mau ngobrol apa hari ini?' : 'Mau beresin apa dulu?'}</p>
    </div>`;
  return el;
}

function sambutan() {
  const box = $('chat-messages');
  box.innerHTML = '';
  box.appendChild(buatHero());
}

function gulirBawah() {
  const box = $('chat-messages');
  box.scrollTop = box.scrollHeight;
}

function obrolanBaru() {
  window.halamanLifi?.pilih('chat');
  state.obrolanId = '';
  state.folderBaru = '';
  lupakanFoto();
  state.memoriDipakai = [];
  perbaruiLencanaMemori();
  sambutan();
  tampilkanChips(true);
  setMascot(maskotIstirahat());
}

async function kirim(teks) {
  if (dikteChat?.berjalan) { dikteChat.berhenti(); return; }
  teks = (teks || '').trim();
  const foto = state.foto;
  if ((!teks && !foto) || state.mengirim) return;
  state.mengirim = true;
  tampilkanChips(false);
  $('btn-kirim').disabled = true;
  const input = $('chat-input');
  input.value = '';
  ukurTextarea();
  hapusFoto();

  const box = $('chat-messages');
  const hero = box.querySelector('.hero-chat');
  if (hero) {
    hero.remove();
    const pb = document.createElement('div');
    pb.className = 'pembatas-hari';
    pb.textContent = 'Hari ini';
    box.appendChild(pb);
  }
  box.appendChild(gelembungUser((foto ? (foto.media_type === 'application/pdf' ? '📄 ' + (foto.nama || '') + ' · ' : '📷 ') : '') + (teks || (foto && foto.media_type === 'application/pdf' ? 'Tolong baca dokumen ini.' : 'Tolong baca gambar ini.')), Date.now(), foto && foto.pratinjau));
  const balasan = gelembungLifi('', 'mikir dulu');
  box.appendChild(balasan);
  setMascot('berpikir');

  const isiEl = balasan.querySelector('.lifi-isi');
  const labelEl = balasan.querySelector('.lifi-label');
  const tunggu = (teksTunggu) => '<div class="flex items-center gap-3 py-1"><span class="titik-tunggu" aria-hidden="true"><i></i><i></i><i></i></span><span class="tunggu-teks text-xs" style="color: var(--text-muted);">' + escapeHtml(teksTunggu) + '</span></div>';
  isiEl.innerHTML = tunggu(TEKS_TUNGGU[0]);
  let urutTunggu = 0;
  clearInterval(state.timerTunggu);
  state.timerTunggu = setInterval(() => {
    urutTunggu = Math.min(urutTunggu + 1, TEKS_TUNGGU.length - 1);
    const t = isiEl.querySelector('.tunggu-teks');
    if (t) t.textContent = TEKS_TUNGGU[urutTunggu];
  }, 1600);
  gulirBawah();
  let terkumpul = '';
  let jadwal = 0;
  let mencari = '';
  const sumber = new Map();
  const skillDipakai = [];
  const alatDipakai = [];
  const wadahStruk = document.createElement('div');
  wadahStruk.className = 'space-y-4';
  box.appendChild(wadahStruk);
  const gambar = () => {
    jadwal = 0;
    isiEl.innerHTML = (terkumpul ? renderMd(terkumpul) : '') + (mencari ? tunggu('🔎 lagi nyari: ' + mencari) : (!terkumpul ? tunggu(TEKS_TUNGGU[urutTunggu]) : ''))
      + (sumber.size ? '<div class="mt-2 pt-2 border-t border-dashed border-neutral-400 text-xs font-receipt"><div class="font-bold uppercase">Sumber</div>'
        + [...sumber].map(([url, judul]) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="block underline truncate">${escapeHtml(judul)}</a>`).join('') + '</div>' : '');
    gulirBawah();
  };
  const jadwalkan = () => { if (!jadwal) jadwal = requestAnimationFrame(gambar); };

  try {
    const body = { pesan: teks, obrolan_id: state.obrolanId, gaya: ['santri', 'netral'].includes(window.MODE_KARAKTER) ? window.MODE_KARAKTER : 'skena' };
    if (!state.obrolanId && state.folderBaru) body.folder_id = state.folderBaru;
    body.mode = bacaNgobrol();
    if (state.obrolanId && state.modeTerakhir && state.modeTerakhir.id === state.obrolanId) body.mode_sebelumnya = state.modeTerakhir.mode;
    const ingat = state.fotoIngat;
    if (foto) body.gambar = { media_type: foto.media_type, data: foto.data };
    else if (ingat && ingat.obrolanId === state.obrolanId && ingat.sisa > 0) {
      // Foto terakhir dilampirkan lagi supaya pertanyaan lanjutan tetap "melihat" fotonya
      body.gambar = { media_type: ingat.media_type, data: ingat.data };
      body.gambar_lama = true;
      ingat.sisa -= 1;
    }
    const res = await api('/api/chat', { method: 'POST', body: JSON.stringify(body) });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.setuju && state.teman) bukaPrivasi();
      throw new Error(data.galat || `Gagal (${res.status})`);
    }
    state.obrolanId = res.headers.get('X-Obrolan-Id') || state.obrolanId;
    if (foto && foto.media_type !== 'application/pdf') state.fotoIngat = { media_type: foto.media_type, data: foto.data, obrolanId: state.obrolanId, sisa: 6 };
    perbaruiFotoIngat();
    const modeBalasan = res.headers.get('X-Mode') || 'biasa';
    state.modeTerakhir = { id: state.obrolanId, mode: modeBalasan };
    if (modeBalasan === 'ngobrol') { // penanda supaya terlihat Li-Fi sedang di mode ngobrol (koreksi lewat menu +)
      const p = document.createElement('div'); p.className = 'penanda-ngobrol'; p.textContent = '💬 mode ngobrol';
      isiEl.parentNode.insertBefore(p, isiEl);
    }
    state.memoriDipakai = (res.headers.get('X-Memori-Ids') || '').split(',').filter(Boolean);
    perbaruiLencanaMemori();
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let sisa = '';
    let pertama = true;
    const proses = (baris) => {
      if (!baris.trim()) return;
      let ev;
      try { ev = JSON.parse(baris); } catch { return; }
      if (ev.t === 'teks') {
        terkumpul += ev.v;
        mencari = '';
        if (pertama) { pertama = false; clearInterval(state.timerTunggu); setMascot('menjawab'); labelEl.textContent = 'ngetik…'; }
      } else if (ev.t === 'cari') {
        mencari = ev.v || '…';
        setMascot('berpikir');
        labelEl.textContent = 'nyari di internet';
      } else if (ev.t === 'sumber') {
        ev.v.forEach((x) => sumber.set(x.url, x.judul));
      } else if (ev.t === 'baca') {
        if (!alatDipakai.includes(ev.v)) alatDipakai.push(ev.v);
        balasan.querySelector('.lifi-alat-wadah').innerHTML = lencanaAlat(alatDipakai);
      } else if (ev.t === 'skill') {
        ev.v.forEach((x) => { if (!skillDipakai.includes(x)) skillDipakai.push(x); });
        balasan.querySelector('.lifi-skill-wadah').innerHTML = lencanaSkill(skillDipakai);
        labelEl.textContent = 'pakai jurus ⚡';
      } else if (ev.t === 'jadwal') {
        wadahStruk.appendChild(kartuJadwalChat(ev.v));
      } else if (ev.t === 'ajakan') {
        wadahStruk.appendChild(kartuAjakanChat(ev.v));
      } else if (ev.t === 'struk') {
        wadahStruk.appendChild(kartuStruk(ev.v));
        setMascot('menjawab');
      }
      jadwalkan();
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      sisa += dec.decode(value, { stream: true });
      let i;
      while ((i = sisa.indexOf('\n')) >= 0) { proses(sisa.slice(0, i)); sisa = sisa.slice(i + 1); }
    }
    proses(sisa + dec.decode());
    mencari = '';
    if (jadwal) cancelAnimationFrame(jadwal);
    if (!terkumpul && wadahStruk.children.length) terkumpul = 'Struknya sudah aku siapkan, cek ya 👇';
    gambar();
    labelEl.textContent = jamPendek(Date.now());
    if (terkumpul.startsWith('⚠️')) { setMascot('khawatir', 3500); }
    else {
      setMascot('senang', 2600);
      // Li-Fi memeriksa hal yang layak diingat di belakang layar; cek hasilnya sebentar lagi
      if (!state.teman && !state.ibu && !state.pasangan && !state.ibuPasangan) { setTimeout(cekUsulanBaru, 3500); setTimeout(cekUsulanBaru, 9000); }
    }
  } catch (err) {
    if (err.message !== 'belum masuk') {
      const putus = err.message === 'Failed to fetch';
      isiEl.innerHTML = renderMd('⚠️ ' + (putus ? 'Pesan belum terkirim. Koneksi terputus, cek internet lalu kirim ulang.' : err.message));
      isiEl.closest('.torn-paper, .bubble-lifi, div')?.classList.add('bubble-gagal');
      labelEl.textContent = putus ? 'belum terkirim' : 'gagal';
      setMascot('khawatir', 3500);
    } else {
      balasan.remove();
    }
  } finally {
    clearInterval(state.timerTunggu);
    state.mengirim = false;
    $('btn-kirim').disabled = false;
    ukurTextarea();
  }
}

// ------------------------------------------------------------------ foto nota
async function pilihDokumen(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (file.type !== 'application/pdf') { toast('Baru PDF yang bisa dibaca.'); return; }
  if (file.size > 3.5 * 1024 * 1024) { toast('PDF terlalu besar (maks 3,5 MB).'); return; }
  const data = await new Promise((ok, gagal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = gagal; r.readAsDataURL(file); }).catch(() => null);
  if (!data) { toast('PDF tidak bisa dibaca.'); return; }
  state.foto = { media_type: 'application/pdf', data, pratinjau: '', nama: file.name };
  $('foto-pratinjau-img').removeAttribute('src');
  $('foto-pratinjau-img').classList.add('hidden');
  $('foto-pratinjau-teks').textContent = file.name;
  $('foto-pratinjau').classList.remove('hidden');
  $('foto-ingat').classList.add('hidden');
  $('chat-input').placeholder = 'Mau diapakan dokumennya? (opsional)…';
  ukurTextarea();
}

async function pilihFoto(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const bmp = await createImageBitmap(file);
    const skala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const kanvas = document.createElement('canvas');
    kanvas.width = Math.round(bmp.width * skala);
    kanvas.height = Math.round(bmp.height * skala);
    kanvas.getContext('2d').drawImage(bmp, 0, 0, kanvas.width, kanvas.height);
    const url = kanvas.toDataURL('image/jpeg', 0.82);
    state.foto = { media_type: 'image/jpeg', data: url.split(',')[1], pratinjau: url };
    $('foto-pratinjau-img').src = url;
    $('foto-pratinjau-img').classList.remove('hidden');
    $('foto-pratinjau-teks').textContent = 'Gambar siap dikirim';
    $('foto-pratinjau').classList.remove('hidden');
    $('foto-ingat').classList.add('hidden');
    $('chat-input').placeholder = 'Keterangan (opsional)…';
    ukurTextarea();
  } catch {
    toast('Gambar tidak bisa dibaca. Coba gambar lain.');
  }
}

// Penanda kecil di atas kolom ketik: foto terakhir masih diingat untuk pertanyaan lanjutan
function perbaruiFotoIngat() {
  const f = state.fotoIngat;
  const aktif = !!(f && f.sisa > 0 && f.obrolanId === state.obrolanId && !state.foto);
  $('foto-ingat').classList.toggle('hidden', !aktif);
  if (aktif) $('foto-ingat-teks').textContent = `📷 Li-Fi masih ingat foto tadi (${f.sisa} pesan lagi)`;
}

function lupakanFoto() {
  state.fotoIngat = null;
  perbaruiFotoIngat();
}

function hapusFoto() {
  state.foto = null;
  $('foto-pratinjau').classList.add('hidden');
  $('foto-pratinjau-img').removeAttribute('src');
  $('chat-input').placeholder = state.ibu ? 'Tanyakan kabar Raka…' : 'Tulis ke Li-Fi…';
  ukurTextarea();
}

// ------------------------------------------------------------------ struk aksi (tahap 5)
const P = {
  keluar: ['Makanan & Minuman', 'Transportasi', 'Belanja', 'Pengeluaran Lainnya'],
  masuk: ['Bisyarah', 'Sangu', 'Pemasukan Lainnya'],
  akun: ['Bank BRI', 'Dana', 'Gopay', 'Cash'],
  matkul: ['Rekayasa Perangkat Lunak', 'Basis Data', 'Pemrograman Berorientasi Objek', 'Sistem Informasi Manajemen', 'Analisis dan Perancangan Sistem'],
  kategoriTugas: ['Kuliah', 'Pondok', 'Freelance', 'Pribadi', 'Lainnya'],
  jenisTugas: ['Individu', 'Kelompok', 'Kuis', 'UTS', 'UAS', 'Praktikum'],
  prioritas: ['Wajib', 'Penting', 'Bisa Ditunda'],
  jenisTagihan: ['Listrik / Air', 'Internet / Pulsa', 'Kos / Sewa', 'Cicilan', 'Langganan', 'Kuliah', 'Lainnya'],
  berulang: ['Sekali Saja', 'Tiap Bulan', 'Tiap Tahun'],
};
// Struk aksi: kartu kaca ringkas (rancangan E v2, Putaran 71). Ikon = nama di IKON_STRUK (ikon garis, gaya .ikon-baris Profil).
// hapus: struk merah; kirim: struk yang mengirim (ajakan ke teman, usulan ke GitHub), bukan mencatat.
const STRUK = {
  catat_transaksi: { judul: 'Catat uang', ikon: 'uang', isian: [
    ['nama', 'Item', 'teks'], ['jumlah', 'Nominal', 'uang'], ['akun', 'Sumber', 'pilih', () => P.akun],
    ['kategori', 'Kategori', 'pilih', (d) => (d.jenis === 'Pemasukan' ? P.masuk : P.keluar)],
    ['jenis', 'Jenis', 'pilih', () => ['Pengeluaran', 'Pemasukan']], ['tanggal', 'Tanggal', 'tanggal']] },
  tambah_tugas: { judul: 'Tugas baru', ikon: 'tugas', isian: [
    ['nama', 'Tugas', 'teks'], ['kategori', 'Kategori', 'pilih', () => P.kategoriTugas], ['matkul', 'Matkul', 'pilih', () => ['', ...P.matkul]], ['jenis', 'Jenis', 'pilih', () => ['', ...P.jenisTugas]],
    ['deadline', 'Deadline', 'tanggal'], ['prioritas', 'Prioritas', 'pilih', () => P.prioritas], ['catatan', 'Catatan', 'teks']] },
  selesaikan_tugas: { judul: 'Tandai tugas selesai', ikon: 'tugas', isian: [['nama', 'Tugas', 'label']] },
  tambah_tagihan: { judul: 'Tagihan baru', ikon: 'tagihan', isian: [
    ['nama', 'Tagihan', 'teks'], ['jumlah', 'Jumlah', 'uang'], ['jatuh_tempo', 'Jatuh tempo', 'tanggal'],
    ['jenis', 'Jenis', 'pilih', () => P.jenisTagihan], ['berulang', 'Berulang', 'pilih', () => P.berulang]] },
  lunasi_tagihan: { judul: 'Tandai tagihan lunas', ikon: 'tagihan', isian: [
    ['nama', 'Tagihan', 'label'], ['jumlah', 'Jumlah', 'uang-label'], ['akun', 'Dibayar dari', 'pilih', () => ['', ...P.akun]]] },
  buat_acara: { judul: 'Acara kalender', ikon: 'kalender', isian: [
    ['judul', 'Judul', 'teks'], ['tanggal', 'Tanggal', 'tanggal'], ['jam_mulai', 'Mulai', 'jam'], ['jam_selesai', 'Selesai', 'jam'],
    ['lokasi', 'Lokasi', 'teks'], ['catatan', 'Catatan', 'teks']] },
  ubah_tugas: { judul: 'Ubah tugas', ikon: 'ubah', ubahData: true },
  ubah_tagihan: { judul: 'Ubah tagihan', ikon: 'ubah', ubahData: true },
  ubah_transaksi: { judul: 'Ubah transaksi', ikon: 'ubah', ubahData: true },
  ubah_acara: { judul: 'Ubah jadwal', ikon: 'kalender', ubahData: true },
  tambah_data_diri: { judul: 'Data diri', ikon: 'orang', isian: [['tempat', 'Halaman', 'label'], ['bagian', 'Bagian', 'label'], ['isi', 'Isi', 'teks']] },
  tambah_baris_notion: { judul: 'Tambah ke Notion', ikon: 'notion', ubahData: true },
  ubah_baris_notion: { judul: 'Ubah data Notion', ikon: 'ubah', ubahData: true },
  ubah_isi_halaman: { judul: 'Ubah isi halaman', ikon: 'ubah', ubahData: true },
  hapus_data_notion: { judul: 'Hapus data', ikon: 'sampah', ubahData: true, hapus: true },
  buat_pengingat: { judul: 'Pengingat', ikon: 'lonceng', isian: [
    ['judul', 'Judul', 'teks'], ['pesan', 'Pesan', 'teks'], ['tanggal', 'Tanggal', 'tanggal'], ['jam', 'Jam', 'jam'],
    ['ulang', 'Ulang', 'pilih', () => ['sekali', 'harian', 'mingguan']], ['hari', 'Hari (mingguan)', 'teks']] },
  ubah_jadwal_lifi: { judul: 'Ubah jadwal Li-Fi', ikon: 'atur', ubahData: true },
  ajak_teman: { judul: 'Ajak nongkrong', ikon: 'teman', kirim: true, isian: [
    ['untuk', 'Untuk', 'label'], ['judul', 'Acara', 'teks'], ['tanggal', 'Tanggal', 'tanggal'], ['jam_mulai', 'Mulai', 'jam'], ['jam_selesai', 'Selesai', 'jam'],
    ['tempat', 'Tempat', 'teks'], ['catatan', 'Catatan', 'teks']] },
  geser_sesi_kerja: { judul: 'Geser sesi kerja', ikon: 'kalender', isian: [['ringkas', 'Perubahan', 'label']] },
  kosongkan_waktu: { judul: 'Kosongkan waktu', ikon: 'kalender', isian: [['ringkas', 'Perubahan', 'label']] },
  dahulukan_tugas: { judul: 'Dahulukan tugas', ikon: 'kalender', isian: [['ringkas', 'Perubahan', 'label']] },
  usul_fitur: { judul: 'Usul fitur', ikon: 'bohlam', kirim: true, isian: [['judul', 'Judul', 'teks'], ['isi', 'Isi', 'label']] },
  hapus_pengingat: { judul: 'Batalkan pengingat', ikon: 'sampah', ubahData: true, hapus: true, teksHapus: 'Pengingat ini dibatalkan dan tidak bunyi lagi.' },
  hapus_baris_halaman: { judul: 'Hapus baris', ikon: 'sampah', ubahData: true, hapus: true },
  ubah_anggaran: { judul: 'Ubah anggaran', ikon: 'dompet', ubahData: true },
  atur_pelajaran: { judul: 'Pelajaran agent', ikon: 'bintang', ubahData: true },
  hapus_acara: { judul: 'Hapus acara kalender', ikon: 'sampah', ubahData: true, hapus: true, teksHapus: 'Acara dihapus dari Google Calendar, bisa dibatalkan 10 menit.' },
};
const IKON_STRUK = {
  uang: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"/>',
  tugas: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  tagihan: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/>',
  kalender: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  ubah: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  orang: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1.2-3.6 3.8-5.4 7-5.4s5.8 1.8 7 5.4"/>',
  notion: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  sampah: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  lonceng: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  atur: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  teman: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c1-3.2 3-4.6 5.5-4.6s4.5 1.4 5.5 4.6"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2c2.4-.3 4 1 4.8 3.6"/>',
  bohlam: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  dompet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/>',
  bintang: '<path d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z"/>',
  centang: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  kembali: '<path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',
  silang: '<path d="M6 6l12 12M18 6 6 18"/>',
  panah: '<path d="m9 6 6 6-6 6"/>',
};
const svgStruk = (nama, kelas = 'struk-ikon') => `<svg class="${kelas}" viewBox="0 0 24 24" aria-hidden="true">${IKON_STRUK[nama] || IKON_STRUK.notion}</svg>`;
const HASIL_STRUK = {
  catat_transaksi: 'Tercatat', selesaikan_tugas: 'Ditandai selesai', lunasi_tagihan: 'Ditandai lunas', buat_pengingat: 'Pengingat terpasang',
  hapus_pengingat: 'Pengingat dibatalkan', ajak_teman: 'Ajakan terkirim', usul_fitur: 'Usulan terkirim',
  geser_sesi_kerja: 'Sesi digeser', kosongkan_waktu: 'Waktu dikosongkan', dahulukan_tugas: 'Tugas didahulukan',
};
const BATAS_BATAL_STRUK = 10 * 60 * 1000;
const teksSisa = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

function tanggalHariIniIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function nilaiTampil(jenisIsian, v) {
  if (jenisIsian === 'uang' || jenisIsian === 'uang-label') return rupiah(v);
  if (jenisIsian === 'tanggal' && v) return tanggalPanjang(v);
  return v || '—';
}

// Satu baris data: label pudar di kiri, nilai di kanan; nilai panjang ditumpuk (label di atas), sangat panjang dipotong 3 baris
function barisStruk(label, nilaiHtml, teksPolos) {
  const n = String(teksPolos == null ? '' : teksPolos).length;
  const potong = n > 140;
  return `<div class="struk-baris${n > 28 ? ' tumpuk' : ''}"><span class="struk-label">${escapeHtml(label)}</span>`
    + `<span class="struk-nilai${potong ? ' struk-potong' : ''}">${nilaiHtml}</span>`
    + `${potong ? '<button type="button" class="struk-lagi" data-struk="selengkapnya">Selengkapnya</button>' : ''}</div>`;
}

// Baris data (hanya baca): struk ubah data = "lama → baru"; selebihnya isian STRUK
function isiDataStruk(a, def) {
  if (def.ubahData) {
    const nama = a.data.nama || '';
    return barisStruk('Data', escapeHtml(nama), nama) + (a.data.perubahan || []).map((u) => {
      const tampil = (v) => (v === '' || v == null ? '(kosong)' : u.tipe === 'uang' ? rupiah(v) : u.tipe === 'tanggal' ? tanggalPanjang(v) : String(v));
      const lama = u.lama === null ? '' : tampil(u.lama);
      return barisStruk(u.label, `${lama ? `<span class="struk-lama">${escapeHtml(lama)}</span> <span aria-hidden="true">→</span> ` : ''}${escapeHtml(tampil(u.baru))}`, `${lama} → ${tampil(u.baru)}`);
    }).join('');
  }
  return (def.isian || []).map(([k, label, jenis]) => {
    const v = a.data[k];
    if ((v === '' || v == null) && jenis !== 'label') return '';
    // Catat uang: baris yang bernilai umum (Pengeluaran, hari ini) tidak ditampilkan
    if (a.jenis === 'catat_transaksi' && ((k === 'jenis' && v === 'Pengeluaran') || (k === 'tanggal' && v === tanggalHariIniIso()))) return '';
    const t = nilaiTampil(jenis, v);
    return barisStruk(label, escapeHtml(t), t);
  }).join('');
}

// Mode ubah: isian yang bisa diubah jadi kolom (gaya kolom Profil); label tetap baris biasa. Urutan isian dipertahankan:
// kolom yang berurutan dikumpulkan dalam satu .struk-isian.
function isiUbahStruk(a, def) {
  let html = '';
  let kolom = '';
  const tutupKolom = () => { if (kolom) html += `<div class="struk-isian">${kolom}</div>`; kolom = ''; };
  (def.isian || []).forEach(([k, label, jenis, opsi]) => {
    const v = a.data[k];
    if (['label', 'uang-label'].includes(jenis)) { tutupKolom(); const t = nilaiTampil(jenis, v); html += barisStruk(label, escapeHtml(t), t); return; }
    const id = `isi-${a.id}-${k}`;
    let kontrol;
    if (jenis === 'pilih') {
      kontrol = `<select id="${id}" data-k="${k}">${opsi(a.data).map((o) => `<option value="${escapeHtml(o)}" ${o === v ? 'selected' : ''}>${escapeHtml(o || '(kosong)')}</option>`).join('')}</select>`;
    } else {
      const tipe = { uang: 'number', tanggal: 'date', jam: 'time' }[jenis] || 'text';
      kontrol = `<input id="${id}" data-k="${k}" type="${tipe}" ${tipe === 'number' ? 'inputmode="numeric" min="1"' : ''} value="${escapeHtml(v == null ? '' : v)}">`;
    }
    kolom += `<label class="struk-kolom" for="${id}">${escapeHtml(label)}${kontrol}</label>`;
  });
  tutupKolom();
  return html;
}

function kartuStruk(aksi) {
  const el = document.createElement('div');
  el.className = 'struk-wadah';
  el.dataset.aksiId = aksi.id;
  el._aksi = { ...aksi, data: { ...aksi.data } };
  gambarStruk(el, false);
  return el;
}

function gambarStruk(el, ubah) {
  const a = el._aksi;
  const def = STRUK[a.jenis] || { judul: a.jenis, ikon: 'notion', isian: [] };
  const masuk = el._masuk ? ' struk-masuk' : '';
  el._masuk = false;
  el.className = 'struk-wadah';

  // Sudah diproses (jalan/batal/tolak): satu baris ringkas; ketuk untuk rincian; Batalkan selama 10 menit
  if (a.status !== 'usulan') {
    const sisa = a.status === 'jalan' && a.dijalankan ? BATAS_BATAL_STRUK - (Date.now() - a.dijalankan) : 0;
    const hasil = a.status === 'batal' ? 'Dibatalkan' : a.status === 'tolak' ? 'Tidak jadi'
      : HASIL_STRUK[a.jenis] || (def.hapus ? 'Terhapus' : def.ubahData ? 'Diubah' : 'Tersimpan');
    const nama = a.data.nama || a.data.judul || a.data.ringkas || def.judul;
    const ikon = a.status === 'jalan' ? 'centang' : a.status === 'batal' ? 'kembali' : 'silang';
    const buka = !!el._buka;
    el.innerHTML = `<div class="struk${masuk}" aria-label="Struk ${escapeHtml(def.judul)}">
      <div class="struk-ringkas${a.status === 'jalan' ? '' : ' struk-redup'}">
        <button type="button" class="struk-buka" data-struk="buka" aria-expanded="${buka}">${svgStruk(ikon, 'struk-ikon struk-ikon-hasil')}<span class="struk-hasil"><b>${hasil}</b> <span>· ${escapeHtml(nama)}</span></span>${sisa > 0 ? '' : svgStruk('panah', 'struk-panah')}</button>
        ${sisa > 0 ? `<button type="button" class="struk-batalkan" data-struk="batal" data-hitung="${a.dijalankan}">Batalkan ${teksSisa(sisa)}</button>` : ''}
      </div>
      ${buka ? `<div class="struk-rincian">${isiDataStruk(a, def)}</div>` : ''}
      <p class="struk-galat" role="alert" hidden></p>
    </div>`;
    if (sisa > 0) mulaiHitungStruk();
    return;
  }

  // Menunggu konfirmasi: kepala (ikon, jenis, status) · baris data · kaki Batal / Ubah / Konfirmasi
  const bahaya = !!def.hapus;
  const status = ubah ? 'Sedang diubah' : bahaya ? (a.jenis === 'hapus_pengingat' ? 'Akan dibatalkan' : 'Akan dihapus')
    : def.kirim ? 'Belum dikirim' : def.ubahData ? 'Belum diubah' : 'Belum dicatat';
  const bisaUbah = !def.ubahData && (def.isian || []).some(([, , j]) => !['label', 'uang-label'].includes(j));
  const catatan = bahaya && !ubah
    ? `<div class="struk-baris"><span class="struk-catatan">${escapeHtml(def.teksHapus || 'Pindah ke Sampah Notion, bisa dipulihkan 30 hari.')}</span></div>` : '';
  const kaki = ubah
    ? '<button type="button" class="struk-teks" data-struk="batal-ubah">Kembali</button><button type="button" class="struk-konfirmasi" data-struk="simpan-ubah">Konfirmasi</button>'
    : `<button type="button" class="struk-garis" data-struk="tolak">Batal</button>${bisaUbah ? '<button type="button" class="struk-garis" data-struk="ubah">Ubah</button>' : ''}`
      + `<button type="button" class="struk-konfirmasi${bahaya ? ' bahaya' : ''}" data-struk="jalankan">Konfirmasi</button>`;
  el.innerHTML = `<div class="struk${masuk}" aria-label="Struk ${escapeHtml(def.judul)}">
    <div class="struk-kepala${bahaya ? ' bahaya' : ''}">${svgStruk(def.ikon)}<span class="struk-judul-jenis">${escapeHtml(def.judul)}</span><span class="struk-status">${status}</span></div>
    ${ubah ? isiUbahStruk(a, def) : isiDataStruk(a, def)}
    ${catatan}
    <p class="struk-galat" role="alert" hidden></p>
    <div class="struk-kaki">${kaki}</div>
  </div>`;
  el.querySelectorAll('select[data-k="jenis"]').forEach((sel) => sel.addEventListener('change', () => {
    if (a.jenis !== 'catat_transaksi') return;
    a.data.jenis = sel.value;
    const kat = el.querySelector('select[data-k="kategori"]');
    if (kat) kat.innerHTML = (sel.value === 'Pemasukan' ? P.masuk : P.keluar).map((o) => `<option>${escapeHtml(o)}</option>`).join('');
  }));
}

// Hitung mundur "Batalkan m:ss" untuk semua struk yang masih bisa dibatalkan; berhenti sendiri bila tidak ada
function mulaiHitungStruk() {
  if (state.hitungStruk) return;
  state.hitungStruk = setInterval(() => {
    const semua = document.querySelectorAll('[data-hitung]');
    if (!semua.length) { clearInterval(state.hitungStruk); state.hitungStruk = null; return; }
    semua.forEach((b) => {
      if (b.disabled) return;
      const sisa = BATAS_BATAL_STRUK - (Date.now() - Number(b.dataset.hitung));
      if (sisa > 0) { b.textContent = 'Batalkan ' + teksSisa(sisa); return; }
      const k = b.closest('[data-aksi-id]');
      if (k) gambarStruk(k, false);
    });
  }, 1000);
}

async function aksiStruk(e) {
  const btn = e.target.closest('button[data-struk]');
  if (!btn) return;
  const el = btn.closest('[data-aksi-id]');
  if (!el) return;
  const a = el._aksi;
  const perintah = btn.dataset.struk;
  const galat = (msg) => { const g = el.querySelector('.struk-galat'); if (g) { g.textContent = msg; g.hidden = false; } };
  if (perintah === 'ubah') { gambarStruk(el, true); return; }
  if (perintah === 'batal-ubah') { gambarStruk(el, false); return; }
  if (perintah === 'buka') { el._buka = !el._buka; gambarStruk(el, false); return; }
  if (perintah === 'selengkapnya') {
    const nilai = btn.closest('.struk-baris').querySelector('.struk-potong');
    if (nilai) nilai.classList.remove('struk-potong');
    btn.remove();
    return;
  }
  let kirimData = null;
  if (perintah === 'simpan-ubah') {
    kirimData = { ...a.data };
    el.querySelectorAll('[data-k]').forEach((f) => { kirimData[f.dataset.k] = f.type === 'number' ? Number(f.value) : f.value; });
  }
  el.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  if (perintah === 'jalankan' || perintah === 'simpan-ubah') btn.textContent = 'Menyimpan…';
  try {
    const url = `/api/aksi/${a.id}/${perintah === 'simpan-ubah' ? 'jalankan' : perintah}`;
    const r = await apiJson(url, { method: 'POST', body: JSON.stringify(kirimData ? { data: kirimData } : {}) });
    a.status = r.status;
    if (r.data) a.data = r.data;
    if (r.status === 'jalan') { a.dijalankan = Date.now(); setMascot('senang', 1600); }
    el._buka = false;
    el._masuk = true; // struk menyusut jadi baris ringkas dengan animasi halus (dimatikan oleh "kurangi gerak")
    gambarStruk(el, false);
  } catch (err) {
    if (err.message === 'belum masuk') return;
    if (perintah === 'simpan-ubah') { kirimData && Object.assign(a.data, kirimData); gambarStruk(el, true); } else gambarStruk(el, false);
    galat(err.message);
    setMascot('khawatir', 3000);
  }
}

function ukurTextarea() {
  if (!ukurTextarea.dipasang) { ukurTextarea.dipasang = true; $('chat-input').addEventListener('transitionend', (e) => { if (e.propertyName.startsWith('padding')) ukurTextarea(); }); }
  const t = $('chat-input');
  t.style.height = 'auto';
  t.style.height = Math.min(t.scrollHeight, 128) + 'px';
  $('form-chat').classList.toggle('berisi', !!t.value.trim() || !!state.foto);
  const bersuara = $('form-chat').classList.contains('mendikte');
  $('btn-kirim').disabled = bersuara || state.mengirim;
  $('btn-mikrofon').disabled = state.mengirim || !!state.pratinjau;
  const skala = document.documentElement.classList.contains('huruf-normal') ? .875 : 1;
  const wadah = t.parentElement;
  if (wadah?.classList.contains('teks-skala')) wadah.style.height = (parseFloat(t.style.height) * skala) + 'px';
}

// Chip saran hanya tampil di awal obrolan baru (belum ada pesan)
function tampilkanChips(tampil) {
  $('quick-chips-container').classList.toggle('hidden', !tampil);
}

const IKON_CHIP = [
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2.2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 3.4v4.2l-8 3.4-8-3.4V6.4L12 3Z"/><path d="M4 10.6v4.2l8 3.4 8-3.4v-4.2M4 14.8V19l8 3 8-3v-4.2"/></svg>',
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2.5 21.5 7.9 20Z"/><path d="M8 12h.01M12 12h.01M16 12h.01" stroke-width="3"/></svg>',
];

function renderChips() {
  const wadah = $('quick-chips-container');
  wadah.innerHTML = '';
  (state.ibu ? CHIPS_IBU : state.ibuPasangan ? CHIPS_IBU_PASANGAN : state.pasangan ? CHIPS_PASANGAN : state.teman ? CHIPS_TEMAN : CHIPS).forEach(([label, pesan], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip-saran';
    b.innerHTML = (IKON_CHIP[i] || '') + '<span></span>';
    b.querySelector('span').textContent = label;
    b.addEventListener('click', () => kirim(pesan));
    wadah.appendChild(b);
  });
}

// ------------------------------------------------------------------ riwayat
function labelHari(ms) {
  const d = new Date(ms);
  const nol = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const selisih = Math.round((nol(new Date()) - nol(d)) / 86400000);
  if (selisih === 0) return 'Hari ini';
  if (selisih === 1) return 'Kemarin';
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

function sorot(teksAman, q) {
  if (!q) return teksAman;
  const pola = new RegExp('(' + escapeHtml(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
  return teksAman.replace(pola, '<mark class="px-0.5 font-bold" style="background:#FFD800;color:#0E0E0E">$1</mark>');
}

const IKON_PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 6 3 3v1H7v-1l3-3-1-6ZM12 14v6"/></svg>';
const IKON_JAM = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
const IKON_SAMPAH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';
const IKON_BUBBLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4.5 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z"/></svg>';

function kartuRiwayat(o, q, labelFolder = '') {
  return `
    <div class="baris-riwayat">
      <button type="button" data-aksi="buka" data-id="${o.id}" class="isi-riwayat">
        <span class="ikon-bulat">${IKON_BUBBLE}</span>
        <span class="min-w-0 flex-1">
          <span class="judul-riwayat">${escapeHtml(o.judul)}</span>${labelFolder ? `<span class="label-folder">${escapeHtml(labelFolder)}</span>` : ''}
          <span class="cuplikan-riwayat">${sorot(escapeHtml(o.cuplikan || ''), q)}</span>
        </span>
        <span class="jam-riwayat">${jamPendek(o.diubah)}</span>
      </button>
      ${o.disematkan ? '<span class="lencana-pin" aria-label="Disematkan">PIN</span>' : ''}
      <div class="aksi-riwayat">
        <button type="button" data-aksi="menu" aria-label="Aksi obrolan" aria-haspopup="menu" class="tombol-titik"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></button>
        <div class="menu-riwayat hidden" role="menu">
 <button type="button" role="menuitem" data-aksi="pindah" data-id="${o.id}" data-folder="${o.folder_id || ''}" class="item-riwayat tanpa-ibu tanpa-pasangan tanpa-ibu-pasangan">${IKON_FOLDER}Pindah ke folder…</button>
          <button type="button" role="menuitem" data-aksi="sematkan" data-id="${o.id}" data-nilai="${o.disematkan ? '0' : '1'}" class="item-riwayat">${IKON_PIN}${o.disematkan ? 'Lepas sematan' : 'Sematkan'}</button>
          <button type="button" role="menuitem" data-aksi="ubahnama" data-id="${o.id}" data-judul="${escapeHtml(o.judul)}" class="item-riwayat">${IKON_PENSIL}Ubah nama</button>
          <button type="button" role="menuitem" data-aksi="hapus" data-id="${o.id}" class="item-riwayat item-hapus">${IKON_SAMPAH}Hapus</button>
        </div>
      </div>
    </div>`;
}

async function muatRiwayat() {
  const wadah = $('history-list-container');
  const q = $('history-search-input').value.trim();
  $('btn-clear-search').classList.toggle('hidden', !q);
  if (!q && !state.ibu && !state.pasangan && !state.ibuPasangan) { await muatPanelFolder(); return; }
  try {
    const { obrolan } = await apiJson('/api/obrolan' + (q ? '?q=' + encodeURIComponent(q) : ''));
    if (!obrolan.length) {
      wadah.innerHTML = `<div class="kosong-ilustrasi">${imgPose('pose', q ? 'pusing' : 'berkedip')}<p class="judul-kalcer text-2xl">${q ? 'Tidak ada yang cocok.' : 'Belum ada obrolan.'}</p>${q ? '' : '<button type="button" id="btn-mulai-obrolan" class="tombol-utama mt-3">Mulai obrolan baru</button>'}</div>`;
      const mulaiBtn = $('btn-mulai-obrolan');
      if (mulaiBtn) mulaiBtn.addEventListener('click', () => { obrolanBaru(); gantiTab('chat'); });
      return;
    }
    const disematkan = obrolan.filter((o) => o.disematkan);
    const lain = obrolan.filter((o) => !o.disematkan);
    const kelompok = new Map();
    lain.forEach((o) => {
      const k = labelHari(o.diubah);
      if (!kelompok.has(k)) kelompok.set(k, []);
      kelompok.get(k).push(o);
    });
    wadah.innerHTML = (disematkan.length ? `
      <div>
        <h3 class="kepala-kelompok">${IKON_PIN}<span>Obrolan Disematkan (${disematkan.length})</span></h3>
        <div class="flex flex-col gap-2">${disematkan.map((o) => kartuRiwayat(o, q)).join('')}</div>
      </div>` : '')
      + (lain.length ? `<h3 class="kepala-kelompok">${IKON_JAM}<span>Riwayat Lainnya</span></h3>` : '')
      + [...kelompok].map(([judul, isi]) => `
      <div>
        <div class="label-hari">${escapeHtml(judul)}</div>
        <div class="flex flex-col gap-2">${isi.map((o) => kartuRiwayat(o, q)).join('')}</div>
      </div>`).join('');
  } catch (err) {
    if (err.message !== 'belum masuk') wadah.innerHTML = `<p class="text-sm text-center py-8" style="color: var(--merah);">${escapeHtml(err.message)}</p>`;
  }
}

// ------------------------------------------------------------------ folder obrolan (khusus pemilik)
// Panel: folder urutan pemilik + 3 obrolan teratas tiap folder (sematan dulu), lalu "Tanpa folder" di paling bawah
const IKON_FOLDER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4.5l2 2H19a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5Z"/></svg>';
const IKON_TAMBAH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const PILIHAN_IKON_FOLDER = ['📁', '📚', '🎓', '💼', '💰', '🎸', '🎵', '🕌', '🏠', '💡', '🛠️', '✈️', '❤️', '🍜', '📝', '⭐'];
state.folder = [];
const bacaLipat = () => { try { return new Set(JSON.parse(localStorage.getItem('lifi-folder-lipat') || '[]')); } catch { return new Set(); } };
const simpanLipat = (set) => { try { localStorage.setItem('lifi-folder-lipat', JSON.stringify([...set])); } catch { /* mode privat */ } };

async function muatPanelFolder() {
  const wadah = $('history-list-container');
  try {
    const d = await apiJson('/api/panel');
    state.folder = d.folder.map(({ id, nama, ikon }) => ({ id, nama, ikon }));
    if (!d.folder.length && !d.tanpa.jumlah) {
      wadah.innerHTML = `<div class="kosong-ilustrasi">${imgPose('pose', 'berkedip')}<p class="judul-kalcer text-2xl">Belum ada obrolan.</p><button type="button" id="btn-mulai-obrolan" class="tombol-utama mt-3">Mulai obrolan baru</button></div>`;
      $('btn-mulai-obrolan').addEventListener('click', () => { obrolanBaru(); gantiTab('chat'); });
      return;
    }
    const lipat = bacaLipat();
    // Gaya sidebar Claude desktop: folder = judul kecil dengan panah, obrolan = baris teks polos; menu lewat tekan lama
    const baris = (o) => `<button type="button" class="baris-panel ${o.id === state.obrolanId ? 'aktif' : ''}" data-aksi="buka" data-id="${o.id}"
      data-judul="${escapeHtml(o.judul)}" data-folder="${o.folder_id || ''}" data-pin="${o.disematkan ? '1' : '0'}">
      <span class="judul-panel">${escapeHtml(o.judul)}</span>${o.disematkan ? `<span class="pin-panel" aria-label="Disematkan">${IKON_PIN}</span>` : ''}</button>`;
    const blok = (id, ikon, nama, jumlah, obrolan, tetap) => `
      <section class="blok-folder ${lipat.has(id) ? 'terlipat' : ''}" data-blok="${id}">
        <button type="button" class="judul-blok" data-aksi-folder="lipat" data-folder="${id}" data-nama="${escapeHtml(nama)}" aria-expanded="${!lipat.has(id)}">
          <span class="nama-blok">${escapeHtml(nama)}</span><span class="panah-blok" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></span>
        </button>
        <div class="isi-blok"><div class="isi-blok-dalam">
          ${obrolan.map(baris).join('') || '<p class="kosong-blok">Belum ada obrolan.</p>'}
          ${tetap ? (jumlah ? '<button type="button" class="lihat-semua" data-aksi-folder="semua" data-folder="semua">Lihat semua</button>' : '')
            : jumlah > obrolan.length ? `<button type="button" class="lihat-semua" data-aksi-folder="semua" data-folder="${id}">Lihat semua</button>` : ''}
        </div></div>
      </section>`;
    wadah.innerHTML = d.folder.map((f) => blok(f.id, f.ikon, f.nama, f.jumlah, f.obrolan)).join('')
      + blok('tanpa', '🗂️', 'Tanpa folder', d.tanpa.jumlah, d.tanpa.obrolan, true);
  } catch (err) {
    if (err.message !== 'belum masuk') wadah.innerHTML = `<p class="text-sm text-center py-8" style="color: var(--merah);">${escapeHtml(err.message)}</p>`;
  }
}

function aksiFolder(e, langsung) {
  const b = langsung ? { dataset: { aksiFolder: langsung.aksi, folder: langsung.id } } : e.target.closest('[data-aksi-folder]');
  if (!b) return;
  const id = b.dataset.folder;
  if (b.dataset.aksiFolder === 'lipat') {
    const lipat = bacaLipat();
    const sek = b.closest('.blok-folder');
    const tutup = !sek.classList.contains('terlipat');
    const isi = sek.querySelector('.isi-blok');
    isi.classList.add('beranimasi');
    setTimeout(() => isi.classList.remove('beranimasi'), 320);
    sek.classList.toggle('terlipat', tutup);
    b.setAttribute('aria-expanded', String(!tutup));
    if (tutup) lipat.add(id); else lipat.delete(id);
    simpanLipat(lipat);
  } else if (b.dataset.aksiFolder === 'baru-di') {
    const f = state.folder.find((x) => x.id === id);
    obrolanBaru();
    state.folderBaru = id;
    gantiTab('chat');
    if (f) toast(`Obrolan baru di ${f.nama}`);
  } else if (b.dataset.aksiFolder === 'semua') {
    bukaSemua(id);
  }
}

// ------------------------------------------------------------------ tekan lama di panel (pengganti tombol ⋯)
function pilihAksi(judul, daftar) {
  return new Promise((selesai) => {
    const m = $('aksi-modal');
    $('aksi-judul').textContent = judul;
    $('aksi-daftar').innerHTML = daftar.map(([k, t, bahaya]) => `<li><button type="button" class="baris-pilih ${bahaya ? 'baris-bahaya' : ''}" data-pilih="${k}">${escapeHtml(t)}</button></li>`).join('');
    const tutup = (hasil) => { tutupLembar(m); $('aksi-daftar').onclick = null; m.onclick = null; $('btn-tutup-aksi').onclick = null; selesai(hasil); };
    $('aksi-daftar').onclick = (e) => { const b = e.target.closest('[data-pilih]'); if (b) tutup(b.dataset.pilih); };
    m.onclick = (e) => { if (e.target === m) tutup(undefined); };
    $('btn-tutup-aksi').onclick = () => tutup(undefined);
    bukaLembar(m);
  });
}
async function menuObrolan(el) {
  const d = el.dataset;
  const pilih = await pilihAksi(d.judul, [['pindah', 'Pindah ke folder…'], ['sematkan', d.pin === '1' ? 'Lepas sematan' : 'Sematkan'], ['ubahnama', 'Ubah nama'], ['hapus', 'Hapus', true]]);
  if (!pilih) return;
  const b = document.createElement('button');
  Object.assign(b.dataset, { aksi: pilih, id: d.id, judul: d.judul, folder: d.folder, nilai: d.pin === '1' ? '0' : '1' });
  aksiRiwayat({ target: b });
}
async function menuFolder(el) {
  const id = el.dataset.folder, nama = el.dataset.nama;
  if (id === 'tanpa') return;
  const pilih = await pilihAksi(nama, [['baru-di', 'Obrolan baru di sini'], ['ganti', 'Ganti nama'], ['atur', 'Atur urutan folder'], ['folder-baru', 'Folder baru'], ['hapus', 'Hapus folder', true]]);
  try {
    if (pilih === 'baru-di') aksiFolder(null, { aksi: 'baru-di', id });
    else if (pilih === 'ganti') {
      const baru = await tanyaNama('Ganti nama folder', nama);
      if (baru && baru !== nama) { await apiJson('/api/folder/' + id, { method: 'PATCH', body: JSON.stringify({ nama: baru }) }); await muatRiwayat(); }
    } else if (pilih === 'atur') bukaAtur();
    else if (pilih === 'folder-baru') folderBaru();
    else if (pilih === 'hapus') {
      if (!(await konfirmasi('Hapus folder?', 'Obrolan di dalamnya tidak ikut terhapus, hanya pindah ke "Tanpa folder".'))) return;
      await apiJson('/api/folder/' + id, { method: 'DELETE' });
      toast('Folder dihapus.');
      await muatRiwayat();
    }
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
// Tekan ±0,5 detik pada obrolan/judul folder membuka menu; klik biasa setelahnya diabaikan
function pasangTekanLama() {
  const w = $('history-list-container');
  let t = null, x0 = 0, y0 = 0;
  const batal = () => { clearTimeout(t); t = null; };
  const sasaran = (e) => e.target.closest('.baris-panel, .judul-blok');
  w.addEventListener('pointerdown', (e) => {
    const el = sasaran(e);
    if (!el) return;
    x0 = e.clientX; y0 = e.clientY;
    t = setTimeout(() => { t = null; state.tekanLama = Date.now(); el.classList.add('ditekan'); setTimeout(() => el.classList.remove('ditekan'), 250); (el.classList.contains('judul-blok') ? menuFolder : menuObrolan)(el); }, 480);
  });
  w.addEventListener('pointermove', (e) => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) batal(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => w.addEventListener(n, batal));
  w.addEventListener('click', (e) => { if (state.tekanLama && Date.now() - state.tekanLama < 800) { e.stopImmediatePropagation(); e.preventDefault(); state.tekanLama = 0; } }, true);
  w.addEventListener('contextmenu', (e) => { const el = sasaran(e); if (!el) return; e.preventDefault(); batal(); (el.classList.contains('judul-blok') ? menuFolder : menuObrolan)(el); });
}

// Pilih folder tujuan: hasil id folder, null (Tanpa folder), atau undefined bila batal
function pilihFolder(sekarang) {
  return new Promise((selesai) => {
    const ul = $('pindah-daftar');
    const baris = (id, ikon, nama) => `<li><button type="button" class="baris-pilih ${id === sekarang ? 'terpilih' : ''}" data-tujuan="${id || ''}">
      <span aria-hidden="true">${escapeHtml(ikon)}</span><span class="flex-1">${escapeHtml(nama)}</span>${id === sekarang ? '<span class="text-xs">Sekarang</span>' : ''}</button></li>`;
    ul.innerHTML = state.folder.map((f) => baris(f.id, '', f.nama)).join('')
      + baris(null, '', 'Tanpa folder')
      + '<li><button type="button" class="baris-pilih baris-baru" data-tujuan-baru="1">+ Folder baru</button></li>';
    const m = $('pindah-modal');
    const tutup = (hasil) => { tutupLembar(m); ul.onclick = null; $('btn-tutup-pindah').onclick = null; m.onclick = null; selesai(hasil); };
    ul.onclick = async (e) => {
      if (e.target.closest('[data-tujuan-baru]')) { const id = await folderBaru(); if (id) tutup(id); return; }
      const b = e.target.closest('[data-tujuan]'); if (b) tutup(b.dataset.tujuan || null);
    };
    $('btn-tutup-pindah').onclick = () => tutup(undefined);
    m.onclick = (e) => { if (e.target === m) tutup(undefined); };
    bukaLembar(m);
  });
}

// ------------------------------------------------------------------ halaman "Semua obrolan"
state.semua = { filter: 'semua', sebelum: 0, lagi: false, memuat: false, label: null };
function bukaSemua(filter = 'semua') {
  state.semua.filter = filter;
  $('semua-cari').value = '';
  bukaLembar($('semua-modal'));
  renderFilterSemua();
  muatSemua(true);
}
function tutupSemua() { tutupLembar($('semua-modal')); }
function segarkanSemua() { if (!$('semua-modal').classList.contains('hidden')) muatSemua(true); }
function renderFilterSemua() {
  const f = state.semua.filter;
  const chip = (id, teks) => `<button type="button" role="tab" class="chip-filter ${f === id ? 'aktif' : ''}" aria-selected="${f === id}" data-filter="${id}">${escapeHtml(teks)}</button>`;
  $('semua-filter').innerHTML = chip('semua', 'Semua') + state.folder.map((x) => chip(x.id, x.nama)).join('') + chip('tanpa', 'Tanpa folder');
  // Geser deret filter secara mendatar saja. scrollIntoView dulu ikut menggulir #app (overflow hidden) di iPhone
  // saat lembar masih di bawah layar, sehingga seluruh tampilan bergeser ke atas dan tidak bisa digulir.
  const c = $('semua-filter'), aktif = c.querySelector('.aktif');
  if (aktif) c.scrollLeft = aktif.offsetLeft - (c.clientWidth - aktif.offsetWidth) / 2;
}
async function muatSemua(ulang) {
  const s = state.semua;
  if (s.memuat || (!ulang && !s.lagi)) return;
  s.memuat = true;
  const daftar = $('semua-daftar');
  if (ulang) { s.sebelum = 0; s.label = null; daftar.innerHTML = '<p class="kosong-blok">Memuat…</p>'; daftar.scrollTop = 0; }
  const q = $('semua-cari').value.trim();
  const par = new URLSearchParams({ folder: s.filter });
  if (q) par.set('q', q);
  if (!ulang && s.sebelum) par.set('sebelum', s.sebelum);
  try {
    const d = await apiJson('/api/obrolan?' + par);
    const label = (id) => { const f = state.folder.find((x) => x.id === id); return f ? f.nama : ''; };
    let html = '';
    d.obrolan.forEach((o) => {
      const l = labelHari(o.diubah);
      if (l !== s.label) { html += `<div class="label-hari">${escapeHtml(l)}</div>`; s.label = l; }
      html += kartuRiwayat(o, q, s.filter === 'semua' ? label(o.folder_id) : '');
    });
    if (ulang) daftar.innerHTML = html || `<p class="kosong-blok">${q ? 'Tidak ada yang cocok.' : 'Belum ada obrolan di sini.'}</p>`;
    else daftar.insertAdjacentHTML('beforeend', html);
    s.lagi = d.lagi;
    if (d.obrolan.length) s.sebelum = d.obrolan[d.obrolan.length - 1].diubah;
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  } finally {
    s.memuat = false;
  }
}

// ------------------------------------------------------------------ atur folder (urutan, nama, ikon, hapus)
// ------------------------------------------------------------------ Akun teman (khusus pemilik)
async function bukaTeman() {
  bukaLembar($('teman-modal'));
  await renderTeman();
}
async function renderTeman() {
  const ul = $('teman-daftar');
  try {
    const d = await apiJson('/api/akun-teman');
    $('teman-peringatan').classList.toggle('hidden', !!d.ai_siap);
    $('nilai-akun-teman').textContent = d.akun.length ? `${d.akun.length} akun` : '';
    ul.innerHTML = d.akun.length ? d.akun.map((a) => `
      <li class="baris-teman ${a.aktif ? '' : 'nonaktif'}" data-id="${a.id}">
        <div class="info-teman"><div class="nama-teman">${escapeHtml(a.nama)}</div>
          <div class="ket-teman">${a.aktif ? 'Aktif' : 'Nonaktif'} · ${a.obrolan} obrolan${a.setuju ? '' : ' · belum membaca privasi'}</div></div>
        <div class="aksi-teman">
          <button type="button" data-teman="sandi">Sandi</button>
          <button type="button" data-teman="aktif">${a.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
          <button type="button" class="hapus-teman" data-teman="hapus" aria-label="Hapus akun ${escapeHtml(a.nama)}">${IKON_SAMPAH}</button>
        </div>
      </li>`).join('') : '<li class="kosong-blok">Belum ada akun teman. Ketuk "+ Akun teman".</li>';
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
async function aksiTeman(e) {
  const b = e.target.closest('[data-teman]');
  if (!b) return;
  const li = b.closest('.baris-teman');
  const id = li.dataset.id;
  const nama = li.querySelector('.nama-teman').textContent;
  try {
    if (b.dataset.teman === 'sandi') {
      const sandi = await tanyaNama(`Sandi baru untuk ${nama} (8–64 karakter)`, '');
      if (!sandi) return;
      await apiJson('/api/akun-teman/' + id, { method: 'PATCH', body: JSON.stringify({ sandi }) });
      toast(`Sandi ${nama} diganti. Dia perlu masuk lagi.`);
    } else if (b.dataset.teman === 'aktif') {
      await apiJson('/api/akun-teman/' + id, { method: 'PATCH', body: JSON.stringify({ aktif: li.classList.contains('nonaktif') }) });
    } else if (b.dataset.teman === 'hapus') {
      if (!(await konfirmasi(`Hapus akun ${nama}?`, 'Akun dan semua obrolannya dihapus permanen.'))) return;
      await apiJson('/api/akun-teman/' + id, { method: 'DELETE' });
      toast('Akun dihapus.');
    }
    await renderTeman();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
async function temanBaru() {
  const nama = await tanyaNama('Nama teman', '');
  if (!nama) return;
  const sandi = await tanyaNama(`Sandi untuk ${nama} (8–64 karakter)`, '');
  if (!sandi) return;
  try {
    await apiJson('/api/akun-teman', { method: 'POST', body: JSON.stringify({ nama, sandi }) });
    toast(`Akun ${nama} dibuat. Beri tahu sandinya langsung ke ${nama}.`);
    await renderTeman();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
async function muatNilaiTeman() {
  try {
    const d = await apiJson('/api/akun-teman');
    $('nilai-akun-teman').textContent = d.akun.length ? `${d.akun.length} akun` : '';
  } catch { /* biarkan */ }
}

// ------------------------------------------------------------------ Akun pasangan (khusus pemilik; satu akun)
async function bukaPasangan() {
  bukaLembar($('pasangan-modal'));
  await renderPasangan();
}
async function renderPasangan() {
  const ul = $('pasangan-daftar');
  try {
    const d = await apiJson('/api/akun-pasangan');
    $('pasangan-peringatan').classList.toggle('hidden', !!d.ai_siap);
    $('nilai-akun-pasangan').textContent = d.akun.length ? 'Aktif' : '';
    ul.innerHTML = d.akun.length ? d.akun.map((a) => `
      <li class="baris-teman ${a.aktif ? '' : 'nonaktif'}" data-id="${a.id}">
        <div class="info-teman"><div class="nama-teman">${escapeHtml(a.nama)}</div>
          <div class="ket-teman">${a.aktif ? 'Aktif' : 'Nonaktif'} · ${a.obrolan} obrolan${a.setuju ? '' : ' · belum membaca privasi'}</div></div>
        <div class="aksi-teman">
          <button type="button" data-pasangan="sandi">Sandi</button>
          <button type="button" data-pasangan="aktif">${a.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
          <button type="button" class="hapus-teman" data-pasangan="hapus" aria-label="Hapus akun ${escapeHtml(a.nama)}">${IKON_SAMPAH}</button>
        </div>
      </li>`).join('') : '<li class="kosong-blok">Belum ada akun pasangan. Ketuk "+ Akun pasangan".</li>';
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
async function aksiPasangan(e) {
  const b = e.target.closest('[data-pasangan]');
  if (!b) return;
  const li = b.closest('.baris-teman');
  const id = li.dataset.id;
  const nama = li.querySelector('.nama-teman').textContent;
  try {
    if (b.dataset.pasangan === 'sandi') {
      const sandi = await tanyaNama(`Sandi baru untuk ${nama} (8–64 karakter)`, '');
      if (!sandi) return;
      await apiJson('/api/akun-pasangan/' + id, { method: 'PATCH', body: JSON.stringify({ sandi }) });
      toast(`Sandi ${nama} diganti. Dia perlu masuk lagi.`);
    } else if (b.dataset.pasangan === 'aktif') {
      await apiJson('/api/akun-pasangan/' + id, { method: 'PATCH', body: JSON.stringify({ aktif: li.classList.contains('nonaktif') }) });
    } else if (b.dataset.pasangan === 'hapus') {
      if (!(await konfirmasi(`Hapus akun ${nama}?`, 'Akun dan semua obrolannya dihapus permanen.'))) return;
      await apiJson('/api/akun-pasangan/' + id, { method: 'DELETE' });
      toast('Akun dihapus.');
    }
    await renderPasangan();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
async function pasanganBaru() {
  const nama = await tanyaNama('Nama pasangan', 'Dinda Lestari');
  if (!nama) return;
  const sandi = await tanyaNama(`Sandi untuk ${nama} (8–64 karakter)`, '');
  if (!sandi) return;
  try {
    await apiJson('/api/akun-pasangan', { method: 'POST', body: JSON.stringify({ nama, sandi }) });
    toast(`Akun ${nama} dibuat. Beri tahu sandinya langsung ke ${nama}.`);
    await renderPasangan();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
async function muatNilaiAkunPasangan() {
  try {
    const d = await apiJson('/api/akun-pasangan');
    $('nilai-akun-pasangan').textContent = d.akun.length ? 'Aktif' : '';
  } catch { /* biarkan */ }
}

// ------------------------------------------------------------------ Akun Ibu Pasangan (khusus pemilik; satu akun; pola Akun pasangan)
async function bukaIbuPasangan() {
  bukaLembar($('ibu-pasangan-modal'));
  await renderIbuPasangan();
}
async function renderIbuPasangan() {
  const ul = $('ibu-pasangan-daftar');
  try {
    const d = await apiJson('/api/akun-ibu-pasangan');
    $('ibu-pasangan-peringatan').classList.toggle('hidden', !!d.ai_siap);
    $('nilai-akun-ibu-pasangan').textContent = d.akun.length ? 'Aktif' : '';
    ul.innerHTML = d.akun.length ? d.akun.map((a) => `
      <li class="baris-teman ${a.aktif ? '' : 'nonaktif'}" data-id="${a.id}">
        <div class="info-teman"><div class="nama-teman">${escapeHtml(a.nama)}</div>
          <div class="ket-teman">${a.aktif ? 'Aktif' : 'Nonaktif'} · ${a.obrolan} obrolan${a.setuju ? '' : ' · belum membaca privasi'}</div></div>
        <div class="aksi-teman">
          <button type="button" data-ibu-pasangan="sandi">Sandi</button>
          <button type="button" data-ibu-pasangan="aktif">${a.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
          <button type="button" class="hapus-teman" data-ibu-pasangan="hapus" aria-label="Hapus akun ${escapeHtml(a.nama)}">${IKON_SAMPAH}</button>
        </div>
      </li>`).join('') : '<li class="kosong-blok">Belum ada akun ibu pasangan. Ketuk "+ Akun ibu pasangan".</li>';
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
async function aksiIbuPasangan(e) {
  const b = e.target.closest('[data-ibu-pasangan]');
  if (!b) return;
  const li = b.closest('.baris-teman');
  const id = li.dataset.id;
  const nama = li.querySelector('.nama-teman').textContent;
  try {
    if (b.dataset.ibuPasangan === 'sandi') {
      const sandi = await tanyaNama(`Sandi baru untuk ${nama} (8–64 karakter)`, '');
      if (!sandi) return;
      await apiJson('/api/akun-ibu-pasangan/' + id, { method: 'PATCH', body: JSON.stringify({ sandi }) });
      toast(`Sandi ${nama} diganti. Dia perlu masuk lagi.`);
    } else if (b.dataset.ibuPasangan === 'aktif') {
      await apiJson('/api/akun-ibu-pasangan/' + id, { method: 'PATCH', body: JSON.stringify({ aktif: li.classList.contains('nonaktif') }) });
    } else if (b.dataset.ibuPasangan === 'hapus') {
      if (!(await konfirmasi(`Hapus akun ${nama}?`, 'Akun dan semua obrolannya dihapus permanen.'))) return;
      await apiJson('/api/akun-ibu-pasangan/' + id, { method: 'DELETE' });
      toast('Akun dihapus.');
    }
    await renderIbuPasangan();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
async function ibuPasanganBaru() {
  const nama = await tanyaNama('Nama ibu pasangan', 'Sri Wahyuni');
  if (!nama) return;
  const sandi = await tanyaNama(`Sandi untuk ${nama} (8–64 karakter)`, '');
  if (!sandi) return;
  try {
    await apiJson('/api/akun-ibu-pasangan', { method: 'POST', body: JSON.stringify({ nama, sandi }) });
    toast(`Akun ${nama} dibuat. Beri tahu sandinya langsung ke ${nama}.`);
    await renderIbuPasangan();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
async function muatNilaiAkunIbuPasangan() {
  try {
    const d = await apiJson('/api/akun-ibu-pasangan');
    $('nilai-akun-ibu-pasangan').textContent = d.akun.length ? 'Aktif' : '';
  } catch { /* biarkan */ }
}

async function bukaAtur() {
  bukaLembar($('atur-folder-modal'));
  await renderAtur();
}
function tutupAtur() {
  if ($('atur-folder-modal').classList.contains('hidden')) return;
  tutupLembar($('atur-folder-modal'));
  muatRiwayat();
}
async function renderAtur() {
  const ul = $('atur-folder-daftar');
  try {
    const { folder } = await apiJson('/api/folder');
    state.folder = folder;
    ul.innerHTML = folder.length ? folder.map((f) => `
      <li class="baris-atur" data-id="${f.id}">
        <span class="pegangan" aria-label="Seret untuk mengurutkan" role="button" tabindex="-1">≡</span>
        <button type="button" class="nama-atur" data-atur="nama">${escapeHtml(f.nama)}</button>
        <button type="button" class="hapus-atur" data-atur="hapus" aria-label="Hapus folder ${escapeHtml(f.nama)}">${IKON_SAMPAH}</button>
      </li>`).join('') : '<li class="kosong-blok">Belum ada folder. Ketuk "+ Folder baru".</li>';
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
async function aksiAtur(e) {
  const b = e.target.closest('[data-atur]');
  if (!b) return;
  const li = b.closest('.baris-atur');
  const id = li.dataset.id;
  try {
    if (b.dataset.atur === 'ikon') { li.querySelector('.pilih-ikon').classList.toggle('hidden'); return; }
    if (b.dataset.atur === 'pilih-ikon') {
      await apiJson('/api/folder/' + id, { method: 'PATCH', body: JSON.stringify({ ikon: b.dataset.ikon }) });
    } else if (b.dataset.atur === 'nama') {
      const lama = b.textContent;
      const baru = await tanyaNama('Ganti nama folder', lama);
      if (!baru || baru === lama) return;
      await apiJson('/api/folder/' + id, { method: 'PATCH', body: JSON.stringify({ nama: baru }) });
    } else if (b.dataset.atur === 'hapus') {
      if (!(await konfirmasi('Hapus folder?', 'Obrolan di dalamnya tidak ikut terhapus, hanya pindah ke "Tanpa folder".'))) return;
      await apiJson('/api/folder/' + id, { method: 'DELETE' });
      toast('Folder dihapus. Obrolannya pindah ke Tanpa folder.');
    }
    await renderAtur();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
async function folderBaru() {
  const nama = await tanyaNama('Nama folder baru', '');
  if (!nama) return;
  try {
    const { id } = await apiJson('/api/folder', { method: 'POST', body: JSON.stringify({ nama }) });
    state.folder.push({ id, nama, ikon: '' });
    toast(`Folder "${nama}" dibuat.`);
    if (!$('atur-folder-modal').classList.contains('hidden')) await renderAtur();
    await muatRiwayat();
    return id;
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}
// Seret ≡ untuk mengurutkan; baris lain bergeser halus (FLIP)
function pasangSeretFolder() {
  const ul = $('atur-folder-daftar');
  let seret = null;
  const geserHalus = (pindah) => {
    const awal = new Map([...ul.children].map((x) => [x, x.getBoundingClientRect().top]));
    pindah();
    if (kurangiGerak()) return;
    [...ul.children].forEach((x) => {
      const d = awal.get(x) - x.getBoundingClientRect().top;
      if (d && x !== seret.li) x.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
    });
  };
  ul.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('.pegangan');
    if (!h) return;
    e.preventDefault();
    seret = { li: h.closest('li'), urutanAwal: [...ul.children].map((x) => x.dataset.id).join() };
    seret.li.classList.add('diseret');
    h.setPointerCapture(e.pointerId);
  });
  ul.addEventListener('pointermove', (e) => {
    if (!seret) return;
    const lain = [...ul.children].filter((x) => x !== seret.li && x.dataset.id);
    const sasaran = lain.find((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
    if (sasaran && seret.li.nextElementSibling !== sasaran) geserHalus(() => ul.insertBefore(seret.li, sasaran));
    else if (!sasaran && ul.lastElementChild !== seret.li) geserHalus(() => ul.appendChild(seret.li));
  });
  const lepas = async () => {
    if (!seret) return;
    const { li, urutanAwal } = seret;
    seret = null;
    li.classList.remove('diseret');
    const ids = [...ul.children].map((x) => x.dataset.id).filter(Boolean);
    if (ids.join() === urutanAwal) return;
    try { await apiJson('/api/folder/urutan', { method: 'POST', body: JSON.stringify({ ids }) }); muatRiwayat(); } catch (err) { if (err.message !== 'belum masuk') toast(err.message); }
  };
  ul.addEventListener('pointerup', lepas);
  ul.addEventListener('pointercancel', lepas);
}

function tutupMenuRiwayat() { document.querySelectorAll('.menu-riwayat').forEach((m) => m.classList.add('hidden')); }

// Membuka satu obrolan (dari riwayat, atau dari tombol "💬 Bahas" notifikasi agent)
async function bukaObrolanUI(id) {
  window.halamanLifi?.pilih('chat');
  const { obrolan, pesan, aksi = [] } = await apiJson('/api/obrolan/' + id);
  state.obrolanId = obrolan.id;
  lupakanFoto();
  tampilkanChips(false);
  const box = $('chat-messages');
  box.innerHTML = '';
  const sisaAksi = [...aksi];
  pesan.forEach((p) => {
    box.appendChild(p.peran === 'user' ? gelembungUser(p.isi, p.waktu) : gelembungLifi(p.isi, jamPendek(p.waktu), p.skill ? p.skill.split(',') : [], p.alat ? p.alat.split(',') : []));
    // struk muncul setelah balasan Li-Fi tempat struk itu dibuat
    if (p.peran === 'lifi') while (sisaAksi.length && sisaAksi[0].dibuat <= p.waktu) box.appendChild(kartuStruk(sisaAksi.shift()));
  });
  sisaAksi.forEach((a) => box.appendChild(kartuStruk(a)));
  gantiTab('chat');
  gulirBawah();
}

// Tombol "💬 Bahas" (tautan /?bahas=kunci): server membuat obrolan berisi pesan pembuka dari agent, lalu dibuka
async function bukaBahasUI(kunci) {
  try {
    const r = await apiJson('/api/agent/bahas', { method: 'POST', body: JSON.stringify({ kunci }) });
    if (!$('notif-modal').classList.contains('hidden')) tutupNotif();
    await muatRiwayat().catch(() => {});
    await bukaObrolanUI(r.id);
  } catch (err) { if (err.message !== 'belum masuk') toast(err.message); }
}

async function aksiRiwayat(e) {
  const btn = e.target.closest('button[data-aksi]');
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.aksi === 'menu') {
    const m = btn.parentElement.querySelector('.menu-riwayat');
    const buka = m.classList.contains('hidden');
    tutupMenuRiwayat();
    if (buka) {
      m.classList.remove('hidden', 'ke-atas');
      // Dekat tepi bawah daftar: buka ke atas supaya tidak terpotong
      const wadah = btn.closest('.riwayat-panel, #semua-daftar') || document.body;
      if (m.getBoundingClientRect().bottom > wadah.getBoundingClientRect().bottom - 4) m.classList.add('ke-atas');
    }
    return;
  }
  tutupMenuRiwayat();
  try {
    if (btn.dataset.aksi === 'buka') {
      await bukaObrolanUI(id);
    } else if (btn.dataset.aksi === 'pindah') {
      const tujuan = await pilihFolder(btn.dataset.folder || null);
      if (tujuan === undefined || tujuan === (btn.dataset.folder || null)) return;
      await apiJson('/api/obrolan/' + id, { method: 'PATCH', body: JSON.stringify({ folder_id: tujuan }) });
      const f = state.folder.find((x) => x.id === tujuan);
      toast(f ? `Dipindah ke ${f.nama}.` : 'Dipindah ke Tanpa folder.');
      await muatRiwayat();
      segarkanSemua();
    } else if (btn.dataset.aksi === 'sematkan') {
      await apiJson('/api/obrolan/' + id, { method: 'PATCH', body: JSON.stringify({ disematkan: btn.dataset.nilai === '1' }) });
      await muatRiwayat();
      segarkanSemua();
    } else if (btn.dataset.aksi === 'ubahnama') {
      const baru = await tanyaNama('Ubah nama obrolan', btn.dataset.judul);
      if (baru === null || baru === btn.dataset.judul) return;
      await apiJson('/api/obrolan/' + id, { method: 'PATCH', body: JSON.stringify({ judul: baru }) });
      await muatRiwayat();
      segarkanSemua();
    } else if (btn.dataset.aksi === 'hapus') {
      if (!(await konfirmasi('Hapus obrolan?', 'Obrolan akan dihapus permanen dari riwayat.'))) return;
      await apiJson('/api/obrolan/' + id, { method: 'DELETE' });
      if (state.obrolanId === id) obrolanBaru();
      toast('Obrolan dihapus.');
      await muatRiwayat();
      segarkanSemua();
    }
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}

// ------------------------------------------------------------------ tab, tema, pengaturan, toast
function tutupMenuPlus() {
  $('menu-plus').classList.add('hidden');
  $('btn-plus').setAttribute('aria-expanded', 'false');
}

function gantiTab(tab) {
  if (tab === 'dasbor') { bukaDasbor(); return; }
  if (tab === 'memori') { bukaMemori(); return; }
  tutupDasbor();
  tutupMemori();
  tutupAgent();
  tutupSemua();
  tutupPengaturan();
  state.tab = 'chat';
  tutupPanel();
  tutupPopover();
}

// Lembar bawah (Memori, Skill, Li-Fi Agent, Perlu kamu, Notifikasi, Pengaturan): naik saat dibuka (CSS),
// turun dulu sebelum disembunyikan saat ditutup
const kurangiGerak = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function bukaLembar(el) {
  clearTimeout(el._timerTutup);
  el.dispatchEvent(new Event('lembar:buka'));
  $('app').scrollTop = 0; // jaga-jaga: #app tidak boleh ikut tergulir
  el.classList.remove('menutup', 'hidden');
}
function tutupLembar(el) {
  if (el.classList.contains('hidden') || el.classList.contains('menutup')) return;
  if (kurangiGerak() || document.hidden) { el.classList.add('hidden'); return; }
  el.classList.add('menutup');
  el._timerTutup = setTimeout(() => { el.classList.add('hidden'); el.classList.remove('menutup'); }, el.id === 'tab-dasbor' ? 300 : 280);
}

// Memori & Li-Fi Agent: lembar yang menimpa halaman (dan panel) yang sedang terbuka, tanpa menggantinya
function bukaMemori() {
  tutupPopover();
  state.tab = 'memori';
  bukaLembar($('memori-modal'));
  gantiSubMemori(state.subMemori === 'skill' ? 'skill' : 'ingatan');
  muatMemori().then(renderMemori).catch(() => {});
  $('btn-tutup-memori').focus({ preventScroll: true });
}
function tutupMemori() {
  tutupLembar($('memori-modal'));
  if (state.tab === 'memori') state.tab = 'chat';
}
function bukaAgent(tab) {
  window.halamanLifi.pilih('rumah');
  if(typeof tab==='string'&&tab!=='rumah'&&!window.bolehRumahLifi?.())return; // tamu tidak boleh membuka panel pemilik
  if(typeof tab==='string'&&tab!=='rumah')window.rumahLifi.panel(tab,true);
}
function tutupAgent() { window.halamanLifi?.pilih('chat'); }
window.bolehRumahLifi=()=>!state.ibu&&!state.teman&&!state.pasangan&&!state.ibuPasangan&&$('lock-screen-overlay').classList.contains('hidden');
// Boleh LIHAT Rumah (semua peran yang masuk): tamu memakai mode hanya-lihat, tanpa data pemilik.
window.bolehLihatRumahLifi=()=>$('lock-screen-overlay').classList.contains('hidden');
window.saatHalamanLifi=halaman=>{
  tutupPanel();tutupDasbor();tutupPopover();tutupPengaturan();tutupMenuPlus();sesuaikanChat?.tutup(false,true);dikteChat?.batal();
  if(halaman==='rumah'){$('chat-input').blur();window.rumahLifi.buka('rumah');if(state.ibu||state.teman||state.pasangan||state.ibuPasangan)muatRumahTamu();else{muatPengingat();muatRingkasAgent();}}
  else window.rumahLifi.panel('rumah');
};

window.aksiRumahLifi = aksi => {
  // Tamu hanya boleh 'ngobrol' (tutup Rumah, fokus ke chat tamu sendiri). Draf pemilik
  // ("tugas saya", "keuangan saya") tidak boleh diisi ke chat-input tamu.
  if (state.ibu || state.teman || state.pasangan || state.ibuPasangan) { if (aksi !== 'ngobrol') return; }
  if (['aktivitas', 'pengaturan', 'pelajaran','weker'].includes(aksi)) {
    window.rumahLifi.panel(['pengaturan','weker'].includes(aksi) ? 'pengaturan' : 'aktivitas', true);
    if (aksi === 'pelajaran') $('agent-info').querySelector('.agent-pelajaran')?.scrollIntoView({ block: 'nearest' });
    return;
  }
  tutupAgent(); tutupPanel(); tutupDasbor(); tutupPengaturan();
  if (aksi === 'ingatan') { bukaMemori(); return; }
  const draf = { agenda: 'Bantu saya meninjau tugas dan agenda terdekat.', uang: 'Bantu saya meninjau kondisi keuangan saya.', kebiasaan: 'Bagaimana perkembangan kebiasaan saya?', cek: 'Apa yang perlu saya perhatikan dari aktivitas agent terakhir?', santai: 'Hai Li-Fi, saya ingin ngobrol santai.' };
  if (draf[aksi]) {
    if ($('chat-input').value.trim()) { toast('Draf Anda masih ada. Kirim atau simpan dahulu sebelum menyiapkan pertanyaan baru.'); }
    else { $('chat-input').value = draf[aksi]; $('chat-input').dispatchEvent(new Event('input', { bubbles: true })); }
  }
  $('chat-input').focus({ preventScroll: true });
};
function bukaPerlu() { bukaLembar($('perlu-modal')); $('btn-tutup-perlu').focus({ preventScroll: true }); muatRingkasAgent(); }
function tutupPerlu() { tutupLembar($('perlu-modal')); }

// Dasbor: lembar yang naik dari bawah di atas chat (obrolan tetap utuh di belakangnya)
function bukaDasbor() {
  tutupPanel();
  tutupPopover();
  $('chat-input').blur();
  bukaLembar($('tab-dasbor'));
  $('btn-dasbor').setAttribute('aria-expanded', 'true');
  if (state.ibu) { silangPose($('dasbor-mascot-slot'), 'interaksi', 'dasbor-sapa', 'mascot-img'); isiKartuIbu($('dasbor-ibu')); return; }
  if (state.teman) { silangPose($('dasbor-mascot-slot'), 'interaksi', 'dasbor-sapa', 'mascot-img'); isiDasborTeman(); return; }
  if (state.pasangan) { silangPose($('dasbor-mascot-slot'), 'interaksi', 'dasbor-sapa', 'mascot-img'); isiDasborPasangan(); return; }
  if (state.ibuPasangan) { silangPose($('dasbor-mascot-slot'), 'interaksi', 'dasbor-sapa', 'mascot-img'); isiDasborIbuPasangan(); return; }
  muatDasbor(false);
  muatRingkasAgent();
  isiAjakanPemilik();
}
function tutupDasbor() {
  const l = $('tab-dasbor');
  if (l.classList.contains('hidden') || l.classList.contains('menutup')) return;
  $('btn-dasbor').setAttribute('aria-expanded', 'false');
  tutupSemuaRahasia(); // langsung (tanpa animasi) karena Dasbor sudah menutup
  tutupLembar(l);
}

// Panel kiri: chat ikut bergeser ke kanan, panel diam di belakangnya
function bukaPanel() {
  tutupDasbor();
  tutupPopover();
  $('chat-input').blur();
  $('panel-kiri').inert = false;
  $('app').classList.add('panel-buka');
  $('tutup-panel').classList.remove('hidden');
  $('btn-panel').setAttribute('aria-expanded', 'true');
  muatRiwayat();
}
function tutupPanel() {
  const app = $('app');
  if (!app.classList.contains('panel-buka')) return;
  app.classList.remove('panel-buka');
  $('panel-kiri').inert = true;
  $('tutup-panel').classList.add('hidden');
  $('btn-panel').setAttribute('aria-expanded', 'false');
}
function pasangGeser() {
  let x0 = 0, y0 = 0, t0 = 0;
  let abaikan = false;
  document.addEventListener('touchstart', (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); abaikan = !!(e.target.closest && e.target.closest('pre, table, textarea, input, .lembar, .riwayat-panel, .modal, [role=dialog]')); }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if ($('lock-screen-overlay').classList.contains('hidden') === false) return;
    if (e.target.closest?.('.kepala-bisa-ditarik')) return; // Gestur kepala ditangani modul vertikal.
    if (e.target.closest?.('#settings-modal, #tab-dasbor, #agent-modal')) return; // Isi tidak menggerakkan panel di belakang.
    const t = e.changedTouches[0];
    const dx = t.clientX - x0, dy = t.clientY - y0;
    if (Date.now() - t0 > 700 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
    const lebar = window.innerWidth;
    const panelBuka = $('app').classList.contains('panel-buka');
    const dasborBuka = !$('tab-dasbor').classList.contains('hidden') && !$('tab-dasbor').classList.contains('menutup');
    if (panelBuka && dx < 0) tutupPanel();
    else if (!panelBuka && !dasborBuka && !abaikan && dx > 0) bukaPanel();
    else if (!panelBuka && !dasborBuka && !abaikan && dx < 0) bukaDasbor();
  }, { passive: true });
  window.pasangTarikLembar($('tab-dasbor'), $('tab-dasbor'), $('lembar-pegangan'), $('btn-tutup-dasbor'), { isi: true });
  document.querySelectorAll('.modal-lembar').forEach(root => {
    const permukaan = root.querySelector(':scope > .sheet-bawah, :scope > #form-skill');
    const tombol = permukaan?.querySelector('button[id^="btn-tutup-"]');
    if (tombol) window.pasangTarikLembar(root, permukaan, tombol.parentElement, tombol, { isi: root.id === 'settings-modal' });
  });
}

const mediaTerang = window.matchMedia('(prefers-color-scheme: light)');

function bacaTema() {
  try {
    const t = localStorage.getItem('lifi_tema') || 'auto';
    return t === 'beton' ? 'terang' : t === 'aspal' ? 'gelap' : t;
  } catch { return 'auto'; }
}

function terapkanTema(pilihan) {
  const terang = pilihan === 'terang' || (pilihan === 'auto' && mediaTerang.matches);
  document.documentElement.classList.toggle('gelap', !terang);
  document.querySelector('meta[name="theme-color"]').setAttribute('content', terang ? '#F4F1E8' : '#0C0C0C');
  document.querySelectorAll('.tema-btn').forEach((b) => {
    const aktif = b.dataset.tema === pilihan;
    b.className = 'tema-btn chip-filter justify-center';
    b.setAttribute('aria-pressed', aktif ? 'true' : 'false');
  });  const pt = document.getElementById('profil-tema');
  if (pt) pt.textContent = { auto: 'Ikut perangkat', terang: 'Terang', gelap: 'Gelap' }[pilihan] || '';
}

function pilihTema(pilihan) {
  try { localStorage.setItem('lifi_tema', pilihan); } catch { /* abaikan */ }
  terapkanTema(pilihan);
  poseSetelan('tema-silau', 1800);
}

const TEKS_PRIVASI = {
  ketat: 'Mode privasi: <strong>ketat</strong>. Nominal uang, nama tagihan, dan bagian Identitas tidak dikirim ke AI.',
  identitas: 'Mode privasi: <strong>sedang</strong>. Angka keuangan dikirim ke AI; bagian Identitas di Profil Saya tetap disembunyikan.',
  off: 'Mode privasi: <strong>mati</strong>. Semua data konteks dikirim ke AI.',
};

function poseSetelan(nama, kembali) {
  const el = $('pengaturan-maskot');
  if (!el) return;
  el.dataset.poseNama = nama;
  el.src = urlInteraksi(nama);
  clearTimeout(state.timerSetelan);
  if (kembali) state.timerSetelan = setTimeout(() => { el.dataset.poseNama = 'pengaturan-montir'; el.src = urlInteraksi('pengaturan-montir'); }, kembali);
}

async function bukaPengaturan() {
  poseSetelan('pengaturan-montir');
  bukaLembar($('settings-modal'));
  $('btn-tutup-pengaturan').focus();
  perbaruiStatusPush();
  tampilkanVersi();
  if (state.ibu) { terapkanHuruf(); isiKepalaProfil({ panggilan: 'Ibu' }); return; }
  if (state.teman) { terapkanHuruf(); muatProfil(); return; }
  if (state.pasangan) { terapkanHuruf(); isiKepalaProfil({ panggilan: 'kekasih bos' }); return; }
  if (state.ibuPasangan) { terapkanHuruf(); isiKepalaProfil({ panggilan: 'Ibu Dinda' }); return; }
  muatProfil();
  muatNilaiTeman();
  muatNilaiAkunPasangan();
  muatNilaiAkunIbuPasangan();
  muatPasskey();
  try {
    const info = await apiJson('/api/info');
    // Biaya AI bulan ini = agent + chat
    apiJson('/api/agent').then((d) => {
      const chat = info.biaya_chat ? info.biaya_chat.bulan_usd : 0;
      $('profil-biaya').textContent = `$${(d.biaya.bulan_usd + chat).toFixed(2)}`;
      state.biayaChat = info.biaya_chat;
    }).catch(() => {});
    $('info-otak').textContent = info.otak;
    $('info-privasi').innerHTML = TEKS_PRIVASI[info.privasi] || '';
    $('pengaturan-model').classList.toggle('hidden', !info.claude);
    tandaiModel(info.model);
    $('profil-model').textContent = { sonnet: 'Sonnet', haiku: 'Haiku' }[info.model] || 'Otomatis';
    tampilkanPagu(info.pagu);
  } catch { /* biarkan */ }
}

// ------------------------------------------------------------------ Profil (nama, panggilan, cara merespons)
const inisial = (t) => String(t || '').trim().split(/\s+/).slice(0, 2).map((x) => x[0] || '').join('').toUpperCase() || 'Li';
function isiKepalaProfil(p) {
  const nama = p.nama_lengkap || p.panggilan || 'Profil';
  $('profil-kepala-nama').textContent = nama;
  $('profil-kepala-panggil').textContent = p.panggilan && p.nama_lengkap ? `Dipanggil ${p.panggilan}` : '';
  $('profil-avatar').textContent = inisial(nama);
  $('profil-inisial').textContent = inisial(nama);
}
async function muatProfil() {
  if (state.ibu) { isiKepalaProfil({ panggilan: 'Ibu' }); return; }
  try {
    const p = await apiJson('/api/profil');
    state.profil = p;
    if (state.teman) { state.namaTeman = p.panggilan; segarkanHero(); }
    isiKepalaProfil(p);
    $('profil-nama').value = p.nama_lengkap;
    $('profil-panggilan').value = p.panggilan;
    $('profil-preferensi').value = p.preferensi;
    $('profil-ringkas').textContent = p.panggilan;
  } catch { /* biarkan */ }
}
async function simpanProfil() {
  const b = $('btn-simpan-profil');
  b.disabled = true;
  try {
    const p = await apiJson('/api/profil', { method: 'POST', body: JSON.stringify({ nama_lengkap: $('profil-nama').value, panggilan: $('profil-panggilan').value, preferensi: $('profil-preferensi').value }) });
    state.profil = p;
    if (state.teman) { state.namaTeman = p.panggilan; segarkanHero(); }
    isiKepalaProfil(p);
    $('profil-ringkas').textContent = p.panggilan;
    toast('Profil tersimpan. Li-Fi memakainya mulai pesan berikutnya.');
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  } finally {
    b.disabled = false;
  }
}
// Baris yang bisa dibuka-tutup di Profil (tinggi bergerak halus lewat grid)
function bukaTutupLipat(e) {
  const k = e.target.closest('.kepala-lipat');
  if (!k) return;
  const buka = k.parentElement.classList.toggle('buka');
  k.setAttribute('aria-expanded', String(buka));
}
async function tampilkanVersi() {
  try { const v = (await caches.keys()).filter((k) => /^lifi-v\d+$/.test(k)).sort((a, b) => +b.slice(6) - +a.slice(6))[0]; $('profil-versi').textContent = v || ''; } catch { /* tanpa cache */ }
}
async function perbaruiAplikasi() {
  toast('Memuat versi terbaru…');
  try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch { /* tetap muat ulang */ }
  setTimeout(() => location.reload(), 600);
}
function tutupPengaturan() { tutupLembar($('settings-modal')); }

function tandaiModel(model) {
  document.querySelectorAll('.model-btn').forEach((b) => {
    const aktif = b.dataset.model === model;
    b.className = 'model-btn kartu-model' + (b.dataset.model === 'otomatis' ? ' col-span-2' : '');
    b.setAttribute('aria-pressed', aktif ? 'true' : 'false');
  });
}

function tampilkanPagu(p) {
  if (!p) return;
  state.pagu = p;
  $('pagu-status').textContent = p.jeda
    ? `Tercapai: $${p.terpakai.toFixed(2)} dari $${p.pagu}. Sonnet dijeda, Otomatis memakai Haiku sampai bulan depan.`
    : `Bulan ini $${p.terpakai.toFixed(2)} dari $${p.pagu}. Lewat pagu, Otomatis memakai Haiku sampai bulan depan.`;
  if (p.jeda && $('profil-model').textContent === 'Otomatis') $('profil-model').textContent = 'Otomatis (Haiku)';
}
async function ubahPagu() {
  const isi = await tanyaNama('Pagu Sonnet per bulan (dolar AS)', String(state.pagu ? state.pagu.pagu : 5));
  if (isi === null) return;
  try {
    const r = await apiJson('/api/pengaturan', { method: 'PUT', body: JSON.stringify({ pagu_sonnet: Number(isi.replace(',', '.').replace('$', '')) }) });
    tampilkanPagu(r.pagu);
    toast(`Pagu Sonnet jadi $${r.pagu.pagu} per bulan.`);
  } catch (err) { if (err.message !== 'belum masuk') toast(err.message); }
}

async function pilihModel(model) {
  try {
    const r = await apiJson('/api/pengaturan', { method: 'PUT', body: JSON.stringify({ model }) });
    tandaiModel(model);
    $('info-otak').textContent = r.otak;
    $('profil-model').textContent = { sonnet: 'Sonnet', haiku: 'Haiku' }[model] || 'Otomatis';
    toast({ sonnet: 'Otak diganti ke Sonnet (lebih pintar, lebih mahal).', haiku: 'Otak diganti ke Haiku (cepat & hemat).' }[model] || 'Otak otomatis: Sonnet untuk analisis, gambar & pesan panjang; Haiku untuk catatan harian & obrolan ringan.');
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}

// Konfirmasi berupa kartu kertas (pengganti confirm bawaan browser)
function konfirmasi(judul, isi, tombol = 'Hapus') {
  return new Promise((selesai) => {
    $('konf-judul').textContent = judul;
    $('konf-isi').textContent = isi;
    $('konf-ya').textContent = tombol;
    const m = $('modal-konfirmasi');
    m.classList.remove('hidden');
    const tutup = (hasil) => { m.classList.add('hidden'); $('konf-ya').onclick = null; $('konf-batal').onclick = null; selesai(hasil); };
    $('konf-ya').onclick = () => tutup(true);
    $('konf-batal').onclick = () => tutup(false);
  });
}

// Kartu yang sama dipakai untuk meminta satu baris teks; hasil null = batal atau kosong
function tanyaNama(judul, nilai, opsi = {}) {
  return new Promise((selesai) => {
    const i = $('konf-input');
    $('konf-judul').textContent = judul;
    $('konf-isi').textContent = '';
    $('konf-ya').textContent = opsi.tombol || 'Simpan'; $('konf-ya').classList.remove('btn-ya-merah'); $('konf-ya').classList.add('btn-simpan');
    i.value = nilai; i.classList.remove('hidden');
    const m = $('modal-konfirmasi');
    m.classList.remove('hidden');
    i.focus(); i.select();
    const tutup = (hasil) => {
      m.classList.add('hidden'); i.classList.add('hidden'); $('konf-ya').classList.add('btn-ya-merah'); $('konf-ya').classList.remove('btn-simpan');
      $('konf-ya').onclick = null; $('konf-batal').onclick = null; i.onkeydown = null;
      selesai(hasil);
    };
    const isi = () => i.value.trim() || (opsi.kosongBoleh ? '' : null); // kosongBoleh: Simpan kosong = '' (Batal tetap null)
    $('konf-ya').onclick = () => tutup(isi());
    $('konf-batal').onclick = () => tutup(null);
    i.onkeydown = (e) => { if (e.key === 'Enter') tutup(isi()); };
  });
}

function toast(pesan) {
  $('pwa-toast-text').textContent = pesan;
  $('pwa-toast').classList.remove('hidden');
  clearTimeout(state.timerToast);
  state.timerToast = setTimeout(() => $('pwa-toast').classList.add('hidden'), 2600);
}

// ------------------------------------------------------------------ notifikasi
const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);
const bisaPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const modeAplikasi = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function b64uKeBytes(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

async function swSiap() {
  return Promise.race([navigator.serviceWorker.ready, new Promise((_, gagal) => setTimeout(() => gagal(new Error('service worker belum siap')), 5000))]);
}

async function langgananSaatIni() {
  if (!bisaPush() || Notification.permission !== 'granted') return null;
  try { return await (await swSiap()).pushManager.getSubscription(); } catch { return null; }
}

async function perbaruiStatusPush() {
  const st = $('push-status');
  ['btn-push-aktif', 'btn-push-tes', 'btn-push-mati'].forEach((id) => $(id).classList.add('hidden'));
  if (!bisaPush()) {
    st.textContent = iPhone && !modeAplikasi()
      ? 'Buka Li-Fi dari ikon di Layar Utama dulu (Safari → Bagikan → Tambah ke Layar Utama), baru notifikasi bisa diaktifkan.'
      : 'Perangkat ini belum mendukung notifikasi web. Di iPhone butuh iOS 16.4 ke atas dan Li-Fi dibuka dari Layar Utama.';
    return;
  }
  if (Notification.permission === 'denied') {
    st.textContent = 'Izin notifikasi ditolak. Buka Pengaturan iPhone → Notifikasi → Li-Fi, lalu izinkan.';
    return;
  }
  if (await langgananSaatIni()) {
    st.innerHTML = state.teman ? '<strong>Aktif</strong> di HP ini. Pengingat jadwal dan ajakan nongkrong masuk ke sini.'
      : '<strong>Aktif</strong> di HP ini. Ringkasan pagi/malam, pengingat, dan rekap mingguan masuk ke sini.';
    $('btn-push-tes').classList.remove('hidden');
    $('btn-push-mati').classList.remove('hidden');
  } else {
    st.textContent = 'Belum aktif di HP ini.';
    $('btn-push-aktif').classList.remove('hidden');
  }
}

async function simpanLangganan(sub) {
  await apiJson('/api/push/langganan', {
    method: 'POST',
    body: JSON.stringify({ ...sub.toJSON(), perangkat: iPhone ? 'iPhone' : 'Browser' }),
  });
}

async function aktifkanPush() {
  try {
    // iOS: izin harus diminta langsung dari ketukan, jadi ini panggilan pertama
    const izin = await Notification.requestPermission();
    if (izin !== 'granted') { toast('Izin notifikasi tidak diberikan.'); return perbaruiStatusPush(); }
    const { kunci } = await apiJson('/api/push/kunci');
    const reg = await swSiap();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uKeBytes(kunci) });
    await simpanLangganan(sub);
    toast('Notifikasi Li-Fi aktif 🔔');
  } catch (err) {
    if (err.message !== 'belum masuk') toast('Gagal mengaktifkan: ' + err.message);
  }
  perbaruiStatusPush();
}

async function matikanPush() {
  const sub = await langgananSaatIni();
  if (sub) {
    await apiJson('/api/push/berhenti', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  toast('Notifikasi dimatikan di HP ini.');
  perbaruiStatusPush();
}

async function tesPush() {
  try {
    const r = await apiJson('/api/push/tes', { method: 'POST', body: '{}' });
    toast(r.terkirim ? 'Tes dikirim. Tunggu beberapa detik…' : 'Tes tersimpan, tapi belum ada HP yang menerima.');
    muatNotif().catch(() => {});
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}

// Jaga server tetap punya langganan terbaru (mis. setelah iOS memperbarui endpoint)
async function sinkronPush() {
  const sub = await langgananSaatIni();
  if (sub) simpanLangganan(sub).catch(() => {});
}

function perbaruiLencanaNotif(n) {
  const l = $('notif-lencana');
  l.textContent = n > 9 ? '9+' : String(n);
  l.classList.toggle('hidden', !n);
  $('titik-panel').classList.toggle('hidden', !n);
  $('btn-notif').setAttribute('aria-label', n ? `Kotak notifikasi, ${n} belum dibaca` : 'Kotak notifikasi');
}

async function muatNotif() {
  const d = await apiJson('/api/notif');
  perbaruiLencanaNotif(d.belum);
  if (!state.profil && !state.ibu && !state.teman && !state.pasangan && !state.ibuPasangan) muatProfil();
  if (state.ibu) $('profil-inisial').textContent = 'I';
  muatRingkasAgent();
  return d;
}

function kartuNotif(n) {
  const kelasTombol = 'btn-kecil';
  const tombol = n.tombol.map((t, i) => (t.jenis === 'buka'
    ? `<a href="${escapeHtml(t.url)}" ${/^https?:/i.test(t.url) ? 'target="_blank" rel="noopener"' : ''} class="${kelasTombol} btn-garis" style="flex:none;padding:0 14px">${escapeHtml(t.label)}</a>`
    : `<button type="button" data-notif="${n.id}" data-i="${i}" ${t.dipakai ? 'disabled' : ''} class="${kelasTombol} btn-garis-hijau disabled:opacity-60" style="flex:none;padding:0 14px">${t.dipakai ? '✓ ' : ''}${escapeHtml(t.label)}</button>`)).join('');
  const klik = n.klik ? `<a href="${escapeHtml(n.klik)}" ${/^https?:/i.test(n.klik) ? 'target="_blank" rel="noopener"' : ''} class="px-3 py-2 text-xs font-bold underline">Buka ↗</a>` : '';
  return `<li id="notif-${n.id}" class="kartu-kertas p-3.5 transition-shadow">
    <div class="flex items-start gap-2">
      <span class="text-lg leading-none" aria-hidden="true">${n.emoji}</span>
      <div class="min-w-0 flex-1">
        <p class="font-bold text-sm leading-snug">${escapeHtml(n.judul)}${n.dibaca ? '' : ' <span class="ml-1 align-middle inline-block w-2 h-2 rounded-full" style="background:var(--merah)" aria-label="baru"></span>'}</p>
        <p class="text-[11px] mt-0.5" style="color:#6B6B66">${labelHari(n.dibuat)} · ${jamPendek(n.dibuat)}</p>
      </div>
    </div>
    <p class="mt-2 text-sm leading-relaxed whitespace-pre-line break-words">${escapeHtml(n.pesan)}</p>
    ${tombol || klik ? `<div class="mt-2.5 flex flex-wrap items-center gap-2">${tombol}${klik}</div>` : ''}
  </li>`;
}

async function bukaNotif(sorotId) {
  if (sorotId) fetch(`/api/notif/${encodeURIComponent(sorotId)}/buka`, { method: 'POST', credentials: 'same-origin' }).catch(() => {});
  tutupPengaturan();
  bukaLembar($('notif-modal'));
  $('btn-tutup-notif').focus({ preventScroll: true });
  const ul = $('notif-daftar');
  if (!ul.children.length) ul.innerHTML = '<li class="text-sm opacity-80" style="color: var(--text-main);">Memuat…</li>';
  try {
    const [d, sub] = await Promise.all([muatNotif(), langgananSaatIni()]);
    $('notif-ajakan').classList.toggle('hidden', !!sub);
    ul.innerHTML = d.daftar.length ? d.daftar.map(kartuNotif).join('')
      : '<li class="text-sm opacity-80 py-6 text-center" style="color: var(--text-main);">Belum ada notifikasi. Ringkasan pagi, pengingat, dan rekap mingguan nanti muncul di sini.</li>';
    if (d.belum) {
      api('/api/notif/baca', { method: 'POST', body: '{}' }).catch(() => {});
      perbaruiLencanaNotif(0);
    }
    if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
    const el = sorotId && document.getElementById('notif-' + sorotId);
    if (el) {
      el.scrollIntoView({ block: 'start' });
      el.classList.add('ring-4', 'ring-lakban');
      setTimeout(() => el.classList.remove('ring-4', 'ring-lakban'), 2500);
    }
  } catch (err) {
    if (err.message !== 'belum masuk') ul.innerHTML = `<li class="text-sm" style="color: var(--text-main);">${escapeHtml(err.message)}</li>`;
  }
}
function tutupNotif() { tutupLembar($('notif-modal')); }

async function tombolNotif(e) {
  const b = e.target.closest('button[data-notif]');
  if (!b || b.disabled) return;
  const label = b.textContent;
  b.disabled = true;
  b.textContent = '⏳ ' + label;
  try {
    const r = await apiJson(`/api/notif/${b.dataset.notif}/tombol/${b.dataset.i}`, { method: 'POST', body: '{}' });
    b.textContent = '✓ ' + label;
    toast(r.pesan || 'Siap, sudah dijalankan.');
  } catch (err) {
    b.textContent = label;
    b.disabled = /sudah dipakai/.test(err.message);
    if (err.message !== 'belum masuk') toast(err.message);
  }
}

// ------------------------------------------------------------------ tab pengingat
const G = (d) => `<svg class="ikon-garis" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IKON_G = {
  matahari: G('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>'),
  bulan: G('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>'),
  batang: G('<path d="M5 20v-6M12 20V5M19 20v-9"/>'),
  kartu: G('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10.5h18M7 15h3"/>'),
  target: G('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>'),
  nada: G('<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="16" r="2"/>'),
  hujan: G('<path d="M7 15a4 4 0 0 1 .5-7.9A5 5 0 0 1 17 8a3.5 3.5 0 0 1 0 7H7Z"/><path d="M9 18v2M13 18v2"/>'),
  dompet: G('<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><path d="M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5Z"/>'),
  kalender: G('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  jam: G('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  tugas: G('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="m9 11 2 2 4-4M9 17h6"/>'),
  rumah: G('<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8Z"/>'),
  struk: G('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/>'),
  payung: G('<path d="M4 12a8 8 0 0 1 16 0H4ZM12 12v6a2 2 0 0 0 4 0"/>'),
  kampus: G('<path d="M3 9l9-5 9 5-9 5-9-5ZM7 11.5V16c2 2 8 2 10 0v-4.5"/>'),
  orang: G('<circle cx="9" cy="9" r="3"/><path d="M3 19c0-3 3-5 6-5s6 2 6 5M16 6a3 3 0 0 1 0 6M18 14c2 .6 3 2.2 3 5"/>'),
  pin: G('<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11Z"/><circle cx="12" cy="10" r="2"/>'),
  weker: G('<circle cx="12" cy="13" r="7"/><path d="M12 9v4l2.5 1.5M5 4 3 6M19 4l2 2"/>'),
};
const IKON_JADWAL = { ringkasan_pagi: 'matahari', ringkasan_malam: 'bulan', rekap_mingguan: 'batang', tagihan_bulanan: 'kartu', patroli: 'target', berita: 'nada', radar_hujan: 'hujan', penjaga_uang: 'dompet', cek_kuliah: 'kalender', waktu_kosong: 'jam', pecah_tugas: 'tugas', saran_pulang: 'rumah', kalender_islam: 'bulan', catat_belanja: 'struk', hujan_berangkat: 'payung', tiba_kampus: 'kampus', tiba_kos_teman: 'orang', mode_wanasari: 'rumah', agent: 'target', pengawal_tugas: 'tugas', cek_akhir_pekan: 'kalender' };
const IKON_KELOMPOK = { rutin: 'jam', patroli: 'target', lokasi: 'pin', agent: 'tugas' };

const KELOMPOK_JADWAL = [
  ['agent', 'Agent Li-Fi', 'Mengawal tugas, uang, dan kebiasaan; belajar dari pengalaman. Dicek tiap 15 menit.'],
  ['rutin', 'Rutin', 'Dikirim ±2 menit setelah jam yang tertulis.'],
  ['patroli', 'Patroli', 'Dicek berkala di dalam jendela patroli; notifikasi hanya kalau ada yang perlu.'],
  ['lokasi', 'Pemicu lokasi', 'Berjalan saat Shortcut lokasi melapor.'],
];

async function muatJadwalLifi() {
  const box = $('jadwal-lifi');
  try {
    const { jadwal } = await apiJson('/api/jadwal');
    const patroliNyala = (jadwal.find((j) => j.kunci === 'patroli') || {}).aktif;
    box.innerHTML = KELOMPOK_JADWAL.map(([k, judul, catatan]) => `
      <${k === 'agent' ? 'div' : 'details class="lipat-jadwal"'}>
        <${k === 'agent' ? 'h3' : 'summary'} class="judul-kalcer text-xl judul-ikon">${IKON_G[IKON_KELOMPOK[k]] || ''}${judul}</${k === 'agent' ? 'h3' : 'summary'}>
        <p class="text-xs mb-2" style="color: var(--text-muted);">${catatan}</p>
        <div class="kartu-kertas">
          ${jadwal.filter((j) => j.kelompok === k).map((j, i) => {
            const redup = k === 'patroli' && j.kunci !== 'patroli' && !patroliNyala;
            return `<div class="flex items-center gap-3 p-3 ${i ? 'garis-atas-putus' : ''} ${redup ? 'opacity-60' : ''}">
              <span class="leading-none" aria-hidden="true">${IKON_G[IKON_JADWAL[j.kunci]] || IKON_G.jam}</span>
              <div class="flex-1 min-w-0">
                <p class="font-bold leading-tight">${escapeHtml(j.nama)}</p>
                ${j.keterangan ? `<p class="text-xs mt-0.5 break-words" style="color:#6B6B66;">${escapeHtml(j.keterangan)}</p>` : ''}
                ${j.galat ? `<p class="text-xs mt-0.5 font-bold" style="color:var(--merah)">Gagal: ${escapeHtml(j.galat)}</p>` : ''}
                ${redup ? '<p class="text-xs mt-0.5" style="color:#6B6B66;">Ikut mati karena Patroli Li-Fi mati.</p>' : ''}
              </div>
              <button type="button" data-saklar="${j.kunci}" role="switch" aria-checked="${j.aktif}" aria-label="${escapeHtml(j.nama)}"
                class="saklar ${j.aktif ? 'nyala' : ''}"><span></span><b class="sr-only">${j.aktif ? 'ON' : 'OFF'}</b></button>
            </div>`;
          }).join('')}
        </div>
      </${k === 'agent' ? 'div' : 'details'}>`).join('');
  } catch (err) {
    if (err.message !== 'belum masuk') box.innerHTML = `<p class="text-sm" style="color:var(--merah)">${escapeHtml(err.message)}</p>`;
  }
}

// Meter biaya, sesi mendatang, dan jurnal agent (semua yang dipikirkan & dilakukan agent)
const LABEL_PELAJARAN = { aktif: 'Aktif', usulan: 'Usulan', dibatalkan: 'Dimatikan', dicabut: 'Dicabut', ditolak: 'Ditolak', digabung: 'Digabung', diganti: 'Diganti' };
const TINDAK_PELAJARAN = { aktif: [['matikan', 'Matikan']], usulan: [['terapkan', '✅ Terapkan'], ['tolak', '❌ Tolak']], dibatalkan: [['aktifkan', 'Aktifkan lagi']], dicabut: [['aktifkan', 'Aktifkan lagi']] };

async function tindakPelajaran(e) {
  const btn = e.target.closest('[data-pelajaran]');
  if (!btn) return;
  btn.disabled = true;
  try {
    const r = await apiJson(`/api/agent/pelajaran/${btn.dataset.pelajaran}`, { method: 'POST', body: JSON.stringify({ tindak: btn.dataset.tindak }) });
    toast(r.pesan || 'Tersimpan');
    if (btn.closest('#perlu-daftar')) muatRingkasAgent(); else await muatAgent();
  } catch (err) {
    btn.disabled = false;
    toast(err.message);
  }
}
document.addEventListener('click', tindakPelajaran);

// Rumah tamu: blok generik saja (tanpa /api/agent, tanpa /api/agent/ringkas).
// Sengaja TIDAK memanggil muatPengingat()/muatAgent(): catch muatAgent() menjalankan
// rumahLifi.gagal() yang akan menghapus blok tamu yang baru dimuat.
async function muatRumahTamu() {
  try { window.rumahLifi.dataTamu(await apiJson('/api/rumah-tamu')); }
  catch { window.rumahLifi.gagal(); }
}

// Ikon (!) di halaman awal + lembar "Perlu kamu" (usulan yang butuh ✅), streak, dan baris Li-Fi Agent di Dasbor
async function muatRingkasAgent() {
  if (state.ibu || state.teman || state.pasangan || state.ibuPasangan) return;
  try {
    const d = await apiJson('/api/agent/ringkas');
    window.rumahLifi.ringkas(d);
    $('btn-perlu').classList.toggle('hidden', !d.perlu.length);
    $('perlu-daftar').innerHTML = d.perlu.map((x) => `<li class="perlu-baris"><p class="perlu-nama">${escapeHtml(x.judul)}</p><p class="perlu-pesan">${escapeHtml(x.pesan)}</p>
      <div class="perlu-tombol"><button type="button" class="btn-perlu" data-pelajaran="${escapeHtml(x.id)}" data-tindak="terapkan">✅ Terapkan</button><button type="button" class="btn-perlu" data-pelajaran="${escapeHtml(x.id)}" data-tindak="tolak">Tolak</button></div></li>`).join('');
    if (!d.perlu.length) tutupPerlu();
    $('kartu-streak').classList.toggle('hidden', !d.kebiasaan.length);
    $('streak-daftar').innerHTML = d.kebiasaan.map((k) => {
      const tingkat = !k.streak ? 'mati' : k.streak < 3 ? 'kecil' : k.streak < 7 ? 'sedang' : k.streak < 30 ? 'besar' : 'biru';
      const redup = k.streak && k.hari_ini !== 'sudah' ? ' redup' : '';
      const ket = !k.streak ? 'Mulai lagi hari ini' : k.hari_ini === 'sudah' ? 'Hari ini beres' : 'Hari ini belum';
      const titik = k.tujuh.map((st) => `<span class="titik-streak t-${escapeHtml(st)}" title="${escapeHtml(st)}"></span>`).join('');
      return `<li class="streak-baris"><span class="api api-${tingkat}${redup}" aria-hidden="true">${SVG_API}</span>
        <div class="min-w-0 flex-1"><p class="streak-nama">${escapeHtml(k.nama)} · ${k.streak ? k.streak + ' hari' : 'putus'}</p>
        <p class="streak-ket">${ket}</p><div class="streak-titik">${titik}</div></div></li>`;
    }).join('');
    $('agent-ringkas-teks').textContent = d.sesi_pekan ? `· ${d.sesi_pekan} sesi 7 hari ke depan` : '';
  } catch { /* kartu tetap tersembunyi */ }
}
const SVG_API = '<svg viewBox="0 0 24 32"><path class="api-luar" d="M12 1c1 5 7 8 7 16a7 7 0 0 1-14 0c0-4 2-6 3-8 0 3 1 4 2 4 0-5 1-9 2-12Z"/><path class="api-dalam" d="M12 16c.5 3 3.5 4 3.5 8a3.5 3.5 0 0 1-7 0c0-2 1-3 1.5-4 .3 1.2.8 1.6 1.2 1.6 0-2.4.3-4.2.8-5.6Z"/></svg>';

function kartuBiayaChat(c) {
  if (!c) return '';
  const nama = (m) => (m === 'sonnet' ? 'Sonnet' : 'Haiku');
  const model = (c.per_model || []).map((m) => `${nama(m.model)} ${m.pesan} pesan $${m.usd.toFixed(3)}`).join(' · ');
  const rb = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)} rb` : String(n || 0));
  // Rincian teknis tertutup secara bawaan: token per jenis, untuk melihat hasil penghematan cache
  const rinci = (c.per_model || []).map((m) => {
    const total = (m.masuk || 0) + (m.cache_baca || 0) + (m.cache_tulis || 0);
    const persen = total ? Math.round((m.cache_baca || 0) / total * 100) : 0;
    return `<p class="mt-1"><b>${nama(m.model)}</b> · ${m.panggilan || 0} panggilan AI · ${m.cari || 0} pencarian web<br>
      Dibaca dari cache ${rb(m.cache_baca)} (${persen}%) · ditulis ke cache ${rb(m.cache_tulis)} · token biasa ${rb(m.masuk)} · jawaban ${rb(m.keluar)}</p>`;
  }).join('');
  return `<div class="kartu-kertas p-3 mt-2"><p class="text-sm font-bold">Biaya chat bulan ini</p>
    <p class="text-xs mt-0.5" style="color:var(--text-muted)">$${c.bulan_usd.toFixed(3)} · ${c.bulan_pesan} pesan · hari ini $${c.hari_usd.toFixed(3)} (${c.hari_pesan} pesan)${model ? '<br>' + model : ''}</p>
    ${rinci ? `<details class="rincian-teknis"><summary>Rincian teknis</summary><div class="text-xs" style="color:var(--text-muted)">${rinci}
      <p class="mt-1">Makin besar bagian "dibaca dari cache", makin hemat.</p></div></details>` : ''}</div>`;
}

let muatAgentUrutan = 0;
async function muatAgent() {
  const urutan = ++muatAgentUrutan;
  const el = $('agent-info');
  if (!el) return;
  try {
    const [d, info] = await Promise.all([apiJson('/api/agent'), apiJson('/api/info').catch(() => ({}))]);
    if (urutan !== muatAgentUrutan) return;
    window.rumahLifi.data(d);
    state.biayaChat = info.biaya_chat || state.biayaChat;
    const b = d.biaya;
    const persen = Math.min(100, Math.round(b.bulan_usd / b.batas.bulanan * 100));
    const jam = (w) => new Date(w).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    el.innerHTML = `
      <div class="kartu-kertas p-3">
        <p class="text-sm font-bold">Biaya AI agent bulan ini</p>
        <p class="text-xs mt-0.5" style="color:var(--text-muted)">$${b.bulan_usd.toFixed(4)} dari batas $${b.batas.bulanan} · hari ini $${b.hari_usd.toFixed(4)} (batas $${b.batas.harian}) · ${b.bulan_panggilan} panggilan</p>
        <div class="agent-meter" role="progressbar" aria-valuenow="${persen}" aria-valuemin="0" aria-valuemax="100"><span style="width:${persen}%"></span></div>
      </div>
      ${kartuBiayaChat(state.biayaChat)}
      ${d.sesi.length ? `<div class="kartu-kertas p-3 mt-2"><p class="text-sm font-bold mb-1">Sesi kerja mendatang</p>
        ${d.sesi.map((s) => `<p class="text-xs py-0.5">${escapeHtml(s.waktu)} · ${escapeHtml(s.nama)}</p>`).join('')}</div>` : ''}
      ${(d.pelajaran || []).length ? `<div class="kartu-kertas p-3 mt-2"><p class="text-sm font-bold mb-1">🧠 Pelajaran agent</p>
        ${d.pelajaran.map((p) => `<div class="agent-pelajaran garis-atas-putus py-1.5">
          <p class="text-xs"><span class="agent-status agent-status-${escapeHtml(p.status)}">${escapeHtml(LABEL_PELAJARAN[p.status] || p.status)}</span> ${escapeHtml(p.teks)}</p>
          <div class="flex gap-1.5 mt-1">${(TINDAK_PELAJARAN[p.status] || []).map(([t, l]) => `<button type="button" class="tombol-kecil" data-pelajaran="${escapeHtml(p.id)}" data-tindak="${t}">${l}</button>`).join('')}</div>
        </div>`).join('')}</div>` : ''}
      ${(d.fitur || []).length ? `<div class="kartu-kertas p-3 mt-2"><p class="text-sm font-bold mb-1">💡 Usulan fitur</p>
        ${d.fitur.map((f) => `<p class="text-xs py-1 garis-atas-putus">${f.issue_url ? `<a href="${escapeHtml(f.issue_url)}" target="_blank" rel="noopener" class="underline">${escapeHtml(f.judul)}</a>` : escapeHtml(f.judul)}
          <span style="color:var(--text-muted)"> · ${f.sumber === 'chat' ? 'dari chat · ' : ''}${f.status === 'issue' ? 'di GitHub' : f.status === 'gagal' ? 'belum terkirim ke GitHub' : f.status === 'ditutup' ? 'dibatalkan' : 'baru'}</span></p>`).join('')}</div>` : ''}
      <details class="kartu-kertas p-3 mt-2 agent-jurnal"><summary class="text-sm font-bold">Jurnal agent (${d.jurnal.length})</summary>
        ${d.jurnal.map((j) => `<p class="text-xs py-1 garis-atas-putus"><span style="color:var(--text-muted)">${jam(j.waktu)} · ${escapeHtml(j.jenis)}</span><br>${escapeHtml(j.isi)}</p>`).join('') || '<p class="text-xs" style="color:var(--text-muted)">Belum ada catatan.</p>'}
      </details>`;
  } catch (err) {
    if (urutan !== muatAgentUrutan) return;
    window.rumahLifi.gagal();
    if (err.message !== 'belum masuk') el.innerHTML = `<p class="text-xs" style="color:var(--merah)">${escapeHtml(err.message)}</p>`;
  }
}

async function saklarJadwal(e) {
  const btn = e.target.closest('[data-saklar]');
  if (!btn) return;
  const nyala = btn.getAttribute('aria-checked') !== 'true';
  btn.disabled = true;
  try {
    await apiJson(`/api/jadwal/${btn.dataset.saklar}`, { method: 'PATCH', body: JSON.stringify({ aktif: nyala }) });
    await muatJadwalLifi();
  } catch (err) {
    btn.disabled = false;
    toast(err.message);
  }
}

async function muatPengingat() {
  muatJadwalLifi();
  muatAgent();
  const box = $('pengingat-daftar');
  try {
    const d = await apiJson('/api/pengingat');
    if (!d.pengingat.length) {
      box.innerHTML = '<p class="text-sm p-3 kotak-putus" style="color: var(--text-muted);">Belum ada pengingat. Coba chat: "ingatkan aku tidur jam 2".</p>';
      return;
    }
    box.innerHTML = d.pengingat.map((p) => `
      <div class="kartu-kertas p-3.5 flex gap-3 items-start">
        <div class="flex-1 min-w-0">
          <p class="judul-kalcer text-xl leading-tight">${escapeHtml(p.judul)}</p>
          <p class="text-xs mt-1"><span class="lencana-kuning-kecil">${escapeHtml(p.berikutnya)}</span> · ${escapeHtml(p.ulang)}</p>
          <p class="text-sm mt-1.5 leading-snug break-words" style="color:#4a4a46;">${escapeHtml(p.pesan)}</p>
        </div>
        <button type="button" data-hapus-pengingat="${p.id}" aria-label="Batalkan pengingat ${escapeHtml(p.judul)}"
          class="btn-kecil btn-garis-merah" style="flex:none;padding:0 12px">${IKON_SAMPAH}</button>
      </div>`).join('');
  } catch (err) {
    if (err.message !== 'belum masuk') box.innerHTML = `<p class="text-sm" style="color:var(--merah)">${escapeHtml(err.message)}</p>`;
  }
}

// Ketuk 🗑️ sekali -> minta konfirmasi; ketuk lagi dalam 4 detik -> batalkan
async function hapusPengingatTab(e) {
  const btn = e.target.closest('[data-hapus-pengingat]');
  if (!btn) return;
  if (!btn.dataset.yakin) {
    btn.dataset.yakin = '1';
    btn.textContent = 'Yakin?';
    btn.classList.add('btn-ya-merah');
        setTimeout(() => { if (btn.isConnected && btn.dataset.yakin) { delete btn.dataset.yakin; btn.innerHTML = IKON_SAMPAH; btn.classList.remove('btn-ya-merah'); } }, 4000);
    return;
  }
  btn.disabled = true;
  try {
    await apiJson(`/api/pengingat/${btn.dataset.hapusPengingat}`, { method: 'DELETE' });
    muatPengingat();
  } catch (err) {
    btn.disabled = false;
    toast(err.message);
  }
}

// ------------------------------------------------------------------ skill
function gantiSubMemori(sub) {
  state.subMemori = sub;
  document.querySelectorAll('.sub-memori').forEach((b) => b.setAttribute('aria-selected', b.dataset.sub === sub ? 'true' : 'false'));
  $('panel-ingatan').classList.toggle('hidden', sub !== 'ingatan');
  $('panel-skill').classList.toggle('hidden', sub !== 'skill');
  if (sub === 'skill') muatSkillUI().catch((err) => { if (err.message !== 'belum masuk') toast(err.message); });
}

async function muatSkillUI() {
  const d = await apiJson('/api/skills');
  state.skill = d;
  renderSkill();
}

const IKON_KOPER = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="7" width="17" height="12" rx="2"/><path d="M9 7V5h6v2M3.5 12.5h17"/></svg>';
const IKON_PENSIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19l-4 1Z"/></svg>';

function kartuSkill(k) {
  return `<div class="kartu-kertas p-3.5 ${k.aktif ? '' : 'redup-kartu'}">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <h3 class="judul-kalcer text-xl leading-tight">${escapeHtml(k.nama)}</h3>
        <div class="flex flex-wrap gap-1.5 mt-1">
          <span class="pil-kategori" style="margin-top:0">${escapeHtml(k.slug)}</span>
          ${k.diubah ? '<span class="pil-kuning" style="font-size:11px;padding:1px 8px">diubah</span>' : ''}
        </div>
      </div>
      <button type="button" role="switch" aria-checked="${k.aktif}" aria-label="${k.aktif ? 'Matikan' : 'Nyalakan'} ${escapeHtml(k.nama)}" data-skill-alih="${escapeHtml(k.slug)}" class="saklar ${k.aktif ? 'nyala' : ''}"><span></span></button>
    </div>
    <p class="mt-2 text-sm leading-snug"><b>Pemicu:</b> ${escapeHtml(k.pemicu)}</p>
    <div class="flex justify-end mt-2">
      <button type="button" data-skill-edit="${escapeHtml(k.slug)}" class="btn-kecil btn-garis" style="flex:none;padding:0 14px">${IKON_PENSIL}Edit</button>
    </div>
  </div>`;
}

function renderSkill() {
  const d = state.skill;
  if (!d) return;
  $('skill-jumlah').textContent = d.skills.length;
  $('skill-jumlah-aktif').textContent = d.skills.filter((k) => k.aktif).length;
  $('skill-daftar').innerHTML = d.kategori.map((kat) => {
    const isi = d.skills.filter((k) => k.kategori === kat);
    if (!isi.length) return '';
    return `<div class="flex flex-col gap-3"><h4 class="kepala-kelompok" style="margin:0">${IKON_KOPER}<span>${escapeHtml(kat)}</span><span style="color: var(--text-muted); font-weight:600">${isi.length}</span></h4>${isi.map(kartuSkill).join('')}</div>`;
  }).join('');
}

async function aksiSkillDaftar(e) {
  const alih = e.target.closest('[data-skill-alih]');
  const edit = e.target.closest('[data-skill-edit]');
  if (edit) return bukaEditorSkill(edit.dataset.skillEdit);
  if (!alih || alih.disabled) return;
  const k = state.skill.skills.find((x) => x.slug === alih.dataset.skillAlih);
  if (!k) return;
  alih.disabled = true;
  try {
    await apiJson(`/api/skills/${k.slug}`, { method: 'PUT', body: JSON.stringify({ aktif: !k.aktif }) });
    k.aktif = !k.aktif;
    renderSkill();
    toast(`${k.nama} ${k.aktif ? 'dinyalakan' : 'dimatikan'}.`);
  } catch (err) {
    alih.disabled = false;
    if (err.message !== 'belum masuk') toast(err.message);
  }
}

function bukaEditorSkill(slug) {
  const k = slug ? state.skill.skills.find((x) => x.slug === slug) : null;
  state.skillEdit = k ? k.slug : '';
  $('skill-kategori').innerHTML = state.skill.kategori.map((x) => `<option>${escapeHtml(x)}</option>`).join('');
  $('skill-modal-label').textContent = k ? 'EDIT SKILL' : 'SKILL BARU';
  $('skill-modal-judul').textContent = k ? k.nama : 'Tambah skill';
  $('skill-baris-slug').classList.toggle('hidden', !!k);
  $('skill-slug').value = '';
  $('skill-nama').value = k ? k.nama : '';
  $('skill-kategori').value = k ? k.kategori : state.skill.kategori[0];
  $('skill-pemicu').value = k ? k.pemicu : 'Aktifkan otomatis saat ';
  $('skill-prosedur').value = k ? k.prosedur : '1. ';
  $('skill-catatan').textContent = k
    ? (k.bawaan ? `Skill bawaan (${k.sumber}). Reset bawaan mengembalikan teks aslinya.` : 'Skill buatan sendiri.')
    : 'Tulis pemicu sejelas mungkin: Li-Fi memakai skill ini otomatis kalau pesanmu cocok.';
  ['btn-reset-skill', 'btn-hapus-skill'].forEach((id) => { const b = $(id); b.dataset.yakin = ''; b.textContent = id === 'btn-reset-skill' ? '↺ Reset bawaan' : 'Hapus'; });
  $('btn-reset-skill').classList.toggle('hidden', !(k && k.bawaan));
  $('btn-hapus-skill').classList.toggle('hidden', !(k && !k.bawaan));
  bukaLembar($('skill-modal'));
  $('btn-tutup-skill').focus({ preventScroll: true });
}
function tutupEditorSkill() {
  if (kolomKetik(document.activeElement)) document.activeElement.blur();
  tutupLembar($('skill-modal'));
}

async function simpanSkill(e) {
  e.preventDefault();
  const isi = {
    nama: $('skill-nama').value, kategori: $('skill-kategori').value,
    pemicu: $('skill-pemicu').value, prosedur: $('skill-prosedur').value,
  };
  const b = $('btn-simpan-skill');
  b.disabled = true;
  try {
    if (state.skillEdit) await apiJson(`/api/skills/${state.skillEdit}`, { method: 'PUT', body: JSON.stringify(isi) });
    else await apiJson('/api/skills', { method: 'POST', body: JSON.stringify({ ...isi, slug: $('skill-slug').value }) });
    tutupEditorSkill();
    toast('Skill disimpan ⚡');
    await muatSkillUI();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  } finally {
    b.disabled = false;
  }
}

// Reset & hapus pakai ketuk dua kali (tanpa dialog bawaan browser)
async function tombolBahayaSkill(e) {
  const b = e.currentTarget;
  const reset = b.id === 'btn-reset-skill';
  if (!b.dataset.yakin) {
    b.dataset.yakin = '1';
    b.textContent = reset ? 'Yakin reset?' : 'Yakin hapus?';
    setTimeout(() => { if (b.dataset.yakin) { b.dataset.yakin = ''; b.textContent = reset ? '↺ Reset bawaan' : 'Hapus'; } }, 3000);
    return;
  }
  b.dataset.yakin = '';
  try {
    if (reset) await apiJson(`/api/skills/${state.skillEdit}/reset`, { method: 'POST', body: '{}' });
    else await apiJson(`/api/skills/${state.skillEdit}`, { method: 'DELETE' });
    tutupEditorSkill();
    toast(reset ? 'Skill dikembalikan ke teks bawaan.' : 'Skill dihapus.');
    await muatSkillUI();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}

// ------------------------------------------------------------------ memori
function tanggalPendek(ms) {
  const d = new Date(ms);
  return `${d.getDate()} ${BULAN[d.getMonth()]}`;
}

async function muatMemori() {
  const data = await apiJson('/api/memori');
  state.memori = data;
  state.ringkasan = (await apiJson('/api/ringkasan').catch(() => ({ ringkasan: [] }))).ringkasan || [];
  if (!state.memoriDimuat) data.usulan.forEach((u) => state.usulanDikenal.add(u.id));
  state.memoriDimuat = true;
  perbaruiBadgeUsulan();
  return data;
}

function perbaruiBadgeUsulan() {
  const n = state.memori.usulan.length;
  const b = $('nav-memori-badge');
  b.textContent = n;
  b.classList.toggle('hidden', !n);
}

function perbaruiLencanaMemori() {
  const n = state.memoriDipakai.length;
  $('memori-aktif-jumlah').textContent = n;
  $('btn-memori-aktif').classList.toggle('hidden', !n);
}

async function cekUsulanBaru() {
  try {
    await muatMemori();
    const baru = state.memori.usulan.filter((u) => !state.usulanDikenal.has(u.id));
    baru.forEach((u) => {
      state.usulanDikenal.add(u.id);
      $('chat-messages').appendChild(stikerUsulan(u));
    });
    if (baru.length) { gulirBawah(); setMascot('senang', 1600); }
    if (state.tab === 'memori') renderMemori();
  } catch { /* diam saja */ }
}

function stikerUsulan(u) {
  const el = document.createElement('div');
  el.className = 'flex justify-start';
  el.innerHTML = `
    <div class="usulan-box w-[92%]">
      <div class="usulan-judul"><span class="percik">✦</span>Li-Fi mau ingat · ${escapeHtml(KATEGORI[u.kategori] || u.kategori)}</div>
      <p class="text-sm leading-snug">${escapeHtml(u.isi)}</p>
      <div class="grid grid-cols-2 gap-2 mt-2.5">
        <button type="button" data-aksi-memori="terima" data-id="${u.id}" class="btn-kecil btn-garis-hijau">✓ Terima</button>
        <button type="button" data-aksi-memori="tolak" data-id="${u.id}" class="btn-kecil btn-garis-merah">✕ Tolak</button>
      </div>
    </div>`;
  return el;
}

function renderMemori() {
  const { aktif, usulan } = state.memori;
  $('memori-jumlah-aktif').textContent = aktif.length;

  $('memori-antrean').classList.toggle('hidden', !usulan.length);
  $('memori-antrean-daftar').innerHTML = usulan.map((u) => `
    <div>
      <p class="text-sm leading-snug break-words">${escapeHtml(u.isi)}</p>
      <p class="text-xs mt-0.5" style="color: var(--text-muted);">${escapeHtml(KATEGORI[u.kategori] || u.kategori)} · dari obrolan ${tanggalPendek(u.dibuat)}</p>
      <div class="grid grid-cols-2 gap-2 mt-2">
        <button type="button" data-aksi-memori="terima" data-id="${u.id}" class="btn-kecil btn-garis-hijau">✓ Terima</button>
        <button type="button" data-aksi-memori="tolak" data-id="${u.id}" class="btn-kecil btn-garis-merah">✕ Tolak</button>
      </div>
    </div>`).join('');

  const rg = state.ringkasan || [];
  $('ringkasan-bagian').classList.toggle('hidden', !rg.length);
  $('ringkasan-daftar').innerHTML = rg.map((r) => `
    <div class="kartu-kertas p-3.5">
      <h3 class="judul-kalcer text-lg leading-tight break-words">${escapeHtml(r.judul)}</h3>
      <p class="text-xs mt-0.5" style="color: var(--text-muted);">diperbarui ${tanggalPendek(r.diubah)}</p>
      <p class="text-sm leading-snug mt-1.5 whitespace-pre-line break-words">${escapeHtml(r.isi)}</p>
    </div>`).join('');

  const pilihan = ['semua', ...Object.keys(KATEGORI)];
  $('memori-kategori').innerHTML = pilihan.map((k) => {
    const n = k === 'semua' ? aktif.length : aktif.filter((m) => m.kategori === k).length;
    const on = state.kategori === k;
    return `<button type="button" data-kategori="${k}" aria-pressed="${on}" class="chip-filter">${k === 'semua' ? 'Semua' : KATEGORI[k]} (${n})</button>`;
  }).join('');

  const daftar = aktif.filter((m) => state.kategori === 'semua' || m.kategori === state.kategori);
  $('memori-daftar').innerHTML = daftar.length ? daftar.map(kartuMemori).join('')
    : `<div class="kosong-ilustrasi">${imgPose('pose', 'mikir')}<p class="text-sm" style="color: var(--text-muted);">${aktif.length ? 'Belum ada ingatan di kategori ini.' : 'Belum ada ingatan. Ngobrol aja seperti biasa, nanti Li-Fi mengusulkan hal yang layak diingat, atau tambah manual.'}</p></div>`;
}

function kartuMemori(m) {
  const edit = state.editMemori === m.id;
  const judul = m.isi.length > 38 ? m.isi.slice(0, 36).trimEnd() + '…' : m.isi;
  return `
    <div class="kartu-kertas p-3.5">
      <div class="flex items-start justify-between gap-2">
        <h3 class="judul-kalcer text-xl leading-tight min-w-0">${escapeHtml(judul)}</h3>
        ${m.disematkan ? '<span class="lencana-pin" style="position:static">PIN</span>' : ''}
      </div>
      <span class="pil-kategori">${escapeHtml(KATEGORI[m.kategori] || m.kategori)}</span>
      ${edit ? `
        <label for="edit-${m.id}" class="sr-only">Ubah ingatan</label>
        <textarea id="edit-${m.id}" rows="3" maxlength="500" class="isi-struk mt-2">${escapeHtml(m.isi)}</textarea>
        <div class="grid grid-cols-2 gap-2 mt-2">
          <button type="button" data-aksi-memori="simpan" data-id="${m.id}" class="btn-struk btn-betul">Simpan</button>
          <button type="button" data-aksi-memori="batal" data-id="${m.id}" class="btn-struk btn-ubah">Batal</button>
        </div>`
    : `<p class="text-sm mt-2 leading-relaxed break-words">${escapeHtml(m.isi)}</p>
        <p class="text-xs mt-1" style="color:#6B6B66;">${m.sumber === 'manual' ? 'ditambah' : 'dari obrolan'} ${tanggalPendek(m.dibuat)}</p>
        <div class="flex items-center gap-2 mt-2">
          <button type="button" data-aksi-memori="sematkan" data-id="${m.id}" data-nilai="${m.disematkan ? '0' : '1'}" class="btn-kecil btn-garis">${IKON_PIN}${m.disematkan ? 'Lepas' : 'Pin'}</button>
          <button type="button" data-aksi-memori="ubah" data-id="${m.id}" class="btn-kecil btn-garis">Ubah</button>
          <button type="button" data-aksi-memori="hapus" data-id="${m.id}" class="btn-kecil btn-garis-merah">${IKON_SAMPAH}Hapus</button>
        </div>`}
    </div>`;
}

async function aksiMemori(e) {
  const btn = e.target.closest('button[data-aksi-memori]');
  if (!btn) return;
  const id = btn.dataset.id;
  const aksi = btn.dataset.aksiMemori;
  const patch = (body) => apiJson('/api/memori/' + id, { method: 'PATCH', body: JSON.stringify(body) });
  try {
    if (aksi === 'terima') {
      await patch({ status: 'aktif' });
      toast('Siap, Li-Fi ingat itu.');
      matikanStiker(id, '✓ Diingat');
    } else if (aksi === 'tolak') {
      await patch({ status: 'ditolak' });
      toast('Oke, tidak diingat.');
      matikanStiker(id, '✗ Tidak diingat');
    } else if (aksi === 'sematkan') {
      await patch({ disematkan: btn.dataset.nilai === '1' });
    } else if (aksi === 'ubah') {
      state.editMemori = id; renderMemori();
      fokusHalus($('edit-' + id));
      return;
    } else if (aksi === 'batal') {
      state.editMemori = ''; renderMemori();
      return;
    } else if (aksi === 'simpan') {
      await patch({ isi: $('edit-' + id).value });
      state.editMemori = '';
      toast('Ingatan diperbarui.');
    } else if (aksi === 'hapus') {
      if (!(await konfirmasi('Hapus ingatan?', 'Li-Fi tidak akan memakainya lagi.'))) return;
      await apiJson('/api/memori/' + id, { method: 'DELETE' });
      toast('Ingatan dihapus.');
    }
    await muatMemori();
    if (state.tab === 'memori') renderMemori();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}

function matikanStiker(id, label) {
  const wadah = new Set();
  document.querySelectorAll(`#chat-messages button[data-aksi-memori][data-id="${id}"]`).forEach((b) => wadah.add(b.parentElement));
  wadah.forEach((w) => { if (w) w.innerHTML = `<span class="text-sm font-bold">${label}</span>`; });
}

async function simpanMemoriBaru(e) {
  e.preventDefault();
  const isi = $('memori-baru-isi').value.trim();
  if (!isi) return;
  try {
    await apiJson('/api/memori', { method: 'POST', body: JSON.stringify({ kategori: $('memori-baru-kategori').value, isi }) });
    $('memori-baru-isi').value = '';
    $('form-memori-baru').classList.add('hidden');
    toast('Ingatan disimpan.');
    await muatMemori();
    renderMemori();
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}

function eksporMemori() {
  const isi = JSON.stringify({ diekspor: new Date().toISOString(), ingatan: state.memori.aktif }, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([isi], { type: 'application/json' }));
  const d = new Date();
  a.download = `ingatan-lifi-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

async function bukaPopover() {
  const pop = $('memori-popover');
  if (!pop.classList.contains('hidden')) { tutupPopover(); return; }
  try { if (!state.memoriDimuat) await muatMemori(); } catch { /* biarkan */ }
  const peta = new Map(state.memori.aktif.map((m) => [m.id, m]));
  const dipakai = state.memoriDipakai.map((id) => peta.get(id)).filter(Boolean);
  $('memori-popover-daftar').innerHTML = dipakai.length
    ? dipakai.map((m) => `<li class="flex gap-2"><span class="font-stencil text-xs bg-black text-lakban px-1 h-fit uppercase shrink-0">${escapeHtml(KATEGORI[m.kategori] || m.kategori)}</span><span>${escapeHtml(m.isi)}</span></li>`).join('')
    : '<li>Belum ada ingatan yang dipakai.</li>';
  pop.classList.remove('hidden');
  $('btn-memori-aktif').setAttribute('aria-expanded', 'true');
}

function tutupPopover() {
  $('memori-popover').classList.add('hidden');
  $('btn-memori-aktif').setAttribute('aria-expanded', 'false');
}

// ------------------------------------------------------------------ dasbor
const rupiah = (n) => { const v = Math.round(Number(n) || 0); return (v < 0 ? '-Rp' : 'Rp') + Math.abs(v).toLocaleString('id-ID'); };
const rupiahPendek = (n) => (n >= 1000 ? Math.round(n / 1000) + 'rb' : String(Math.round(n)));
const UCAPAN = {
  belum: { teks: 'Belum ada pengeluaran tercatat hari ini. Dompet masih utuh!', maskot: 'senang' },
  aman: { teks: 'Dompet hari ini masih aman, bos. Ketuk struk kalau mau intip angkanya.', maskot: 'senang' },
  mepet: { teks: 'Pengeluaran hari ini udah mepet batas. Pelan-pelan ya.', maskot: 'khawatir' },
  lewat: { teks: 'Waduh, hari ini udah lewat batas harian. Besok kita kalem dulu.', maskot: 'khawatir' },
  'tanpa-batas': { teks: 'Anggaran bulanan belum diisi di Notion, jadi batas harian belum bisa dihitung.', maskot: 'diam' },
};

function teksSisaHari(sisa) {
  if (sisa === null || sisa === undefined) return 'tanpa tanggal';
  if (sisa < 0) return `TELAT ${-sisa} HARI`;
  if (sisa === 0) return 'HARI INI';
  if (sisa === 1) return 'BESOK';
  return `${sisa} HARI LAGI`;
}

function tanggalPanjang(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(y, m - 1, d);
  return `${HARI[t.getDay()]}, ${d} ${BULAN[m - 1]} ${y}`;
}

// Linimasa sehari: kuliah, sholat, acara, dan tugas yang jatuh tempo hari ini, urut jam
function renderLinimasa(d) {
  const jamMenit = (j) => { const [h, m] = String(j).replace(':', '.').split('.'); return (+h) * 60 + (+m || 0); };
  const k = d.kuliah && d.kuliah.hari_ini || [];
  let baris = [
    ...k.map((x) => ({ jam: x.mulai, akhir: x.selesai, nama: x.judul, ket: x.lokasi || '', jenis: 'kuliah', selesai: x.status === 'selesai', sekarang: x.status === 'berlangsung' })),
    ...(d.sholat_hari || []).map((x) => ({ jam: x.jam.replace('.', ':'), nama: x.nama, ket: '', jenis: 'sholat' })),
    ...(d.acara_hari || []).map((x) => ({ jam: x.mulai, akhir: x.selesai, nama: x.judul, ket: x.lokasi || '', jenis: 'acara' })),
  ].sort((a, b) => jamMenit(a.jam) - jamMenit(b.jam));
  const kini = new Date().getHours() * 60 + new Date().getMinutes();
  const lewat = (b) => b.selesai || (jamMenit(b.jam) < kini && !b.sekarang);
  // Ringkas: sembunyikan yang sudah lewat dan sholat selain yang berikutnya (kecuali "Semua waktu sholat" dibuka)
  const sholatBerikut = baris.find((b) => b.jenis === 'sholat' && !lewat(b));
  if (!state.semuaSholat) baris = baris.filter((b) => !lewat(b) && (b.jenis !== 'sholat' || b === sholatBerikut));
  const berikut = baris.findIndex((b) => !b.selesai && (b.sekarang || jamMenit(b.jam) >= kini));
  const lagi = (b) => { const m = jamMenit(b.jam) - kini; return m < 60 ? `${m} menit lagi` : `${Math.floor(m / 60)} jam ${m % 60 ? (m % 60) + ' mnt ' : ''}lagi`; };
  const tugas = (d.tugas.daftar || []).filter((t) => t.sisa !== null && t.sisa <= 0);
  const html = baris.map((b, i) => `
    <li class="lm-baris ${b.selesai || (jamMenit(b.jam) < kini && !b.sekarang && b.jenis !== 'kuliah') ? 'lm-lewat' : ''} ${i === berikut ? 'lm-berikut' : ''}">
      <span class="lm-jam">${escapeHtml(b.jam.replace(':', '.'))}</span>
      <span class="lm-isi"><strong>${escapeHtml(b.nama)}</strong>${b.ket ? `<small>${escapeHtml(b.ket)}</small>` : ''}${b === sholatBerikut ? `<small>${lagi(b)}</small>` : ''}</span>
      ${i === berikut ? `<span class="lm-cap">${b.sekarang ? 'Berlangsung' : 'Berikutnya'}</span>` : ''}
    </li>`).join('') + tugas.map((t) => `
    <li class="lm-baris lm-tugas"><span class="lm-jam">Hari ini</span><span class="lm-isi"><strong>${escapeHtml(t.nama)}</strong><small>Tugas${t.matkul ? ' · ' + escapeHtml(t.matkul) : ''}${t.sisa < 0 ? ' · telat' : ''}</small></span></li>`).join('');
  $('linimasa-daftar').innerHTML = html || '<li class="lm-kosong">Belum ada jadwal hari ini.</li>';
}

async function muatDasbor(segar) {
  const jam = new Date().getHours();
  $('dasbor-salam').textContent = (jam < 4 ? 'Masih melek' : jam < 11 ? 'Pagi' : jam < 15 ? 'Siang' : jam < 18 ? 'Sore' : 'Malam') + ', raka.';
  const kini = new Date();
  $('dasbor-tanggal').textContent = `${HARI[kini.getDay()]}, ${kini.getDate()} ${BULAN[kini.getMonth()]} ${kini.getFullYear()}`;
  $('struk-tanggal').textContent = 'hari ini';
  try {
    const d = await apiJson('/api/dasbor' + (segar ? '?segar=1' : ''));
    state.dasbor = d;
    const u = UCAPAN[d.status_uang] || UCAPAN.aman;
    $('dasbor-ucapan').textContent = u.teks;
    const mepetBanget = d.tagihan.some((t) => t.sisa <= 1);
    if (mepetBanget || u.maskot === 'khawatir') {
      silangPose($('dasbor-mascot-slot'), 'pose', 'panik', 'mascot-img');
    } else {
      silangPose($('dasbor-mascot-slot'), 'interaksi', 'dasbor-sapa', 'mascot-img');
      clearTimeout(state.timerDasborMaskot);
      state.timerDasborMaskot = setTimeout(() => silangPose($('dasbor-mascot-slot'), 'interaksi', 'dasbor-seruput', 'mascot-img'), 2500);
    }

    tutupRahasia('tagihan');
    const tg = d.tagihan;
    $('kartu-tagihan').classList.toggle('hidden', !tg.length);
    const capTagihan = (t) => `<span class="${t.sisa <= 1 ? 'cap-merah-tiket' : 'cap-hari'}">${escapeHtml(teksSisaHari(t.sisa))}</span>`;
    $('tagihan-ikon').innerHTML = tg.length && /music|spotify|joox|youtube|netflix/i.test(tg[0].nama) ? IKON_TAGIHAN_MUSIK : IKON_TAGIHAN;
    $('tagihan-cap').innerHTML = tg.length ? capTagihan(tg[0]) : '';
    $('tagihan-daftar').innerHTML = tg.map((t, i) => `
      <li class="tiket-baris" title="${escapeHtml(tanggalPanjang(t.jatuh_tempo))}">
        <div class="min-w-0"><div class="tiket-nama">${escapeHtml(t.nama)}</div>${i ? capTagihan(t) : ''}</div>
        <div id="tagihan-jumlah-${i}" class="angka-dsb shrink-0 text-right">Rp ••••</div>
      </li>`).join('');
    $('tagihan-total').classList.toggle('hidden', tg.length < 2);

    $('saldo-galat').textContent = d.ada_saldo ? '' : 'Saldo belum bisa dibaca. Beri akses database Accounts ke integrasi Li-Fi di Notion.';
    $('saldo-galat').classList.toggle('hidden', d.ada_saldo);

    renderKuliah(d.kuliah);
    renderLinimasa(d);


    // Tugas tenggat hari ini/telat sudah tampil di "Hari ini"; kartu Tugas hanya yang mendatang
    const mendatang = d.tugas.daftar.filter((t) => t.sisa === null || t.sisa > 0);
    const nMendatang = Math.max(0, d.tugas.jumlah - (d.tugas.daftar.length - mendatang.length));
    $('tugas-label').textContent = !d.tugas.jumlah ? 'Semua beres' : nMendatang ? `${nMendatang} mendatang` : 'Cek Hari ini';
    $('tugas-daftar').innerHTML = mendatang.length ? mendatang.map((t) => `
      <li class="leading-tight">
        <span class="font-medium block">${escapeHtml(t.nama)}</span>
        <span class="${t.sisa !== null && t.sisa <= 1 ? 'font-bold' : ''}" style="color:${t.sisa !== null && t.sisa <= 1 ? 'var(--merah)' : '#6B6B66'}">${escapeHtml(t.matkul ? t.matkul + ' • ' : '')}${t.sisa === null ? 'tanpa deadline' : teksSisaHari(t.sisa).toLowerCase()}</span>
      </li>`).join('') : `<li style="color:#6B6B66">${d.tugas.jumlah ? 'Tidak ada tugas mendatang. Yang tenggat hari ini ada di kartu Hari ini.' : 'Semua tugas beres 🎉'}</li>`;

    $('dasbor-catatan').textContent = d.catatan || '';
    $('dasbor-catatan').classList.toggle('hidden', !d.catatan);
    if (segar) toast('Dasbor diperbarui dari Notion.');
  } catch (err) {
    if (err.message !== 'belum masuk') $('dasbor-ucapan').textContent = 'Gagal mengambil data: ' + err.message;
  }
}

// Tiga bagian rahasia (saldo, struk, tagihan): angka diambil dari server saat dibuka,
// tetap tampil sampai ditutup, dan dihapus dari layar saat ditutup / pindah tab / aplikasi ditutup.
const IKON_TAGIHAN_MUSIK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10.5h18M7 15h3"/></svg>';
const IKON_TAGIHAN = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10.5h18M7 15h3"/></svg>';
const RAHASIA = {
  saldo: { url: '/api/dasbor/saldo', isi: isiSaldo, tutup: tutupSaldo },
  struk: { url: '/api/dasbor/uang', isi: isiStruk, tutup: tutupStruk },
  tagihan: { url: '/api/dasbor/tagihan', isi: isiTagihan, tutup: tutupTagihan },
};
const rahasiaTerbuka = new Set();

function tandaiTombolRahasia(nama, buka) {
  document.querySelectorAll(`.btn-rahasia[data-rahasia="${nama}"]`).forEach((b) => {
    b.textContent = buka ? 'Tutup' : 'Lihat';
    b.setAttribute('aria-pressed', buka ? 'true' : 'false');
  });
}

async function alihRahasia(nama) {
  if (rahasiaTerbuka.has(nama)) { tutupRahasia(nama); return; }
  try {
    const data = await apiJson(RAHASIA[nama].url);
    RAHASIA[nama].isi(data);
    rahasiaTerbuka.add(nama);
    tandaiTombolRahasia(nama, true);
  } catch (err) {
    if (err.message !== 'belum masuk') toast(err.message);
  }
}

function tutupRahasia(nama) {
  rahasiaTerbuka.delete(nama);
  RAHASIA[nama].tutup();
  tandaiTombolRahasia(nama, false);
}

// Rincian Dasbor membuka/menutup dengan tinggi yang bergerak halus (bukan muncul tiba-tiba)
const dasborTampil = () => { const l = $('tab-dasbor'); return !document.hidden && !l.classList.contains('hidden') && !l.classList.contains('menutup'); };
function bukaHalus(el) {
  if (!el.classList.contains('hidden')) return;
  el.classList.remove('hidden');
  if (kurangiGerak() || !dasborTampil()) return;
  const h = el.scrollHeight;
  el.style.overflow = 'hidden';
  el.animate([{ height: '0px', opacity: 0, transform: 'translateY(-6px)' }, { height: h + 'px', opacity: 1, transform: 'none' }],
    { duration: 380, easing: 'cubic-bezier(.32,.72,0,1)' }).onfinish = () => { el.style.overflow = ''; };
}
function tutupHalus(el, selesai) {
  if (el.classList.contains('hidden') || kurangiGerak() || !dasborTampil()) { el.classList.add('hidden'); selesai(); return; }
  el.style.overflow = 'hidden';
  el.animate([{ height: el.offsetHeight + 'px', opacity: 1 }, { height: '0px', opacity: 0 }],
    { duration: 260, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => { el.classList.add('hidden'); el.style.overflow = ''; selesai(); };
}
// Angka yang baru dibuka/ditutup memudar masuk
function angkaMuncul(...ids) {
  if (kurangiGerak()) return;
  ids.forEach((id) => { const el = $(id); if (el) el.animate([{ opacity: 0, transform: 'translateY(4px)', filter: 'blur(3px)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: 320, easing: 'ease-out' }); });
}

function tutupSemuaRahasia() {
  Object.keys(RAHASIA).forEach(tutupRahasia);
}

function isiSaldo(d) {
  $('saldo-total').textContent = rupiah(d.total);
  $('saldo-akun').innerHTML = d.akun.map((a) => `
    <li class="flex justify-between gap-2"><span>${escapeHtml(a.nama)}</span>
    <span class="font-bold" style="${a.saldo < 0 ? 'color:var(--merah)' : ''}">${rupiah(a.saldo)}</span></li>`).join('');
  angkaMuncul('saldo-total');
  bukaHalus($('saldo-akun'));
}

function tutupSaldo() {
  $('saldo-total').textContent = 'Rp ••••';
  if (dasborTampil()) angkaMuncul('saldo-total');
  tutupHalus($('saldo-akun'), () => { if (!rahasiaTerbuka.has('saldo')) $('saldo-akun').innerHTML = ''; });
}

function isiTagihan(d) {
  let total = 0;
  d.tagihan.forEach((t, i) => {
    total += t.jumlah;
    const el = $('tagihan-jumlah-' + i);
    if (el) el.textContent = rupiah(t.jumlah);
  });
  $('tagihan-total-angka').textContent = rupiah(total);
  angkaMuncul('tagihan-total-angka', ...d.tagihan.map((_, i) => 'tagihan-jumlah-' + i));
}

function tutupTagihan() {
  document.querySelectorAll('[id^="tagihan-jumlah-"]').forEach((el) => { el.textContent = 'Rp ••••'; });
  $('tagihan-total-angka').textContent = 'Rp ••••';
}

function isiStruk(u) {
  $('angka-terpakai').textContent = rupiah(u.hari_ini);
  $('angka-terpakai-2').textContent = rupiah(u.hari_ini);
  $('angka-batas').textContent = u.batas_harian ? rupiah(u.batas_harian) : '—';
  $('angka-sisa').textContent = u.batas_harian ? rupiah(u.sisa) : '—';
  $('angka-sisa').style.color = u.sisa < 0 ? 'var(--merah)' : '';

  const totalHari = u.hari_ini || 1;
  $('rincian-hari').innerHTML = u.per_kategori_hari_ini.length ? u.per_kategori_hari_ini.map((k) => {
    const persen = Math.round((k.jumlah / totalHari) * 100);
    return `<div class="flex justify-between items-center"><span>${escapeHtml(k.kategori)} (${persen}%)</span><span class="font-bold">${rupiah(k.jumlah)}</span></div>
      <div class="bar-lacak"><div class="bar-isi" style="width:${persen}%"></div></div>`;
  }).join('') : '<p>Belum ada pengeluaran hari ini.</p>';

  const maks = Math.max(u.batas_harian || 0, ...u.tujuh_hari.map((h) => h.jumlah), 1);
  const HARI_PENDEK = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];
  $('grafik-label-batas').textContent = u.batas_harian ? `--- batas ${rupiahPendek(u.batas_harian)}` : '';
  const garis = u.batas_harian ? `<div class="absolute left-0 right-0 border-t-2 border-dashed border-red-600 pointer-events-none" style="border-color:var(--merah);bottom:${(u.batas_harian / maks) * 88 + 20}px"></div>` : '';
  $('grafik-7hari').innerHTML = garis + u.tujuh_hari.map((h, i) => {
    const [y, m, d] = h.tanggal.split('-').map(Number);
    const hari = HARI_PENDEK[new Date(y, m - 1, d).getDay()];
    const lewat = u.batas_harian && h.jumlah > u.batas_harian;
    const kini = i === u.tujuh_hari.length - 1;
    const tinggi = Math.max(3, Math.round((h.jumlah / maks) * 88));
    return `<div class="flex-1 flex flex-col items-center justify-end h-full" title="${hari}: ${rupiah(h.jumlah)}">
      <span class="text-[11px] font-receipt leading-none mb-0.5">${h.jumlah ? rupiahPendek(h.jumlah) : ''}</span>
      <div class="w-full ${lewat ? 'bar-merah' : kini ? 'bar-kini' : 'bar-biasa'}" style="height:${tinggi}px"></div>
      <span class="text-[11px] font-receipt mt-1 ${kini ? 'font-bold' : ''}">${hari}${lewat ? '!' : ''}</span>
    </div>`;
  }).join('');

  const b = u.bulan_ini;
  $('rincian-bulan').innerHTML = `<div class="flex justify-between"><span class="font-bold">Total</span><span class="font-bold">${rupiah(b.terpakai)} / ${rupiah(b.anggaran)}</span></div>` +
    u.per_kategori_bulan.map((k) => {
      const persen = k.anggaran ? Math.min(100, Math.round((k.terpakai / k.anggaran) * 100)) : 0;
      const lewat = k.terpakai > k.anggaran;
      return `<div class="flex justify-between items-center pt-1"><span>${escapeHtml(k.kategori)}</span><span class="${lewat ? 'font-bold' : ''}" style="${lewat ? 'color:var(--merah)' : ''}">${rupiah(k.terpakai)} / ${rupiah(k.anggaran)}</span></div>
        <div class="bar-lacak"><div class="bar-isi" style="width:${persen}%;${lewat ? 'background:var(--merah)' : ''}"></div></div>`;
    }).join('');

  angkaMuncul('angka-terpakai');
  bukaHalus($('struk-rincian'));
}

function tutupStruk() {
  ['angka-terpakai', 'angka-terpakai-2', 'angka-batas', 'angka-sisa'].forEach((id) => { $(id).textContent = 'Rp ••••'; });
  if (dasborTampil()) angkaMuncul('angka-terpakai');
  tutupHalus($('struk-rincian'), () => {
    if (rahasiaTerbuka.has('struk')) return; // dibuka lagi saat animasi berjalan
    $('rincian-hari').innerHTML = '';
    $('grafik-7hari').innerHTML = '';
    $('rincian-bulan').innerHTML = '';
  });
}

// ------------------------------------------------------------------ keyboard iPhone
// Tinggi aplikasi mengikuti area layar yang terlihat (di atas keyboard), jadi header tidak terdorong keluar.
// Berlaku untuk semua kolom ketik (chat, cari riwayat, tambah/ubah memori), bukan hanya chat.
const KOLOM_KETIK = 'textarea, input[type="text"], input[type="number"], input[type="search"], input[type="password"], input:not([type])';
const kolomKetik = (el) => !!(el && el.matches && el.matches(KOLOM_KETIK) && !el.closest('#lock-screen-overlay'));

// Geser kolom hanya kalau benar-benar tertutup keyboard (bukan selalu ke tengah) supaya tidak ada loncatan
function tampakkanKolom(el) {
  if (!el || !el.isConnected) return;
  if (el.id === 'chat-input') { gulirBawah(); return; }
  const r = el.getBoundingClientRect();
  const atas = $('app').querySelector('header').getBoundingClientRect().bottom + 8;
  const bawah = (window.visualViewport ? window.visualViewport.height : window.innerHeight) - 12;
  if (r.top < atas || r.bottom > bawah) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// Fokus ke kolom dengan cara yang sama seperti ketukan langsung: aplikasi menyusut bersamaan
// dengan keyboard naik, dan iPhone tidak mendorong halaman. Dipakai juga untuk fokus lewat tombol.
function fokusHalus(el) {
  if (!el) return;
  const app = $('app');
  let kb = 0;
  try { kb = Number(localStorage.getItem('lifi_kb')) || 0; } catch { /* abaikan */ }
  const penuh = app.getBoundingClientRect().height;
  kb = kb || Math.round(penuh * 0.42);
  // Mulai dari tinggi piksel saat ini supaya transisi tinggi bisa dianimasikan (dari CSS penuh ke angka)
  if (!app.style.height) { app.style.height = penuh + 'px'; void app.offsetHeight; }
  app.classList.add('kb');
  app.style.height = Math.max(240, penuh - kb) + 'px';
  el.focus({ preventScroll: true });
}

// Jadwal kuliah hari ini + besok
function renderKuliah(k) {
  const isi = $('kuliah-isi');
  if (!k || !k.siap) {
    $('kuliah-sub').textContent = '';
    $('kuliah-label').textContent = '—';
    isi.innerHTML = '<p class="text-xs" style="color:#6B6B66;">Google Calendar belum tersambung ke Li-Fi.</p>';
    return;
  }
  if (k.galat) {
    $('kuliah-sub').textContent = '';
    $('kuliah-label').textContent = '—';
    isi.innerHTML = '<p class="text-xs" style="color:#6B6B66;">Jadwal belum bisa dibaca dari Google Calendar. Coba buka lagi sebentar.</p>';
    return;
  }
  const sisa = k.hari_ini.filter((x) => x.status !== 'selesai').length;
  $('kuliah-sub').textContent = k.hari_ini.length ? (sisa ? `${sisa} lagi hari ini` : 'Kuliah hari ini selesai') : '';
  $('kuliah-label').textContent = k.besok.length ? `Besok ${k.besok.length}` : 'Besok libur';
  const baris = (x) => {
    const chip = x.status === 'berlangsung' ? ' <span class="lencana-kuning-kecil">Berlangsung</span>'
      : x.status === 'selesai' ? ' <span class="text-[11px] px-1.5 py-0.5" style="border:1px solid #9a9a92;border-radius:9999px">Selesai</span>' : '';
    return `<div class="kuliah-item ${x.status === 'selesai' ? 'opacity-60' : ''}">
      <span class="gv ${x.status === 'selesai' ? 'line-through' : ''}">· ${escapeHtml(x.mulai)} — ${escapeHtml(x.judul)}</span>${chip}
      ${x.lokasi ? `<div class="text-xs break-words" style="color:#6B6B66;">📍 ${escapeHtml(x.lokasi)}</div>` : ''}
    </div>`;
  };
  const grup = (label, daftar, kosong) => `<div class="kuliah-grup"><span class="gl">${label}</span><div>${daftar.length ? daftar.map(baris).join('') : `<span class="gv">· ${kosong}</span>`}</div></div>`;
  // Kuliah hari ini sudah tampil di kartu "Hari ini"
  isi.innerHTML = grup('Besok', k.besok, 'Tidak ada kuliah');
}

function pasangPenyesuaiKeyboard() {
  const app = $('app');
  const vv = window.visualViewport;
  // Pengukur tinggi layar penuh. Di mode Layar Utama, visualViewport.height bisa lebih pendek dari layar
  // (tanpa status bar + garis home) sehingga dulu tersisa ruang kosong di bawah menu.
  // Pengukur tinggi layar penuh, ukurannya diatur CSS yang sama dengan #app (lihat .ukur-penuh di gaya.css)
  const ukur = document.createElement('div');
  ukur.className = 'ukur-penuh';
  ukur.setAttribute('aria-hidden', 'true');
  document.body.appendChild(ukur);
  const tinggiPenuh = () => ukur.getBoundingClientRect().height || window.innerHeight;
  let hapusTinggi = 0;
  // Animasikan ke tinggi penuh, lalu lepas tinggi tetap supaya CSS yang mengisi layar
  const kePenuh = () => {
    clearTimeout(hapusTinggi);
    app.style.transform = '';
    if (!app.style.height) return;
    app.style.height = tinggiPenuh() + 'px';
    hapusTinggi = setTimeout(() => { if (!app.classList.contains('kb')) app.style.height = ''; }, 420);
  };

  // Ketukan pertama ke kolom ketik: aplikasi langsung mulai menyusut ke perkiraan tinggi
  // di atas keyboard (diingat dari pembukaan sebelumnya), bersamaan dengan keyboard naik.
  // Dengan begitu iPhone tidak perlu mendorong seluruh halaman ke atas.
  document.addEventListener('touchend', (e) => {
    const el = e.target;
    if (!kolomKetik(el) || document.activeElement === el) return;
    e.preventDefault();
    fokusHalus(el);
  }, { passive: false });
  document.addEventListener('focusin', (e) => {
    if (!kolomKetik(e.target)) return;
    app.classList.add('kb');
    const el = e.target;
    setTimeout(() => tampakkanKolom(el), 450); // setelah animasi tinggi selesai
  });
  document.addEventListener('focusout', (e) => {
    if (!kolomKetik(e.target)) return;
    setTimeout(() => {
      if (kolomKetik(document.activeElement)) return;
      app.classList.remove('kb');
      kePenuh(); // kembali ke layar penuh (kalau keyboard tidak jadi muncul, perkiraan tadi dibatalkan)
    }, 120);
  });

  if (!vv) return;
  let bingkai = 0;
  const sesuaikan = () => {
    bingkai = 0;
    const kb = tinggiPenuh() - vv.height;
    if (kb > 150) { try { localStorage.setItem('lifi_kb', String(Math.round(kb))); } catch { /* abaikan */ } }
    if (kb >= 120) {
      clearTimeout(hapusTinggi);
      app.style.height = vv.height + 'px';
      app.style.transform = vv.offsetTop ? `translateY(${vv.offsetTop}px)` : '';
    } else if (!kolomKetik(document.activeElement)) {
      app.classList.remove('kb');
      kePenuh();
    }
    if (document.activeElement && document.activeElement.id === 'chat-input') gulirBawah();
  };
  const jadwalkan = () => { if (!bingkai) bingkai = requestAnimationFrame(sesuaikan); };
  vv.addEventListener('resize', jadwalkan);
  vv.addEventListener('scroll', jadwalkan);
  window.addEventListener('scroll', () => { if (window.scrollY) window.scrollTo(0, 0); }, { passive: true });
  // #app (overflow hidden) tidak boleh tergulir; di iPhone bisa terjadi lewat gulir otomatis dan membuat lembar bergeser
  $('app').addEventListener('scroll', () => { if ($('app').scrollTop || $('app').scrollLeft) { $('app').scrollTop = 0; $('app').scrollLeft = 0; } }, { passive: true });
  sesuaikan();
  requestAnimationFrame(() => app.classList.add('kb-animasi'));
}

// ------------------------------------------------------------------ mulai
async function mulai() {
  pasangPenyesuaiKeyboard();
  terapkanTema(bacaTema());
  mediaTerang.addEventListener('change', () => terapkanTema(bacaTema()));
  muatIbadah().then(terapkanMode);
  terapkanMode();
  jadwalKedip();
  const maskotSetelan = $('pengaturan-maskot');
  if (maskotSetelan) maskotSetelan.addEventListener('click', () => poseSetelan('pengaturan-terbalik', 1800));
  document.querySelectorAll('[data-mode-setelan]').forEach((b) => b.addEventListener('click', () => pilihMode(b.dataset.modeSetelan)));
  setInterval(() => { muatIbadah().then(terapkanMode); segarkanHero(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) muatIbadah().then(terapkanMode); });
  setMascot(maskotIstirahat());
  renderChips();
  sambutan();
  gantiTab('chat');
  // Maskot mengintip saat kata sandi diketik
  const sandi = $('input-sandi');
  $('btn-mata').addEventListener('click', () => {
    const tampil = sandi.type === 'password';
    sandi.type = tampil ? 'text' : 'password';
    $('btn-mata').setAttribute('aria-label', tampil ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
  });
  sandi.addEventListener('input', () => $('lock-screen-overlay').classList.toggle('sedang-ketik', sandi.value.length > 0));
  // Saat keyboard terbuka di layar kunci, karakter mengecil (bukan hilang) supaya kolom sandi tetap terlihat
  const kunciEl = $('lock-screen-overlay');
  const cekKbKunci = () => {
    const vvk = window.visualViewport;
    const buka = !!vvk && document.activeElement === sandi && (window.innerHeight - vvk.height) > 120;
    kunciEl.classList.toggle('kb-kunci', buka);
  };
  if (window.visualViewport) window.visualViewport.addEventListener('resize', cekKbKunci);
  sandi.addEventListener('focus', () => setTimeout(cekKbKunci, 350));
  sandi.addEventListener('blur', () => kunciEl.classList.remove('kb-kunci'));

  $('form-masuk').addEventListener('submit', masuk);
  $('form-chat').addEventListener('submit', (e) => { e.preventDefault(); kirim($('chat-input').value); });
  dikteChat = window.buatDikte({
    input: $('chat-input'), ubah: ukurTextarea,
    aktif: (aktif, level) => {
      $('form-chat').classList.toggle('mendikte', aktif);
      $('dikte-indikator').hidden = !aktif;
      $('btn-mikrofon').setAttribute('aria-label', aktif ? 'Berhenti mendengarkan' : 'Mulai dikte');
      document.querySelectorAll('.batang-suara i').forEach((b, i) => b.style.height = (4 + level * [10, 18, 13][i]) + 'px');
      ukurTextarea();
    },
    kabar: (pesan) => { $('dikte-status').textContent = pesan; if (pesan !== 'Mendengarkan…') toast(pesan); },
  });
  $('btn-mikrofon').addEventListener('click', () => { if (!state.mengirim && !state.pratinjau) dikteChat.mulai(); });
  $('btn-batal-dikte').addEventListener('click', () => dikteChat.batal());
  document.addEventListener('click', (e) => { if (!e.target.closest('#kotak-ketik')) dikteChat.batal(); }, true);
  const sesuaikan = $('sesuaikan-dialog');
  sesuaikanChat = window.buatPopoverTertambat(sesuaikan, $('btn-sesuaikan'));
  $('btn-sesuaikan').addEventListener('click', () => { dikteChat.batal(); tutupMenuPlus(); tandaiTombolMode(); sesuaikanChat.ganti(); });
  $('btn-tutup-sesuaikan').addEventListener('click', () => sesuaikanChat.tutup());
  const input = $('chat-input');
  input.addEventListener('input', () => { ukurTextarea(); if (!state.mengirim) setMascot(input.value ? 'mendengar' : maskotIstirahat()); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault();
      kirim(input.value);
    }
  });
  $('btn-obrolan-baru').addEventListener('click', () => { obrolanBaru(); gantiTab('chat'); input.focus(); });
  $('btn-akun-teman').addEventListener('click', bukaTeman);
  $('btn-akun-pasangan').addEventListener('click', bukaPasangan);
  $('btn-akun-ibu-pasangan').addEventListener('click', bukaIbuPasangan);
  $('btn-tutup-teman').addEventListener('click', () => tutupLembar($('teman-modal')));
  $('btn-tutup-pasangan').addEventListener('click', () => tutupLembar($('pasangan-modal')));
  $('btn-tutup-ibu-pasangan').addEventListener('click', () => tutupLembar($('ibu-pasangan-modal')));
  $('btn-pratinjau').addEventListener('click', bukaPratinjau);
  $('btn-jadwal').addEventListener('click', bukaJadwal);
  $('btn-dsb-atur').addEventListener('click', bukaJadwal);
  $('btn-dsb-ajak').addEventListener('click', bukaAjak);
  $('dsb-teman-ajakan').addEventListener('click', jawabAjakanUI);
  $('dsb-ajakan-isi').addEventListener('click', jawabAjakanUI);
  $('ajak-form').addEventListener('submit', kirimAjakUI);
  $('btn-tutup-ajak').addEventListener('click', () => tutupLembar($('ajak-modal')));
  $('jadwal-pengingat').addEventListener('change', simpanPengingat);
  $('btn-tutup-jadwal').addEventListener('click', () => tutupLembar($('jadwal-modal')));
  $('btn-jadwal-tambah').addEventListener('click', () => tampilForm(null));
  $('btn-jadwal-batal').addEventListener('click', tutupForm);
  $('jadwal-form').addEventListener('submit', simpanJadwal);
  $('btn-jadwal-hapus').addEventListener('click', hapusJadwalUI);
  $('jadwal-daftar').addEventListener('click', (e) => { const b = e.target.closest('[data-jadwal]'); const j = b && (state.jadwal || []).find((x) => x.id === b.dataset.jadwal); if (j) tampilForm(j); });
  $('btn-tutup-pratinjau').addEventListener('click', () => tutupLembar($('pratinjau-modal')));
  $('pratinjau-daftar').addEventListener('click', mulaiPratinjau);
  $('btn-kembali-pratinjau').addEventListener('click', selesaiPratinjau);
  $('btn-setuju-ibu').addEventListener('click', async () => { try { await apiJson('/api/ibu/setuju', { method: 'POST', body: '{}' }); state.setujuIbu = true; tutupLembar($('privasi-ibu-modal')); } catch (err) { toast(err.message); } });
  $('btn-teman-tambah').addEventListener('click', temanBaru);
  $('teman-daftar').addEventListener('click', aksiTeman);
  $('btn-pasangan-tambah').addEventListener('click', pasanganBaru);
  $('pasangan-daftar').addEventListener('click', aksiPasangan);
  $('btn-ibu-pasangan-tambah').addEventListener('click', ibuPasanganBaru);
  $('ibu-pasangan-daftar').addEventListener('click', aksiIbuPasangan);
  $('btn-setuju-privasi').addEventListener('click', setujuPrivasi);
  $('btn-setuju-pasangan').addEventListener('click', setujuPasangan);
  $('btn-setuju-ibu-pasangan').addEventListener('click', setujuIbuPasangan);
  $('btn-keluar-privasi').addEventListener('click', keluar);
  $('btn-pengaturan').addEventListener('click', bukaPengaturan);
  $('btn-tutup-pengaturan').addEventListener('click', tutupPengaturan);
  $('settings-modal').addEventListener('click', (e) => { if (e.target.id === 'settings-modal') tutupPengaturan(); });
  document.querySelectorAll('.tema-btn').forEach((b) => b.addEventListener('click', () => pilihTema(b.dataset.tema)));
  $('btn-keluar').addEventListener('click', keluar);
  $('btn-panel').addEventListener('click', () => (document.getElementById('app').classList.contains('panel-buka') ? tutupPanel() : bukaPanel()));
  $('tutup-panel').addEventListener('click', tutupPanel);
  $('btn-dasbor').addEventListener('click', () => ($('tab-dasbor').classList.contains('hidden') ? bukaDasbor() : tutupDasbor()));
  $('btn-tutup-dasbor').addEventListener('click', tutupDasbor);
  $('btn-ke-memori').addEventListener('click', () => { state.subMemori = 'ingatan'; gantiTab('memori'); });
  $('btn-ke-skill').addEventListener('click', () => { state.subMemori = 'skill'; gantiTab('memori'); });
  $('btn-dasbor-agent').addEventListener('click', bukaAgent);
  $('btn-tutup-memori').addEventListener('click', tutupMemori);
  $('btn-tutup-agent').addEventListener('click', tutupAgent);
  $('rumah-segar').addEventListener('click', () => { if (state.ibu || state.teman || state.pasangan || state.ibuPasangan) muatRumahTamu(); else { muatAgent(); muatRingkasAgent(); } });
  $('rumah-perlu').addEventListener('click', () => { window.rumahLifi.panel('aktivitas', true); });
  $('memori-modal').addEventListener('click', (e) => { if (e.target.id === 'memori-modal') tutupMemori(); });
  $('btn-perlu').addEventListener('click', bukaPerlu);
  $('btn-tutup-perlu').addEventListener('click', tutupPerlu);
  $('perlu-modal').addEventListener('click', (e) => { if (e.target.id === 'perlu-modal') tutupPerlu(); });
  $('btn-semua-sholat').addEventListener('click', () => {
    state.semuaSholat = !state.semuaSholat;
    $('btn-semua-sholat').setAttribute('aria-expanded', String(state.semuaSholat));
    $('btn-semua-sholat').textContent = state.semuaSholat ? 'Ringkas' : 'Semua waktu sholat';
    if (state.dasbor) renderLinimasa(state.dasbor);
  });
  $('kartu-kuliah').addEventListener('click', () => {
    const buka = $('kuliah-wadah').classList.toggle('hidden') === false;
    $('kartu-kuliah').setAttribute('aria-expanded', buka ? 'true' : 'false');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // lembar di atas panel: tutup lembarnya saja, panel tetap terbuka
    if (document.querySelector('#memori-modal:not(.hidden), #perlu-modal:not(.hidden), #semua-modal:not(.hidden), #atur-folder-modal:not(.hidden), #settings-modal:not(.hidden), #notif-modal:not(.hidden)')) { tutupMemori(); tutupPerlu(); tutupSemua(); tutupAtur(); return; }
    tutupPanel(); tutupDasbor(); tutupMenuPlus();
  });
  pasangGeser();
  $('btn-gaya').addEventListener('click', () => pilihMode({ auto: 'skena', skena: 'santri', santri: 'netral', netral: 'auto' }[bacaPilihanMode()] || 'auto'));
  $('btn-ngobrol').addEventListener('click', () => { try { localStorage.setItem('lifi_ngobrol', URUT_NGOBROL[bacaNgobrol()]); } catch { /* mode privat */ } tandaiNgobrol(); });
  $('btn-plus').addEventListener('click', (e) => { e.stopPropagation(); dikteChat?.batal(); const m = $('menu-plus'); const buka = m.classList.toggle('hidden') === false; $('btn-plus').setAttribute('aria-expanded', buka ? 'true' : 'false'); });
  document.querySelectorAll('[data-huruf]').forEach((b) => b.addEventListener('click', () => {
    try { localStorage.setItem('lifi-huruf', b.dataset.huruf); } catch { /* mode privat */ }
    terapkanHuruf();
  }));
  document.addEventListener('click', (e) => { if (!e.target.closest('#menu-plus, #btn-plus')) tutupMenuPlus(); if (!e.target.closest('.aksi-riwayat')) tutupMenuRiwayat(); });
  $('btn-memori-aktif').addEventListener('click', tutupMenuPlus);
  const pesan = $('chat-messages'), turun = $('btn-turun');
  const cekTurun = () => turun.classList.toggle('tampil', pesan.scrollHeight - pesan.scrollTop - pesan.clientHeight > 160);
  pesan.addEventListener('scroll', cekTurun, { passive: true });
  new MutationObserver(cekTurun).observe(pesan, { childList: true, subtree: true });
  turun.addEventListener('click', () => pesan.scrollTo({ top: pesan.scrollHeight, behavior: 'smooth' }));
  $('history-list-container').addEventListener('click', aksiRiwayat);
  $('history-list-container').addEventListener('click', aksiFolder);
  $('semua-daftar').addEventListener('click', aksiRiwayat);
  $('semua-daftar').addEventListener('scroll', () => { const d = $('semua-daftar'); if (d.scrollTop + d.clientHeight > d.scrollHeight - 240) muatSemua(false); }, { passive: true });
  $('semua-filter').addEventListener('click', (e) => { const b = e.target.closest('[data-filter]'); if (!b) return; state.semua.filter = b.dataset.filter; renderFilterSemua(); muatSemua(true); });
  $('semua-cari').addEventListener('input', () => { clearTimeout(state.timerCariSemua); state.timerCariSemua = setTimeout(() => muatSemua(true), 300); });
  $('btn-tutup-semua').addEventListener('click', tutupSemua);
  $('semua-modal').addEventListener('click', (e) => { if (e.target.id === 'semua-modal') tutupSemua(); });
  $('btn-cari-panel').addEventListener('click', () => { bukaSemua('semua'); setTimeout(() => $('semua-cari').focus({ preventScroll: true }), 380); });
  pasangTekanLama();
  $('settings-modal').addEventListener('click', bukaTutupLipat);
  $('btn-simpan-profil').addEventListener('click', simpanProfil);
  $('btn-perbarui').addEventListener('click', perbaruiAplikasi);
  $('btn-profil-biaya').addEventListener('click', () => bukaAgent('aktivitas'));
  $('btn-atur-tambah').addEventListener('click', folderBaru);
  $('btn-tutup-atur').addEventListener('click', tutupAtur);
  $('atur-folder-modal').addEventListener('click', (e) => { if (e.target.id === 'atur-folder-modal') tutupAtur(); });
  $('atur-folder-daftar').addEventListener('click', aksiAtur);
  pasangSeretFolder();
  $('chat-messages').addEventListener('click', aksiMemori);
  $('chat-messages').addEventListener('click', aksiStruk);
  $('input-foto').addEventListener('change', pilihFoto);
  $('input-dokumen').addEventListener('change', pilihDokumen);
  $('btn-dokumen').addEventListener('click', () => { tutupMenuPlus(); $('input-dokumen').click(); });
  $('btn-foto').addEventListener('click', () => { tutupMenuPlus(); $('input-foto').click(); });
  $('btn-hapus-foto').addEventListener('click', () => { hapusFoto(); perbaruiFotoIngat(); });
  $('btn-lupakan-foto').addEventListener('click', lupakanFoto);
  $('tab-memori').addEventListener('click', (e) => {
    const k = e.target.closest('button[data-kategori]');
    if (k) { state.kategori = k.dataset.kategori; renderMemori(); return; }
    aksiMemori(e);
  });
  $('btn-tambah-memori').addEventListener('click', () => {
    const form = $('form-memori-baru');
    form.classList.toggle('hidden');
    if (!form.classList.contains('hidden')) fokusHalus($('memori-baru-isi'));
  });
  $('btn-batal-memori').addEventListener('click', () => $('form-memori-baru').classList.add('hidden'));
  $('form-memori-baru').addEventListener('submit', simpanMemoriBaru);
  $('memori-baru-kategori').innerHTML = Object.entries(KATEGORI).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('btn-ekspor-memori').addEventListener('click', eksporMemori);
  document.querySelectorAll('.btn-rahasia').forEach((b) => b.addEventListener('click', () => alihRahasia(b.dataset.rahasia)));
  $('btn-segarkan-dasbor').addEventListener('click', () => { tutupSemuaRahasia(); muatDasbor(true); });
  // Tiket tagihan: ketuk untuk menampilkan / menyembunyikan jumlah
  const tiket = $('kartu-tagihan');
  tiket.addEventListener('click', () => alihRahasia('tagihan'));
  tiket.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alihRahasia('tagihan'); } });
  // Kartu tugas: ketuk untuk membuka daftar tugas
  $('kartu-tugas').addEventListener('click', () => {
    const w = $('tugas-daftar-wadah'); const buka = w.classList.toggle('hidden') === false;
    $('kartu-tugas').setAttribute('aria-expanded', buka ? 'true' : 'false');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) tutupSemuaRahasia();
    else if ($('lock-screen-overlay').classList.contains('hidden')) muatNotif().catch(() => {});
  });
  $('btn-notif').addEventListener('click', () => bukaNotif());
  $('btn-tutup-notif').addEventListener('click', tutupNotif);
  $('notif-modal').addEventListener('click', (e) => { if (e.target.id === 'notif-modal') tutupNotif(); });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/?bahas="]');
    if (!a) return;
    e.preventDefault();
    bukaBahasUI(new URL(a.href, location.origin).searchParams.get('bahas'));
  });
  $('notif-daftar').addEventListener('click', tombolNotif);
  $('btn-notif-ke-pengaturan').addEventListener('click', () => { tutupNotif(); bukaPengaturan(); });
  $('btn-push-aktif').addEventListener('click', aktifkanPush);
  $('btn-passkey').addEventListener('click', masukPasskey);
  $('btn-passkey-tambah').addEventListener('click', daftarPasskey);
  $('passkey-daftar').addEventListener('click', hapusPasskey);
  document.querySelectorAll('.sub-memori').forEach((b) => b.addEventListener('click', () => gantiSubMemori(b.dataset.sub)));
  $('skill-daftar').addEventListener('click', aksiSkillDaftar);
  $('btn-tambah-skill').addEventListener('click', () => bukaEditorSkill(null));
  $('btn-tutup-skill').addEventListener('click', tutupEditorSkill);
  $('skill-modal').addEventListener('click', (e) => { if (e.target.id === 'skill-modal') tutupEditorSkill(); });
  $('form-skill').addEventListener('submit', simpanSkill);
  $('btn-reset-skill').addEventListener('click', tombolBahayaSkill);
  $('btn-hapus-skill').addEventListener('click', tombolBahayaSkill);
  $('btn-push-tes').addEventListener('click', tesPush);
  $('btn-push-mati').addEventListener('click', matikanPush);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.t === 'buka-notif') bukaNotif(e.data.id); });
  }
  $('btn-memori-aktif').addEventListener('click', () => { sesuaikanChat.tutup(false, true); bukaPopover(); });
  $('btn-tutup-popover').addEventListener('click', tutupPopover);
  $('pengingat-daftar').addEventListener('click', hapusPengingatTab);
  $('jadwal-lifi').addEventListener('click', saklarJadwal);
  $('btn-popover-ke-memori').addEventListener('click', () => { state.subMemori = 'ingatan'; gantiTab('memori'); });
  document.querySelectorAll('.model-btn').forEach((b) => b.addEventListener('click', () => pilihModel(b.dataset.model)));
  $('btn-pagu').addEventListener('click', ubahPagu);
  $('history-search-input').addEventListener('input', () => { clearTimeout(state.timerCari); state.timerCari = setTimeout(muatRiwayat, 300); });
  $('btn-clear-search').addEventListener('click', () => { $('history-search-input').value = ''; muatRiwayat(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { tutupPengaturan(); tutupPopover(); tutupNotif(); tutupEditorSkill(); } });

  try {
    const sesi = await apiJson('/api/sesi');
    if (sesi.masuk) { state.pratinjau = sesi.pratinjau || null; state.setujuIbu = sesi.setuju; bukaKunci(!!sesi.ibu, sesi.teman ? sesi : null, sesi.pasangan ? sesi : null, sesi.ibu_pasangan ? sesi : null); } else tampilkanKunci();
  } catch {
    tampilkanKunci('Server Li-Fi tidak terjangkau. Cek internet lalu muat ulang.');
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}

document.addEventListener('DOMContentLoaded', mulai);
