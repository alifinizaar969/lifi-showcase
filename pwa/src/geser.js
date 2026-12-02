// Penggeseran sesi kerja agent (15 Nov 2026, pengembangan terakhir sebelum rilis).
// 1) Otomatis: tugas yang kekurangan jam produktif boleh mengambil slot sesi tugas lain yang deadline-nya lebih lambat,
//    asal tugas itu tetap selesai sebelum target H-2-nya. Langsung dijalankan, bisa dibatalkan dari notifikasi.
// 2) Lewat chat: lihat sesi, geser satu sesi, kosongkan waktu, dahulukan tugas (struk dengan Batalkan 10 menit).
// Hanya sesi 📚 buatan Li-Fi (agent_sesi) yang disentuh; acara pemilik di kalender tidak pernah diubah.
import {
  ATUR, MENIT, cariSlot, rencanakan, batasKerja, tglWib, msDari, jamTeks, teksSesi, muatSibuk,
  pengaturan, setel, jurnal,
} from './agent.js';
import { kalenderSiap, buatAcara, ubahAcaraKalender, hapusAcaraBuatanLifi, acaraTanggal } from './google.js';
import { parameterBelajar } from './belajar.js';

export const JEDA_AMAN = 3 * 3600000;     // sesi yang mulai < 3 jam lagi tidak digeser otomatis
export const MAKS_PINDAH = 4;             // sesi tugas lain yang boleh dipindah per penggeseran (batas subrequest)
const BERLAKU_BATAL = 12 * 3600000;       // tombol "Batalkan penggeseran" berlaku 12 jam
const HARI = 86400000;

const jeda = (s) => [s.mulai - ATUR.jeda * MENIT, s.selesai + ATUR.jeda * MENIT];
const ms = (deadline, kini) => batasKerja(deadline, kini) || Infinity;

// Target selesai sebuah tugas (sama dengan rencanakan): akhir H-2 untuk deadline tanggal; dibatasi batas kerja
export function targetSelesai(deadline, kini) {
  const batas = batasKerja(deadline, kini);
  return Math.min(batas, msDari(deadline.slice(0, 10), 0) - (ATUR.target_h - 1) * HARI);
}

const hitungPerHari = (daftar) => {
  const h = {};
  daftar.forEach((m) => { const d = tglWib(m); h[d] = (h[d] || 0) + 1; });
  return h;
};

