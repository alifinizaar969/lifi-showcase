// Pagu + model chat (dipakai pemilik, pasangan, dan Ibu Pasangan; satu pagu Sonnet dipakai bertiga)
import { hitungUsd, HARGA, HARGA_SONNET } from './agent.js';
import { buatNotifikasi } from './push.js';

// Kata kerja yang menandakan pesan butuh penalaran → Sonnet (mode Otomatis)
const KATA_NALAR = /\b(analis\w*|jelask\w*|bandingk\w*|kenapa|mengapa|rencana\w*|strategi|evaluasi|susun\w*|rangkum\w*|saran\w*|bagaimana|gimana caranya|pertimbang\w*|keputusan)\b/i;

// Mode Otomatis: Sonnet untuk ngobrol/nalar/gambar/pesan panjang, Haiku untuk data rutin
export function pilihModelOtomatis(teks, { ngobrol = false, gambar = false } = {}) {
  return ngobrol || gambar || teks.length > 280 || KATA_NALAR.test(teks) ? 'sonnet' : 'haiku';
}

// Pencatat biaya chat per hari per model (harga sama dengan meter agent)
export async function catatBiayaChat(env, model, u) {
  if (!u.panggilan) return;
  const usd = hitungUsd({ input_tokens: u.masuk, output_tokens: u.keluar, cache_read_input_tokens: u.cache_baca, cache_creation_input_tokens: u.cache_tulis },
    model === 'sonnet' ? HARGA_SONNET : HARGA) + (u.cari || 0) * 0.01; // web search $10 per 1000
  const tgl = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  await env.DB.prepare(`INSERT INTO chat_biaya (tanggal, model, pesan, panggilan, token_masuk, cache_baca, cache_tulis, token_keluar, cari, usd)
    VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(tanggal, model) DO UPDATE SET pesan = pesan + 1, panggilan = panggilan + excluded.panggilan,
    token_masuk = token_masuk + excluded.token_masuk, cache_baca = cache_baca + excluded.cache_baca, cache_tulis = cache_tulis + excluded.cache_tulis,
    token_keluar = token_keluar + excluded.token_keluar, cari = cari + excluded.cari, usd = usd + excluded.usd`)
    .bind(tgl, model, u.panggilan, u.masuk || 0, u.cache_baca || 0, u.cache_tulis || 0, u.keluar || 0, u.cari || 0, usd).run();
}
// Pagu biaya Sonnet bulanan untuk mode Otomatis (bawaan $5): lewat pagu = Haiku sampai bulan berganti
// Pagu ini dipakai bertiga oleh pemilik, pasangan, dan Ibu Pasangan (satu tabel chat_biaya, model 'sonnet').
export const PAGU_SONNET_BAWAAN = 5;
export async function statusPagu(env) {
  const bulan = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7);
  const [r, b] = await Promise.all([
    env.DB.prepare("SELECT nilai FROM pengaturan WHERE kunci = 'chat:pagu_sonnet'").first(),
    env.DB.prepare("SELECT COALESCE(SUM(usd),0) AS usd FROM chat_biaya WHERE model = 'sonnet' AND tanggal >= ?").bind(bulan + '-01').first(),
  ]);
  const pagu = r ? Number(r.nilai) : PAGU_SONNET_BAWAAN;
  return { pagu, terpakai: b.usd, jeda: b.usd >= pagu, bulan };
}
// Notifikasi sekali per bulan di 80% dan saat pagu tercapai (hanya untuk pemilik)
export async function kabariPagu(env) {
  const s = await statusPagu(env);
  const tahap = s.jeda ? 100 : s.terpakai >= s.pagu * 0.8 ? 80 : 0;
  if (!tahap) return;
  const kunci = `chat:pagu${tahap}:${s.bulan}`;
  const klaim = await env.DB.prepare("INSERT OR IGNORE INTO pengaturan (kunci, nilai) VALUES (?, '1')").bind(kunci).run();
  if (!klaim.meta.changes) return;
  const [y, mo] = s.bulan.split('-').map(Number);
  const awal = new Date(Date.UTC(y, mo, 1)).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  await buatNotifikasi(env, env.ASAL || 'http://localhost:8787', tahap === 100
    ? { judul: 'Pagu Sonnet chat tercapai', pesan: `Biaya Sonnet chat bulan ini $${s.terpakai.toFixed(2)} dari pagu $${s.pagu}. Mode Otomatis memakai Haiku sampai ${awal}. Pagu bisa diubah di Profil → Model AI.`, tag: 'money_with_wings' }
    : { judul: 'Biaya Sonnet chat 80% pagu', pesan: `Sudah $${s.terpakai.toFixed(2)} dari pagu $${s.pagu} bulan ini. Kalau tercapai, mode Otomatis pindah ke Haiku sampai ${awal}.`, tag: 'warning' }, 'pemilik');
}

export async function ringkasBiayaChat(env) {
  const tgl = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const { results } = await env.DB.prepare('SELECT model, SUM(pesan) AS pesan, SUM(panggilan) AS panggilan, SUM(token_masuk) AS masuk, SUM(cache_baca) AS cache_baca, SUM(cache_tulis) AS cache_tulis, SUM(token_keluar) AS keluar, SUM(cari) AS cari, SUM(usd) AS usd FROM chat_biaya WHERE tanggal >= ? GROUP BY model').bind(tgl.slice(0, 8) + '01').all();
  const hari = await env.DB.prepare('SELECT COALESCE(SUM(pesan),0) AS pesan, COALESCE(SUM(usd),0) AS usd FROM chat_biaya WHERE tanggal = ?').bind(tgl).first();
  return { bulan_usd: results.reduce((a, r) => a + r.usd, 0), bulan_pesan: results.reduce((a, r) => a + r.pesan, 0), per_model: results, hari_usd: hari.usd, hari_pesan: hari.pesan };
}

export async function modelPilihan(env) {
  try {
    const r = await env.DB.prepare("SELECT nilai FROM pengaturan WHERE kunci = 'model'").first();
    return r && ['haiku', 'sonnet', 'otomatis'].includes(r.nilai) ? r.nilai : 'otomatis';
  } catch { return 'otomatis'; }
}
