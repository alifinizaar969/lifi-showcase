// Akun teman: sandi disimpan sebagai hash HMAC (kunci rahasia server), AI = Gemini gratis (bukan Claude pemilik).
// Teman hanya mengakses obrolan miliknya (obrolan.peran = 'teman:<id>'); semua data pemilik tertutup di server.
import { hmac, samaAman } from './kripto.js';
import { waktuWib, daftarModel, bacaSse, rapikanGiliran, FORMAT_JAWABAN } from './ai.js';
import { folderAda } from './folder.js';
import { PERAN_UJI } from './pratinjau.js';
import { DEKLARASI_JADWAL, jalankanAlatJadwal } from './jadwal_teman.js';
import { DEKLARASI_AJAKAN_TEMAN, jalankanAlatAjakan } from './ajakan.js';
import { fetchAI } from './jaringan.js';

export const COOKIE_TEMAN = 'lifi_teman';
const UMUR_SESI = 30 * 24 * 3600;
const MAKS_TEMAN = 5;
const BATAS_PER_JAM = 40; // pelindung jatah gratis Gemini, bukan jatah chat
const MIN_SANDI = 8;
const MAKS_SANDI = 64;
const MAKS_PESAN = 2000;

const hashSandi = (env, garam, sandi) => hmac(env.LIFI_SESI_RAHASIA, `teman-sandi:${garam}:${sandi}`);
export const peranTeman = (id) => 'teman:' + id;

// Mengembalikan akun teman aktif yang sandinya cocok, atau null. Semua akun dibandingkan agar waktu tidak membocorkan urutan.
export async function cocokTeman(env, sandi) {
  const { results } = await env.DB.prepare('SELECT id, nama, garam, sandi_hash FROM akun_teman WHERE aktif = 1').all();
  let ketemu = null;
  for (const r of results) if (await samaAman(await hashSandi(env, r.garam, sandi), r.sandi_hash)) ketemu = r;
  return ketemu;
}

async function sandiSudahDipakai(env, sandi, kecualiId) {
  if (await samaAman(sandi, env.LIFI_SANDI || '')) return true;
  if (env.LIFI_SANDI_IBU && await samaAman(sandi, env.LIFI_SANDI_IBU)) return true;
  const { results } = await env.DB.prepare('SELECT id, garam, sandi_hash FROM akun_teman').all();
  let pakai = false;
  for (const r of results) if (r.id !== kecualiId && await samaAman(await hashSandi(env, r.garam, sandi), r.sandi_hash)) pakai = true;
  // Sandi pasangan juga harus unik (tabel dibuat migrasi 0025; abaikan bila belum ada)
  const { results: pas } = await env.DB.prepare('SELECT garam, sandi_hash FROM akun_pasangan').all().catch(() => ({ results: [] }));
  for (const r of pas) if (await samaAman(await hmac(env.LIFI_SESI_RAHASIA, `pasangan-sandi:${r.garam}:${sandi}`), r.sandi_hash)) pakai = true;
  // Sandi Ibu Pasangan juga harus unik (tabel dibuat migrasi 0027; abaikan bila belum ada)
  const { results: ip } = await env.DB.prepare('SELECT garam, sandi_hash FROM akun_ibu_pasangan').all().catch(() => ({ results: [] }));
  for (const r of ip) if (await samaAman(await hmac(env.LIFI_SESI_RAHASIA, `ibu-pasangan-sandi:${r.garam}:${sandi}`), r.sandi_hash)) pakai = true;
  return pakai;
}

export async function buatSesiTeman(env, akun, json) {
  const habis = Math.floor(Date.now() / 1000) + UMUR_SESI;
  const token = `${habis}.${akun.id}.${await hmac(env.LIFI_SESI_RAHASIA, `teman.${habis}.${akun.id}.${akun.sandi_hash.slice(0, 16)}`)}`;
  return json({ ok: true, teman: true }, 200, {
    'Set-Cookie': `${COOKIE_TEMAN}=${token}; Path=/; Max-Age=${UMUR_SESI}; HttpOnly; Secure; SameSite=Strict`,
  });
}

