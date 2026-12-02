# Uji API Akun Pasangan (wrangler 8787 + mock.py): kelola akun, login, chat Claude, pemisahan data, pembatas.
# Pola uji_teman_api.py: dict r + print OK/GAGAL, tanpa framework.
import json, subprocess, urllib.request, urllib.error
B = 'http://localhost:8787'
r = {}
KUNCI = 'maaf yaa, hanya bos yang bisa membuka'
BOCOR = ['Bank BRI', '412500', 'TAGIHAN-RAHASIA', 'Pasangan: Rara', 'catatan rahasia pemilik']
def minta(path, metode='GET', body=None, kue=None):
    req = urllib.request.Request(B + path, method=metode, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'content-type': 'application/json', **({'cookie': kue} if kue else {})})
    try: res = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e: res = e
    isi = res.read().decode()
    sc = res.headers.get('set-cookie')
    return res.status, isi, (sc.split(';')[0] if sc else None), res.headers
def js(path, metode='GET', body=None, kue=None):
    st, isi, ck, h = minta(path, metode, body, kue)
    try: return st, json.loads(isi), ck
    except Exception: return st, isi, ck
def chat(kue, pesan, obrolan=None):
    st, isi, ck, h = minta('/api/chat', 'POST', {'pesan': pesan, **({'obrolan_id': obrolan} if obrolan else {})}, kue)
    if st != 200: return st, None, [], None
    ev = [json.loads(x) for x in isi.strip().split('\n') if x.strip()]
    return st, ''.join(e['v'] for e in ev if e['t'] == 'teks'), [e for e in ev if e['t'] == 'sumber'], h.get('x-obrolan-id')
def d1(sql):
    hasil = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--json', '--command', sql], capture_output=True, text=True, cwd='..', check=True)
    return json.loads(hasil.stdout)[0]['results']

# --- pemilik: bersihkan akun pasangan yang ada
st, d, own = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'})
r['pemilik masuk'] = st == 200 and own
for t in js('/api/akun-pasangan', kue=own)[1]['akun']: js('/api/akun-pasangan/' + t['id'], 'DELETE', kue=own)
r['daftar kosong'] = js('/api/akun-pasangan', kue=own)[1]['akun'] == []
r['sandi terlalu pendek ditolak'] = js('/api/akun-pasangan', 'POST', {'nama': 'Dinda Lestari', 'sandi': 'pendek'}, own)[0] == 400
r['sandi = sandi pemilik ditolak'] = js('/api/akun-pasangan', 'POST', {'nama': 'Dinda Lestari', 'sandi': 'sandi-uji-123'}, own)[0] == 400
r['sandi = sandi Ibu ditolak'] = js('/api/akun-pasangan', 'POST', {'nama': 'Dinda Lestari', 'sandi': 'sandi-ibu-123'}, own)[0] == 400
r['nama kosong ditolak'] = js('/api/akun-pasangan', 'POST', {'nama': ' ', 'sandi': 'sandi-pasangan-123'}, own)[0] == 400
st, a, _ = js('/api/akun-teman', 'POST', {'nama': 'UjiTeman', 'sandi': 'sandi-teman-999'}, own)
r['sandi teman ditolak'] = js('/api/akun-pasangan', 'POST', {'nama': 'Dinda Lestari', 'sandi': 'sandi-teman-999'}, own)[0] == 400
js('/api/akun-teman/' + a['id'], 'DELETE', kue=own)
st, a, _ = js('/api/akun-pasangan', 'POST', {'nama': 'Dinda Lestari', 'sandi': 'sandi-pasangan-123'}, own); pid = a.get('id')
r['akun dibuat'] = st == 200 and bool(pid)
r['akun kedua ditolak'] = js('/api/akun-pasangan', 'POST', {'nama': 'Kedua', 'sandi': 'sandi-pasangan-456'}, own)[0] == 400
st, ls, _ = js('/api/akun-pasangan', kue=own)
r['daftar tanpa sandi/hash'] = st == 200 and len(ls['akun']) == 1 and not any(k in json.dumps(ls) for k in ['sandi_hash', 'garam', 'sandi-pasangan'])
r['ai_siap terbaca'] = ls['ai_siap'] is True

