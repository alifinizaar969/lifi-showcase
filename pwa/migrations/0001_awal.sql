-- Riwayat obrolan Li-Fi
CREATE TABLE IF NOT EXISTS obrolan (
  id TEXT PRIMARY KEY,
  judul TEXT NOT NULL,
  dibuat INTEGER NOT NULL,
  diubah INTEGER NOT NULL,
  disematkan INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS pesan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  obrolan_id TEXT NOT NULL REFERENCES obrolan(id) ON DELETE CASCADE,
  peran TEXT NOT NULL CHECK (peran IN ('user', 'lifi')),
  isi TEXT NOT NULL,
  waktu INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pesan_obrolan ON pesan(obrolan_id, id);
CREATE INDEX IF NOT EXISTS idx_obrolan_diubah ON obrolan(disematkan DESC, diubah DESC);

-- Cache konteks Notion (supaya chat tidak menunggu Notion setiap kali)
CREATE TABLE IF NOT EXISTS cache_konteks (
  kunci TEXT PRIMARY KEY,
  isi TEXT NOT NULL,
  waktu INTEGER NOT NULL
);
