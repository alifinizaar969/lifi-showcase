// Li-Fi PWA — notifikasi: Web Push (VAPID + aes128gcm, RFC 8291/8292) dan kotak notifikasi.
// Tidak memakai AI sama sekali: isi notifikasi datang dari skrip terjadwal di GitHub Actions.

import { rapikanData, jalankan, catatUmpan } from './aksi.js';
import { bacaProfil, pakaiPanggilan } from './profil.js';

const enc = new TextEncoder();
const MAKS_PESAN = 2000;
const MAKS_TOMBOL = 4;
const SKEMA_BUKA = /^((https|http|shortcuts|maps|calshow|music|spotify|youtube):|\/\?bahas=[0-9a-f-]{36}$)/i;
const HOST_PUSH = [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/, /^android\.googleapis\.com$/];

const EMOJI_TAG = {
  sunrise: '🌅', crescent_moon: '🌙', bar_chart: '📊', moneybag: '💰', house: '🏡', thinking: '🤔',
  bell: '🔔', white_check_mark: '✅', memo: '📝', receipt: '🧾', hourglass_flowing_sand: '⏳',
  sparkles: '✨', newspaper: '📰', mosque: '🕌', kaaba: '🕋', umbrella: '☔', cloud_with_rain: '🌧️',
  warning: '⚠️', calendar: '📅', books: '📚', musical_note: '🎵', star: '⭐', pray: '🤲',
};

// ------------------------------------------------------------------ util
const b64u = (buf) => {
  const a = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const dariB64u = (s) => {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  s += '='.repeat((4 - (s.length % 4)) % 4);
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};
const gabung = (...bag) => {
  const hasil = new Uint8Array(bag.reduce((n, b) => n + b.length, 0));
  let i = 0;
  for (const b of bag) { hasil.set(b, i); i += b.length; }
  return hasil;
};

export function emojiTag(tag) { return EMOJI_TAG[tag] || '🔔'; }

// ------------------------------------------------------------------ kunci VAPID
// Dibuat sekali oleh server lalu disimpan di D1, jadi tidak perlu memasang secret baru.
export async function kunciVapid(env) {
  const baris = await env.DB.prepare("SELECT nilai FROM pengaturan WHERE kunci = 'vapid'").first();
  if (baris) {
    const k = JSON.parse(baris.nilai);
    const privat = await crypto.subtle.importKey('jwk', k.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    return { publik: k.publik, privat };
  }
  const pas = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pas.privateKey);
  const publik = b64u(await crypto.subtle.exportKey('raw', pas.publicKey));
  // OR IGNORE: kalau dua permintaan membuat kunci bersamaan, yang pertama menang
  await env.DB.prepare("INSERT OR IGNORE INTO pengaturan (kunci, nilai) VALUES ('vapid', ?)")
    .bind(JSON.stringify({ publik, jwk })).run();
  return kunciVapid(env);
}

async function jwtVapid(asal, endpoint, k) {
  const kepala = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const isi = b64u(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: asal,
  })));
  const tanda = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.privat, enc.encode(`${kepala}.${isi}`));
  return `${kepala}.${isi}.${b64u(tanda)}`;
}

// ------------------------------------------------------------------ enkripsi aes128gcm (RFC 8291)
async function hkdf(garam, ikm, info, panjang) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: garam, info }, k, panjang * 8));
}

export async function enkripsi(teks, p256dh, auth) {
  const uaPublik = dariB64u(p256dh);
  const rahasiaAuth = dariB64u(auth);
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublik = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const kunciUa = await crypto.subtle.importKey('raw', uaPublik, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bersama = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: kunciUa }, as.privateKey, 256));

  const ikm = await hkdf(rahasiaAuth, bersama, gabung(enc.encode('WebPush: info\0'), uaPublik, asPublik), 32);
  const garam = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(garam, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(garam, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const kunci = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const sandi = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, kunci,
    gabung(enc.encode(teks), new Uint8Array([2]))));
  return gabung(garam, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPublik.length]), asPublik, sandi);
}

