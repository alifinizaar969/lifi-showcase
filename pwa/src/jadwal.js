// Dijalankan cron Worker tiap menit:
// 1) kirim pengingat pribadi yang jatuh tempo (tanpa AI)
// 2) picu jadwal rutin & patroli Li-Fi di GitHub Actions sesuai setelan di D1 (jadwal_lifi)
import { buatNotifikasi } from './push.js';
import { waktuBerikut, HARI } from './pengingat.js';

const ASAL_BAWAAN = 'http://localhost:8787';
const WIB = 7 * 3600 * 1000;

// Gaya penulisan notifikasi (ditulis Gemini). Uraian gayanya ada di scripts/lifi.py (GAYA_NOTIF); kunci harus sama.
export const GAYA_NOTIF = ['bawaan', 'singkat', 'semangat', 'santri', 'skena'];


// ------------------------------------------------------------------ daftar jadwal (nilai bawaan)
// kelompok: rutin (jam tetap), patroli (dicek tiap interval di dalam jendela), lokasi (dipicu Shortcut)
export const DAFTAR_JADWAL = [
  { kunci: 'ringkasan_pagi', kelompok: 'rutin', nama: 'Ringkasan Pagi', ikon: '☀️', setelan: { jam: '06:30' , gaya: 'bawaan' }, picu: ['lifi-ringkasan', { mode: 'pagi' }] },
  { kunci: 'ringkasan_malam', kelompok: 'rutin', nama: 'Ringkasan Malam', ikon: '🌙', setelan: { jam: '21:00' , gaya: 'bawaan' }, picu: ['lifi-ringkasan', { mode: 'malam' }] },
  { kunci: 'rekap_mingguan', kelompok: 'rutin', nama: 'Rekap Mingguan', ikon: '📊', setelan: { jam: '20:00', hari: 'Minggu' , gaya: 'bawaan' }, picu: ['lifi-rekap', {}] },
  { kunci: 'tagihan_bulanan', kelompok: 'rutin', nama: 'Tagihan bulanan otomatis', ikon: '📌', setelan: { jam: '07:15', tanggal: 1 }, picu: ['tagihan-bulanan', {}] },
  { kunci: 'patroli', kelompok: 'patroli', nama: 'Patroli Li-Fi', ikon: '🛰️', setelan: { mulai: '07:00', selesai: '23:00', interval: 30 }, picu: ['lifi-kejadian', { jenis: 'patroli' }] },
  { kunci: 'berita', kelompok: 'patroli', nama: 'Berita konser & band', ikon: '🎸', setelan: { band: ['FSTVLST', 'Dongker', 'Alkateri', 'The Panturas'] } },
  { kunci: 'radar_hujan', kelompok: 'patroli', nama: 'Radar hujan', ikon: '🌧️', setelan: {} },
  { kunci: 'penjaga_uang', kelompok: 'patroli', nama: 'Penjaga uang', ikon: '💰', setelan: {} },
  { kunci: 'cek_kuliah', kelompok: 'patroli', nama: 'Cek kuliah (belum di kampus)', ikon: '🎓', setelan: {} },
  { kunci: 'waktu_kosong', kelompok: 'patroli', nama: 'Saran waktu kosong', ikon: '⏳', setelan: { gaya: 'bawaan' } },
  { kunci: 'pecah_tugas', kelompok: 'patroli', nama: 'Pecah tugas', ikon: '🧩', setelan: { mulai: '13:00' , gaya: 'bawaan' } },
  { kunci: 'saran_pulang', kelompok: 'patroli', nama: 'Saran pulang ke Wanasari', ikon: '🏡', setelan: { mulai: '16:00' , gaya: 'bawaan' } },
  { kunci: 'kalender_islam', kelompok: 'patroli', nama: 'Kalender Islam (puasa sunnah, hari besar)', ikon: '🌙', setelan: { pagi: '07:00', sore: '16:00' , gaya: 'bawaan' } },
  { kunci: 'agent', kelompok: 'agent', nama: 'Agent Li-Fi', ikon: '🤖', setelan: {} },
  { kunci: 'pengawal_tugas', kelompok: 'agent', nama: 'Pengawal tugas (sesi kerja di kalender)', ikon: '📚', setelan: {} },
  { kunci: 'cek_akhir_pekan', kelompok: 'agent', nama: 'Cek agenda akhir pekan (Kamis 16.00)', ikon: '📅', setelan: {} },
  { kunci: 'penjaga_keuangan', kelompok: 'agent', nama: 'Penjaga keuangan (ramalan, tagihan, sangu)', ikon: '💰', setelan: {} },
  { kunci: 'penjaga_kebiasaan', kelompok: 'agent', nama: 'Penjaga kebiasaan', ikon: '🔁', setelan: {} },
  { kunci: 'agent_belajar', kelompok: 'agent', nama: 'Belajar dari pengalaman (merenung dini hari)', ikon: '🧠', setelan: {} },
  { kunci: 'catat_belanja', kelompok: 'lokasi', nama: 'Keluar minimarket/coffee shop → catat uang', ikon: '🧾', setelan: {} },
  { kunci: 'hujan_berangkat', kelompok: 'lokasi', nama: 'Berangkat → cek hujan', ikon: '☔', setelan: {} },
  { kunci: 'tiba_kampus', kelompok: 'lokasi', nama: 'Tiba di kampus → kuliah terdekat', ikon: '🏫', setelan: {} },
  { kunci: 'tiba_kos_teman', kelompok: 'lokasi', nama: 'Tiba di kos teman → tugas kelompok', ikon: '👥', setelan: {} },
  { kunci: 'mode_wanasari', kelompok: 'lokasi', nama: 'Mode Wanasari otomatis', ikon: '🏠', setelan: {} },
];
const PETA = Object.fromEntries(DAFTAR_JADWAL.map((j) => [j.kunci, j]));

