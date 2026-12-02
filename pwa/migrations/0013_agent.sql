-- Agent Li-Fi tahap 1: pengawal tugas + cek akhir pekan
-- Tugas yang dikawal agent (id = id halaman Notion)
CREATE TABLE IF NOT EXISTS agent_tugas (
  tugas_id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  deadline TEXT,
  menit_total INTEGER NOT NULL,
  menit_selesai INTEGER NOT NULL DEFAULT 0,
  langkah TEXT,                       -- JSON: 3 langkah kecil (pengganti patroli "pecah tugas")
  status TEXT NOT NULL DEFAULT 'aktif', -- aktif | selesai | manual (dilepas pemilik)
  perlu_susun INTEGER NOT NULL DEFAULT 0,
  diperbarui INTEGER NOT NULL
);
-- Sesi kerja yang ditaruh agent di Google Calendar
CREATE TABLE IF NOT EXISTS agent_sesi (
  id TEXT PRIMARY KEY,
  tugas_id TEXT NOT NULL,
  mulai INTEGER NOT NULL,
  selesai INTEGER NOT NULL,
  event_id TEXT,
  status TEXT NOT NULL DEFAULT 'rencana', -- rencana | ditagih | selesai | dilewati | tanpa_kabar | batal | dihapus_pengguna
  dibuat INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS agent_sesi_mulai ON agent_sesi (status, mulai);
-- Jurnal: semua yang dipikirkan dan dilakukan agent (bisa dilihat pemilik)
CREATE TABLE IF NOT EXISTS agent_jurnal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  waktu INTEGER NOT NULL,
  jenis TEXT NOT NULL,                -- ai | rencana | tagih | tombol | sinkron | notif | galat | pengaman | akhir_pekan
  isi TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS agent_jurnal_waktu ON agent_jurnal (waktu);
-- Biaya AI agent per hari (WIB), dari jumlah token yang dilaporkan Claude
CREATE TABLE IF NOT EXISTS agent_biaya (
  tanggal TEXT PRIMARY KEY,
  panggilan INTEGER NOT NULL DEFAULT 0,
  token_masuk INTEGER NOT NULL DEFAULT 0,
  token_keluar INTEGER NOT NULL DEFAULT 0,
  usd REAL NOT NULL DEFAULT 0
);
-- Jatah notifikasi tidak mendesak per hari; kelebihannya dikumpulkan untuk rangkuman malam
CREATE TABLE IF NOT EXISTS agent_notif (
  tanggal TEXT PRIMARY KEY,
  jumlah INTEGER NOT NULL DEFAULT 0,
  tertunda TEXT NOT NULL DEFAULT '[]'
);