// Inti (tanpa I/O, diuji di uji_geser_unit.mjs).
// dasar: waktu sibuk yang TIDAK boleh disentuh (kalender, sholat, blok, sesi yang tidak boleh digeser) sudah dengan jeda.
// donor: sesi tugas lain yang boleh dipindah [{id, tugas_id, mulai, selesai, deadline}].
// sesiTugas: {tugas_id: [mulai…]} semua sesi mendatang per tugas (untuk batas sesi per hari).
// tugas: {tugas_id, deadline, butuh, perHari}. mode 'kurang' = ambil hanya bila kekurangan berkurang;
// 'dahulu' = juga bila tugas selesai lebih awal (perintah "dahulukan" dari chat).
// ujung: batas data kalender yang termuat (sesi pindahan tidak boleh melewatinya).
export function rencanaGeser({ dasar, donor, sesiTugas = {}, tugas, dari, kini, ujung, hindari = new Set(), mode = 'kurang', maks = MAKS_PINDAH }) {
  const batasTugas = ms(tugas.deadline, kini);
  const kandidat = donor
    .filter((s) => s.tugas_id !== tugas.tugas_id && s.mulai < batasTugas && s.mulai >= kini + JEDA_AMAN)
    .filter((s) => mode === 'dahulu' || ms(s.deadline, kini) > batasTugas)
    .sort((a, b) => ms(b.deadline, kini) - ms(a.deadline, kini) || a.mulai - b.mulai);
  const sibukTanpa = (ambil) => [...dasar, ...donor.filter((s) => !ambil.has(s.id)).map(jeda)];
  const rencana = (ambil) => rencanakan(sibukTanpa(ambil), dari, tugas.deadline, kini, tugas.butuh, { ...tugas.perHari }, hindari);
  const nilai = (r) => [r.kurang, r.sesi.length ? Math.max(...r.sesi.map((x) => x.selesai)) : 0];
  const lebihBaik = (a, b) => a[0] < b[0] || (mode === 'dahulu' && a[0] === b[0] && a[1] < b[1] - 30 * MENIT);

  let terbaik = rencana(new Set());
  let diambil = [];
  let pindah = [];
  for (const s of kandidat) {
    if (diambil.length >= maks) break;
    if (mode === 'kurang' && terbaik.kurang === 0) break;
    const coba = [...diambil, s];
    const ambil = new Set(coba.map((x) => x.id));
    const r = rencana(ambil);
    if (!lebihBaik(nilai(r), nilai(terbaik))) continue;
    // sesi yang diambil dipindah ke slot kosong lain, tetap sebelum target H-2 tugasnya sendiri
    const sibuk = [...sibukTanpa(ambil), ...r.sesi.map(jeda)];
    const hasil = [];
    let ok = true;
    for (const x of coba) {
      const target = Math.min(targetSelesai(x.deadline, kini), ujung);
      const tetap = (sesiTugas[x.tugas_id] || []).filter((m) => !ambil.has(idDari(donor, x.tugas_id, m)));
      const perHari = hitungPerHari([...tetap, ...hasil.filter((h) => h.tugas_id === x.tugas_id).flatMap((h) => h.baru.map((b) => b.mulai))]);
      const durasi = Math.round((x.selesai - x.mulai) / MENIT);
      const p = slotUtuh(sibuk, dari, target, durasi, perHari, Math.max(2, ATUR.sesi_per_hari), hindari);
      if (!pasPenuh(p, durasi)) { ok = false; break; }
      p.sesi.forEach((b) => sibuk.push(jeda(b)));
      hasil.push({ ...x, baru: p.sesi });
    }
    if (!ok) continue;
    diambil = coba;
    terbaik = r;
    pindah = hasil;
  }
  return { rencana: terbaik, pindah };
}
// cariSlot menganggap sisa < sesi_min sebagai pembulatan; untuk memindah sesi, menitnya harus utuh
// Memindah sesi = satu potongan utuh dengan durasi sama (cariSlot dipanggil dengan sesi_min = durasi; fungsi sinkron)
function slotUtuh(sibuk, dari, batas, durasi, perHari, maks, hindari) {
  const simpan = ATUR.sesi_min;
  ATUR.sesi_min = Math.min(durasi, ATUR.sesi_maks);
  try { return cariSlot(sibuk, dari, batas, durasi, perHari, maks, hindari); } finally { ATUR.sesi_min = simpan; }
}
const pasPenuh = (p, durasi) => p.sesi.length > 0 && p.sesi.reduce((a, b) => a + (b.selesai - b.mulai), 0) >= durasi * MENIT;
const idDari = (donor, tugasId, mulai) => (donor.find((d) => d.tugas_id === tugasId && d.mulai === mulai) || {}).id;

// ------------------------------------------------------------------ menjalankan dan membatalkan
async function pindahkanSesi(env, s, mulai, selesai, kini = Date.now()) {
  let eventId = s.event_id;
  if (eventId && kalenderSiap(env)) {
    try {
      await ubahAcaraKalender(env, eventId, {
        start: { dateTime: new Date(mulai).toISOString(), timeZone: 'Asia/Jakarta' },
        end: { dateTime: new Date(selesai).toISOString(), timeZone: 'Asia/Jakarta' },
      });
    } catch (e) {
      // acara 📚 sudah dihapus manual di Google Kalender: buat yang baru di jam tujuan
      if (!/HTTP (404|410)/.test(e.message)) throw e;
      eventId = await acaraSesiBaru(env, s.tugas_id, mulai, selesai);
    }
  }
  await env.DB.prepare("UPDATE agent_sesi SET mulai = ?, selesai = ?, status = 'rencana', event_id = ? WHERE id = ?").bind(mulai, selesai, eventId, s.id).run();
}

