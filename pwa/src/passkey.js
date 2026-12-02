// Li-Fi — passkey (WebAuthn): daftar & masuk dengan Face ID. Hanya ES256 (P-256), attestation "none".
// Tanpa library: pembaca CBOR kecil + verifikasi tanda tangan dengan WebCrypto.

const enc = new TextEncoder();
const UMUR_TANTANGAN = 5 * 60 * 1000;
const ID_PENGGUNA = 'bGlmaS1hbGlmaW5pemFhcg'; // base64url("lifi-raka"), satu pengguna

// ------------------------------------------------------------------ util
const b64u = (buf) => {
  const a = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const dariB64u = (s) => {
  s = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  s += '='.repeat((4 - (s.length % 4)) % 4);
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};
const sha256 = async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));
const sama = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const gabung = (a, b) => { const c = new Uint8Array(a.length + b.length); c.set(a); c.set(b, a.length); return c; };

// ------------------------------------------------------------------ CBOR (cukup untuk WebAuthn)
function bacaCbor(buf, pos = 0) {
  const awal = buf[pos++];
  const mayor = awal >> 5;
  let info = awal & 31;
  let n = info;
  if (info === 24) n = buf[pos++];
  else if (info === 25) { n = (buf[pos] << 8) | buf[pos + 1]; pos += 2; }
  else if (info === 26) { n = ((buf[pos] << 24) >>> 0) + (buf[pos + 1] << 16) + (buf[pos + 2] << 8) + buf[pos + 3]; pos += 4; }
  else if (info === 27) {
    let v = 0;
    for (let i = 0; i < 8; i++) v = v * 256 + buf[pos + i];
    n = v; pos += 8;
  } else if (info > 27) throw new Error('CBOR tidak didukung');
  if (mayor === 0) return [n, pos];
  if (mayor === 1) return [-1 - n, pos];
  if (mayor === 2) return [buf.slice(pos, pos + n), pos + n];
  if (mayor === 3) return [new TextDecoder().decode(buf.slice(pos, pos + n)), pos + n];
  if (mayor === 4) {
    const arr = [];
    for (let i = 0; i < n; i++) { const [v, p] = bacaCbor(buf, pos); arr.push(v); pos = p; }
    return [arr, pos];
  }
  if (mayor === 5) {
    const obj = new Map();
    for (let i = 0; i < n; i++) {
      const [k, p1] = bacaCbor(buf, pos);
      const [v, p2] = bacaCbor(buf, p1);
      obj.set(k, v); pos = p2;
    }
    return [obj, pos];
  }
  if (mayor === 7) {
    if (info === 20) return [false, pos];
    if (info === 21) return [true, pos];
    if (info === 22) return [null, pos];
  }
  throw new Error('CBOR tidak didukung');
}

