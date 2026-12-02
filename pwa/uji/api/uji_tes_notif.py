# Tes notifikasi untuk semua akun (8787 + mock.py + mockpush.py): pemilik, Ibu, dan teman bisa mengirim tes ke HP-nya sendiri,
# kalimat sesuai akun, tidak nyasar ke HP akun lain, Ibu/teman diberi jeda 20 detik.
import json, os, time, urllib.request, urllib.error
B = os.environ.get('LIFI_URL', 'http://localhost:8787')
PUSH_LOG = '/tmp/lifi-uji/push-log.jsonl'
r = {}

def js(path, metode='GET', body=None, kue=None):
    req = urllib.request.Request(B + path, method=metode, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'content-type': 'application/json', **({'cookie': kue} if kue else {})})
    try: res = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e: res = e
    isi = res.read().decode()
    try: d = json.loads(isi)
    except Exception: d = isi
    return res.status, d, [c.split(';')[0] for c in (res.headers.get_all('set-cookie') or [])]

own = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'})[2][0]
ibu = js('/api/masuk', 'POST', {'sandi': 'sandi-ibu-123'})[2][0]; js('/api/ibu/setuju', 'POST', {}, ibu)
for t in js('/api/akun-teman', kue=own)[1]['akun']: js('/api/akun-teman/' + t['id'], 'DELETE', kue=own)
js('/api/akun-teman', 'POST', {'nama': 'Budi Santoso', 'sandi': 'sandi-teman-ddd'}, own)
tmn = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-ddd'})[2][0]; js('/api/teman/setuju', 'POST', {}, tmn)
js('/api/profil', 'POST', {'panggilan': 'Budi'}, tmn)

sub = json.load(open('/tmp/lifi-uji/push-sub.json'))
for kue, hp in ((own, 'hp-pemilik'), (ibu, 'hp-ibu'), (tmn, 'hp-teman')):
    js('/api/push/langganan', 'POST', {**sub, 'endpoint': sub['endpoint'].replace('hp1', hp)}, kue)

HARAP = {
    'pemilik': ('hp-pemilik', own, 'Notifikasi di perangkat ini sudah aktif. Pengingat, tagihan, dan perubahan jadwal akan saya sampaikan lewat sini.'),
    'Ibu': ('hp-ibu', ibu, 'Notifikasi di HP Ibu sudah aktif. Kabar dan balasan dari Raka akan saya sampaikan lewat sini.'),
    'teman': ('hp-teman', tmn, 'Notifikasi di HP Budi sudah aktif. Pengingat jadwal dan ajakan akan saya sampaikan lewat sini.'),
}
for nama, (hp, kue, pesan) in HARAP.items():
    open(PUSH_LOG, 'w').close()
    st, d, _ = js('/api/push/tes', 'POST', {}, kue)
    time.sleep(1.5)
    log = [json.loads(x) for x in open(PUSH_LOG).read().splitlines()]
    sampai = [x for x in log if x['path'].endswith(hp)]
    r[f'{nama}: tes diterima server'] = st == 200 and d.get('terkirim')
    r[f'{nama}: sampai ke HP sendiri'] = bool(sampai) and 'galat' not in sampai[0]
    r[f'{nama}: tidak nyasar ke HP akun lain'] = len(log) == len(sampai)
    st, n, _ = js('/api/notif', kue=kue)
    terbaru = (n.get('daftar') or [{}])[0]
    r[f'{nama}: judul & kalimat sesuai'] = terbaru.get('judul') == 'Tes notifikasi' and terbaru.get('pesan') == pesan
    if not r[f'{nama}: judul & kalimat sesuai']: print(nama, terbaru)

r['Ibu: tes beruntun ditahan 20 detik'] = js('/api/push/tes', 'POST', {}, ibu)[0] == 429
r['teman: tes beruntun ditahan 20 detik'] = js('/api/push/tes', 'POST', {}, tmn)[0] == 429
r['pemilik: tidak ditahan'] = js('/api/push/tes', 'POST', {}, own)[0] == 200

for k, v in r.items(): print('OK  ' if v else 'GAGAL', k)
print('GAGAL:', [k for k, v in r.items() if not v])
