-- Pengingat pribadi dari chat. Teks ditulis Claude saat chat; dikirim Worker (cron tiap menit) tanpa AI.
CREATE TABLE IF NOT EXISTS pengingat (
  id TEXT PRIMARY KEY,
  judul TEXT NOT NULL,
  pesan TEXT NOT NULL,
  waktu INTEGER NOT NULL,          -- jadwal kirim berikutnya (ms)
  ulang TEXT NOT NULL DEFAULT 'sekali', -- sekali | harian | mingguan
  hari TEXT NOT NULL DEFAULT '',   -- untuk mingguan: "Senin, Rabu"
  jam TEXT NOT NULL,               -- HH:MM WIB
  aktif INTEGER NOT NULL DEFAULT 1,
  dibuat INTEGER NOT NULL,
  terakhir INTEGER
);
CREATE INDEX IF NOT EXISTS idx_pengingat_jatuh ON pengingat (aktif, waktu);