// ------------------------------------------------------------------ tantangan
async function buatTantangan(env, jenis) {
  const t = b64u(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare('DELETE FROM tantangan_passkey WHERE dibuat < ?').bind(Date.now() - UMUR_TANTANGAN).run();
  await env.DB.prepare('INSERT INTO tantangan_passkey (tantangan, jenis, dibuat) VALUES (?, ?, ?)').bind(t, jenis, Date.now()).run();
  return t;
}

// Sekali pakai: hapus bersyarat, hanya berhasil kalau masih ada, jenisnya cocok, dan belum kedaluwarsa
async function pakaiTantangan(env, t, jenis) {
  const r = await env.DB.prepare('DELETE FROM tantangan_passkey WHERE tantangan = ? AND jenis = ? AND dibuat > ?')
    .bind(String(t || ''), jenis, Date.now() - UMUR_TANTANGAN).run();
  return r.meta.changes === 1;
}

// clientDataJSON: jenis, tantangan, dan asal halaman harus cocok
async function cekClientData(env, cdjB64, jenisWebauthn, jenisTantangan, asal) {
  const raw = dariB64u(cdjB64);
  let cd;
  try { cd = JSON.parse(new TextDecoder().decode(raw)); } catch { throw new Error('Data passkey rusak.'); }
  if (cd.type !== jenisWebauthn) throw new Error('Jenis permintaan passkey salah.');
  if (cd.origin !== asal) throw new Error('Asal halaman tidak cocok.');
  if (!(await pakaiTantangan(env, cd.challenge, jenisTantangan))) throw new Error('Tantangan kedaluwarsa atau sudah dipakai. Coba lagi.');
  return raw;
}

// authenticatorData: hash RP ID, bendera UP (hadir) + UV (Face ID/kode), penghitung
async function cekAuthData(ad, rpId) {
  if (ad.length < 37) throw new Error('Data autentikator terlalu pendek.');
  if (!sama(ad.slice(0, 32), await sha256(enc.encode(rpId)))) throw new Error('Passkey bukan untuk Li-Fi.');
  const bendera = ad[32];
  if (!(bendera & 0x01) || !(bendera & 0x04)) throw new Error('Verifikasi Face ID diperlukan.');
  const penghitung = ((ad[33] << 24) >>> 0) + (ad[34] << 16) + (ad[35] << 8) + ad[36];
  return { bendera, penghitung };
}

// Tanda tangan WebAuthn ES256 berformat DER -> r||s 64 byte untuk WebCrypto
function derKeRaw(der) {
  if (der[0] !== 0x30) throw new Error('Tanda tangan tidak valid.');
  let p = 2;
  const ambil = () => {
    if (der[p] !== 0x02) throw new Error('Tanda tangan tidak valid.');
    const len = der[p + 1];
    let v = der.slice(p + 2, p + 2 + len);
    p += 2 + len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = ambil();
  const s = ambil();
  return gabung(r, s);
}

// ------------------------------------------------------------------ API
// Tanpa sesi: cek apakah ada passkey, mulai & selesaikan masuk
export async function apiPasskeyPublik(req, env, url, json, buatSesi) {
  const p = url.pathname;
  const m = req.method;
  const rpId = url.hostname;

  if (p === '/api/passkey/ada' && m === 'GET') {
    const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM passkey').first();
    return json({ ada: r.n > 0 });
  }
  if (p === '/api/passkey/masuk/mulai' && m === 'POST') {
    return json({ challenge: await buatTantangan(env, 'masuk'), rpId, userVerification: 'required', timeout: 60000 });
  }
  if (p === '/api/passkey/masuk/selesai' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    try {
      const cdj = await cekClientData(env, b.clientDataJSON, 'webauthn.get', 'masuk', url.origin);
      const pk = await env.DB.prepare('SELECT * FROM passkey WHERE id = ?').bind(String(b.id || '')).first();
      if (!pk) throw new Error('Passkey ini tidak terdaftar (mungkin sudah dihapus).');
      const ad = dariB64u(b.authenticatorData);
      const { penghitung } = await cekAuthData(ad, rpId);
      const kunci = await crypto.subtle.importKey('raw', dariB64u(pk.kunci_publik), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      const data = gabung(ad, await sha256(cdj));
      const sah = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kunci, derKeRaw(dariB64u(b.signature)), data);
      if (!sah) throw new Error('Tanda tangan passkey tidak sah.');
      // Penghitung (kalau dipakai autentikator) harus naik; passkey iCloud selalu 0
      if ((penghitung || pk.penghitung) && penghitung <= pk.penghitung) throw new Error('Passkey terdeteksi digandakan.');
      await env.DB.prepare('UPDATE passkey SET penghitung = ?, dipakai = ? WHERE id = ?').bind(penghitung, Date.now(), pk.id).run();
      return buatSesi();
    } catch (e) {
      await new Promise((r) => setTimeout(r, 800)); // perlambat percobaan
      return json({ galat: e.message || 'Passkey gagal.' }, 401);
    }
  }
  return null;
}

// Butuh sesi: daftar, lihat, hapus
export async function apiPasskey(req, env, url, json) {
  const p = url.pathname;
  const m = req.method;
  const rpId = url.hostname;

  if (p === '/api/passkey' && m === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, nama, dibuat, dipakai FROM passkey ORDER BY dibuat').all();
    return json({ daftar: results });
  }
  if (p === '/api/passkey/daftar/mulai' && m === 'POST') {
    const { results } = await env.DB.prepare('SELECT id FROM passkey').all();
    return json({
      challenge: await buatTantangan(env, 'daftar'),
      rp: { id: rpId, name: 'Li-Fi' },
      user: { id: ID_PENGGUNA, name: 'raka', displayName: 'raka' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
      attestation: 'none',
      timeout: 60000,
      excludeCredentials: results.map((r) => ({ type: 'public-key', id: r.id })),
    });
  }
  if (p === '/api/passkey/daftar/selesai' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    try {
      await cekClientData(env, b.clientDataJSON, 'webauthn.create', 'daftar', url.origin);
      const [att] = bacaCbor(dariB64u(b.attestationObject));
      const ad = att instanceof Map ? att.get('authData') : null;
      if (!(ad instanceof Uint8Array)) throw new Error('Data pendaftaran rusak.');
      const { bendera, penghitung } = await cekAuthData(ad, rpId);
      if (!(bendera & 0x40)) throw new Error('Passkey tidak menyertakan kunci.');
      const panjangId = (ad[53] << 8) | ad[54];
      const credId = ad.slice(55, 55 + panjangId);
      if (b64u(credId) !== String(b.id || '')) throw new Error('ID passkey tidak cocok.');
      const [cose] = bacaCbor(ad, 55 + panjangId);
      if (!(cose instanceof Map) || cose.get(1) !== 2 || cose.get(3) !== -7 || cose.get(-1) !== 1) {
        throw new Error('Jenis kunci passkey tidak didukung (butuh ES256).');
      }
      const x = cose.get(-2);
      const y = cose.get(-3);
      if (!(x instanceof Uint8Array) || !(y instanceof Uint8Array) || x.length !== 32 || y.length !== 32) throw new Error('Kunci passkey rusak.');
      const titik = new Uint8Array(65);
      titik[0] = 4; titik.set(x, 1); titik.set(y, 33);
      await crypto.subtle.importKey('raw', titik, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); // pastikan titik sah
      const nama = String(b.nama || 'Passkey').trim().slice(0, 40) || 'Passkey';
      await env.DB.prepare('INSERT INTO passkey (id, kunci_publik, penghitung, nama, dibuat) VALUES (?, ?, ?, ?, ?)')
        .bind(b64u(credId), b64u(titik), penghitung, nama, Date.now()).run();
      return json({ ok: true });
    } catch (e) {
      return json({ galat: e.message || 'Pendaftaran passkey gagal.' }, 400);
    }
  }
  const hapus = p.match(/^\/api\/passkey\/([A-Za-z0-9_-]{8,700})$/);
  if (hapus && m === 'DELETE') {
    await env.DB.prepare('DELETE FROM passkey WHERE id = ?').bind(hapus[1]).run();
    return json({ ok: true });
  }
  return null;
}
