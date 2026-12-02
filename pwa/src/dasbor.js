import { kalenderSiap, acaraTanggal } from './google.js';
import { PILIHAN } from './aksi.js';
import { fetchNotion } from './jaringan.js';

// Dasbor (tahap 4): data keuangan, tagihan, tugas, dan sholat dari Notion & Kalender Ibadah.
// Angka uang hanya dikirim lewat /api/dasbor/uang (saat struk diketuk), tidak lewat /api/dasbor.

import { DB_TUGAS, DB_TAGIHAN, DB_TRANSAKSI, DB_BUDGETING, DS_ACCOUNTS, DB_KEBIASAAN } from './notion_id.js';
const IBADAH_ICS = ''; // isi env IBADAH_ICS dengan URL .ics waktu sholat
const UMUR_DATA = 2 * 60 * 1000; // data Notion dasbor disimpan 2 menit
const UMUR_SHOLAT = 6 * 3600 * 1000;
const UMUR_KULIAH = 10 * 60 * 1000; // jadwal kuliah dari Google Calendar disimpan 10 menit

export async function apiDasbor(req, env, url, json) {
  if (req.method !== 'GET') return null;
  if (url.pathname === '/api/dasbor') {
    const d = await dataDasbor(env, url.searchParams.has('segar'));
    const [sholat, kuliah, sholatHari, acaraHari] = await Promise.all([
      sholatBerikutnya(env).catch(() => null),
      jadwalKuliah(env, url.searchParams.has('segar')).catch((e) => { console.warn('[dasbor] kuliah', e && e.message); return { siap: true, galat: true }; }),
      waktuIbadahHariIni(env).then((h) => Object.entries(h.sholat).map(([nama, jam]) => ({ nama, jam }))).catch(() => []),
      acaraLain(env).catch(() => []),
    ]);
    return json({
      status_uang: d.uang.status,
      ada_batas: d.uang.batas_harian > 0,
      tagihan: d.tagihan.map((t) => ({ nama: t.nama, jatuh_tempo: t.jatuh_tempo, sisa: t.sisa })),
      ada_saldo: !d.saldo_galat,
      tugas: d.tugas,
      sholat,
      sholat_hari: sholatHari,
      acara_hari: acaraHari,
      kuliah,
      catatan: d.catatan,
    });
  }
  if (url.pathname === '/api/dasbor/uang') {
    const d = await dataDasbor(env, false);
    return json(d.uang);
  }
  if (url.pathname === '/api/dasbor/tagihan') {
    const d = await dataDasbor(env, false);
    return json({ tagihan: d.tagihan.map((t) => ({ nama: t.nama, jumlah: t.jumlah })) });
  }
  if (url.pathname === '/api/dasbor/saldo') {
    const d = await dataDasbor(env, false);
    if (d.saldo_galat) return json({ galat: d.saldo_galat }, 502);
    return json(d.saldo);
  }
  return null;
}

// ------------------------------------------------------------------ data Notion (dengan cache singkat)
export async function dataDasbor(env, paksa) {
  if (!paksa) {
    const c = await env.DB.prepare("SELECT isi, waktu FROM cache_konteks WHERE kunci = 'dasbor2'").first().catch(() => null);
    if (c && Date.now() - c.waktu < UMUR_DATA) return JSON.parse(c.isi);
  }
  const d = await hitungDasbor(env);
  await env.DB.prepare("INSERT OR REPLACE INTO cache_konteks (kunci, isi, waktu) VALUES ('dasbor2', ?, ?)")
    .bind(JSON.stringify(d), Date.now()).run().catch(() => {});
  return d;
}

