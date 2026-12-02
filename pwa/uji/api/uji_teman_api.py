# Uji API akun teman (wrangler 8787 + mock.py): kelola akun, login, chat Gemini, pemisahan data, pembatas.
import json, subprocess, urllib.request, urllib.error
B = 'http://localhost:8787'
r = {}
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
def chat(kue, pesan, obrolan=None, gaya='netral'):
    st, isi, ck, h = minta('/api/chat', 'POST', {'pesan': pesan, 'gaya': gaya, **({'obrolan_id': obrolan} if obrolan else {})}, kue)
    if st != 200: return st, None, [], None
    ev = [json.loads(x) for x in isi.strip().split('\n') if x.strip()]
    return st, ''.join(e['v'] for e in ev if e['t'] == 'teks'), [e for e in ev if e['t'] == 'sumber'], h.get('x-obrolan-id')

# --- pemilik
st, d, own = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'})
r['pemilik masuk'] = st == 200 and own
for t in js('/api/akun-teman', kue=own)[1]['akun']: js('/api/akun-teman/' + t['id'], 'DELETE', kue=own)
r['sandi terlalu pendek ditolak'] = js('/api/akun-teman', 'POST', {'nama': 'Budi', 'sandi': 'pendek'}, own)[0] == 400
r['sandi = sandi pemilik ditolak'] = js('/api/akun-teman', 'POST', {'nama': 'Budi', 'sandi': 'sandi-uji-123'}, own)[0] == 400
r['sandi = sandi Ibu ditolak'] = js('/api/akun-teman', 'POST', {'nama': 'Budi', 'sandi': 'sandi-ibu-123'}, own)[0] == 400
r['nama kosong ditolak'] = js('/api/akun-teman', 'POST', {'nama': ' ', 'sandi': 'sandi-teman-111'}, own)[0] == 400
st, a, _ = js('/api/akun-teman', 'POST', {'nama': 'Budi', 'sandi': 'sandi-teman-111'}, own); ida = a.get('id')
st, b2, _ = js('/api/akun-teman', 'POST', {'nama': 'Sari', 'sandi': 'sandi-teman-222'}, own); idb = b2.get('id')
r['dua akun dibuat'] = bool(ida and idb)
r['sandi kembar antar teman ditolak'] = js('/api/akun-teman', 'POST', {'nama': 'Dodi', 'sandi': 'sandi-teman-111'}, own)[0] == 400
st, ls, _ = js('/api/akun-teman', kue=own)
r['daftar tanpa sandi/hash'] = st == 200 and len(ls['akun']) == 2 and not any(k in json.dumps(ls) for k in ['sandi_hash', 'garam', 'sandi-teman'])
r['ai_siap terbaca'] = ls['ai_siap'] is True

# --- teman A
st, d, ka = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-111'}); r['teman A masuk'] = st == 200 and d.get('teman') and ka
st, d, kb = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-222'}); r['teman B masuk'] = st == 200 and kb
js('/api/teman/setuju', 'POST', {}, kb)
st, d, _ = js('/api/sesi', kue=ka); r['sesi teman memuat nama + belum setuju'] = d.get('teman') and d.get('nama') == 'Budi' and d.get('setuju') is False
r['sandi tamu lama tidak berlaku'] = js('/api/masuk', 'POST', {'sandi': 'sandi-tamu-123'})[0] == 401
st, t, _, _ = chat(ka, 'halo'); r['chat sebelum setuju ditolak'] = st == 403
r['setuju privasi'] = js('/api/teman/setuju', 'POST', {}, ka)[0] == 200
st, t, sm, oid = chat(ka, 'halo dunia', gaya='netral')
r['chat jalan + id obrolan'] = st == 200 and oid and 'TEMAN nama=Budi gaya=netral cari=True' in t
r['prompt teman tidak membocorkan pemilik'] = 'bocor=False' in t
st, t2, sm, _ = chat(ka, 'tolong cari-web ya', oid, gaya='skena'); r['sumber web ikut'] = sm and sm[0]['v'][0]['url'] == 'https://contoh.test/a' and 'gaya=skena' in t2
r['riwayat ikut (msgs=3)'] = 'msgs=3' in t2
st, t3, _, _ = chat(ka, 'tanpa-pencarian', oid, gaya='santri'); r['jatuh ke tanpa pencarian'] = st == 200 and 'cari=False' in t3 and 'gaya=santri' in t3
st, t4, _, _ = chat(ka, 'kena-429', oid); r['kuota habis: pesan ramah'] = st == 200 and 'Jatah gratis AI' in t4
r['foto ditolak'] = minta('/api/chat', 'POST', {'pesan': 'x', 'gambar': {'media_type': 'image/png', 'data': 'AAAA'}}, ka)[0] == 400

