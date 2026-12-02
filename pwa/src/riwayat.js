// Konteks lama Li-Fi: ringkasan obrolan otomatis, pencarian obrolan lama, dan penentu kapan data Notion perlu dibawa.
import { fetchAI } from './jaringan.js';

const MAKS_TEKS_RINGKAS = 600; // karakter per pesan saat diringkas
const MIN_PESAN_BARU = 6; // ringkas ulang hanya kalau ada minimal segini pesan baru yang keluar dari jendela

// ------------------------------------------------------------------ perlu data Notion atau tidak
// Data lengkap (tugas, uang, tagihan) hanya dibawa kalau obrolan menyentuh urusan itu. Selain itu cukup profil singkat,
// supaya model tidak terpancing membahas data saat raka mengobrol hal lain.
const KATA_DATA = /\b(tugas|deadline|tenggat|tagihan|bayar|bayarin|lunas|lunasin|uang|duit|saldo|pengeluaran|pemasukan|transaksi|gaji|jajan|belanja|catat|rekap|hemat|boros|anggaran|matkul|jadwal|acara|agenda|kalender|notion|struk|notifikasi|notif|rp ?\d|\d+ ?(rb|ribu|jt|juta))\b|(ada apa|ngapain|apa aja)\s+(hari ini|besok|lusa|minggu ini)|(hari ini|besok|lusa)\s+(ada apa|ngapain)/i;

// Hanya pesan sekarang yang dinilai. Pesan pendek ("iya", "yang itu", "udah") melanjutkan topik, jadi dua pesan sebelumnya ikut dinilai.
// Jawaban data Li-Fi tidak terus menempel: begitu raka pindah topik dengan kalimat utuh, data dilepas.
export function perluDataNotion(teks, riwayat = [], adaGambar = false) {
  if (adaGambar) return true;
  if (KATA_DATA.test(String(teks))) return true;
  if (String(teks).trim().length <= 30) return riwayat.slice(-3, -1).some((p) => KATA_DATA.test(String(p.isi || '')));
  return false;
}

export function konteksRingan(dasar) {
  return {
    profil: dasar.profil,
    ...(dasar.konteks_pribadi ? { konteks_pribadi: dasar.konteks_pribadi } : {}),
    catatan_data: 'Data tugas, uang, dan tagihan sengaja TIDAK dilampirkan karena obrolan ini bukan soal itu. Kalau ternyata perlu, pakai alat (lihat_keuangan, baca_notion, lihat_jadwal) atau minta raka menyebutkan maksudnya.',
  };
}

// ------------------------------------------------------------------ ringkasan obrolan (otomatis, di belakang layar)
export async function ringkasanObrolan(env, obrolanId) {
  const r = await env.DB.prepare('SELECT isi FROM ringkasan_obrolan WHERE obrolan_id = ?').bind(obrolanId).first().catch(() => null);
  return r ? r.isi : '';
}