async function kirimPush(env, asal, lg, isi, mendesak) {
  const k = await kunciVapid(env);
  const res = await fetch(lg.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${await jwtVapid(asal, lg.endpoint, k)}, k=${k.publik}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: mendesak ? 'high' : 'normal',
    },
    body: await enkripsi(JSON.stringify(isi), lg.p256dh, lg.auth),
  });
  return res.status;
}

function endpointSah(env, s) {
  let u;
  try { u = new URL(s); } catch { return false; }
  if (env.PUSH_HOST_UJI && u.host === env.PUSH_HOST_UJI) return true; // hanya untuk uji lokal
  return u.protocol === 'https:' && HOST_PUSH.some((r) => r.test(u.hostname));
}

// ------------------------------------------------------------------ menyimpan + menyebarkan
const ID_NOTION = /^[0-9a-fA-F-]{32,36}$/;

// Perintah tombol yang boleh dijalankan Li-Fi (dari skrip terjadwal)
function rapikanPerintah(p) {
  if (!p || typeof p !== 'object') return null;
  if ((p.aksi === 'lunas' || p.aksi === 'selesai') && ID_NOTION.test(String(p.id || ''))) return { aksi: p.aksi, id: String(p.id) };
  if (p.aksi === 'umpan' && ID_NOTION.test(String(p.arsip || '')) && ['suka', 'tidak'].includes(p.nilai)) {
    return { aksi: 'umpan', arsip: String(p.arsip), nilai: p.nilai };
  }
  if (p.aksi === 'lapor' && p.data && typeof p.data === 'object' && JSON.stringify(p.data).length < 2000) return { aksi: 'lapor', data: p.data };
  if (p.aksi === 'titipan' && /^[0-9a-f-]{36}$/.test(String(p.id || '')) && ['kalender', 'pengingat', 'oke'].includes(p.tindak)) return { aksi: 'titipan', id: String(p.id), tindak: p.tindak };
  if (p.aksi === 'ajakan' && /^[0-9a-f-]{36}$/.test(String(p.id || '')) && ['terima', 'tolak'].includes(p.tindak)) return { aksi: 'ajakan', id: String(p.id), tindak: p.tindak };
  // Agent: id sesi/tugas (uuid / id Notion) atau tanggal Sabtu (cek akhir pekan)
  if (p.aksi === 'agent' && /^([0-9a-f-]{32,36}|\d{4}-\d{2}-\d{2})$/.test(String(p.id || ''))
    && ['sudah', 'geser', 'lewati', 'susun', 'lepas', 'kosong', 'nanti', 'sangu', 'sangu_belum', 'k_sudah', 'k_lewati', 'k_tetap', 'uang_nihil', 'geser_batal', 'b_terapkan', 'b_tolak', 'b_batal'].includes(p.tindak)) {
    const r = { aksi: 'agent', id: String(p.id), tindak: p.tindak };
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal || ''))) r.tanggal = p.tanggal;
    if (p.tindak === 'sangu') {
      const j = Math.round(Number(p.jumlah));
      if (!(j > 0 && j <= 5000000) || !/^\d{4}-\d{2}-\d{2}$/.test(r.id)) return null;
      r.jumlah = j;
    }
    return r;
  }
  return null;
}

function rapikanTombol(env, daftar) {
  if (!Array.isArray(daftar)) return [];
  return daftar.slice(0, MAKS_TOMBOL).map((t) => {
    const label = String(t && t.label || '').trim().slice(0, 40);
    if (!label) return null;
    if (t.jenis === 'lifi') {
      const perintah = rapikanPerintah(t.perintah);
      return perintah ? { label, jenis: 'lifi', perintah } : null;
    }
    const url = String(t && t.url || '').trim();
    if (url.length > 2000 || !SKEMA_BUKA.test(url)) return null;
    return { label, jenis: 'buka', url };
  }).filter(Boolean);
}

