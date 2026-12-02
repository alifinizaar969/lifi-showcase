-- Agent tahap 3 versi bebas: kapan notifikasi dibuka (bahan belajar jam notifikasi) + usulan fitur dari Li-Fi
ALTER TABLE notifikasi ADD COLUMN dibuka INTEGER;
CREATE TABLE IF NOT EXISTS agent_usulan_fitur (
  id TEXT PRIMARY KEY,
  judul TEXT NOT NULL,
  isi TEXT NOT NULL,
  status TEXT NOT NULL,      -- baru | issue | gagal
  issue_url TEXT,
  dibuat INTEGER NOT NULL
);
