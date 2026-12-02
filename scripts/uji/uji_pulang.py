# Uji saran pulang akhir pekan (Kamis sore, Sabtu–Minggu kosong). Jalankan: NOTION_TOKEN=x python3 scripts/uji_pulang.py
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from datetime import date
import lifi_kejadian as k
kirim = []; k.kirim = lambda j, i, **kw: kirim.append(j); k.ai_json = lambda *a, **kw: {}
k.lifi.GCAL_ICS_URL = "x"
kamis = date(2026, 11, 19)
k.lifi.ambil_acara_ics = lambda *a: []
st = {}; k.saran_pulang_pekan(st, kamis); assert kirim == ["Akhir pekan kosong"], kirim
k.saran_pulang_pekan(st, kamis); assert len(kirim) == 1, "sekali per minggu"
k.lifi.ambil_acara_ics = lambda *a: [{"judul": "Konser FSTVLST"}]
k.saran_pulang_pekan({}, kamis); assert len(kirim) == 1, "ada acara -> tidak kirim"
k.lifi.ambil_acara_ics = lambda *a: (_ for _ in ()).throw(RuntimeError("ics"))
k.saran_pulang_pekan({}, kamis); assert len(kirim) == 1, "kalender gagal -> tidak menebak"
k.lifi.ambil_acara_ics = lambda *a: []
k.saran_pulang_pekan({}, date(2026, 11, 20)); assert len(kirim) == 1, "bukan Kamis"
print("OK")