async function acaraSesiBaru(env, tugasId, mulai, selesai) {
  const t = await env.DB.prepare('SELECT nama, deadline, langkah FROM agent_tugas WHERE tugas_id = ?').bind(tugasId).first();
  if (!kalenderSiap(env) || !t) return null;
  const langkah = JSON.parse(t.langkah || '[]');
  return buatAcara(env, {
    judul: `📚 ${t.nama}`, tanggal: tglWib(mulai), jam_mulai: jamTeks(mulai).replace('.', ':'), jam_selesai: jamTeks(selesai).replace('.', ':'),
    catatan: `Sesi kerja dari agent Li-Fi (deadline ${String(t.deadline || '').slice(0, 10)}).${langkah.length ? '\nLangkah: ' + langkah.join(' → ') : ''}`,
  });
}

export async function buatSesi(env, tugasId, mulai, selesai, kini) {
  const eventId = await acaraSesiBaru(env, tugasId, mulai, selesai);
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO agent_sesi (id, tugas_id, mulai, selesai, event_id, status, dibuat) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, tugasId, mulai, selesai, eventId, 'rencana', kini).run();
  return id;
}

async function hapusSesi(env, id) {
  const s = await env.DB.prepare('SELECT event_id FROM agent_sesi WHERE id = ?').bind(id).first();
  if (s && s.event_id && kalenderSiap(env)) await hapusAcaraBuatanLifi(env, s.event_id).catch(() => {});
  await env.DB.prepare("UPDATE agent_sesi SET status = 'batal' WHERE id = ?").bind(id).run();
}

// Menjalankan perubahan dan menyimpan catatan pembatalan.
// pindah: [{id, mulai, selesai, baru:[{mulai, selesai}]}] (potongan pertama memindahkan acara yang sama, sisanya acara baru);
// hapus: id sesi yang dibatalkan; buat: [{tugas_id, mulai, selesai}]. Mengembalikan id catatan.
export async function terapkanPerubahan(env, perubahan, kini) {
  const id = crypto.randomUUID();
  const catatan = { waktu: kini, tugas: perubahan.tugas || null, pindah: [], hapus: [], buat: [], blok: null, dibatalkan: false };
  try {
    await langkahPerubahan(env, perubahan, catatan, kini);
  } catch (e) {
    // gagal di tengah (mis. Google Kalender error): kembalikan yang sudah terlanjur berubah supaya jadwal tidak setengah jadi
    await setel(env, 'agent:geser:' + id, JSON.stringify(catatan));
    const pulih = await pulihkanGeser(env, id, kini, { otomatis: true }).then(() => 'dikembalikan', (e2) => 'gagal dikembalikan: ' + e2.message);
    await jurnal(env, 'rencana', `Penggeseran gagal (${e.message}); perubahan ${pulih}`, kini);
    throw new Error(`Penggeseran gagal (${e.message}). Jadwal ${pulih === 'dikembalikan' ? 'sudah dikembalikan seperti semula' : 'mungkin setengah berubah, cek Google Kalender'}.`);
  }
  await setel(env, 'agent:geser:' + id, JSON.stringify(catatan));
  return id;
}

async function langkahPerubahan(env, { pindah = [], hapus = [], buat = [], blok = null }, catatan, kini) {
  for (const x of pindah) {
    const s = await env.DB.prepare('SELECT * FROM agent_sesi WHERE id = ?').bind(x.id).first();
    if (!s) continue;
    const [pertama, ...lain] = x.baru;
    await pindahkanSesi(env, s, pertama.mulai, pertama.selesai, kini);
    const catat = { id: s.id, mulai: s.mulai, selesai: s.selesai, tambahan: [] };
    catatan.pindah.push(catat); // dicatat segera supaya bisa dikembalikan bila langkah berikutnya gagal
    for (const b of lain) catat.tambahan.push(await buatSesi(env, s.tugas_id, b.mulai, b.selesai, kini));
  }
  for (const id of hapus) {
    const s = await env.DB.prepare('SELECT * FROM agent_sesi WHERE id = ?').bind(id).first();
    if (!s) continue;
    await hapusSesi(env, id);
    catatan.hapus.push({ tugas_id: s.tugas_id, mulai: s.mulai, selesai: s.selesai });
  }
  for (const b of buat) catatan.buat.push(await buatSesi(env, b.tugas_id, b.mulai, b.selesai, kini));
  if (blok) {
    const daftar = JSON.parse((await pengaturan(env, 'agent:blok')) || '[]').filter((x) => x.selesai > kini);
    daftar.push(blok);
    await setel(env, 'agent:blok', JSON.stringify(daftar.slice(-30)));
    catatan.blok = blok;
  }
}