# --- pemisahan data
st, l, _ = js('/api/obrolan', kue=ka); r['A melihat obrolannya sendiri'] = st == 200 and any(o['id'] == oid for o in l['obrolan'])
r['B tidak melihat obrolan A'] = not any(o['id'] == oid for o in js('/api/obrolan', kue=kb)[1]['obrolan'])
r['B tidak bisa membuka obrolan A'] = js('/api/obrolan/' + oid, kue=kb)[0] == 404
r['B tidak bisa menghapus obrolan A'] = js('/api/obrolan/' + oid, 'DELETE', kue=kb)[0] == 404
r['B tidak bisa mengganti nama obrolan A'] = js('/api/obrolan/' + oid, 'PATCH', {'judul': 'x'}, kb)[0] == 404
r['pemilik tidak melihat obrolan teman'] = not any(o['id'] == oid for o in js('/api/obrolan', kue=own)[1]['obrolan'])
r['pemilik tidak membuka obrolan teman lewat jalur pemilik'] = js('/api/obrolan/' + oid, kue=own)[0] == 404
r['A bisa mengganti nama'] = js('/api/obrolan/' + oid, 'PATCH', {'judul': 'Ganti'}, ka)[0] == 200
r['A melihat isi obrolan'] = len(js('/api/obrolan/' + oid, kue=ka)[1]['pesan']) >= 4
for p in ['/api/dasbor', '/api/dasbor/tagihan', '/api/memori', '/api/ringkasan', '/api/jadwal', '/api/skills', '/api/agent', '/api/agent/ringkas', '/api/info',
          '/api/akun-teman', '/api/pengingat', '/api/passkey', '/api/ibu', '/api/waktu-ibadah']:
    r['teman ditolak ' + p] = js(p, kue=ka)[0] == 403
_idp = {n['id'] for n in js('/api/notif', kue=own)[1]['daftar']}
r['teman: kotak notifikasi hanya miliknya'] = not any(n['id'] in _idp for n in js('/api/notif', kue=ka)[1]['daftar'])
r['teman tak bisa memakai tombol notifikasi'] = js('/api/notif/' + '0'*8 + '-0000-0000-0000-' + '0'*12 + '/tombol/0', 'POST', {}, ka)[0] == 403
r['teman tidak bisa membuat akun teman'] = js('/api/akun-teman', 'POST', {'nama': 'X', 'sandi': 'sandi-xxxx-999'}, ka)[0] == 403
r['teman tidak bisa ganti model'] = js('/api/pengaturan', 'PUT', {'model': 'sonnet'}, ka)[0] == 403
r['A hapus obrolan sendiri'] = js('/api/obrolan/' + oid, 'DELETE', kue=ka)[0] == 200

