-- Akun teman: sandi disimpan sebagai hash HMAC (bukan teks asli). Obrolan teman memakai obrolan.peran = 'teman:<id>'.
CREATE TABLE IF NOT EXISTS akun_teman (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  garam TEXT NOT NULL,
  sandi_hash TEXT NOT NULL,
  aktif INTEGER NOT NULL DEFAULT 1,
  setuju_privasi INTEGER NOT NULL DEFAULT 0,
  dibuat INTEGER NOT NULL
);
-- Pembatas tebak sandi: IP disimpan sebagai hash, bukan alamat asli
CREATE TABLE IF NOT EXISTS gagal_masuk (
  ip TEXT NOT NULL,
  waktu INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gagal_masuk ON gagal_masuk (ip, waktu);
