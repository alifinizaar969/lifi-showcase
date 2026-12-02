-- Tahap 4c: pengingat jadwal teman (menit sebelum mulai, 0 = mati) dan ajakan nongkrong pemilik <-> teman.
ALTER TABLE akun_teman ADD COLUMN pengingat INTEGER NOT NULL DEFAULT 30;
ALTER TABLE jadwal_teman ADD COLUMN diingatkan INTEGER NOT NULL DEFAULT 0;
-- Satu baris per penerima; kelompok = satu ajakan ke beberapa orang. dari/untuk: 'pemilik' atau 'teman:<id>'.
CREATE TABLE IF NOT EXISTS ajakan (
  id TEXT PRIMARY KEY,
  kelompok TEXT NOT NULL,
  dari TEXT NOT NULL,
  untuk TEXT NOT NULL,
  judul TEXT NOT NULL,
  mulai INTEGER NOT NULL,
  selesai INTEGER NOT NULL,
  tempat TEXT NOT NULL DEFAULT '',
  catatan TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'menunggu',
  balasan TEXT NOT NULL DEFAULT '',
  hasil TEXT NOT NULL DEFAULT '',
  dibuat INTEGER NOT NULL,
  dijawab INTEGER
);
CREATE INDEX IF NOT EXISTS idx_ajakan_untuk ON ajakan (untuk, status);
CREATE INDEX IF NOT EXISTS idx_ajakan_dari ON ajakan (dari, dibuat);
