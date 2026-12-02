// Folder obrolan: dibuat, dinamai, diurutkan, dan diisi sendiri oleh pemiliknya (pemilik atau satu akun teman).
// Hanya untuk mengelompokkan riwayat; tidak membawa konteks ke Li-Fi.
// Lingkup: akun = null untuk pemilik, selain itu id akun teman. Setiap query difilter lingkup, jadi folder tidak pernah tercampur antar akun.

const MAKS_FOLDER = 50;
const rapikanNama = (n) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 40);
const rapikanIkon = (i) => { const t = String(i || '').trim(); return t && [...t].length <= 4 ? t : '📁'; };

export const lingkupTeman = (id) => ({ akun: id, peran: 'teman:' + id });
export const LINGKUP_PEMILIK = { akun: null, peran: 'pemilik' };

export async function folderAda(env, id, akun = null) {
  if (typeof id !== 'string' || !id) return false;
  return !!(await env.DB.prepare('SELECT id FROM folder_obrolan WHERE id = ? AND akun_id IS ?').bind(id, akun).first());
}

// Isi panel kiri: folder (urutan pemilik) + 3 obrolan teratas tiap folder, lalu "Tanpa folder"
async function isiPanel(env, ls) {
  const [{ results: folder }, { results: jumlah }, { results: atas }] = await Promise.all([
    env.DB.prepare('SELECT id, nama, ikon, urutan FROM folder_obrolan WHERE akun_id IS ? ORDER BY urutan, dibuat').bind(ls.akun).all(),
    env.DB.prepare('SELECT folder_id, COUNT(*) AS n FROM obrolan WHERE peran = ? GROUP BY folder_id').bind(ls.peran).all(),
    env.DB.prepare(`SELECT id, judul, diubah, disematkan, folder_id FROM (
        SELECT id, judul, diubah, disematkan, folder_id,
          ROW_NUMBER() OVER (PARTITION BY COALESCE(folder_id, '') ORDER BY disematkan DESC, diubah DESC) AS rn
        FROM obrolan WHERE peran = ?) WHERE rn <= 3 ORDER BY disematkan DESC, diubah DESC`).bind(ls.peran).all(),
  ]);
  const ada = new Set(folder.map((f) => f.id));
  const n = (id) => jumlah.filter((j) => (id ? j.folder_id === id : !j.folder_id || !ada.has(j.folder_id))).reduce((a, j) => a + j.n, 0);
  const isi = (id) => atas.filter((o) => (id ? o.folder_id === id : !o.folder_id || !ada.has(o.folder_id)))
    .slice(0, 3).map((o) => ({ id: o.id, judul: o.judul, diubah: o.diubah, disematkan: !!o.disematkan, folder_id: o.folder_id || null }));
  return {
    folder: folder.map((f) => ({ id: f.id, nama: f.nama, ikon: f.ikon, jumlah: n(f.id), obrolan: isi(f.id) })),
    tanpa: { jumlah: n(null), obrolan: isi(null) },
  };
}

export async function apiFolder(req, env, url, json, ls = LINGKUP_PEMILIK) {
  const p = url.pathname, m = req.method;
  if (p === '/api/panel' && m === 'GET') return json(await isiPanel(env, ls));
  if (p === '/api/folder' && m === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, nama, ikon FROM folder_obrolan WHERE akun_id IS ? ORDER BY urutan, dibuat').bind(ls.akun).all();
    return json({ folder: results });
  }
  const body = m === 'GET' || m === 'DELETE' ? {} : await req.json().catch(() => ({}));
  if (p === '/api/folder' && m === 'POST') {
    const nama = rapikanNama(body.nama);
    if (!nama) return json({ galat: 'Nama folder tidak boleh kosong.' }, 400);
    const { n, maks } = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(urutan), -1) AS maks FROM folder_obrolan WHERE akun_id IS ?').bind(ls.akun).first();
    if (n >= MAKS_FOLDER) return json({ galat: `Maksimal ${MAKS_FOLDER} folder.` }, 400);
    const id = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO folder_obrolan (id, nama, ikon, urutan, dibuat, akun_id) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, nama, rapikanIkon(body.ikon), maks + 1, Date.now(), ls.akun).run();
    return json({ ok: true, id });
  }
  if (p === '/api/folder/urutan' && m === 'POST') {
    const ids = Array.isArray(body.ids) ? body.ids.filter((x) => typeof x === 'string').slice(0, MAKS_FOLDER) : [];
    if (!ids.length) return json({ galat: 'Urutan kosong.' }, 400);
    await env.DB.batch(ids.map((id, i) => env.DB.prepare('UPDATE folder_obrolan SET urutan = ? WHERE id = ? AND akun_id IS ?').bind(i, id, ls.akun)));
    return json({ ok: true });
  }
  const c = p.match(/^\/api\/folder\/([0-9a-f-]{36})$/);
  if (c && m === 'PATCH') {
    const nama = body.nama === undefined ? null : rapikanNama(body.nama);
    if (nama === '') return json({ galat: 'Nama folder tidak boleh kosong.' }, 400);
    const ikon = body.ikon === undefined ? null : rapikanIkon(body.ikon);
    const r = await env.DB.prepare('UPDATE folder_obrolan SET nama = COALESCE(?, nama), ikon = COALESCE(?, ikon) WHERE id = ? AND akun_id IS ?').bind(nama, ikon, c[1], ls.akun).run();
    return r.meta.changes ? json({ ok: true }) : json({ galat: 'Folder tidak ditemukan.' }, 404);
  }
  if (c && m === 'DELETE') {
    // Obrolan di dalamnya tidak dihapus: pindah ke "Tanpa folder"
    if (!(await folderAda(env, c[1], ls.akun))) return json({ galat: 'Folder tidak ditemukan.' }, 404);
    await env.DB.batch([
      env.DB.prepare('UPDATE obrolan SET folder_id = NULL WHERE folder_id = ? AND peran = ?').bind(c[1], ls.peran),
      env.DB.prepare('DELETE FROM folder_obrolan WHERE id = ? AND akun_id IS ?').bind(c[1], ls.akun),
    ]);
    return json({ ok: true });
  }
  return null;
}
