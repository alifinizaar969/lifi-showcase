// Uji inti penggeseran sesi (tanpa server): rencanaGeser dan targetSelesai.
import assert from 'node:assert/strict';
import { rencanaGeser, targetSelesai, JEDA_AMAN } from '../../src/geser.js';
import { rencanakan } from '../../src/agent.js';

const M = 60000;
const jam = (tgl, hh, mm = 0) => Date.parse(`${tgl}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+07:00`);
const SEN = '2026-11-16', SEL = '2026-11-17';
const kini = jam(SEN, 8);
const dari = kini + 30 * M;
const ujung = kini + 10 * 86400000;
const jeda = (s) => [s.mulai - 15 * M, s.selesai + 15 * M];
let n = 0;
const ok = (nama, f) => { f(); n++; console.log('OK ', nama); };

// Tugas mendesak (deadline Rabu) butuh 300 menit; tugas longgar D (deadline Kamis depan) menempati Sen & Sel 20.00–21.30
const D = [
  { id: 'd1', tugas_id: 'D', mulai: jam(SEN, 20), selesai: jam(SEN, 21, 30), deadline: '2026-11-26' },
  { id: 'd2', tugas_id: 'D', mulai: jam(SEL, 20), selesai: jam(SEL, 21, 30), deadline: '2026-11-26' },
];
const U = { tugas_id: 'U', deadline: '2026-11-18', butuh: 300, perHari: {} };
const tanpa = rencanakan(D.map(jeda), dari, U.deadline, kini, U.butuh, {});

ok('tanpa geser: tugas mendesak kurang waktu', () => assert.ok(tanpa.kurang > 0));

let g = rencanaGeser({ dasar: [], donor: D, sesiTugas: { D: D.map((x) => x.mulai) }, tugas: U, dari, kini, ujung });
ok('dengan geser: kekurangan hilang', () => assert.equal(g.rencana.kurang, 0));
ok('sesi tugas longgar dipindah', () => assert.ok(g.pindah.length >= 1 && g.pindah.every((x) => x.tugas_id === 'D')));
ok('pindahan tetap sebelum target H-2 tugas longgar', () => {
  const t = targetSelesai('2026-11-26', kini);
  assert.ok(g.pindah.every((x) => x.baru.every((b) => b.selesai <= t)));
});
ok('pindahan tidak menabrak sesi baru tugas mendesak', () => {
  const baru = g.rencana.sesi;
  for (const x of g.pindah) for (const b of x.baru) for (const u of baru) assert.ok(b.selesai + 15 * M <= u.mulai || b.mulai >= u.selesai + 15 * M);
});
ok('durasi sesi pindahan sama dengan aslinya', () => {
  for (const x of g.pindah) assert.equal(x.baru.reduce((a, b) => a + (b.selesai - b.mulai), 0), x.selesai - x.mulai);
});

// deadline tugas lain LEBIH AWAL: bukan donor
const Dawal = D.map((x) => ({ ...x, deadline: '2026-11-17' }));
g = rencanaGeser({ dasar: [], donor: Dawal, sesiTugas: {}, tugas: U, dari, kini, ujung });
ok('tugas yang deadline-nya lebih awal tidak digeser', () => assert.equal(g.pindah.length, 0));

// tugas lain tidak akan keburu H-2 kalau dipindah: tidak diambil
const Dmepet = D.map((x) => ({ ...x, deadline: '2026-11-19' }));
g = rencanaGeser({ dasar: [], donor: Dmepet, sesiTugas: { D: Dmepet.map((x) => x.mulai) }, tugas: U, dari, kini, ujung });
ok('tidak mengorbankan tugas lain yang jadi telat', () => {
  const t = targetSelesai('2026-11-19', kini);
  assert.ok(g.pindah.every((x) => x.baru.every((b) => b.selesai <= t)));
});

// sesi yang mulai < 3 jam lagi tidak disentuh
const kiniSore = jam(SEN, 18);
g = rencanaGeser({ dasar: [], donor: D, sesiTugas: { D: D.map((x) => x.mulai) }, tugas: U, dari: kiniSore + 30 * M, kini: kiniSore, ujung });
ok('sesi yang mulai kurang dari 3 jam lagi tidak digeser', () => assert.ok(g.pindah.every((x) => x.mulai >= kiniSore + JEDA_AMAN)));

// maksimal sesi yang dipindah
const banyak = Array.from({ length: 8 }, (_, i) => ({ id: 'b' + i, tugas_id: 'B', mulai: jam(i < 4 ? SEN : SEL, i % 2 ? 16 : 20), selesai: jam(i < 4 ? SEN : SEL, i % 2 ? 17 : 21, i % 2 ? 0 : 30), deadline: '2026-11-27' }))
  .filter((x, i, a) => a.findIndex((y) => y.mulai === x.mulai) === i);
g = rencanaGeser({ dasar: [], donor: banyak, sesiTugas: { B: banyak.map((x) => x.mulai) }, tugas: { ...U, butuh: 600 }, dari, kini, ujung, maks: 2 });
ok('batas jumlah sesi yang dipindah dipatuhi', () => assert.ok(g.pindah.length <= 2));

// tidak perlu geser kalau sudah cukup
g = rencanaGeser({ dasar: [], donor: D, sesiTugas: {}, tugas: { ...U, butuh: 60 }, dari, kini, ujung });
ok('cukup tanpa geser: tidak ada yang dipindah', () => assert.equal(g.pindah.length, 0));

// mode dahulu: tugas X (deadline jauh) dimajukan, sesi tugas lain yang masih longgar digeser
const Y = [{ id: 'y1', tugas_id: 'Y', mulai: jam(SEN, 16), selesai: jam(SEN, 17), deadline: '2026-11-27' }];
g = rencanaGeser({ dasar: [], donor: Y, sesiTugas: { Y: [Y[0].mulai] }, tugas: { tugas_id: 'X', deadline: '2026-11-25', butuh: 60, perHari: {} }, dari, kini, ujung, mode: 'dahulu' });
ok('dahulukan: tugas menempati slot paling awal (Senin 16.00)', () => assert.equal(g.rencana.sesi[0].mulai, jam(SEN, 16)));
ok('dahulukan: sesi tugas lain dipindah', () => assert.equal(g.pindah.length, 1));

ok('targetSelesai = akhir H-2 untuk deadline tanggal', () => assert.equal(targetSelesai('2026-11-26', kini), jam('2026-11-25', 0)));
console.log(`SEMUA OK (${n} pemeriksaan)`);
