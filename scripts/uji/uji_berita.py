# Uji cek_berita: satu kejadian satu notifikasi. Jalankan: NOTION_TOKEN=x python3 scripts/uji_berita.py
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import lifi_kejadian as k
terkirim=[]; k.kirim=lambda j,i,**kw: terkirim.append((j,i))
k.nyala=lambda x: True; k.setelan=lambda a,b,c: c
pool={'band':[], 'konser':[]}
k.ambil_berita=lambda q: pool['band'] if 'Dongker' in q else pool['konser']
st={"berita_lihat":[]}
# putaran 1: dua berita kejadian sama -> satu notif
pool['band']=[{"judul":"Opie Kumis Jawab soal Alasan Singgung Band Dongker","sumber":"Kompas","link":"u1"},
              {"judul":"Opie Kumis Tegur Dongker, Netizen Ramai","sumber":"Detik","link":"u2"}]
k.ai_json=lambda t,d,kunci=None: {"notif":[{"pilih":[0,1],"judul":"Opie Kumis tegur Dongker","isi":"Opie Kumis menegur Dongker dan menjelaskan alasannya."}]}
k.cek_berita(st); assert len(terkirim)==1, terkirim
# putaran 2: judul beda, kejadian sama -> AI tidak memilih apa pun -> tidak ada notif
pool['band']+=[{"judul":"Alasan Opie Kumis Hapus Video yang Tegur Band Dongker di Instagram","sumber":"Kompas","link":"u3"}]
seen={}
def ai2(t,d,kunci=None):
    seen['d']=d; return {"notif":[]}
k.ai_json=ai2
k.cek_berita(st); assert len(terkirim)==1, terkirim
assert seen.get('d') is None or seen['d']['sudah_dikabarkan'], 'riwayat terkirim harus dikirim ke AI'
# putaran 3: kejadian baru -> notif baru
pool['band']+=[{"judul":"Dongker Umumkan Tur Jawa 2027","sumber":"Tempo","link":"u4"}]
k.ai_json=lambda t,d,kunci=None: {"notif":[{"pilih":[0],"judul":"Dongker tur Jawa","isi":"Dongker mengumumkan tur Jawa tahun depan."}]}
k.cek_berita(st); assert len(terkirim)==2, terkirim
# putaran 4: AI gagal -> tidak kirim, berita ditahan
pool['band']+=[{"judul":"FSTVLST Rilis Single Baru","sumber":"X","link":"u5"}]
k.ai_json=lambda t,d,kunci=None: {}
k.cek_berita(st); assert len(terkirim)==2
assert any('fstvlst' in x for x in st['berita_lihat'])==False, 'berita harus ditahan untuk dicoba lagi'
print("OK", terkirim, len(st['berita_terkirim']))
