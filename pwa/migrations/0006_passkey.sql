-- Passkey (Face ID) untuk masuk Li-Fi. Kata sandi tetap sebagai cadangan.
CREATE TABLE IF NOT EXISTS passkey (
  id TEXT PRIMARY KEY,          -- credential id (base64url)
  kunci_publik TEXT NOT NULL,   -- titik P-256 tak terkompresi 0x04||x||y (base64url)
  penghitung INTEGER NOT NULL DEFAULT 0,
  nama TEXT,
  dibuat INTEGER NOT NULL,
  dipakai INTEGER
);

-- Tantangan sekali pakai (berlaku 5 menit)
CREATE TABLE IF NOT EXISTS tantangan_passkey (
  tantangan TEXT PRIMARY KEY,
  jenis TEXT NOT NULL,          -- 'daftar' | 'masuk'
  dibuat INTEGER NOT NULL
);