// Menjalankan perintah tombol: langsung di Notion, atau diteruskan ke workflow GitHub (laporan)
async function jalankanPerintah(env, p, kini = Date.now()) {
  if (p.aksi === 'lunas') {
    const d = await rapikanData(env, 'lunasi_tagihan', { tagihan_id: p.id, tanpa_transaksi: true }); // tombol notifikasi tidak tahu akun pembayaran
    await jalankan(env, 'lunasi_tagihan', d);
    return `${d.nama} ditandai lunas.`;
  }
  if (p.aksi === 'selesai') {
    const d = await rapikanData(env, 'selesaikan_tugas', { tugas_id: p.id });
    await jalankan(env, 'selesaikan_tugas', d);
    return `${d.nama} ditandai selesai.`;
  }
  if (p.aksi === 'umpan') {
    await catatUmpan(env, p.arsip, p.nilai);
    return p.nilai === 'suka' ? 'Makasih, dicatat 👍' : 'Dicatat. Berikutnya aku sesuaikan.';
  }
  if (p.aksi === 'titipan') return tindakTitipan(env, p);
  if (p.aksi === 'ajakan') { // impor dinamis: ajakan.js mengimpor push.js
    const r = await (await import('./ajakan.js')).jawabAjakan(env, p.id, 'pemilik', p.tindak === 'terima');
    if (r.galat) throw new Error(r.galat);
    return r.pesan;
  }
  // impor dinamis: agent.js → dasbor.js → aksi.js membentuk lingkaran impor bila dimuat statis dari sini
  if (p.aksi === 'agent') return (await import('./agent.js')).tindakAgent(env, p, kini);
  if (p.aksi === 'lapor') {
    if (!env.LIFI_GITHUB_TOKEN) throw new Error('Token GitHub (LIFI_GITHUB_TOKEN) belum dipasang.');
    const base = (env.GITHUB_API_BASE || 'https://api.github.com').replace(/\/$/, '');
    const repo = env.GITHUB_REPO || '';
    const res = await fetch(`${base}/repos/${repo}/dispatches`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + env.LIFI_GITHUB_TOKEN,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'lifi-pwa',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ event_type: 'lifi-kejadian', client_payload: p.data }),
    });
    if (res.status !== 204 && !res.ok) {
      console.warn('[tombol] GitHub', res.status, (await res.text()).slice(0, 200));
      throw new Error(res.status === 401 || res.status === 403 || res.status === 404
        ? 'Token GitHub ditolak. Cek izin token (Contents: Read and write).' : `GitHub menolak (HTTP ${res.status}).`);
    }
    return 'Siap, dicatat. Li-Fi lanjutkan sebentar lagi.';
  }
  throw new Error('Perintah tidak dikenal.');
}

// Menindaklanjuti titipan Ibu: tambah ke kalender / buat pengingat / oke, lalu kabari Ibu
async function tindakTitipan(env, p) {
  const t = await env.DB.prepare('SELECT * FROM titipan WHERE id = ?').bind(p.id).first();
  if (!t) throw new Error('Titipan tidak ditemukan.');
  if (t.status === 'ditambahkan' || (t.status === 'diterima' && p.tindak === 'oke')) return 'Sudah ditindaklanjuti sebelumnya.';
  const d = t.data ? JSON.parse(t.data) : null;
  let balasIbu, balasPemilik;
  if (p.tindak === 'kalender' && d) {
    const data = await rapikanData(env, 'buat_acara', { judul: d.judul, tanggal: d.tanggal, jam_mulai: d.jam_mulai, jam_selesai: d.jam_selesai, catatan: 'Dititipkan Ibu lewat Li-Fi' });
    await jalankan(env, 'buat_acara', data);
    balasIbu = `Raka sudah menambahkan "${d.judul}" (${d.tanggal} ${d.jam_mulai}) ke kalendernya.`;
    balasPemilik = `"${d.judul}" masuk kalender. Ibu sudah dikabari.`;
  } else if (p.tindak === 'pengingat' && d) {
    const data = await rapikanData(env, 'buat_pengingat', { judul: d.judul.slice(0, 40), pesan: t.pesan, tanggal: d.tanggal, jam: d.jam_mulai, ulang: 'sekali' });
    await jalankan(env, 'buat_pengingat', data);
    balasIbu = `Raka sudah memasang pengingat "${d.judul}" (${d.tanggal} ${d.jam_mulai}).`;
    balasPemilik = `Pengingat "${d.judul}" dipasang. Ibu sudah dikabari.`;
  } else {
    balasIbu = `Raka sudah membaca pesan Ibu: "${t.pesan.slice(0, 120)}".`;
    balasPemilik = 'Ibu sudah dikabari kamu membaca pesannya.';
  }
  await env.DB.prepare('UPDATE titipan SET status = ?, ditindak = ? WHERE id = ?').bind(p.tindak === 'oke' ? 'diterima' : 'ditambahkan', Date.now(), t.id).run();
  await buatNotifikasi(env, env.ASAL || 'http://localhost:8787', { judul: 'Kabar dari Raka', pesan: balasIbu, tag: 'white_check_mark' }, 'ibu');
  return balasPemilik;
}