async function hitungDasbor(env) {
  const hariIni = tanggalWib(0);
  const [th, bl] = hariIni.split('-').map(Number);
  const awalBulan = `${hariIni.slice(0, 7)}-01`;
  const hariDalamBulan = new Date(Date.UTC(th, bl, 0)).getUTCDate();
  const tujuhLalu = tanggalWib(-6);
  const dari = tujuhLalu < awalBulan ? tujuhLalu : awalBulan;
  const gagal = [];
  const aman = async (nama, fn, cadangan) => {
    try { return await fn(); } catch (e) { gagal.push(nama); console.warn('[dasbor]', nama, e.message); return cadangan; }
  };

  let saldoGalat = '';
  const [akun, budget, transaksi, tagihan, tugas] = await Promise.all([
    ambilAkun(env).catch((e) => {
      saldoGalat = /HTTP (403|404)/.test(e.message)
        ? 'Li-Fi belum diberi akses ke database Accounts di Notion.'
        : 'Saldo tidak terbaca dari Notion.';
      console.warn('[dasbor] akun', e.message);
      return [];
    }),
    aman('anggaran', () => queryDb(env, DB_BUDGETING), []),
    aman('pengeluaran', () => queryDb(env, DB_TRANSAKSI, {
      and: [
        { property: 'Jenis Transaksi', select: { equals: 'Pengeluaran' } },
        { property: 'Date', date: { on_or_after: dari } },
        { property: 'Date', date: { on_or_before: hariIni } },
      ],
    }), []),
    aman('tagihan', () => queryDb(env, DB_TAGIHAN, {
      and: [
        { property: 'Lunas', checkbox: { equals: false } },
        { property: 'Jatuh Tempo', date: { on_or_before: tanggalWib(60) } },
      ],
    }, [{ property: 'Jatuh Tempo', direction: 'ascending' }]), []),
    aman('tugas', () => queryDb(env, DB_TUGAS, { property: 'Status', select: { does_not_equal: 'Selesai' } }), []),
  ]);

  // Anggaran: "Nilai Budget" adalah anggaran bulanan; batas harian = total kategori Pengeluaran / jumlah hari bulan ini
  const kategori = new Map();
  let anggaranBulan = 0;
  for (const p of budget) {
    const pr = p.properties;
    const jenis = teks(pr.Select);
    const nilai = Number(teks(pr['Nilai Budget'])) || 0;
    kategori.set(p.id.replace(/-/g, ''), { nama: teks(pr.Name) || 'Lainnya', anggaran: jenis === 'Pengeluaran' ? nilai : 0 });
    if (jenis === 'Pengeluaran') anggaranBulan += nilai;
  }
  const batasHarian = Math.round(anggaranBulan / hariDalamBulan);

  const baris = transaksi.map((p) => {
    const pr = p.properties;
    const rel = (pr.Kategori && pr.Kategori.relation) || [];
    const kat = rel.length ? kategori.get(rel[0].id.replace(/-/g, '')) : null;
    return { tanggal: String(teks(pr.Date) || '').slice(0, 10), jumlah: Number(teks(pr.Jumlah)) || 0, kategori: kat ? kat.nama : 'Lainnya' };
  });

  const jumlahkan = (daftar) => {
    const per = new Map();
    daftar.forEach((t) => per.set(t.kategori, (per.get(t.kategori) || 0) + t.jumlah));
    return [...per].map(([k, v]) => ({ kategori: k, jumlah: v })).sort((a, b) => b.jumlah - a.jumlah);
  };
  // Jatah harian hanya menghitung kategori yang punya anggaran (Tagihan & Cicilan dihitung terpisah), sama dengan penjaga uang
  const berAnggaran = new Set([...kategori.values()].filter((k) => k.anggaran > 0).map((k) => k.nama));
  const hariIniBaris = baris.filter((t) => t.tanggal === hariIni && (!berAnggaran.size || berAnggaran.has(t.kategori)));
  const totalHari = hariIniBaris.reduce((a, t) => a + t.jumlah, 0);
  const bulanBaris = baris.filter((t) => t.tanggal >= awalBulan);
  const totalBulan = bulanBaris.reduce((a, t) => a + t.jumlah, 0);
  const tujuhHari = [];
  for (let i = 6; i >= 0; i--) {
    const tgl = tanggalWib(-i);
    tujuhHari.push({ tanggal: tgl, jumlah: baris.filter((t) => t.tanggal === tgl).reduce((a, t) => a + t.jumlah, 0) });
  }
  const perKategoriBulan = [...kategori.values()].filter((k) => k.anggaran > 0).map((k) => ({
    kategori: k.nama,
    anggaran: k.anggaran,
    terpakai: bulanBaris.filter((t) => t.kategori === k.nama).reduce((a, t) => a + t.jumlah, 0),
  }));

  let status = 'tanpa-batas';
  if (batasHarian > 0) {
    if (!hariIniBaris.length) status = 'belum';
    else if (totalHari < batasHarian * 0.7) status = 'aman';
    else if (totalHari <= batasHarian) status = 'mepet';
    else status = 'lewat';
  }

  // Tagihan mepet = belum lunas dan jatuh tempo ≤ 7 hari lagi (termasuk yang telat).
  // Kalau tidak ada, tampilkan satu tagihan terdekat.
  const semuaTagihan = tagihan.map((p) => {
    const pr = p.properties;
    const jt = String(teks(pr['Jatuh Tempo']) || '').slice(0, 10);
    return { nama: teks(pr['Nama Tagihan']) || 'Tagihan', jumlah: Number(teks(pr.Jumlah)) || 0, jatuh_tempo: jt, sisa: jt ? selisihHari(hariIni, jt) : null };
  }).filter((t) => t.jatuh_tempo);
  const mepet = semuaTagihan.filter((t) => t.sisa <= 7);
  const daftarTagihan = mepet.length ? mepet : semuaTagihan.slice(0, 1);

  const daftarAkun = akun.map((a) => ({ nama: a.nama, jenis: a.jenis, saldo: a.saldo }));

  const daftarTugas = tugas.map((p) => {
    const pr = p.properties;
    const dl = String(teks(pr.Deadline) || '').slice(0, 10);
    return { nama: teks(pr['Nama Tugas']) || 'Tugas', matkul: teks(pr['Mata Kuliah']) || (teks(pr.Kategori) === 'Kuliah' ? '' : teks(pr.Kategori)), deadline: dl || null, sisa: dl ? selisihHari(hariIni, dl) : null };
  }).sort((a, b) => (a.sisa ?? 999) - (b.sisa ?? 999));

  return {
    uang: {
      status,
      hari_ini: totalHari,
      batas_harian: batasHarian,
      sisa: batasHarian - totalHari,
      per_kategori_hari_ini: jumlahkan(hariIniBaris),
      bulan_ini: { terpakai: totalBulan, anggaran: anggaranBulan, hari_dalam_bulan: hariDalamBulan },
      per_kategori_bulan: perKategoriBulan,
      tujuh_hari: tujuhHari,
    },
    tagihan: daftarTagihan,
    saldo: { total: daftarAkun.reduce((x, a) => x + a.saldo, 0), akun: daftarAkun },
    saldo_galat: saldoGalat,
    tugas: { jumlah: daftarTugas.length, daftar: daftarTugas.slice(0, 5) },
    catatan: gagal.length ? 'Sebagian data tidak terbaca: ' + gagal.join(', ') : '',
  };
}