// Mengembalikan keadaan sebelum penggeseran (tombol notifikasi atau Batalkan di struk chat)
export async function pulihkanGeser(env, id, kini = Date.now(), { otomatis = false } = {}) {
  const c = JSON.parse((await pengaturan(env, 'agent:geser:' + id)) || 'null');
  if (!c) throw new Error('Catatan penggeseran ini sudah tidak ada.');
  if (c.dibatalkan) throw new Error('Penggeseran ini sudah dibatalkan.');
  if (kini - c.waktu > BERLAKU_BATAL) throw new Error('Sudah lewat 12 jam, tidak bisa dibatalkan lagi. Minta Li-Fi menggeser lewat chat ya.');
  const terlibat = [...c.pindah.map((x) => x.id), ...c.pindah.flatMap((x) => x.tambahan), ...c.buat];
  if (terlibat.length) {
    const { results } = await env.DB.prepare(`SELECT id, mulai, status FROM agent_sesi WHERE id IN (${terlibat.map(() => '?').join(',')})`).bind(...terlibat).all();
    if (results.some((s) => s.status !== 'rencana' || s.mulai <= kini)) throw new Error('Sebagian sesinya sudah berjalan, jadi tidak bisa dibatalkan lagi.');
  }
  for (const sid of [...c.buat, ...c.pindah.flatMap((x) => x.tambahan)]) await hapusSesi(env, sid);
  for (const x of c.pindah) {
    const s = await env.DB.prepare('SELECT * FROM agent_sesi WHERE id = ?').bind(x.id).first();
    if (s && x.mulai > kini) await pindahkanSesi(env, s, x.mulai, x.selesai, kini);
  }
  for (const h of c.hapus) if (h.mulai > kini) await buatSesi(env, h.tugas_id, h.mulai, h.selesai, kini);
  if (c.blok) {
    const daftar = JSON.parse((await pengaturan(env, 'agent:blok')) || '[]').filter((x) => !(x.mulai === c.blok.mulai && x.selesai === c.blok.selesai));
    await setel(env, 'agent:blok', JSON.stringify(daftar));
  }
  // jangan langsung digeser ulang otomatis untuk tugas yang sama
  if (c.tugas && !otomatis) await setel(env, 'agent:tanpa_geser:' + c.tugas, kini + 24 * 3600000);
  c.dibatalkan = true;
  await setel(env, 'agent:geser:' + id, JSON.stringify(c));
  if (!otomatis) await jurnal(env, 'rencana', 'Penggeseran dibatalkan pemilik; sesi dikembalikan', kini);
  return 'Oke, penggeseran dibatalkan. Sesi kembali seperti semula.';
}

// ------------------------------------------------------------------ data dari D1
// Sesi mendatang tugas aktif (bukan manual) yang masih rencana: bahan donor
export async function sesiMendatang(env, kini) {
  const { results } = await env.DB.prepare(`SELECT s.id, s.tugas_id, s.mulai, s.selesai, s.event_id, t.deadline, t.nama FROM agent_sesi s
    JOIN agent_tugas t ON t.tugas_id = s.tugas_id WHERE s.status = 'rencana' AND t.status = 'aktif' AND s.mulai > ? ORDER BY s.mulai`).bind(kini).all();
  return results.filter((s) => s.deadline);
}

const kelompokPerTugas = (sesi) => {
  const h = {};
  sesi.forEach((s) => { (h[s.tugas_id] = h[s.tugas_id] || []).push(s.mulai); });
  return h;
};