const jamKeMenit = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };
const teksJam = (s) => String(s).replace(':', '.');

export function teksSetelan(kunci, s) {
  const b = [];
  if (s.tanggal) b.push(`tanggal ${s.tanggal}`);
  if (s.hari) b.push(`tiap ${s.hari}`);
  if (s.jam) b.push(`${s.tanggal || s.hari ? '' : 'tiap hari '}${teksJam(s.jam)}`);
  if (kunci === 'patroli') b.push(`tiap ${s.interval} menit, ${teksJam(s.mulai)}–${teksJam(s.selesai)}`);
  else if (s.mulai) b.push(`mulai ${teksJam(s.mulai)}`);
  if (s.pagi) b.push(`pagi ${teksJam(s.pagi)}, sore ${teksJam(s.sore)}`);
  if (s.band) b.push(`band: ${s.band.join(', ')}`);
  if (s.gaya && s.gaya !== 'bawaan') b.push(`gaya ${s.gaya}`);
  return b.join(' · ');
}

// Baca semua jadwal (baris yang belum ada dibuat dari nilai bawaan)
export async function bacaJadwal(env) {
  const { results } = await env.DB.prepare('SELECT * FROM jadwal_lifi').all();
  const ada = new Map(results.map((r) => [r.kunci, r]));
  const baru = DAFTAR_JADWAL.filter((j) => !ada.has(j.kunci));
  if (baru.length) {
    await env.DB.batch(baru.map((j) => env.DB.prepare('INSERT OR IGNORE INTO jadwal_lifi (kunci, aktif, setelan, diubah) VALUES (?, 1, ?, ?)')
      .bind(j.kunci, JSON.stringify(j.setelan), Date.now())));
    baru.forEach((j) => ada.set(j.kunci, { kunci: j.kunci, aktif: 1, setelan: JSON.stringify(j.setelan), terakhir: null, galat: null }));
  }
  return DAFTAR_JADWAL.map((j) => {
    const r = ada.get(j.kunci);
    let setelan;
    try { setelan = { ...j.setelan, ...JSON.parse(r.setelan || '{}') }; } catch { setelan = { ...j.setelan }; }
    return { kunci: j.kunci, kelompok: j.kelompok, nama: j.nama, ikon: j.ikon, aktif: !!r.aktif, setelan, terakhir: r.terakhir, galat: r.galat };
  });
}

// ------------------------------------------------------------------ cron
async function picuGitHub(env, [jenis, payload]) {
  if (!env.LIFI_GITHUB_TOKEN) throw new Error('Token GitHub (LIFI_GITHUB_TOKEN) belum dipasang.');
  const base = (env.GITHUB_API_BASE || 'https://api.github.com').replace(/\/$/, '');
  const repo = env.GITHUB_REPO || '';
  const res = await fetch(`${base}/repos/${repo}/dispatches`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.LIFI_GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'lifi-pwa', 'Content-Type': 'application/json' },
    body: JSON.stringify({ event_type: jenis, client_payload: payload }),
  });
  if (!res.ok) throw new Error(`GitHub menolak (HTTP ${res.status}).`);
}

