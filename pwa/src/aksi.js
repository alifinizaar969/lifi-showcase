// Tahap 5: aksi Li-Fi. Tambah/ubah langsung ditulis saat Claude memanggil alat (dikonfirmasi di balasan chat);
// menghapus tetap lewat struk KONFIRMASI (pindah ke Sampah Notion, bisa dipulihkan).
import { ALAT_JADWAL, daftarJadwalUntukAI, rapikanUbahJadwal, jalankanUbahJadwal, batalkanUbahJadwal } from './jadwal.js';
import { ALAT_PENGINGAT, rapikanPengingat, jalankanPengingat, batalkanPengingat, daftarPengingat } from './pengingat.js';
import { kalenderSiap, acaraTanggal, buatAcara, hapusAcaraBuatanLifi, hapusAcaraKalender, ambilAcara, ubahAcaraKalender } from './google.js';
import { fetchNotion } from './jaringan.js';

import { DB_TUGAS, DB_TAGIHAN, DB_TRANSAKSI, DB_BUDGETING, DS_ACCOUNTS, DS_LAPORAN, DB_ARSIP, PAGE_PROFIL, PAGE_KONTEKS, PAGE_LIFI, DS_ARSIP } from './notion_id.js';
// getter: ID dibaca dari environment saat dipakai, bukan saat modul dimuat
const HALAMAN_KHUSUS = {
  get profil() { return [PAGE_PROFIL, 'Profil Saya']; },
  get konteks() { return [PAGE_KONTEKS, 'Konteks Pribadi']; },
};
const BATAS_BATAL = 10 * 60 * 1000; // tombol Batalkan berlaku 10 menit

export const PILIHAN = {
  kategori_keluar: ['Makanan & Minuman', 'Rokok', 'Transportasi', 'Belanja', 'Tagihan & Cicilan', 'Pengeluaran Lainnya'],
  kategori_masuk: ['Bisyarah', 'Sangu', 'Pemasukan Lainnya'],
  akun: ['Bank BRI', 'Dana', 'Gopay', 'Cash'],
  matkul: ['Rekayasa Perangkat Lunak', 'Basis Data', 'Pemrograman Berorientasi Objek', 'Sistem Informasi Manajemen', 'Analisis dan Perancangan Sistem'],
  kategori_tugas: ['Kuliah', 'Pondok', 'Freelance', 'Pribadi', 'Lainnya'],
  jenis_tugas: ['Individu', 'Kelompok', 'Kuis', 'UTS', 'UAS', 'Praktikum'],
  prioritas: ['Wajib', 'Penting', 'Bisa Ditunda'],
  jenis_tagihan: ['Listrik / Air', 'Internet / Pulsa', 'Kos / Sewa', 'Cicilan', 'Langganan', 'Kuliah', 'Lainnya'],
  berulang: ['Sekali Saja', 'Tiap Bulan', 'Tiap Tahun'],
};
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

