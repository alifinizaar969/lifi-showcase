-- Tahap 2: ingatan Li-Fi dan pengaturan
CREATE TABLE IF NOT EXISTS ingatan (
  id TEXT PRIMARY KEY,
  kategori TEXT NOT NULL,
  isi TEXT NOT NULL,
  -- usulan = menunggu ✓/✗, aktif = dipakai, ditolak = disimpan agar tidak diusulkan lagi
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('usulan', 'aktif', 'ditolak')),
  disematkan INTEGER NOT NULL DEFAULT 0,
  sumber TEXT NOT NULL DEFAULT 'manual',
  obrolan_id TEXT,
  dibuat INTEGER NOT NULL,
  diubah INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ingatan_status ON ingatan(status, disematkan DESC, diubah DESC);

CREATE TABLE IF NOT EXISTS pengaturan (
  kunci TEXT PRIMARY KEY,
  nilai TEXT NOT NULL
);
