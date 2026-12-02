-- Akun pasangan: satu akun untuk Dinda Lestari ("kekasih bos"). Sandi disimpan sebagai hash HMAC (bukan teks asli).
-- Obrolan pasangan memakai obrolan.peran = 'pasangan'.
CREATE TABLE IF NOT EXISTS akun_pasangan (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  garam TEXT NOT NULL,
  sandi_hash TEXT NOT NULL,
  aktif INTEGER NOT NULL DEFAULT 1,
  setuju_privasi INTEGER NOT NULL DEFAULT 0,
  dibuat INTEGER NOT NULL
);
