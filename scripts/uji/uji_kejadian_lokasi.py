# Regresi crash kejadian_lokasi: status awal tanpa kunci "kuliah" tidak boleh KeyError.
# Jalankan: NOTION_TOKEN=x GEMINI_API_KEY=x python3 scripts/uji/uji_kejadian_lokasi.py
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import lifi_kejadian as lk
lk.kirim = lambda *a, **k: None
lk.lifi.aman = lambda n, f, d: d
hasil = {}
st = {}; lk.kejadian_lokasi(st, 'tiba', 'Kampus'); hasil['status kosong'] = len(st.get('kuliah', {})) == 1
st = {'kuliah': {'2020-01-01': 'hadir'}}; lk.kejadian_lokasi(st, 'tiba', 'Kampus'); hasil['status berisi dipertahankan'] = '2020-01-01' in st['kuliah'] and len(st['kuliah']) == 2
hari = lk.lifi.sekarang_wib().date().isoformat()
st = {'kuliah': {hari: 'Kuliah X: selesai'}}; lk.kejadian_lokasi(st, 'tiba', 'Kampus'); hasil['status hari ini tidak ditimpa'] = st['kuliah'][hari] == 'Kuliah X: selesai'
st = {}; lk.kejadian_lokasi(st, 'pergi', 'Kos teman'); hasil['tempat lain tanpa crash'] = st['lokasi']['tempat'] == 'Kos teman'
print(hasil); print('GAGAL:', [k for k, v in hasil.items() if not v]); sys.exit(1 if not all(hasil.values()) else 0)
