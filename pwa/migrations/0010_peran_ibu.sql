-- Akun ibu: langganan push dan kotak notifikasi dipisah per peran ('pemilik' atau 'ibu')
ALTER TABLE langganan_push ADD COLUMN peran TEXT NOT NULL DEFAULT 'pemilik';
ALTER TABLE notifikasi ADD COLUMN peran TEXT NOT NULL DEFAULT 'pemilik';