// ------------------------------------------------------------------ waktu ibadah hari ini (untuk mode Santri di aplikasi)
// Mengembalikan jam 5 sholat (WIB, "HH.MM"), serta penanda Ramadhan dan hari besar Islam hari ini.
export async function waktuIbadahHariIni(env) {
  const wibKini = new Date(Date.now() + 7 * 3600000);
  const tgl = wibKini.toISOString().slice(0, 10).replace(/-/g, '');
  const c = await env.DB.prepare("SELECT isi, waktu FROM cache_konteks WHERE kunci = 'ibadah_hari'").first().catch(() => null);
  if (c && Date.now() - c.waktu < UMUR_SHOLAT) {
    const d = JSON.parse(c.isi);
    if (d.tgl === tgl) return d.hasil;
  }
  const res = await fetch(env.IBADAH_ICS || IBADAH_ICS);
  if (!res.ok) throw new Error('ICS HTTP ' + res.status);
  const ics = await res.text();
  const hasil = { sholat: {}, ramadhan: false, hari_besar: false };
  for (const blok of ics.split('BEGIN:VEVENT').slice(1)) {
    const judul = ((blok.match(/\r?\nSUMMARY:(.*)/) || [])[1] || '').trim();
    const waktu = (blok.match(/\r?\nDTSTART:(\d{8}T\d{6}Z)/) || [])[1];
    if (waktu) {
      if (!judul.startsWith('🕌')) continue;
      const ms = Date.UTC(+waktu.slice(0, 4), +waktu.slice(4, 6) - 1, +waktu.slice(6, 8), +waktu.slice(9, 11), +waktu.slice(11, 13));
      const w = new Date(ms + 7 * 3600000);
      if (w.toISOString().slice(0, 10).replace(/-/g, '') !== tgl) continue;
      hasil.sholat[judul.replace('🕌', '').trim()] = `${String(w.getUTCHours()).padStart(2, '0')}.${String(w.getUTCMinutes()).padStart(2, '0')}`;
      continue;
    }
    const mulai = (blok.match(/DTSTART;VALUE=DATE:(\d{8})/) || [])[1];
    if (!mulai) continue;
    const akhir = (blok.match(/DTEND;VALUE=DATE:(\d{8})/) || [])[1] || mulai;
    if (!(tgl >= mulai && (tgl < akhir || tgl === mulai))) continue;
    if (judul.startsWith('📅') && /ramad/i.test(judul)) hasil.ramadhan = true;
    if (judul.startsWith('⭐')) hasil.hari_besar = true;
  }
  await env.DB.prepare("INSERT OR REPLACE INTO cache_konteks (kunci, isi, waktu) VALUES ('ibadah_hari', ?, ?)")
    .bind(JSON.stringify({ tgl, hasil }), Date.now()).run().catch(() => {});
  return hasil;
}

