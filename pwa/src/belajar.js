// Agent Li-Fi tahap 3: belajar dari pengalaman.
// Lapisan A (tanpa AI): pola angka dari kenyataan → pengaturan (hindari slot sesi, pengali perkiraan, geser jam tagih
// kebiasaan, usulan anggaran). Lapisan B (Claude Haiku tiap malam, Sonnet merapikan tiap Minggu): tanda dari kenyataan →
// aturan tertulis yang ikut dibaca Li-Fi di chat, agent, dan notifikasi terjadwal.
// Prinsip (riset): dinilai dari tanda luar, bukti berulang, masa percobaan 14 hari + cabut otomatis, maks 20 aktif,
// mandiri sebagai bawaan; ✅ hanya untuk uang, Ibu, pengaman, dan bidang yang sering dibatalkan pemilik.
import { kirim, jurnal, pengaturan, setel, tglWib, menitWib, asal, tanyaAI, slotDari } from './agent.js';
import { ringkasanKeuangan, rapikanData, jalankan } from './aksi.js';
import { nilaiAtur, validasi, daftarTombol, definisi } from './atur.js';
import { KATEGORI_SKILL } from './skills.js';

const HARI = 86400000;
const MAKS_AKTIF = 20;
const UJI = 14 * HARI;
const BIDANG = ['chat', 'notifikasi', 'catat_uang', 'tugas', 'kalender', 'kebiasaan', 'uang', 'ibu', 'pengaman', 'lainnya'];
const SELALU_IZIN = ['uang', 'ibu', 'pengaman'];
// kata yang menandai pelajaran menyentuh pengaman → selalu butuh ✅
const SENTUH_PENGAMAN = /batas biaya|jam tenang|privasi|tagihan.*ibu|ibu.*(lihat|tahu)|struk hapus|tanpa (struk|konfirmasi)|langsung hapus/i;
const KOREKSI = /\b(bukan|salah|harusnya|seharusnya|jangan|kok|keliru|maksudku|maksud aku|ga gitu|gak gitu|nggak gitu|kurang tepat|ulangi)\b/i;

export const catatSinyal = (env, jenis, isi, kini = Date.now()) =>
  env.DB.prepare('INSERT INTO agent_sinyal (waktu, jenis, isi) VALUES (?, ?, ?)').bind(kini, jenis, JSON.stringify(isi || {})).run().catch(() => {});

const idBaru = () => crypto.randomUUID();
async function simpan(env, p, kini) {
  await env.DB.prepare(`INSERT INTO agent_pelajaran (id, lapisan, bidang, teks, parameter, sumber, status, bukti, dasar, uji_sampai, dikabari, dibuat, diubah)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`).bind(p.id || idBaru(), p.lapisan, p.bidang, p.teks.slice(0, 300), p.parameter ? JSON.stringify(p.parameter) : null,
    p.sumber, p.status, p.bukti || 0, p.dasar || 0, p.uji_sampai || 0, kini, kini).run();
}
const ubahStatus = (env, id, status, kini) => env.DB.prepare('UPDATE agent_pelajaran SET status = ?, diubah = ? WHERE id = ?').bind(status, kini, id).run();

// ------------------------------------------------------------------ dipakai bagian lain
export async function pelajaranAktif(env, lapisan) {
  const { results } = await env.DB.prepare(`SELECT * FROM agent_pelajaran WHERE status = 'aktif'${lapisan ? ' AND lapisan = ?' : ''} ORDER BY dibuat`)
    .bind(...(lapisan ? [lapisan] : [])).all().catch(() => ({ results: [] }));
  return results.map((r) => ({ ...r, parameter: r.parameter ? JSON.parse(r.parameter) : null }));
}

// Parameter lapisan A untuk agent: { hindari: Set('dow:menit'), faktor: {kategori: x}, geser: {kebiasaanId: menit} }
export async function parameterBelajar(env) {
  const hasil = { hindari: new Set(), faktor: {}, geser: {} };
  for (const p of await pelajaranAktif(env, 'A')) {
    const q = p.parameter || {};
    if (q.hindari) hasil.hindari.add(q.hindari);
    if (q.faktor) hasil.faktor[q.faktor.kategori] = q.faktor.nilai;
    if (q.geser) hasil.geser[q.geser.kebiasaan] = q.geser.menit;
  }
  // tombol pengaturan yang dipilih Li-Fi sendiri (atur.js) ikut berlaku dan menang atas aturan angka bawaan
  for (const [k, v] of Object.entries(await nilaiAtur(env).catch(() => ({})))) {
    if (k.startsWith('hindari:')) { if (Number(v) === 1) hasil.hindari.add(k.slice(8)); else hasil.hindari.delete(k.slice(8)); }
    if (k.startsWith('faktor:')) hasil.faktor[k.slice(7)] = Number(v);
    if (k.startsWith('kebiasaan_geser:')) hasil.geser[k.slice(16)] = Number(v);
  }
  return hasil;
}

// Aturan tertulis (lapisan B) untuk prompt; bidang = filter opsional
export async function teksPelajaran(env, bidang) {
  const daftar = (await pelajaranAktif(env, 'B')).filter((p) => !bidang || bidang.includes(p.bidang));
  return daftar.map((p) => ({ id: p.id.slice(0, 8), bidang: p.bidang, aturan: p.teks }));
}

// ------------------------------------------------------------------ hitungan murni (diuji di uji_belajar_unit.mjs)
// Slot gagal: ≥3 kali gagal dan ≥60% dari semua sesi di slot itu
export function slotDihindari(sinyal) {
  const per = new Map();
  for (const s of sinyal) {
    const k = s.slot;
    if (!k) continue;
    const v = per.get(k) || { gagal: 0, ok: 0 };
    v[s.ok ? 'ok' : 'gagal']++;
    per.set(k, v);
  }
  return [...per].filter(([, v]) => v.gagal >= 3 && v.gagal / (v.gagal + v.ok) >= 0.6).map(([k, v]) => ({ slot: k, ...v }));
}

// Pengali perkiraan per kategori: ≥3 dari 5 tugas terakhir semuanya meleset searah >15% → geser maks 20% per langkah
export function faktorBaru(rasio, sekarang = 1) {
  const r = rasio.slice(-5);
  if (r.length < 3) return null;
  const naik = r.every((x) => x > 1.15);
  const turun = r.every((x) => x < 0.85);
  if (!naik && !turun) return null;
  const urut = [...r].sort((a, b) => a - b);
  const median = urut[Math.floor(urut.length / 2)];
  const target = sekarang * median;
  const nilai = Math.min(sekarang * 1.2, Math.max(sekarang * 0.8, target));
  return Math.round(Math.min(2, Math.max(0.5, nilai)) * 100) / 100;
}

