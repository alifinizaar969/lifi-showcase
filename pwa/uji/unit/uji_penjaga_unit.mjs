// Uji fungsi murni penjaga (tahap 2): ramalan akhir bulan, jatah harian, streak, tawaran meringankan.
import assert from 'node:assert/strict';
import { ramalan, jatahHarian, hitungStreak, perluRingankan, kalimatTabungan } from '../../src/penjaga.js';

const anggaran = new Map([['Makan', 600000], ['Rokok', 900000]]); // 1,5 jt / 30 hari = 50 rb/hari
const perkiraanMasuk = new Map([['Gaji', 1000000], ['Uang saku', 1000000]]);
const trx = [
  { tanggal: '2026-11-01', jenis: 'Pemasukan', kategori: 'Uang saku', jumlah: 400000 },
  { tanggal: '2026-11-02', jenis: 'Pemasukan', kategori: 'Lainnya', jumlah: 50000 },
  { tanggal: '2026-11-05', jenis: 'Pengeluaran', kategori: 'Makan', jumlah: 300000 },
  { tanggal: '2026-11-10', jenis: 'Pengeluaran', kategori: 'Tagihan & Cicilan', jumlah: 200000 },
  { tanggal: '2026-11-10', jenis: 'Tabungan', kategori: 'Dana Darurat', jumlah: 100000 },
  { tanggal: '2026-10-30', jenis: 'Pengeluaran', kategori: 'Makan', jumlah: 999999 }, // bulan lalu: diabaikan
];
// 1. Ramalan 20 Nov (10 hari tersisa): masuk = 400rb + 50rb + sisa perkiraan (1jt + 600rb) = 2,05jt
//    keluar = 500rb tercatat + 50rb x 10 hari + tagihan belum 100rb = 1,1jt -> sisa 950rb. Tabungan tidak dihitung keluar.
let r = ramalan({ tgl: '2026-11-20', transaksi: trx, anggaran, perkiraanMasuk, tagihanBelum: 100000 });
assert.equal(r.masuk, 2050000); assert.equal(r.keluar, 1100000); assert.equal(r.sisa, 950000); assert.equal(r.sisaHari, 10);
// 2. Pemasukan melebihi perkiraan tidak dikurangi
r = ramalan({ tgl: '2026-11-30', transaksi: [{ tanggal: '2026-11-01', jenis: 'Pemasukan', kategori: 'Gaji', jumlah: 1500000 }], anggaran, perkiraanMasuk });
assert.equal(r.masuk, 2500000); assert.equal(r.keluar, 0);
// 3. Jatah harian 20 Nov: anggaran 1,5jt − terpakai sebelum (300rb Makan; tagihan tidak dihitung) = 1,2jt / 11 hari
let j = jatahHarian({ tgl: '2026-11-20', transaksi: [...trx, { tanggal: '2026-11-20', jenis: 'Pengeluaran', kategori: 'Rokok', jumlah: 30000 }], anggaran });
assert.equal(j.jatah, Math.round(1200000 / 11)); assert.equal(j.hariIni, 30000); assert.equal(j.sisaHariSetelahIni, 10);
assert.equal(j.sisaAnggaran, 1170000);
// 4. Streak: sudah berturut-turut dari terbaru, libur dilewati, berhenti di terlewat
assert.equal(hitungStreak([{ status: 'ditagih' }, { status: 'sudah' }, { status: 'libur' }, { status: 'sudah' }, { status: 'terlewat' }, { status: 'sudah' }]), 2);
assert.equal(hitungStreak([{ status: 'lewati' }, { status: 'sudah' }]), 0);
// 5. Ringankan: 3 terakhir (tanpa libur) terlewat/lewati
assert.equal(perluRingankan([{ status: 'terlewat' }, { status: 'libur' }, { status: 'lewati' }, { status: 'terlewat' }]), true);
assert.equal(perluRingankan([{ status: 'terlewat' }, { status: 'sudah' }, { status: 'terlewat' }, { status: 'terlewat' }]), false);
assert.equal(perluRingankan([{ status: 'terlewat' }, { status: 'terlewat' }]), false);
// 6. Kemajuan tabungan: persen + kebutuhan per bulan sampai tenggat
assert.equal(kalimatTabungan([{ nama: 'Dana Darurat', terkumpul: 300000, target: 1500000, tenggat: '2027-05-01' }], '2026-11-15'),
  'Dana Darurat 20% (Rp300rb/Rp1,5jt), perlu ±Rp200rb/bulan');
assert.equal(kalimatTabungan([{ nama: 'X', terkumpul: 2000000, target: 1000000, tenggat: '' }], '2026-11-15'), 'X 100% (Rp2jt/Rp1jt)');
assert.equal(kalimatTabungan([], '2026-11-15'), '');
console.log('OK');
