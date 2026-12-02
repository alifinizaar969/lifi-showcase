-- Jadwal rutin, patroli, dan pemicu lokasi Li-Fi yang dikendalikan dari aplikasi.
-- Daftar & nilai bawaan ada di src/jadwal.js; baris dibuat otomatis saat pertama dibaca.
CREATE TABLE IF NOT EXISTS jadwal_lifi (
  kunci TEXT PRIMARY KEY,
  aktif INTEGER NOT NULL DEFAULT 1,
  setelan TEXT NOT NULL DEFAULT '{}',
  terakhir TEXT,        -- penanda jalan terakhir (tanggal / slot) supaya tidak dobel
  galat TEXT,           -- pesan gagal terakhir (mis. token GitHub)
  diubah INTEGER
);
