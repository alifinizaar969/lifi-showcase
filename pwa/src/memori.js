// Ingatan Li-Fi (tahap 2): disimpan di D1, diusulkan otomatis, disetujui raka.
import { fetchAI } from './jaringan.js';

export const KATEGORI = ['tentang', 'preferensi', 'orang', 'proyek', 'catatan'];
const MAKS_DIBAWA = 30; // ingatan tidak disematkan yang dibawa ke setiap chat
const MAKS_ISI = 500;

// ------------------------------------------------------------------ dipakai saat chat
export async function pilihIngatan(env, teksTerbaru) {
  const { results } = await env.DB.prepare(
    "SELECT id, kategori, isi, disematkan, diubah FROM ingatan WHERE status = 'aktif'",
  ).all();
  const sematan = results.filter((r) => r.disematkan);
  const lain = results.filter((r) => !r.disematkan);
  if (lain.length > MAKS_DIBAWA) {
    const kata = new Set(pecahKata(teksTerbaru));
    lain.forEach((r) => { r.skor = pecahKata(r.isi + ' ' + r.kategori).filter((k) => kata.has(k)).length; });
    lain.sort((a, b) => b.skor - a.skor || b.diubah - a.diubah);
  } else {
    lain.sort((a, b) => b.diubah - a.diubah);
  }
  return [...sematan, ...lain.slice(0, MAKS_DIBAWA)].map((r) => ({ id: r.id, kategori: r.kategori, isi: r.isi }));
}

function pecahKata(teks) {
  return String(teks).toLowerCase().split(/[^a-z0-9à-ÿ]+/i).filter((k) => k.length >= 4);
}

