# Uji radar hujan: hujan sore beruntun (slot per jam) hanya satu notifikasi. Jalankan: NOTION_TOKEN=x python3 scripts/uji_hujan.py
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from datetime import datetime, timedelta
import lifi_kejadian as k
kirim = []; k.kirim = lambda j, i, **kw: kirim.append(j)
k.peringatan_dini = lambda area: []
st = {}
mulai = datetime(2026, 11, 12, 14, tzinfo=k.lifi.WIB)
for jam in range(9):  # 14.00–22.00 hujan terus
    w = mulai + timedelta(hours=jam)
    k.hujan_dekat = lambda *a, w=w: ({"desc": "Hujan Ringan"}, w)
    k.lifi.sekarang_wib = lambda w=w: w - timedelta(minutes=30)
    k.radar_hujan(st)
assert kirim == ["Hujan sebentar lagi"], kirim
print("OK")
