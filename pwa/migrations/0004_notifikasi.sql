-- Tahap 6: notifikasi Li-Fi (pengganti ntfy)
CREATE TABLE IF NOT EXISTS langganan_push (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  perangkat TEXT,
  dibuat INTEGER NOT NULL,
  terakhir_ok INTEGER
);

-- Kotak notifikasi: semua yang pernah dikirim, supaya tombolnya bisa dipakai dari dalam aplikasi
CREATE TABLE IF NOT EXISTS notifikasi (
  id TEXT PRIMARY KEY,
  judul TEXT NOT NULL,
  pesan TEXT NOT NULL,
  tag TEXT,
  klik TEXT,
  tombol TEXT,          -- JSON [{label, jenis: 'buka'|'latar', url, dipakai}]
  prioritas INTEGER NOT NULL DEFAULT 3,
  dibuat INTEGER NOT NULL,
  dibaca INTEGER NOT NULL DEFAULT 0,
  terkirim INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_notifikasi_dibuat ON notifikasi(dibuat DESC);
