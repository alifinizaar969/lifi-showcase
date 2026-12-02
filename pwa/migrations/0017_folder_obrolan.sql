-- Folder obrolan buatan pemilik (hanya untuk mengelompokkan; urutan diatur pemilik)
CREATE TABLE IF NOT EXISTS folder_obrolan (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  ikon TEXT NOT NULL DEFAULT '📁',
  urutan INTEGER NOT NULL DEFAULT 0,
  dibuat INTEGER NOT NULL
);
ALTER TABLE obrolan ADD COLUMN folder_id TEXT;
CREATE INDEX IF NOT EXISTS idx_obrolan_folder ON obrolan (folder_id, diubah);
