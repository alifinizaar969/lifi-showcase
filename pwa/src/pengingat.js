// Pengingat pribadi: dibuat lewat struk KONFIRMASI di chat, dikirim Worker tiap menit (lihat kirimPengingatJatuhTempo).
// Teks notifikasi sudah ditulis Claude saat chat, jadi pengiriman tidak memakai AI sama sekali.

export const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const ULANG = ['sekali', 'harian', 'mingguan'];
const WIB = 7 * 3600 * 1000;

const tglWib = (ms) => new Date(ms + WIB).toISOString().slice(0, 10);
const msDari = (tgl, jam) => Date.parse(`${tgl}T${jam}:00+07:00`);
const tambahHari = (tgl, n) => new Date(Date.parse(`${tgl}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const hariKe = (tgl) => new Date(`${tgl}T00:00:00Z`).getUTCDay();

function rapikanHari(s) {
  const daftar = (Array.isArray(s) ? s : String(s || '').split(/[,;/]|\sdan\s/i))
    .map((x) => String(x).trim().toLowerCase()).filter(Boolean)
    .map((x) => HARI.findIndex((h) => h.toLowerCase() === x || h.toLowerCase().startsWith(x.slice(0, 3))))
    .filter((i) => i >= 0);
  return [...new Set(daftar)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)); // urut Senin..Minggu
}

// Kejadian berikutnya setelah `setelah` (ms), mulai dari tanggal `mulai`
export function waktuBerikut({ ulang, hari, jam, tanggal }, setelah) {
  if (ulang === 'sekali') {
    const t = msDari(tanggal, jam);
    return t > setelah ? t : 0;
  }
  const hariIdx = ulang === 'mingguan' ? rapikanHari(hari) : [0, 1, 2, 3, 4, 5, 6];
  let tgl = tanggal && tanggal > tglWib(setelah) ? tanggal : tglWib(setelah);
  for (let i = 0; i < 15; i++, tgl = tambahHari(tgl, 1)) {
    const t = msDari(tgl, jam);
    if (t > setelah && hariIdx.includes(hariKe(tgl))) return t;
  }
  return 0;
}

export function teksWaktu(ms) {
  const d = new Date(ms + WIB);
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][d.getUTCMonth()];
  return `${HARI[d.getUTCDay()]} ${d.getUTCDate()} ${bulan}, ${String(d.getUTCHours()).padStart(2, '0')}.${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

export function teksUlang(r) {
  if (r.ulang === 'harian') return `tiap hari ${r.jam.replace(':', '.')}`;
  if (r.ulang === 'mingguan') return `tiap ${r.hari} ${r.jam.replace(':', '.')}`;
  return 'sekali';
}

const pendek = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

// ------------------------------------------------------------------ alat untuk Claude
export const ALAT_PENGINGAT = [
  {
    name: 'buat_pengingat',
    description: 'Buat pengingat yang dikirim Li-Fi sebagai notifikasi pada waktu tertentu. Bawaan SEKALI; '
      + 'harian/mingguan HANYA kalau raka sendiri minta berulang. Tulis judul pendek dan pesan bergaya Gen Z skena kalcer.',
    input_schema: {
      type: 'object',
      properties: {
        judul: { type: 'string', description: 'Judul notifikasi, pendek (≤40 karakter), mis. "Waktunya tidur"' },
        pesan: { type: 'string', description: 'Isi notifikasi 1–2 kalimat, gaya Gen Z skena kalcer: santai, akrab, slang skena secukupnya, boleh 1 emoji' },
        tanggal: { type: 'string', description: 'YYYY-MM-DD (WIB) kejadian pertama. "jam 2" saat sudah lewat tengah malam = hari ini; pilih waktu terdekat ke depan.' },
        jam: { type: 'string', description: 'HH:MM 24 jam WIB' },
        ulang: { type: 'string', enum: ULANG },
        hari: { type: 'string', description: 'Untuk mingguan: nama hari dipisah koma, mis. "Senin, Rabu"' },
      },
      required: ['judul', 'pesan', 'tanggal', 'jam'],
    },
  },
  {
    name: 'lihat_pengingat',
    description: 'Lihat daftar pengingat pribadi yang masih aktif beserta id-nya (langsung dijalankan, hanya membaca).',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'hapus_pengingat',
    description: 'Usulkan membatalkan SATU pengingat pribadi (struk). Ambil id dari lihat_pengingat dulu.',
    input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
];

export async function daftarPengingat(env) {
  const { results } = await env.DB.prepare('SELECT * FROM pengingat WHERE aktif = 1 ORDER BY waktu').all();
  return results.map((r) => ({ id: r.id, judul: r.judul, pesan: r.pesan, berikutnya: teksWaktu(r.waktu), waktu: r.waktu, ulang: teksUlang(r) }));
}

export async function rapikanPengingat(env, jenis, d) {
  if (jenis === 'buat_pengingat') {
    const judul = pendek(d.judul, 60);
    const pesan = pendek(d.pesan, 400);
    if (!judul || !pesan) throw new Error('Judul dan pesan pengingat wajib diisi.');
    const jam = String(d.jam || '').trim().replace('.', ':').replace(/^(\d):/, '0$1:');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(jam)) throw new Error('Jam pengingat tidak valid (HH:MM).');
    const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(d.tanggal || '')) ? d.tanggal : tglWib(Date.now());
    const ulang = ULANG.includes(d.ulang) ? d.ulang : 'sekali';
    const hari = ulang === 'mingguan' ? rapikanHari(d.hari).map((i) => HARI[i]).join(', ') : '';
    if (ulang === 'mingguan' && !hari) throw new Error('Pengingat mingguan butuh nama hari, mis. "Senin, Rabu".');
    const r = { judul, pesan, tanggal, jam, ulang, hari };
    const berikut = waktuBerikut(r, Date.now());
    if (!berikut) throw new Error('Waktu pengingat sudah lewat. Pilih waktu ke depan.');
    return { ...r, berikutnya: teksWaktu(berikut), pola: teksUlang(r) };
  }
  // hapus_pengingat
  const row = await env.DB.prepare('SELECT * FROM pengingat WHERE id = ? AND aktif = 1').bind(String(d.id || '')).first();
  if (!row) throw new Error('Pengingat itu tidak ada atau sudah lewat. Pakai lihat_pengingat dulu.');
  return {
    id: row.id, nama: row.judul,
    perubahan: [
      { k: 'waktu', label: 'Berikutnya', lama: null, baru: teksWaktu(row.waktu), tipe: 'teks' },
      { k: 'ulang', label: 'Ulang', lama: null, baru: teksUlang(row), tipe: 'teks' },
      { k: 'pesan', label: 'Pesan', lama: null, baru: row.pesan, tipe: 'teks' },
    ],
  };
}

export async function jalankanPengingat(env, jenis, d) {
  if (jenis === 'buat_pengingat') {
    const waktu = waktuBerikut(d, Date.now());
    if (!waktu) throw new Error('Waktu pengingat sudah lewat.');
    const id = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO pengingat (id, judul, pesan, waktu, ulang, hari, jam, aktif, dibuat) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)')
      .bind(id, d.judul, d.pesan, waktu, d.ulang, d.hari, d.jam, Date.now()).run();
    return { pengingat: id };
  }
  await env.DB.prepare('UPDATE pengingat SET aktif = 0 WHERE id = ?').bind(d.id).run();
  return { pengingat: d.id };
}

export async function batalkanPengingat(env, jenis, hasil) {
  if (jenis === 'buat_pengingat') await env.DB.prepare('DELETE FROM pengingat WHERE id = ?').bind(hasil.pengingat).run();
  else {
    // pulihkan; kalau waktunya sudah lewat, geser ke kejadian berikutnya (atau biarkan selesai bila sekali)
    const r = await env.DB.prepare('SELECT * FROM pengingat WHERE id = ?').bind(hasil.pengingat).first();
    if (!r) return;
    const waktu = r.waktu > Date.now() ? r.waktu : waktuBerikut({ ...r, tanggal: '' }, Date.now());
    await env.DB.prepare('UPDATE pengingat SET aktif = ?, waktu = ? WHERE id = ?').bind(waktu ? 1 : 0, waktu || r.waktu, r.id).run();
  }
}

// ------------------------------------------------------------------ API tab Pengingat
export async function apiPengingat(req, env, url, json) {
  if (req.method === 'GET' && url.pathname === '/api/pengingat') return json({ pengingat: await daftarPengingat(env) });
  const m = url.pathname.match(/^\/api\/pengingat\/([0-9a-f-]{36})$/);
  if (m && req.method === 'DELETE') {
    const r = await env.DB.prepare('UPDATE pengingat SET aktif = 0 WHERE id = ? AND aktif = 1').bind(m[1]).run();
    return r.meta.changes ? json({ ok: true }) : json({ galat: 'Pengingat tidak ditemukan.' }, 404);
  }
  return json({ galat: 'Tidak ditemukan.' }, 404);
}
