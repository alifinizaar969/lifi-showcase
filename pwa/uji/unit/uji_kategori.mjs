// Uji unit: pencocokan kategori transaksi yang longgar (huruf besar-kecil, variasi nama), tetapi tidak menebak asal.
import { cocokkanKategori, PILIHAN } from '../../src/aksi.js';
const cek = (k, v) => { if (!v) { console.log('GAGAL', k); process.exitCode = 1; } };
const masuk = PILIHAN.kategori_masuk, keluar = PILIHAN.kategori_keluar;
cek('persis', cocokkanKategori(masuk, 'Sangu') === 'Sangu');
cek('huruf kecil', cocokkanKategori(masuk, 'sangu') === 'Sangu');
cek('variasi: Sangu Bulanan', cocokkanKategori(masuk, 'Sangu Bulanan') === 'Sangu');
cek('variasi: bisyaroh tidak ditebak', cocokkanKategori(masuk, 'Bisyaroh') === '');
cek('tanda & dan spasi', cocokkanKategori(keluar, 'makanan dan minuman') === '' && cocokkanKategori(keluar, 'Makanan&Minuman') === 'Makanan & Minuman');
cek('kategori lain jenis tidak dipaksa', cocokkanKategori(keluar, 'Sangu') === '');
cek('kosong tidak cocok', cocokkanKategori(masuk, '') === '' && cocokkanKategori(masuk, undefined) === '');
cek('dua kandidat tidak ditebak', cocokkanKategori(['Belanja Bulanan', 'Belanja Harian'], 'Belanja') === '');
if (!process.exitCode) console.log('OK');
