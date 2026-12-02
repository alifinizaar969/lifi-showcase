"""Uji hapus_acara: struk merah -> BETUL menghapus acara kalender -> Batalkan memulihkan (status confirmed).
Butuh wrangler kedua dengan kalender tiruan (port 8788, lihat 06-pengujian) + mock.py."""
import json, os, urllib.request

URL = os.environ.get('LIFI_URL', 'http://localhost:8788')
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
st, teks = kirim('/api/chat', {'pesan': 'hapus acara uji'})
struk = [e['v'] for e in (json.loads(b) for b in teks.splitlines() if b.strip().startswith('{')) if e.get('t') == 'struk']
periksa('struk hapus_acara muncul', st == 200 and struk and struk[0]['jenis'] == 'hapus_acara', teks[-300:])
d = struk[0]['data'] if struk else {}
periksa('struk menyebut judul acara', any(x.get('baru') == 'Basis Data' for x in d.get('perubahan', [])), d)
log = lambda: [json.loads(l) for l in open('/tmp/mock-log.jsonl').read().splitlines()[awal:]]
periksa('belum dihapus sebelum BETUL', not any(x.get('method') == 'DELETE' and '/events/' in x['path'] for x in log()))
st, _ = kirim(f"/api/aksi/{struk[0]['id']}/jalankan", {})
periksa('BETUL menghapus acara', st == 200 and any(x.get('method') == 'DELETE' and x['path'].endswith('/events/ev1_20261109T030000Z') for x in log()), st)
st, _ = kirim(f"/api/aksi/{struk[0]['id']}/batal", {})
periksa('Batalkan memulihkan acara', st == 200 and any(x.get('method') == 'PATCH' and x['path'].endswith('/events/ev1_20261109T030000Z') and x['body'].get('status') == 'confirmed' for x in log()), st)
print('\nGAGAL:', GAGAL)