// ------------------------------------------------------------------ sholat berikutnya (Kalender Ibadah)
export async function sholatBerikutnya(env) {
  const jadwal = await jadwalSholat(env);
  const kini = Date.now();
  const s = jadwal.find((j) => j.ms > kini);
  if (!s) return null;
  const wib = new Date(s.ms + 7 * 3600000);
  return {
    nama: s.nama,
    jam: `${String(wib.getUTCHours()).padStart(2, '0')}.${String(wib.getUTCMinutes()).padStart(2, '0')}`,
    menit_lagi: Math.round((s.ms - kini) / 60000),
  };
}

// Waktu sholat kemarin s.d. 3 hari ke depan: [{ nama, ms }] (dipakai Dasbor dan agent)
export async function jadwalSholat(env) {
  let jadwal;
  const c = await env.DB.prepare("SELECT isi, waktu FROM cache_konteks WHERE kunci = 'sholat'").first().catch(() => null);
  if (c && Date.now() - c.waktu < UMUR_SHOLAT) jadwal = JSON.parse(c.isi);
  else {
    const res = await fetch(env.IBADAH_ICS || IBADAH_ICS);
    if (!res.ok) throw new Error('ICS HTTP ' + res.status);
    const ics = await res.text();
    const batasBawah = Date.now() - 86400000;
    const batasAtas = Date.now() + 3 * 86400000;
    jadwal = [];
    for (const blok of ics.split('BEGIN:VEVENT').slice(1)) {
      const judul = (blok.match(/\r?\nSUMMARY:(.*)/) || [])[1] || '';
      const mulai = (blok.match(/\r?\nDTSTART:(\d{8}T\d{6}Z)/) || [])[1];
      if (!mulai || !judul.trim().startsWith('🕌')) continue;
      const ms = Date.UTC(+mulai.slice(0, 4), +mulai.slice(4, 6) - 1, +mulai.slice(6, 8), +mulai.slice(9, 11), +mulai.slice(11, 13));
      if (ms >= batasBawah && ms <= batasAtas) jadwal.push({ nama: judul.replace('🕌', '').trim(), ms });
    }
    jadwal.sort((a, b) => a.ms - b.ms);
    await env.DB.prepare("INSERT OR REPLACE INTO cache_konteks (kunci, isi, waktu) VALUES ('sholat', ?, ?)")
      .bind(JSON.stringify(jadwal), Date.now()).run().catch(() => {});
  }
  return jadwal;
}

// Saldo per akun = kolom rumus "Sisa Saldo" di database Accounts (sama dengan yang tampil di Notion)
async function ambilAkun(env) {
  const base = (env.NOTION_BASE || 'https://api.notion.com').replace(/\/$/, '');
  const res = await fetchNotion(`${base}/v1/data_sources/${DS_ACCOUNTS}/query`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.NOTION_TOKEN, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' },
    body: JSON.stringify({ page_size: 100 }),
  });
  if (!res.ok) throw new Error(`Notion HTTP ${res.status}`);
  const data = await res.json();
  return data.results.map((p) => {
    const pr = p.properties;
    const f = pr['Sisa Saldo'] && pr['Sisa Saldo'].formula;
    const saldo = f && typeof f.number === 'number' ? f.number : Number(teks(pr['Saldo Awal'])) || 0;
    return { nama: teks(pr.Name) || 'Akun', jenis: teks(pr['Jenis Account']), saldo };
  }).sort((a, b) => b.saldo - a.saldo);
}