// Dipanggil susunRencana saat tugas kekurangan waktu. sibukLengkap: hasil muatSibuk (termasuk semua sesi agent).
// Mengembalikan null bila tidak ada yang bisa digeser, atau {rencana, pindah}.
export async function cobaGeserOtomatis(env, tugas, sibukLengkap, ujung, kini) {
  const henti = Number(await pengaturan(env, 'agent:tanpa_geser:' + tugas.tugas_id)) || 0;
  if (henti > kini) return null;
  const sesi = await sesiMendatang(env, kini);
  const donor = sesi.filter((s) => s.tugas_id !== tugas.tugas_id);
  if (!donor.length) return null;
  const tandaDonor = new Set(donor.map((s) => jeda(s).join(':')));
  const dasar = sibukLengkap.filter((x) => !tandaDonor.has(x.join(':')));
  const { hindari } = await parameterBelajar(env).catch(() => ({ hindari: new Set() }));
  const hasil = rencanaGeser({ dasar, donor, sesiTugas: kelompokPerTugas(sesi), tugas, dari: kini + 30 * MENIT, kini, ujung, hindari, mode: 'kurang' });
  return hasil.pindah.length ? hasil : null;
}

export function teksPindah(pindah, kini, namaTugas = {}) {
  return pindah.map((x) => `${namaTugas[x.tugas_id] || x.nama || 'tugas lain'}: ${teksSesi(x, kini)} → ${x.baru.map((b) => teksSesi(b, kini)).join(' + ')}`).join('; ');
}

// ------------------------------------------------------------------ alat chat
const cariTugas = async (env, nama) => {
  const q = String(nama || '').trim().toLowerCase();
  if (!q) throw new Error('Tugasnya belum disebut.');
  const { results } = await env.DB.prepare("SELECT * FROM agent_tugas WHERE status = 'aktif'").all();
  const cocok = results.filter((t) => t.nama.toLowerCase().includes(q) || q.includes(t.nama.toLowerCase()));
  if (!cocok.length) throw new Error(`Tidak ada tugas aktif yang dikawal agent dengan nama "${nama}". Lihat daftar dengan lihat_sesi_kerja.`);
  if (cocok.length > 1) throw new Error(`Ada beberapa tugas yang cocok: ${cocok.map((t) => t.nama).join(', ')}. Tanyakan yang mana.`);
  return cocok[0];
};
const cariSesi = async (env, id) => {
  const q = String(id || '').trim();
  if (q.length < 6) throw new Error('id sesi minimal 6 karakter (ambil dari lihat_sesi_kerja).');
  const { results } = await env.DB.prepare(`SELECT s.*, t.nama, t.deadline FROM agent_sesi s JOIN agent_tugas t ON t.tugas_id = s.tugas_id
    WHERE s.id LIKE ? AND s.status = 'rencana'`).bind(q + '%').all();
  if (results.length !== 1) throw new Error('Sesi tidak ditemukan atau sudah berjalan. Lihat daftar dengan lihat_sesi_kerja.');
  return results[0];
};
const tanggalSah = (t) => /^\d{4}-\d{2}-\d{2}$/.test(String(t || ''));
const jamSah = (j) => /^\d{1,2}[:.]\d{2}$/.test(String(j || ''));
const menitDari = (j) => { const [h, m] = String(j).split(/[:.]/).map(Number); return h * 60 + m; };

// Bentrok dengan acara kalender (bukan sesi Li-Fi) di tanggal itu
async function bentrokKalender(env, mulai, selesai) {
  if (!kalenderSiap(env)) return [];
  const acara = await acaraTanggal(env, tglWib(mulai)).catch(() => []);
  return acara.filter((a) => a.mulai && a.mulai.includes('T') && !String(a.judul).startsWith('📚')
    && Date.parse(a.mulai) < selesai && Date.parse(a.selesai || a.mulai) > mulai)
    .map((a) => `${a.judul} ${jamTeks(Date.parse(a.mulai))}–${jamTeks(Date.parse(a.selesai || a.mulai))}`);
}