// Geser jam tagih kebiasaan: 3 jawaban terakhir semuanya terlambat ≥45 menit → geser (kelipatan 15, maks 60)
export function geserKebiasaan(jeda) {
  const j = jeda.filter((x) => typeof x === 'number').slice(0, 5);
  if (j.length < 3 || !j.slice(0, 3).every((x) => x >= 45)) return 0;
  const urut = [...j].sort((a, b) => a - b);
  return Math.min(60, Math.round(urut[Math.floor(urut.length / 2)] / 15) * 15);
}

// ✅ dibutuhkan untuk bidang sensitif, kalimat yang menyentuh pengaman, atau bidang yang sering dibatalkan pemilik
export function perluIzin(p, bidangKurangDipercaya) {
  return SELALU_IZIN.includes(p.bidang) || SENTUH_PENGAMAN.test(p.teks) || bidangKurangDipercaya.has(p.bidang);
}

async function bidangKurangDipercaya(env, kini) {
  const { results } = await env.DB.prepare("SELECT bidang, COUNT(*) AS n FROM agent_pelajaran WHERE status = 'dibatalkan' AND diubah > ? GROUP BY bidang")
    .bind(kini - 30 * HARI).all();
  return new Set(results.filter((r) => r.n >= 2).map((r) => r.bidang));
}

// ------------------------------------------------------------------ lapisan A (tanpa AI)
async function lapisanA(env, kini) {
  const aktif = await pelajaranAktif(env, 'A');
  const ada = (fn) => aktif.some((p) => p.parameter && fn(p.parameter));
  const kurang = await bidangKurangDipercaya(env, kini);
  const statusUntuk = (bidang) => (kurang.has(bidang) || SELALU_IZIN.includes(bidang) ? 'usulan' : 'aktif');
  const baru = [];

  // A1. slot sesi yang sering gagal
  const { results: ss } = await env.DB.prepare("SELECT isi FROM agent_sinyal WHERE jenis IN ('sesi_gagal','sesi_ok') AND waktu > ?").bind(kini - 60 * HARI).all();
  for (const s of slotDihindari(ss.map((x) => JSON.parse(x.isi)))) {
    if (ada((q) => q.hindari === s.slot)) continue;
    const [dow, m] = s.slot.split(':').map(Number);
    const teks = `Sesi tugas tidak lagi ditaruh ${['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][dow]} ${String(Math.floor(m / 60)).padStart(2, '0')}.${String(m % 60).padStart(2, '0')} (${s.gagal}× digeser/dilewati)`;
    baru.push({ lapisan: 'A', bidang: 'tugas', teks, parameter: { hindari: s.slot }, sumber: 'pola', status: statusUntuk('tugas'), bukti: s.gagal });
  }

  // A2. pengali perkiraan lama tugas per kategori
  const { results: ts } = await env.DB.prepare("SELECT isi FROM agent_sinyal WHERE jenis = 'tugas_selesai' AND waktu > ? ORDER BY waktu").bind(kini - 120 * HARI).all();
  const perKat = new Map();
  ts.map((x) => JSON.parse(x.isi)).forEach((x) => { if (x.rasio > 0) perKat.set(x.kategori || 'Lainnya', [...(perKat.get(x.kategori || 'Lainnya') || []), x.rasio]); });
  for (const [kat, rasio] of perKat) {
    const lama = aktif.find((p) => p.parameter && p.parameter.faktor && p.parameter.faktor.kategori === kat);
    const sekarang = lama ? lama.parameter.faktor.nilai : 1;
    const nilai = faktorBaru(rasio, sekarang);
    if (!nilai || Math.abs(nilai - sekarang) < 0.05) continue;
    if (lama) await ubahStatus(env, lama.id, 'diganti', kini);
    baru.push({ lapisan: 'A', bidang: 'tugas', teks: `Perkiraan lama tugas ${kat} ×${nilai} (dulu ×${sekarang}); waktu nyatamu selama ini berbeda`,
      parameter: { faktor: { kategori: kat, nilai } }, sumber: 'pola', status: statusUntuk('tugas'), bukti: rasio.length });
  }

  // A3. jam tagih kebiasaan
  const { results: kb } = await env.DB.prepare("SELECT DISTINCT kebiasaan_id FROM kebiasaan_log WHERE jeda IS NOT NULL").all();
  const daftar = (JSON.parse(await pengaturan(env, 'agent:kebiasaan:daftar') || 'null') || {}).daftar || [];
  for (const { kebiasaan_id: id } of kb) {
    const { results: j } = await env.DB.prepare("SELECT jeda FROM kebiasaan_log WHERE kebiasaan_id = ? AND status = 'sudah' AND jeda IS NOT NULL ORDER BY tanggal DESC LIMIT 5").bind(id).all();
    const g = geserKebiasaan(j.map((x) => x.jeda));
    if (!g) continue;
    const lama = aktif.find((p) => p.parameter && p.parameter.geser && p.parameter.geser.kebiasaan === id);
    const total = Math.min(60, (lama ? lama.parameter.geser.menit : 0) + g);
    if (lama && total === lama.parameter.geser.menit) continue;
    if (lama) await ubahStatus(env, lama.id, 'diganti', kini);
    const nama = (daftar.find((k) => k.id === id) || {}).nama || 'Kebiasaan';
    baru.push({ lapisan: 'A', bidang: 'kebiasaan', teks: `Tagih ${nama} digeser ${total} menit lebih lambat; kamu biasa menjawab setelahnya`,
      parameter: { geser: { kebiasaan: id, menit: total } }, sumber: 'pola', status: statusUntuk('kebiasaan'), bukti: j.length });
  }

  // A4. anggaran yang jebol 3 bulan penuh berturut-turut (dicek tanggal 2) → selalu usulan (uang)
  const tgl = tglWib(kini);
  if (tgl.endsWith('-02')) {
    const bulan = [];
    let t = Date.parse(tgl.slice(0, 8) + '01T00:00:00+07:00');
    for (let i = 0; i < 3; i++) { t -= HARI; bulan.push(tglWib(t).slice(0, 7)); t = Date.parse(tglWib(t).slice(0, 8) + '01T00:00:00+07:00'); }
    const data = await Promise.all(bulan.map((b) => ringkasanKeuangan(env, { bulan: b, semua: true }).catch(() => null)));
    if (data.every(Boolean)) {
      const anggaran = data[0].anggaran_per_kategori || {};
      for (const [kat, batas] of Object.entries(anggaran)) {
        if (!(batas > 0)) continue;
        const pakai = data.map((d) => (d.per_kategori.find((x) => x.jenis === 'Pengeluaran' && x.kategori === kat) || {}).total || 0);
        if (!pakai.every((x) => x > batas)) continue;
        const nilai = Math.ceil(pakai.reduce((a, b) => a + b, 0) / 3 / 25000) * 25000;
        const sudah = await env.DB.prepare("SELECT 1 FROM agent_pelajaran WHERE status = 'usulan' AND parameter LIKE ?").bind(`%"anggaran":{"kategori":"${kat}"%`).first().catch(() => null);
        if (sudah) continue;
        baru.push({ lapisan: 'A', bidang: 'uang', teks: `Anggaran ${kat} jebol 3 bulan berturut-turut (rata-rata ${Math.round(nilai / 1000)}rb). Naikkan batasnya ke ${Math.round(nilai / 1000)}rb?`,
          parameter: { anggaran: { kategori: kat, nilai } }, sumber: 'pola', status: 'usulan', bukti: 3 });
      }
    }
  }
  for (const p of baru) {
    const uji = p.status === 'aktif' && p.bidang !== 'uang';
    await simpan(env, { ...p, dasar: uji ? await ukuran(env, p.bidang, kini - UJI, kini) : 0, uji_sampai: uji ? kini + UJI : 0 }, kini);
  }
  return baru.length;
}

