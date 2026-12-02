// Profil pemilik: nama lengkap, nama panggilan, dan cara Li-Fi merespons (kotak teks bebas seperti Claude).
// Disimpan di D1 (tabel pengaturan). Halaman Profil di Notion tetap dipakai sebagai konteks panjang.
// Sengaja tidak mengimpor agent.js (agent.js mengimpor ai.js; ai.js mengimpor modul ini).
const pengaturan = async (env, kunci) => { const r = await env.DB.prepare('SELECT nilai FROM pengaturan WHERE kunci = ?').bind(kunci).first(); return r ? r.nilai : null; };
const setel = (env, kunci, nilai) => env.DB.prepare('INSERT OR REPLACE INTO pengaturan (kunci, nilai) VALUES (?, ?)').bind(kunci, String(nilai)).run();

export const PANGGILAN_BAWAAN = 'raka';

export async function bacaProfil(env) {
  const [nama, panggilan, preferensi] = await Promise.all(['profil:nama_lengkap', 'profil:panggilan', 'profil:preferensi'].map((k) => pengaturan(env, k).catch(() => null)));
  return { nama_lengkap: nama || '', panggilan: panggilan || PANGGILAN_BAWAAN, preferensi: preferensi || '' };
}

// Ganti nama panggilan bawaan di teks (prompt/notifikasi). "rakadev99" (nama akun GitHub) tidak ikut terganti.
export const pakaiPanggilan = (teks, panggilan) => (!panggilan || panggilan === PANGGILAN_BAWAAN ? teks : String(teks).replace(/\braka\b/g, panggilan));

export async function apiProfil(req, env, json) {
  if (req.method === 'GET') return json(await bacaProfil(env));
  if (req.method !== 'POST') return null;
  const b = await req.json().catch(() => ({}));
  const rapi = (v, n) => String(v ?? '').replace(/\r/g, '').trim().slice(0, n);
  if ('nama_lengkap' in b) await setel(env, 'profil:nama_lengkap', rapi(b.nama_lengkap, 80).replace(/\s+/g, ' '));
  if ('panggilan' in b) {
    const p = rapi(b.panggilan, 30).replace(/\s+/g, ' ');
    if (!p) return json({ galat: 'Nama panggilan tidak boleh kosong.' }, 400);
    await setel(env, 'profil:panggilan', p);
  }
  if ('preferensi' in b) await setel(env, 'profil:preferensi', rapi(b.preferensi, 1500));
  return json({ ok: true, ...(await bacaProfil(env)) });
}