// ------------------------------------------------------------------ usulan otomatis (di belakang layar)
export async function usulkanIngatan(env, obrolanId, teksUser, jawaban, profil) {
  if (!env.ANTHROPIC_API_KEY) return;
  try {
    const { results } = await env.DB.prepare('SELECT isi, status FROM ingatan ORDER BY diubah DESC LIMIT 300').all();
    const sudah = results.filter((r) => r.status !== 'ditolak').map((r) => '- ' + r.isi).join('\n') || '(belum ada)';
    const ditolak = results.filter((r) => r.status === 'ditolak').map((r) => '- ' + r.isi).join('\n') || '(belum ada)';
    const prompt = `Kamu membantu Li-Fi (asisten pribadi) memutuskan apakah ada hal baru tentang raka yang layak diingat jangka panjang.

Aturan:
- Hanya fakta yang DIKATAKAN raka sendiri di pesannya (bukan tebakan, bukan isi jawaban Li-Fi).
- Hanya yang awet dan berguna untuk obrolan di masa depan: identitas, orang dekat (pasangan, keluarga, teman), kebiasaan, selera, proyek yang sedang berjalan, keputusan, cara dia ingin dibantu.
- Jangan usulkan hal sementara (mood sesaat, tugas hari ini), basa-basi, atau yang sudah ada di daftar.
- Jangan usulkan yang mirip dengan daftar DITOLAK.
- Tulis singkat dalam bahasa Indonesia (maks 25 kata), sudut pandang orang ketiga ("raka ...").
- Paling banyak 2 usulan. Kalau tidak ada yang layak, kembalikan daftar kosong.
- kategori salah satu: tentang | preferensi | orang | proyek | catatan

PROFIL SAYA (sudah diketahui):
${String(profil || '').slice(0, 3000)}

INGATAN YANG SUDAH ADA:
${sudah.slice(0, 6000)}

DITOLAK (jangan diusulkan lagi):
${ditolak.slice(0, 3000)}

PESAN RAKA:
${teksUser.slice(0, 4000)}

JAWABAN LI-FI:
${jawaban.slice(0, 2000)}

Balas HANYA JSON: {"usulan": [{"kategori": "...", "isi": "..."}]}`;

    const base = (env.ANTHROPIC_BASE || 'https://api.anthropic.com').replace(/\/$/, '');
    const res = await fetchAI(`${base}/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 400, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!res.ok) { console.warn('[memori] usulan HTTP', res.status); return; }
    const data = await res.json();
    const teks = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    const cocok = teks.match(/\{[\s\S]*\}/);
    if (!cocok) return;
    const usulan = (JSON.parse(cocok[0]).usulan || []).slice(0, 2);
    const kini = Date.now();
    for (const u of usulan) {
      const isi = String(u.isi || '').trim().slice(0, MAKS_ISI);
      if (!isi) continue;
      const kategori = KATEGORI.includes(u.kategori) ? u.kategori : 'catatan';
      await env.DB.prepare(
        "INSERT INTO ingatan (id, kategori, isi, status, sumber, obrolan_id, dibuat, diubah) VALUES (?, ?, ?, 'usulan', 'obrolan', ?, ?, ?)",
      ).bind(crypto.randomUUID(), kategori, isi, obrolanId, kini, kini).run();
    }
  } catch (e) {
    console.warn('[memori] usulan gagal', e && e.message);
  }
}

// ------------------------------------------------------------------ API tab Memori
export async function apiMemori(req, env, url, json) {
  const p = url.pathname;
  const m = req.method;

  if (p === '/api/memori' && m === 'GET') {
    const { results } = await env.DB.prepare(
      "SELECT id, kategori, isi, status, disematkan, sumber, dibuat, diubah FROM ingatan WHERE status != 'ditolak' ORDER BY disematkan DESC, diubah DESC",
    ).all();
    const rapi = results.map((r) => ({ ...r, disematkan: !!r.disematkan }));
    return json({ aktif: rapi.filter((r) => r.status === 'aktif'), usulan: rapi.filter((r) => r.status === 'usulan') });
  }

  if (p === '/api/memori' && m === 'POST') {
    const body = await req.json().catch(() => ({}));
    const isi = String(body.isi || '').trim().slice(0, MAKS_ISI);
    if (!isi) return json({ galat: 'Isi ingatan kosong.' }, 400);
    const kategori = KATEGORI.includes(body.kategori) ? body.kategori : 'catatan';
    const kini = Date.now();
    const id = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO ingatan (id, kategori, isi, status, sumber, dibuat, diubah) VALUES (?, ?, ?, 'aktif', 'manual', ?, ?)",
    ).bind(id, kategori, isi, kini, kini).run();
    return json({ ok: true, id });
  }

  const cocok = p.match(/^\/api\/memori\/([a-zA-Z0-9-]{8,64})$/);
  if (!cocok) return null;
  const id = cocok[1];

  if (m === 'PATCH') {
    const body = await req.json().catch(() => ({}));
    const set = [];
    const nilai = [];
    if (typeof body.isi === 'string') {
      const isi = body.isi.trim().slice(0, MAKS_ISI);
      if (!isi) return json({ galat: 'Isi ingatan kosong.' }, 400);
      set.push('isi = ?'); nilai.push(isi);
    }
    if (KATEGORI.includes(body.kategori)) { set.push('kategori = ?'); nilai.push(body.kategori); }
    if (typeof body.disematkan === 'boolean') { set.push('disematkan = ?'); nilai.push(body.disematkan ? 1 : 0); }
    if (['aktif', 'ditolak'].includes(body.status)) { set.push('status = ?'); nilai.push(body.status); }
    if (!set.length) return json({ galat: 'Tidak ada yang diubah.' }, 400);
    set.push('diubah = ?'); nilai.push(Date.now());
    const r = await env.DB.prepare(`UPDATE ingatan SET ${set.join(', ')} WHERE id = ?`).bind(...nilai, id).run();
    if (!r.meta.changes) return json({ galat: 'Ingatan tidak ditemukan.' }, 404);
    return json({ ok: true });
  }

  if (m === 'DELETE') {
    await env.DB.prepare('DELETE FROM ingatan WHERE id = ?').bind(id).run();
    return json({ ok: true });
  }
  return null;
}