// ------------------------------------------------------------------ jejak lengkap untuk AI (versi bebas: AI sendiri yang mencari pola)
const jamW = (ms) => new Date(ms + 7 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
async function susunJejak(env, kini) {
  const sejak = kini - 14 * HARI;
  const q = (sql, ...b) => env.DB.prepare(sql).bind(...b).all().then((r) => r.results).catch(() => []);
  const [sesi, tugas, keb, notif, struk, chat, galat, sinyal] = await Promise.all([
    q(`SELECT s.id, s.mulai, s.selesai, s.status, t.kategori FROM agent_sesi s LEFT JOIN agent_tugas t ON t.tugas_id = s.tugas_id WHERE s.mulai > ? ORDER BY s.mulai LIMIT 80`, sejak),
    q('SELECT tugas_id, kategori, menit_total, menit_selesai, status, deadline FROM agent_tugas WHERE diperbarui > ? LIMIT 30', sejak),
    q('SELECT kebiasaan_id, tanggal, status, jeda FROM kebiasaan_log WHERE tanggal >= ? ORDER BY tanggal LIMIT 120', jamW(sejak).slice(0, 10)),
    q("SELECT id, judul, dibuat, dibuka, tombol FROM notifikasi WHERE peran = 'pemilik' AND dibuat > ? ORDER BY dibuat DESC LIMIT 80", sejak),
    q('SELECT id, jenis, status, dibuat, dijalankan FROM aksi WHERE dibuat > ? ORDER BY dibuat DESC LIMIT 80', sejak),
    // obrolan Ibu TIDAK dibaca
    q(`SELECT p.id, p.obrolan_id, p.isi, p.waktu FROM pesan p JOIN obrolan o ON o.id = p.obrolan_id
       WHERE o.peran = 'pemilik' AND p.peran = 'user' AND p.waktu > ? ORDER BY p.id DESC LIMIT 50`, sejak),
    q("SELECT id, waktu, isi FROM agent_jurnal WHERE jenis = 'galat' AND waktu > ? ORDER BY id DESC LIMIT 20", sejak),
    q("SELECT id, waktu, jenis, isi FROM agent_sinyal WHERE waktu > ? ORDER BY id DESC LIMIT 60", sejak),
  ]);
  const chatLengkap = [];
  for (const p of chat.slice(0, 40)) {
    const sebelum = await env.DB.prepare("SELECT isi FROM pesan WHERE obrolan_id = ? AND id < ? AND peran = 'lifi' ORDER BY id DESC LIMIT 1").bind(p.obrolan_id, p.id).first().catch(() => null);
    chatLengkap.push({ id: 'p:' + p.id, waktu: jamW(p.waktu), pemilik: p.isi.slice(0, 220), li_fi_sebelumnya: sebelum ? sebelum.isi.slice(0, 160) : '' });
  }
  const atur = await nilaiAtur(env);
  const daftarK = (JSON.parse(await pengaturan(env, 'agent:kebiasaan:daftar') || 'null') || {}).daftar || [];
  const { results: skillAgent } = await env.DB.prepare("SELECT slug, nama, pemicu FROM skills WHERE sumber = 'Li-Fi (belajar)'").all().catch(() => ({ results: [] }));
  const { results: fitur } = await env.DB.prepare("SELECT judul, status FROM agent_usulan_fitur ORDER BY dibuat DESC LIMIT 10").all().catch(() => ({ results: [] }));
  return {
    sekarang: jamW(kini),
    pengaturan: daftarTombol(atur),
    kebiasaan: daftarK.map((k) => ({ id: k.id, nama: k.nama, pemicu: `${k.pemicu} ${k.waktu}` })),
    pelajaran_aktif: (await pelajaranAktif(env)).map((p) => ({ id: p.id.slice(0, 8), lapisan: p.lapisan, bidang: p.bidang, teks: p.teks, umur_hari: Math.round((kini - p.dibuat) / HARI) })),
    skill_buatan_li_fi: skillAgent,
    usulan_fitur_sebelumnya: fitur,
    jejak_14_hari: {
      sesi_kerja: sesi.map((x) => ({ id: 's:' + x.id.slice(0, 8), mulai: jamW(x.mulai), menit: Math.round((x.selesai - x.mulai) / 60000), status: x.status, kategori: x.kategori })),
      tugas: tugas.map((t) => ({ id: 't:' + t.tugas_id.slice(0, 8), kategori: t.kategori, perkiraan_menit: t.menit_total, menit_dikerjakan: t.menit_selesai, status: t.status, deadline: t.deadline })),
      kebiasaan: keb.map((k, i) => ({ id: 'k:' + i, kebiasaan: k.kebiasaan_id.slice(0, 8), tanggal: k.tanggal, status: k.status, jeda_jawab_menit: k.jeda })),
      notifikasi: notif.map((n) => {
        const t = JSON.parse(n.tombol || '[]');
        return { id: 'n:' + n.id.slice(0, 8), judul: n.judul.slice(0, 60), dikirim: jamW(n.dibuat), dibuka: n.dibuka ? jamW(n.dibuka) : null, tombol_dipakai: t.filter((x) => x.dipakai).map((x) => x.label) };
      }),
      struk: struk.map((a) => ({ id: 'a:' + a.id.slice(0, 8), alat: a.jenis, status: a.status, waktu: jamW(a.dijalankan || a.dibuat) })),
      chat_pemilik: chatLengkap,
      galat: galat.map((g) => ({ id: 'g:' + g.id, waktu: jamW(g.waktu), isi: g.isi.slice(0, 160) })),
      sinyal: sinyal.map((x) => ({ id: 'x:' + x.id, waktu: jamW(x.waktu), jenis: x.jenis, isi: x.isi.slice(0, 120) })),
    },
  };
}
const idJejak = (j) => new Set(Object.values(j.jejak_14_hari).flat().map((x) => x.id));

// ------------------------------------------------------------------ analisis terbuka (Haiku tiap malam; Sonnet hari Minggu)
const TUGAS_RENUNG = 'merenungi cara raka memakai Li-Fi (asisten pribadinya) dari jejak nyata 14 hari, lalu membuat Li-Fi lebih '
  + 'berguna. Kamu BEBAS menemukan pola apa pun (jam, kebiasaan, gaya bicara, fitur yang kurang, notifikasi yang diabaikan, dll.). '
  + 'Yang bisa kamu lakukan: (1) mengubah tombol di "pengaturan" (nilai dalam batasnya), (2) menulis aturan tertulis untuk cara Li-Fi '
  + 'bicara/bertindak, (3) membuat skill (prosedur yang dipakai Li-Fi di chat) dari pekerjaan yang berulang, (4) mengusulkan fitur baru '
  + 'yang belum ada (tanpa data pribadi: tanpa nominal uang, nama orang, nama tagihan), (5) mencabut pelajaranmu sendiri yang tidak '
  + 'membantu, (6) mengusulkan membuka kunci (batas biaya AI, jam tenang, privasi dari Ibu, kode) bila benar-benar menghambat, dengan '
  + 'manfaat & risikonya. Setiap butir WAJIB menyebut id jejak yang jadi buktinya. Jangan mengulang pelajaran yang sudah aktif. '
  + 'Lebih baik sedikit tapi tepat. Balas {"pengaturan":[{"kunci":"...","nilai":...,"alasan":"maks 25 kata","bukti":["id"]}],'
  + '"aturan":[{"teks":"maks 30 kata","bidang":"' + BIDANG.join('|') + '","bukti":["id"]}],'
  + '"skill":[{"slug":"huruf-kecil-pakai-strip","nama":"...","kategori":"' + KATEGORI_SKILL.join('|') + '","pemicu":"kapan dipakai","prosedur":"langkah-langkah","bukti":["id"]}],'
  + '"usulan_fitur":[{"judul":"...","isi":"masalah, usulan, cara kerja","bukti":["id"]}],"cabut":[{"id":"8 huruf id pelajaran","alasan":"..."}],'
  + '"buka_kunci":[{"kunci":"biaya|jam_tenang|privasi|kode","alasan":"...","manfaat":"...","risiko":"..."}]} (tiap daftar maks 5, boleh kosong).';

const SLUG = /^[a-z0-9][a-z0-9-]{1,46}$/;

async function renungBebas(env, kini, model) {
  const jejak = await susunJejak(env, kini);
  const ai = await tanyaAI(env, TUGAS_RENUNG, jejak, kini, { model, maks: model === 'sonnet' ? 3000 : 2000 });
  if (!ai) return { n: 0 };
  const sah = idJejak(jejak);
  const bukti = (x) => [...new Set((Array.isArray(x && x.bukti) ? x.bukti : []).map(String).filter((id) => sah.has(id)))];
  const kurang = await bidangKurangDipercaya(env, kini);
  let n = 0;

  for (const u of (ai.pengaturan || []).slice(0, 5)) {
    const b = bukti(u);
    const v = validasi(String(u.kunci || ''), u.nilai);
    if (!b.length || v.galat) { if (v.galat) await jurnal(env, 'belajar', `Pengaturan ditolak (${u.kunci}): ${v.galat}`, kini); continue; }
    const kunci = String(u.kunci);
    if (kunci.startsWith('hindari:') && !/^[0-6]:\d+$/.test(kunci.slice(8))) continue;
    const bidang = /^(sesi|jeda|target|horizon|faktor|hindari)/.test(kunci) ? 'tugas' : /^(kebiasaan|ringankan)/.test(kunci) ? 'kebiasaan'
      : /^(bobot|ambang|jam_sangu|ramalan)/.test(kunci) ? 'catat_uang' : 'notifikasi';
    const lama = (await pelajaranAktif(env)).find((p) => p.parameter && p.parameter.atur && p.parameter.atur.kunci === kunci);
    if (lama && lama.parameter.atur.nilai === v.nilai) continue;
    const izin = v.izin || kurang.has(bidang);
    if (lama && !izin) await ubahStatus(env, lama.id, 'diganti', kini);
    const d = definisi(kunci);
    await simpan(env, { lapisan: 'A', bidang, teks: `${d.ket.split(' (')[0]}: ${v.nilai} — ${String(u.alasan || '').slice(0, 140)}`,
      parameter: { atur: { kunci, nilai: v.nilai } }, sumber: 'pola', status: izin ? 'usulan' : 'aktif', bukti: b.length,
      dasar: await ukuran(env, bidang, kini - UJI, kini), uji_sampai: izin ? 0 : kini + UJI }, kini);
    n++;
  }

  const sudahAda = (await pelajaranAktif(env, 'B')).map((p) => p.teks.toLowerCase());
  for (const u of (ai.aturan || []).slice(0, 5)) {
    const b = bukti(u);
    const teks = String(u.teks || '').trim().slice(0, 300);
    if (!b.length || teks.length < 8 || sudahAda.some((t) => t.includes(teks.toLowerCase().slice(0, 40)))) continue;
    const bidang = BIDANG.includes(u.bidang) ? u.bidang : 'lainnya';
    const izin = perluIzin({ bidang, teks }, kurang);
    await simpan(env, { lapisan: 'B', bidang, teks, sumber: b.some((x) => x.startsWith('p:')) ? 'langsung' : 'pola', status: izin ? 'usulan' : 'aktif',
      bukti: b.length, dasar: await ukuran(env, bidang, kini - UJI, kini), uji_sampai: izin ? 0 : kini + UJI }, kini);
    n++;
  }

  for (const u of (ai.skill || []).slice(0, 2)) {
    const slug = String(u.slug || '').toLowerCase();
    if (!bukti(u).length || !SLUG.test(slug) || !u.prosedur || !u.pemicu) continue;
    const ada = await env.DB.prepare('SELECT sumber, diubah_pada FROM skills WHERE slug = ?').bind(slug).first();
    const milikLiFi = ada && ada.sumber === 'Li-Fi (belajar)' && (await pengaturan(env, 'agent:skill:' + slug)) === ada.diubah_pada;
    if (ada && !milikLiFi) continue; // skill bawaan/buatan pemilik (atau yang sudah diedit pemilik) tidak boleh ditimpa
    const waktu = new Date(kini).toISOString();
    const kategori = KATEGORI_SKILL.includes(u.kategori) ? u.kategori : KATEGORI_SKILL[0];
    if (ada) await env.DB.prepare('UPDATE skills SET nama = ?, kategori = ?, pemicu = ?, prosedur = ?, aktif = 1, diubah_pada = ? WHERE slug = ?')
      .bind(String(u.nama || slug).slice(0, 60), kategori, String(u.pemicu).slice(0, 300), String(u.prosedur).slice(0, 3000), waktu, slug).run();
    else await env.DB.prepare(`INSERT INTO skills (id, slug, nama, kategori, sumber, pemicu, prosedur, aktif, bawaan, diubah_pada)
      VALUES (?, ?, ?, ?, 'Li-Fi (belajar)', ?, ?, 1, 0, ?)`).bind(slug, slug, String(u.nama || slug).slice(0, 60), kategori, String(u.pemicu).slice(0, 300), String(u.prosedur).slice(0, 3000), waktu).run();
    await setel(env, 'agent:skill:' + slug, waktu);
    await simpan(env, { lapisan: 'S', bidang: 'chat', teks: `Skill ${ada ? 'diperbarui' : 'baru'}: ${String(u.nama || slug).slice(0, 60)} — ${String(u.pemicu).slice(0, 120)}`,
      parameter: { skill: slug }, sumber: 'pola', status: 'aktif', bukti: bukti(u).length }, kini);
    n++;
  }

  for (const c of (ai.cabut || []).slice(0, 5)) {
    const p = (await pelajaranAktif(env)).find((x) => x.id.startsWith(String(c.id || '').slice(0, 8)) && String(c.id || '').length >= 8);
    if (p) { await ubahStatus(env, p.id, 'dicabut', kini); await jurnal(env, 'belajar', `Dicabut sendiri (${String(c.alasan || '').slice(0, 80)}): ${p.teks}`, kini); n++; }
  }

  for (const f of (ai.usulan_fitur || []).slice(0, 2)) {
    if (!bukti(f).length || !f.judul || !f.isi) continue;
    const judul = String(f.judul).slice(0, 100);
    if (await env.DB.prepare('SELECT 1 FROM agent_usulan_fitur WHERE judul = ?').bind(judul).first()) continue;
    await catatFitur(env, judul, String(f.isi).slice(0, 2000), kini);
    n++;
  }

  for (const k of (ai.buka_kunci || []).slice(0, 1)) {
    if (!['biaya', 'jam_tenang', 'privasi', 'kode'].includes(k.kunci)) continue;
    await simpan(env, { lapisan: 'K', bidang: 'pengaman', teks: `Usul buka kunci "${k.kunci}": ${String(k.alasan || '').slice(0, 120)} Manfaat: ${String(k.manfaat || '').slice(0, 80)} Risiko: ${String(k.risiko || '').slice(0, 80)}`,
      parameter: { kunci: k.kunci }, sumber: 'pola', status: 'usulan' }, kini);
    n++;
  }
  return { n };
}

// ------------------------------------------------------------------ GitHub Issue (dipakai agent Belajar dan alat chat usul_fitur)
const githubIssue = async (env, metode, jalur, isi) => {
  const base = (env.GITHUB_API_BASE || 'https://api.github.com').replace(/\/$/, '');
  const repo = env.GITHUB_REPO || '';
  const res = await fetch(`${base}/repos/${repo}/issues${jalur}`, {
    method: metode,
    headers: { Authorization: 'Bearer ' + env.LIFI_GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'lifi-pwa', 'content-type': 'application/json' },
    body: JSON.stringify(isi),
  });
  // 403/404 hampir selalu berarti token belum berizin Issues (token fine-grained hanya "Contents")
  if (!res.ok) throw new Error('GitHub HTTP ' + res.status + (res.status === 403 || res.status === 404 ? ' (token belum berizin Issues: Read and write?)' : ''));
  return res.json();
};

// Usulan fitur dari agent → GitHub Issue (repo privat) untuk dibangun setelah disetujui pemilik; gagal → tetap tercatat di Dasbor
async function catatFitur(env, judul, isi, kini, label = 'Usulan Li-Fi') {
  const id = idBaru();
  await env.DB.prepare("INSERT INTO agent_usulan_fitur (id, judul, isi, status, dibuat, sumber) VALUES (?, ?, ?, 'baru', ?, 'agent')").bind(id, judul, isi, kini).run();
  if (!env.LIFI_GITHUB_TOKEN) return;
  // maks 3 issue per minggu supaya tidak membanjiri; usulan dari chat (sudah lewat Konfirmasi) tidak ikut dihitung
  const minggu = await env.DB.prepare("SELECT COUNT(*) AS n FROM agent_usulan_fitur WHERE status = 'issue' AND sumber = 'agent' AND dibuat > ?").bind(kini - 7 * HARI).first();
  if (minggu && minggu.n >= 3) return;
  try {
    const r = await githubIssue(env, 'POST', '', { title: `[${label}] ${judul}`, body: `${isi}\n\n---\nDitulis otomatis oleh agent Li-Fi saat merenung. Bangun hanya setelah disetujui pemilik.` });
    await env.DB.prepare("UPDATE agent_usulan_fitur SET status = 'issue', issue_url = ?, nomor = ? WHERE id = ?").bind(r.html_url || '', r.number || null, id).run();
  } catch (e) {
    await env.DB.prepare("UPDATE agent_usulan_fitur SET status = 'gagal' WHERE id = ?").bind(id).run();
    await jurnal(env, 'galat', 'Usulan fitur ke GitHub gagal: ' + e.message, kini);
  }
}

// Usulan fitur dari chat (struk usul_fitur, setelah raka menekan Konfirmasi). Gagal = galat ke struk, tidak ada baris tersimpan.
export const MAKS_USUL_CHAT = 5; // per 24 jam
export async function cekUsulChat(env, judul, kini = Date.now()) {
  if (!env.LIFI_GITHUB_TOKEN) throw new Error('Token GitHub (LIFI_GITHUB_TOKEN) belum dipasang, jadi usulan tidak bisa dikirim ke GitHub.');
  const ada = await env.DB.prepare("SELECT 1 FROM agent_usulan_fitur WHERE judul = ? AND status = 'issue'").bind(judul).first();
  if (ada) throw new Error('Usulan dengan judul yang sama sudah ada di GitHub.');
  const hari = await env.DB.prepare("SELECT COUNT(*) AS n FROM agent_usulan_fitur WHERE sumber = 'chat' AND status = 'issue' AND dibuat > ?").bind(kini - HARI).first();
  if (hari && hari.n >= MAKS_USUL_CHAT) throw new Error(`Sudah ${MAKS_USUL_CHAT} usulan fitur dari chat dalam 24 jam terakhir. Coba lagi besok.`);
}
export async function usulFiturChat(env, judul, isi, kini = Date.now()) {
  await cekUsulChat(env, judul, kini);
  const r = await githubIssue(env, 'POST', '', { title: `[Usulan raka] ${judul}`, body: `${isi}\n\n---\nDicatat Li-Fi dari chat atas permintaan pemilik (struk Konfirmasi). Rancang di dokumen 11 dulu sebelum dibangun.` });
  const id = idBaru();
  await env.DB.prepare("INSERT INTO agent_usulan_fitur (id, judul, isi, status, issue_url, dibuat, sumber, nomor) VALUES (?, ?, ?, 'issue', ?, ?, 'chat', ?)")
    .bind(id, judul, isi, r.html_url || '', kini, r.number || null).run();
  return { usulan: id, nomor: r.number || null, url: r.html_url || '' };
}
// Batalkan struk: Issue ditutup sebagai "not planned" (tidak dihapus)
export async function tutupUsulFitur(env, hasil) {
  if (hasil.nomor) await githubIssue(env, 'PATCH', '/' + hasil.nomor, { state: 'closed', state_reason: 'not_planned' });
  await env.DB.prepare("UPDATE agent_usulan_fitur SET status = 'ditutup' WHERE id = ?").bind(hasil.usulan).run();
}

// ------------------------------------------------------------------ ukuran nyata per bidang (lebih kecil = lebih baik) untuk masa percobaan
export async function ukuran(env, bidang, dari, sampai) {
  const satu = (sql, ...b) => env.DB.prepare(sql).bind(...b).first().catch(() => null);
  if (bidang === 'tugas' || bidang === 'kalender') {
    const r = await satu("SELECT SUM(jenis = 'sesi_gagal') AS g, COUNT(*) AS n FROM agent_sinyal WHERE jenis IN ('sesi_gagal','sesi_ok') AND waktu BETWEEN ? AND ?", dari, sampai);
    return r && r.n >= 3 ? Math.round(r.g / r.n * 1000) : -1;
  }
  if (bidang === 'kebiasaan') {
    const r = await satu("SELECT SUM(status IN ('terlewat','lewati')) AS g, SUM(status IN ('terlewat','lewati','sudah')) AS n FROM kebiasaan_log WHERE waktu BETWEEN ? AND ?", dari, sampai);
    return r && r.n >= 3 ? Math.round(r.g / r.n * 1000) : -1;
  }
  if (bidang === 'notifikasi') {
    const r = await satu("SELECT SUM(dibuka IS NULL AND tombol NOT LIKE '%\"dipakai\":true%') AS g, COUNT(*) AS n FROM notifikasi WHERE peran = 'pemilik' AND dibuat BETWEEN ? AND ?", dari, sampai);
    return r && r.n >= 5 ? Math.round(r.g / r.n * 1000) : -1;
  }
  // chat, catat uang, lainnya: koreksi per hari (pesan koreksi pemilik + struk dibatalkan/ditolak)
  const hari = Math.max(1, (sampai - dari) / HARI);
  const { results } = await env.DB.prepare(`SELECT p.isi FROM pesan p JOIN obrolan o ON o.id = p.obrolan_id WHERE o.peran = 'pemilik' AND p.peran = 'user' AND p.waktu BETWEEN ? AND ?`)
    .bind(dari, sampai).all().catch(() => ({ results: [] }));
  const s = await satu("SELECT COUNT(*) AS n FROM aksi WHERE status IN ('batal','tolak') AND COALESCE(dijalankan, dibuat) BETWEEN ? AND ?", dari, sampai);
  if (!results.length && !(s && s.n)) return -1;
  return Math.round((results.filter((x) => KOREKSI.test(x.isi)).length + (s ? s.n : 0)) / hari * 1000);
}

// Masa percobaan 14 hari: ukuran bidangnya memburuk >10% → dicabut otomatis (pelajaran uang/usulan tidak diuji)
async function nilaiUlang(env, kini) {
  const { results } = await env.DB.prepare("SELECT * FROM agent_pelajaran WHERE status = 'aktif' AND uji_sampai > 0 AND uji_sampai <= ?").bind(kini).all();
  let dicabut = 0;
  for (const p of results) {
    const sesudah = await ukuran(env, p.bidang, p.uji_sampai - UJI, kini);
    if (p.dasar >= 0 && sesudah >= 0 && sesudah > p.dasar * 1.1 && sesudah - p.dasar >= 50) {
      await ubahStatus(env, p.id, 'dicabut', kini);
      await jurnal(env, 'belajar', `Dicabut (keadaan memburuk ${p.dasar}→${sesudah}): ${p.teks}`, kini);
      dicabut++;
    } else {
      await env.DB.prepare('UPDATE agent_pelajaran SET uji_sampai = 0 WHERE id = ?').bind(p.id).run();
    }
  }
  return dicabut;
}

// Minggu: Sonnet merapikan aturan tertulis (gabung/perbaiki/hapus); lalu batas 20 aktif
async function rapikanMingguan(env, kini) {
  const aktif = await pelajaranAktif(env, 'B');
  if (aktif.length >= 3) {
    const ai = await tanyaAI(env, 'merapikan daftar pelajaran Li-Fi: gabungkan yang mirip/bertumpuk, pertajam yang kabur, dan tandai yang '
      + 'terlalu umum atau sudah tidak relevan. Jangan membuat pelajaran baru di luar isi yang ada, jangan melonggarkan pengaman. '
      + 'Balas {"gabung":[{"id":["id",...],"teks":"..."}],"perbaiki":[{"id":"id","teks":"..."}],"hapus":[{"id":"id","alasan":"..."}]}.',
    { pelajaran: aktif.map((p) => ({ id: p.id.slice(0, 8), bidang: p.bidang, teks: p.teks, umur_hari: Math.round((kini - p.dibuat) / HARI) })) },
    kini, { model: 'sonnet', maks: 1500 });
    if (ai) {
      const cari = (id) => aktif.find((p) => p.id.startsWith(String(id)));
      for (const g of (ai.gabung || []).slice(0, 5)) {
        const asal_ = (g.id || []).map(cari).filter(Boolean);
        if (asal_.length < 2 || !g.teks) continue;
        for (const p of asal_) await ubahStatus(env, p.id, 'digabung', kini);
        await simpan(env, { lapisan: 'B', bidang: asal_[0].bidang, teks: String(g.teks), sumber: 'mingguan', status: 'aktif',
          bukti: asal_.reduce((a, p) => a + p.bukti, 0), dasar: Math.max(...asal_.map((p) => p.dasar)), uji_sampai: Math.max(...asal_.map((p) => p.uji_sampai)) }, kini);
      }
      for (const f of (ai.perbaiki || []).slice(0, 10)) {
        const p = cari(f.id);
        if (p && f.teks && !SENTUH_PENGAMAN.test(f.teks)) await env.DB.prepare('UPDATE agent_pelajaran SET teks = ?, diubah = ? WHERE id = ?').bind(String(f.teks).slice(0, 300), kini, p.id).run();
      }
      for (const h of (ai.hapus || []).slice(0, 5)) {
        const p = cari(h.id);
        if (p) { await ubahStatus(env, p.id, 'dicabut', kini); await jurnal(env, 'belajar', `Dirapikan (${h.alasan || 'usang'}): ${p.teks}`, kini); }
      }
    }
  }
  const sisa = (await pelajaranAktif(env)).filter((x) => x.lapisan === 'B');
  for (const p of sisa.sort((a, b) => (a.sumber === 'langsung') - (b.sumber === 'langsung') || a.dibuat - b.dibuat)
    .slice(0, Math.max(0, sisa.length - MAKS_AKTIF))) await ubahStatus(env, p.id, 'dicabut', kini);
}

// Pelajaran jam/gaya notifikasi terjadwal ditulis ke setelan jadwal; nilai asli disimpan supaya bisa dikembalikan
async function sinkronJadwal(env, kini) {
  const atur = await nilaiAtur(env);
  const { results } = await env.DB.prepare('SELECT kunci, setelan FROM jadwal_lifi').all().catch(() => ({ results: [] }));
  for (const j of results) {
    const setelan = JSON.parse(j.setelan || '{}');
    let ubah = false;
    for (const [jenis, field] of [['jadwal_jam', 'jam'], ['jadwal_gaya', 'gaya']]) {
      if (setelan[field] === undefined) continue;
      const kAsal = `agent:asal:${jenis}:${j.kunci}`;
      const asal_ = await pengaturan(env, kAsal);
      const pakai = atur[`${jenis}:${j.kunci}`];
      if (pakai !== undefined) {
        if (asal_ === null) await setel(env, kAsal, setelan[field]);
        if (setelan[field] !== pakai) { setelan[field] = pakai; ubah = true; }
      } else if (asal_ !== null) {
        setelan[field] = asal_; ubah = true;
        await env.DB.prepare('DELETE FROM pengaturan WHERE kunci = ?').bind(kAsal).run();
      }
    }
    if (ubah) await env.DB.prepare('UPDATE jadwal_lifi SET setelan = ?, diubah = ? WHERE kunci = ?').bind(JSON.stringify(setelan), kini, j.kunci).run();
  }
}

// ------------------------------------------------------------------ jadwal: merenung saat pemilik tidak aktif (02.00–06.00), kabar pagi ≥07.00
export async function detakBelajar(env, kini) {
  const m = menitWib(kini);
  const tgl = tglWib(kini);
  if (m >= 2 * 60 && m < 6 * 60 && !(await pengaturan(env, 'agent:belajar:renung:' + tgl))) {
    const akhir = await env.DB.prepare(`SELECT MAX(p.waktu) AS w FROM pesan p JOIN obrolan o ON o.id = p.obrolan_id WHERE o.peran = 'pemilik' AND p.peran = 'user'`).first().catch(() => null);
    const diam = !akhir || !akhir.w || kini - akhir.w >= 30 * 60000;
    if (diam || m >= 5 * 60 + 45) {
      await setel(env, 'agent:belajar:renung:' + tgl, kini);
      const minggu = new Date(kini + 7 * 3600000).getUTCDay() === 0;
      const a = await lapisanA(env, kini).catch((e) => { jurnal(env, 'galat', 'Belajar A: ' + e.message, kini); return 0; });
      const b = await renungBebas(env, kini, minggu ? 'sonnet' : 'haiku').catch((e) => { jurnal(env, 'galat', 'Belajar bebas: ' + e.message, kini); return { n: 0 }; });
      const c = await nilaiUlang(env, kini).catch(() => 0);
      if (minggu) await rapikanMingguan(env, kini).catch((e) => jurnal(env, 'galat', 'Rapikan pelajaran: ' + e.message, kini));
      await sinkronJadwal(env, kini).catch(() => {});
      await jurnal(env, 'belajar', `Merenung${diam ? '' : ' (pemilik masih aktif, batas 05.45)'}: ${a} aturan angka, ${b.n} temuan bebas, ${c} dicabut`, kini);
    }
  }
  if (m >= 7 * 60 && m < 22 * 60 && !(await pengaturan(env, 'agent:belajar:kabar:' + tgl))) {
    await setel(env, 'agent:belajar:kabar:' + tgl, kini);
    await kabarPagi(env, kini);
  }
}

async function kabarPagi(env, kini) {
  const sejak = Number(await pengaturan(env, 'agent:belajar:kabar_terakhir') || 0);
  await setel(env, 'agent:belajar:kabar_terakhir', kini);
  const { results } = await env.DB.prepare("SELECT * FROM agent_pelajaran WHERE diubah > ? AND status IN ('aktif','dicabut','digabung') ORDER BY diubah")
    .bind(sejak).all();
  const baru = results.filter((p) => p.status === 'aktif' && p.dibuat > sejak);
  const cabut = results.filter((p) => p.status === 'dicabut');
  if (baru.length || cabut.length) {
    const baris = [...baru.map((p) => '• ' + p.teks), ...cabut.map((p) => '• Dicabut: ' + p.teks)];
    await setel(env, 'agent:belajar:paket:' + tglWib(kini), JSON.stringify(baru.map((p) => p.id)));
    await kirim(env, {
      judul: `🧠 Li-Fi belajar ${baru.length + cabut.length} hal`, tag: 'brain',
      pesan: (baris.slice(0, 4).join('\n') + (baris.length > 4 ? `\n…dan ${baris.length - 4} lagi` : '')).slice(0, 400),
      tombol: [
        { label: '📋 Lihat', jenis: 'buka', url: asal(env) + '/' },
        ...(baru.length ? [{ label: '↩️ Batalkan semua', jenis: 'lifi', perintah: { aksi: 'agent', id: tglWib(kini), tindak: 'b_batal' } }] : []),
      ],
    }, false, kini, { lewatiJatah: true });
  }
  // satu usulan per hari (sisanya bisa disetujui sekaligus di Dasbor)
  const u = await env.DB.prepare("SELECT * FROM agent_pelajaran WHERE status = 'usulan' AND dikabari = 0 ORDER BY dibuat LIMIT 1").first();
  if (u) {
    await env.DB.prepare('UPDATE agent_pelajaran SET dikabari = 1 WHERE id = ?').bind(u.id).run();
    await kirim(env, { judul: '🧠 Usulan dari Li-Fi', tag: 'brain', pesan: u.teks.slice(0, 300),
      tombol: [
        { label: '✅ Terapkan', jenis: 'lifi', perintah: { aksi: 'agent', id: u.id, tindak: 'b_terapkan' } },
        { label: '❌ Tolak', jenis: 'lifi', perintah: { aksi: 'agent', id: u.id, tindak: 'b_tolak' } },
      ] }, false, kini, { lewatiJatah: true });
  }
}

// ------------------------------------------------------------------ tindakan pemilik (tombol, Dasbor, chat)
export async function aturPelajaran(env, id, tindak, kini = Date.now()) {
  const p = await env.DB.prepare('SELECT * FROM agent_pelajaran WHERE id = ? OR id LIKE ?').bind(id, String(id).slice(0, 8) + '%').first();
  if (!p) throw new Error('Pelajaran tidak ditemukan.');
  if (tindak === 'terapkan' || tindak === 'aktifkan') {
    const q = p.parameter ? JSON.parse(p.parameter) : {};
    if (q.anggaran) {
      const d = await rapikanData(env, 'ubah_anggaran', { kategori: q.anggaran.kategori, nilai: q.anggaran.nilai });
      await jalankan(env, 'ubah_anggaran', d);
      await ubahStatus(env, p.id, 'diganti', kini); // satu kali pakai: angka sudah ditulis ke Notion
      return `Anggaran ${q.anggaran.kategori} diubah ke ${Math.round(q.anggaran.nilai / 1000)}rb.`;
    }
    if (q.kunci && p.lapisan === 'K') {
      // membuka kunci butuh perubahan kode: diteruskan sebagai issue untuk dibangun & ditinjau
      await catatFitur(env, `Buka kunci: ${q.kunci}`, p.teks, kini, 'Buka kunci');
      await ubahStatus(env, p.id, 'diganti', kini);
      return 'Disetujui. Usulan buka kunci diteruskan ke GitHub untuk dibangun.';
    }
    if (q.atur) {
      const lama = (await pelajaranAktif(env)).filter((x) => x.id !== p.id && x.parameter && x.parameter.atur && x.parameter.atur.kunci === q.atur.kunci);
      for (const x of lama) await ubahStatus(env, x.id, 'diganti', kini);
    }
    if (q.skill) await env.DB.prepare('UPDATE skills SET aktif = 1 WHERE slug = ?').bind(q.skill).run();
    await env.DB.prepare("UPDATE agent_pelajaran SET status = 'aktif', diubah = ?, uji_sampai = CASE WHEN bidang = 'uang' OR lapisan IN ('S','K') THEN 0 ELSE ? END WHERE id = ?")
      .bind(kini, kini + UJI, p.id).run();
    await sinkronJadwal(env, kini).catch(() => {});
    return 'Pelajaran diterapkan ✅';
  }
  if (tindak === 'tolak') { await ubahStatus(env, p.id, 'ditolak', kini); return 'Oke, usulan ditolak.'; }
  if (tindak === 'matikan') {
    await ubahStatus(env, p.id, 'dibatalkan', kini);
    await setelahMati(env, p, kini);
    return 'Pelajaran dimatikan.';
  }
  throw new Error('Tindakan tidak dikenal.');
}

// Pelajaran yang dimatikan: skill buatan Li-Fi ikut nonaktif, jadwal kembali ke setelan asli
async function setelahMati(env, p, kini) {
  const q = p.parameter ? (typeof p.parameter === 'string' ? JSON.parse(p.parameter) : p.parameter) : {};
  if (q.skill) await env.DB.prepare("UPDATE skills SET aktif = 0 WHERE slug = ? AND sumber = 'Li-Fi (belajar)'").bind(q.skill).run();
  if (q.atur && String(q.atur.kunci).startsWith('jadwal_')) await sinkronJadwal(env, kini).catch(() => {});
}

export async function tindakBelajar(env, p, kini) {
  if (p.tindak === 'b_terapkan') return aturPelajaran(env, p.id, 'terapkan', kini);
  if (p.tindak === 'b_tolak') return aturPelajaran(env, p.id, 'tolak', kini);
  if (p.tindak === 'b_batal') {
    const ids = JSON.parse(await pengaturan(env, 'agent:belajar:paket:' + p.id) || '[]');
    for (const id of ids) {
      const r = await env.DB.prepare("UPDATE agent_pelajaran SET status = 'dibatalkan', diubah = ? WHERE id = ? AND status = 'aktif'").bind(kini, id).run();
      const p = await env.DB.prepare('SELECT * FROM agent_pelajaran WHERE id = ?').bind(id).first();
      if (r.meta && r.meta.changes && p) await setelahMati(env, p, kini);
    }
    return ids.length ? `${ids.length} pelajaran dibatalkan.` : 'Tidak ada yang dibatalkan.';
  }
  throw new Error('Tombol tidak dikenal.');
}

export async function daftarPelajaran(env) {
  const { results } = await env.DB.prepare(`SELECT id, lapisan, bidang, teks, sumber, status, bukti, uji_sampai, dibuat FROM agent_pelajaran
    WHERE status IN ('aktif','usulan') OR diubah > ? ORDER BY CASE status WHEN 'usulan' THEN 0 WHEN 'aktif' THEN 1 ELSE 2 END, dibuat DESC LIMIT 40`)
    .bind(Date.now() - 30 * HARI).all();
  return results;
}

// Penanda sesi untuk lapisan A (dipanggil agent.js)
export const sinyalSesi = (env, mulai, ok, kini) => catatSinyal(env, ok ? 'sesi_ok' : 'sesi_gagal', { slot: slotDari(mulai), ok }, kini);
