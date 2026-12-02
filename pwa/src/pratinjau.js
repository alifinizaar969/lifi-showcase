// Pratinjau akun: pemilik melihat Li-Fi persis seperti Ibu, seorang teman, pasangan, atau ibu pasangan (khusus pemilik, tanpa mengubah data mereka).
// Sesi pemilik tetap ada; cookie pratinjau hanya berlaku bila sesi pemilik sah. Obrolan uji disimpan dengan obrolan.peran = 'uji'
// (tidak pernah muncul di daftar mana pun) dan dihapus saat pemilik kembali.
import { hmac, samaAman } from './kripto.js';

export const COOKIE_PRATINJAU = 'lifi_pratinjau';
const UMUR = 2 * 3600;
export const PERAN_UJI = 'uji';

const kue = (req) => (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(COOKIE_PRATINJAU + '='));

// Mengembalikan {jenis:'ibu'} atau {jenis:'teman'|'pasangan'|'ibu_pasangan', akun} bila cookie sah; selain itu null. Panggil hanya setelah sesi pemilik sah.
export async function cekPratinjau(req, env) {
  const k = kue(req);
  if (!k || !env.LIFI_SESI_RAHASIA) return null;
  const [untuk, habis, tanda] = k.slice(COOKIE_PRATINJAU.length + 1).split('.');
  if (!untuk || !habis || !tanda || Number(habis) < Date.now() / 1000) return null;
  if (!(await samaAman(tanda, await hmac(env.LIFI_SESI_RAHASIA, `pratinjau.${untuk}.${habis}`)))) return null;
  if (untuk === 'ibu') return { jenis: 'ibu' };
  if (untuk === 'pasangan') {
    const akun = await env.DB.prepare('SELECT id, nama, sandi_hash, setuju_privasi FROM akun_pasangan WHERE aktif = 1').first();
    return akun ? { jenis: 'pasangan', akun } : null;
  }
  if (untuk === 'ibu_pasangan') {
    const akun = await env.DB.prepare('SELECT id, nama, sandi_hash, setuju_privasi FROM akun_ibu_pasangan WHERE aktif = 1').first();
    return akun ? { jenis: 'ibu_pasangan', akun } : null;
  }
  if (!untuk.startsWith('t_')) return null;
  const akun = await env.DB.prepare('SELECT id, nama, nama_lengkap, panggilan, preferensi, sandi_hash, setuju_privasi FROM akun_teman WHERE id = ? AND aktif = 1').bind(untuk.slice(2)).first();
  return akun ? { jenis: 'teman', akun } : null;
}

export const bersihkanUji = (env) => env.DB.batch([
  env.DB.prepare("DELETE FROM pesan WHERE obrolan_id IN (SELECT id FROM obrolan WHERE peran = 'uji')"),
  env.DB.prepare("DELETE FROM aksi WHERE obrolan_id IN (SELECT id FROM obrolan WHERE peran = 'uji') AND status != 'jalan'"),
  env.DB.prepare("DELETE FROM ringkasan_obrolan WHERE obrolan_id IN (SELECT id FROM obrolan WHERE peran = 'uji')"),
  env.DB.prepare("DELETE FROM obrolan WHERE peran = 'uji'"),
]);

const hapusKue = `${COOKIE_PRATINJAU}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

// GET daftar tujuan; POST {untuk:'ibu'|'pasangan'|'ibu_pasangan'|'<id teman>'} mulai; DELETE selesai (hapus obrolan uji).
export async function apiPratinjau(req, env, json) {
  const m = req.method;
  if (m === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, nama, panggilan FROM akun_teman WHERE aktif = 1 ORDER BY dibuat').all();
    const pas = await env.DB.prepare('SELECT COUNT(*) AS n FROM akun_pasangan WHERE aktif = 1').first();
    const ipas = await env.DB.prepare('SELECT COUNT(*) AS n FROM akun_ibu_pasangan WHERE aktif = 1').first();
    return json({ ibu: !!env.LIFI_SANDI_IBU, teman: results.map((r) => ({ id: r.id, nama: r.panggilan || r.nama })), pasangan: (pas && pas.n > 0) || false, ibu_pasangan: (ipas && ipas.n > 0) || false });
  }
  if (m === 'DELETE') {
    await bersihkanUji(env);
    return json({ ok: true }, 200, { 'Set-Cookie': hapusKue });
  }
  if (m === 'POST') {
    let body;
    try { body = await req.json(); } catch { return json({ galat: 'Permintaan tidak terbaca.' }, 400); }
    let untuk = String(body.untuk || '');
    if (untuk === 'ibu') { if (!env.LIFI_SANDI_IBU) return json({ galat: 'Akun Ibu belum diatur.' }, 400); }
    else if (untuk === 'pasangan') {
      const ada = await env.DB.prepare('SELECT id FROM akun_pasangan WHERE aktif = 1').first();
      if (!ada) return json({ galat: 'Akun pasangan belum diatur.' }, 400);
    } else if (untuk === 'ibu_pasangan') {
      const ada = await env.DB.prepare('SELECT id FROM akun_ibu_pasangan WHERE aktif = 1').first();
      if (!ada) return json({ galat: 'Akun ibu pasangan belum diatur.' }, 400);
    } else {
      const ada = await env.DB.prepare('SELECT id FROM akun_teman WHERE id = ? AND aktif = 1').bind(untuk).first();
      if (!ada) return json({ galat: 'Akun teman tidak ditemukan.' }, 404);
      untuk = 't_' + untuk;
    }
    await bersihkanUji(env);
    const habis = Math.floor(Date.now() / 1000) + UMUR;
    const token = `${untuk}.${habis}.${await hmac(env.LIFI_SESI_RAHASIA, `pratinjau.${untuk}.${habis}`)}`;
    return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE_PRATINJAU}=${token}; Path=/; Max-Age=${UMUR}; HttpOnly; Secure; SameSite=Strict` });
  }
  return json({ galat: 'Metode tidak didukung.' }, 405);
}