// Mengembalikan akun teman bila cookie sah, akunnya aktif, dan sandinya belum diganti; selain itu null.
export async function cekTeman(req, env) {
  if (!env.LIFI_SESI_RAHASIA) return null;
  const kue = (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(COOKIE_TEMAN + '='));
  if (!kue) return null;
  const [habis, id, tanda] = kue.slice(COOKIE_TEMAN.length + 1).split('.');
  if (!habis || !id || !tanda || Number(habis) < Date.now() / 1000) return null;
  const akun = await env.DB.prepare('SELECT id, nama, nama_lengkap, panggilan, preferensi, sandi_hash, setuju_privasi FROM akun_teman WHERE id = ? AND aktif = 1').bind(id).first();
  if (!akun) return null;
  if (!(await samaAman(tanda, await hmac(env.LIFI_SESI_RAHASIA, `teman.${habis}.${akun.id}.${akun.sandi_hash.slice(0, 16)}`)))) return null;
  return akun;
}

// Pembatas tebak sandi: IP disimpan sebagai hash. Lebih dari 8 gagal dalam 15 menit -> ditolak sementara.
const ipHash = (req, env) => hmac(env.LIFI_SESI_RAHASIA, 'ip:' + (req.headers.get('cf-connecting-ip') || 'lokal')).then((h) => h.slice(0, 24));
export async function terlaluBanyakGagal(req, env) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM gagal_masuk WHERE ip = ? AND waktu > ?').bind(await ipHash(req, env), Date.now() - 15 * 60 * 1000).first();
  return (r ? r.n : 0) >= 8;
}
export async function catatGagal(req, env) {
  await env.DB.batch([
    env.DB.prepare('INSERT INTO gagal_masuk (ip, waktu) VALUES (?, ?)').bind(await ipHash(req, env), Date.now()),
    env.DB.prepare('DELETE FROM gagal_masuk WHERE waktu < ?').bind(Date.now() - 24 * 3600 * 1000),
  ]);
}

// ---------------------------------------------------------------- kelola akun (khusus pemilik)
export async function apiAkunTeman(req, env, url, json) {
  const p = url.pathname;
  const cocok = p.match(/^\/api\/akun-teman(?:\/([a-zA-Z0-9-]{8,64}))?$/);
  if (!cocok) return null;
  const id = cocok[1];
  const m = req.method;
  if (!id && m === 'GET') {
    const { results } = await env.DB.prepare(`SELECT a.id, a.nama, a.aktif, a.setuju_privasi, a.dibuat,
      (SELECT COUNT(*) FROM obrolan o WHERE o.peran = 'teman:' || a.id) AS obrolan FROM akun_teman a ORDER BY a.dibuat`).all();
    return json({ akun: results.map((r) => ({ id: r.id, nama: r.nama, aktif: !!r.aktif, setuju: !!r.setuju_privasi, dibuat: r.dibuat, obrolan: r.obrolan })),
      ai_siap: !!env.GEMINI_API_KEY_TEMAN });
  }
  let body = {};
  if (m === 'POST' || m === 'PATCH') { try { body = await req.json(); } catch { return json({ galat: 'Permintaan tidak terbaca.' }, 400); } }
  const nama = typeof body.nama === 'string' ? body.nama.replace(/\s+/g, ' ').trim().slice(0, 30) : null;
  const sandi = typeof body.sandi === 'string' ? body.sandi : null;
  const cekSandi = async (kecuali) => {
    if (sandi.length < MIN_SANDI || sandi.length > MAKS_SANDI) return `Sandi ${MIN_SANDI}–${MAKS_SANDI} karakter.`;
    if (await sandiSudahDipakai(env, sandi, kecuali)) return 'Sandi ini sudah dipakai. Pilih sandi lain.';
    return null;
  };
  if (!id && m === 'POST') {
    if (!nama) return json({ galat: 'Nama teman wajib diisi.' }, 400);
    if (sandi === null) return json({ galat: 'Sandi wajib diisi.' }, 400);
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM akun_teman').first();
    if (n.n >= MAKS_TEMAN) return json({ galat: `Maksimal ${MAKS_TEMAN} akun teman.` }, 400);
    const salah = await cekSandi(null);
    if (salah) return json({ galat: salah }, 400);
    const baru = crypto.randomUUID();
    const garam = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO akun_teman (id, nama, garam, sandi_hash, dibuat) VALUES (?, ?, ?, ?, ?)')
      .bind(baru, nama, garam, await hashSandi(env, garam, sandi), Date.now()).run();
    return json({ ok: true, id: baru });
  }
  const akun = id && await env.DB.prepare('SELECT id, garam FROM akun_teman WHERE id = ?').bind(id).first();
  if (id && !akun) return json({ galat: 'Akun teman tidak ditemukan.' }, 404);
  if (id && m === 'PATCH') {
    if (nama === '') return json({ galat: 'Nama tidak boleh kosong.' }, 400);
    if (nama !== null) await env.DB.prepare('UPDATE akun_teman SET nama = ? WHERE id = ?').bind(nama, id).run();
    if (typeof body.aktif === 'boolean') await env.DB.prepare('UPDATE akun_teman SET aktif = ? WHERE id = ?').bind(body.aktif ? 1 : 0, id).run();
    if (sandi !== null) {
      const salah = await cekSandi(id);
      if (salah) return json({ galat: salah }, 400);
      const garam = crypto.randomUUID(); // sandi baru = hash baru, sesi lama otomatis keluar
      await env.DB.prepare('UPDATE akun_teman SET garam = ?, sandi_hash = ? WHERE id = ?').bind(garam, await hashSandi(env, garam, sandi), id).run();
    }
    return json({ ok: true });
  }
  if (id && m === 'DELETE') {
    const peran = peranTeman(id);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM pesan WHERE obrolan_id IN (SELECT id FROM obrolan WHERE peran = ?)').bind(peran),
      env.DB.prepare('DELETE FROM obrolan WHERE peran = ?').bind(peran),
      env.DB.prepare('DELETE FROM folder_obrolan WHERE akun_id = ?').bind(id),
      env.DB.prepare('DELETE FROM jadwal_teman WHERE akun_id = ?').bind(id),
      env.DB.prepare('DELETE FROM ajakan WHERE dari = ? OR untuk = ?').bind(peran, peran),
      env.DB.prepare('DELETE FROM langganan_push WHERE peran = ?').bind(peran),
      env.DB.prepare('DELETE FROM notifikasi WHERE peran = ?').bind(peran),
      env.DB.prepare('DELETE FROM akun_teman WHERE id = ?').bind(id),
    ]);
    return json({ ok: true });
  }
  return null;
}

