"""Uji agent tahap 2 (penjaga kebiasaan + keuangan) dengan waktu tiruan. Butuh wrangler kedua (8788, kalender tiruan, lihat
06-pengujian) + mock.py; dijalankan dari pwa/uji. Hari tiruan: Minggu depan (cek sangu & laporan pekan)."""
import json, os, subprocess, datetime, urllib.request

PERSIST = os.environ.get('LIFI_PERSIST', '/tmp/lifi-agent-state')
URL = os.environ.get('LIFI_URL', 'http://localhost:8788')
WIB = datetime.timezone(datetime.timedelta(hours=7))
GAGAL = []
MURAJAAH = 'abcdefabcdefabcdefabcdefabcdef02'
CATAT = 'abcdefabcdefabcdefabcdefabcdef01'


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


def panggil(path, data=None):
    req = urllib.request.Request(URL + path, json.dumps(data).encode() if data is not None else None,
                                 {'content-type': 'application/json', 'Cookie': KUE}, method='POST' if data is not None else 'GET')
    try:
        with urllib.request.urlopen(req) as x:
            return x.status, json.loads(x.read() or b'{}')
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}')


def detak(t):
    return panggil(f'/api/agent/detak?kini={int(t.timestamp() * 1000)}', {})


def notif():
    return panggil('/api/notif')[1]['daftar']


def tombol(n, label_awal, t=None):
    i = next((k for k, b in enumerate(n.get('tombol') or []) if b['label'].startswith(label_awal)), None)
    return panggil(f"/api/notif/{n['id']}/tombol/{i}" + (f'?kini={int(t.timestamp() * 1000)}' if t else ''), {}) if i is not None else (0, {})


sql("DELETE FROM agent_tugas; DELETE FROM agent_sesi; DELETE FROM agent_jurnal; DELETE FROM agent_notif; DELETE FROM notifikasi; "
    "DELETE FROM kebiasaan_log; DELETE FROM agent_pelajaran; DELETE FROM agent_sinyal; DELETE FROM pengaturan WHERE kunci LIKE 'agent:%'; "
    "UPDATE jadwal_lifi SET aktif = 0 WHERE kunci = 'agent_belajar'; "
    "UPDATE jadwal_lifi SET aktif = 1 WHERE kunci IN ('agent','penjaga_keuangan','penjaga_kebiasaan')")
os.makedirs('/tmp/lifi-uji', exist_ok=True)
json.dump([], open('/tmp/lifi-uji/agent-tugas.json', 'w'))

hari = datetime.datetime.now(WIB).date()
minggu = hari + datetime.timedelta(days=(6 - hari.weekday()) % 7 or 7)
jam = lambda h, m, d=minggu: datetime.datetime.combine(d, datetime.time(h, m), WIB)
tgl = minggu.isoformat()

# 1. sebelum Mengaji selesai: belum ditagih; setelah 19.30: tagih muraja'ah dengan 2 tombol
st, r = detak(jam(19, 5))
periksa('detak jalan', st == 200 and r.get('ok'), (st, r))
periksa("muraja'ah belum ditagih sebelum Mengaji selesai", not any('Muraja' in x['judul'] for x in notif()))
detak(jam(19, 35))
m = [x for x in notif() if x['judul'].startswith("📖 Muraja'ah")]
periksa("muraja'ah ditagih setelah Mengaji selesai", m and len(m[0]['tombol']) == 2 and 'Muraja' in m[0]['pesan'], notif()[:2])
st, r = tombol(m[0], '✅') if m else (0, {})
log = sql(f"SELECT status FROM kebiasaan_log WHERE kebiasaan_id = '{MURAJAAH}' AND tanggal = '{tgl}'")
periksa('tombol Sudah mencatat log', st == 200 and log and log[0]['status'] == 'sudah', (st, r, log))
detak(jam(19, 50))
periksa("tidak ditagih dua kali", len([x for x in notif() if x['judul'].startswith("📖 Muraja'ah")]) == 1)

