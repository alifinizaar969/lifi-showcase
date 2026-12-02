// Agent Li-Fi tahap 2: penjaga keuangan + penjaga kebiasaan. Semua aturan tanpa AI (gratis), dijalankan dari heartbeat agent.
// Setiap notifikasi harus bisa dipahami tanpa membuka aplikasi: judul + maks dua kalimat pendek (+ tombol).
import { ringkasanKeuangan, rapikanData, jalankan } from './aksi.js';
import { tagihanBelumLunas, daftarKebiasaan, targetTabungan } from './dasbor.js';
import { kalenderSiap, acaraTanggal } from './google.js';
import { kirim, jurnal, pengaturan, setel, tglWib, menitWib, asal } from './agent.js';
import { parameterBelajar } from './belajar.js';
import { nilaiAtur } from './atur.js';

const HARI = 86400000;
const rp = (n) => {
  const a = Math.abs(Math.round(n));
  const t = a >= 1000000 ? `${(a / 1000000).toFixed(1).replace('.0', '').replace('.', ',')}jt` : a >= 1000 ? `${Math.round(a / 1000)}rb` : String(a);
  return (n < 0 ? '-' : '') + 'Rp' + t;
};
const hariDalamBulan = (tgl) => { const [y, m] = tgl.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

// ------------------------------------------------------------------ hitungan murni (diuji di uji_penjaga_unit.mjs)
// transaksi: [{tanggal, jenis, kategori, jumlah}], anggaran: Map kategori pengeluaran → batas/bulan,
// perkiraanMasuk: Map kategori pemasukan → perkiraan/bulan, tagihanBelum: total tagihan belum lunas s.d. akhir bulan
export function ramalan({ tgl, transaksi, anggaran, perkiraanMasuk, tagihanBelum = 0 }) {
  const bulan = tgl.slice(0, 7);
  const hariBulan = hariDalamBulan(tgl);
  const sisaHari = hariBulan - Number(tgl.slice(8, 10));
  const ini = transaksi.filter((t) => String(t.tanggal).slice(0, 7) === bulan);
  const keluar = ini.filter((t) => t.jenis === 'Pengeluaran').reduce((a, t) => a + t.jumlah, 0);
  const masukPer = new Map();
  ini.filter((t) => t.jenis === 'Pemasukan').forEach((t) => masukPer.set(t.kategori, (masukPer.get(t.kategori) || 0) + t.jumlah));
  let masuk = [...masukPer.values()].reduce((a, b) => a + b, 0);
  for (const [k, v] of perkiraanMasuk) masuk += Math.max(0, v - (masukPer.get(k) || 0));
  // sisa hari diasumsikan belanja sesuai anggaran (laju harian = anggaran ÷ hari dalam bulan)
  const nanti = [...anggaran.values()].reduce((a, b) => a + b, 0) / hariBulan * sisaHari;
  const keluarAkhir = keluar + nanti + tagihanBelum;
  return { masuk: Math.round(masuk), keluar: Math.round(keluarAkhir), sisa: Math.round(masuk - keluarAkhir), sisaHari, hariBulan };
}

// Jatah aman hari ini = (total anggaran − terpakai sebelum hari ini) ÷ sisa hari (termasuk hari ini); hanya kategori beranggaran
// bobot: {0..6: pengali} dari pelajaran (rata-rata hari tersisa = 1, jadi total anggaran tetap)
export function jatahHarian({ tgl, transaksi, anggaran, bobot = {} }) {
  const bulan = tgl.slice(0, 7);
  const ber = transaksi.filter((t) => t.jenis === 'Pengeluaran' && String(t.tanggal).slice(0, 7) === bulan && anggaran.has(t.kategori));
  const sebelum = ber.filter((t) => t.tanggal < tgl).reduce((a, t) => a + t.jumlah, 0);
  const hariIni = ber.filter((t) => t.tanggal === tgl).reduce((a, t) => a + t.jumlah, 0);
  const total = [...anggaran.values()].reduce((a, b) => a + b, 0);
  const sisaHari = hariDalamBulan(tgl) - Number(tgl.slice(8, 10)) + 1;
  const dow = (t) => new Date(`${t}T00:00:00Z`).getUTCDay();
  const b = (t) => Number(bobot[dow(t)] ?? 1);
  let jumlahBobot = 0;
  for (let i = 0; i < sisaHari; i++) jumlahBobot += b(new Date(Date.parse(`${tgl}T00:00:00Z`) + i * HARI).toISOString().slice(0, 10));
  return { jatah: Math.round((total - sebelum) * b(tgl) / jumlahBobot), hariIni, sisaAnggaran: total - sebelum - hariIni, sisaHariSetelahIni: sisaHari - 1 };
}

// Streak = hari 'sudah' berturut-turut dari yang terbaru ('libur' dilewati); logs urut terbaru dulu
export function hitungStreak(logs) {
  let n = 0;
  for (const l of logs) {
    if (l.status === 'libur' || l.status === 'ditagih') continue;
    if (l.status !== 'sudah') break;
    n++;
  }
  return n;
}

// Tawarkan target lebih ringan bila 3 catatan terakhir (selain libur) semuanya terlewat/dilewati
export function perluRingankan(logs, n = 3) {
  const nyata = logs.filter((l) => l.status !== 'libur' && l.status !== 'ditagih').slice(0, n);
  return nyata.length === n && nyata.every((l) => l.status === 'terlewat' || l.status === 'lewati');
}

// Satu kalimat kemajuan target tabungan untuk laporan pekan; kebutuhan per bulan dihitung sampai tenggat
export function kalimatTabungan(daftar, tgl) {
  return daftar.map((t) => {
    const persen = Math.min(100, Math.round(t.terkumpul / t.target * 100));
    let s = `${t.nama} ${persen}% (${rp(t.terkumpul)}/${rp(t.target)})`;
    if (persen < 100 && t.tenggat > tgl) {
      const bulan = Math.max(1, (Number(t.tenggat.slice(0, 4)) - Number(tgl.slice(0, 4))) * 12 + Number(t.tenggat.slice(5, 7)) - Number(tgl.slice(5, 7)));
      s += `, perlu ±${rp((t.target - t.terkumpul) / bulan)}/bulan`;
    }
    return s;
  }).join('; ');
}

// ------------------------------------------------------------------ data uang (sekali per detak)
function pemuatUang(env) {
  const cache = new Map();
  return (bulan) => {
    if (!cache.has(bulan)) {
      cache.set(bulan, ringkasanKeuangan(env, { semua: true, bulan }).then((r) => ({
        transaksi: (r.transaksi || []).map((t) => ({ ...t, tanggal: String(t.tanggal || '').slice(0, 10) })),
        anggaran: new Map(Object.entries(r.anggaran_per_kategori || {}).filter(([, v]) => v > 0)),
        perkiraanMasuk: new Map(Object.entries(r.perkiraan_pemasukan || {}).filter(([, v]) => v > 0)),
        saldo: r.saldo_sekarang && typeof r.saldo_sekarang.total === 'number' ? r.saldo_sekarang.total : null,
      })));
    }
    return cache.get(bulan);
  };
}

async function sekali(env, kunci) {
  if (await pengaturan(env, kunci)) return false;
  await setel(env, kunci, Date.now());
  return true;
}

// ------------------------------------------------------------------ penjaga keuangan
const bobotDari = (atur) => Object.fromEntries(Object.entries(atur).filter(([k]) => k.startsWith('bobot_hari:')).map(([k, v]) => [k.slice(11), v]));

async function jagaKeuangan(env, kini, uang, atur = {}) {
  const ambang = Number(atur.ambang_kategori ?? 0.8);
  const [sj, sm] = String(atur.jam_sangu ?? '20:00').split(':').map(Number);
  const jarakRamalan = Number(atur.ramalan_jarak ?? 7);
  const m = menitWib(kini);
  if (m < 7 * 60 || m >= 22 * 60 + 30) return;
  const tgl = tglWib(kini);
  const bulan = tgl.slice(0, 7);
  const dow = new Date(kini + 7 * 3600000).getUTCDay();
  const u = () => uang(bulan);

  // 1) tiap jam: batas kategori 80/100% dan jatah harian
  if (m % 60 < 15) {
    const d = await u();
    const perKat = new Map();
    d.transaksi.filter((t) => t.jenis === 'Pengeluaran').forEach((t) => perKat.set(t.kategori, (perKat.get(t.kategori) || 0) + t.jumlah));
    const sisaHari = hariDalamBulan(tgl) - Number(tgl.slice(8, 10)) + 1;
    for (const [kat, batas] of d.anggaran) {
      const pakai = perKat.get(kat) || 0;
      const level = pakai >= batas ? 100 : pakai >= batas * ambang ? 80 : 0;
      const kunci = `agent:uang:${bulan}:${kat}`;
      if (!level || Number(await pengaturan(env, kunci) || 0) >= level) continue;
      await setel(env, kunci, level);
      await kirim(env, level === 100
        ? { judul: `Budget ${kat} terlewati`, pesan: `Sudah ${rp(pakai)} dari ${rp(batas)}, padahal masih ${sisaHari} hari lagi.`, tag: 'rotating_light' }
        : { judul: `Budget ${kat} tinggal sedikit`, pesan: `Terpakai ${Math.round(pakai / batas * 100)}% (${rp(pakai)} dari ${rp(batas)}). Sisa ${rp(batas - pakai)} untuk ${sisaHari} hari.`, tag: 'warning' },
      level === 100, kini);
    }
    const j = jatahHarian({ tgl, transaksi: d.transaksi, anggaran: d.anggaran, bobot: bobotDari(atur) });
    if (j.hariIni > Math.max(j.jatah, 0) && await sekali(env, 'agent:jatah:' + tgl)) {
      await kirim(env, {
        judul: 'Jatah hari ini terlewati', tag: 'money_with_wings',
        pesan: j.jatah > 0 ? `Hari ini ${rp(j.hariIni)}, jatah aman ±${rp(j.jatah)}. Sisa hari ini hemat dulu ya 🙏`
          : `Hari ini ${rp(j.hariIni)}, padahal anggaran bulan ini sudah habis. Tahan jajan dulu ya.`,
      }, false, kini);
    }
    // ramalan berubah jadi minus: maks sekali seminggu
    const tagihan = await tagihanBelumLunas(env, `${bulan}-${String(hariDalamBulan(tgl)).padStart(2, '0')}`).catch(() => []);
    const r = ramalan({ tgl, ...d, tagihanBelum: tagihan.reduce((a, t) => a + t.jumlah, 0) });
    const terakhir = Number(await pengaturan(env, 'agent:ramalan:minus') || 0);
    if (r.sisa < 0 && kini - terakhir > jarakRamalan * HARI) {
      await setel(env, 'agent:ramalan:minus', kini);
      await kirim(env, { judul: 'Ramalan: bulan ini bisa minus', tag: 'chart_with_downwards_trend',
        pesan: `Dengan pola sekarang, akhir ${NAMA_BULAN[Number(bulan.slice(5)) - 1]} kurang ±${rp(-r.sisa)}. Tahan pengeluaran di luar makan dulu ya.` }, false, kini);
    }
    await setel(env, 'agent:ramalan:terakhir', JSON.stringify({ tgl, ...r }));
  }

  // 2) tanggal 1: gambaran bulan
  if (tgl.endsWith('-01') && await sekali(env, 'agent:gambaran:' + bulan)) {
    const d = await u();
    const tagihan = await tagihanBelumLunas(env, `${bulan}-${String(hariDalamBulan(tgl)).padStart(2, '0')}`).catch(() => []);
    const tot = tagihan.reduce((a, t) => a + t.jumlah, 0);
    const r = ramalan({ tgl, ...d, tagihanBelum: tot });
    await kirim(env, { judul: `Gambaran ${NAMA_BULAN[Number(bulan.slice(5)) - 1]}`, tag: 'calendar',
      pesan: `Perkiraan masuk ${rp(r.masuk)}, tagihan ${rp(tot)}. Kalau sesuai anggaran, akhir bulan ${r.sisa >= 0 ? 'sisa' : 'kurang'} ±${rp(Math.abs(r.sisa))}.` }, false, kini);
  }

  // 3) tiap pagi: saldo cukup untuk tagihan 7 hari ke depan? (peringatan maks sekali 3 hari)
  if (m >= 8 * 60 && await sekali(env, 'agent:tagihan7:' + tgl)) {
    const tagihan = await tagihanBelumLunas(env, tglWib(kini + 7 * HARI)).catch(() => null);
    const d = await u();
    const tot = (tagihan || []).reduce((a, t) => a + t.jumlah, 0);
    const terakhir = Number(await pengaturan(env, 'agent:tagihan7:peringatan') || 0);
    if (tagihan && d.saldo !== null && tot > d.saldo && kini - terakhir > 3 * HARI) {
      await setel(env, 'agent:tagihan7:peringatan', kini);
      await kirim(env, { judul: 'Saldo kurang untuk tagihan', tag: 'rotating_light',
        pesan: `Tagihan 7 hari ke depan ${rp(tot)} (${tagihan.length} tagihan), saldo sekarang ${rp(d.saldo)}. Kurang ±${rp(tot - d.saldo)}.` }, true, kini);
    }
  }

  // 4) Minggu 20.30: laporan uang pekan ini
  if (dow === 0 && m >= 20 * 60 + 30 && await sekali(env, 'agent:pekan:' + tgl)) {
    const d = await u();
    const awal = tglWib(kini - 6 * HARI);
    const lalu = awal.slice(0, 7) === bulan ? null : await uang(awal.slice(0, 7)).catch(() => null);
    const semua = [...d.transaksi, ...(lalu ? lalu.transaksi : [])];
    const pekan = semua.filter((t) => t.jenis === 'Pengeluaran' && t.tanggal >= awal && t.tanggal <= tgl).reduce((a, t) => a + t.jumlah, 0);
    const r = JSON.parse(await pengaturan(env, 'agent:ramalan:terakhir') || 'null');
    const tab = kalimatTabungan(await targetTabungan(env).catch(() => []), tgl);
    await kirim(env, { judul: 'Uang pekan ini', tag: 'bar_chart',
      pesan: (`7 hari terakhir keluar ${rp(pekan)}.${r ? ` Ramalan akhir bulan: ${r.sisa >= 0 ? 'sisa' : 'kurang'} ±${rp(Math.abs(r.sisa))}.` : ''}`
        + (tab ? ` Tabungan: ${tab}.` : '')).slice(0, 360) }, false, kini);
  }

  // 5) Minggu & Kamis 20.00: sangu sudah tercatat?
  if ((dow === 0 || dow === 4) && m >= sj * 60 + sm && await sekali(env, 'agent:sangu:' + tgl)) {
    const d = await u();
    const sangu = d.transaksi.filter((t) => t.jenis === 'Pemasukan' && /sangu/i.test(t.kategori));
    if (!sangu.some((t) => t.tanggal === tgl)) {
      const akhir = sangu.sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)))[0]
        || (await uang(tglWib(Date.parse(bulan + '-01T00:00:00+07:00') - HARI).slice(0, 7)).catch(() => ({ transaksi: [] })))
          .transaksi.find((t) => t.jenis === 'Pemasukan' && /sangu/i.test(t.kategori));
      const tombol = [];
      if (akhir && akhir.jumlah > 0 && akhir.akun && akhir.akun !== '-') {
        tombol.push({ label: `✅ Sudah, ${rp(akhir.jumlah)}`, jenis: 'lifi', perintah: { aksi: 'agent', id: tgl, tindak: 'sangu', jumlah: akhir.jumlah } });
      }
      tombol.push({ label: '💬 Jumlah lain', jenis: 'buka', url: asal(env) + '/' });
      tombol.push({ label: '⏳ Belum', jenis: 'lifi', perintah: { aksi: 'agent', id: tgl, tindak: 'sangu_belum' } });
      await kirim(env, { judul: 'Sangu hari ini sudah masuk?', pesan: 'Belum ada catatan sangu hari ini. Catat biar ramalan uangmu akurat.', tag: 'moneybag', tombol }, false, kini, { lewatiJatah: true });
    }
  }
}