export async function buatNotifikasi(env, asal, data, peran = 'pemilik') {
  const panggil = (await bacaProfil(env).catch(() => ({}))).panggilan;
  const judul = pakaiPanggilan(String(data.judul || '').trim(), panggil).slice(0, 120);
  const pesan = pakaiPanggilan(String(data.pesan || '').trim(), panggil).slice(0, MAKS_PESAN);
  if (!judul && !pesan) return { galat: 'Notifikasi kosong.' };
  const klik = SKEMA_BUKA.test(String(data.klik || '')) ? String(data.klik).slice(0, 2000) : '';
  const tag = /^[a-z_]{1,40}$/.test(String(data.tag || '')) ? data.tag : 'bell';
  const prioritas = Math.min(5, Math.max(1, Number(data.prioritas) || 3));
  const tombol = rapikanTombol(env, data.tombol);
  const id = crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO notifikasi (id, judul, pesan, tag, klik, tombol, prioritas, dibuat, peran)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, judul || 'Li-Fi', pesan, tag, klik, JSON.stringify(tombol), prioritas, Date.now(), peran).run();

  // Notifikasi pemilik hanya ke HP pemilik, notifikasi ibu hanya ke HP ibu
  const { results: langganan } = await env.DB.prepare('SELECT * FROM langganan_push WHERE peran = ?').bind(peran).all();
  // Judul polos (iPhone sudah menulis "from Li-Fi"); hanya hal penting/darurat diberi ⚠️
  const isi = {
    id,
    judul: `${prioritas >= 4 ? '⚠️ ' : ''}${judul || 'Li-Fi'}`,
    pesan: pesan.length > 700 ? pesan.slice(0, 690) + '…' : pesan,
    tombol: tombol.filter((t) => t.jenis === 'lifi').map((t) => t.label.replace(/^[^\p{L}\p{N}]+/u, '').trim()).filter(Boolean),
  };
  let terkirim = 0;
  await Promise.all(langganan.map(async (lg) => {
    try {
      const status = await kirimPush(env, asal, lg, isi, prioritas >= 4 || data.mendesak === true);
      if (status >= 200 && status < 300) {
        terkirim++;
        await env.DB.prepare('UPDATE langganan_push SET terakhir_ok = ? WHERE endpoint = ?').bind(Date.now(), lg.endpoint).run();
      } else if (status === 404 || status === 410) {
        // langganan sudah mati (aplikasi dihapus / izin dicabut)
        await env.DB.prepare('DELETE FROM langganan_push WHERE endpoint = ?').bind(lg.endpoint).run();
      } else {
        console.error('push ditolak', status, new URL(lg.endpoint).host);
      }
    } catch (e) {
      console.error('push gagal', e && e.message);
    }
  }));
  await env.DB.prepare('UPDATE notifikasi SET terkirim = ? WHERE id = ?').bind(terkirim, id).run();
  return { ok: true, id, terkirim, perangkat: langganan.length };
}

// Notifikasi 24 jam terakhir, untuk diselipkan ke instruksi chat (supaya Li-Fi tahu konteksnya)
export async function notifikasiTerbaru(env) {
  try {
    const { results } = await env.DB.prepare(
      "SELECT judul, pesan, dibuat FROM notifikasi WHERE dibuat > ? AND peran = 'pemilik' ORDER BY dibuat DESC LIMIT 4",
    ).bind(Date.now() - 24 * 3600 * 1000).all();
    return results;
  } catch { return []; }
}