// ------------------------------------------------------------------ Notion & tanggal
// Tugas yang belum Selesai, untuk agent pengawal tugas
export async function tugasAktif(env) {
  const data = await queryDb(env, DB_TUGAS, { property: 'Status', select: { does_not_equal: 'Selesai' } });
  return data.map((p) => {
    const pr = p.properties;
    return {
      id: p.id, nama: teks(pr['Nama Tugas']) || 'Tugas', kategori: teks(pr.Kategori), matkul: teks(pr['Mata Kuliah']),
      jenis: teks(pr.Jenis), prioritas: teks(pr.Prioritas), status: teks(pr.Status), deadline: String(teks(pr.Deadline) || ''),
      catatan: String(teks(pr.Catatan) || '').slice(0, 300),
    };
  });
}

// Nama semua tagihan (lunas atau belum), huruf kecil: dipakai mode Ibu untuk menyembunyikan transaksi terkait tagihan
export async function namaTagihan(env) {
  const data = await queryDb(env, DB_TAGIHAN);
  return data.map((p) => String(teks(p.properties['Nama Tagihan']) || '').toLowerCase().trim()).filter((n) => n.length >= 3);
}

// Tagihan belum lunas yang jatuh tempo sampai tanggal tertentu (penjaga keuangan agent)
export async function tagihanBelumLunas(env, sampai) {
  const data = await queryDb(env, DB_TAGIHAN, { and: [
    { property: 'Lunas', checkbox: { equals: false } },
    { property: 'Jatuh Tempo', date: { on_or_before: sampai } },
  ] });
  return data.map((p) => ({ nama: teks(p.properties['Nama Tagihan']) || 'Tagihan', jumlah: Number(teks(p.properties.Jumlah)) || 0,
    jatuh_tempo: String(teks(p.properties['Jatuh Tempo']) || '').slice(0, 10) }));
}

// Target tabungan: kategori Tabungan di Budgeting yang kolom Target-nya diisi, plus total transaksi Tabungan sepanjang masa
export async function targetTabungan(env) {
  const daftar = (await queryDb(env, DB_BUDGETING, { property: 'Select', select: { equals: 'Tabungan' } }))
    .map((p) => ({ id: p.id.replace(/-/g, ''), nama: teks(p.properties.Name) || 'Tabungan', target: Number(teks(p.properties.Target)) || 0,
      tenggat: String(teks(p.properties.Tenggat) || '').slice(0, 10) }))
    .filter((t) => t.target > 0);
  if (!daftar.length) return [];
  const trx = await queryDb(env, DB_TRANSAKSI, { property: 'Jenis Transaksi', select: { equals: 'Tabungan' } });
  const per = new Map();
  trx.forEach((p) => (p.properties.Kategori && p.properties.Kategori.relation || []).forEach((r) => {
    const id = r.id.replace(/-/g, '');
    per.set(id, (per.get(id) || 0) + (Number(teks(p.properties.Jumlah)) || 0));
  }));
  return daftar.map((t) => ({ ...t, terkumpul: per.get(t.id) || 0 }));
}

// Kebiasaan aktif dari database "Kebiasaan" di halaman Li-Fi (penjaga kebiasaan agent)
export { DB_KEBIASAAN };
export async function daftarKebiasaan(env) {
  const data = await queryDb(env, DB_KEBIASAAN, { property: 'Aktif', checkbox: { equals: true } });
  return data.map((p) => ({ id: p.id.replace(/-/g, ''), nama: teks(p.properties.Nama) || 'Kebiasaan', pemicu: teks(p.properties.Pemicu) || '',
    waktu: String(teks(p.properties.Waktu) || ''), target: String(teks(p.properties.Target) || '') }));
}