# --- pasangan: login, sesi, persetujuan
st, d, kp = js('/api/masuk', 'POST', {'sandi': 'sandi-pasangan-123'})
r['pasangan masuk'] = st == 200 and d.get('pasangan') and kp and kp.startswith('lifi_pasangan=')
st, d, _ = js('/api/sesi', kue=kp)
r['sesi pasangan: nama + belum setuju'] = d.get('pasangan') and d.get('nama') == 'kekasih bos' and d.get('setuju') is False
st, t, _, _ = chat(kp, 'halo'); r['chat sebelum setuju ditolak'] = st == 403
r['setuju privasi'] = js('/api/pasangan/setuju', 'POST', {}, kp)[0] == 200
st, d, _ = js('/api/sesi', kue=kp); r['sesi setuju'] = d.get('setuju') is True

# --- persetujuan ulang setelah kartu privasi diganti (migrasi 0026)
d1("UPDATE akun_pasangan SET setuju_privasi = 0")
st, d, _ = js('/api/sesi', kue=kp)
r['reset privasi: sesi belum setuju lagi'] = d.get('setuju') is False
st, t, _, _ = chat(kp, 'halo lagi'); r['chat setelah reset ditolak sampai setuju ulang'] = st == 403
r['setuju ulang'] = js('/api/pasangan/setuju', 'POST', {}, kp)[0] == 200
st, d, _ = js('/api/sesi', kue=kp); r['sesi setuju lagi'] = d.get('setuju') is True

# --- dasbor pasangan: kunci sama persis, uang terkunci, tanpa bocor
st, d, _ = js('/api/pasangan', kue=kp)
r['kunci dasbor sama persis'] = set(d.keys()) == {'diperbarui', 'uang', 'saldo', 'tagihan', 'tugas', 'sholat', 'sholat_hari', 'acara_hari', 'kuliah', 'jadwal_hari_ini', 'catatan'}
r['uang terkunci'] = d.get('uang') == {'terkunci': True, 'pesan': KUNCI} and d.get('saldo') == {'terkunci': True, 'pesan': KUNCI}
r['tagihan kosong'] = d.get('tagihan') == []
r['dasbor tanpa bocor'] = st == 200 and not any(x in json.dumps(d) for x in BOCOR)

# --- chat pasangan (mock Claude cabang 'kekasih bos')
st, t, sm, oid = chat(kp, 'halo, jadwal Raka hari ini apa?')
r['chat jalan + id obrolan'] = st == 200 and oid and 'PASANGAN' in t and 'cari=True' in t
r['prompt pasangan tidak membocorkan uang'] = 'bocor=False' in t
st, t2, sm, _ = chat(kp, 'tolong cari-web ya', oid)
r['sumber web ikut'] = sm and sm[0]['v'][0]['url'] == 'https://contoh.test/a'
r['riwayat ikut (msgs=3)'] = 'msgs=3' in t2
st, t3, _, _ = chat(kp, 'tanpa-pencarian', oid); r['jatuh ke tanpa pencarian'] = st == 200 and 'cari=False' in t3
st, t4, _, _ = chat(kp, 'kena-429', oid); r['claude sibuk: pesan ramah'] = st == 200 and 'Otak Li-Fi lagi tidak bisa dihubungi' in (t4 or '')
st, t5, _, _ = chat(kp, 'berapa saldo Raka?'); r['chat uang terkunci'] = KUNCI in (t5 or '') and '412500' not in (t5 or '')
r['lampiran tak didukung ditolak'] = minta('/api/chat', 'POST', {'pesan': 'x', 'gambar': {'media_type': 'image/gif', 'data': 'AAAA'}}, kp)[0] == 400

# --- pemisahan data
st, _, _, oid_own = chat(own, 'catatan rahasia pemilik')
r['pasangan tidak bisa membuka obrolan pemilik'] = js('/api/obrolan/' + oid_own, kue=kp)[0] == 404
r['pasangan tidak bisa menghapus obrolan pemilik'] = js('/api/obrolan/' + oid_own, 'DELETE', kue=kp)[0] == 404
r['pemilik tidak membuka obrolan pasangan lewat jalur pemilik'] = js('/api/obrolan/' + oid, kue=own)[0] == 404
r['daftar pasangan tanpa obrolan pemilik'] = not any(o['id'] == oid_own for o in js('/api/obrolan', kue=kp)[1]['obrolan'])
r['cari pasangan tanpa milik pemilik'] = 'rahasia' not in json.dumps(js('/api/obrolan?q=rahasia', kue=kp)[1]).lower()
st, t6, _, oid_baru = chat(kp, 'halo lagi', oid_own)
r['spoof obrolan_id jadi baru'] = st == 200 and oid_baru and oid_baru != oid_own
for p in ['/api/dasbor', '/api/dasbor/saldo', '/api/dasbor/tagihan', '/api/dasbor/uang', '/api/memori', '/api/ringkasan',
          '/api/jadwal', '/api/skills', '/api/agent', '/api/agent/ringkas', '/api/info', '/api/akun-teman', '/api/akun-pasangan',
          '/api/pengingat', '/api/passkey', '/api/ibu', '/api/waktu-ibadah', '/api/jadwal-saya', '/api/ajakan', '/api/profil',
          '/api/panel', '/api/folder', '/api/pratinjau']:
    r['pasangan ditolak ' + p] = js(p, kue=kp)[0] == 403
