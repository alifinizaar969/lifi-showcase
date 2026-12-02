-- Tahap 5: struk aksi (usulan Li-Fi yang menunggu BETUL)
CREATE TABLE IF NOT EXISTS aksi (
  id TEXT PRIMARY KEY,
  obrolan_id TEXT NOT NULL,
  pesan_id INTEGER,
  jenis TEXT NOT NULL,
  data TEXT NOT NULL,
  -- usulan = menunggu, jalan = sudah ditulis, tolak = tidak jadi, batal = dibatalkan setelah jalan
  status TEXT NOT NULL DEFAULT 'usulan' CHECK (status IN ('usulan', 'jalan', 'tolak', 'batal')),
  hasil TEXT,
  dibuat INTEGER NOT NULL,
  dijalankan INTEGER
);
CREATE INDEX IF NOT EXISTS idx_aksi_obrolan ON aksi(obrolan_id, dibuat);