// Kalimat dana akhir pekan untuk pertanyaan agenda Kamis (kosong bila data uang tidak terbaca)
export async function kalimatDanaAkhirPekan(env, kini) {
  try {
    const tgl = tglWib(kini);
    const d = await pemuatUang(env)(tgl.slice(0, 7));
    const j = jatahHarian({ tgl, transaksi: d.transaksi, anggaran: d.anggaran });
    if (!j.sisaHariSetelahIni) return '';
    const aman = Math.max(0, Math.round(j.sisaAnggaran / j.sisaHariSetelahIni * 3));
    return aman > 0 ? ` Jatah aman Jumat–Minggu ±${rp(aman)}.` : ' Anggaran bulan ini sudah habis, hati-hati di weekend.';
  } catch { return ''; }
}

// ------------------------------------------------------------------ penjaga kebiasaan
async function logKebiasaan(env, id, n = 10) {
  const { results } = await env.DB.prepare('SELECT tanggal, status FROM kebiasaan_log WHERE kebiasaan_id = ? ORDER BY tanggal DESC LIMIT ?').bind(id, n).all();
  return results;
}
const tulisLog = (env, id, tgl, status, kini, jeda = null) => env.DB.prepare('INSERT OR REPLACE INTO kebiasaan_log (kebiasaan_id, tanggal, status, waktu, jeda) VALUES (?, ?, ?, ?, ?)')
  .bind(id, tgl, status, kini, jeda).run();

