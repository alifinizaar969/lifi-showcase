// Pengaman panggilan keluar.

// Notion sesekali menolak karena sibuk (429) atau galat server (5xx): coba ulang sekali setelah jeda singkat.
export async function fetchNotion(url, opsi) {
  const res = await fetch(url, opsi);
  if (res.status !== 429 && res.status < 500) return res;
  const tunggu = Math.min(2000, (Number(res.headers.get('retry-after')) || 0.7) * 1000);
  await new Promise((r) => setTimeout(r, tunggu));
  return fetch(url, opsi);
}

// Panggilan AI: gagal bila server tidak menjawab dalam `msSambung` (header belum datang) atau total melewati `msTotal`,
// supaya chat tidak menggantung tanpa akhir (pernah 4 menit saat Gemini kena kuota).
export const BATAS_SAMBUNG = 45000;
export const BATAS_TOTAL = 150000;
let batasUji = 0; // diisi dari env.BATAS_AI_MS (uji lokal saja), lihat setelBatasAI
export async function fetchAI(url, opsi, msSambung = batasUji || BATAS_SAMBUNG, msTotal = BATAS_TOTAL) {
  const c = new AbortController();
  const tSambung = setTimeout(() => c.abort(new Error('waktu tunggu habis')), msSambung);
  setTimeout(() => c.abort(new Error('waktu tunggu habis')), msTotal);
  try {
    return await fetch(url, { ...opsi, signal: c.signal });
  } catch (e) {
    if (c.signal.aborted) throw new Error(`Server AI tidak menjawab dalam ${Math.round(msSambung / 1000)} detik. Coba kirim ulang sebentar lagi.`);
    throw e;
  } finally {
    clearTimeout(tSambung);
  }
}

// BATAS_AI_MS hanya untuk uji lokal (mis. 3000) supaya kasus "AI menggantung" cepat teruji
export function setelBatasAI(env) { batasUji = Number(env && env.BATAS_AI_MS) || 0; }
