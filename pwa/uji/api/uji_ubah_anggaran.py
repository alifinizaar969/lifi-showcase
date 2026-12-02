"""Uji ubah_anggaran: tulis Nilai Budget langsung, lalu Batalkan mengembalikan nilai lama; Tagihan & Cicilan ditolak.
Jalankan dengan wrangler 8787 + mock.py (pwa/uji/alat/jalan.sh api/uji_ubah_anggaran.py)."""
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
st, teks = kirim('/api/chat', {'pesan': 'ubah anggaran makan jadi 500 ribu'})
ev = [json.loads(b) for b in teks.splitlines() if b.strip().startswith('{')]
out = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command',
                     "SELECT id, data FROM aksi WHERE jenis = 'ubah_anggaran' AND status = 'jalan' ORDER BY dibuat DESC LIMIT 1"],
                    cwd='..', capture_output=True, text=True).stdout
try:
    struk = [{'id': x['id'], 'jenis': 'ubah_anggaran', 'data': json.loads(x['data'])} for x in json.loads(out)[0]['results']]
except Exception:
    struk = []
patch = [x for x in log() if x.get('method') == 'PATCH' and x['path'].endswith('/pages/k-makan')]
periksa('Nilai Budget ditulis 500.000', patch and patch[0]['body']['properties']['Nilai Budget']['number'] == 500000, (teks[-400:], patch))
periksa('tercatat sebagai aksi dengan nilai lama dan baru', struk and struk[0]['jenis'] == 'ubah_anggaran'
        and struk[0]['data']['perubahan'][0]['lama'] == 1550000, struk)
if struk:
    st, _ = kirim(f"/api/aksi/{struk[0]['id']}/batal", {})
    patch = [x for x in log() if x.get('method') == 'PATCH' and x['path'].endswith('/pages/k-makan')]
    periksa('Batalkan mengembalikan nilai lama', st == 200 and patch[-1]['body']['properties']['Nilai Budget']['number'] == 1550000, (st, patch[-1:]))
st, teks = kirim('/api/chat', {'pesan': 'ubah anggaran tagihan'})
periksa('Tagihan & Cicilan tidak bisa diberi batas', 'tidak ada di Budgeting' in teks or 'tidak diberi batas' in teks or not any('"jenis": "ubah_anggaran"' in b for b in teks.splitlines()[-3:]), teks[-300:])
print('\nGAGAL:', GAGAL)
