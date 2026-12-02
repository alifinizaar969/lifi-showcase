-- Agent tahap 2: catatan harian penjaga kebiasaan (status: ditagih, sudah, lewati, terlewat, libur)
CREATE TABLE IF NOT EXISTS kebiasaan_log (
  kebiasaan_id TEXT NOT NULL,
  tanggal TEXT NOT NULL,
  status TEXT NOT NULL,
  waktu INTEGER,
  PRIMARY KEY (kebiasaan_id, tanggal)
);
