// Uji fungsi murni agent (tanpa server): cari waktu kosong, batas kerja, pengaman biaya.
import assert from 'node:assert/strict';
import { cariSlot, rencanakan, batasKerja, alasanTolak, hitungUsd, BATAS, tglWib } from '../../src/agent.js';

const M = 60000;
const jam = (tgl, hh, mm = 0) => Date.parse(`${tgl}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+07:00`);
const T = '2026-11-16'; // Senin

// 1. Senin kosong: 180 menit -> 16.00–17.00 lalu 20.00–21.30 (hanya jam produktif)
let r = cariSlot([], jam(T, 5), jam(T, 23), 180);
assert.deepEqual(r.sesi.map((s) => [s.mulai, s.selesai]), [[jam(T, 16), jam(T, 17)], [jam(T, 20), jam(T, 21, 30)]]);
assert.equal(r.kurang, 0);
// 2. Pagi/siang tidak pernah dipakai, meski kosong; sisa yang tak muat -> kurang
r = cariSlot([], jam(T, 6), jam(T, 23), 300);
assert.ok(r.sesi.every((s) => s.mulai >= jam(T, 16)));
assert.equal(r.kurang, 300 - 60 - 135);
// 3. Acara di jam produktif menggeser sesi; celah < 45 menit dilewati
r = cariSlot([[jam(T, 15, 45), jam(T, 16, 30)]], jam(T, 6), jam(T, 18), 60);
assert.equal(r.sesi.length, 0); assert.equal(r.kurang, 60);
// 4. Blok 2,5 jam: dua sesi dengan jeda 15 menit (90 + 45)
r = cariSlot([[jam(T, 16), jam(T, 17)]], jam(T, 6), jam(T, 23), 135);
assert.deepEqual(r.sesi.map((s) => [s.mulai, s.selesai]), [[jam(T, 20), jam(T, 21, 30)], [jam(T, 21, 45), jam(T, 22, 30)]]);
// 5. Tanpa batas harian; lintas hari mengikuti pola (Rabu 16–18, Kamis 16–17, Sabtu 13.30–16 & 20–22.30, Minggu 08–10)
r = cariSlot([], jam(T, 23), jam('2026-11-23', 0), 2000);
const pola = r.sesi.map((s) => new Date(s.mulai + 7 * 3600000).toISOString().slice(0, 16));
assert.ok(pola.includes('2026-11-18T16:00') && pola.includes('2026-11-19T16:00') && pola.includes('2026-11-21T13:30') && pola.includes('2026-11-22T08:00'));
assert.ok(!pola.some((p) => p.startsWith('2026-11-20T1')));
// 6. Tidak melewati batas
r = cariSlot([], jam(T, 6), jam(T, 21), 300);
assert.ok(r.sesi.every((s) => s.selesai <= jam(T, 21)));
// 6b. Disebar: 1 sesi per hari, sedini mungkin, selesai sebelum H-2 (deadline Sabtu 28 -> sebelum Kamis 26 berakhir)
const harinya = (rr) => rr.sesi.map((x) => tglWib(x.mulai));
r = rencanakan([], jam(T, 6), '2026-11-28', jam(T, 6), 180);
assert.equal(r.kurang, 0);
assert.equal(new Set(harinya(r)).size, harinya(r).length); // tidak ada dua sesi di hari yang sama
assert.equal(harinya(r)[0], T);
assert.ok(r.sesi.every((x) => x.selesai <= jam('2026-11-27', 0)));
// 6c. Mepet: boleh 2 sesi sehari (deadline Rabu 18, H-2 = Senin 16 -> hanya hari ini; 135 menit butuh dua blok Senin)
r = rencanakan([], jam(T, 6), '2026-11-18', jam(T, 6), 135);
assert.equal(r.kurang, 0); assert.ok(harinya(r).filter((d) => d === T).length === 2);
// 6d. Sudah ada sesi tugas ini hari ini -> sesi baru mulai besok
r = rencanakan([], jam(T, 6), '2026-11-28', jam(T, 6), 60, { [T]: 1 });
assert.notEqual(harinya(r)[0], T);
// 7. Batas kerja: deadline tanggal -> sebelum hari H; kalau sudah mepet -> hari H 21.00; deadline berjam -> 1 jam sebelumnya
assert.equal(batasKerja('2026-11-20', jam(T, 9)), jam('2026-11-20', 0));
assert.equal(batasKerja('2026-11-16', jam(T, 9)), jam(T, 21));
assert.equal(batasKerja('2026-11-18T10:00:00+07:00', jam(T, 9)), jam('2026-11-18', 9));
// 8. Pengaman biaya
const ok = { bulan_usd: 0, hari_usd: 0, jam_ini: 0 };
assert.equal(alasanTolak(ok), '');
assert.match(alasanTolak({ ...ok, hari_usd: BATAS.harian }), /hari ini/);
assert.match(alasanTolak({ ...ok, bulan_usd: BATAS.bulanan }), /bulan ini/);
assert.match(alasanTolak({ ...ok, jam_ini: BATAS.per_jam }), /satu jam/);
assert.ok(Math.abs(hitungUsd({ input_tokens: 1e6, output_tokens: 1e6 }) - 0.6) < 1e-9);
console.log('OK');
