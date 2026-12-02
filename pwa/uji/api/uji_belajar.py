"""Uji agent tahap 3 versi bebas (belajar dari pengalaman) dengan waktu tiruan. Butuh wrangler kedua (8788, lihat
06-pengujian) + mock.py; dijalankan dari pwa/uji setelah migrasi diterapkan ke /tmp/lifi-agent-state."""
import json, os, subprocess, datetime, urllib.request

PERSIST = os.environ.get('LIFI_PERSIST', '/tmp/lifi-agent-state')
URL = os.environ.get('LIFI_URL', 'http://localhost:8788')
WIB = datetime.timezone(datetime.timedelta(hours=7))
GAGAL = []
MURAJAAH = 'abcdefabcdefabcdefabcdefabcdef02'


def periksa(nama, syarat, info=''):
    print(('OK   ' if syarat else 'GAGAL ') + nama + ('' if syarat else f'  → {info}'))
    if not syarat:
        GAGAL.append(nama)


def sql(perintah):
    out = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--persist-to', PERSIST, '--json', '--command', perintah],
                         cwd='..', capture_output=True, text=True).stdout
    try:
        return json.loads(out)[0]['results']
    except Exception:
        return []


sandi = dict(l.strip().split('=', 1) for l in open('../.dev.vars') if '=' in l)
r = urllib.request.urlopen(urllib.request.Request(URL + '/api/masuk', json.dumps({'sandi': sandi['LIFI_SANDI']}).encode(), {'content-type': 'application/json'}))
KUE = '; '.join(c.split(';')[0] for c in r.headers.get_all('Set-Cookie') or [])


def panggil(path, data=None, raw=False):
    req = urllib.request.Request(URL + path, json.dumps(data).encode() if data is not None else None,
                                 {'content-type': 'application/json', 'Cookie': KUE}, method='POST' if data is not None else 'GET')
    try:
        with urllib.request.urlopen(req) as x:
            t = x.read()
            return x.status, (t.decode() if raw else json.loads(t or b'{}'))
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}')


detak = lambda t: panggil(f'/api/agent/detak?kini={int(t.timestamp() * 1000)}', {})
notif = lambda: panggil('/api/notif')[1]['daftar']
ms = lambda t: int(t.timestamp() * 1000)

panggil('/api/jadwal')  # baris jadwal_lifi dibuat saat pertama dibaca; tanpa ini D1 baru tidak punya baris ringkasan_pagi (uji goyah)
sql("DELETE FROM agent_sinyal; DELETE FROM agent_pelajaran; DELETE FROM agent_usulan_fitur; DELETE FROM agent_tugas; DELETE FROM agent_sesi; DELETE FROM agent_jurnal; "
    "DELETE FROM agent_notif; DELETE FROM notifikasi; DELETE FROM kebiasaan_log; DELETE FROM agent_biaya; DELETE FROM pengaturan WHERE kunci LIKE 'agent:%'; "
    "DELETE FROM skills WHERE sumber = 'Li-Fi (belajar)'; "
    "UPDATE jadwal_lifi SET aktif = 1 WHERE kunci IN ('agent','agent_belajar','pengawal_tugas'); "
    "UPDATE jadwal_lifi SET aktif = 0 WHERE kunci IN ('penjaga_keuangan','penjaga_kebiasaan','cek_akhir_pekan')")