// ------------------------------------------------------------------ definisi alat untuk Claude
export function daftarAlat(env) {
  const tanggal = { type: 'string', description: 'Tanggal YYYY-MM-DD (WIB)' };
  const alat = [
    {
      name: 'catat_transaksi',
      description: 'Catat pengeluaran/pemasukan ke Catatan Uang di Notion (langsung ditulis). Pakai juga untuk nota/bukti transfer dari gambar.',
      input_schema: {
        type: 'object',
        properties: {
          jenis: { type: 'string', enum: ['Pengeluaran', 'Pemasukan'] },
          nama: { type: 'string', description: 'Keterangan singkat, mis. nama toko/barang' },
          jumlah: { type: 'number', description: 'Nominal rupiah, angka bulat' },
          kategori: { type: 'string', enum: [...PILIHAN.kategori_keluar, ...PILIHAN.kategori_masuk] },
          akun: { type: 'string', enum: PILIHAN.akun, description: 'Metode bayar/akun. Kalau tidak disebut, tebak dari konteks atau pilih Cash.' },
          tanggal,
        },
        required: ['jenis', 'nama', 'jumlah', 'kategori', 'akun'],
      },
    },
    {
      name: 'tambah_tugas',
      description: 'Tambah tugas baru (langsung ditulis) di Notion: kuliah, pondok, freelance, pribadi, atau lainnya. matkul dan jenis hanya untuk kategori Kuliah.',
      input_schema: {
        type: 'object',
        properties: {
          nama: { type: 'string' },
          kategori: { type: 'string', enum: PILIHAN.kategori_tugas },
          matkul: { type: 'string', enum: PILIHAN.matkul },
          jenis: { type: 'string', enum: PILIHAN.jenis_tugas },
          deadline: tanggal,
          prioritas: { type: 'string', enum: PILIHAN.prioritas },
          catatan: { type: 'string' },
        },
        required: ['nama', 'kategori', 'deadline'],
      },
    },
    {
      name: 'selesaikan_tugas',
      description: 'Langsung menandai tugas sebagai Selesai. Pakai id dari DATA KONTEKS tugas_belum_selesai.',
      input_schema: { type: 'object', properties: { tugas_id: { type: 'string' } }, required: ['tugas_id'] },
    },
    {
      name: 'tambah_tagihan',
      description: 'Tambah tagihan baru (langsung ditulis) di Daftar Tagihan Notion.',
      input_schema: {
        type: 'object',
        properties: {
          nama: { type: 'string' },
          jumlah: { type: 'number' },
          jatuh_tempo: tanggal,
          jenis: { type: 'string', enum: PILIHAN.jenis_tagihan },
          berulang: { type: 'string', enum: PILIHAN.berulang },
        },
        required: ['nama', 'jumlah', 'jatuh_tempo'],
      },
    },
    {
      name: 'lunasi_tagihan',
      description: 'Langsung menandai tagihan sebagai Lunas dan sekaligus mencatat pengeluarannya (kategori Tagihan & Cicilan). Pakai id dari DATA KONTEKS tagihan. Akun pembayaran WAJIB: kalau raka belum menyebutnya, tanyakan dulu.',
      input_schema: {
        type: 'object',
        properties: { tagihan_id: { type: 'string' }, akun: { type: 'string', enum: PILIHAN.akun, description: 'Dibayar dari akun mana' } },
        required: ['tagihan_id', 'akun'],
      },
    },
  ];
  const opsional = (props) => ({ type: 'object', properties: props });
  alat.push(
    {
      name: 'lihat_keuangan',
      description: 'Baca keuangan dari Notion (langsung dijalankan, hanya membaca): SALDO SEKARANG tiap akun dan totalnya (kolom Sisa Saldo, sama dengan dasbor), plus ringkasan satu bulan: total pengeluaran/pemasukan, per kategori dibanding anggaran, arus per akun, dan daftar transaksi beserta id. Pakai untuk pertanyaan saldo, rekap, dan mencari id transaksi sebelum ubah_transaksi.',
      input_schema: {
        type: 'object',
        properties: {
          bulan: { type: 'string', description: 'YYYY-MM, kosongkan untuk bulan ini' },
          cari: { type: 'string', description: 'Opsional: kata di keterangan transaksi, mis. "parkir"' },
        },
      },
    },
    {
      name: 'baca_notion',
      description: 'Baca isi Notion raka yang lain (langsung dijalankan, hanya membaca), mis. database Tempat Favorit atau halaman apa pun yang dibagikan ke Li-Fi. Tanpa id: cari halaman/database berdasarkan judul ("cari" kosong = tampilkan semua). Dengan id: halaman → properti + isi teks; database → daftar baris (pakai "cari" untuk menyaring judul baris). Untuk uang pakai lihat_keuangan.',
      input_schema: opsional({
        cari: { type: 'string', description: 'Kata di judul, mis. "Tempat Favorit" atau "Lentera"' },
        id: { type: 'string', description: 'id atau tautan halaman/database dari hasil sebelumnya' },
      }),
    },
    {
      name: 'ubah_tugas',
      description: 'Langsung mengubah tugas yang sudah ada. Isi hanya kolom yang berubah. Pakai id dari DATA KONTEKS tugas_belum_selesai.',
      input_schema: {
        ...opsional({
          tugas_id: { type: 'string' }, nama: { type: 'string' }, kategori: { type: 'string', enum: PILIHAN.kategori_tugas }, matkul: { type: 'string', enum: PILIHAN.matkul },
          jenis: { type: 'string', enum: PILIHAN.jenis_tugas }, deadline: tanggal, prioritas: { type: 'string', enum: PILIHAN.prioritas }, catatan: { type: 'string' },
        }),
        required: ['tugas_id'],
      },
    },
    {
      name: 'ubah_tagihan',
      description: 'Langsung mengubah tagihan yang sudah ada. Isi hanya kolom yang berubah. Pakai id dari DATA KONTEKS tagihan.',
      input_schema: {
        ...opsional({
          tagihan_id: { type: 'string' }, nama: { type: 'string' }, jumlah: { type: 'number' }, jatuh_tempo: tanggal,
          jenis: { type: 'string', enum: PILIHAN.jenis_tagihan }, berulang: { type: 'string', enum: PILIHAN.berulang },
        }),
        required: ['tagihan_id'],
      },
    },
    {
      name: 'ubah_transaksi',
      description: 'Langsung mengubah transaksi yang sudah tercatat. Isi hanya kolom yang berubah. Cari id-nya dulu dengan lihat_keuangan. Jenis transaksi (pengeluaran/pemasukan) tidak bisa diubah.',
      input_schema: {
        ...opsional({
          transaksi_id: { type: 'string' }, nama: { type: 'string' }, jumlah: { type: 'number' },
          kategori: { type: 'string', enum: [...PILIHAN.kategori_keluar, ...PILIHAN.kategori_masuk] }, akun: { type: 'string', enum: PILIHAN.akun }, tanggal,
        }),
        required: ['transaksi_id'],
      },
    },
  );
  alat.push({
    name: 'tambah_data_diri',
    description: 'Langsung menambah satu baris baru ke Profil Saya atau Konteks Pribadi di Notion, di bawah judul bagian yang sudah ada (lihat "## ..." di DATA KONTEKS profil / konteks_pribadi). Pakai hanya kalau raka minta menyimpan/mencatat info tentang dirinya atau orang dekatnya ke Notion. Untuk MENGUBAH baris yang sudah ada, pakai ubah_isi_halaman.',
    input_schema: {
      type: 'object',
      properties: {
        halaman: { type: 'string', enum: ['profil', 'konteks'], description: 'profil = Profil Saya (identitas, rutinitas, hobi, musik); konteks = Konteks Pribadi (orang terdekat, kebiasaan, rencana, lainnya). Default profil.' },
        bagian: { type: 'string', description: 'Nama judul bagian di Profil Saya, mis. "Identitas" atau "Musik"' },
        isi: { type: 'string', description: 'Satu kalimat/baris data diri, ditulis rapi seperti baris lain di profil' },
      },
      required: ['bagian', 'isi'],
    },
  });
  alat.push(
    {
      name: 'tambah_baris_notion',
      description: 'Langsung menambah SATU baris baru ke database Notion di dalam halaman Li-Fi, mis. Tempat Favorit. Ambil id database dan nama kolom dari baca_notion dulu. Opsi pilihan baru boleh (akan dibuat di Notion). Bukan untuk uang/tugas/tagihan (pakai alat khususnya).',
      input_schema: {
        type: 'object',
        properties: {
          database: { type: 'string', description: 'id database dari baca_notion' },
          kolom: { type: 'object', description: 'Nama kolom persis → nilai. Contoh {"Nama":"Kopi Klotok","Jenis":"Lainnya","Cocok untuk":["Ngopi santai"]}. Tanggal YYYY-MM-DD, centang true/false.' },
        },
        required: ['database', 'kolom'],
      },
    },
    {
      name: 'atur_pelajaran',
      description: 'Langsung mematikan, menyalakan lagi, menerapkan, atau menolak SATU pelajaran agent Li-Fi (DATA KONTEKS pelajaran_dari_pengalaman / agent_penjaga, atau daftar di Dasbor). Pakai saat raka minta "batalin pelajaran yang soal X", "terapkan usulan itu", dsb. id = 8 huruf pertama id pelajaran.',
      input_schema: {
        type: 'object',
        properties: { id: { type: 'string' }, tindak: { type: 'string', enum: ['matikan', 'aktifkan', 'terapkan', 'tolak'] } },
        required: ['id', 'tindak'],
      },
    },
    {
      name: 'ubah_anggaran',
      description: 'Langsung mengubah batas anggaran BULANAN satu kategori di Budgeting Notion (kolom Nilai Budget), hanya setelah raka jelas memutuskan angkanya. Untuk diskusi/simulasi pakai lihat_keuangan dulu, jangan langsung ubah. Hanya angka batas; kategori tidak bisa dibuat, dihapus, atau diganti nama. Tagihan & Cicilan tidak punya batas tetap.',
      input_schema: {
        type: 'object',
        properties: {
          kategori: { type: 'string', description: 'Nama kategori persis seperti di Budgeting, mis. Makanan & Minuman, Rokok, Transportasi, Belanja, Pengeluaran Lainnya, Dana Darurat' },
          nilai: { type: 'number', description: 'Batas baru per bulan dalam rupiah' },
        },
        required: ['kategori', 'nilai'],
      },
    },
    {
      name: 'ubah_baris_notion',
      description: 'Langsung mengubah kolom pada SATU baris database Notion di dalam halaman Li-Fi, mis. satu tempat di Tempat Favorit. Ambil id baris dari baca_notion dulu. Isi hanya kolom yang berubah. Bukan untuk uang/tugas/tagihan.',
      input_schema: {
        type: 'object',
        properties: {
          baris: { type: 'string', description: 'id baris dari baca_notion' },
          kolom: { type: 'object', description: 'Nama kolom persis → nilai baru' },
        },
        required: ['baris', 'kolom'],
      },
    },
    {
      name: 'ubah_isi_halaman',
      description: 'Langsung mengganti SATU baris teks yang sudah ada di halaman Notion di dalam halaman Li-Fi (Profil Saya, Konteks Pribadi, atau halaman lain). Baris dicari dari potongan teks lamanya.',
      input_schema: {
        type: 'object',
        properties: {
          halaman: { type: 'string', description: '"profil", "konteks", atau id halaman dari baca_notion' },
          teks_lama: { type: 'string', description: 'Potongan teks baris yang mau diganti, cukup unik, mis. "Tinggal:"' },
          teks_baru: { type: 'string', description: 'Isi LENGKAP baris pengganti, mis. "Tinggal: Kota Contoh"' },
        },
        required: ['halaman', 'teks_lama', 'teks_baru'],
      },
    },
  );
  alat.push(
    {
      name: 'hapus_data_notion',
      description: 'Usulkan MENGHAPUS SATU data (struk merah; pindah ke Sampah Notion, bisa dipulihkan 30 hari): transaksi, tugas, tagihan, atau baris database di halaman Li-Fi (mis. Tempat Favorit). Hanya kalau raka jelas minta menghapus. id dari lihat_keuangan, DATA KONTEKS, atau baca_notion. Satu struk per data; banyak data = banyak struk (maks 10).',
      input_schema: { type: 'object', properties: { id: { type: 'string', description: 'id data/baris yang dihapus' } }, required: ['id'] },
    },
    {
      name: 'hapus_baris_halaman',
      description: 'Usulkan MENGHAPUS SATU baris teks di Profil Saya, Konteks Pribadi, atau halaman lain di dalam Li-Fi (struk merah). Baris dicari dari potongan teksnya (harus unik). Judul bagian dan halaman utuh tidak bisa dihapus.',
      input_schema: {
        type: 'object',
        properties: {
          halaman: { type: 'string', description: '"profil", "konteks", atau id halaman dari baca_notion' },
          teks: { type: 'string', description: 'Potongan teks baris yang dihapus, cukup unik' },
        },
        required: ['halaman', 'teks'],
      },
    },
    {
      name: 'usul_fitur',
      description: 'Usulkan SATU fitur/perubahan Li-Fi sebagai GitHub Issue di repo Li-Fi (struk; Issue baru dibuat setelah raka menekan Konfirmasi, bisa dibatalkan 10 menit = Issue ditutup). '
        + 'Hanya kalau raka minta ide/keluhan/perubahan aplikasi dicatat jadi usulan. Isi TANPA data pribadi: tanpa nominal uang, lokasi, nama orang, atau isi curhat; tulis masalahnya secara umum.',
      input_schema: {
        type: 'object',
        properties: {
          judul: { type: 'string', description: 'Ringkas, ≤100 karakter, mis. "Tombol Lunas di notifikasi ikut mencatat pengeluaran"' },
          isi: { type: 'string', description: 'Masalah, usulan, dan cara kerja yang dibayangkan (≤2000 karakter)' },
        },
        required: ['judul', 'isi'],
      },
    },
  );
  alat.push(...ALAT_PENGINGAT, ...ALAT_JADWAL);
  if (kalenderSiap(env)) {
    alat.push(
      {
        name: 'ubah_acara',
        description: 'Langsung mengubah SATU acara Google Calendar yang sudah ada: judul, tanggal, jam, atau lokasi. Ambil acara_id dari lihat_jadwal dulu. Untuk acara berulang, hanya kejadian di tanggal itu yang berubah. Isi hanya kolom yang berubah.',
        input_schema: {
          type: 'object',
          properties: {
            acara_id: { type: 'string' }, judul: { type: 'string' }, tanggal,
            jam_mulai: { type: 'string', description: 'HH:MM (24 jam, WIB)' },
            jam_selesai: { type: 'string', description: 'HH:MM (24 jam, WIB)' },
            lokasi: { type: 'string' },
          },
          required: ['acara_id'],
        },
      },
    );
    alat.push(
      {
        name: 'lihat_jadwal',
        description: 'Baca acara Google Calendar raka pada satu tanggal, lengkap dengan jam mulai dan selesai (langsung dijalankan, hanya membaca). Pakai untuk SEMUA pertanyaan jadwal/agenda/waktu kosong yang belum lengkap di DATA KONTEKS (tanggal lain, jam selesai), dan sebelum membuat kuliah pengganti.',
        input_schema: { type: 'object', properties: { tanggal }, required: ['tanggal'] },
      },
      {
        name: 'hapus_acara',
        description: 'Usulkan MENGHAPUS SATU acara Google Calendar (struk merah, baru terhapus setelah raka menekan KONFIRMASI). Hanya kalau dia jelas minta menghapus/membatalkan acara. Ambil acara_id dari lihat_jadwal dulu. Untuk acara berulang, hanya kejadian di tanggal itu yang terhapus; rangkaiannya tetap. Satu struk per acara.',
        input_schema: { type: 'object', properties: { acara_id: { type: 'string' } }, required: ['acara_id'] },
      },
      {
        name: 'buat_acara',
        description: 'Buat SATU acara baru (tidak berulang) di Google Calendar, termasuk kuliah pengganti (judul diberi akhiran "(pengganti)", lokasi dan durasi sama dengan kuliah asli). Jadwal tidak pernah dihapus. Untuk laporan kuliah libur, JANGAN buat acara; cukup tanggapi di chat. Menghapus acara hanya lewat hapus_acara.',
        input_schema: {
          type: 'object',
          properties: {
            judul: { type: 'string' },
            tanggal,
            jam_mulai: { type: 'string', description: 'HH:MM (24 jam, WIB)' },
            jam_selesai: { type: 'string', description: 'HH:MM (24 jam, WIB)' },
            lokasi: { type: 'string' },
            catatan: { type: 'string' },
          },
          required: ['judul', 'tanggal', 'jam_mulai', 'jam_selesai'],
        },
      },
    );
  }
  return alat;
}

export const ALAT_AKSI = ['catat_transaksi', 'tambah_tugas', 'selesaikan_tugas', 'tambah_tagihan', 'lunasi_tagihan', 'buat_acara',
  'ubah_tugas', 'ubah_tagihan', 'ubah_transaksi', 'ubah_acara', 'tambah_data_diri', 'tambah_baris_notion', 'ubah_baris_notion', 'ubah_isi_halaman',
  'ubah_anggaran', 'atur_pelajaran', 'hapus_data_notion', 'hapus_baris_halaman', 'hapus_acara', 'buat_pengingat', 'hapus_pengingat', 'ubah_jadwal_lifi', 'ajak_teman', 'geser_sesi_kerja', 'kosongkan_waktu', 'dahulukan_tugas', 'usul_fitur'];
export const ALAT_HAPUS = ['hapus_data_notion', 'hapus_baris_halaman', 'hapus_acara'];
export const PERLU_KONFIRMASI = [...ALAT_HAPUS, 'hapus_pengingat', 'ajak_teman', 'usul_fitur'];

// Alat yang langsung dijalankan (hanya membaca)
export async function jalankanAlatBaca(env, nama, input) {
  if (nama === 'lihat_jadwal') {
    const tgl = cekTanggal(input.tanggal);
    if (!tgl) return 'Tanggal tidak valid.';
    const acara = await acaraTanggal(env, tgl);
    return acara.length ? JSON.stringify(acara) : 'Tidak ada acara di tanggal itu.';
  }
  if (nama === 'lihat_keuangan') return JSON.stringify(await ringkasanKeuangan(env, input || {}));
  if (nama === 'baca_notion') return JSON.stringify(await bacaNotion(env, input || {}));
  if (nama === 'lihat_jadwal_lifi') return JSON.stringify(await daftarJadwalUntukAI(env));
  if (nama === 'lihat_sesi_kerja') return (await import('./geser.js')).lihatSesiKerja(env, input || {});
  if (nama === 'lihat_kerja_agent') return (await import('./agent.js')).lihatKerjaAgent(env, input || {});
  if (nama === 'lihat_pengingat') { const p = await daftarPengingat(env); return p.length ? JSON.stringify(p.map(({ waktu, ...x }) => x)) : 'Belum ada pengingat aktif.'; }
  return 'Alat tidak dikenal.';
}

// ------------------------------------------------------------------ normalisasi & validasi (dipakai saat usul dan saat KONFIRMASI)
function cekTanggal(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? '' : s;
}

function cekJam(s) {
  const m = String(s || '').trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!m || +m[1] > 23 || +m[2] > 59) return '';
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}