# --- folder per teman
st, f, _ = js('/api/folder', 'POST', {'nama': 'Kuliah', 'ikon': '🎓'}, ka); fa = f.get('id')
r['A membuat folder'] = st == 200 and fa
st, f2, _ = js('/api/folder', 'POST', {'nama': 'Hobi'}, ka); fa2 = f2.get('id')
st, fb_, _ = js('/api/folder', 'POST', {'nama': 'Punya B'}, kb); fb = fb_.get('id')
r['daftar folder A hanya miliknya'] = [x['nama'] for x in js('/api/folder', kue=ka)[1]['folder']] == ['Kuliah', 'Hobi']
r['daftar folder B hanya miliknya'] = [x['nama'] for x in js('/api/folder', kue=kb)[1]['folder']] == ['Punya B']
r['folder teman tidak muncul di pemilik'] = not any(x['id'] in (fa, fa2, fb) for x in js('/api/folder', kue=own)[1]['folder'])
r['panel pemilik tidak memuat folder teman'] = not any(x['id'] in (fa, fa2, fb) for x in js('/api/panel', kue=own)[1]['folder'])
r['B tidak bisa mengganti nama folder A'] = js('/api/folder/' + fa, 'PATCH', {'nama': 'x'}, kb)[0] == 404
r['B tidak bisa menghapus folder A'] = js('/api/folder/' + fa, 'DELETE', kue=kb)[0] == 404
js('/api/folder/urutan', 'POST', {'ids': [fa, fa2]}, kb)
r['B tidak bisa mengubah urutan folder A'] = [x['id'] for x in js('/api/folder', kue=ka)[1]['folder']] == [fa, fa2]
r['pemilik tidak bisa mengubah folder A'] = js('/api/folder/' + fa, 'PATCH', {'nama': 'x'}, own)[0] == 404
r['A mengganti nama folder'] = js('/api/folder/' + fa, 'PATCH', {'nama': 'Kampus'}, ka)[0] == 200
js('/api/folder/urutan', 'POST', {'ids': [fa2, fa]}, ka)
r['A mengatur urutan'] = [x['id'] for x in js('/api/folder', kue=ka)[1]['folder']] == [fa2, fa]
st, t1, _, oa = chat(ka, 'obrolan folder pertama')
r['A memindahkan obrolan ke folder'] = js('/api/obrolan/' + oa, 'PATCH', {'folder_id': fa}, ka)[0] == 200
st, t1, _, ob = chat(kb, 'obrolan milik B')
r['B tidak bisa memasukkan obrolannya ke folder A'] = js('/api/obrolan/' + ob, 'PATCH', {'folder_id': fa}, kb)[0] == 404
r['A tidak bisa memasukkan obrolan B'] = js('/api/obrolan/' + ob, 'PATCH', {'folder_id': fa}, ka)[0] == 404
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'langsung folder', 'folder_id': fa2, 'gaya': 'netral'}).encode(), headers={'content-type': 'application/json', 'cookie': ka})
od = urllib.request.urlopen(req); od.read(); od = od.headers.get('x-obrolan-id')
r['obrolan baru bisa langsung di folder'] = any(x['id'] == od for x in js('/api/panel', kue=ka)[1]['folder'][0]['obrolan'])
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'folder curian', 'folder_id': fa, 'gaya': 'netral'}).encode(), headers={'content-type': 'application/json', 'cookie': kb})
oe = urllib.request.urlopen(req); oe.read(); oe = oe.headers.get('x-obrolan-id')
r['folder A tidak bisa dipakai B di chat baru'] = not any(x['id'] == oe for x in js('/api/panel', kue=ka)[1]['folder'][1]['obrolan']) and js('/api/obrolan/' + oe, kue=kb)[0] == 200
pa = js('/api/panel', kue=ka)[1]
fk = next(x for x in pa['folder'] if x['id'] == fa)
r['panel A: folder berisi obrolan + jumlah'] = fk['jumlah'] == 1 and fk['obrolan'][0]['id'] == oa
r['panel B tidak melihat folder A'] = [x['nama'] for x in js('/api/panel', kue=kb)[1]['folder']] == ['Punya B']
r['panel A: Tanpa folder kosong, folder lain berisi 1'] = pa['tanpa']['jumlah'] == 0 and next(x for x in pa['folder'] if x['id'] == fa2)['jumlah'] == 1
sm = js('/api/obrolan?folder=' + fa, kue=ka)[1]
r['Semua obrolan per folder A'] = [x['id'] for x in sm['obrolan']] == [oa]
r['Semua obrolan tanpa folder A'] = all(x['folder_id'] is None for x in js('/api/obrolan?folder=tanpa', kue=ka)[1]['obrolan'])
r['Semua obrolan A tidak berisi obrolan B'] = ob not in [x['id'] for x in js('/api/obrolan?folder=semua', kue=ka)[1]['obrolan']]
r['pemilik: Semua obrolan tidak berisi teman'] = oa not in [x['id'] for x in js('/api/obrolan?folder=semua', kue=own)[1]['obrolan']]
r['hapus folder: obrolan pindah ke tanpa folder'] = js('/api/folder/' + fa, 'DELETE', kue=ka)[0] == 200 and any(x['id'] == oa for x in js('/api/obrolan?folder=tanpa', kue=ka)[1]['obrolan'])

