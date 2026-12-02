"""Ukur subrequest luar satu detak agent dalam skenario berat (8788 + mock.py + mockpush.py).
Semua panggilan keluar (Notion, Google, Claude, push) dihitung dari log server tiruan. Batas Workers Free: 50 per eksekusi.
Skenario: 8 tugas baru sekaligus (masing-masing butuh perkiraan AI + beberapa sesi kalender), detak di menit :00
(sinkron kalender ikut jalan), penjaga keuangan/kebiasaan/belajar nyala. Jalankan dari folder pwa/uji."""
import json, os, re, datetime
import subprocess, urllib.request
PERSIST = os.environ.get('LIFI_PERSIST', '/tmp/lifi-agent-state')
URL = os.environ.get('LIFI_URL', 'http://localhost:8788')
WIB = datetime.timezone(datetime.timedelta(hours=7))
def sql(perintah):
    subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--persist-to', PERSIST, '--command', perintah], cwd='..', capture_output=True)
def sesi_http(s):
    r = urllib.request.urlopen(urllib.request.Request(URL + '/api/masuk', json.dumps({'sandi': s}).encode(), {'content-type': 'application/json'}))
    op = urllib.request.build_opener(); op.addheaders = [('Cookie', '; '.join(c.split(';')[0] for c in r.headers.get_all('Set-Cookie')))]; return op
def detak(op, kini):
    req = urllib.request.Request(URL + f'/api/agent/detak?kini={int(kini * 1000)}', b'{}', {'content-type': 'application/json'}, method='POST')
    try:
        with op.open(req) as r: return r.status, r.read()
    except urllib.error.HTTPError as e: return e.code, e.read()
sandi = dict(l.strip().split('=', 1) for l in open('../.dev.vars') if '=' in l)

PUSH_LOG = '/tmp/lifi-uji/push-log.jsonl'
def baris(f):
    try: return sum(1 for _ in open(f))
    except FileNotFoundError: return 0

op = sesi_http(sandi['LIFI_SANDI'])
sql("DELETE FROM agent_tugas; DELETE FROM agent_sesi; DELETE FROM agent_jurnal; DELETE FROM agent_biaya; DELETE FROM agent_notif; "
    "DELETE FROM notifikasi; DELETE FROM pengaturan WHERE kunci LIKE 'agent:%'; UPDATE jadwal_lifi SET aktif = 1")
besok = (datetime.datetime.now(WIB) + datetime.timedelta(days=1)).date()
hasil = {}
for n in (1, 4, 8):
    sql("DELETE FROM agent_tugas; DELETE FROM agent_sesi; DELETE FROM agent_notif; DELETE FROM pengaturan WHERE kunci LIKE 'agent:%'")
    tugas = [{'id': f'f{n}{i:02d}f1f1b2b2c3c3d4d4e5e5e5e5e5e5'[:32], 'nama': f'Tugas berat {i}', 'kategori': 'Kuliah',
              'deadline': (besok + datetime.timedelta(days=3 + i % 5)).isoformat()} for i in range(n)]
    json.dump(tugas, open('/tmp/lifi-uji/agent-tugas.json', 'w'))
    kini = datetime.datetime.combine(besok, datetime.time(15, 0), WIB).timestamp()  # menit :00 → sinkron kalender ikut
    a, p = baris('/tmp/mock-log.jsonl'), baris(PUSH_LOG)
    st, d = detak(op, kini)
    luar = (baris('/tmp/mock-log.jsonl') - a) + (baris(PUSH_LOG) - p)
    hasil[n] = {'status': st, 'subrequest': luar}
    from collections import Counter
    lg=[json.loads(x) for x in open('/tmp/mock-log.jsonl').read().splitlines()[a:]]
    print(Counter((x.get('method','GET/POST'), re.sub(r'[0-9a-f-]{20,}|agentev\d+|\?.*','*',x['path'])) for x in lg).most_common())
    print(f'{n} tugas baru sekaligus: {luar} panggilan keluar (status {st})')
os.remove('/tmp/lifi-uji/agent-tugas.json')
print(json.dumps(hasil))
