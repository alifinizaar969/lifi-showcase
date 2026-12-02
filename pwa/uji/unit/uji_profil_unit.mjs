// Uji unit: nama panggilan menggantikan "raka" di prompt, tanpa mengubah "rakadev99"; preferensi ikut
import { pakaiPanggilan } from '../../src/profil.js';
import { susunInstruksi } from '../../src/ai.js';
const cek = (k, v) => { if (!v) { console.log('GAGAL', k); process.exitCode = 1; } };
cek('ganti nama', pakaiPanggilan('Halo raka, repo rakadev99', 'bos') === 'Halo bos, repo rakadev99');
cek('bawaan tidak berubah', pakaiPanggilan('Halo raka', 'raka') === 'Halo raka');
const t = susunInstruksi({}, {}, [], false, [], 'skena', { panggilan: 'bos', nama_lengkap: 'Raka', preferensi: 'jawab singkat' });
cek('prompt pakai panggilan', t.includes('"bos"') && !/\braka\b/.test(t));
cek('prompt bawa preferensi', t.includes('jawab singkat') && t.includes('Nama lengkap pemilik: Raka'));
if (!process.exitCode) console.log('OK');