// Nama yang dipakai Li-Fi untuk memanggil teman: panggilan buatan teman sendiri, kalau kosong nama dari pemilik
export const panggilanTeman = (a) => a.panggilan || a.nama;

// Profil teman: nama lengkap, panggilan, dan cara Li-Fi merespons (ditulis teman sendiri di Profil)
export async function apiProfilTeman(req, env, json, akun) {
  const profil = (a) => ({ nama_lengkap: a.nama_lengkap || '', panggilan: panggilanTeman(a), preferensi: a.preferensi || '' });
  if (req.method === 'GET') return json(profil(akun));
  if (req.method !== 'POST') return null;
  const b = await req.json().catch(() => ({}));
  const rapi = (v, n) => String(v ?? '').replace(/\r/g, '').trim().slice(0, n);
  const baru = { ...akun };
  if ('nama_lengkap' in b) baru.nama_lengkap = rapi(b.nama_lengkap, 80).replace(/\s+/g, ' ');
  if ('panggilan' in b) {
    baru.panggilan = rapi(b.panggilan, 30).replace(/\s+/g, ' ');
    if (!baru.panggilan) return json({ galat: 'Nama panggilan tidak boleh kosong.' }, 400);
  }
  if ('preferensi' in b) baru.preferensi = rapi(b.preferensi, 1500);
  await env.DB.prepare('UPDATE akun_teman SET nama_lengkap = ?, panggilan = ?, preferensi = ? WHERE id = ?')
    .bind(baru.nama_lengkap || '', baru.panggilan || '', baru.preferensi || '', akun.id).run();
  return json({ ok: true, ...profil(baru) });
}

export async function setujuPrivasi(env, akun, json) {
  await env.DB.prepare('UPDATE akun_teman SET setuju_privasi = 1 WHERE id = ?').bind(akun.id).run();
  return json({ ok: true });
}

