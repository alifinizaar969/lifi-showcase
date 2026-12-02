-- Riwayat chat Ibu disimpan terpisah: hanya Ibu yang melihat obrolannya, pemilik hanya obrolannya sendiri
ALTER TABLE obrolan ADD COLUMN peran TEXT NOT NULL DEFAULT 'pemilik';
CREATE INDEX IF NOT EXISTS idx_obrolan_peran ON obrolan (peran, disematkan DESC, diubah DESC);