# --- profil teman
st, pf, _ = js('/api/profil', kue=ka)
r['profil bawaan: panggilan = nama dari pemilik'] = pf == {'nama_lengkap': '', 'panggilan': 'Budi', 'preferensi': ''}
r['panggilan kosong ditolak'] = js('/api/profil', 'POST', {'panggilan': '  '}, ka)[0] == 400
st, pf, _ = js('/api/profil', 'POST', {'nama_lengkap': 'Budi Santoso', 'panggilan': 'Bud', 'preferensi': 'jawab singkat dan pakai contoh'}, ka)
r['profil disimpan'] = st == 200 and pf['panggilan'] == 'Bud' and pf['nama_lengkap'] == 'Budi Santoso'
r['sesi memuat panggilan'] = js('/api/sesi', kue=ka)[1]['nama'] == 'Bud'
st, tx, _, _ = chat(ka, 'cek profil'); r['prompt memakai panggilan'] = 'TEMAN nama=Bud ' in tx
r['prompt memuat nama lengkap + cara merespons'] = 'lengkap=True' in tx and 'jawab singkat dan pakai contoh' in tx
r['profil B tidak ikut berubah'] = js('/api/profil', kue=kb)[1]['panggilan'] == 'Sari'
r['profil pemilik tidak ikut berubah'] = js('/api/profil', kue=own)[1].get('panggilan') != 'Bud'
r['daftar akun pemilik memakai nama dari pemilik'] = any(x['nama'] == 'Budi' for x in js('/api/akun-teman', kue=own)[1]['akun'])

# --- pelindung per jam (B: 40 pesan)
js('/api/teman/setuju', 'POST', {}, kb)
kode = [chat(kb, 'p%d' % i)[0] for i in range(45)]
r['pelindung per jam: tepat 40 pesan/jam -> sisanya 429'] = 429 in kode and set(kode[:kode.index(429)]) == {200} and set(kode[kode.index(429):]) == {429} and 34 <= kode.index(429) <= 40

# --- sandi diganti / nonaktif / hapus
r['ganti sandi A'] = js('/api/akun-teman/' + ida, 'PATCH', {'sandi': 'sandi-teman-333'}, own)[0] == 200
r['sesi lama A keluar setelah sandi diganti'] = js('/api/sesi', kue=ka)[1].get('masuk') is False
r['sandi lama A tidak berlaku'] = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-111'})[0] == 401
st, d, ka = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-333'}); r['sandi baru A berlaku'] = st == 200
r['nonaktifkan A'] = js('/api/akun-teman/' + ida, 'PATCH', {'aktif': False}, own)[0] == 200
r['sesi A mati saat nonaktif'] = js('/api/sesi', kue=ka)[1].get('masuk') is False
r['login A ditolak saat nonaktif'] = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-333'})[0] == 401
r['aktifkan lagi'] = js('/api/akun-teman/' + ida, 'PATCH', {'aktif': True}, own)[0] == 200 and js('/api/masuk', 'POST', {'sandi': 'sandi-teman-333'})[0] == 200
r['folder B ada sebelum akun dihapus'] = len(js('/api/folder', kue=kb)[1]['folder']) == 1
r['hapus B + obrolannya'] = js('/api/akun-teman/' + idb, 'DELETE', kue=own)[0] == 200 and js('/api/sesi', kue=kb)[1].get('masuk') is False
r['keluar menghapus cookie teman'] = 'lifi_teman=;' in str(minta('/api/keluar', 'POST', {}, ka)[3])

# --- pembatas tebak sandi (terakhir; lalu dibersihkan)
kode = [js('/api/masuk', 'POST', {'sandi': 'salah-%d' % i})[0] for i in range(9)]
r['9 salah berturut-turut -> diblok'] = kode[-1] == 429 and kode[0] == 401
r['sandi benar pun diblok sementara'] = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'})[0] == 429
subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--command', 'DELETE FROM gagal_masuk'], capture_output=True, stdin=subprocess.DEVNULL)
r['pemblokiran dibersihkan'] = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'})[0] == 200
for t in js('/api/akun-teman', kue=own)[1]['akun']: js('/api/akun-teman/' + t['id'], 'DELETE', kue=own)
for k, v in r.items(): print('OK ' if v else 'GAGAL', k)
print('SEMUA OK' if all(r.values()) else 'ADA YANG GAGAL')
