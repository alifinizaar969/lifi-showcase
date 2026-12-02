-- Ringkasan otomatis per obrolan (pesan yang sudah keluar dari jendela riwayat yang dikirim ke AI)
CREATE TABLE IF NOT EXISTS ringkasan_obrolan (
  obrolan_id TEXT PRIMARY KEY,
  isi TEXT NOT NULL,
  sampai_pesan INTEGER NOT NULL,
  diubah INTEGER NOT NULL
);
