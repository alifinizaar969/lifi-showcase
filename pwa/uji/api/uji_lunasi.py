"""Uji lunasi_tagihan: akun wajib (tanpa akun tidak ada yang ditulis), pelunasan sekaligus mencatat pengeluaran
'Tagihan & Cicilan', dan Batalkan juga membuang transaksinya. Jalankan: pwa/uji/alat/jalan.sh api/uji_lunasi.py"""
import json, os, subprocess, urllib.request

URL = os.environ.get('LIFI_URL', 'http://localhost:8787')
GAGAL = []


def periksa(nama, syarat, info=''):
    print(('OK   ' if syarat else 'GAGAL ') + nama + ('' if syarat else f'  → {info}'))
    if not syarat:
        GAGAL.append(nama)


sandi = dict(l.strip().split('=', 1) for l in open('../.dev.vars') if '=' in l)
r = urllib.request.urlopen(urllib.request.Request(URL + '/api/masuk', json.dumps({'sandi': sandi['LIFI_SANDI']}).encode(), {'content-type': 'application/json'}))
kue = '; '.join(c.split(';')[0] for c in r.headers.get_all('Set-Cookie') or [])


def kirim(path, data=None):
    req = urllib.request.Request(URL + path, json.dumps(data).encode() if data is not None else None,
                                 {'content-type': 'application/json', 'Cookie': kue}, method='POST' if data is not None else 'GET')
    try:
        with urllib.request.urlopen(req) as x:
            return x.status, x.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


open('/tmp/mock-log.jsonl', 'a').close()
awal = len(open('/tmp/mock-log.jsonl').read().splitlines())
log = lambda: [json.loads(l) for l in open('/tmp/mock-log.jsonl').read().splitlines()[awal:]]
# log POST mock tidak punya kolom method: path persis /v1/pages = membuat halaman
tulis = lambda: [x for x in log() if x.get('path') == '/v1/pages' or (x.get('method') == 'PATCH' and '/v1/pages/' in x.get('path', ''))]

kirim('/api/chat', {'pesan': 'lunas tanpa akun'})
periksa('tanpa akun: tidak ada yang ditulis ke Notion', not tulis(), tulis())

kirim('/api/chat', {'pesan': 'lunas internet'})
w = tulis()
patch = [x for x in w if x.get('method') == 'PATCH' and x['path'].endswith('/pages/' + 'bbbb' + '0' * 28)]
post = [x for x in w if x['path'] == '/v1/pages']
periksa('tagihan dicentang Lunas', patch and patch[0]['body']['properties']['Lunas']['checkbox'] is True, w)
periksa('transaksi pengeluaran ikut dicatat', len(post) == 1, w)
if post:
    p = post[0]['body']['properties']
    periksa('transaksi: nama, jumlah, jenis, akun, kategori',
            p['Name']['title'][0]['text']['content'] == 'Internet' and p['Jumlah']['number'] == 350000
            and p['Jenis Transaksi']['select']['name'] == 'Pengeluaran' and p['Dari Accounts']['relation'][0]['id'] == 'ak-dana'
            and p['Kategori']['relation'][0]['id'] == 'k-tagihan', p)

out = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command',
                      "SELECT id, hasil FROM aksi WHERE jenis = 'lunasi_tagihan' AND status = 'jalan' ORDER BY dibuat DESC LIMIT 1"],
                     cwd='..', capture_output=True, text=True).stdout
try:
    ak = json.loads(out)[0]['results'][0]
except Exception:
    ak = None
periksa('aksi tersimpan dengan id transaksi', ak and json.loads(ak['hasil']).get('transaksi'), out[-300:])
if ak:
    n = len(log())
    st, _ = kirim(f"/api/aksi/{ak['id']}/batal", {})
    baru = log()[n:]
    arsip = [x for x in baru if x.get('method') == 'PATCH' and x['body'].get('archived') is True]
    centang = [x for x in baru if x.get('method') == 'PATCH' and 'Lunas' in json.dumps(x['body'])]
    periksa('Batalkan: Lunas dikembalikan', st == 200 and centang, (st, baru))
    periksa('Batalkan: transaksi dipindah ke Sampah', arsip, baru)
print('\nGAGAL:', GAGAL)
