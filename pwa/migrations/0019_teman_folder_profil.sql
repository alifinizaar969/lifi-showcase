-- Folder obrolan per akun (NULL = pemilik, selain itu id akun teman) dan profil teman (nama lengkap, panggilan, cara merespons)
ALTER TABLE folder_obrolan ADD COLUMN akun_id TEXT;
CREATE INDEX IF NOT EXISTS idx_folder_akun ON folder_obrolan (akun_id, urutan);
ALTER TABLE akun_teman ADD COLUMN nama_lengkap TEXT NOT NULL DEFAULT '';
ALTER TABLE akun_teman ADD COLUMN panggilan TEXT NOT NULL DEFAULT '';
ALTER TABLE akun_teman ADD COLUMN preferensi TEXT NOT NULL DEFAULT '';