r['pasangan tak bisa memakai tombol notifikasi'] = js('/api/notif/' + '0'*8 + '-0000-0000-0000-' + '0'*12 + '/tombol/0', 'POST', {}, kp)[0] == 403
r['pasangan tidak bisa membuat akun pasangan'] = js('/api/akun-pasangan', 'POST', {'nama': 'X', 'sandi': 'sandi-xxxx-999'}, kp)[0] == 403
r['pasangan tidak bisa ganti model'] = js('/api/pengaturan', 'PUT', {'model': 'sonnet'}, kp)[0] == 403
# CSRF: tulis tanpa JSON ditolak (raw request, tanpa content-type json)
req = urllib.request.Request(B + '/api/pasangan/setuju', method='POST', data=b'{}', headers={'content-type': 'text/plain', 'cookie': kp})
try: res = urllib.request.urlopen(req); kode_csrf = res.status
except urllib.error.HTTPError as e: kode_csrf = e.code
r['tulis non-JSON ditolak (pasangan)'] = kode_csrf == 415

# --- sandi diganti / nonaktif / hapus
r['ganti sandi'] = js('/api/akun-pasangan/' + pid, 'PATCH', {'sandi': 'sandi-pasangan-baru'}, own)[0] == 200
r['sesi lama keluar setelah sandi diganti'] = js('/api/sesi', kue=kp)[1].get('masuk') is False
r['sandi lama tidak berlaku'] = js('/api/masuk', 'POST', {'sandi': 'sandi-pasangan-123'})[0] == 401
st, d, kp = js('/api/masuk', 'POST', {'sandi': 'sandi-pasangan-baru'}); r['sandi baru berlaku'] = st == 200
r['nonaktifkan'] = js('/api/akun-pasangan/' + pid, 'PATCH', {'aktif': False}, own)[0] == 200
r['sesi mati saat nonaktif'] = js('/api/sesi', kue=kp)[1].get('masuk') is False
r['login ditolak saat nonaktif'] = js('/api/masuk', 'POST', {'sandi': 'sandi-pasangan-baru'})[0] == 401
r['aktifkan lagi'] = js('/api/akun-pasangan/' + pid, 'PATCH', {'aktif': True}, own)[0] == 200 and js('/api/masuk', 'POST', {'sandi': 'sandi-pasangan-baru'})[0] == 200
r['hapus + sesi mati'] = js('/api/akun-pasangan/' + pid, 'DELETE', kue=own)[0] == 200 and js('/api/sesi', kue=kp)[1].get('masuk') is False
r['keluar menghapus cookie pasangan'] = 'lifi_pasangan=;' in str(minta('/api/keluar', 'POST', {}, kp)[3])

# --- pembatas tebak sandi (terakhir; lalu dibersihkan)
kode = [js('/api/masuk', 'POST', {'sandi': 'salah-%d' % i})[0] for i in range(9)]
r['9 salah berturut-turut -> diblok'] = kode[-1] == 429 and kode[0] == 401
r['sandi benar pun diblok sementara'] = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'})[0] == 429
subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--command', 'DELETE FROM gagal_masuk'], capture_output=True, stdin=subprocess.DEVNULL)
r['pemblokiran dibersihkan'] = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'})[0] == 200
for t in js('/api/akun-pasangan', kue=own)[1]['akun']: js('/api/akun-pasangan/' + t['id'], 'DELETE', kue=own)
for k, v in r.items(): print('OK ' if v else 'GAGAL', k)
print('SEMUA OK' if all(r.values()) else 'ADA YANG GAGAL')
