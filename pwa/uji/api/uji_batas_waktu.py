# Uji stabilisasi rilis (8787 + mock.py; .dev.vars berisi BATAS_AI_MS=3000):
# K2  AI yang tidak menjawab tidak membuat chat menggantung (pemilik, Ibu, teman)
# K1  catat transaksi saat akun Notion tidak terbaca: TIDAK ditulis setengah, Li-Fi diberi tahu gagal
# M3  Notion sibuk sesaat (429): dicoba ulang sekali lalu berhasil
import json, os, time, urllib.request, urllib.error
B = os.environ.get('LIFI_URL', 'http://localhost:8787')
LOG = '/tmp/mock-log.jsonl'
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

def chat(kue, pesan):
    t0 = time.time()
    req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': pesan}).encode(),
                                 headers={'content-type': 'application/json', 'cookie': kue})
    try:
        with urllib.request.urlopen(req, timeout=90) as res: isi = res.read().decode()
    except urllib.error.HTTPError as e: isi = e.read().decode()
    except Exception as e: isi = f'GANTUNG {e}'
    return isi, time.time() - t0

def tulisan_notion(sejak):
    return [json.loads(x) for x in open(LOG).read().splitlines()[sejak:] if '"/v1/pages"' in x]

own = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'})[2][0]
ibu = js('/api/masuk', 'POST', {'sandi': 'sandi-ibu-123'})[2][0]; js('/api/ibu/setuju', 'POST', {}, ibu)
for t in js('/api/akun-teman', kue=own)[1]['akun']: js('/api/akun-teman/' + t['id'], 'DELETE', kue=own)
js('/api/akun-teman', 'POST', {'nama': 'Cici', 'sandi': 'sandi-teman-ccc'}, own)
tmn = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-ccc'})[2][0]; js('/api/teman/setuju', 'POST', {}, tmn)

# K2
for nama, kue, batas in (('pemilik', own, 25), ('Ibu', ibu, 25), ('teman', tmn, 45)):
    isi, dtk = chat(kue, 'halo menggantung-sekarang')
    r[f'{nama}: AI diam → chat selesai dalam {batas} dtk ({dtk:.0f} dtk)'] = dtk < batas and 'GANTUNG' not in isi
    r[f'{nama}: ada pesan galat yang jelas'] = any(k in isi.lower() for k in ('tidak menjawab', 'coba', 'gagal', 'error', 'galat'))
    if not r[f'{nama}: ada pesan galat yang jelas']: print(nama, isi[-300:])

# K1: akun tidak terbaca → transaksi tidak ditulis
CATAT = '[[claude:catat_transaksi {"nama":"Kopi uji","jumlah":18000,"jenis":"Pengeluaran","kategori":"Makanan & Minuman","akun":"Dana","tanggal":"2026-11-15"}]]'
open('/tmp/lifi-uji/gagal', 'w').write('akun')
n = len(open(LOG).read().splitlines())
isi, _ = chat(own, CATAT)
open('/tmp/lifi-uji/gagal', 'w').write('0')
r['akun gagal dibaca → transaksi TIDAK ditulis ke Notion'] = not any(t['body'].get('parent', {}).get('database_id') for t in tulisan_notion(n)
                                                                    if t['body'].get('properties', {}).get('Jumlah', {}).get('number') == 18000)

# M3: Notion 429 sekali → dicoba ulang → transaksi tertulis lengkap
open('/tmp/lifi-uji/notion-429', 'w').write('1')
n = len(open(LOG).read().splitlines())
isi, _ = chat(own, CATAT.replace('Kopi uji', 'Kopi uji 429'))
tulis = [t for t in tulisan_notion(n) if t['body'].get('properties', {}).get('Jumlah', {}).get('number') == 18000]
r['Notion 429 sesaat → dicoba ulang, transaksi tertulis dengan akun & kategori'] = bool(tulis) and all(
    k in tulis[-1]['body']['properties'] for k in ('Dari Accounts', 'Kategori', 'Laporan Bulanan'))
r['jatah 429 terpakai (benar-benar diuji)'] = open('/tmp/lifi-uji/notion-429').read().strip() == '0'
os.remove('/tmp/lifi-uji/notion-429')

for k, v in r.items(): print('OK  ' if v else 'GAGAL', k)
gagal = [k for k, v in r.items() if not v]
print('GAGAL:', gagal)