// Penanda jalan untuk menit ini, atau '' kalau belum waktunya
export function penandaJatuh(j, kini) {
  const d = new Date(kini + WIB);
  const tgl = d.toISOString().slice(0, 10);
  const menit = d.getUTCHours() * 60 + d.getUTCMinutes();
  const s = j.setelan;
  if (j.kelompok === 'rutin') {
    const m0 = jamKeMenit(s.jam);
    if (menit < m0 || menit - m0 >= 60) return ''; // lewat lebih dari 1 jam: tidak dikejar
    if (s.hari && HARI[d.getUTCDay()] !== s.hari) return '';
    if (s.tanggal && d.getUTCDate() !== Number(s.tanggal)) return '';
    return tgl;
  }
  if (j.kunci === 'patroli') {
    const a = jamKeMenit(s.mulai);
    const b = jamKeMenit(s.selesai);
    if (menit < a || menit >= b) return '';
    return `${tgl}#${Math.floor((menit - a) / Number(s.interval || 30))}`;
  }
  return '';
}

export async function jalankanJadwal(env) {
  const kini = Date.now();
  const semua = await bacaJadwal(env);
  for (const j of semua) {
    if (!j.aktif || !PETA[j.kunci].picu) continue;
    const tanda = penandaJatuh(j, kini);
    if (!tanda || tanda === j.terakhir) continue;
    // klaim dulu supaya cron yang tumpang tindih tidak memicu dua kali
    const klaim = await env.DB.prepare('UPDATE jadwal_lifi SET terakhir = ? WHERE kunci = ? AND (terakhir IS NULL OR terakhir != ?)')
      .bind(tanda, j.kunci, tanda).run();
    if (!klaim.meta.changes) continue;
    try {
      await picuGitHub(env, PETA[j.kunci].picu);
      if (j.galat) await env.DB.prepare('UPDATE jadwal_lifi SET galat = NULL WHERE kunci = ?').bind(j.kunci).run();
    } catch (e) {
      // kembalikan penanda supaya dicoba lagi menit berikutnya (rutin: maks 1 jam)
      await env.DB.prepare('UPDATE jadwal_lifi SET terakhir = ?, galat = ? WHERE kunci = ?').bind(j.terakhir, String(e.message).slice(0, 200), j.kunci).run();
      console.error('jadwal gagal', j.kunci, e.message);
    }
  }
}

export async function kirimPengingatJatuhTempo(env) {
  const kini = Date.now();
  const { results } = await env.DB.prepare('SELECT * FROM pengingat WHERE aktif = 1 AND waktu <= ? ORDER BY waktu LIMIT 20')
    .bind(kini + 20 * 1000).all();
  for (const r of results) {
    // klaim dulu (jadwal berikutnya / selesai) supaya cron yang tumpang tindih tidak mengirim dua kali
    const lanjut = r.ulang === 'sekali' ? 0 : waktuBerikut({ ...r, tanggal: '' }, Math.max(kini, r.waktu) + 60 * 1000);
    const klaim = await env.DB.prepare('UPDATE pengingat SET aktif = ?, waktu = ?, terakhir = ? WHERE id = ? AND waktu = ? AND aktif = 1')
      .bind(lanjut ? 1 : 0, lanjut || r.waktu, kini, r.id, r.waktu).run();
    if (!klaim.meta.changes) continue;
    try {
      await buatNotifikasi(env, env.ASAL || ASAL_BAWAAN, { judul: r.judul, pesan: r.pesan, tag: 'alarm_clock', mendesak: true });
    } catch (e) {
      console.error('pengingat gagal', r.id, e && e.message);
    }
  }
  return results.length;
}

// ------------------------------------------------------------------ ubah lewat chat (struk) & tab
const RE_JAM = /^([01]\d|2[0-3]):[0-5]\d$/;
const rapiJam = (v) => String(v || '').trim().replace('.', ':').replace(/^(\d):/, '0$1:');