// ---------------------------------------------------------------- chat teman
const GAYA = {
  skena: `GAYA BICARA (mode Skena): bahasa kalcer Gen Z skena Jogja. Pakai slang natural (gas, santuy, aman, mantul, receh, relate,
vibes, wkwk, "sih", "dong", "nih", "deh", "banget"), kalimat pendek dan luwes, sapaan akrab, boleh 1–2 emoji. Jangan terdengar
seperti robot atau surat resmi. Tetap sopan dan tidak kasar. Soal angka, tanggal, dan fakta tetap tepat.`,
  santri: `GAYA BICARA (mode Santri): bahasa Indonesia yang normal, hangat, dan sopan. Tanpa slang Gen Z. Santai seperti teman
diskusi yang berwawasan, bukan kaku seperti surat dinas. Boleh sesekali salam atau ungkapan yang wajar ("insyaAllah",
"alhamdulillah") kalau pas.`,
  netral: `GAYA BICARA (mode Netral): jawab seperti asisten AI pada umumnya. Bahasa Indonesia yang rapi tapi tidak kaku, langsung ke
inti jawaban, tanpa slang Gen Z. Soal angka, tanggal, dan fakta
tetap tepat.`,
};

export function instruksiTeman(akun, gaya) {
  const nama = panggilanTeman(akun);
  const lengkap = akun.nama_lengkap ? `\nNama lengkapnya: ${akun.nama_lengkap}.` : '';
  const pref = akun.preferensi ? `\n\nCARA MERESPONS YANG DIMINTA ${nama.toUpperCase()} (ditulisnya sendiri di Profil; ikuti selama tidak bertentangan dengan aturan di atas):\n${akun.preferensi}` : '';
  return `Kamu Li-Fi, asisten AI pribadi yang ramah dan bisa diandalkan. Lawan bicaramu bernama ${nama}; panggil dengan nama itu bila pas.
Yang kamu punya hanya apa yang ${nama} tulis di obrolan ini, riwayat obrolannya sendiri, dan jadwal pribadi yang ${nama} simpan di Li-Fi.
Kamu TIDAK punya akses ke data pribadi siapa pun (Notion, kalender, email, uang, lokasi, catatan) dan tidak boleh mengarang atau mengaku
punya. Kalau ditanya soal pemilik Li-Fi atau pengguna lain, jawab bahwa kamu tidak punya informasinya.
Kamu bisa mencari informasi terbaru di internet bila memang perlu.
JADWAL: pakai alat jadwal (lihat_jadwal, tambah_jadwal, ubah_jadwal, hapus_jadwal) kalau ${nama} minta mencatat, melihat, mengubah, atau
menghapus jadwal. Waktu dalam WIB, format YYYY-MM-DD HH:mm; hitung "besok" atau "Jumat depan" dari waktu sekarang di bawah. Kalau jam atau
tanggalnya belum jelas, tanyakan dulu. Untuk mengubah atau menghapus, lihat jadwalnya dulu untuk mendapat id; kalau ada beberapa yang
cocok, tanyakan yang mana. Katakan "sudah dicatat/diubah/dihapus" HANYA setelah alat mengembalikan BERHASIL; kalau GAGAL, bilang terus terang.
AJAKAN: ajak_raka mengirim ajakan nongkrong/acara ke Raka (pemilik Li-Fi ini). Wajib nama acara, hari/tanggal, dan jam mulai; kalau
belum ada, tanyakan dulu. Kamu TIDAK tahu jadwal Raka, jadi jangan menebak dia sibuk atau kosong; cukup kirim ajakannya. lihat_ajakan untuk
melihat ajakan masuk dan jawaban Raka; jawab_ajakan untuk menerima/menolak ajakan masuk HANYA kalau ${nama} memintanya.
Kamu BELUM bisa membuat pengingat atau catatan permanen selain jadwal; kalau diminta, jelaskan itu belum tersedia dan jangan pura-pura.
Jujur kalau tidak tahu atau tidak yakin. Panjang jawaban menyesuaikan pertanyaan.
${GAYA[gaya] || GAYA.skena}
${FORMAT_JAWABAN}
Waktu sekarang: ${waktuWib()}${lengkap}${pref}`;
}

// Alasan singkat dari badan galat Google (tanpa kunci); dipakai untuk log dan untuk pemilik di pratinjau.
function alasanDari(isi) {
  try { const j = JSON.parse(isi); return String(j.error?.status || '') + ' ' + String(j.error?.message || '').slice(0, 160); } catch { return String(isi).slice(0, 160); }
}

