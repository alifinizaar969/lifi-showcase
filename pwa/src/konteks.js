import { modePrivasi } from './ai.js';
import { fetchNotion } from './jaringan.js';

// Konteks pribadi dari Notion (sama dengan yang dipakai Li-Fi di GitHub Actions).
// Disimpan sementara di D1 selama 10 menit supaya chat tetap cepat.

import { DB_TUGAS, DB_TAGIHAN, DB_TRANSAKSI, PAGE_PROFIL, PAGE_KONTEKS } from './notion_id.js';
const UMUR_CACHE = 10 * 60 * 1000;

export async function ambilKonteks(env) {
  const kunci = 'notion:' + String(env.PRIVASI || 'ketat');
  try {
    const c = await env.DB.prepare('SELECT isi, waktu FROM cache_konteks WHERE kunci = ?').bind(kunci).first();
    if (c && Date.now() - c.waktu < UMUR_CACHE) return JSON.parse(c.isi);
  } catch (e) { console.warn('cache konteks', e.message); }

  const konteks = await susunKonteks(env);
  try {
    await env.DB.prepare('INSERT OR REPLACE INTO cache_konteks (kunci, isi, waktu) VALUES (?, ?, ?)')
      .bind(kunci, JSON.stringify(konteks), Date.now()).run();
  } catch (e) { console.warn('simpan cache', e.message); }
  return konteks;
}

async function susunKonteks(env) {
  if (!env.NOTION_TOKEN) return { catatan: 'Data Notion belum tersambung.' };
  const mode = modePrivasi(env);
  const ketat = mode === 'ketat'; // sembunyikan nominal uang & nama tagihan
  const tanpaIdentitas = mode !== 'off'; // sembunyikan bagian Identitas di Profil Saya
  const hariIni = tanggalWib(0);
  const gagal = [];
  const aman = async (nama, fn, cadangan) => {
    try { return await fn(); } catch (e) { gagal.push(nama); console.warn('[konteks]', nama, e.message); return cadangan; }
  };

  const [profil, konteksPribadi, tugas, tagihan, transaksi] = await Promise.all([
    aman('profil', () => ambilProfil(env, tanpaIdentitas), ''),
    ketat ? '' : aman('konteks pribadi', () => ambilProfil(env, false, PAGE_KONTEKS), ''),
    aman('tugas', () => ambilTugas(env, hariIni), []),
    aman('tagihan', () => ambilTagihan(env, hariIni), []),
    aman('pengeluaran', () => ambilPengeluaran(env, tanggalWib(-14), hariIni), []),
  ]);

  const keluarHariIni = transaksi.filter((t) => t.tanggal === hariIni);
  const totalHari = keluarHariIni.reduce((a, t) => a + t.jumlah, 0);
  const rata = transaksi.filter((t) => t.tanggal !== hariIni).reduce((a, t) => a + t.jumlah, 0) / 14;
  let statusUang = 'normal';
  if (!keluarHariIni.length) statusUang = 'belum ada pengeluaran tercatat';
  else if (rata && totalHari > rata * 1.5) statusUang = 'lebih tinggi dari biasanya';
  else if (rata && totalHari < rata * 0.6) statusUang = 'lebih hemat dari biasanya';

  const konteks = {
    profil,
    ...(konteksPribadi ? { konteks_pribadi: konteksPribadi } : {}),
    tugas_belum_selesai: tugas.slice(0, 10).map((t) => ({
      id: t.id, tugas: t.nama, kategori: t.kategori, matkul: t.matkul, status: t.status, deadline: kapan(t.sisa), tanggal_deadline: t.deadline,
    })),
    keuangan_hari_ini: ketat
      ? { status_pengeluaran: statusUang }
      : { total: totalHari, rata_rata_harian: Math.round(rata), status_pengeluaran: statusUang },
    tagihan_belum_lunas: ketat
      ? { jumlah_tagihan: tagihan.length, ada_yang_hari_ini_atau_telat: tagihan.some((t) => t.sisa <= 0) }
      : tagihan.map((t) => ({ id: t.id, nama: t.nama, jumlah: t.jumlah, kapan: kapan(t.sisa), jatuh_tempo: t.jatuh_tempo })),
  };
  if (gagal.length) konteks.catatan = 'Sebagian data tidak terbaca: ' + gagal.join(', ');
  return konteks;
}