export async function lihatSesiKerja(env, input = {}, kini = Date.now()) {
  const dari = tanggalSah(input.dari) ? msDari(input.dari, 0) : kini;
  const sampai = tanggalSah(input.sampai) ? msDari(input.sampai, 24 * 60) : kini + 14 * HARI;
  const { results } = await env.DB.prepare(`SELECT s.id, s.mulai, s.selesai, s.status, t.nama, t.deadline FROM agent_sesi s
    JOIN agent_tugas t ON t.tugas_id = s.tugas_id WHERE s.status IN ('rencana','ditagih') AND s.selesai > ? AND s.mulai < ? ORDER BY s.mulai LIMIT 40`).bind(dari, sampai).all();
  if (!results.length) return 'Tidak ada sesi kerja agent di rentang itu.';
  return JSON.stringify(results.map((s) => ({ id: s.id.slice(0, 8), tugas: s.nama, waktu: `${tglWib(s.mulai)} ${jamTeks(s.mulai)}–${jamTeks(s.selesai)}`,
    deadline: String(s.deadline || '').slice(0, 10), status: s.status === 'ditagih' ? 'sedang berjalan' : 'terjadwal' })));
}

// rapikan (dipanggil rapikanData; menyusun rencana yang akan dijalankan dan ringkasannya untuk struk)
export async function rapikanGeserChat(env, jenis, d, kini = Date.now()) {
  if (jenis === 'geser_sesi_kerja') {
    const s = await cariSesi(env, d.sesi_id || d.id);
    if (!tanggalSah(d.tanggal) || !jamSah(d.jam_mulai)) throw new Error('Butuh tanggal (YYYY-MM-DD) dan jam_mulai (HH:mm).');
    const mulai = msDari(d.tanggal, menitDari(d.jam_mulai));
    const selesai = mulai + (s.selesai - s.mulai);
    if (mulai < kini + 10 * MENIT) throw new Error('Waktu tujuannya sudah lewat atau terlalu dekat.');
    const bentrok = await bentrokKalender(env, mulai, selesai);
    if (bentrok.length && !d.paksa) throw new Error(`Bentrok dengan ${bentrok.join(', ')}. Tanyakan dulu ke raka; kalau dia tetap mau, panggil lagi dengan paksa: true.`);
    return { tugas: s.nama, ringkas: `${s.nama}: ${teksSesi(s, kini)} → ${teksSesi({ mulai, selesai }, kini)}${bentrok.length ? ' (bentrok: ' + bentrok.join(', ') + ')' : ''}`,
      rencana: { pindah: [{ id: s.id, baru: [{ mulai, selesai }] }] } };
  }
  if (jenis === 'kosongkan_waktu') {
    if (!tanggalSah(d.tanggal) || !jamSah(d.jam_mulai) || !jamSah(d.jam_selesai)) throw new Error('Butuh tanggal, jam_mulai, dan jam_selesai.');
    const m0 = msDari(d.tanggal, menitDari(d.jam_mulai));
    const m1 = msDari(d.tanggal, menitDari(d.jam_selesai));
    if (m1 <= m0 || m1 <= kini) throw new Error('Rentang waktunya tidak sah atau sudah lewat.');
    const blok = { mulai: m0, selesai: m1 };
    const ujung = kini + 10 * HARI;
    const sesi = await sesiMendatang(env, kini);
    const kena = sesi.filter((s) => s.mulai < m1 && s.selesai > m0);
    if (!kena.length) return { ringkas: `Tidak ada sesi Li-Fi di ${teksSesi(blok, kini)}; waktu itu kutandai kosong supaya tidak diisi agent.`, rencana: { blok } };
    const tandaKena = new Set(kena.map((x) => jeda(x).join(':')));
    const sibuk = (await muatSibuk(env, kini, ujung)).filter((x) => !tandaKena.has(x.join(':')));
    sibuk.push([m0, m1]);
    const { hindari } = await parameterBelajar(env).catch(() => ({ hindari: new Set() }));
    const pindah = [];
    const gagal = [];
    for (const s of kena) {
      const perHari = hitungPerHari(sesi.filter((x) => x.tugas_id === s.tugas_id && !kena.includes(x)).map((x) => x.mulai));
      const durasi = Math.round((s.selesai - s.mulai) / MENIT);
      let p = slotUtuh(sibuk, kini + 30 * MENIT, Math.min(targetSelesai(s.deadline, kini), ujung), durasi, perHari, Math.max(2, ATUR.sesi_per_hari), hindari);
      if (!pasPenuh(p, durasi)) p = slotUtuh(sibuk, kini + 30 * MENIT, Math.min(batasKerja(s.deadline, kini), ujung), durasi, perHari, 2, hindari);
      if (!pasPenuh(p, durasi)) { gagal.push(s); continue; }
      p.sesi.forEach((b) => sibuk.push(jeda(b)));
      pindah.push({ ...s, baru: p.sesi });
    }
    const ringkas = [pindah.length ? teksPindah(pindah, kini) : '', gagal.length ? `Tidak ada slot lain sebelum deadline untuk: ${gagal.map((s) => `${s.nama} ${teksSesi(s, kini)}`).join(', ')} (dibatalkan)` : '']
      .filter(Boolean).join('; ');
    return { ringkas: `Kosongkan ${teksSesi(blok, kini)}. ${ringkas}`, rencana: { pindah: pindah.map(({ id, baru }) => ({ id, baru })), hapus: gagal.map((s) => s.id), blok } };
  }
  if (jenis === 'dahulukan_tugas') {
    const t = await cariTugas(env, d.tugas);
    const ujung = kini + 10 * HARI;
    const sesi = await sesiMendatang(env, kini);
    const milik = sesi.filter((s) => s.tugas_id === t.tugas_id && s.mulai > kini + 30 * MENIT);
    const donor = sesi.filter((s) => s.tugas_id !== t.tugas_id);
    const tanda = new Set(sesi.map((s) => jeda(s).join(':')));
    const dasar = (await muatSibuk(env, kini, ujung)).filter((x) => !tanda.has(x.join(':')));
    const butuh = milik.reduce((a, s) => a + Math.round((s.selesai - s.mulai) / MENIT), 0);
    if (!butuh) throw new Error(`${t.nama} tidak punya sesi mendatang untuk didahulukan. Minta susun ulang dulu.`);
    const { hindari } = await parameterBelajar(env).catch(() => ({ hindari: new Set() }));
    const lama = Math.max(...milik.map((s) => s.selesai));
    const hasil = rencanaGeser({ dasar, donor, sesiTugas: kelompokPerTugas(donor), tugas: { tugas_id: t.tugas_id, deadline: t.deadline, butuh, perHari: {} },
      dari: kini + 30 * MENIT, kini, ujung, hindari, mode: 'dahulu' });
    const baruAkhir = hasil.rencana.sesi.length ? Math.max(...hasil.rencana.sesi.map((s) => s.selesai)) : Infinity;
    if (hasil.rencana.kurang || baruAkhir >= lama) throw new Error(`${t.nama} sudah di slot paling awal yang bisa tanpa membuat tugas lain telat.`);
    return { tugas: t.nama,
      ringkas: `${t.nama} dimajukan: ${hasil.rencana.sesi.map((s) => teksSesi(s, kini)).join(', ')}${hasil.pindah.length ? '. Digeser: ' + teksPindah(hasil.pindah, kini) : ''}`,
      rencana: { hapus: milik.map((s) => s.id), buat: hasil.rencana.sesi.map((s) => ({ tugas_id: t.tugas_id, mulai: s.mulai, selesai: s.selesai })),
        pindah: hasil.pindah.map(({ id, baru }) => ({ id, baru })) } };
  }
  throw new Error('Jenis tidak dikenal.');
}

