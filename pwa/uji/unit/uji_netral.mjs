// Uji unit: mode Netral memakai gaya AI biasa, tanpa slang/pesantren/bercanda; mode lain tidak berubah
import { susunInstruksi } from '../../src/ai.js';
const cek = (k, v) => { if (!v) { console.log('GAGAL', k); process.exitCode = 1; } };
const p = { panggilan: 'bos', nama_lengkap: '', preferensi: '' };
const n = susunInstruksi({}, {}, [], false, [], 'netral', p);
cek('netral memuat gaya netral', n.includes('mode Netral'));
cek('netral tanpa slang skena', !n.includes('mode Skena') && !n.includes('gaskeun'));
cek('netral tanpa nuansa pesantren', !n.includes('hormati') && !n.includes('insyaAllah'));
cek('netral tanpa blok bercanda', !n.includes('Bercanda:'));
const s = susunInstruksi({}, {}, [], false, [], 'skena', p);
cek('skena tetap', s.includes('mode Skena') && s.includes('Bercanda:'));
const t = susunInstruksi({}, {}, [], false, [], 'santri', p);
cek('santri tetap', t.includes('mode Santri'));
if (!process.exitCode) console.log('OK');