// Cocokkan kategori tanpa peduli huruf besar-kecil dan tanda baca; "Sangu Bulanan" tetap Sangu. Tidak cocok / ambigu = '' (jangan menebak).
export function cocokkanKategori(daftar, nilai) {
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const n = norm(nilai);
  if (!n) return '';
  const persis = daftar.find((k) => norm(k) === n);
  if (persis) return persis;
  const mirip = daftar.filter((k) => norm(k).length >= 4 && n.includes(norm(k)));
  return mirip.length === 1 ? mirip[0] : '';
}
const pilih = (daftar, nilai, cadangan) => (daftar.includes(nilai) ? nilai : cadangan);
const teksPendek = (s, n = 200) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
export const hariIniWib = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

export async function rapikanData(env, jenis, d) {
  d = d || {};
  if (jenis === 'catat_transaksi') {
    const masuk = d.jenis === 'Pemasukan';
    const jumlah = Math.round(Number(String(d.jumlah).replace(/[^\d.-]/g, '')));
    if (!(jumlah > 0)) throw new Error('Jumlah harus lebih dari 0.');
    const nama = teksPendek(d.nama, 120);
    if (!nama) throw new Error('Keterangan transaksi kosong.');
    const daftarKategori = masuk ? PILIHAN.kategori_masuk : PILIHAN.kategori_keluar;
    const kategori = cocokkanKategori(daftarKategori, d.kategori);
    if (!kategori) throw new Error(`Kategori "${teksPendek(d.kategori, 40)}" tidak cocok untuk ${masuk ? 'pemasukan' : 'pengeluaran'}. Transaksi BELUM dicatat. Tanyakan ke raka kategorinya (pilihan: ${daftarKategori.join(', ')}).`);
    return {
      jenis: masuk ? 'Pemasukan' : 'Pengeluaran',
      nama,
      jumlah,
      kategori,
      akun: pilih(PILIHAN.akun, d.akun, 'Cash'),
      tanggal: cekTanggal(d.tanggal) || hariIniWib(),
    };
  }
  if (jenis === 'tambah_tugas') {
    const nama = teksPendek(d.nama, 150);
    if (!nama) throw new Error('Nama tugas kosong.');
    const deadline = cekTanggal(d.deadline);
    if (!deadline) throw new Error('Deadline tidak valid.');
    // Tugas lama (sebelum ada kategori) selalu kuliah; matkul tanpa kategori berarti kuliah.
    const kategori = pilih(PILIHAN.kategori_tugas, d.kategori, PILIHAN.matkul.includes(d.matkul) ? 'Kuliah' : 'Lainnya');
    const kuliah = kategori === 'Kuliah';
    return {
      nama,
      kategori,
      matkul: kuliah ? pilih(PILIHAN.matkul, d.matkul, '') : '',
      jenis: kuliah ? pilih(PILIHAN.jenis_tugas, d.jenis, 'Individu') : pilih(PILIHAN.jenis_tugas, d.jenis, ''),
      deadline,
      prioritas: pilih(PILIHAN.prioritas, d.prioritas, 'Penting'),
      catatan: teksPendek(d.catatan, 500),
    };
  }
  if (jenis === 'selesaikan_tugas') {
    const p = await ambilHalaman(env, d.tugas_id, DB_TUGAS, 'tugas');
    return { tugas_id: p.id, nama: teks(p.properties['Nama Tugas']) || 'Tugas' };
  }
  if (jenis === 'tambah_tagihan') {
    const nama = teksPendek(d.nama, 120);
    if (!nama) throw new Error('Nama tagihan kosong.');
    const jumlah = Math.round(Number(String(d.jumlah).replace(/[^\d.-]/g, '')));
    if (!(jumlah > 0)) throw new Error('Jumlah harus lebih dari 0.');
    const jatuh = cekTanggal(d.jatuh_tempo);
    if (!jatuh) throw new Error('Tanggal jatuh tempo tidak valid.');
    return { nama, jumlah, jatuh_tempo: jatuh, jenis: pilih(PILIHAN.jenis_tagihan, d.jenis, 'Lainnya'), berulang: pilih(PILIHAN.berulang, d.berulang, 'Sekali Saja') };
  }
  if (jenis === 'lunasi_tagihan') {
    const p = await ambilHalaman(env, d.tagihan_id, DB_TAGIHAN, 'tagihan');
    const akun = PILIHAN.akun.includes(d.akun) ? d.akun : '';
    // Melunasi = uang keluar: akun wajib supaya pengeluarannya bisa dicatat. Tombol notifikasi (tanpa akun) hanya mencentang Lunas.
    if (!akun && !d.tanpa_transaksi) throw new Error(`Dibayar dari akun mana? Tagihan BELUM dilunasi. Tanyakan ke raka (pilihan: ${PILIHAN.akun.join(', ')}).`);
    return {
      tagihan_id: p.id,
      nama: teks(p.properties['Nama Tagihan']) || 'Tagihan',
      jumlah: Number(teks(p.properties.Jumlah)) || 0,
      akun,
      ...(d.tanpa_transaksi ? { tanpa_transaksi: true } : {}),
    };
  }
  if (jenis === 'buat_acara') {
    if (!kalenderSiap(env)) throw new Error('Google Calendar belum tersambung.');
    const judul = teksPendek(d.judul, 150);
    const tanggal = cekTanggal(d.tanggal);
    const mulai = cekJam(d.jam_mulai);
    const selesai = cekJam(d.jam_selesai);
    if (!judul || !tanggal || !mulai || !selesai) throw new Error('Judul, tanggal, atau jam acara belum lengkap.');
    if (selesai <= mulai) throw new Error('Jam selesai harus setelah jam mulai.');
    return { judul, tanggal, jam_mulai: mulai, jam_selesai: selesai, lokasi: teksPendek(d.lokasi, 150), catatan: teksPendek(d.catatan, 500) };
  }
  if (UBAH[jenis]) return rapikanUbah(env, jenis, d);
  if (jenis === 'ubah_acara') return rapikanUbahAcara(env, d);
  if (jenis === 'hapus_acara') return rapikanHapusAcara(env, d);
  if (jenis === 'ubah_anggaran') return rapikanUbahAnggaran(env, d);
  if (jenis === 'atur_pelajaran') {
    const id = String(d.id || '').trim().toLowerCase();
    if (!/^[0-9a-f-]{8,36}$/.test(id) || !['matikan', 'aktifkan', 'terapkan', 'tolak'].includes(d.tindak)) throw new Error('id atau tindakan pelajaran tidak valid.');
    const p = await env.DB.prepare('SELECT id, teks, status FROM agent_pelajaran WHERE id LIKE ?').bind(id.slice(0, 8) + '%').first();
    if (!p) throw new Error('Pelajaran tidak ditemukan.');
    return { id: p.id, tindak: d.tindak, status_sebelum: p.status, nama: `Pelajaran: ${p.teks.slice(0, 60)}`,
      perubahan: [{ k: 'status', label: 'Status', lama: p.status, baru: d.tindak, tipe: 'teks' }] };
  }
  if (jenis === 'usul_fitur') {
    const judul = String(d.judul || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    const isi = String(d.isi || '').trim().slice(0, 2000);
    if (judul.length < 5) throw new Error('Judul usulan terlalu pendek.');
    if (isi.length < 20) throw new Error('Isi usulan terlalu pendek; tulis masalah, usulan, dan cara kerjanya.');
    // impor dinamis: belajar.js → agent.js → dasbor.js → aksi.js (lingkaran impor)
    await (await import('./belajar.js')).cekUsulChat(env, judul);
    return { judul, isi };
  }
  if (jenis === 'tambah_data_diri') return rapikanDataDiri(env, d);
  if (jenis === 'tambah_baris_notion') return rapikanTambahBaris(env, d);
  if (jenis === 'ubah_baris_notion') return rapikanUbahBaris(env, d);
  if (jenis === 'ubah_isi_halaman') return rapikanUbahIsi(env, d);
  if (jenis === 'buat_pengingat' || jenis === 'hapus_pengingat') return rapikanPengingat(env, jenis, d);
  // impor dinamis: ajakan.js → push.js → aksi.js (lingkaran impor)
  if (jenis === 'ajak_teman') return (await import('./ajakan.js')).rapikanAjakTeman(env, d);
  if (['geser_sesi_kerja', 'kosongkan_waktu', 'dahulukan_tugas'].includes(jenis)) return (await import('./geser.js')).rapikanGeserChat(env, jenis, d);
  if (jenis === 'ubah_jadwal_lifi') return rapikanUbahJadwal(env, d);
  if (jenis === 'hapus_data_notion') return rapikanHapusData(env, d);
  if (jenis === 'hapus_baris_halaman') return rapikanHapusBaris(env, d);
  throw new Error('Aksi tidak dikenal.');
}

// ------------------------------------------------------------------ mengubah data yang sudah ada (tahap 8)
// Kolom: [properti Notion, tipe, label struk, pilihan sah (opsional)]
const UBAH = {
  ubah_tugas: { db: DB_TUGAS, label: 'tugas', idKey: 'tugas_id', judulProp: 'Nama Tugas', kolom: {
    nama: ['Nama Tugas', 'title', 'Tugas'], kategori: ['Kategori', 'select', 'Kategori', PILIHAN.kategori_tugas], matkul: ['Mata Kuliah', 'select', 'Matkul', PILIHAN.matkul],
    jenis: ['Jenis', 'select', 'Jenis', PILIHAN.jenis_tugas], deadline: ['Deadline', 'date', 'Deadline'],
    prioritas: ['Prioritas', 'select', 'Prioritas', PILIHAN.prioritas], catatan: ['Catatan', 'rich_text', 'Catatan'] } },
  ubah_tagihan: { db: DB_TAGIHAN, label: 'tagihan', idKey: 'tagihan_id', judulProp: 'Nama Tagihan', kolom: {
    nama: ['Nama Tagihan', 'title', 'Tagihan'], jumlah: ['Jumlah', 'number', 'Jumlah'], jatuh_tempo: ['Jatuh Tempo', 'date', 'Jatuh tempo'],
    jenis: ['Jenis', 'select', 'Jenis', PILIHAN.jenis_tagihan], berulang: ['Berulang', 'select', 'Berulang', PILIHAN.berulang] } },
  ubah_transaksi: { db: DB_TRANSAKSI, label: 'transaksi', idKey: 'transaksi_id', judulProp: 'Name', kolom: {
    nama: ['Name', 'title', 'Keterangan'], jumlah: ['Jumlah', 'number', 'Nominal'], tanggal: ['Date', 'date', 'Tanggal'],
    kategori: ['Kategori', 'kategori', 'Kategori'], akun: ['', 'akun', 'Akun', PILIHAN.akun] } },
};

async function rapikanUbah(env, jenis, d) {
  const def = UBAH[jenis];
  const p = await ambilHalaman(env, d[def.idKey], def.db, def.label);
  const pr = p.properties;
  const masuk = jenis === 'ubah_transaksi' && teks(pr['Jenis Transaksi']) === 'Pemasukan';
  const minta = d.baru && typeof d.baru === 'object' ? d.baru : d; // menerima input alat atau hasil rapikan sebelumnya
  const peta = jenis === 'ubah_transaksi' ? await petaRelasi(env) : null;
  const baru = {};
  const perubahan = [];
  for (const [k, [prop, tipe, label, pilihan]] of Object.entries(def.kolom)) {
    if (minta[k] === undefined || minta[k] === null || minta[k] === '') continue;
    let nilai;
    let lama;
    if (tipe === 'title' || tipe === 'rich_text') {
      nilai = teksPendek(minta[k], tipe === 'title' ? 150 : 500);
      lama = teks(pr[prop]);
    } else if (tipe === 'number') {
      nilai = Math.round(Number(String(minta[k]).replace(/[^\d.-]/g, '')));
      if (!(nilai > 0)) throw new Error(`${label} harus lebih dari 0.`);
      lama = teks(pr[prop]);
    } else if (tipe === 'date') {
      nilai = cekTanggal(minta[k]);
      if (!nilai) throw new Error(`${label} tidak valid.`);
      lama = (pr[prop] && pr[prop].date && pr[prop].date.start) || '';
    } else if (tipe === 'select') {
      if (!pilihan.includes(minta[k])) throw new Error(`${label} "${minta[k]}" tidak dikenal.`);
      nilai = minta[k];
      lama = teks(pr[prop]);
    } else if (tipe === 'kategori') {
      const sah = masuk ? PILIHAN.kategori_masuk : PILIHAN.kategori_keluar;
      if (!sah.includes(minta[k])) throw new Error(`Kategori "${minta[k]}" tidak cocok untuk ${masuk ? 'pemasukan' : 'pengeluaran'}.`);
      nilai = minta[k];
      lama = namaRelasi(pr.Kategori, peta.kategori);
    } else if (tipe === 'akun') {
      if (!pilihan.includes(minta[k])) throw new Error(`Akun "${minta[k]}" tidak dikenal.`);
      nilai = minta[k];
      lama = namaRelasi(pr[masuk ? 'Accounts Tujuan' : 'Dari Accounts'], peta.akun);
    }
    if (String(nilai) === String(lama)) continue;
    baru[k] = nilai;
    perubahan.push({ k, label, lama: lama === '' ? '' : lama, baru: nilai, tipe: tipe === 'number' ? 'uang' : tipe === 'date' ? 'tanggal' : 'teks' });
  }
  if (!perubahan.length) throw new Error('Tidak ada yang berubah dari data sekarang.');
  return { [def.idKey]: p.id, nama: teks(pr[def.judulProp]) || def.label, baru, perubahan };
}

// ------------------------------------------------------------------ ubah acara kalender
const jamDari = (iso) => new Date(Date.parse(iso) + 7 * 3600 * 1000).toISOString().slice(11, 16);
const tglDari = (iso) => new Date(Date.parse(iso) + 7 * 3600 * 1000).toISOString().slice(0, 10);

async function rapikanUbahAcara(env, d) {
  if (!kalenderSiap(env)) throw new Error('Google Calendar belum tersambung.');
  const id = String(d.acara_id || '').trim();
  if (!/^[A-Za-z0-9_-]{5,200}$/.test(id)) throw new Error('ID acara tidak valid. Pakai lihat_jadwal dulu.');
  let e;
  try { e = await ambilAcara(env, id); } catch { throw new Error('Acara tidak ditemukan di kalender.'); }
  if (!e.start || !e.start.dateTime) throw new Error('Acara seharian belum bisa diubah lewat Li-Fi.');
  const lama = {
    judul: e.summary || '', lokasi: e.location || '',
    tanggal: tglDari(e.start.dateTime), jam_mulai: jamDari(e.start.dateTime), jam_selesai: jamDari(e.end.dateTime),
  };
  const m = d.baru && typeof d.baru === 'object' ? d.baru : d;
  const baru = { ...lama };
  if (m.judul) baru.judul = teksPendek(m.judul, 150);
  if (m.lokasi !== undefined && m.lokasi !== null && m.lokasi !== '') baru.lokasi = teksPendek(m.lokasi, 150);
  if (m.tanggal) { baru.tanggal = cekTanggal(m.tanggal); if (!baru.tanggal) throw new Error('Tanggal tidak valid.'); }
  if (m.jam_mulai) { baru.jam_mulai = cekJam(m.jam_mulai); if (!baru.jam_mulai) throw new Error('Jam mulai tidak valid.'); }
  if (m.jam_selesai) { baru.jam_selesai = cekJam(m.jam_selesai); if (!baru.jam_selesai) throw new Error('Jam selesai tidak valid.'); }
  // Geser jam mulai tanpa jam selesai: durasi dipertahankan
  if (m.jam_mulai && !m.jam_selesai) {
    const durasi = Date.parse(e.end.dateTime) - Date.parse(e.start.dateTime);
    const mulai = Date.parse(`${baru.tanggal}T${baru.jam_mulai}:00+07:00`);
    baru.jam_selesai = jamDari(new Date(mulai + durasi).toISOString());
  }
  if (baru.jam_selesai <= baru.jam_mulai) throw new Error('Jam selesai harus setelah jam mulai.');
  const label = { judul: 'Judul', tanggal: 'Tanggal', jam_mulai: 'Mulai', jam_selesai: 'Selesai', lokasi: 'Lokasi' };
  const perubahan = Object.keys(label).filter((k) => baru[k] !== lama[k])
    .map((k) => ({ k, label: label[k], lama: lama[k], baru: baru[k], tipe: k === 'tanggal' ? 'tanggal' : 'teks' }));
  if (!perubahan.length) throw new Error('Tidak ada yang berubah dari jadwal sekarang.');
  const hari = new Date(`${lama.tanggal}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return { acara_id: id, nama: `${lama.judul || 'Acara'} · ${hari}`, baru, perubahan };
}

// ------------------------------------------------------------------ ubah batas anggaran (Budgeting)
async function rapikanUbahAnggaran(env, d) {
  const data = await notion(env, 'POST', `/databases/${DB_BUDGETING}/query`, { page_size: 100 });
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '');
  const target = norm(d.kategori);
  const p = data.results.find((x) => norm(teks(x.properties.Name)) === target);
  if (!p) throw new Error(`Kategori ${d.kategori || ''} tidak ada di Budgeting.`);
  const nama = teks(p.properties.Name);
  if (teks(p.properties.Select) === 'Pemasukan') throw new Error('Kategori pemasukan tidak punya batas anggaran.');
  if (/tagihan|cicil/i.test(nama)) throw new Error('Tagihan & Cicilan tidak diberi batas tetap; jumlahnya mengikuti Daftar Tagihan.');
  const nilai = Math.round(Number(d.nilai));
  if (!Number.isFinite(nilai) || nilai < 0 || nilai > 100000000) throw new Error('Nilai anggaran tidak valid.');
  const lama = Number(teks(p.properties['Nilai Budget'])) || 0;
  if (nilai === lama) throw new Error(`Anggaran ${nama} sudah ${nilai}.`);
  return { kategori_id: p.id, nama: `Anggaran ${nama}`, nilai, perubahan: [{ k: 'nilai', label: 'Batas per bulan', lama, baru: nilai, tipe: 'uang' }] };
}

async function rapikanHapusAcara(env, d) {
  if (!kalenderSiap(env)) throw new Error('Google Calendar belum tersambung.');
  const id = String(d.acara_id || '').trim();
  if (!/^[A-Za-z0-9_-]{5,200}$/.test(id)) throw new Error('ID acara tidak valid. Pakai lihat_jadwal dulu.');
  let e;
  try { e = await ambilAcara(env, id); } catch { throw new Error('Acara tidak ditemukan di kalender.'); }
  if (e.status === 'cancelled') throw new Error('Acara itu sudah dihapus.');
  const seharian = !(e.start && e.start.dateTime);
  const tanggal = seharian ? String(e.start && e.start.date || '') : tglDari(e.start.dateTime);
  const perubahan = [
    { k: 'judul', label: 'Acara', lama: null, baru: e.summary || '(tanpa judul)', tipe: 'teks' },
    { k: 'tanggal', label: 'Tanggal', lama: null, baru: tanggal, tipe: 'tanggal' },
    { k: 'jam', label: 'Jam', lama: null, baru: seharian ? 'Seharian' : `${jamDari(e.start.dateTime)}–${jamDari(e.end.dateTime)}`, tipe: 'teks' },
  ];
  if (e.recurringEventId) perubahan.push({ k: 'berulang', label: 'Berulang', lama: null, baru: 'Hanya tanggal ini; rangkaiannya tetap', tipe: 'teks' });
  return { acara_id: id, nama: `Kalender: ${e.summary || 'acara'}`, perubahan };
}

// ------------------------------------------------------------------ tambah data diri (Profil Saya)
async function bagianProfil(env, nama, halaman = 'profil') {
  const [pageId, namaHalaman] = HALAMAN_KHUSUS[halaman] || HALAMAN_KHUSUS.profil;
  const blok = [];
  let kursor;
  for (let i = 0; i < 5; i++) {
    const data = await notion(env, 'GET', `/blocks/${pageId}/children?page_size=100${kursor ? `&start_cursor=${kursor}` : ''}`);
    blok.push(...data.results);
    if (!data.has_more) break;
    kursor = data.next_cursor;
  }
  const teksB = (b) => ((b[b.type] || {}).rich_text || []).map((x) => x.plain_text).join('').trim();
  const judul = blok.map((b, i) => ({ b, i })).filter(({ b }) => b.type.startsWith('heading'));
  const cari = String(nama || '').trim().toLowerCase();
  const kena = judul.find(({ b }) => teksB(b).toLowerCase() === cari)
    || judul.find(({ b }) => teksB(b).toLowerCase().startsWith(cari) || (cari.length >= 4 && teksB(b).toLowerCase().includes(cari)));
  if (!kena) {
    throw new Error(`Bagian "${nama}" tidak ada di ${namaHalaman}. Bagian yang ada: ${judul.map(({ b }) => teksB(b)).join(', ')}.`);
  }
  // Sisipkan setelah blok terakhir di bagian itu (sebelum judul berikutnya)
  const berikut = judul.find(({ i }) => i > kena.i);
  const akhir = berikut ? berikut.i - 1 : blok.length - 1;
  return { judul: teksB(kena.b), setelah: blok[akhir].id, pageId };
}

async function rapikanDataDiri(env, d) {
  const isi = teksPendek(d.isi, 300);
  if (!isi) throw new Error('Isi data diri kosong.');
  const halaman = d.halaman === 'konteks' ? 'konteks' : 'profil';
  const b = await bagianProfil(env, d.bagian, halaman);
  return { halaman, tempat: HALAMAN_KHUSUS[halaman][1], bagian: b.judul, isi };
}

// Salin nilai properti Notion ke format tulis (untuk Batalkan)
function salinProp(prop) {
  if (!prop) return null;
  const t = prop.type;
  if (t === 'title' || t === 'rich_text') return { [t]: prop[t].map((x) => ({ type: 'text', text: { content: x.plain_text } })) };
  if (t === 'number') return { number: prop.number };
  if (t === 'date') return { date: prop.date ? { start: prop.date.start, end: prop.date.end || null } : null };
  if (t === 'select') return { select: prop.select ? { name: prop.select.name } : null };
  if (t === 'relation') return { relation: prop.relation.map((r) => ({ id: r.id })) };
  if (t === 'status') return { status: prop.status ? { name: prop.status.name } : null };
  if (t === 'multi_select') return { multi_select: prop.multi_select.map((o) => ({ name: o.name })) };
  if (t === 'checkbox') return { checkbox: !!prop.checkbox };
  if (['url', 'email', 'phone_number'].includes(t)) return { [t]: prop[t] || null };
  return null;
}

async function jalankanUbah(env, jenis, d) {
  const def = UBAH[jenis];
  const p = await ambilHalaman(env, d[def.idKey], def.db, def.label);
  const pr = p.properties;
  const masuk = jenis === 'ubah_transaksi' && teks(pr['Jenis Transaksi']) === 'Pemasukan';
  const props = {};
  for (const [k, nilai] of Object.entries(d.baru)) {
    const [prop, tipe] = def.kolom[k];
    if (tipe === 'title' || tipe === 'rich_text') props[prop] = { [tipe]: [{ text: { content: nilai } }] };
    else if (tipe === 'number') props[prop] = { number: nilai };
    else if (tipe === 'date') props[prop] = { date: { start: nilai } };
    else if (tipe === 'select') props[prop] = { select: { name: nilai } };
    else if (tipe === 'kategori') {
      const id = await cariKategori(env, nilai);
      if (!id) throw new Error(`Kategori ${nilai} tidak ditemukan di Notion.`);
      props.Kategori = { relation: [{ id }] };
    } else if (tipe === 'akun') {
      const id = await cariAkun(env, nilai);
      if (!id) throw new Error(`Akun ${nilai} tidak ditemukan di Notion.`);
      props[masuk ? 'Accounts Tujuan' : 'Dari Accounts'] = { relation: [{ id }] };
    }
  }
  // Tanggal transaksi pindah bulan → Laporan Bulanan ikut pindah
  if (jenis === 'ubah_transaksi' && d.baru.tanggal) {
    const lap = await cariLaporan(env, d.baru.tanggal);
    if (lap) props['Laporan Bulanan'] = { relation: [{ id: lap }] };
  }
  const sebelum = {};
  for (const prop of Object.keys(props)) {
    const salin = salinProp(pr[prop]);
    if (salin) sebelum[prop] = salin;
  }
  await notion(env, 'PATCH', `/pages/${p.id}`, { properties: props });
  return { halaman: p.id, sebelum };
}

// ------------------------------------------------------------------ ringkasan keuangan (hanya membaca)
async function petaRelasi(env) {
  const [budget, akun] = await Promise.all([
    notion(env, 'POST', `/databases/${DB_BUDGETING}/query`, { page_size: 100 }).catch(() => ({ results: [] })),
    notion(env, 'POST', `/data_sources/${DS_ACCOUNTS}/query`, { page_size: 100 }, '2025-09-03').catch(() => ({ results: [] })),
  ]);
  const kategori = new Map();
  for (const p of budget.results) {
    kategori.set(bersihId(p.id), {
      // "Trasnportasi" di Notion salah ketik; ditampilkan dan dibandingkan sebagai "Transportasi"
      nama: (teks(p.properties.Name) || 'Lainnya').replace(/^Trasnportasi$/i, 'Transportasi'),
      jenis: teks(p.properties.Select),
      anggaran: Number(teks(p.properties['Nilai Budget'])) || 0,
    });
  }
  // Saldo = kolom rumus "Sisa Saldo" di Accounts (sama dengan dasbor)
  const akunPeta = new Map(akun.results.map((p) => {
    const f = p.properties['Sisa Saldo'] && p.properties['Sisa Saldo'].formula;
    const saldo = f && typeof f.number === 'number' ? f.number : Number(teks(p.properties['Saldo Awal'])) || 0;
    return [bersihId(p.id), { nama: teks(p.properties.Name) || 'Akun', saldo }];
  }));
  return { kategori, akun: akunPeta, akunGagal: !akun.results.length };
}

function namaRelasi(prop, peta) {
  const r = prop && prop.relation && prop.relation[0];
  if (!r) return '';
  const x = peta.get(bersihId(r.id));
  return x ? x.nama : '';
}

export async function ringkasanKeuangan(env, input) {
  const kini = hariIniWib();
  const bulan = /^\d{4}-\d{2}$/.test(String(input.bulan || '')) ? input.bulan : kini.slice(0, 7);
  const [y, m] = bulan.split('-').map(Number);
  if (m < 1 || m > 12) return { galat: 'Bulan tidak valid.' };
  const akhir = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const filter = { and: [
    { property: 'Date', date: { on_or_after: `${bulan}-01` } },
    { property: 'Date', date: { on_or_before: akhir } },
  ] };
  const cari = teksPendek(input.cari, 60);
  if (cari) filter.and.push({ property: 'Name', title: { contains: cari } });

  const [peta, semua] = await Promise.all([petaRelasi(env), (async () => {
    const hasil = [];
    let kursor;
    for (let i = 0; i < 5; i++) { // maks 500 transaksi per bulan
      const data = await notion(env, 'POST', `/databases/${DB_TRANSAKSI}/query`, {
        filter, sorts: [{ property: 'Date', direction: 'descending' }], page_size: 100, ...(kursor ? { start_cursor: kursor } : {}),
      });
      hasil.push(...data.results);
      if (!data.has_more) break;
      kursor = data.next_cursor;
    }
    return hasil;
  })()]);

  let keluar = 0;
  let masukTotal = 0;
  const perKategori = new Map();
  const perAkun = new Map();
  const daftar = semua.map((p) => {
    const pr = p.properties;
    const jenis = teks(pr['Jenis Transaksi']) || 'Pengeluaran';
    const jumlah = Number(teks(pr.Jumlah)) || 0;
    const kategori = namaRelasi(pr.Kategori, peta.kategori) || 'Tanpa kategori';
    const akun = namaRelasi(pr[jenis === 'Pemasukan' ? 'Accounts Tujuan' : 'Dari Accounts'], peta.akun) || '-';
    if (jenis === 'Pemasukan') masukTotal += jumlah; else keluar += jumlah;
    const kunciK = `${jenis}|${kategori}`;
    perKategori.set(kunciK, (perKategori.get(kunciK) || 0) + jumlah);
    const a = perAkun.get(akun) || { keluar: 0, masuk: 0 };
    a[jenis === 'Pemasukan' ? 'masuk' : 'keluar'] += jumlah;
    perAkun.set(akun, a);
    return { id: p.id, tanggal: (pr.Date && pr.Date.date && pr.Date.date.start) || '', nama: teks(pr.Name), jenis, jumlah, kategori, akun };
  });
  const anggaranKategori = new Map([...peta.kategori.values()].filter((k) => k.jenis === 'Pengeluaran').map((k) => [k.nama, k.anggaran]));
  const totalAnggaran = [...anggaranKategori.values()].reduce((a, b) => a + b, 0);
  const saldoAkun = [...peta.akun.values()].map((a) => ({ akun: a.nama, saldo: a.saldo }));
  return {
    saldo_sekarang: peta.akunGagal
      ? { galat: 'Database Accounts tidak terbaca dari Notion.' }
      : { total: saldoAkun.reduce((x, a) => x + a.saldo, 0), akun: saldoAkun, keterangan: 'Kolom Sisa Saldo di Notion: saldo awal + semua transaksi yang tercatat sampai sekarang (bukan hanya bulan ini).' },
    bulan,
    dicari: cari || undefined,
    jumlah_transaksi: daftar.length,
    total_pengeluaran: keluar,
    total_pemasukan: masukTotal,
    selisih: masukTotal - keluar,
    anggaran_bulanan: cari ? undefined : totalAnggaran,
    anggaran_per_kategori: cari ? undefined : Object.fromEntries(anggaranKategori),
    perkiraan_pemasukan: cari ? undefined : Object.fromEntries([...peta.kategori.values()].filter((k) => k.jenis === 'Pemasukan' && k.anggaran > 0).map((k) => [k.nama, k.anggaran])),
    sisa_anggaran: cari ? undefined : totalAnggaran - keluar,
    per_kategori: [...perKategori.entries()].map(([kunci, total]) => {
      const [jenis, kategori] = kunci.split('|');
      const anggaran = jenis === 'Pengeluaran' ? anggaranKategori.get(kategori) : undefined;
      return { jenis, kategori, total, ...(anggaran ? { anggaran, sisa: anggaran - total } : {}) };
    }).sort((a, b) => b.total - a.total),
    per_akun: [...perAkun.entries()].map(([akun, v]) => ({ akun, ...v })),
    transaksi: input.semua ? daftar : daftar.slice(0, 20),
    catatan: daftar.length > 20 ? `Hanya 20 transaksi terbaru yang ditampilkan dari ${daftar.length}.` : undefined,
  };
}

// ------------------------------------------------------------------ baca Notion umum (hanya membaca)
const V_NOTION = '2025-09-03';
const BATAS_TEKS = 14000;

function ambilIdNotion(s) {
  const t = String(s || '');
  const uuid = t.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (uuid) return bersihId(uuid[0]);
  const polos = t.match(/(?<![0-9a-f])[0-9a-f]{32}(?![0-9a-f])/gi);
  return polos ? polos[polos.length - 1].toLowerCase() : '';
}

const teksKaya = (rt) => (rt || []).map((x) => x.plain_text).join('');

function nilaiProp(p) {
  if (!p) return null;
  const v = p[p.type];
  switch (p.type) {
    case 'title': case 'rich_text': return teksKaya(v);
    case 'select': case 'status': return v ? v.name : null;
    case 'multi_select': return v.map((x) => x.name);
    case 'date': return v ? (v.end ? `${v.start} s/d ${v.end}` : v.start) : null;
    case 'people': return v.map((x) => x.name || x.id);
    case 'created_by': case 'last_edited_by': return v ? v.name || v.id : null;
    case 'relation': return v.map((x) => x.id);
    case 'files': return v.map((x) => x.name);
    case 'unique_id': return v ? `${v.prefix ? v.prefix + '-' : ''}${v.number}` : null;
    case 'formula': return v ? (v.type === 'date' ? (v.date && v.date.start) : v[v.type]) ?? null : null;
    case 'rollup':
      if (!v) return null;
      if (v.type === 'array') return v.array.map(nilaiProp);
      if (v.type === 'date') return v.date && v.date.start;
      return v[v.type] ?? null;
    default: return v ?? null; // number, checkbox, url, email, phone_number, created_time, ...
  }
}

function propsPolos(props) {
  const o = {};
  for (const [k, p] of Object.entries(props || {})) {
    const v = nilaiProp(p);
    if (v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    o[k] = v;
  }
  return o;
}

function judulObjek(o) {
  if (o.title) return teksKaya(o.title); // database / data source
  const t = Object.values(o.properties || {}).find((p) => p.type === 'title');
  return t ? teksKaya(t.title) : '';
}

function teksBlok(b) {
  const t = b.type;
  const d = b[t] || {};
  if (t === 'child_page') return `[halaman: ${d.title}] id=${b.id}`;
  if (t === 'child_database') return `[database: ${d.title}] id=${b.id}`;
  if (t === 'link_to_page') return `[tautan] id=${d.page_id || d.database_id || ''}`;
  if (t === 'divider') return '---';
  const rt = teksKaya(d.rich_text);
  if (!rt) {
    const url = d.url || (d.external && d.external.url) || '';
    return ['image', 'file', 'pdf', 'video', 'bookmark', 'embed'].includes(t) ? `[${t}${url ? ' ' + url : ''}]` : '';
  }
  const awal = { heading_1: '# ', heading_2: '## ', heading_3: '### ', bulleted_list_item: '- ', numbered_list_item: '1. ',
    to_do: d.checked ? '[x] ' : '[ ] ', quote: '> ', callout: '> ', toggle: '▸ ' }[t] || '';
  return awal + rt + (b.has_children ? ` (ada isi di dalamnya, id=${b.id})` : '');
}

async function isiHalaman(env, p) {
  const baris = [];
  let kursor;
  for (let i = 0; i < 3; i++) { // maks 300 blok
    const r = await notion(env, 'GET', `/blocks/${p.id}/children?page_size=100${kursor ? '&start_cursor=' + kursor : ''}`, null, V_NOTION);
    for (const b of r.results) { const x = teksBlok(b); if (x) baris.push(x); }
    if (!r.has_more) break;
    kursor = r.next_cursor;
  }
  let isi = baris.join('\n');
  if (isi.length > BATAS_TEKS) isi = isi.slice(0, BATAS_TEKS) + '\n…(terpotong)';
  return { jenis: 'halaman', id: p.id, judul: judulObjek(p), url: p.url, properti: propsPolos(p.properties), isi };
}

async function isiDatabase(env, ds, cari) {
  const judulKolom = Object.entries(ds.properties || {}).find(([, v]) => v.type === 'title');
  const body = { page_size: 100 };
  if (cari && judulKolom) body.filter = { property: judulKolom[0], title: { contains: cari } };
  const r = await notion(env, 'POST', `/data_sources/${ds.id}/query`, body, V_NOTION);
  const baris = [];
  let panjang = 0;
  for (const p of r.results) {
    const x = { id: p.id, ...propsPolos(p.properties) };
    panjang += JSON.stringify(x).length;
    if (panjang > BATAS_TEKS) break;
    baris.push(x);
  }
  const terpotong = r.has_more || baris.length < r.results.length;
  return {
    jenis: 'database', id: ds.id, judul: judulObjek(ds), dicari: cari || undefined,
    kolom: Object.entries(ds.properties || {}).map(([k, v]) => `${k} (${v.type})`),
    jumlah_baris: baris.length, baris,
    catatan: terpotong ? 'Masih ada baris lain; pakai "cari" untuk menyaring.' : undefined,
  };
}

export async function bacaNotion(env, input) {
  const cari = teksPendek(input.cari, 80);
  if (input.id) {
    const id = ambilIdNotion(input.id);
    if (!id) return { galat: 'id Notion tidak valid. Cari dulu tanpa id.' };
    let galat = '';
    // id bisa halaman, data source (dari hasil cari), atau database (dari blok/tautan)
    try { return await isiHalaman(env, await notion(env, 'GET', `/pages/${id}`, null, V_NOTION)); } catch (e) { galat = e.message; }
    try { return await isiDatabase(env, await notion(env, 'GET', `/data_sources/${id}`, null, V_NOTION), cari); } catch (e) { /* coba database */ }
    try {
      const db = await notion(env, 'GET', `/databases/${id}`, null, V_NOTION);
      const ds = db.data_sources && db.data_sources[0];
      if (ds) return await isiDatabase(env, await notion(env, 'GET', `/data_sources/${ds.id}`, null, V_NOTION), cari);
    } catch (e) { /* pakai galat pertama */ }
    return { galat: galat || 'Tidak bisa dibuka.' };
  }
  const r = await notion(env, 'POST', '/search', { ...(cari ? { query: cari } : {}), page_size: 30 }, V_NOTION);
  return {
    dicari: cari || '(semua)',
    hasil: r.results.map((o) => ({ id: o.id, jenis: o.object === 'page' ? 'halaman' : 'database', judul: judulObjek(o) || '(tanpa judul)' })),
    catatan: r.results.length ? undefined : 'Tidak ada yang cocok, atau halamannya belum dibagikan ke integrasi Li-Fi di Notion.',
  };
}

// ------------------------------------------------------------------ menulis Notion umum (hanya di dalam halaman Li-Fi)
async function cekCakupan(env, obj) {
  let p = obj.parent;
  for (let i = 0; i < 8 && p; i++) {
    const t = p.type;
    const id = bersihId(p[t]);
    if (t === 'page_id' && id === PAGE_LIFI) return;
    if (id === bersihId(DB_ARSIP) || id === DS_ARSIP || bersihId(p.database_id) === bersihId(DB_ARSIP)) break;
    const jalur = { page_id: '/pages/', database_id: '/databases/', data_source_id: '/data_sources/', block_id: '/blocks/' }[t];
    if (!jalur) break;
    p = (await notion(env, 'GET', jalur + id, null, V_NOTION)).parent;
  }
  throw new Error('Li-Fi hanya boleh menulis di halaman dan database di dalam halaman Li-Fi di Notion (kecuali Arsip Li-Fi).');
}

async function dataSource(env, idMentah) {
  const id = ambilIdNotion(idMentah);
  if (!id) throw new Error('id database tidak valid. Pakai baca_notion dulu.');
  let ds;
  try { ds = await notion(env, 'GET', `/data_sources/${id}`, null, V_NOTION); } catch {
    const db = await notion(env, 'GET', `/databases/${id}`, null, V_NOTION);
    if (!db.data_sources || !db.data_sources[0]) throw new Error('Database tidak punya sumber data.');
    ds = await notion(env, 'GET', `/data_sources/${db.data_sources[0].id}`, null, V_NOTION);
  }
  await cekCakupan(env, ds);
  return ds;
}

const samakan = (s) => String(s == null ? '' : s).trim().toLowerCase();

// Nilai dari Claude → nilai rapi sesuai tipe kolom (untuk struk dan penulisan)
function rapikanKolom(ds, minta) {
  if (!minta || typeof minta !== 'object' || Array.isArray(minta)) throw new Error('Isi kolom belum ada.');
  const skema = ds.properties || {};
  const hasil = {};
  for (const [kMentah, v] of Object.entries(minta)) {
    const k = skema[kMentah] ? kMentah : Object.keys(skema).find((x) => samakan(x) === samakan(kMentah));
    if (!k) throw new Error(`Kolom "${kMentah}" tidak ada. Kolom yang ada: ${Object.keys(skema).join(', ')}.`);
    const def = skema[k];
    const opsi = (def[def.type] && def[def.type].options) || [];
    const opsiCocok = (x) => { const o = opsi.find((y) => samakan(y.name) === samakan(x)); return o ? o.name : teksPendek(x, 100); };
    let n;
    switch (def.type) {
      case 'title': case 'rich_text': case 'url': case 'email': case 'phone_number':
        n = teksPendek(v, def.type === 'rich_text' ? 2000 : 300); break;
      case 'number':
        n = Number(String(v).replace(/[^\d.,-]/g, '').replace(',', '.'));
        if (!Number.isFinite(n)) throw new Error(`Kolom ${k} harus angka.`);
        break;
      case 'select': n = opsiCocok(v); break; // opsi baru boleh, dibuat otomatis oleh Notion
      case 'multi_select': n = [...new Set((Array.isArray(v) ? v : String(v).split(',')).map(opsiCocok).filter(Boolean))]; break;
      case 'status': {
        const o = opsi.find((y) => samakan(y.name) === samakan(v));
        if (!o) throw new Error(`Status "${v}" tidak ada. Pilihan: ${opsi.map((y) => y.name).join(', ')}.`);
        n = o.name; break;
      }
      case 'date': n = cekTanggal(v); if (!n) throw new Error(`Kolom ${k} harus tanggal YYYY-MM-DD.`); break;
      case 'checkbox': n = v === true || /^(true|ya|iya|1|centang)$/i.test(String(v)); break;
      default: throw new Error(`Kolom ${k} (${def.type}) tidak bisa diisi Li-Fi; ubah langsung di Notion.`);
    }
    hasil[k] = n;
  }
  if (!Object.keys(hasil).length) throw new Error('Isi kolom belum ada.');
  return hasil;
}

function propsTulis(ds, nilai) {
  const props = {};
  for (const [k, v] of Object.entries(nilai)) {
    const t = ds.properties[k] && ds.properties[k].type;
    if (t === 'title' || t === 'rich_text') props[k] = { [t]: v ? [{ type: 'text', text: { content: v } }] : [] };
    else if (t === 'number') props[k] = { number: v };
    else if (t === 'select') props[k] = { select: v ? { name: v } : null };
    else if (t === 'status') props[k] = { status: { name: v } };
    else if (t === 'multi_select') props[k] = { multi_select: v.map((name) => ({ name })) };
    else if (t === 'date') props[k] = { date: { start: v } };
    else if (t === 'checkbox') props[k] = { checkbox: v };
    else if (['url', 'email', 'phone_number'].includes(t)) props[k] = { [t]: v || null };
    else throw new Error(`Kolom ${k} tidak bisa ditulis.`);
  }
  return props;
}

const tampilNilai = (v) => (Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Ya' : 'Tidak') : v == null ? '' : String(v));

async function rapikanTambahBaris(env, d) {
  const ds = await dataSource(env, d.database);
  const nilai = rapikanKolom(ds, d.nilai || d.kolom);
  const judulK = Object.keys(ds.properties).find((k) => ds.properties[k].type === 'title');
  if (!judulK || !nilai[judulK]) throw new Error(`Kolom judul (${judulK || 'judul'}) wajib diisi.`);
  const namaDb = judulObjek(ds) || 'Database';
  return {
    database: ds.id, nilai, nama: `${namaDb}: ${nilai[judulK]}`,
    perubahan: Object.entries(nilai).map(([k, v]) => ({ k, label: k, lama: null, baru: tampilNilai(v), tipe: ds.properties[k].type === 'date' ? 'tanggal' : 'teks' })),
  };
}

async function rapikanUbahBaris(env, d) {
  const id = ambilIdNotion(d.baris);
  if (!id) throw new Error('id baris tidak valid. Pakai baca_notion dulu.');
  const p = await notion(env, 'GET', `/pages/${id}`, null, V_NOTION);
  if (!p.parent || !p.parent.data_source_id) throw new Error('Itu bukan baris database. Untuk teks halaman pakai ubah_isi_halaman.');
  if (p.archived || p.in_trash) throw new Error('Baris itu sudah dihapus di Notion.');
  const ds = await dataSource(env, p.parent.data_source_id);
  const minta = rapikanKolom(ds, d.baru || d.kolom);
  const baru = {};
  const perubahan = [];
  for (const [k, v] of Object.entries(minta)) {
    const lama = tampilNilai(nilaiProp(p.properties[k]));
    if (lama === tampilNilai(v)) continue;
    baru[k] = v;
    perubahan.push({ k, label: k, lama, baru: tampilNilai(v), tipe: ds.properties[k].type === 'date' ? 'tanggal' : 'teks' });
  }
  if (!perubahan.length) throw new Error('Tidak ada yang berubah dari data sekarang.');
  return { baris: p.id, nama: `${judulObjek(ds) || 'Database'}: ${judulObjek(p) || 'baris'}`, baru, perubahan };
}

// Cari SATU blok teks di halaman (di dalam Li-Fi) dari potongan teksnya
async function cariBlok(env, halaman, potongan, bolehJudul = true) {
  const khusus = HALAMAN_KHUSUS[samakan(halaman)];
  const id = khusus ? khusus[0] : ambilIdNotion(halaman);
  if (!id) throw new Error('Halaman tidak valid. Pakai "profil", "konteks", atau id dari baca_notion.');
  const p = await notion(env, 'GET', `/pages/${id}`, null, V_NOTION);
  await cekCakupan(env, p);
  const lama = String(potongan || '').replace(/\s+/g, ' ').trim();
  if (!lama) throw new Error('Potongan teks baris wajib diisi.');
  const blok = [];
  let kursor;
  for (let i = 0; i < 3; i++) {
    const r = await notion(env, 'GET', `/blocks/${p.id}/children?page_size=100${kursor ? '&start_cursor=' + kursor : ''}`, null, V_NOTION);
    blok.push(...r.results);
    if (!r.has_more) break;
    kursor = r.next_cursor;
  }
  const teksB = (b) => teksKaya((b[b.type] || {}).rich_text).replace(/\s+/g, ' ').trim();
  const kena = blok.filter((b) => (b[b.type] || {}).rich_text && (bolehJudul || !b.type.startsWith('heading'))
    && samakan(teksB(b)).includes(samakan(lama)));
  if (!kena.length) throw new Error(`Baris berisi "${lama}" tidak ditemukan di halaman itu${bolehJudul ? '' : ' (judul bagian tidak bisa dihapus)'}.`);
  if (kena.length > 1) throw new Error(`Ada ${kena.length} baris berisi "${lama}": ${kena.slice(0, 5).map(teksB).join(' | ')}. Pakai potongan teks yang lebih unik.`);
  return { blok: kena[0], teks: teksB(kena[0]), potongan: lama, judul: judulObjek(p) || 'Halaman' };
}

async function rapikanUbahIsi(env, d) {
  const baruT = teksPendek(d.teks_baru, 2000);
  if (!baruT) throw new Error('Teks baru wajib diisi.');
  const c = await cariBlok(env, d.halaman, d.teks_lama);
  if (c.teks === baruT) throw new Error('Tidak ada yang berubah dari teks sekarang.');
  return {
    halaman: d.halaman, blok: c.blok.id, teks_lama: c.potongan, teks_baru: baruT, nama: c.judul,
    perubahan: [{ k: 'teks', label: 'Baris', lama: c.teks, baru: baruT, tipe: 'teks' }],
  };
}

// ------------------------------------------------------------------ menghapus (pindah ke Sampah Notion, bisa dipulihkan)
const DB_HAPUS_KHUSUS = { [DB_TRANSAKSI]: 'Catatan Uang', [DB_TUGAS]: 'Tugas', [DB_TAGIHAN]: 'Tagihan' }; // id sudah tanpa tanda hubung
const TIPE_TAMPIL = ['title', 'rich_text', 'number', 'select', 'multi_select', 'status', 'date', 'checkbox', 'url', 'email', 'phone_number'];

async function rapikanHapusData(env, d) {
  const id = ambilIdNotion(d.id);
  if (!id) throw new Error('id data tidak valid.');
  const p = await notion(env, 'GET', `/pages/${id}`, null, V_NOTION);
  if (p.archived || p.in_trash) throw new Error('Data itu sudah dihapus.');
  const par = p.parent || {};
  const dbId = bersihId(par.database_id);
  if (!['data_source_id', 'database_id'].includes(par.type)) throw new Error('Itu halaman utuh, bukan data di database. Halaman utuh tidak bisa dihapus lewat Li-Fi.');
  let namaDb = DB_HAPUS_KHUSUS[dbId];
  if (!namaDb) {
    await cekCakupan(env, p);
    const ds = await notion(env, 'GET', `/data_sources/${par.data_source_id}`, null, V_NOTION).catch(() => null);
    namaDb = (ds && judulObjek(ds)) || 'Database';
  }
  const perubahan = Object.entries(p.properties || {})
    .filter(([, v]) => TIPE_TAMPIL.includes(v.type))
    .map(([k, v]) => [k, v, tampilNilai(nilaiProp(v))])
    .filter(([, , t]) => t !== '')
    .sort(([, a], [, b]) => (b.type === 'title') - (a.type === 'title'))
    .slice(0, 8)
    .map(([k, v, t]) => ({ k, label: k, lama: null, baru: v.type === 'number' && /jumlah|nominal|nilai/i.test(k) ? v.number : t, tipe: v.type === 'date' ? 'tanggal' : v.type === 'number' && /jumlah|nominal|nilai/i.test(k) ? 'uang' : 'teks' }));
  return { id: p.id, nama: `${namaDb}: ${judulObjek(p) || 'data'}`, perubahan };
}

async function rapikanHapusBaris(env, d) {
  const c = await cariBlok(env, d.halaman, d.teks, false);
  return { halaman: d.halaman, teks: c.potongan, blok: c.blok.id, nama: c.judul, perubahan: [{ k: 'teks', label: 'Baris', lama: null, baru: c.teks, tipe: 'teks' }] };
}

// ------------------------------------------------------------------ menjalankan & membatalkan
export async function jalankan(env, jenis, d) {
  if (jenis === 'catat_transaksi') {
    const [kategoriId, akunId, laporanId] = await Promise.all([
      cariKategori(env, d.kategori), cariAkun(env, d.akun), cariLaporan(env, d.tanggal),
    ]);
    const props = {
      Name: { title: [{ text: { content: d.nama } }] },
      Jumlah: { number: d.jumlah },
      Date: { date: { start: d.tanggal } },
      'Jenis Transaksi': { select: { name: d.jenis } },
    };
    // Tanpa akun/kategori saldo & anggaran jadi salah diam-diam: lebih baik gagal dan dibilang terus terang
    if (!akunId) throw new Error(`Akun ${d.akun} tidak ditemukan di Notion`);
    if (!kategoriId) throw new Error(`Kategori ${d.kategori} tidak ditemukan di Notion`);
    props.Kategori = { relation: [{ id: kategoriId }] };
    props[d.jenis === 'Pemasukan' ? 'Accounts Tujuan' : 'Dari Accounts'] = { relation: [{ id: akunId }] };
    if (laporanId) props['Laporan Bulanan'] = { relation: [{ id: laporanId }] };
    const p = await notion(env, 'POST', '/pages', { parent: { database_id: DB_TRANSAKSI }, properties: props });
    return { halaman: p.id, ...(laporanId ? {} : { peringatan: `Halaman Laporan Bulanan ${d.tanggal.slice(0, 7)} belum ada di Notion, jadi transaksi ini belum masuk laporan bulanan.` }) };
  }
  if (jenis === 'tambah_tugas') {
    const props = {
      'Nama Tugas': { title: [{ text: { content: d.nama } }] },
      Kategori: { select: { name: d.kategori } },
      Deadline: { date: { start: d.deadline } },
      Prioritas: { select: { name: d.prioritas } },
      Status: { select: { name: 'Belum Dikerjakan' } },
    };
    if (d.matkul) props['Mata Kuliah'] = { select: { name: d.matkul } };
    if (d.jenis) props.Jenis = { select: { name: d.jenis } };
    if (d.catatan) props.Catatan = { rich_text: [{ text: { content: d.catatan } }] };
    const p = await notion(env, 'POST', '/pages', { parent: { database_id: DB_TUGAS }, properties: props });
    return { halaman: p.id };
  }
  if (jenis === 'selesaikan_tugas') {
    const p = await ambilHalaman(env, d.tugas_id, DB_TUGAS, 'tugas');
    const sebelum = teks(p.properties.Status) || 'Belum Dikerjakan';
    await notion(env, 'PATCH', `/pages/${p.id}`, { properties: { Status: { select: { name: 'Selesai' } } } });
    return { halaman: p.id, status_sebelum: sebelum };
  }
  if (jenis === 'tambah_tagihan') {
    const p = await notion(env, 'POST', '/pages', {
      parent: { database_id: DB_TAGIHAN },
      properties: {
        'Nama Tagihan': { title: [{ text: { content: d.nama } }] },
        Jumlah: { number: d.jumlah },
        'Jatuh Tempo': { date: { start: d.jatuh_tempo } },
        Jenis: { select: { name: d.jenis } },
        Berulang: { select: { name: d.berulang } },
        Lunas: { checkbox: false },
      },
    });
    return { halaman: p.id };
  }
  if (jenis === 'lunasi_tagihan') {
    const p = await ambilHalaman(env, d.tagihan_id, DB_TAGIHAN, 'tagihan');
    const sebelum = {
      lunas: !!teks(p.properties.Lunas),
      tanggal: (p.properties['Tanggal Dibayar'] && p.properties['Tanggal Dibayar'].date) || null,
      akun: ((p.properties['Dibayar Dari'] && p.properties['Dibayar Dari'].relation) || []).map((r) => ({ id: r.id })),
    };
    const props = { Lunas: { checkbox: true }, 'Tanggal Dibayar': { date: { start: hariIniWib() } } };
    const akunId = d.akun ? await cariAkun(env, d.akun) : '';
    if (akunId) props['Dibayar Dari'] = { relation: [{ id: akunId }] };
    // Transaksi dulu: kalau gagal, tagihan belum berubah. Tagihan yang sudah Lunas tidak dicatat lagi (tidak dobel).
    let transaksi = '';
    if (!d.tanpa_transaksi && !sebelum.lunas && d.jumlah > 0) {
      transaksi = (await jalankan(env, 'catat_transaksi', { jenis: 'Pengeluaran', nama: d.nama, jumlah: d.jumlah, kategori: 'Tagihan & Cicilan', akun: d.akun, tanggal: hariIniWib() })).halaman;
    }
    try {
      await notion(env, 'PATCH', `/pages/${p.id}`, { properties: props });
    } catch (e) {
      if (transaksi) await notion(env, 'PATCH', `/pages/${transaksi}`, { archived: true }).catch(() => {});
      throw e;
    }
    return { halaman: p.id, sebelum, ...(transaksi ? { transaksi } : {}) };
  }
  if (jenis === 'buat_acara') {
    return { acara: await buatAcara(env, d) };
  }
  if (UBAH[jenis]) return jalankanUbah(env, jenis, d);
  if (jenis === 'ubah_acara') {
    const e = await ambilAcara(env, d.acara_id);
    const sebelum = { summary: e.summary || '', location: e.location || '', start: e.start, end: e.end };
    const b = d.baru;
    await ubahAcaraKalender(env, d.acara_id, {
      summary: b.judul,
      location: b.lokasi,
      start: { dateTime: `${b.tanggal}T${b.jam_mulai}:00+07:00`, timeZone: 'Asia/Jakarta' },
      end: { dateTime: `${b.tanggal}T${b.jam_selesai}:00+07:00`, timeZone: 'Asia/Jakarta' },
    });
    return { acara: d.acara_id, sebelum };
  }
  if (jenis === 'tambah_data_diri') {
    const b = await bagianProfil(env, d.bagian, d.halaman);
    const r = await notion(env, 'PATCH', `/blocks/${b.pageId}/children`, {
      after: b.setelah,
      children: [{ object: 'block', type: 'bulleted_list_item', bulleted_list_item: { rich_text: [{ type: 'text', text: { content: d.isi } }] } }],
    });
    return { blok: r.results && r.results[0] && r.results[0].id };
  }
  if (jenis === 'tambah_baris_notion') {
    const ds = await dataSource(env, d.database);
    const p = await notion(env, 'POST', '/pages', { parent: { data_source_id: ds.id }, properties: propsTulis(ds, d.nilai) }, V_NOTION);
    return { halaman: p.id };
  }
  if (jenis === 'ubah_baris_notion') {
    const p = await notion(env, 'GET', `/pages/${ambilIdNotion(d.baris)}`, null, V_NOTION);
    const ds = await dataSource(env, p.parent.data_source_id);
    const props = propsTulis(ds, d.baru);
    const sebelum = {};
    for (const k of Object.keys(props)) { const x = salinProp(p.properties[k]); if (x) sebelum[k] = x; }
    await notion(env, 'PATCH', `/pages/${p.id}`, { properties: props }, V_NOTION);
    return { halaman: p.id, sebelum };
  }
  if (jenis === 'buat_pengingat' || jenis === 'hapus_pengingat') return jalankanPengingat(env, jenis, d);
  if (jenis === 'ajak_teman') return (await import('./ajakan.js')).jalankanAjakTeman(env, d);
  if (jenis === 'usul_fitur') return (await import('./belajar.js')).usulFiturChat(env, d.judul, d.isi);
  if (['geser_sesi_kerja', 'kosongkan_waktu', 'dahulukan_tugas'].includes(jenis)) return (await import('./geser.js')).jalankanGeserChat(env, d);
  if (jenis === 'ubah_jadwal_lifi') return jalankanUbahJadwal(env, d);
  if (jenis === 'atur_pelajaran') {
    // impor dinamis: belajar.js → agent.js → dasbor.js → aksi.js (lingkaran impor)
    await (await import('./belajar.js')).aturPelajaran(env, d.id, d.tindak);
    return { pelajaran: d.id, sebelum: d.status_sebelum };
  }
  if (jenis === 'ubah_anggaran') {
    const p = await notion(env, 'GET', `/pages/${d.kategori_id}`);
    const sebelum = Number(teks(p.properties['Nilai Budget'])) || 0;
    await notion(env, 'PATCH', `/pages/${d.kategori_id}`, { properties: { 'Nilai Budget': { number: d.nilai } } });
    return { halaman: d.kategori_id, sebelum };
  }
  if (jenis === 'hapus_acara') {
    await hapusAcaraKalender(env, d.acara_id);
    return { acara: d.acara_id };
  }
  if (jenis === 'hapus_data_notion') {
    await notion(env, 'PATCH', `/pages/${d.id}`, { archived: true }, V_NOTION);
    return { halaman: d.id };
  }
  if (jenis === 'hapus_baris_halaman') {
    await notion(env, 'DELETE', `/blocks/${d.blok}`, null, V_NOTION);
    return { blok: d.blok };
  }
  if (jenis === 'ubah_isi_halaman') {
    const b = await notion(env, 'GET', `/blocks/${d.blok}`, null, V_NOTION);
    const sebelum = (b[b.type].rich_text || []).map((x) => (x.type === 'text'
      ? { type: 'text', text: { content: x.text.content, link: x.text.link || null }, annotations: x.annotations }
      : { type: 'text', text: { content: x.plain_text }, annotations: x.annotations }));
    await notion(env, 'PATCH', `/blocks/${b.id}`, { [b.type]: { rich_text: [{ type: 'text', text: { content: d.teks_baru } }] } }, V_NOTION);
    return { blok: b.id, tipe: b.type, sebelum };
  }
  throw new Error('Aksi tidak dikenal.');
}

export async function batalkan(env, jenis, hasil, dijalankan) {
  if (Date.now() - dijalankan > BATAS_BATAL) throw new Error('Sudah lewat 10 menit, batalkan langsung di Notion/Kalender ya.');
  if (['catat_transaksi', 'tambah_tugas', 'tambah_tagihan'].includes(jenis)) {
    // Halaman yang baru dibuat Li-Fi dipindah ke Sampah Notion (masih bisa dipulihkan dari sana)
    await notion(env, 'PATCH', `/pages/${hasil.halaman}`, { archived: true });
  } else if (jenis === 'selesaikan_tugas') {
    await notion(env, 'PATCH', `/pages/${hasil.halaman}`, { properties: { Status: { select: { name: hasil.status_sebelum } } } });
  } else if (jenis === 'lunasi_tagihan') {
    const s = hasil.sebelum;
    await notion(env, 'PATCH', `/pages/${hasil.halaman}`, {
      properties: { Lunas: { checkbox: s.lunas }, 'Tanggal Dibayar': { date: s.tanggal }, 'Dibayar Dari': { relation: s.akun } },
    });
    if (hasil.transaksi) await notion(env, 'PATCH', `/pages/${hasil.transaksi}`, { archived: true }); // pengeluaran yang ikut dicatat dibuang juga
  } else if (jenis === 'buat_acara') {
    await hapusAcaraBuatanLifi(env, hasil.acara);
  } else if (jenis === 'ubah_acara') {
    await ubahAcaraKalender(env, hasil.acara, hasil.sebelum);
  } else if (jenis === 'atur_pelajaran') {
    await env.DB.prepare('UPDATE agent_pelajaran SET status = ?, diubah = ? WHERE id = ?').bind(hasil.sebelum, Date.now(), hasil.pelajaran).run();
  } else if (jenis === 'ubah_anggaran') {
    await notion(env, 'PATCH', `/pages/${hasil.halaman}`, { properties: { 'Nilai Budget': { number: hasil.sebelum } } });
  } else if (jenis === 'hapus_acara') {
    // acara yang dihapus di Google Calendar bisa dikembalikan dengan status confirmed
    await ubahAcaraKalender(env, hasil.acara, { status: 'confirmed' });
  } else if (jenis === 'tambah_data_diri') {
    // Hanya baris yang baru ditambahkan Li-Fi yang diarsipkan (bisa dipulihkan dari Notion)
    if (hasil.blok) await notion(env, 'DELETE', `/blocks/${hasil.blok}`);
  } else if (jenis === 'buat_pengingat' || jenis === 'hapus_pengingat') {
    await batalkanPengingat(env, jenis, hasil);
  } else if (jenis === 'ubah_jadwal_lifi') {
    await batalkanUbahJadwal(env, hasil);
  } else if (['geser_sesi_kerja', 'kosongkan_waktu', 'dahulukan_tugas'].includes(jenis)) {
    await (await import('./geser.js')).pulihkanGeser(env, hasil.geser);
  } else if (jenis === 'ajak_teman') {
    await (await import('./ajakan.js')).batalkanKelompok(env, hasil.kelompok);
  } else if (jenis === 'usul_fitur') {
    await (await import('./belajar.js')).tutupUsulFitur(env, hasil);
  } else if (jenis === 'hapus_data_notion') {
    await notion(env, 'PATCH', `/pages/${hasil.halaman}`, { archived: false }, V_NOTION);
  } else if (jenis === 'hapus_baris_halaman') {
    await notion(env, 'PATCH', `/blocks/${hasil.blok}`, { archived: false }, V_NOTION);
  } else if (jenis === 'tambah_baris_notion') {
    await notion(env, 'PATCH', `/pages/${hasil.halaman}`, { archived: true });
  } else if (jenis === 'ubah_baris_notion') {
    await notion(env, 'PATCH', `/pages/${hasil.halaman}`, { properties: hasil.sebelum }, V_NOTION);
  } else if (jenis === 'ubah_isi_halaman') {
    await notion(env, 'PATCH', `/blocks/${hasil.blok}`, { [hasil.tipe]: { rich_text: hasil.sebelum } }, V_NOTION);
  } else if (UBAH[jenis]) {
    // Kembalikan nilai-nilai sebelum diubah
    await notion(env, 'PATCH', `/pages/${hasil.halaman}`, { properties: hasil.sebelum });
  }
}

// Umpan balik 👍/👎 untuk pesan di Arsip Li-Fi (dari tombol notifikasi)
export async function catatUmpan(env, arsipId, nilai) {
  const p = await ambilHalaman(env, arsipId, DB_ARSIP, 'arsip');
  await notion(env, 'PATCH', `/pages/${p.id}`, { properties: { 'Umpan balik': { select: { name: nilai === 'suka' ? '👍' : '👎' } } } });
}

// ------------------------------------------------------------------ Notion
async function notion(env, method, path, body, versi = '2022-06-28') {
  const base = (env.NOTION_BASE || 'https://api.notion.com').replace(/\/$/, '');
  const res = await fetchNotion(`${base}/v1${path}`, {
    method,
    headers: { Authorization: 'Bearer ' + env.NOTION_TOKEN, 'Notion-Version': versi, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const isi = (await res.text()).slice(0, 200);
    console.warn('[aksi] Notion', method, path, res.status, isi);
    throw new Error(res.status === 404 ? 'Data tidak ditemukan atau Li-Fi belum diberi akses di Notion.' : `Notion menolak (HTTP ${res.status}).`);
  }
  return res.json();
}

const bersihId = (id) => String(id || '').replace(/-/g, '').toLowerCase();

// Halaman harus berasal dari database yang benar (pengaman supaya Li-Fi tidak menyentuh data lain)
async function ambilHalaman(env, id, dbId, label) {
  const bersih = bersihId(id);
  if (!/^[0-9a-f]{32}$/.test(bersih)) throw new Error(`ID ${label} tidak valid.`);
  const p = await notion(env, 'GET', `/pages/${bersih}`);
  if (!p.parent || bersihId(p.parent.database_id) !== dbId) throw new Error(`Itu bukan ${label} dari database yang benar.`);
  if (p.archived || p.in_trash) throw new Error(`${label} itu sudah dihapus.`);
  return p;
}

async function cariKategori(env, nama) {
  const data = await notion(env, 'POST', `/databases/${DB_BUDGETING}/query`, { page_size: 100 });
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '');
  const target = norm(nama);
  const cocok = data.results.find((p) => norm(teks(p.properties.Name)) === target)
    // "Trasnportasi" di Notion (salah ketik) tetap cocok dengan "Transportasi"
    || data.results.find((p) => target.startsWith('tra') && norm(teks(p.properties.Name)).startsWith('tra'));
  return cocok ? cocok.id : '';
}

async function cariAkun(env, nama) {
  const data = await notion(env, 'POST', `/data_sources/${DS_ACCOUNTS}/query`, { page_size: 100 }, '2025-09-03');
  const p = data.results.find((r) => teks(r.properties.Name).toLowerCase() === String(nama).toLowerCase());
  return p ? p.id : '';
}

async function cariLaporan(env, tanggal) {
  const [y, m] = tanggal.split('-').map(Number);
  const nama = `${BULAN[m - 1]} ${y}`;
  const data = await notion(env, 'POST', `/data_sources/${DS_LAPORAN}/query`, { page_size: 100 }, '2025-09-03');
  const p = data.results.find((r) => teks(r.properties.Name) === nama);
  return p ? p.id : '';
}

function teks(prop) {
  if (!prop) return '';
  const t = prop.type;
  // Shortcut lama (Back Tap Catat Uang) mengawali nama dengan karakter tak terlihat ㅤ (U+3164)
  if (t === 'title' || t === 'rich_text') return prop[t].map((x) => x.plain_text).join('').replace(/^[\s\u3164]+|[\s\u3164]+$/g, '');
  if (t === 'select') return prop.select ? prop.select.name : '';
  if (t === 'number') return prop.number;
  if (t === 'checkbox') return prop.checkbox;
  if (t === 'formula') return prop.formula ? (prop.formula.number ?? prop.formula.string ?? '') : '';
  return '';
}