export async function jalankanGeserChat(env, d, kini = Date.now()) {
  const id = await terapkanPerubahan(env, { ...d.rencana }, kini);
  await jurnal(env, 'rencana', `Lewat chat: ${d.ringkas}`.slice(0, 300), kini);
  return { geser: id };
}

export const ALAT_GESER = [
  { name: 'lihat_sesi_kerja', description: 'Lihat sesi kerja 📚 yang dijadwalkan agent Li-Fi (id, tugas, waktu, deadline). Tanpa isian: 14 hari ke depan. Pakai sebelum menggeser.',
    input_schema: { type: 'object', properties: { dari: { type: 'string', description: 'YYYY-MM-DD' }, sampai: { type: 'string', description: 'YYYY-MM-DD' } } } },
  { name: 'geser_sesi_kerja', description: 'Pindahkan SATU sesi kerja agent ke tanggal & jam tertentu (durasi tetap). Hanya kalau raka memintanya. Kalau bentrok dengan acara kalender, alat menolak: tanyakan dulu, lalu ulangi dengan paksa: true bila dia tetap mau.',
    input_schema: { type: 'object', properties: { sesi_id: { type: 'string', description: 'id dari lihat_sesi_kerja' }, tanggal: { type: 'string', description: 'YYYY-MM-DD' }, jam_mulai: { type: 'string', description: 'HH:mm' }, paksa: { type: 'boolean' } }, required: ['sesi_id', 'tanggal', 'jam_mulai'] } },
  { name: 'kosongkan_waktu', description: 'Kosongkan rentang waktu dari sesi kerja agent: sesinya dipindah ke slot lain sebelum target H-2 tugasnya, dan agent tidak akan mengisi rentang itu lagi.',
    input_schema: { type: 'object', properties: { tanggal: { type: 'string', description: 'YYYY-MM-DD' }, jam_mulai: { type: 'string', description: 'HH:mm' }, jam_selesai: { type: 'string', description: 'HH:mm' } }, required: ['tanggal', 'jam_mulai', 'jam_selesai'] } },
  { name: 'dahulukan_tugas', description: 'Majukan sesi sebuah tugas ke slot paling awal; sesi tugas lain digeser asal tetap selesai sebelum target H-2-nya.',
    input_schema: { type: 'object', properties: { tugas: { type: 'string', description: 'nama tugas (sebagian boleh)' } }, required: ['tugas'] } },
  { name: 'atur_tugas_agent', description: 'Susun ulang jadwal sebuah tugas mulai besok (tindak "susun"), atau lepas tugas dari agent supaya diatur sendiri (tindak "lepas"). Hanya kalau diminta.',
    input_schema: { type: 'object', properties: { tugas: { type: 'string' }, tindak: { type: 'string', enum: ['susun', 'lepas'] } }, required: ['tugas', 'tindak'] } },
];
export const JENIS_GESER = ['geser_sesi_kerja', 'kosongkan_waktu', 'dahulukan_tugas'];