async function queryDb(env, id, filter, sorts) {
  const base = (env.NOTION_BASE || 'https://api.notion.com').replace(/\/$/, '');
  const hasil = [];
  let cursor;
  for (let i = 0; i < 5; i++) {
    const body = { page_size: 100 };
    if (filter) body.filter = filter;
    if (sorts) body.sorts = sorts;
    if (cursor) body.start_cursor = cursor;
    const res = await fetchNotion(`${base}/v1/databases/${id}/query`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.NOTION_TOKEN, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Notion HTTP ${res.status}`);
    const data = await res.json();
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

function tanggalWib(geserHari) {
  return new Date(Date.now() + 7 * 3600 * 1000 + geserHari * 86400 * 1000).toISOString().slice(0, 10);
}

function selisihHari(dari, ke) {
  return Math.round((Date.parse(ke + 'T00:00:00Z') - Date.parse(dari + 'T00:00:00Z')) / 86400000);
}

// ------------------------------------------------------------------ jadwal kuliah (Google Calendar)
// Hanya acara kuliah: judul memuat nama/singkatan matkul (RPL, BD, PBO, SIM, APS) atau kata kuliah/pengganti/dll.
const KATA_KULIAH = /\b(kuliah|pengganti|kelas|praktikum|responsi|kuis|uts|uas|asistensi)\b/i;
const POLA_MATKUL = PILIHAN.matkul.map((m) => {
  const singkat = m.split(/\s+/).filter((w) => !['dan', 'di', 'ke', 'of', 'and'].includes(w.toLowerCase())).map((w) => w[0]).join('');
  return { nama: m.toLowerCase(), singkat: new RegExp(`(^|[^A-Za-z])${singkat}([^A-Za-z]|$)`) };
});

export function acaraKuliah(judul) {
  const t = String(judul || '');
  return KATA_KULIAH.test(t) || POLA_MATKUL.some((m) => t.toLowerCase().includes(m.nama) || m.singkat.test(t));
}

// Acara berjam hari ini yang bukan kuliah (untuk linimasa Dasbor)
export async function acaraLain(env) {
  if (!kalenderSiap(env)) return [];
  const hariIni = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  return (await acaraTanggal(env, hariIni))
    .filter((a) => a.mulai && a.mulai.includes('T') && !acaraKuliah(a.judul))
    .map((a) => ({ judul: a.judul, mulai: jamWib(a.mulai), selesai: a.selesai ? jamWib(a.selesai) : null, lokasi: a.lokasi || null }));
}

const jamWib = (iso) => new Date(Date.parse(iso) + 7 * 3600 * 1000).toISOString().slice(11, 16);

export async function jadwalKuliah(env, segar) {
  if (!kalenderSiap(env)) return { siap: false };
  const kini = Date.now();
  const hariIni = new Date(kini + 7 * 3600 * 1000).toISOString().slice(0, 10);
  const besok = new Date(kini + 31 * 3600 * 1000).toISOString().slice(0, 10);
  let data = null;
  if (!segar) {
    const c = await env.DB.prepare("SELECT isi, waktu FROM cache_konteks WHERE kunci = 'kuliah'").first().catch(() => null);
    if (c && kini - c.waktu < UMUR_KULIAH) {
      const isi = JSON.parse(c.isi);
      if (isi.hari_ini_tgl === hariIni) data = isi;
    }
  }
  if (!data) {
    const ambil = async (tgl) => (await acaraTanggal(env, tgl))
      .filter((a) => a.mulai && a.mulai.includes('T') && acaraKuliah(a.judul))
      .map((a) => ({ judul: a.judul, mulai_iso: a.mulai, selesai_iso: a.selesai, lokasi: a.lokasi }));
    const [a, b] = await Promise.all([ambil(hariIni), ambil(besok)]);
    data = { hari_ini_tgl: hariIni, besok_tgl: besok, hari_ini: a, besok: b };
    await env.DB.prepare("INSERT OR REPLACE INTO cache_konteks (kunci, isi, waktu) VALUES ('kuliah', ?, ?)")
      .bind(JSON.stringify(data), kini).run().catch(() => {});
  }
  // Status dihitung setiap permintaan (bukan dari cache) supaya "berlangsung/selesai" selalu tepat
  const rapikan = (x, hariIniJuga) => ({
    judul: x.judul,
    mulai: jamWib(x.mulai_iso),
    selesai: jamWib(x.selesai_iso),
    lokasi: x.lokasi,
    status: !hariIniJuga ? 'nanti'
      : kini >= Date.parse(x.selesai_iso) ? 'selesai'
        : kini >= Date.parse(x.mulai_iso) ? 'berlangsung' : 'nanti',
  });
  return {
    siap: true,
    hari_ini_tgl: data.hari_ini_tgl,
    besok_tgl: data.besok_tgl,
    hari_ini: data.hari_ini.map((x) => rapikan(x, true)),
    besok: data.besok.map((x) => rapikan(x, false)),
  };
}
