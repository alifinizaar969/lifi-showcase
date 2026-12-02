-- Titip pesan: permintaan Ibu untuk Raka (pesan, jadwal, pengingat). Hanya isi titipan, bukan isi obrolan.
CREATE TABLE IF NOT EXISTS titipan (
  id TEXT PRIMARY KEY,
  dari TEXT NOT NULL DEFAULT 'ibu',
  jenis TEXT NOT NULL,           -- pesan | jadwal | pengingat
  pesan TEXT NOT NULL,
  data TEXT,                     -- JSON jadwal/pengingat
  status TEXT NOT NULL DEFAULT 'baru', -- baru | diterima | ditambahkan
  dibuat INTEGER NOT NULL,
  ditindak INTEGER
);