export const ALAT_JADWAL = [
  {
    name: 'lihat_jadwal_lifi',
    description: 'Lihat semua jadwal otomatis Li-Fi: rutin (ringkasan pagi/malam, rekap mingguan, tagihan bulanan), patroli (berita, radar hujan, penjaga uang, dll.), dan pemicu lokasi, beserta kunci, status, dan setelannya (langsung dijalankan, hanya membaca).',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'ubah_jadwal_lifi',
    description: 'Langsung mengubah SATU jadwal otomatis Li-Fi: nyala/mati, jam, hari, tanggal, jendela patroli, interval, jam mulai, atau daftar band berita, atau gaya tulisan notifikasi. Ambil kunci dari lihat_jadwal_lifi. Isi hanya yang berubah.',
    input_schema: {
      type: 'object',
      properties: {
        kunci: { type: 'string', enum: DAFTAR_JADWAL.map((j) => j.kunci) },
        aktif: { type: 'boolean' },
        jam: { type: 'string', description: 'HH:MM (rutin)' },
        hari: { type: 'string', description: 'Nama hari (rekap mingguan)' },
        tanggal: { type: 'integer', description: '1–28 (tagihan bulanan)' },
        mulai: { type: 'string', description: 'HH:MM (patroli: awal jendela; pecah_tugas/saran_pulang: jam mulai)' },
        selesai: { type: 'string', description: 'HH:MM (akhir jendela patroli)' },
        interval: { type: 'integer', description: 'menit antar patroli: 15, 30, atau 60' },
        pagi: { type: 'string', description: 'HH:MM (kalender_islam)' },
        sore: { type: 'string', description: 'HH:MM (kalender_islam)' },
        band: { type: 'array', items: { type: 'string' }, description: 'Daftar band LENGKAP untuk berita' },
        gaya: { type: 'string', enum: GAYA_NOTIF, description: 'Gaya tulisan notifikasi: bawaan, singkat (padat satu kalimat), semangat (hangat penyemangat), santri (sopan, nuansa pesantren), skena (Gen Z skena, akrab). Hanya untuk ringkasan pagi/malam, rekap mingguan, waktu_kosong, pecah_tugas, saran_pulang, kalender_islam.' },
      },
      required: ['kunci'],
    },
  },
];

export async function daftarJadwalUntukAI(env) {
  return (await bacaJadwal(env)).map((j) => ({ kunci: j.kunci, nama: j.nama, kelompok: j.kelompok, aktif: j.aktif, setelan: teksSetelan(j.kunci, j.setelan) || '-' }));
}

