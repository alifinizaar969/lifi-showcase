-- Pencatat biaya chat pemilik (Claude) per hari per model, dan jejak alat baca yang dipakai tiap jawaban.
CREATE TABLE IF NOT EXISTS chat_biaya (
  tanggal TEXT NOT NULL,
  model TEXT NOT NULL,
  pesan INTEGER NOT NULL DEFAULT 0,
  panggilan INTEGER NOT NULL DEFAULT 0,
  token_masuk INTEGER NOT NULL DEFAULT 0,
  cache_baca INTEGER NOT NULL DEFAULT 0,
  cache_tulis INTEGER NOT NULL DEFAULT 0,
  token_keluar INTEGER NOT NULL DEFAULT 0,
  cari INTEGER NOT NULL DEFAULT 0,
  usd REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (tanggal, model)
);
ALTER TABLE pesan ADD COLUMN alat TEXT;
