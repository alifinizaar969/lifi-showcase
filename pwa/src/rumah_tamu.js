// Blok generik Rumah untuk tamu (Ibu/teman/pasangan): hanya lihat, tanpa data sensitif.
// Satu endpoint untuk ketiga peran tamu; pemilik tidak memakai rute ini (404 di index.js).
// Yang dikirim hanya jenis + jam blok hari ini: tanpa judul acara, tanpa nama tugas, tanpa
// lokasi, tanpa jurnal/biaya/pelajaran/kebiasaan/uang. Blok seharian penuh sengaja tidak
// dikirim — hanya blok yang sedang berjalan + blok nyata berikutnya (dipakai penjadwal
// sebagai batas durasi). Bila tidak ada blok nyata, keduanya null dan klien memakai
// lapis blok jam WIB (ilustrasi, bukan kegiatan nyata) seperti biasa.
// Klasifikasi di sini, di server: judul acara hanya dibaca untuk kata kunci ibadah dan
// tidak pernah keluar dari server.
import { jadwalKuliah, acaraLain } from './dasbor.js';
import { waktuWib } from './ai.js';

export const JAM_TENANG = { mulai: 23, selesai: 6 }; // sama dengan jam tenang notifikasi (agent.js)
const KATA_IBADAH = /ngaji|mengaji|tahsin|tilawah|tadarus/i;
const WIB = 7 * 3600 * 1000;

// 'HH.MM' WIB pada tanggal WIB -> epoch ms (null bila tidak bisa dibaca)
function msJam(tglWib, jam) {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(String(jam || ''));
  if (!m) return null;
  const ms = Date.parse(`${tglWib}T${m[1].padStart(2, '0')}:${m[2]}:00+07:00`);
  return Number.isFinite(ms) ? ms : null;
}

function tglWib(kini, geserHari = 0) {
  return new Date(kini + WIB + geserHari * 86400000).toISOString().slice(0, 10);
}

// Murni (tanpa env) supaya bisa diuji tanpa server.
// kuliah/sesi: [{mulai, selesai}] epoch ms; acara: [{judul, mulai, selesai}] epoch ms.
// Urutan menang bila bentrok: kuliah, lalu kerja, lalu ibadah. Jam tenang mengalahkan
// ketiganya untuk blok saat ini, tetapi blok berikutnya tetap dihitung dari hari ini.
export function pilihBlok({ kini, kuliah = [], sesi = [], acara = [] }) {
  const d = new Date(kini + WIB);
  const jam = d.getUTCHours() + d.getUTCMinutes() / 60;
  const calon = [
    ...kuliah.map((k) => ({ mulai: k.mulai, selesai: k.selesai, jenis: 'kuliah', tujuan: 'meja', urut: 0 })),
    ...sesi.map((s) => ({ mulai: s.mulai, selesai: s.selesai, jenis: 'kerja', tujuan: 'meja', urut: 1 })),
    ...acara.filter((a) => KATA_IBADAH.test(a.judul || ''))
      .map((a) => ({ mulai: a.mulai, selesai: a.selesai, jenis: 'ibadah', tujuan: 'buku', urut: 2 })),
  ].filter((b) => Number.isFinite(b.mulai) && Number.isFinite(b.selesai) && b.selesai > b.mulai);
  const berjalan = calon.filter((b) => b.mulai <= kini && kini < b.selesai)
    .sort((a, b) => a.urut - b.urut || a.mulai - b.mulai)[0];
  const berikut = calon.filter((b) => b.mulai > kini)
    .sort((a, b) => a.mulai - b.mulai || a.urut - b.urut)[0];
  const berikutnya = berikut ? { jenis: berikut.jenis, tujuan: berikut.tujuan, mulai: berikut.mulai } : null;
  if (jam >= JAM_TENANG.mulai || jam < JAM_TENANG.selesai) {
    const hariIni = tglWib(kini);
    const mulai = jam >= JAM_TENANG.mulai ? msJam(hariIni, '23:00') : msJam(hariIni, '00:00');
    const selesai = jam >= JAM_TENANG.mulai ? msJam(tglWib(kini, 1), '06:00') : msJam(hariIni, '06:00');
    return { saat_ini: { jenis: 'istirahat', tujuan: 'kamar', mulai, selesai }, berikutnya };
  }
  const saat_ini = berjalan
    ? { jenis: berjalan.jenis, tujuan: berjalan.tujuan, mulai: berjalan.mulai, selesai: berjalan.selesai }
    : null;
  return { saat_ini, berikutnya };
}

export async function dataRumahTamu(env) {
  try {
    const c = await env.DB.prepare("SELECT isi, waktu FROM cache_konteks WHERE kunci = 'rumah_tamu'").first();
    if (c && Date.now() - c.waktu < 60 * 1000) return JSON.parse(c.isi);
  } catch { /* lanjut hitung */ }
  const hasil = await hitungRumahTamu(env);
  await env.DB.prepare("INSERT OR REPLACE INTO cache_konteks (kunci, isi, waktu) VALUES ('rumah_tamu', ?, ?)")
    .bind(JSON.stringify(hasil), Date.now()).run().catch(() => {});
  return hasil;
}

async function hitungRumahTamu(env) {
  const kini = Date.now();
  const hariIni = tglWib(kini);
  const [kuliah, acara, sesi] = await Promise.all([
    jadwalKuliah(env, false).catch(() => ({ siap: false, hari_ini: [] })),
    acaraLain(env).catch(() => []),
    // Hanya jam sesi nyata (status rencana/ditagih). JAM_PRODUKTIF sengaja tidak dipakai:
    // itu template jam pemilik, bukan kegiatan nyata. Nama tugas tidak pernah dibaca.
    env.DB.prepare("SELECT mulai, selesai FROM agent_sesi WHERE status IN ('rencana','ditagih') AND selesai > ? ORDER BY mulai LIMIT 10")
      .bind(kini).all().then((r) => r.results).catch(() => []),
  ]);
  const tglKuliah = (kuliah && kuliah.hari_ini_tgl) || hariIni;
  // jadwalKuliah/acaraLain hanya memberi jam 'HH.MM': acara yang melewati tengah malam
  // (mis. 22.55–00.35) selesainya jatuh di hari berikut — geser +1 hari bila selesai <= mulai.
  const keBlok = (mulai, selesai) => {
    if (!mulai || !selesai) return null;
    return { mulai, selesai: selesai <= mulai ? selesai + 86400000 : selesai };
  };
  const daftarKuliah = ((kuliah && kuliah.hari_ini) || [])
    .map((k) => keBlok(msJam(tglKuliah, k.mulai), msJam(tglKuliah, k.selesai)))
    .filter(Boolean);
  const daftarAcara = (acara || [])
    .map((a) => ({ judul: a.judul, ...keBlok(msJam(hariIni, a.mulai), msJam(hariIni, a.selesai)) }))
    .filter((a) => a.mulai && a.selesai);
  const { saat_ini, berikutnya } = pilihBlok({ kini, kuliah: daftarKuliah, sesi, acara: daftarAcara });
  return { diperbarui: waktuWib(), jam_tenang: { ...JAM_TENANG }, blok_saat_ini: saat_ini, blok_berikutnya: berikutnya };
}
