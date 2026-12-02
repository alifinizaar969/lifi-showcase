-- Alat bersama chat + agent (Putaran 70): usulan fitur bisa datang dari chat (struk Betul) selain dari agent Belajar.
-- sumber: agent | chat (jatah 3 Issue/minggu hanya untuk agent; chat maks 5/hari). nomor: nomor Issue (untuk Batalkan = tutup Issue).
-- status kini: baru | issue | gagal | ditutup
ALTER TABLE agent_usulan_fitur ADD COLUMN sumber TEXT NOT NULL DEFAULT 'agent';
ALTER TABLE agent_usulan_fitur ADD COLUMN nomor INTEGER;
