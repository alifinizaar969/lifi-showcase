// Uji rangkaiKabar (Kabar Ibu): kalimat & status dari data. Jalankan: node uji/unit/uji_kabar_ibu.mjs
import assert from 'node:assert/strict';
import { rangkaiKabar, saringTransaksiIbu } from '../../src/ibu.js';

const kini = new Date('2026-11-13T07:25:00Z'); // Jumat 14.25 WIB
const dasar = (saldo, terpakai, jadwal = [], tugas = []) => ({
  saldo: { total: saldo, akun: [] },
  pengeluaran: { bulan_ini: terpakai, bulan_ini_per_kategori: [
    { kategori: 'Makanan & Minuman', jumlah: 199000 }, { kategori: 'Belanja', jumlah: 90000 },
    { kategori: 'Transportasi', jumlah: 10000 }, { kategori: 'Pulsa', jumlah: 5000 }] },
  jadwal_hari_ini: jadwal, tugas_mendesak: tugas, langkah_hari_ini: { langkah: 653 },
});
const lok = { tempat: 'Pesantren', arah: 'pergi', waktu: '2026-11-12T18:14+07:00', riwayat: [{ tempat: 'Pesantren', arah: 'pergi', waktu: '2026-11-12T18:14+07:00' }] };

let k = rangkaiKabar(dasar(287255, 299000, [], [{ tugas: 'HCI', sisa_hari: 0 }]), lok, kini);
assert.equal(k.posisi.label, 'Di luar pondok');
assert.equal(k.posisi.sejak, 'Sejak kemarin pukul 18.14');
assert.equal(k.uang.status, 'aman');
assert.equal(k.uang.cukup, 'sekitar 2 minggu'); // 299.000/13 hari ≈ 23.000/hari → 12 hari
assert.equal(k.uang.kategori.at(-1).kategori, 'Lainnya');
assert.match(k.kalimat, /^Raka terakhir terlihat keluar pondok kemarin pukul 18\.14\. Uangnya masih Rp287\.255, cukup untuk sekitar 2 minggu\. Hari ini tidak ada jadwal kuliah atau kegiatan, tapi ada 1 tugas yang dikumpulkan hari ini\.$/);
assert.equal(k.langkah, 'Hari ini sudah jalan 653 langkah');

k = rangkaiKabar(dasar(40000, 299000, [{ judul: 'Kuliah', mulai: '13:00' }]), { tempat: 'Rumah Wanasari', arah: 'tiba', waktu: '2026-11-13T08:37+07:00' }, kini);
assert.equal(k.uang.status, 'menipis');
assert.equal(k.uang.label, 'Menipis');
assert.equal(k.posisi.label, 'Di rumah Wanasari');
assert.equal(k.posisi.lama, false);
assert.match(k.kalimat, /sampai di rumah Wanasari hari ini pukul 08\.37\. Uangnya tinggal Rp40\.000, kira-kira cukup untuk sekitar 1 hari, sudah menipis\. Hari ini ada 1 kegiatan, mulai pukul 13\.00\./);

assert.equal(rangkaiKabar(dasar(120000, 0), null, kini).uang.status, 'mulai_menipis');
// saldo besar tapi pengeluaran deras: label ikut perkiraan hari (kasus 13 Nov: "Aman" padahal cukup 3 hari)
k = rangkaiKabar(dasar(287255, 1200000), null, kini);
assert.equal(k.uang.cukup, 'sekitar 3 hari');
assert.equal(k.uang.status, 'mulai_menipis');
assert.equal(rangkaiKabar(dasar(287255, 2500000), null, kini).uang.status, 'menipis');
assert.match(rangkaiKabar(dasar(120000, 0), null, kini).kalimat, /^Belum ada laporan posisi Raka\./);
// Transaksi untuk Ibu: tanpa pemasukan dan tanpa apa pun terkait tagihan/cicilan
const trx = [
  { nama: 'Warmindo', jumlah: 15000, jenis: 'Pengeluaran', kategori: 'Makanan & Minuman', akun: 'Cash', tanggal: '2026-11-13' },
  { nama: 'Sangu', jumlah: 500000, jenis: 'Pemasukan', kategori: 'Sangu', akun: 'Bank BRI' },
  { nama: 'Bayar cicilan HP', jumlah: 300000, jenis: 'Pengeluaran', kategori: 'Pengeluaran Lainnya', akun: 'Bank BRI' },
  { nama: 'Wifi pondok', jumlah: 100000, jenis: 'Pengeluaran', kategori: 'Pengeluaran Lainnya', akun: 'Dana' },
  { nama: 'Isi Gopay', jumlah: 50000, jenis: 'Transfer', kategori: '', akun: 'Bank BRI' },
  { nama: 'Netflix', jumlah: 54000, jenis: 'Pengeluaran', kategori: 'Langganan', akun: 'Gopay' },
];
const s = saringTransaksiIbu(trx, ['wifi pondok']);
assert.deepEqual(s.map((t) => t.nama), ['Warmindo', 'Isi Gopay']);
// kategori Rokok dan Tagihan & Cicilan disembunyikan
const lagi = saringTransaksiIbu([{ nama: 'Surya', jumlah: 30000, jenis: 'Pengeluaran', kategori: 'Rokok' },
  { nama: 'Dana Desember', jumlah: 1, jenis: 'Pengeluaran', kategori: 'Tagihan & Cicilan' },
  { nama: 'Nasi', jumlah: 1, jenis: 'Pengeluaran', kategori: 'Makanan & Minuman' }], []);
assert.deepEqual(lagi.map((t) => t.nama), ['Nasi']);
assert.equal(saringTransaksiIbu(trx, null), null); // daftar tagihan gagal dibaca -> tidak tampil sama sekali
console.log('OK');