async function kebiasaanAktif(env, kini) {
  const c = JSON.parse(await pengaturan(env, 'agent:kebiasaan:daftar') || 'null');
  if (c && kini - c.waktu < 3600000) return c.daftar;
  const daftar = await daftarKebiasaan(env);
  await setel(env, 'agent:kebiasaan:daftar', JSON.stringify({ waktu: kini, daftar }));
  return daftar;
}

const jamMenit = (s, bawaan) => { const m = /(\d{1,2})[:.](\d{2})/.exec(s || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : bawaan; };

async function tawarRingankan(env, k, kini) {
  const atur = await nilaiAtur(env).catch(() => ({}));
  if (!perluRingankan(await logKebiasaan(env, k.id, 12), Number(atur.ringankan_ambang ?? 3))) return;
  const terakhir = Number(await pengaturan(env, 'agent:kebiasaan:tawar:' + k.id) || 0);
  if (kini - terakhir < 14 * HARI) return;
  await setel(env, 'agent:kebiasaan:tawar:' + k.id, kini);
  await kirim(env, { judul: `${k.nama} terlewat 3 kali`, tag: 'seedling',
    pesan: 'Mau targetnya dibuat lebih ringan dulu? Bisa diatur lewat chat dengan Li-Fi.',
    tombol: [
      { label: '💬 Atur ulang', jenis: 'buka', url: asal(env) + '/' },
      { label: '👍 Tetap', jenis: 'lifi', perintah: { aksi: 'agent', id: k.id, tindak: 'k_tetap' } },
    ] }, false, kini, { lewatiJatah: true });
}

async function jagaKebiasaan(env, kini, uang, atur = {}) {
  const m = menitWib(kini);
  if (m < 6 * 60) return;
  const tgl = tglWib(kini);
  const daftar = await kebiasaanAktif(env, kini);
  const { geser } = await parameterBelajar(env).catch(() => ({ geser: {} })); // pelajaran: jam tagih digeser

  // evaluasi kemarin sekali pagi: tagihan tanpa jawaban → terlewat; catat uang dicek ulang
  const kemarin = tglWib(kini - HARI);
  if (await sekali(env, 'agent:kebiasaan:eval:' + tgl)) {
    const { results } = await env.DB.prepare("SELECT kebiasaan_id FROM kebiasaan_log WHERE tanggal = ? AND status = 'ditagih'").bind(kemarin).all();
    for (const r of results) {
      const k = daftar.find((x) => x.id === r.kebiasaan_id);
      let status = 'terlewat';
      if (k && k.pemicu === 'Catat uang') {
        const d = await uang(kemarin.slice(0, 7)).catch(() => null);
        if (d && d.transaksi.some((t) => t.tanggal === kemarin)) status = 'sudah';
      }
      await tulisLog(env, r.kebiasaan_id, kemarin, status, kini);
      if (k && status === 'terlewat') await tawarRingankan(env, k, kini);
    }
  }

  const dowIni = String(new Date(kini + 7 * 3600000).getUTCDay());
  for (const k of daftar) {
    const ada = await env.DB.prepare('SELECT status FROM kebiasaan_log WHERE kebiasaan_id = ? AND tanggal = ?').bind(k.id, tgl).first();
    if (ada) continue;
    // pelajaran: hari tanpa tagihan untuk kebiasaan ini
    if (String(atur['kebiasaan_libur:' + k.id] || '').split(',').includes(dowIni)) { await tulisLog(env, k.id, tgl, 'libur', kini); continue; }
    let waktunya = false;
    if (k.pemicu === 'Catat uang' || k.pemicu === 'Jam') {
      waktunya = m >= jamMenit(k.waktu, 21 * 60) + (k.pemicu === 'Jam' ? geser[k.id] || 0 : 0);
    } else if (k.pemicu === 'Setelah acara') {
      const kunci = `agent:kebiasaan:akhir:${k.id}:${tgl}`;
      let akhir = await pengaturan(env, kunci);
      if (akhir === null) {
        if (!kalenderSiap(env)) continue;
        const acara = await acaraTanggal(env, tgl).catch(() => null);
        if (!acara) continue;
        const nama = k.waktu.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
        const cocok = acara.filter((a) => a.selesai && String(a.selesai).includes('T') && nama.some((n) => String(a.judul || '').toLowerCase().includes(n)));
        akhir = cocok.length ? Math.max(...cocok.map((a) => Date.parse(a.selesai))) : 0;
        await setel(env, kunci, akhir);
      }
      akhir = Number(akhir);
      if (!akhir) { await tulisLog(env, k.id, tgl, 'libur', kini); continue; } // tidak ada acara pemicu hari ini
      waktunya = kini >= akhir + (geser[k.id] || 0) * 60000;
    }
    if (!waktunya) continue;

    if (k.pemicu === 'Catat uang') {
      const d = await uang(tgl.slice(0, 7)).catch(() => null);
      if (!d) continue;
      if (d.transaksi.some((t) => t.tanggal === tgl)) { await tulisLog(env, k.id, tgl, 'sudah', kini); continue; }
      await tulisLog(env, k.id, tgl, 'ditagih', kini);
      await kirim(env, { judul: '💸 Hari ini belum ada catatan uang', tag: 'money_with_wings',
        pesan: 'Ada jajan atau bayar sesuatu? Catat sekarang biar jatahmu akurat.',
        tombol: [{ label: '📝 Catat', jenis: 'buka', url: asal(env) + '/' },
          { label: '🙅 Hari ini nihil', jenis: 'lifi', perintah: { aksi: 'agent', id: k.id, tindak: 'uang_nihil', tanggal: tgl } }] }, false, kini, { lewatiJatah: true });
      continue;
    }
    await tulisLog(env, k.id, tgl, 'ditagih', kini);
    const streak = hitungStreak(await logKebiasaan(env, k.id));
    await kirim(env, { judul: `📖 ${k.nama} hari ini sudah?`, tag: 'books',
      pesan: `${k.target || k.nama}.${streak ? ` Streak ${streak} hari 🔥` : ''}`,
      tombol: [
        { label: '✅ Sudah', jenis: 'lifi', perintah: { aksi: 'agent', id: k.id, tindak: 'k_sudah', tanggal: tgl } },
        { label: '⏭️ Lewati', jenis: 'lifi', perintah: { aksi: 'agent', id: k.id, tindak: 'k_lewati', tanggal: tgl } },
      ] }, false, kini, { lewatiJatah: true });
  }
}

// Ringkasan untuk chat pemilik (hanya D1, tanpa panggilan Notion): ramalan terakhir agent + streak kebiasaan
// Untuk kartu streak di Dasbor: streak, status hari ini, dan 7 hari terakhir (lama → baru)
export async function ringkasKebiasaan(env, kini = Date.now()) {
  const c = JSON.parse(await pengaturan(env, 'agent:kebiasaan:daftar') || 'null');
  const tgl = new Date(kini + 7 * 3600000).toISOString().slice(0, 10);
  const hasil = [];
  for (const k of (c && c.daftar) || []) {
    const logs = await logKebiasaan(env, k.id, 30);
    const hariIni = logs.find((l) => l.tanggal === tgl);
    hasil.push({ nama: k.nama, streak: hitungStreak(logs), hari_ini: hariIni ? hariIni.status : null,
      tujuh: logs.slice(0, 7).reverse().map((l) => l.status) });
  }
  return hasil;
}

export async function konteksPenjaga(env) {
  const r = JSON.parse(await pengaturan(env, 'agent:ramalan:terakhir') || 'null');
  const c = JSON.parse(await pengaturan(env, 'agent:kebiasaan:daftar') || 'null');
  const kebiasaan = [];
  for (const k of (c && c.daftar) || []) {
    const logs = await logKebiasaan(env, k.id, 30);
    kebiasaan.push({ nama: k.nama, target: k.target, pemicu: `${k.pemicu} ${k.waktu}`.trim(), streak_hari: hitungStreak(logs),
      tujuh_hari_terakhir: logs.slice(0, 7).map((l) => `${l.tanggal}: ${l.status}`) });
  }
  if (!r && !kebiasaan.length) return null;
  return {
    ...(r ? { ramalan_akhir_bulan: { dihitung: r.tgl, perkiraan_masuk: r.masuk, perkiraan_keluar: r.keluar, perkiraan_sisa: r.sisa,
      cara: 'pemasukan tercatat/perkiraan + belanja sisa bulan sesuai laju anggaran + tagihan belum lunas' } } : {}),
    ...(kebiasaan.length ? { kebiasaan } : {}),
  };
}

// ------------------------------------------------------------------ dipanggil heartbeat agent dan tombol notifikasi
export async function detakPenjaga(env, kini, nyala) {
  const uang = pemuatUang(env);
  const atur = await nilaiAtur(env).catch(() => ({}));
  if (nyala.keuangan) await jagaKeuangan(env, kini, uang, atur).catch((e) => jurnal(env, 'galat', 'Penjaga keuangan: ' + e.message, kini));
  if (nyala.kebiasaan) await jagaKebiasaan(env, kini, uang, atur).catch((e) => jurnal(env, 'galat', 'Penjaga kebiasaan: ' + e.message, kini));
}

export async function tindakPenjaga(env, p, kini) {
  if (p.tindak === 'sangu_belum') return 'Oke, kalau sudah masuk catat lewat Li-Fi ya.';
  if (p.tindak === 'sangu') {
    const d = await pemuatUang(env)(p.id.slice(0, 7));
    if (d.transaksi.some((t) => t.tanggal === p.id && t.jenis === 'Pemasukan' && /sangu/i.test(t.kategori))) return 'Sangu hari itu sudah tercatat.';
    const akhir = d.transaksi.filter((t) => t.jenis === 'Pemasukan' && /sangu/i.test(t.kategori) && t.akun && t.akun !== '-')
      .sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)))[0];
    const akun = akhir ? akhir.akun : null;
    if (!akun) throw new Error('Akun penerima sangu belum diketahui. Catat lewat chat Li-Fi ya.');
    const data = await rapikanData(env, 'catat_transaksi', { jenis: 'Pemasukan', nama: 'Sangu', jumlah: p.jumlah, kategori: 'Sangu', akun, tanggal: p.id });
    await jalankan(env, 'catat_transaksi', data);
    await env.DB.prepare("DELETE FROM cache_konteks WHERE kunci LIKE 'notion:%' OR kunci IN ('dasbor2')").run().catch(() => {});
    return `Sangu ${rp(p.jumlah)} tercatat masuk ${akun}.`;
  }
  if (p.tindak === 'k_tetap') {
    await setel(env, 'agent:kebiasaan:tawar:' + p.id, kini);
    return 'Oke, target tetap. Semangat! 💪';
  }
  const tgl = p.tanggal || tglWib(kini);
  if (p.tindak === 'uang_nihil') return tandaiTanpaPengeluaran(env, tgl, kini);
  if (p.tindak === 'k_sudah') {
    // jeda = menit antara ditagih dan dijawab (bahan pelajaran "geser jam tagih")
    const lama = await env.DB.prepare('SELECT status, waktu FROM kebiasaan_log WHERE kebiasaan_id = ? AND tanggal = ?').bind(p.id, tgl).first();
    const jeda = lama && lama.status === 'ditagih' && lama.waktu ? Math.max(0, Math.round((kini - lama.waktu) / 60000)) : null;
    await tulisLog(env, p.id, tgl, 'sudah', kini, jeda);
    const streak = hitungStreak(await logKebiasaan(env, p.id, 60));
    return streak > 1 ? `Mantap! Streak ${streak} hari 🔥` : 'Mantap, tercatat ✅';
  }
  if (p.tindak === 'k_lewati') {
    await tulisLog(env, p.id, tgl, 'lewati', kini);
    const daftar = await kebiasaanAktif(env, kini).catch(() => []);
    const k = daftar.find((x) => x.id === p.id);
    if (k) await tawarRingankan(env, k, kini);
    return 'Oke, dilewati. Besok lanjut ya.';
  }
  throw new Error('Tombol tidak dikenal.');
}

// Hari tanpa pengeluaran: kebiasaan "Catat uang" dianggap beres untuk tanggal itu, jadi pengingat malam tidak dikirim
// (atau tidak dihitung terlewat bila sudah terkirim). Dipakai tombol notifikasi dan alat chat tandai_tanpa_pengeluaran.
export async function tandaiTanpaPengeluaran(env, tgl = tglWib(Date.now()), kini = Date.now()) {
  const k = (await kebiasaanAktif(env, kini)).find((x) => x.pemicu === 'Catat uang');
  if (!k) return 'Pengingat catat uang sedang tidak aktif, jadi tidak ada yang perlu ditandai.';
  await tulisLog(env, k.id, tgl, 'sudah', kini);
  return tgl === tglWib(kini) ? 'Oke, hari ini ditandai tanpa pengeluaran. Pengingat catat uang malam ini tidak akan muncul.'
    : `Oke, ${tgl} ditandai tanpa pengeluaran.`;
}