// Meringkas pesan yang sudah keluar dari jendela RIWAYAT_KE_AI, digabung dengan ringkasan sebelumnya.
export async function perbaruiRingkasan(env, obrolanId, jendela) {
  if (!env.ANTHROPIC_API_KEY) return;
  try {
    const batas = await env.DB.prepare('SELECT MIN(id) AS m FROM (SELECT id FROM pesan WHERE obrolan_id = ? ORDER BY id DESC LIMIT ?)')
      .bind(obrolanId, jendela).first();
    if (!batas || !batas.m) return;
    const lama = await env.DB.prepare('SELECT isi, sampai_pesan FROM ringkasan_obrolan WHERE obrolan_id = ?').bind(obrolanId).first();
    const sampai = lama ? lama.sampai_pesan : 0;
    const { results } = await env.DB.prepare('SELECT id, peran, isi FROM pesan WHERE obrolan_id = ? AND id > ? AND id < ? ORDER BY id LIMIT 40')
      .bind(obrolanId, sampai, batas.m).all();
    if (results.length < MIN_PESAN_BARU) return;
    const transkrip = results.map((p) => `${p.peran === 'user' ? 'raka' : 'Li-Fi'}: ${p.isi.slice(0, MAKS_TEKS_RINGKAS)}`).join('\n');
    const prompt = `Kamu merangkum obrolan antara raka dan asistennya Li-Fi supaya Li-Fi bisa melanjutkannya nanti.

Tulis ringkasan baru (maksimal 150 kata, bahasa Indonesia, poin singkat) yang memuat: topik yang dibahas, keputusan atau kesimpulan,
fakta/nama/angka penting, dan pekerjaan yang belum selesai. Hanya dari isi di bawah; jangan mengarang. Gabungkan dengan ringkasan lama
dan buang yang sudah tidak penting.

RINGKASAN LAMA:
${lama ? lama.isi : '(belum ada)'}

PESAN BARU:
${transkrip.slice(0, 14000)}

Balas HANYA isi ringkasannya.`;
    const base = (env.ANTHROPIC_BASE || 'https://api.anthropic.com').replace(/\/$/, '');
    const res = await fetchAI(`${base}/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 500, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!res.ok) { console.warn('[ringkasan] HTTP', res.status); return; }
    const d = await res.json();
    const isi = (d.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('').trim().slice(0, 1500);
    if (!isi) return;
    await env.DB.prepare(`INSERT INTO ringkasan_obrolan (obrolan_id, isi, sampai_pesan, diubah) VALUES (?, ?, ?, ?)
      ON CONFLICT(obrolan_id) DO UPDATE SET isi = excluded.isi, sampai_pesan = excluded.sampai_pesan, diubah = excluded.diubah`)
      .bind(obrolanId, isi, results[results.length - 1].id, Date.now()).run();
  } catch (e) {
    console.error('[ringkasan] gagal', e && e.message);
  }
}

export async function daftarRingkasan(env) {
  const { results } = await env.DB.prepare(
    'SELECT r.obrolan_id AS id, o.judul, r.isi, r.diubah FROM ringkasan_obrolan r JOIN obrolan o ON o.id = r.obrolan_id ORDER BY r.diubah DESC LIMIT 50',
  ).all();
  return results;
}

// ------------------------------------------------------------------ cari obrolan lama (alat Li-Fi)
export const ALAT_RIWAYAT = {
  name: 'cari_obrolan',
  description: 'Cari di semua obrolan lama (pesan dan ringkasan) dengan kata kunci. Pakai SEBELUM bilang lupa/tidak tahu, kalau raka merujuk sesuatu yang pernah dibahas tapi tidak ada di riwayat obrolan ini, ingatan, atau ringkasan. Langsung dijalankan, hanya membaca.',
  input_schema: {
    type: 'object',
    properties: { kata_kunci: { type: 'string', description: '1–5 kata kunci penting dipisah spasi (nama, topik, istilah), tanpa kata umum' } },
    required: ['kata_kunci'],
  },
};

function istilah(teks) {
  return [...new Set(String(teks || '').toLowerCase().split(/[^a-z0-9à-ÿ]+/i).filter((k) => k.length >= 3))].slice(0, 5);
}

const lolos = (k) => '%' + k.replace(/[\\%_]/g, '\\$&') + '%';

function potongan(isi, kata) {
  const i = isi.toLowerCase().indexOf(kata);
  const mulai = Math.max(0, (i < 0 ? 0 : i) - 120);
  return (mulai ? '…' : '') + isi.slice(mulai, mulai + 320).replace(/\s+/g, ' ') + (isi.length > mulai + 320 ? '…' : '');
}

export async function cariObrolan(env, input) {
  const kata = istilah(input && input.kata_kunci);
  if (!kata.length) return 'Kata kunci kosong atau terlalu umum. Beri 1–5 kata penting.';
  const kondisi = kata.map(() => "p.isi LIKE ? ESCAPE '\\'").join(' OR ');
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.peran, p.isi, p.waktu, p.obrolan_id, o.judul FROM pesan p JOIN obrolan o ON o.id = p.obrolan_id
     WHERE o.peran = 'pemilik' AND (${kondisi}) ORDER BY p.id DESC LIMIT 60`,
  ).bind(...kata.map(lolos)).all();
  const nilai = (isi) => kata.filter((k) => isi.toLowerCase().includes(k)).length;
  const pesan = results.map((p) => ({ p, n: nilai(p.isi) })).sort((a, b) => b.n - a.n || b.p.id - a.p.id).slice(0, 8)
    .map(({ p }) => ({
      obrolan: p.judul,
      waktu: new Date(p.waktu).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      dari: p.peran === 'user' ? 'raka' : 'Li-Fi',
      isi: potongan(p.isi, kata.find((k) => p.isi.toLowerCase().includes(k)) || kata[0]),
    }));
  const kondisiR = kata.map(() => "r.isi LIKE ? ESCAPE '\\'").join(' OR ');
  const { results: rr } = await env.DB.prepare(
    `SELECT o.judul, r.isi FROM ringkasan_obrolan r JOIN obrolan o ON o.id = r.obrolan_id WHERE ${kondisiR} ORDER BY r.diubah DESC LIMIT 3`,
  ).bind(...kata.map(lolos)).all().catch(() => ({ results: [] }));
  if (!pesan.length && !rr.length) return 'Tidak ketemu di obrolan lama dengan kata kunci itu. Coba kata kunci lain, atau tanya raka.';
  return JSON.stringify({ pesan, ringkasan: rr.map((r) => ({ obrolan: r.judul, isi: r.isi })) });
}