# 2. Minggu 20.05: sangu belum tercatat -> tanya dengan tombol jumlah terakhir; tombol mencatat pemasukan
detak(jam(20, 5))
s = [x for x in notif() if x['judul'] == 'Sangu hari ini sudah masuk?']
periksa('cek sangu Minggu malam', s and any(b['label'].startswith('✅ Sudah, Rp500rb') for b in s[0]['tombol']), notif()[:3])
awal = len(open('/tmp/mock-log.jsonl').read().splitlines())
st, r = tombol(s[0], '✅') if s else (0, {})
baru = [json.loads(l) for l in open('/tmp/mock-log.jsonl').read().splitlines()[awal:]]
periksa('tombol sangu mencatat Pemasukan', st == 200 and any(x.get('path') == '/v1/pages' and 'Sangu' in json.dumps(x.get('body')) and tgl in json.dumps(x.get('body')) for x in baru), (st, r))

# 3. 20.35: laporan pekan; 21.05: belum ada catatan uang -> notif sendiri dengan pesan singkat
detak(jam(20, 35))
periksa('laporan uang pekan ini', any(x['judul'] == 'Uang pekan ini' and 'keluar' in x['pesan'] for x in notif()))
detak(jam(21, 5))
c = [x for x in notif() if 'belum ada catatan uang' in x['judul']]
periksa('tagih catat uang 21.00 (notif sendiri, singkat)', c and len(c[0]['pesan']) < 120, notif()[:3])
periksa('notif kebiasaan/sangu tidak memakan jatah harian', (sql(f"SELECT jumlah FROM agent_notif WHERE tanggal = '{tgl}'") or [{'jumlah': 0}])[0]['jumlah'] <= 2)

# 4. besok pagi: catat uang yang ditagih jadi terlewat
detak(jam(6, 5, minggu + datetime.timedelta(days=1)))
log = sql(f"SELECT status FROM kebiasaan_log WHERE kebiasaan_id = '{CATAT}' AND tanggal = '{tgl}'")
periksa('evaluasi pagi: catat uang terlewat', log and log[0]['status'] == 'terlewat', log)

# 5. dua hari terlewat + dilewati -> tawaran meringankan (sekali)
senin = minggu + datetime.timedelta(days=1)
for d in (2, 3):
    sql(f"INSERT OR REPLACE INTO kebiasaan_log (kebiasaan_id, tanggal, status, waktu) VALUES ('{MURAJAAH}', '{(minggu - datetime.timedelta(days=d)).isoformat()}', 'terlewat', 0)")
sql(f"DELETE FROM kebiasaan_log WHERE kebiasaan_id = '{MURAJAAH}' AND tanggal = '{tgl}'")
sql(f"INSERT INTO kebiasaan_log (kebiasaan_id, tanggal, status, waktu) VALUES ('{MURAJAAH}', '{(minggu - datetime.timedelta(days=1)).isoformat()}', 'terlewat', 0)")
detak(jam(19, 40, senin))
m = [x for x in notif() if x['judul'].startswith("📖 Muraja'ah")][0]
tombol(m, '⏭️', jam(19, 41, senin))
periksa('tawaran meringankan setelah 3 kali terlewat', any('terlewat 3 kali' in x['judul'] for x in notif()), [x['judul'] for x in notif()[:4]])

# 6. ramalan tersimpan untuk laporan
periksa('ramalan akhir bulan dihitung', any(x['kunci'] == 'agent:ramalan:terakhir' for x in sql("SELECT kunci FROM pengaturan WHERE kunci LIKE 'agent:ramalan:%'")))
# 7. chat pemilik membawa ramalan terakhir + streak kebiasaan
req = urllib.request.Request(URL + '/api/chat', json.dumps({'pesan': 'cek penjaga'}).encode(), {'content-type': 'application/json', 'Cookie': KUE}, method='POST')
periksa('chat tahu ramalan & streak', 'PENJAGA_ADA' in urllib.request.urlopen(req).read().decode())
os.remove('/tmp/lifi-uji/agent-tugas.json')
print('\nGAGAL:', GAGAL)