// ------------------------------------------------------------------ Notion
async function notion(env, method, path, body) {
  const base = (env.NOTION_BASE || 'https://api.notion.com').replace(/\/$/, '');
  const res = await fetchNotion(`${base}/v1${path}`, {
    method,
    headers: {
      Authorization: 'Bearer ' + env.NOTION_TOKEN,
      'Notion-Version': '2022-06-28',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Notion HTTP ${res.status}`);
  return res.json();
}

async function queryDb(env, id, filter, sorts) {
  const hasil = [];
  let cursor;
  for (let i = 0; i < 5; i++) {
    const body = { page_size: 100 };
    if (filter) body.filter = filter;
    if (sorts) body.sorts = sorts;
    if (cursor) body.start_cursor = cursor;
    const data = await notion(env, 'POST', `/databases/${id}/query`, body);
    hasil.push(...data.results);
    if (!data.has_more) break;
    cursor = data.next_cursor;
  }
  return hasil;
}

async function anakBlok(env, id) {
  const hasil = [];
  let cursor;
  for (let i = 0; i < 5; i++) {
    const q = '?page_size=100' + (cursor ? `&start_cursor=${cursor}` : '');
    const data = await notion(env, 'GET', `/blocks/${id}/children${q}`);
    hasil.push(...data.results);
    if (!data.has_more) break;
    cursor = data.next_cursor;
  }
  return hasil;
}

function teks(prop) {
  if (!prop) return '';
  const t = prop.type;
  // Shortcut lama (Back Tap Catat Uang) mengawali nama dengan karakter tak terlihat ㅤ (U+3164)
  if (t === 'title' || t === 'rich_text') return prop[t].map((x) => x.plain_text).join('').replace(/^[\s\u3164]+|[\s\u3164]+$/g, '');
  if (t === 'select') return prop.select ? prop.select.name : '';
  if (t === 'status') return prop.status ? prop.status.name : '';
  if (t === 'number') return prop.number;
  if (t === 'checkbox') return prop.checkbox;
  if (t === 'date') return prop.date ? prop.date.start : '';
  return '';
}

function teksBlok(b) {
  const isi = b[b.type] || {};
  return (isi.rich_text || []).map((x) => x.plain_text).join('').trim();
}

async function ambilProfil(env, ketat, halaman = PAGE_PROFIL) {
  const baris = [];
  let bagian = '';
  for (const b of await anakBlok(env, halaman)) {
    const t = teksBlok(b);
    if (b.type.startsWith('heading')) {
      bagian = t;
      if (!(ketat && bagian.toLowerCase().startsWith('identitas'))) baris.push(`## ${t}`);
      continue;
    }
    if (ketat && bagian.toLowerCase().startsWith('identitas')) continue;
    if (t) baris.push(`- ${t}`);
  }
  return baris.join('\n');
}

async function ambilTugas(env, hariIni) {
  const data = await queryDb(env, DB_TUGAS, { property: 'Status', select: { does_not_equal: 'Selesai' } });
  return data.map((p) => {
    const pr = p.properties;
    const dl = String(teks(pr.Deadline) || '').slice(0, 10);
    return {
      id: p.id.replace(/-/g, ''),
      deadline: dl || null,
      nama: teks(pr['Nama Tugas']),
      kategori: teks(pr.Kategori),
      matkul: teks(pr['Mata Kuliah']),
      status: teks(pr.Status),
      sisa: dl ? selisihHari(hariIni, dl) : null,
    };
  }).sort((a, b) => (a.sisa ?? 999) - (b.sisa ?? 999));
}

async function ambilTagihan(env, hariIni) {
  const data = await queryDb(env, DB_TAGIHAN, {
    and: [
      { property: 'Lunas', checkbox: { equals: false } },
      { property: 'Jatuh Tempo', date: { on_or_before: tanggalWib(45) } },
    ],
  }, [{ property: 'Jatuh Tempo', direction: 'ascending' }]);
  return data.map((p) => {
    const pr = p.properties;
    const jt = String(teks(pr['Jatuh Tempo']) || '').slice(0, 10);
    return { id: p.id.replace(/-/g, ''), nama: teks(pr['Nama Tagihan']), jumlah: teks(pr.Jumlah) || 0, jatuh_tempo: jt, sisa: jt ? selisihHari(hariIni, jt) : 0 };
  });
}

async function ambilPengeluaran(env, dari, sampai) {
  const data = await queryDb(env, DB_TRANSAKSI, {
    and: [
      { property: 'Jenis Transaksi', select: { equals: 'Pengeluaran' } },
      { property: 'Date', date: { on_or_after: dari } },
      { property: 'Date', date: { on_or_before: sampai } },
    ],
  });
  return data.map((p) => ({
    tanggal: String(teks(p.properties.Date) || '').slice(0, 10),
    jumlah: Number(teks(p.properties.Jumlah)) || 0,
  }));
}

// ------------------------------------------------------------------ tanggal (WIB)
function tanggalWib(geserHari) {
  return new Date(Date.now() + 7 * 3600 * 1000 + geserHari * 86400 * 1000).toISOString().slice(0, 10);
}

function selisihHari(dari, ke) {
  return Math.round((Date.parse(ke + 'T00:00:00Z') - Date.parse(dari + 'T00:00:00Z')) / 86400000);
}

function kapan(sisa) {
  if (sisa === null || sisa === undefined) return 'tanpa deadline';
  if (sisa < 0) return `telat ${-sisa} hari`;
  if (sisa === 0) return 'hari ini';
  if (sisa === 1) return 'besok';
  return `${sisa} hari lagi`;
}

// Lokasi terakhir dari Shortcut "Lapor Lokasi" (disimpan skrip Python di memori/status.json di GitHub). Cache 5 menit.
export async function lokasiTerakhir(env) {
  if (!env.LIFI_GITHUB_TOKEN) return null;
  try {
    const c = await env.DB.prepare("SELECT isi, waktu FROM cache_konteks WHERE kunci = 'lokasi'").first();
    if (c && Date.now() - c.waktu < 60 * 1000) return JSON.parse(c.isi); // 1 menit: kiriman Shortcut cepat terbaca
  } catch { /* lanjut ambil */ }
  try {
    const base = (env.GITHUB_API_BASE || 'https://api.github.com').replace(/\/$/, '');
    const repo = env.GITHUB_REPO || '';
    const res = await fetch(`${base}/repos/${repo}/contents/memori/status.json`, {
      headers: { Authorization: 'Bearer ' + env.LIFI_GITHUB_TOKEN, Accept: 'application/vnd.github.raw+json', 'User-Agent': 'lifi-pwa' },
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const st = await res.json();
    const l = st.lokasi || {};
    const hasil = {
      sumber: 'Shortcut iPhone, hanya saat keluar/masuk pondok (Pesantren) dan kampus; bukan pelacakan real-time',
      kejadian_terakhir: l.tempat ? `${l.arah === 'tiba' ? 'tiba di' : l.arah === 'pergi' ? 'keluar dari' : l.arah} ${l.tempat}` : 'belum ada',
      waktu: l.waktu || null,
      // data mentah untuk Kabar Ibu (label posisi & riwayat dirangkai di ibu.js)
      tempat: l.tempat || null,
      arah: l.arah || null,
      riwayat: (st.lokasi_riwayat || (l.tempat ? [l] : [])).slice(-3).reverse(),
      mode: st.mode === 'wanasari' ? 'Wanasari (sedang di rumah Wanasari)' : 'Jogja',
      langkah_hari_ini: st.iphone && st.iphone.tanggal === new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10) && st.iphone.langkah != null
        ? { langkah: st.iphone.langkah, sampai_data_terakhir: 'langkah sampai jam kiriman terakhir' } : null,
    };
    // Kiriman Shortcut "Kirim Data iPhone": hanya untuk konteks pemilik (Ibu hanya memakai langkah_hari_ini)
    const ip = st.iphone || {};
    const kemarin = new Date(Date.now() + 7 * 3600 * 1000 - 86400000).toISOString().slice(0, 10);
    hasil.data_iphone = ip.tanggal ? {
      diterima: ip.waktu || ip.tanggal,
      langkah_hari_ini: hasil.langkah_hari_ini ? ip.langkah : null,
      langkah_kemarin: (st.langkah_riwayat || {})[kemarin] ?? null,
      artis_baru_diputar: (ip.artis || []).slice(0, 15),
    } : null;
    await env.DB.prepare("INSERT OR REPLACE INTO cache_konteks (kunci, isi, waktu) VALUES ('lokasi', ?, ?)")
      .bind(JSON.stringify(hasil), Date.now()).run().catch(() => {});
    return hasil;
  } catch (e) {
    console.warn('[lokasi]', e.message);
    return null;
  }
}
