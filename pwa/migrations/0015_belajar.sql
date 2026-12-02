-- Agent tahap 3: belajar dari pengalaman
-- Tanda dari kenyataan (sesi gagal/berhasil, tugas selesai, ...) yang tidak tersimpan di tabel lain
CREATE TABLE IF NOT EXISTS agent_sinyal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  waktu INTEGER NOT NULL,
  jenis TEXT NOT NULL,
  isi TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS agent_sinyal_waktu ON agent_sinyal (jenis, waktu);
-- Pelajaran: lapisan A (angka/pengaturan, tanpa AI) dan B (aturan tertulis dari AI)
-- status: aktif | usulan | ditolak | dibatalkan (oleh pemilik) | dicabut (otomatis) | digabung | diganti
CREATE TABLE IF NOT EXISTS agent_pelajaran (
  id TEXT PRIMARY KEY,
  lapisan TEXT NOT NULL,
  bidang TEXT NOT NULL,
  teks TEXT NOT NULL,
  parameter TEXT,
  sumber TEXT NOT NULL,
  status TEXT NOT NULL,
  bukti INTEGER NOT NULL DEFAULT 0,
  dasar INTEGER NOT NULL DEFAULT 0,
  uji_sampai INTEGER NOT NULL DEFAULT 0,
  dikabari INTEGER NOT NULL DEFAULT 0,
  dibuat INTEGER NOT NULL,
  diubah INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS agent_pelajaran_status ON agent_pelajaran (status, diubah);
ALTER TABLE kebiasaan_log ADD COLUMN jeda INTEGER;
ALTER TABLE agent_tugas ADD COLUMN kategori TEXT;
