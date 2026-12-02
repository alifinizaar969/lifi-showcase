-- Tahap 7: skill Li-Fi (prosedur khusus yang dimuat sesuai kebutuhan)
CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  nama TEXT NOT NULL,
  kategori TEXT NOT NULL,
  sumber TEXT NOT NULL,
  pemicu TEXT NOT NULL,
  prosedur TEXT NOT NULL,
  aktif INTEGER NOT NULL DEFAULT 1,
  bawaan INTEGER NOT NULL DEFAULT 1,
  diubah_pada TEXT
);

-- Skill yang dipakai di balasan Li-Fi (daftar slug dipisah koma), untuk lencana ⚡
ALTER TABLE pesan ADD COLUMN skill TEXT;
