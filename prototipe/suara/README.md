# Percobaan suara ke teks Li-Fi

Halaman mandiri, tanpa dependensi, API Li-Fi, atau penyimpanan transkrip. Tidak mengubah aplikasi utama. Buka lewat server lokal untuk desktop:

```powershell
python -m http.server 8893 --bind 127.0.0.1 --directory prototipe/suara
```

Buka `http://localhost:8893`. Untuk iPhone, dua berkas `index.html` dan `suara.js` harus dihosting bersama pada origin HTTPS. HTTP alamat LAN dan membuka berkas dari Files bukan pengganti uji HTTPS. Untuk uji standalone, buka origin percobaan yang sama melalui Add to Home Screen; halaman tidak mendaftarkan service worker atau menjanjikan dukungan offline. Keberhasilan pilot terpisah juga perlu divalidasi ulang di PWA Li-Fi setelah integrasi.

Pemeriksaan otomatis: `node --check prototipe/suara/suara.js` dan `python prototipe/suara/uji.py` (Python Playwright + Chrome terpasang). Uji membuka satu Chrome headless dan server loopback sementara, keduanya ditutup saat selesai; tidak memakai WSL. Lulus pada 17 Nov 2026. Screenshot lokal `pratinjau.png` diabaikan Git. Mesin suara di uji otomatis adalah tiruan, sehingga tidak mengukur suara nyata.

## Pemeriksaan iPhone sebelum integrasi

Perbaikan auto-stop terbaru: event browser tidak cukup andal pada uji pengguna. Versi kini memakai `getUserMedia` + analyser Web Audio (RMS, 80ms per sampel, ambang 0,012, suara minimum 160ms), berhenti setelah 1.800ms di bawah ambang. Indikator tingkat suara menunjukkan monitor aktif. Tanpa suara awal, batas tunggu 8 detik; batas seluruh sesi 60 detik. Aliran monitor tidak direkam, diunggah, atau disambungkan ke speaker; track dan AudioContext dilepas pada berhenti/batal/error. Layanan pengenalan kata tetap dikelola browser. Jika izin monitor gagal, pesan meminta berhenti manual. Kebisingan sekitar dapat melewati ambang dan menunda auto-stop; nilai awal perlu divalidasi di perangkat pengguna.

Uji tambahan: sumber audio sintetis melalui analyser Web Audio asli (tanpa event speechend) harus menyebabkan stop setelah sinyal menjadi diam. Ini menguji alur pengukuran, bukan kualitas mikrofon fisik atau bahasa Indonesia.

Perilaku terbaru menggantikan revisi transkrip-di-akhir di bawah: transkrip sementara/final kini tampil langsung di kolom. Jeda otomatis 1.800ms dimulai dari `speechend`, dibatalkan oleh `speechstart`; hasil baru mengulang hitungan jika tidak sedang ada event bicara aktif. Browser yang tidak memberi event aktivitas memakai waktu hasil pengenalan sebagai perkiraan. Ini bukan VAD/pengukur volume audio; latensi layanan atau kebijakan browser dapat mengubah waktu berhenti. Hasil final setelah `stop` tetap diterima sebelum `end`; tidak otomatis mengirim pesan. Uji jam browser memeriksa jeda pendek, lanjut bicara, berhenti setelah ambang, serta hasil final terlambat. Suara nyata perlu diuji pengguna.

Revisi umpan balik: visual kirim kini lingkaran 34px hitam `#0E0E10` dan panah putih 18px, dengan target sentuh tetap 44px. Warna mengikuti tombol kirim lama Li-Fi tema terang. Mode suara meminta sesi berkelanjutan, menampung hasil final di memori dan baru menaruhnya di kolom saat `end` atau setelah berhenti; hasil sementara tidak ditampilkan. Browser masih dapat mengakhiri sesi sendiri. Jika gagal atau dibatalkan, ucapan yang belum diterapkan tidak dimasukkan ke kolom.

Untuk laptop: buka URL lokal di Chrome biasa, bukan browser tertanam VS Code. API bisa terdeteksi dalam browser tertanam sementara layanan pengenalannya gagal. Error `network` hanya menyatakan komunikasi layanan suara gagal; tidak membuktikan internet terputus. Panel rincian memuat kode/pesan browser dan lingkungan, tanpa transkrip. Jika gagal di Chrome juga, bandingkan jaringan/browser dan gunakan dikte keyboard sementara; penyebab spesifik belum dibuktikan.

Revisi animasi 17 Nov: kapsul menyisakan ruang mikrofon terpisah saat kosong. Saat berisi teks (dan tidak sedang merekam), kapsul melebar selama 280ms, tombol menjadi panah 44px di dalam kapsul. Saat teks dihapus, mikrofon kembali terpisah. Reduced motion meniadakan transisi. Tes browser memeriksa geometri kedua keadaan, fallback error network, dan reduced motion selain alur suara sebelumnya.

1. Safari: mulai, izinkan mikrofon, ucapkan “Catat kopi lima belas ribu rupiah”, berhenti, periksa hasil, koreksi, kirim simulasi. Tidak boleh mengirim ke Li-Fi.
2. Ulangi dengan nama, tanggal, ucapan panjang, jeda/senyap, dan penolakan izin. Catat hasil tanpa menyalin data pribadi.
3. Batalkan saat mendengarkan: teks sebelum mulai harus kembali; hasil terlambat tidak boleh masuk. Pindah aplikasi: mikrofon harus berhenti.
4. Tutup dan buka ulang: transkrip tidak dipulihkan. Hasil sementara dibedakan dari hasil akhir.
5. Ulangi di halaman yang ditambahkan ke Home Screen. Jika tidak didukung atau layanan gagal, tetap bisa mengetik. Catat versi iOS, browser/PWA, izin dan pesan kegagalan.

Audio ditangani layanan browser (bisa diproses di server penyedianya). Tidak memakai API transkripsi berbayar Li-Fi dan tidak menjanjikan pengenalan offline. Belum diuji pada iPhone pengguna. Distribusi HTTPS belum dilakukan; belum ada PR/merge/deploy.
