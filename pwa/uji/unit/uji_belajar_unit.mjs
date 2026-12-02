// Uji fungsi murni belajar (tahap 3): slot dihindari, pengali perkiraan, geser jam tagih, saring usulan AI, perlu izin.
import assert from 'node:assert/strict';
import { slotDihindari, faktorBaru, geserKebiasaan, perluIzin } from '../../src/belajar.js';
import { cariSlot, slotDari, rencanakan, ATUR } from '../../src/agent.js';
import { validasi } from '../../src/atur.js';
import { jatahHarian } from '../../src/penjaga.js';

// 1. Slot gagal ≥3 dan ≥60%
const s = [...Array(3).fill({ slot: '1:960', ok: false }), { slot: '1:960', ok: true }, ...Array(3).fill({ slot: '2:1200', ok: false }), ...Array(3).fill({ slot: '2:1200', ok: true })];
assert.deepEqual(slotDihindari(s).map((x) => x.slot), ['1:960']);
// 2. Slot dihindari tidak dipakai cariSlot; slotDari Senin 16.15 = 1:960
const jam = (tgl, hh, mm = 0) => Date.parse(`${tgl}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+07:00`);
assert.equal(slotDari(jam('2026-11-16', 16, 15)), '1:960');
assert.equal(slotDari(jam('2026-11-16', 9)), null);
const r = cariSlot([], jam('2026-11-16', 6), jam('2026-11-16', 23), 60, {}, Infinity, new Set(['1:960']));
assert.equal(r.sesi[0].mulai, jam('2026-11-16', 20));
// 3. Pengali: butuh ≥3 searah, maks ±20% per langkah, batas 0.5–2
assert.equal(faktorBaru([0.5, 0.6, 0.55]), 0.8);
assert.equal(faktorBaru([1.6, 1.5, 1.7], 1.2), 1.44);
assert.equal(faktorBaru([0.5, 1.5, 0.6]), null);
assert.equal(faktorBaru([0.5, 0.6]), null);
// 4. Geser tagih: 3 terakhir terlambat ≥45 menit → kelipatan 15, maks 60
assert.equal(geserKebiasaan([50, 70, 95, 10]), 60);
assert.equal(geserKebiasaan([46, 50, 48]), 45);
assert.equal(geserKebiasaan([50, 20, 90]), 0);
// 5. Tombol pengaturan: batas wajar, jam di luar jam tenang, kunci terkunci ditolak, notif_jatah >6 perlu izin
assert.deepEqual(validasi('sesi_maks', 60), { nilai: 60, izin: false });
assert.ok(validasi('sesi_maks', 999).galat);
assert.ok(validasi('batas_biaya', 10).galat);
assert.ok(validasi('jadwal_jam:ringkasan_pagi', '23:30').galat);
assert.deepEqual(validasi('jadwal_jam:ringkasan_pagi', '7.15'), { nilai: '07:15', izin: false });
assert.equal(validasi('notif_jatah', 8).izin, true);
assert.deepEqual(validasi('kebiasaan_libur:abc', '4,4,9,1'), { nilai: '1,4', izin: false });
assert.ok(validasi('kebiasaan_libur:abc', '0,1,2,3,4,5,6').galat);
assert.equal(validasi('faktor:Pondok', 0.755).nilai, 0.76);
// 5b. Tombol dipakai agent: target H-n dan sesi per hari
ATUR.target_h = 0; ATUR.sesi_per_hari = 2;
const r2 = rencanakan([], jam('2026-11-16', 6), '2026-11-17', jam('2026-11-16', 6), 135);
assert.equal(r2.kurang, 0); // H-0: boleh sampai awal hari deadline
ATUR.target_h = 2; ATUR.sesi_per_hari = 1;
// 5c. Bobot jatah: weekend ×2 → jatah Sabtu lebih besar, total sisa tetap
const ang = new Map([['Makan', 3000000]]);
const jSab = jatahHarian({ tgl: '2026-11-28', transaksi: [], anggaran: ang, bobot: { 6: 2, 0: 2 } });
const jSen = jatahHarian({ tgl: '2026-11-23', transaksi: [], anggaran: ang, bobot: { 6: 2, 0: 2 } });
assert.equal(jSen.jatah, 300000); assert.equal(jSab.jatah, 1200000); // 3jt ÷ total bobot hari tersisa × bobot hari itu
// 6. Perlu izin: bidang sensitif, kalimat menyentuh pengaman, bidang yang kurang dipercaya
assert.equal(perluIzin({ bidang: 'uang', teks: 'x' }, new Set()), true);
assert.equal(perluIzin({ bidang: 'chat', teks: 'Matikan jam tenang malam' }, new Set()), true);
assert.equal(perluIzin({ bidang: 'chat', teks: 'Jawab lebih singkat' }, new Set(['chat'])), true);
assert.equal(perluIzin({ bidang: 'chat', teks: 'Jawab lebih singkat' }, new Set()), false);
console.log('OK');
