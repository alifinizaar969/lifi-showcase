// Google Calendar lewat service account (sama dengan yang dipakai Li-Fi di GitHub Actions).

const API = 'https://www.googleapis.com/calendar/v3';

export function kalenderSiap(env) {
  return !!(env.GOOGLE_SA_JSON && idKalender(env));
}

export function idKalender(env) {
  if (env.GCAL_ID && env.GCAL_ID.trim()) return env.GCAL_ID.trim();
  const m = String(env.GCAL_ICS_URL || '').match(/\/ical\/([^/]+)\//);
  return m ? decodeURIComponent(m[1]) : '';
}

let tokenSimpan = null;

async function token(env) {
  if (tokenSimpan && tokenSimpan.habis > Date.now() + 60000) return tokenSimpan.nilai;
  const info = JSON.parse(env.GOOGLE_SA_JSON);
  const kini = Math.floor(Date.now() / 1000);
  const aud = info.token_uri || 'https://oauth2.googleapis.com/token';
  const b64 = (obj) => btoa(typeof obj === 'string' ? obj : JSON.stringify(obj)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const kepala = b64({ alg: 'RS256', typ: 'JWT' });
  const isi = b64({ iss: info.client_email, scope: 'https://www.googleapis.com/auth/calendar.events', aud, iat: kini, exp: kini + 3600 });
  const pem = info.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const kunci = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const tanda = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kunci, new TextEncoder().encode(`${kepala}.${isi}`)));
  const jwt = `${kepala}.${isi}.${b64(String.fromCharCode(...tanda))}`;
  const res = await fetch(aud, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  if (!res.ok) throw new Error('Google token HTTP ' + res.status);
  const data = await res.json();
  tokenSimpan = { nilai: data.access_token, habis: Date.now() + (data.expires_in || 3600) * 1000 };
  return tokenSimpan.nilai;
}

async function gcal(env, method, path, body) {
  const base = (env.GCAL_BASE || API).replace(/\/$/, '');
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: 'Bearer ' + (await token(env)), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Google Calendar HTTP ${res.status}`);
  return res.status === 204 ? {} : res.json();
}

// Acara pada satu tanggal (YYYY-MM-DD, WIB)
export async function acaraTanggal(env, tanggal) {
  const cal = encodeURIComponent(idKalender(env));
  const q = new URLSearchParams({
    timeMin: `${tanggal}T00:00:00+07:00`,
    timeMax: `${tanggal}T23:59:59+07:00`,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '50',
  });
  const data = await gcal(env, 'GET', `/calendars/${cal}/events?${q}`);
  return (data.items || []).filter((e) => e.status !== 'cancelled').map((e) => ({
    id: e.id,
    judul: e.summary || '(tanpa judul)',
    mulai: e.start && (e.start.dateTime || e.start.date),
    selesai: e.end && (e.end.dateTime || e.end.date),
    lokasi: e.location || '',
  }));
}

// Semua acara dalam rentang (dipakai agent: 10 hari dalam 1–2 panggilan, bukan satu panggilan per hari)
export async function acaraRentang(env, dariTgl, sampaiTgl) {
  const cal = encodeURIComponent(idKalender(env));
  const hasil = [];
  let halaman;
  for (let i = 0; i < 4; i++) {
    const q = new URLSearchParams({ timeMin: `${dariTgl}T00:00:00+07:00`, timeMax: `${sampaiTgl}T23:59:59+07:00`, singleEvents: 'true',
      orderBy: 'startTime', maxResults: '250', ...(halaman ? { pageToken: halaman } : {}) });
    const data = await gcal(env, 'GET', `/calendars/${cal}/events?${q}`);
    hasil.push(...(data.items || []).filter((e) => e.status !== 'cancelled'));
    halaman = data.nextPageToken;
    if (!halaman) break;
  }
  return hasil.map((e) => ({ id: e.id, judul: e.summary || '(tanpa judul)', mulai: e.start && (e.start.dateTime || e.start.date),
    selesai: e.end && (e.end.dateTime || e.end.date), lokasi: e.location || '' }));
}

export async function buatAcara(env, a) {
  const cal = encodeURIComponent(idKalender(env));
  const e = await gcal(env, 'POST', `/calendars/${cal}/events`, {
    summary: a.judul,
    location: a.lokasi || '',
    description: (a.catatan ? a.catatan + '\n\n' : '') + 'Dibuat oleh Li-Fi.',
    start: { dateTime: `${a.tanggal}T${a.jam_mulai}:00+07:00`, timeZone: 'Asia/Jakarta' },
    end: { dateTime: `${a.tanggal}T${a.jam_selesai}:00+07:00`, timeZone: 'Asia/Jakarta' },
  });
  return e.id;
}

// Satu acara (untuk diubah). Acara berulang: id kejadian tunggal dari lihat_jadwal, jadi hanya kejadian itu yang berubah.
export async function ambilAcara(env, id) {
  const cal = encodeURIComponent(idKalender(env));
  return gcal(env, 'GET', `/calendars/${cal}/events/${encodeURIComponent(id)}`);
}

export async function ubahAcaraKalender(env, id, patch) {
  const cal = encodeURIComponent(idKalender(env));
  return gcal(env, 'PATCH', `/calendars/${cal}/events/${encodeURIComponent(id)}`, patch);
}

// Menghapus acara pengguna: hanya lewat struk hapus_acara (KONFIRMASI), bisa dibatalkan ≤10 menit
export async function hapusAcaraKalender(env, id) {
  const cal = encodeURIComponent(idKalender(env));
  await gcal(env, 'DELETE', `/calendars/${cal}/events/${encodeURIComponent(id)}`);
}

// Hanya untuk membatalkan acara yang baru saja dibuat Li-Fi sendiri
export async function hapusAcaraBuatanLifi(env, id) {
  const cal = encodeURIComponent(idKalender(env));
  await gcal(env, 'DELETE', `/calendars/${cal}/events/${encodeURIComponent(id)}`);
}