jam_asli = (sql("SELECT setelan FROM jadwal_lifi WHERE kunci = 'ringkasan_pagi'") or [{'setelan': '{}'}])[0]['setelan']
os.makedirs('/tmp/lifi-uji', exist_ok=True)
json.dump([], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
t0 = ms(datetime.datetime.now(WIB)) - 3600000
for i in range(3):  # aturan angka bawaan tetap jalan
    sql(f"INSERT INTO agent_sinyal (waktu, jenis, isi) VALUES ({t0 - i}, 'sesi_gagal', '{{\"slot\":\"1:960\",\"ok\":false}}')")
panggil('/api/chat', {'pesan': 'bukan, akunnya gopay harusnya'}, raw=True)

besok = datetime.datetime.now(WIB).date() + datetime.timedelta(days=1)
while besok.weekday() == 6:
    besok += datetime.timedelta(days=1)
jam = lambda h, m, d=besok: datetime.datetime.combine(d, datetime.time(h, m), WIB)

# 1. masih begadang (chat 5 menit lalu) → belum merenung; 30 menit diam → merenung
sql(f"UPDATE pesan SET waktu = {ms(jam(1, 55))} WHERE id = (SELECT MAX(p.id) FROM pesan p JOIN obrolan o ON o.id = p.obrolan_id WHERE o.peran = 'pemilik' AND p.peran = 'user')")
detak(jam(2, 0))
periksa('tidak merenung saat pemilik masih chat', not sql("SELECT id FROM agent_pelajaran"))
detak(jam(2, 30))
pl = {p['teks']: p for p in sql("SELECT lapisan, bidang, teks, status, parameter FROM agent_pelajaran")}
cari = lambda kata: [p for t, p in pl.items() if kata in t or kata in (p['parameter'] or '')]
periksa('merenung setelah 30 menit diam', len(pl) > 0, pl)
periksa('tombol bebas: sesi_maks 60 aktif', any(p['status'] == 'aktif' for p in cari('"kunci":"sesi_maks","nilai":60')), pl)
periksa('kunci terkunci (batas biaya) ditolak', not cari('batas_biaya'))
periksa('tanpa bukti ditolak', not cari('"kunci":"jeda"'))
periksa('notif_jatah >6 jadi usulan', any(p['status'] == 'usulan' for p in cari('"kunci":"notif_jatah"')))
periksa('aturan Gopay aktif', any(p['status'] == 'aktif' for p in cari('Gopay')))
periksa('aturan yang menyentuh jam tenang jadi usulan', any(p['status'] == 'usulan' for p in cari('jam tenang')))
periksa('aturan angka bawaan tetap jalan (slot Senin 16.00)', bool(cari('"hindari":"1:960"')))
sk = sql("SELECT slug, aktif FROM skills WHERE sumber = 'Li-Fi (belajar)'")
periksa('skill baru dibuat Li-Fi', any(x['slug'] == 'rangkum-materi' and x['aktif'] == 1 for x in sk), sk)
periksa('skill bawaan tidak ditimpa', (sql("SELECT nama FROM skills WHERE slug = 'personal-executive-assistant'") or [{}])[0].get('nama') != 'TIMPA')
ft = sql("SELECT judul, status, issue_url FROM agent_usulan_fitur")
periksa('usulan fitur jadi GitHub Issue', ft and ft[0]['status'] == 'issue' and ft[0]['issue_url'], ft)
periksa('usul buka kunci jadi ✅', any(p['status'] == 'usulan' for p in cari('buka kunci')))
js = json.loads((sql("SELECT setelan FROM jadwal_lifi WHERE kunci = 'ringkasan_pagi'") or [{'setelan': '{}'}])[0]['setelan'])
periksa('jam ringkasan pagi digeser ke 07:15', js.get('jam') == '07:15', js)

# 2. tombol sesi_maks berlaku di agent: tugas baru → sesi maks 60 menit
TID = 'b1b1b1b1c2c2d3d3e4e4f5f5f5f5f5f5'
json.dump([{'id': TID, 'nama': 'Laporan', 'deadline': (besok + datetime.timedelta(days=5)).isoformat()}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
detak(jam(8, 0))
ss = sql(f"SELECT mulai, selesai FROM agent_sesi WHERE tugas_id = '{TID}'")
periksa('sesi kerja mengikuti sesi_maks 60', ss and all((s['selesai'] - s['mulai']) <= 3600000 for s in ss), ss)

# 3. kabar pagi + jam buka notifikasi tercatat
detak(jam(8, 10))
dg = [x for x in notif() if x['judul'].startswith('🧠 Li-Fi belajar')]
periksa('kabar pagi berisi temuan', bool(dg), [x['judul'] for x in notif()][:5])
st, _ = panggil(f"/api/notif/{dg[0]['id']}/buka", {}) if dg else (0, {})
periksa('jam notifikasi dibuka tercatat', st == 200 and sql(f"SELECT dibuka FROM notifikasi WHERE id = '{dg[0]['id']}'")[0]['dibuka'])

# 4. Dasbor: matikan pelajaran jam → setelan jadwal kembali; batalkan semua → skill nonaktif
st, d = panggil('/api/agent')
periksa('Dasbor memuat pelajaran & usulan fitur', st == 200 and d.get('pelajaran') and d.get('fitur'), d.keys() if isinstance(d, dict) else d)
pj = [p for p in d['pelajaran'] if 'ringkasan' in p['teks'].lower() or '07:15' in p['teks']]
panggil(f"/api/agent/pelajaran/{pj[0]['id']}", {'tindak': 'matikan'}) if pj else None
js = json.loads(sql("SELECT setelan FROM jadwal_lifi WHERE kunci = 'ringkasan_pagi'")[0]['setelan'])
periksa('dimatikan → jam ringkasan kembali ke setelan asli', js.get('jam') == json.loads(jam_asli).get('jam'), (js, jam_asli))
idx = next((k for k, b in enumerate(dg[0]['tombol']) if b['label'].startswith('↩️')), None) if dg else None
if idx is not None:
    panggil(f"/api/notif/{dg[0]['id']}/tombol/{idx}", {})
periksa('Batalkan semua → skill buatan Li-Fi nonaktif', (sql("SELECT aktif FROM skills WHERE slug = 'rangkum-materi'") or [{'aktif': 1}])[0]['aktif'] == 0)

# 5. masa percobaan pakai ukuran nyata: tugas memburuk → dicabut
sql(f"INSERT INTO agent_pelajaran VALUES ('cccc0000-0000-0000-0000-000000000001','A','tugas','Uji percobaan','{{\"atur\":{{\"kunci\":\"jeda\",\"nilai\":30}}}}','pola','aktif',1,100,{t0},0,{t0 - 15 * 86400000},{t0})")
for i in range(4):
    sql(f"INSERT INTO agent_sinyal (waktu, jenis, isi) VALUES ({t0 + i}, 'sesi_gagal', '{{}}')")
d3 = besok + datetime.timedelta(days=1)
if d3.weekday() == 6: d3 += datetime.timedelta(days=1)
detak(jam(2, 5, d3))
periksa('percobaan: keadaan memburuk → dicabut otomatis', sql("SELECT status FROM agent_pelajaran WHERE id = 'cccc0000-0000-0000-0000-000000000001'")[0]['status'] == 'dicabut')

# 6. Minggu: analisis memakai Sonnet
mg = d3 + datetime.timedelta(days=(6 - d3.weekday()) % 7 or 7)
detak(jam(2, 5, mg))
periksa('Minggu: merenung memakai Sonnet', any('merenungi' in j['isi'] and float(j['isi'].split('$')[-1]) > 0.01 for j in sql("SELECT isi FROM agent_jurnal WHERE jenis = 'ai'")))
os.remove('/tmp/lifi-uji/agent-tugas.json')
print('\nGAGAL:', GAGAL)