export async function aturTugasAgentChat(env, input, kini = Date.now()) {
  const t = await cariTugas(env, input.tugas);
  if (!['susun', 'lepas'].includes(input.tindak)) throw new Error('tindak harus "susun" atau "lepas".');
  const { tindakAgent } = await import('./agent.js');
  return tindakAgent(env, { aksi: 'agent', id: t.tugas_id, tindak: input.tindak }, kini);
}

// "💬 Bahas": pesan pembuka obrolan dari notifikasi agent, disimpan tanpa memanggil AI
export async function simpanBahas(env, data) {
  const kunci = crypto.randomUUID();
  await setel(env, 'agent:bahas:' + kunci, JSON.stringify({ ...data, waktu: Date.now() }));
  return kunci;
}
export async function bukaBahas(env, kunci) {
  if (!/^[0-9a-f-]{36}$/.test(String(kunci || ''))) throw new Error('Tautan tidak sah.');
  const d = JSON.parse((await pengaturan(env, 'agent:bahas:' + kunci)) || 'null');
  if (!d) throw new Error('Pembahasan ini sudah tidak ada.');
  if (d.obrolan) {
    const ada = await env.DB.prepare('SELECT id FROM obrolan WHERE id = ?').bind(d.obrolan).first();
    if (ada) return d.obrolan;
  }
  const id = crypto.randomUUID();
  const kini = Date.now();
  const isi = `${d.judul}\n\n${d.pesan}\n\nMau ada yang diubah? Misalnya geser sesi ke hari lain, dahulukan tugas tertentu, atau kosongkan waktu yang kamu butuhkan.`;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO obrolan (id, judul, dibuat, diubah) VALUES (?, ?, ?, ?)').bind(id, ('Bahas: ' + d.judul).slice(0, 60), kini, kini),
    env.DB.prepare('INSERT INTO pesan (obrolan_id, peran, isi, waktu) VALUES (?, ?, ?, ?)').bind(id, 'lifi', isi, kini),
  ]);
  await setel(env, 'agent:bahas:' + kunci, JSON.stringify({ ...d, obrolan: id }));
  return id;
}