// ------------------------------------------------------------------ API
// Kunci untuk skrip GitHub Actions: HMAC dari LIFI_SESI_RAHASIA, jadi tidak perlu secret baru.
export async function apiNotifMasuk(req, env, url, json, alat) {
  if (!env.LIFI_SESI_RAHASIA) return json({ galat: 'Server belum siap.' }, 500);
  const kunci = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!(await alat.samaAman(kunci, await alat.hmac(env.LIFI_SESI_RAHASIA, 'lifi-push-kirim')))) {
    return json({ galat: 'Kunci salah.' }, 401);
  }
  const data = await req.json().catch(() => null);
  if (!data) return json({ galat: 'Format salah.' }, 400);
  const hasil = await buatNotifikasi(env, url.origin, data);
  return json(hasil, hasil.galat ? 400 : 200);
}

const JEDA_TES = 20000;
async function pesanTes(env, peran) {
  if (peran === 'ibu') return 'Notifikasi di HP Ibu sudah aktif. Kabar dan balasan dari Raka akan saya sampaikan lewat sini.';
  if (peran.startsWith('teman:')) {
    const a = await env.DB.prepare('SELECT nama, panggilan FROM akun_teman WHERE id = ?').bind(peran.slice(6)).first();
    return `Notifikasi di HP ${(a && (a.panggilan || a.nama)) || 'kamu'} sudah aktif. Pengingat jadwal dan ajakan akan saya sampaikan lewat sini.`;
  }
  return 'Notifikasi di perangkat ini sudah aktif. Pengingat, tagihan, dan perubahan jadwal akan saya sampaikan lewat sini.';
}

