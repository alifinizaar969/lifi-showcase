-- Akun Ibu Pasangan: satu akun untuk Sri Wahyuni ("Ibu Dinda", ibu Dinda Lestari). Sandi disimpan sebagai hash HMAC (bukan teks asli).
-- Obrolan Ibu Pasangan memakai obrolan.peran = 'ibu_pasangan'. Bukan peran 'ibu' (itu ibu raka).
-- Tidak ada migrasi reset setuju_privasi untuk peran ini: kartu privasi yang menyatakan keterbacaan sudah ada sejak akun pertama dibuat.
CREATE TABLE IF NOT EXISTS akun_ibu_pasangan (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  garam TEXT NOT NULL,
  sandi_hash TEXT NOT NULL,
  aktif INTEGER NOT NULL DEFAULT 1,
  setuju_privasi INTEGER NOT NULL DEFAULT 0,
  dibuat INTEGER NOT NULL
);
