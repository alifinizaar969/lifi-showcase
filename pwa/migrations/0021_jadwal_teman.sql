-- Jadwal pribadi teman (Tahap 4a). Waktu disimpan sebagai epoch milidetik; ditampilkan dalam WIB.
CREATE TABLE IF NOT EXISTS jadwal_teman (
  id TEXT PRIMARY KEY,
  akun_id TEXT NOT NULL,
  judul TEXT NOT NULL,
  mulai INTEGER NOT NULL,
  selesai INTEGER NOT NULL,
  catatan TEXT NOT NULL DEFAULT '',
  dibuat INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jadwal_teman ON jadwal_teman (akun_id, mulai);
