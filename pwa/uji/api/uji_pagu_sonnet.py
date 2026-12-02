# Uji pagu Sonnet bulanan untuk mode Otomatis (wrangler KEDUA 8788 + mock.py; D1 di /tmp/lifi-agent-state).
import json, os, subprocess, urllib.request, urllib.error, datetime
B = os.environ.get('LIFI_URL', 'http://localhost:8788')
r = {}
def minta(path, metode='GET', body=None, kue=None):
    req = urllib.request.Request(B + path, method=metode, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'content-type': 'application/json', **({'cookie': kue} if kue else {})})
    try: res = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e: res = e
    return res.status, res.read().decode(), [c.split(';')[0] for c in (res.headers.get_all('set-cookie') or [])]
def d1(sql):
    return subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--persist-to', '/tmp/lifi-agent-state', '--json', '--command', sql],
                          capture_output=True, text=True, cwd='..').stdout
def model_dipakai(kue, pesan):
    st, isi, _ = minta('/api/chat', 'POST', {'pesan': 'cek sistem ' + pesan, 'gaya': 'netral'}, kue)
    t = ''.join(json.loads(x)['v'] for x in isi.strip().split('\n') if x.strip() and json.loads(x)['t'] == 'teks')
    return json.loads(t.split('SISTEM=', 1)[1])['model']
notif = lambda kue: [n['judul'] for n in json.loads(minta('/api/notif', kue=kue)[1])['daftar']]
st, _, ck = minta('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'}); own = ck[0]
bulan = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)).strftime('%Y-%m')
d1(f"DELETE FROM chat_biaya; DELETE FROM pengaturan WHERE kunci LIKE 'chat:pagu%'; DELETE FROM notifikasi WHERE judul LIKE '%Sonnet chat%'")
minta('/api/pengaturan', 'PUT', {'model': 'otomatis'}, own)
info = json.loads(minta('/api/info', kue=own)[1])
r['pagu bawaan $5'] = info['pagu']['pagu'] == 5 and not info['pagu']['jeda']
r['pagu tak sah ditolak'] = minta('/api/pengaturan', 'PUT', {'pagu_sonnet': 0}, own)[0] == 400 and minta('/api/pengaturan', 'PUT', {'pagu_sonnet': 500}, own)[0] == 400
st, isi, _ = minta('/api/pengaturan', 'PUT', {'pagu_sonnet': 1}, own)
r['pagu diubah ke $1'] = st == 200 and json.loads(isi)['pagu']['pagu'] == 1
r['di bawah pagu: pesan penalaran tetap Sonnet'] = model_dipakai(own, 'analisis jadwal hari ini') == 'claude-sonnet-5-5'
r['topik data rutin tanpa penalaran → Haiku'] = model_dipakai(own, 'jadwal hari ini') == 'claude-haiku-5-5'
r['belum ada notif pagu'] = not any('Sonnet chat' in j for j in notif(own))
d1(f"UPDATE chat_biaya SET usd = 0.80 WHERE model = 'sonnet'")
model_dipakai(own, 'analisis jadwal besok')
r['80%: notif peringatan sekali'] = sum('80% pagu' in j for j in notif(own)) == 1
model_dipakai(own, 'analisis jadwal lusa')
r['80%: tidak dikirim dua kali'] = sum('80% pagu' in j for j in notif(own)) == 1
d1(f"UPDATE chat_biaya SET usd = 1.0 WHERE model = 'sonnet'")
model_dipakai(own, 'analisis jadwal minggu ini')  # memicu notif pagu tercapai
r['pagu tercapai: notif sekali'] = sum('Pagu Sonnet chat tercapai' in j for j in notif(own)) == 1
r['lewat pagu: Otomatis memakai Haiku walau butuh penalaran'] = model_dipakai(own, 'analisis tagihan bulan ini') == 'claude-haiku-5-5'
info = json.loads(minta('/api/info', kue=own)[1])
r['status /api/info: jeda'] = info['pagu']['jeda'] and info['pagu']['terpakai'] >= 1
minta('/api/pengaturan', 'PUT', {'model': 'sonnet'}, own)
r['pilihan "Sonnet saja" tidak dibatasi pagu'] = model_dipakai(own, 'halo') == 'claude-sonnet-5-5'
minta('/api/pengaturan', 'PUT', {'model': 'otomatis'}, own)
minta('/api/pengaturan', 'PUT', {'pagu_sonnet': 20}, own)
r['pagu dinaikkan: Sonnet kembali'] = model_dipakai(own, 'analisis tagihan bulan ini') == 'claude-sonnet-5-5'
d1(f"UPDATE chat_biaya SET tanggal = '2000-01-01' WHERE model = 'sonnet'")
minta('/api/pengaturan', 'PUT', {'pagu_sonnet': 1}, own)
r['biaya bulan lalu tidak dihitung'] = not json.loads(minta('/api/info', kue=own)[1])['pagu']['jeda']
minta('/api/pengaturan', 'PUT', {'pagu_sonnet': 5}, own)
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