// Gemini dengan pencarian Google. Menghasilkan {t:'teks'} lalu {t:'sumber'}; melempar galat berstatus bila semua model gagal.
const gabunganDitolak = new Set(); // model yang menolak pencarian + alat dalam satu permintaan: lewati pencariannya sampai Worker dimuat ulang
const MAKS_PUTARAN = 5;
async function* tanyaGemini(env, riwayat, sistem, alat) {
  const base = (env.GEMINI_BASE || 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
  const contents = rapikanGiliran(riwayat).map((p) => ({ role: p.peran === 'user' ? 'user' : 'model', parts: [{ text: p.isi }] }));
  let status = 0;
  let alasan = '';
  for (const model of daftarModel(env)) {
    let config = { temperature: 0.8, maxOutputTokens: 2048, thinkingConfig: { thinkingLevel: 'low' } };
    let cari = !(alat && gabunganDitolak.has(model));
    for (let coba = 0; coba < 3; coba++) {
      const minta = () => fetchAI(`${base}/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY_TEMAN },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: sistem }] }, contents, generationConfig: config,
          ...(cari || alat ? { tools: [...(cari ? [{ google_search: {} }] : []), ...(alat ? [{ functionDeclarations: [...DEKLARASI_JADWAL, ...DEKLARASI_AJAKAN_TEMAN] }] : [])] } : {}) }),
      });
      let res = await minta();
      if (res.ok && res.body) {
        const sumber = [];
        for (let putaran = 0; ; putaran++) {
          const bagian = []; // bagian jawaban model apa adanya (termasuk tanda tangan pikiran) untuk dikembalikan bersama hasil alat
          const panggilan = [];
          for await (const data of bacaSse(res.body)) {
            const kand = data?.candidates?.[0];
            for (const bag of kand?.content?.parts || []) {
              bagian.push(bag);
              if (bag.functionCall) panggilan.push(bag.functionCall);
              else if (!bag.thought && typeof bag.text === 'string' && bag.text) yield { t: 'teks', v: bag.text };
            }
            for (const c of kand?.groundingMetadata?.groundingChunks || []) {
              if (c.web && c.web.uri && !sumber.some((x) => x.url === c.web.uri)) sumber.push({ judul: c.web.title || c.web.uri, url: c.web.uri });
            }
          }
          if (!panggilan.length || !alat || putaran >= MAKS_PUTARAN) break;
          const balas = [];
          for (const p of panggilan) {
            const r = await alat(p.name, p.args || {});
            if (r.acara) yield r.acara;
            balas.push({ functionResponse: { name: p.name, response: { hasil: r.hasil } } });
          }
          contents.push({ role: 'model', parts: bagian }, { role: 'user', parts: balas });
          res = await minta();
          if (!res.ok || !res.body) { const e = new Error('Gemini HTTP ' + res.status); e.status = res.status; e.alasan = alasanDari((await res.text()).slice(0, 300)); throw e; }
        }
        if (sumber.length) yield { t: 'sumber', v: sumber.slice(0, 5) };
        return;
      }
      const isi = (await res.text()).slice(0, 300);
      status = res.status;
      alasan = alasanDari(isi);
      console.warn('[AI teman]', model, res.status, isi);
      if (res.status === 400 && /thinking/i.test(isi) && config.thinkingConfig) { const { thinkingConfig, ...tanpa } = config; config = tanpa; continue; }
      if (res.status === 400 && cari && /search|tool|ground/i.test(isi)) { cari = false; if (alat && /function|combin/i.test(isi)) gabunganDitolak.add(model); continue; } // model ini tanpa pencarian (atau tanpa pencarian + alat sekaligus)
      if (res.status === 429 && cari) { cari = false; continue; } // jatah pencarian bisa habis lebih dulu daripada jatah chat
      break;
    }
  }
  const e = new Error('Gemini HTTP ' + status);
  e.status = status;
  e.alasan = alasan;
  throw e;
}

const judulDari = (t) => { const s = t.replace(/\s+/g, ' ').trim(); return s.length > 48 ? s.slice(0, 47).trimEnd() + '…' : s; };

export async function chatTeman(req, env, json, ctx, akun, opsi = {}) {
  const uji = !!opsi.uji; // pratinjau pemilik: obrolan uji, tanpa persetujuan privasi dan tanpa menghabiskan pelindung per jam
  let body;
  try { body = await req.json(); } catch { return json({ galat: 'Pesan tidak terbaca.' }, 400); }
  if (!env.GEMINI_API_KEY_TEMAN) return json({ galat: 'Chat untuk teman belum tersedia.' }, 503);
  if (!akun.setuju_privasi && !uji) return json({ galat: 'Setujui pemberitahuan privasi dulu.', setuju: true }, 403);
  if (body.gambar) return json({ galat: 'Kirim foto belum tersedia.' }, 400);
  const teks = String(body.pesan || '').trim();
  if (!teks) return json({ galat: 'Pesannya kosong.' }, 400);
  if (teks.length > MAKS_PESAN) return json({ galat: `Pesan terlalu panjang (maks ${MAKS_PESAN} karakter).` }, 400);
  const peran = uji ? PERAN_UJI : peranTeman(akun.id);
  const kini = Date.now();
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM pesan p JOIN obrolan o ON o.id = p.obrolan_id WHERE o.peran = ? AND p.peran = 'user' AND p.waktu > ?")
    .bind(peran, kini - 3600 * 1000).first();
  if (!uji && n.n >= BATAS_PER_JAM) return json({ galat: 'Chatnya lagi kebanyakan dalam satu jam. Istirahat sebentar, lalu lanjut lagi.', penuh: true }, 429);

  let obrolanId = typeof body.obrolan_id === 'string' ? body.obrolan_id : '';
  if (obrolanId && !(await env.DB.prepare('SELECT id FROM obrolan WHERE id = ? AND peran = ?').bind(obrolanId, peran).first())) obrolanId = '';
  if (!obrolanId) {
    obrolanId = crypto.randomUUID();
    const folderId = !uji && (await folderAda(env, body.folder_id, akun.id)) ? body.folder_id : null;
    await env.DB.prepare('INSERT INTO obrolan (id, judul, dibuat, diubah, peran, folder_id) VALUES (?, ?, ?, ?, ?, ?)').bind(obrolanId, judulDari(teks), kini, kini, peran, folderId).run();
  }
  await env.DB.prepare('INSERT INTO pesan (obrolan_id, peran, isi, waktu) VALUES (?, ?, ?, ?)').bind(obrolanId, 'user', teks, kini).run();
  const { results } = await env.DB.prepare('SELECT peran, isi FROM pesan WHERE obrolan_id = ? ORDER BY id DESC LIMIT 12').bind(obrolanId).all();
  const sistem = instruksiTeman(akun, ['skena', 'santri', 'netral'].includes(body.gaya) ? body.gaya : 'skena');

  const enc = new TextEncoder();
  const keluaran = new ReadableStream({
    start(ctrl) {
      const kerja = proses(ctrl); // tetap jalan sampai jawaban tersimpan walau HP menutup aplikasi
      if (ctx) ctx.waitUntil(kerja);
      return kerja;
    },
  });
  async function proses(ctrl) {
    const kirim = (o) => { try { ctrl.enqueue(enc.encode(JSON.stringify(o) + '\n')); } catch { /* HP putus */ } };
    let jawab = '';
    let galat = null;
    try {
      const alat = (nama, a) => (['ajak_raka', 'lihat_ajakan', 'jawab_ajakan'].includes(nama)
        ? jalankanAlatAjakan(env, peranTeman(akun.id), nama, a, { uji }) : jalankanAlatJadwal(env, akun, nama, a, { uji }));
      for await (const ev of tanyaGemini(env, results.reverse().map((r) => ({ peran: r.peran, isi: r.isi })), sistem, alat)) {
        if (ev.t === 'teks') jawab += ev.v;
        kirim(ev);
      }
    } catch (e) {
      console.error('AI teman error', e && e.message);
      galat = e;
    }
    if (jawab.trim()) {
      await env.DB.batch([
        env.DB.prepare('INSERT INTO pesan (obrolan_id, peran, isi, waktu) VALUES (?, ?, ?, ?)').bind(obrolanId, 'lifi', jawab, Date.now()),
        env.DB.prepare('UPDATE obrolan SET diubah = ? WHERE id = ?').bind(Date.now(), obrolanId),
      ]).catch((e) => console.error('simpan chat teman', e && e.message));
    }
    if (galat && !jawab.trim()) {
      kirim({ t: 'teks', v: galat.status === 429
        ? '⚠️ Jatah gratis AI lagi habis sebentar. Coba lagi beberapa menit lagi ya.'
        : '⚠️ Otak Li-Fi lagi tidak bisa dihubungi. Coba lagi sebentar ya.' });
      if (uji && galat.alasan) kirim({ t: 'teks', v: `\n\n(Detail untuk pemilik: HTTP ${galat.status} ${galat.alasan})` });
    }
    kirim({ t: 'selesai' });
    try { ctrl.close(); } catch { /* putus */ }
  }
  return new Response(keluaran, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Obrolan-Id': obrolanId } });
}