export async function rapikanUbahJadwal(env, d) {
  const semua = await bacaJadwal(env);
  const j = semua.find((x) => x.kunci === d.kunci);
  if (!j) throw new Error('Jadwal tidak dikenal. Pakai lihat_jadwal_lifi dulu.');
  // input alat Claude, atau hasil rapikan sebelumnya (saat KONFIRMASI: { baru: { aktif, setelan } })
  const m = d.baru && typeof d.baru === 'object' ? { ...d.baru.setelan, aktif: d.baru.aktif } : d;
  const s = { ...j.setelan };
  const boleh = Object.keys(PETA[j.kunci].setelan);
  for (const k of ['jam', 'mulai', 'selesai', 'pagi', 'sore']) {
    if (m[k] === undefined || m[k] === null || m[k] === '') continue;
    if (!boleh.includes(k)) throw new Error(`${j.nama} tidak punya setelan ${k}.`);
    const v = rapiJam(m[k]);
    if (!RE_JAM.test(v)) throw new Error(`Jam ${k} tidak valid (HH:MM).`);
    s[k] = v;
  }
  if (m.hari) {
    if (!boleh.includes('hari')) throw new Error(`${j.nama} tidak punya setelan hari.`);
    const h = HARI.find((x) => x.toLowerCase() === String(m.hari).trim().toLowerCase());
    if (!h) throw new Error('Nama hari tidak dikenal.');
    s.hari = h;
  }
  if (m.tanggal !== undefined && m.tanggal !== null && m.tanggal !== '') {
    if (!boleh.includes('tanggal')) throw new Error(`${j.nama} tidak punya setelan tanggal.`);
    const t = Number(m.tanggal);
    if (!(Number.isInteger(t) && t >= 1 && t <= 28)) throw new Error('Tanggal harus 1–28.');
    s.tanggal = t;
  }
  if (m.interval !== undefined && m.interval !== null && m.interval !== '') {
    if (!boleh.includes('interval')) throw new Error(`${j.nama} tidak punya setelan interval.`);
    if (![15, 30, 60].includes(Number(m.interval))) throw new Error('Interval patroli hanya 15, 30, atau 60 menit.');
    s.interval = Number(m.interval);
  }
  if (m.band) {
    if (!boleh.includes('band')) throw new Error(`${j.nama} tidak punya daftar band.`);
    const band = [...new Set((Array.isArray(m.band) ? m.band : String(m.band).split(',')).map((x) => String(x).trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
    if (!band.length) throw new Error('Daftar band tidak boleh kosong.');
    s.band = band;
  }
  if (m.gaya) {
    if (!boleh.includes('gaya')) throw new Error(`${j.nama} tidak punya pilihan gaya (notifikasinya bukan tulisan AI).`);
    if (!GAYA_NOTIF.includes(m.gaya)) throw new Error('Gaya tidak dikenal. Pilihan: ' + GAYA_NOTIF.join(', ') + '.');
    s.gaya = m.gaya;
  }
  if (j.kunci === 'patroli' && jamKeMenit(s.selesai) <= jamKeMenit(s.mulai)) throw new Error('Akhir patroli harus setelah awalnya.');
  const aktif = typeof m.aktif === 'boolean' ? m.aktif : j.aktif;
  const perubahan = [];
  if (aktif !== j.aktif) perubahan.push({ k: 'aktif', label: 'Status', lama: j.aktif ? 'Nyala' : 'Mati', baru: aktif ? 'Nyala' : 'Mati', tipe: 'teks' });
  const lamaT = teksSetelan(j.kunci, j.setelan);
  const baruT = teksSetelan(j.kunci, s);
  if (lamaT !== baruT) perubahan.push({ k: 'setelan', label: 'Waktu/setelan', lama: lamaT, baru: baruT, tipe: 'teks' });
  if (!perubahan.length) throw new Error('Tidak ada yang berubah dari setelan sekarang.');
  return { kunci: j.kunci, nama: `${j.ikon} ${j.nama}`, baru: { aktif, setelan: s }, perubahan };
}

export async function jalankanUbahJadwal(env, d) {
  const lama = (await bacaJadwal(env)).find((x) => x.kunci === d.kunci);
  await env.DB.prepare('UPDATE jadwal_lifi SET aktif = ?, setelan = ?, diubah = ? WHERE kunci = ?')
    .bind(d.baru.aktif ? 1 : 0, JSON.stringify(d.baru.setelan), Date.now(), d.kunci).run();
  return { kunci: d.kunci, sebelum: { aktif: lama.aktif, setelan: lama.setelan } };
}

export async function batalkanUbahJadwal(env, hasil) {
  await env.DB.prepare('UPDATE jadwal_lifi SET aktif = ?, setelan = ?, diubah = ? WHERE kunci = ?')
    .bind(hasil.sebelum.aktif ? 1 : 0, JSON.stringify(hasil.sebelum.setelan), Date.now(), hasil.kunci).run();
}

// ------------------------------------------------------------------ API
export async function apiJadwal(req, env, url, json) {
  if (req.method === 'GET' && url.pathname === '/api/jadwal') {
    const semua = await bacaJadwal(env);
    return json({ jadwal: semua.map((j) => ({ ...j, keterangan: teksSetelan(j.kunci, j.setelan) })) });
  }
  const m = url.pathname.match(/^\/api\/jadwal\/([a-z_]{3,30})$/);
  if (m && req.method === 'PATCH' && PETA[m[1]]) {
    const body = await req.json().catch(() => ({}));
    if (typeof body.aktif !== 'boolean') return json({ galat: 'Status tidak valid.' }, 400);
    await bacaJadwal(env); // pastikan barisnya ada
    await env.DB.prepare('UPDATE jadwal_lifi SET aktif = ?, diubah = ? WHERE kunci = ?').bind(body.aktif ? 1 : 0, Date.now(), m[1]).run();
    return json({ ok: true });
  }
  return json({ galat: 'Tidak ditemukan.' }, 404);
}

// Untuk skrip GitHub Actions (kunci kirim notifikasi): status & setelan semua jadwal
export async function apiKonfigJadwal(env, json) {
  const semua = await bacaJadwal(env);
  // pelajaran agent untuk notifikasi buatan skrip Python (ringkasan, rekap, dll.)
  const { results } = await env.DB.prepare("SELECT teks FROM agent_pelajaran WHERE status = 'aktif' AND lapisan = 'B' AND bidang = 'notifikasi'").all()
    .catch(() => ({ results: [] }));
  return json({ ...Object.fromEntries(semua.map((j) => [j.kunci, { aktif: j.aktif, setelan: j.setelan }])),
    _pelajaran: { aktif: true, setelan: { daftar: results.map((r) => r.teks) } } });
}