export async function apiNotif(req, env, url, json, peran = 'pemilik') {
  const p = url.pathname;
  const m = req.method;
  // Ibu dan teman hanya boleh mengatur langganan HP-nya sendiri
  if (peran !== 'pemilik' && !['/api/push/kunci', '/api/push/langganan', '/api/push/berhenti', '/api/push/tes', '/api/notif', '/api/notif/baca'].includes(p)) return null;

  if (p === '/api/push/kunci' && m === 'GET') return json({ kunci: (await kunciVapid(env)).publik });

  if (p === '/api/push/langganan' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    const endpoint = String(b.endpoint || '');
    const p256dh = String(b.keys && b.keys.p256dh || '');
    const auth = String(b.keys && b.keys.auth || '');
    if (!endpointSah(env, endpoint) || !/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,32}$/.test(auth)) {
      return json({ galat: 'Data langganan tidak sah.' }, 400);
    }
    await env.DB.prepare(`INSERT OR REPLACE INTO langganan_push (endpoint, p256dh, auth, perangkat, dibuat, peran)
      VALUES (?, ?, ?, ?, ?, ?)`).bind(endpoint, p256dh, auth, String(b.perangkat || '').slice(0, 60), Date.now(), peran).run();
    return json({ ok: true });
  }

  if (p === '/api/push/berhenti' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    await env.DB.prepare('DELETE FROM langganan_push WHERE endpoint = ? AND peran = ?').bind(String(b.endpoint || ''), peran).run();
    return json({ ok: true });
  }

  if (p === '/api/push/tes' && m === 'POST') {
    // Tiap akun menguji HP-nya sendiri; Ibu & teman diberi jeda supaya tombol tidak bisa ditekan beruntun
    if (peran !== 'pemilik') {
      const kunci = 'push:tes:' + peran;
      const lalu = Number((await env.DB.prepare('SELECT nilai FROM pengaturan WHERE kunci = ?').bind(kunci).first() || {}).nilai) || 0;
      if (Date.now() - lalu < JEDA_TES) return json({ galat: 'Tunggu sebentar sebelum mengirim tes lagi.' }, 429);
      await env.DB.prepare('INSERT OR REPLACE INTO pengaturan (kunci, nilai) VALUES (?, ?)').bind(kunci, String(Date.now())).run();
    }
    const hasil = await buatNotifikasi(env, url.origin, { judul: 'Tes notifikasi', pesan: await pesanTes(env, peran), tag: 'bell' }, peran);
    return json(hasil);
  }

  if (p === '/api/notif' && m === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT id, judul, pesan, tag, klik, tombol, dibuat, dibaca FROM notifikasi WHERE peran = ? ORDER BY dibuat DESC LIMIT 60',
    ).bind(peran).all();
    const belum = await env.DB.prepare('SELECT COUNT(*) AS n FROM notifikasi WHERE dibaca = 0 AND peran = ?').bind(peran).first();
    const lg = await env.DB.prepare('SELECT COUNT(*) AS n FROM langganan_push WHERE peran = ?').bind(peran).first();
    return json({
      belum: belum.n,
      langganan: lg.n,
      daftar: results.map((r) => ({
        id: r.id, judul: r.judul, pesan: r.pesan, emoji: emojiTag(r.tag), klik: r.klik, dibuat: r.dibuat, dibaca: !!r.dibaca,
        // URL tombol latar berisi kunci perantara: jangan dikirim ke browser
        tombol: JSON.parse(r.tombol || '[]').map((t) => ({ label: t.label, jenis: t.jenis === 'buka' ? 'buka' : 'lifi', url: t.jenis === 'buka' ? t.url : undefined, dipakai: !!t.dipakai })),
      })),
    });
  }

  // Notifikasi dibuka dari layar kunci: dicatat jamnya (bahan agent belajar jam notifikasi yang pas)
  const buka = p.match(/^\/api\/notif\/([a-f0-9-]{36})\/buka$/);
  if (buka && m === 'POST') {
    await env.DB.prepare('UPDATE notifikasi SET dibuka = COALESCE(dibuka, ?) WHERE id = ? AND peran = ?').bind(Date.now(), buka[1], peran).run();
    return json({ ok: true });
  }

  if (p === '/api/notif/baca' && m === 'POST') {
    await env.DB.prepare('UPDATE notifikasi SET dibaca = 1 WHERE dibaca = 0 AND peran = ?').bind(peran).run();
    return json({ ok: true });
  }

  const cocok = p.match(/^\/api\/notif\/([a-f0-9-]{36})\/tombol\/([0-2])$/);
  if (cocok && m === 'POST') {
    const n = await env.DB.prepare('SELECT tombol FROM notifikasi WHERE id = ?').bind(cocok[1]).first();
    if (!n) return json({ galat: 'Notifikasi tidak ditemukan.' }, 404);
    const daftar = JSON.parse(n.tombol || '[]');
    const t = daftar[Number(cocok[2])];
    if (!t || t.jenis !== 'lifi') return json({ galat: 'Tombol ini sudah tidak berlaku.' }, 400);
    if (t.dipakai) return json({ galat: 'Tombol ini sudah dipakai.' }, 409);
    // Tandai dulu (bersyarat) supaya ketukan ganda tidak menjalankan dua kali
    t.dipakai = true;
    const ubah = await env.DB.prepare('UPDATE notifikasi SET tombol = ? WHERE id = ? AND tombol = ?')
      .bind(JSON.stringify(daftar), cocok[1], n.tombol).run();
    if (!ubah.meta.changes) return json({ galat: 'Tombol ini sudah dipakai.' }, 409);
    try {
      // jam tiruan hanya untuk uji lokal (LIFI_UJI), seperti /api/agent/detak
      const kini = env.LIFI_UJI === '1' && Number(url.searchParams.get('kini')) || Date.now();
      const pesan = await jalankanPerintah(env, t.perintah, kini);
      await env.DB.prepare("DELETE FROM cache_konteks WHERE kunci LIKE 'notion:%' OR kunci = 'dasbor2'").run().catch(() => {});
      return json({ ok: true, pesan });
    } catch (e) {
      t.dipakai = false; // gagal: tombol boleh dicoba lagi
      await env.DB.prepare('UPDATE notifikasi SET tombol = ? WHERE id = ?').bind(JSON.stringify(daftar), cocok[1]).run();
      return json({ galat: e.message || 'Gagal menjalankan tombol.' }, 502);
    }
  }
  return null;
}
