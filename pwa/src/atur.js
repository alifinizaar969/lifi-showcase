// Tombol pengaturan agent yang boleh diubah Li-Fi sendiri lewat pelajaran (tahap 3, versi bebas).
// Batas di sini hanya "batas wajar" supaya tidak ada nilai mustahil; Li-Fi bebas memilih nilainya.
// Yang TIDAK ada di daftar ini tidak bisa diubah Li-Fi: batas biaya AI, jam tenang, privasi dari Ibu, kode.
import { GAYA_NOTIF } from './jadwal.js';

const jamSah = (v) => { const m = /^(\d{1,2})[:.](\d{2})$/.exec(String(v)); if (!m) return null; const t = Number(m[1]) * 60 + Number(m[2]); return t >= 360 && t < 1380 ? `${m[1].padStart(2, '0')}:${m[2]}` : null; };

// kunci → { awal, min, max } | { jam: true } | { pilihan: [...] } | { hari: true }; '*' = per kategori/kebiasaan/slot/jadwal
export const TOMBOL = {
  sesi_maks: { awal: 90, min: 30, max: 240, ket: 'panjang sesi kerja maksimal (menit)' },
  sesi_min: { awal: 45, min: 15, max: 120, ket: 'panjang sesi kerja minimal (menit)' },
  jeda: { awal: 15, min: 5, max: 60, ket: 'jeda antarsesi dan dari acara kalender (menit)' },
  sesi_per_hari: { awal: 1, min: 1, max: 4, ket: 'sesi per tugas per hari dalam keadaan normal' },
  target_h: { awal: 2, min: 0, max: 7, ket: 'target selesai H-n sebelum deadline' },
  horizon: { awal: 14, min: 3, max: 30, ket: 'tugas mulai dikawal sejak n hari sebelum deadline' },
  'faktor:*': { awal: 1, min: 0.3, max: 3, ket: 'pengali perkiraan lama tugas per kategori (Kuliah/Pondok/Freelance/Pribadi/Lainnya)' },
  'hindari:*': { awal: 0, min: 0, max: 1, ket: 'hindari slot jam produktif "dow:menitMulai" (1 = hindari); hanya boleh mengurangi slot' },
  'kebiasaan_geser:*': { awal: 0, min: 0, max: 180, ket: 'geser jam tagih kebiasaan (menit) per id kebiasaan' },
  'kebiasaan_libur:*': { hari: true, awal: '', ket: 'hari tanpa tagihan per id kebiasaan, angka hari 0=Minggu dipisah koma' },
  ringankan_ambang: { awal: 3, min: 2, max: 10, ket: 'berapa kali terlewat berturut-turut sebelum ditawari target lebih ringan' },
  'bobot_hari:*': { awal: 1, min: 0.2, max: 3, ket: 'bobot jatah harian per hari (0=Minggu..6=Sabtu); total anggaran tetap' },
  ambang_kategori: { awal: 0.8, min: 0.5, max: 0.99, ket: 'peringatan budget kategori saat terpakai sekian (0–1)' },
  jam_sangu: { jam: true, awal: '20:00', ket: 'jam cek sangu Minggu & Kamis' },
  ramalan_jarak: { awal: 7, min: 1, max: 30, ket: 'jarak minimal antar peringatan ramalan minus (hari)' },
  notif_jatah: { awal: 6, min: 1, max: 15, izinDiAtas: 6, ket: 'jatah notifikasi agent tidak mendesak per hari (di atas 6 perlu ✅)' },
  akhir_pekan_hari: { awal: 4, min: 0, max: 6, ket: 'hari pertanyaan agenda akhir pekan (0=Minggu)' },
  akhir_pekan_jam: { jam: true, awal: '16:00', ket: 'jam pertanyaan agenda akhir pekan' },
  'jadwal_jam:*': { jam: true, awal: null, ket: 'jam notifikasi terjadwal per kunci jadwal (ringkasan_pagi, ringkasan_malam, rekap_mingguan, ...)' },
  'jadwal_gaya:*': { pilihan: GAYA_NOTIF, awal: null, ket: 'gaya tulisan notifikasi terjadwal per kunci jadwal' },
};

export function definisi(kunci) {
  if (TOMBOL[kunci]) return TOMBOL[kunci];
  const i = String(kunci).indexOf(':');
  return i > 0 ? TOMBOL[kunci.slice(0, i) + ':*'] : null;
}

// Mengembalikan { nilai, izin } atau { galat }
export function validasi(kunci, nilai) {
  const d = definisi(kunci);
  if (!d) return { galat: `pengaturan ${kunci} tidak ada atau terkunci` };
  if (kunci.endsWith(':')) return { galat: 'kunci tidak lengkap' };
  if (d.jam) { const j = jamSah(nilai); return j ? { nilai: j, izin: false } : { galat: 'jam harus 06:00–22:59' }; }
  if (d.pilihan) return d.pilihan.includes(nilai) ? { nilai, izin: false } : { galat: 'pilihan tidak dikenal' };
  if (d.hari) {
    const h = [...new Set(String(nilai).split(',').map((x) => x.trim()).filter((x) => /^[0-6]$/.test(x)))].sort().join(',');
    return h.split(',').filter(Boolean).length <= 6 ? { nilai: h, izin: false } : { galat: 'minimal satu hari tetap ditagih' };
  }
  const n = Number(nilai);
  if (!Number.isFinite(n) || n < d.min || n > d.max) return { galat: `nilai di luar batas wajar ${d.min}–${d.max}` };
  const bulat = d.max > 3 ? Math.round(n) : Math.round(n * 100) / 100;
  return { nilai: bulat, izin: d.izinDiAtas !== undefined && bulat > d.izinDiAtas };
}

// Nilai efektif dari pelajaran aktif (yang terbaru menang)
export async function nilaiAtur(env) {
  const { results } = await env.DB.prepare("SELECT parameter FROM agent_pelajaran WHERE status = 'aktif' AND parameter LIKE '%\"atur\"%' ORDER BY dibuat")
    .all().catch(() => ({ results: [] }));
  const nilai = {};
  for (const r of results) {
    try { const a = JSON.parse(r.parameter).atur; if (a && a.kunci) nilai[a.kunci] = a.nilai; } catch { /* lewati */ }
  }
  return nilai;
}

// Daftar untuk AI: semua tombol + nilai sekarang
export function daftarTombol(nilai) {
  return Object.entries(TOMBOL).map(([kunci, d]) => ({
    kunci, ket: d.ket, ...(d.min !== undefined ? { batas: `${d.min}–${d.max}` } : d.jam ? { batas: '06:00–22:59' } : d.pilihan ? { pilihan: d.pilihan } : {}),
    awal: d.awal,
    sekarang: kunci.endsWith('*') ? Object.fromEntries(Object.entries(nilai).filter(([k]) => k.startsWith(kunci.slice(0, -1)))) : (nilai[kunci] ?? d.awal),
  }));
}
