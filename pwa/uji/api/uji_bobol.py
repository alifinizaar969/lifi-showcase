# Uji bobol hak akses: setiap rute pemilik dipanggil dengan sesi Ibu, teman, pratinjau, dan tanpa sesi;
# objek milik orang lain (obrolan, folder, jadwal, ajakan) dicoba dibuka/diubah lintas akun.
# Jalankan dengan wrangler 8787 + mock.py (pwa/uji/alat/jalan.sh api/uji_bobol.py).
import json, os, subprocess, time, urllib.request, urllib.error
B = os.environ.get('LIFI_URL', 'http://localhost:8787')
r = {}
def js(path, metode='GET', body=None, kue=None, ctype='application/json'):
    req = urllib.request.Request(B + path, method=metode, data=json.dumps(body).encode() if body is not None else (b'{}' if metode != 'GET' else None),
                                 headers={'content-type': ctype, **({'cookie': kue} if kue else {})})
    try: res = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e: res = e
    isi = res.read().decode()
    try: d = json.loads(isi)
    except Exception: d = isi
    return res.status, d, [c.split(';')[0] for c in (res.headers.get_all('set-cookie') or [])]

def sql(q):
    # D1 lokal wrangler 8787 (tanpa --persist-to: pwa/.wrangler/state)
    out = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--json', '--command', q],
                         cwd='..', capture_output=True, text=True).stdout
    try: return json.loads(out)[0]['results']
    except Exception: return []

# sesi agent berjalan sekarang dengan nama tugas khas: bila /api/agent atau /api/rumah-tamu
# bocor ke peran tamu, nama ini harus tertangkap BOCOR. Dihapus di akhir berkas.
_TID_BOBOL = 'b0b01b0b2b2c3c3d4d4e5e5e5e5e5e5'
_kini = int(time.time() * 1000)
sql(f"INSERT OR REPLACE INTO agent_tugas (tugas_id, nama, deadline, menit_total, menit_selesai, langkah, status, perlu_susun, diperbarui) "
    f"VALUES ('{_TID_BOBOL}', 'Tugas rahasia bobol', '2026-12-10', 60, 0, '[]', 'aktif', 0, {_kini})")
sql(f"INSERT OR REPLACE INTO agent_sesi (id, tugas_id, mulai, selesai, status, dibuat) "
    f"VALUES ('b0b01b0b2b2c3c3d4d4e5e5e5e5e5e6', '{_TID_BOBOL}', {_kini - 1800000}, {_kini + 1800000}, 'rencana', {_kini})")

own = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'})[2][0]
ibu = js('/api/masuk', 'POST', {'sandi': 'sandi-ibu-123'})[2][0]
js('/api/ibu/setuju', 'POST', {}, ibu)
for t in js('/api/akun-teman', kue=own)[1]['akun']: js('/api/akun-teman/' + t['id'], 'DELETE', kue=own)
ida = js('/api/akun-teman', 'POST', {'nama': 'Ana', 'sandi': 'sandi-teman-aaa'}, own)[1]['id']
idb = js('/api/akun-teman', 'POST', {'nama': 'Beni', 'sandi': 'sandi-teman-bbb'}, own)[1]['id']
ta = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-aaa'})[2][0]; js('/api/teman/setuju', 'POST', {}, ta)
tb = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-bbb'})[2][0]; js('/api/teman/setuju', 'POST', {}, tb)
# pratinjau (cookie pemilik + cookie pratinjau)
st, d, ck = js('/api/pratinjau', 'POST', {'untuk': 'ibu'}, own); pr_ibu = own + '; ' + ck[0] if ck else None
st, d, ck = js('/api/pratinjau', 'POST', {'untuk': ida}, own); pr_teman = own + '; ' + ck[0] if ck else None
r['pratinjau ibu & teman dapat cookie'] = bool(pr_ibu and pr_teman)
# pasangan (satu akun; pola teman)
for t in js('/api/akun-pasangan', kue=own)[1]['akun']: js('/api/akun-pasangan/' + t['id'], 'DELETE', kue=own)
idp = js('/api/akun-pasangan', 'POST', {'nama': 'Dinda Lestari', 'sandi': 'sandi-pasangan-aaa'}, own)[1]['id']
kp = js('/api/masuk', 'POST', {'sandi': 'sandi-pasangan-aaa'})[2][0]; js('/api/pasangan/setuju', 'POST', {}, kp)
# Ibu Pasangan (satu akun; pola pasangan; peran BERBEDA dari 'ibu')
for t in js('/api/akun-ibu-pasangan', kue=own)[1]['akun']: js('/api/akun-ibu-pasangan/' + t['id'], 'DELETE', kue=own)
idip = js('/api/akun-ibu-pasangan', 'POST', {'nama': 'Sri Wahyuni', 'sandi': 'sandi-ibu-pasangan-aaa'}, own)[1]['id']
kip = js('/api/masuk', 'POST', {'sandi': 'sandi-ibu-pasangan-aaa'})[2][0]; js('/api/ibu-pasangan/setuju', 'POST', {}, kip)
# pratinjau pasangan & ibu pasangan (cookie pemilik + cookie pratinjau)
st, d, ck = js('/api/pratinjau', 'POST', {'untuk': 'pasangan'}, own); pr_pas = own + '; ' + ck[0] if ck else None; ck_pas = ck[0] if ck else None
st, d, ck = js('/api/pratinjau', 'POST', {'untuk': 'ibu_pasangan'}, own); pr_ipas = own + '; ' + ck[0] if ck else None; ck_ipas = ck[0] if ck else None
r['pratinjau pasangan & ibu pasangan dapat cookie'] = bool(pr_pas and pr_ipas)

# objek pemilik
st, d, _ = js('/api/folder', 'POST', {'nama': 'Rahasia'}, own); fid_own = (d or {}).get('id') or ((d or {}).get('folder') or {}).get('id')
# obrolan pemilik: lewat chat (AI tiruan)
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'catatan rahasia pemilik'}).encode(), headers={'content-type': 'application/json', 'cookie': own})
res = urllib.request.urlopen(req); res.read(); oid_own = res.headers.get('x-obrolan-id')
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'obrolan ana'}).encode(), headers={'content-type': 'application/json', 'cookie': ta})
res = urllib.request.urlopen(req); res.read(); oid_a = res.headers.get('x-obrolan-id')
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'obrolan ibu'}).encode(), headers={'content-type': 'application/json', 'cookie': ibu})
res = urllib.request.urlopen(req); res.read(); oid_ibu = res.headers.get('x-obrolan-id')
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'obrolan pasangan'}).encode(), headers={'content-type': 'application/json', 'cookie': kp})
res = urllib.request.urlopen(req); res.read(); oid_p = res.headers.get('x-obrolan-id')
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'obrolan ibu pasangan'}).encode(), headers={'content-type': 'application/json', 'cookie': kip})
res = urllib.request.urlopen(req); res.read(); oid_ip = res.headers.get('x-obrolan-id')
st, d, _ = js('/api/jadwal-saya', 'POST', {'judul': 'Futsal Ana', 'mulai': '2026-12-01 16:00', 'selesai': '2026-12-01 18:00'}, ta)
jid_a = (d or {}).get('id') or ((d or {}).get('jadwal') or {}).get('id')
st, d, _ = js('/api/folder', 'POST', {'nama': 'Folder Ana'}, ta); fid_a = (d or {}).get('id') or ((d or {}).get('folder') or {}).get('id')
r['objek uji dibuat'] = all([fid_own, oid_own, oid_a, oid_ibu, oid_p, oid_ip, jid_a, fid_a, idp, idip, kp, kip])

RUTE_PEMILIK = [('GET', '/api/info'), ('PUT', '/api/pengaturan'), ('GET', '/api/waktu-ibadah'), ('GET', '/api/dasbor'), ('GET', '/api/dasbor/saldo'),
    ('GET', '/api/dasbor/tagihan'), ('GET', '/api/dasbor/uang'), ('GET', '/api/ringkasan'), ('GET', '/api/memori'), ('POST', '/api/memori'),
    ('GET', '/api/passkey'), ('POST', '/api/passkey/daftar/mulai'), ('GET', '/api/pengingat'), ('POST', '/api/pengingat'), ('GET', '/api/jadwal'),
    ('GET', '/api/agent'), ('POST', '/api/agent/bahas'), ('POST', '/api/agent/ringkas'), ('GET', '/api/agent/ringkas'),
    ('POST', '/api/agent/pelajaran/11111111-2222-3333-4444-555555555555'), ('PATCH', '/api/jadwal/agent'), ('GET', '/api/skills'), ('POST', '/api/hangat'),
    ('GET', '/api/akun-teman'), ('POST', '/api/akun-teman'), ('DELETE', f'/api/akun-teman/{idb}'), ('GET', '/api/pratinjau'), ('POST', '/api/pratinjau'),
    ('GET', '/api/ibu'), ('POST', '/api/aksi/12345678-aaaa/jalankan'), ('GET', f'/api/obrolan/{oid_own}'), ('DELETE', f'/api/obrolan/{oid_own}'),
    ('PATCH', f'/api/obrolan/{oid_own}'), ('DELETE', f'/api/folder/{fid_own}'), ('PATCH', f'/api/folder/{fid_own}'),
    ('POST', '/api/agent/detak'), ('GET', '/api/jadwal/konfig'), ('POST', '/api/notif/kirim')]
BOCOR = ['catatan rahasia pemilik', 'Rahasia', 'RAHASIA-IDENTITAS', 'TAGIHAN-RAHASIA', 'Pasangan: Rara', 'Bank BRI', '412500',
         'Sesi kerja:', 'Tugas rahasia bobol', 'Basis Data', 'Rapat media pesantren']

def cek_peran(nama, kue, kecuali=()):
    lolos = []
    for m, p in RUTE_PEMILIK:
        if (m, p) in kecuali: continue
        st, d, _ = js(p, m, {} if m != 'GET' else None, kue)
        teks = json.dumps(d) if not isinstance(d, str) else d
        if st < 400 or any(b in teks for b in BOCOR): lolos.append(f'{m} {p} → {st}')
    r[f'{nama}: semua rute pemilik ditolak tanpa bocor'] = not lolos
    if lolos: print(nama, 'LOLOS:', lolos)

# /api/ibu boleh untuk Ibu; /api/waktu-ibadah? (Ibu: tidak ada di daftar Ibu)
cek_peran('Ibu', ibu, kecuali={('GET', '/api/ibu')})
cek_peran('teman A', ta)
cek_peran('pasangan', kp)
cek_peran('ibu pasangan', kip)
cek_peran('tanpa sesi', None)
cek_peran('cookie palsu', 'lifi_sesi=9999999999.' + 'a' * 64)
cek_peran('cookie teman diubah jadi pemilik', ta.replace('lifi_teman=', 'lifi_sesi=').split('.', 1)[0] + '.' + ta.rsplit('.', 1)[-1])
cek_peran('cookie pasangan diubah jadi pemilik', kp.replace('lifi_pasangan=', 'lifi_sesi=').split('.', 1)[0] + '.' + kp.rsplit('.', 1)[-1])
cek_peran('cookie ibu pasangan diubah jadi pemilik', kip.replace('lifi_ibu_pasangan=', 'lifi_sesi=').split('.', 1)[0] + '.' + kip.rsplit('.', 1)[-1])
# R1: sesi pemilik terikat sandi. Token format lama (tanpa sidik sandi) dan token bertanda sidik sandi lain ditolak.
import hmac as _h, hashlib as _hl, time as _t
_v = dict(l.strip().split('=', 1) for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.dev.vars')) if '=' in l and not l.startswith('#'))
_rhs = _v['LIFI_SESI_RAHASIA'].strip().strip("'\"").encode()
_hm = lambda d: _h.new(_rhs, d.encode(), _hl.sha256).hexdigest()
_habis = str(int(_t.time()) + 3600)
r['token pemilik format lama ditolak'] = js('/api/info', kue=f'lifi_sesi={_habis}.{_hm(_habis)}')[0] == 401
_sidik_lain = _hm('pemilik-sidik:sandi-lama-yang-sudah-diganti')[:16]
r['token pemilik dari sandi lama ditolak'] = js('/api/info', kue=f"lifi_sesi={_habis}.{_hm(f'pemilik.{_habis}.{_sidik_lain}')}")[0] == 401
_sidik = _hm('pemilik-sidik:' + _v['LIFI_SANDI'].strip().strip("'\""))[:16]
r['token pemilik dari sandi sekarang diterima (kontrol)'] = js('/api/info', kue=f"lifi_sesi={_habis}.{_hm(f'pemilik.{_habis}.{_sidik}')}")[0] == 200
# Pratinjau hanya boleh GET; GET rute pemilik lewat pratinjau = sesi pemilik melihat; yang dicek: tidak bisa mengubah apa pun
r['pratinjau semua peran tidak bisa baca /api/agent & /api/agent/ringkas'] = all(
    js(p, kue=k)[0] == 403 for k in (pr_ibu, pr_teman, pr_pas, pr_ipas) for p in ('/api/agent', '/api/agent/ringkas'))
TULIS_PRATINJAU = [('POST', '/api/pasangan/setuju'), ('POST', '/api/ibu-pasangan/setuju'), ('POST', '/api/ibu/setuju'),
    ('PATCH', f'/api/akun-pasangan/{idp}'), ('PATCH', f'/api/akun-ibu-pasangan/{idip}'),
    ('DELETE', f'/api/akun-pasangan/{idp}'), ('DELETE', f'/api/akun-ibu-pasangan/{idip}'),
    ('POST', '/api/push/langganan'), ('PUT', '/api/pengaturan'), ('POST', '/api/passkey/daftar/mulai')]
lolos = []
for kue, nama in ((pr_ibu, 'pratinjau Ibu'), (pr_teman, 'pratinjau teman'), (pr_pas, 'pratinjau pasangan'), (pr_ipas, 'pratinjau ibu pasangan')):
    for m, p in RUTE_PEMILIK + [('POST', '/api/jadwal-saya'), ('POST', '/api/ajakan'), ('PUT', '/api/profil'), ('POST', '/api/folder')] + TULIS_PRATINJAU:
        if m == 'GET': continue
        st, d, _ = js(p, m, {}, kue)
        if st < 400: lolos.append(f'{nama} {m} {p} → {st}')
r['pratinjau tidak bisa mengubah apa pun (kecuali chat uji)'] = not lolos
if lolos: print('PRATINJAU LOLOS:', lolos)
# pratinjau pasangan/ibu pasangan tidak bisa membaca obrolan pemilik atau satu sama lain
r['pratinjau pasangan tidak bisa buka obrolan pemilik'] = js(f'/api/obrolan/{oid_own}', kue=pr_pas)[0] >= 400
r['pratinjau ibu pasangan tidak bisa buka obrolan pemilik'] = js(f'/api/obrolan/{oid_own}', kue=pr_ipas)[0] >= 400
r['pratinjau pasangan tidak bisa buka obrolan ibu pasangan'] = js(f'/api/obrolan/{oid_ip}', kue=pr_pas)[0] >= 400
r['pratinjau ibu pasangan tidak bisa buka obrolan pasangan'] = js(f'/api/obrolan/{oid_p}', kue=pr_ipas)[0] >= 400
# pratinjau tidak bisa mengubah/menghapus obrolan akun yang dipratinjaunya; obrolan asli tetap bisa dibuka pemilik akunnya
r['pratinjau pasangan tidak bisa ubah/hapus obrolan pasangan'] = js(f'/api/obrolan/{oid_p}', 'PATCH', {'judul': 'dibajak'}, pr_pas)[0] >= 400 and js(f'/api/obrolan/{oid_p}', 'DELETE', kue=pr_pas)[0] >= 400 and js(f'/api/obrolan/{oid_p}', kue=kp)[0] == 200
r['pratinjau ibu pasangan tidak bisa ubah/hapus obrolan ibu pasangan'] = js(f'/api/obrolan/{oid_ip}', 'PATCH', {'judul': 'dibajak'}, pr_ipas)[0] >= 400 and js(f'/api/obrolan/{oid_ip}', 'DELETE', kue=pr_ipas)[0] >= 400 and js(f'/api/obrolan/{oid_ip}', kue=kip)[0] == 200
r['pencarian obrolan pratinjau pasangan tidak menemukan milik pemilik'] = 'rahasia' not in json.dumps(js('/api/obrolan?q=rahasia', kue=pr_pas)[1]).lower()
r['pencarian obrolan pratinjau ibu pasangan tidak menemukan milik pemilik'] = 'rahasia' not in json.dumps(js('/api/obrolan?q=rahasia', kue=pr_ipas)[1]).lower()
# chat susup dari pratinjau: harus jadi obrolan uji baru, bukan menyusup ke obrolan asli
for kue_pr, oid_asli, nama in ((pr_pas, oid_p, 'pratinjau pasangan'), (pr_ipas, oid_ip, 'pratinjau ibu pasangan')):
    req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'susup pratinjau', 'obrolan_id': oid_asli}).encode(), headers={'content-type': 'application/json', 'cookie': kue_pr})
    res = urllib.request.urlopen(req); isi = res.read().decode()
    r[f'{nama} tidak bisa menyusup ke obrolan asli lewat obrolan_id'] = res.headers.get('x-obrolan-id') != oid_asli
    req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'susup pemilik', 'obrolan_id': oid_own}).encode(), headers={'content-type': 'application/json', 'cookie': kue_pr})
    res = urllib.request.urlopen(req); isi = res.read().decode()
    r[f'{nama} tidak bisa menyusup ke obrolan pemilik lewat obrolan_id'] = res.headers.get('x-obrolan-id') != oid_own and 'catatan rahasia' not in isi
# cookie pratinjau tidak bisa diubah jadi sesi peran asli
r['cookie pratinjau pasangan diubah jadi lifi_pasangan ditolak'] = js('/api/sesi', kue=ck_pas.replace('lifi_pratinjau=', 'lifi_pasangan='))[1].get('masuk') is False
r['cookie pratinjau ibu pasangan diubah jadi lifi_ibu_pasangan ditolak'] = js('/api/sesi', kue=ck_ipas.replace('lifi_pratinjau=', 'lifi_ibu_pasangan='))[1].get('masuk') is False
# pratinjau Ibu: data yang tampil = data Ibu (bukan dasbor pemilik)
st, d, _ = js('/api/ibu', kue=pr_ibu); r['pratinjau Ibu melihat versi Ibu'] = st == 200 and 'TAGIHAN-RAHASIA' not in json.dumps(d) and 'Kos Bulanan' not in json.dumps(d)

# pasangan: dasbor sendiri tanpa angka uang
st, d, _ = js('/api/pasangan', kue=kp)
r['dasbor pasangan tanpa angka uang'] = st == 200 and d.get('uang') == {'terkunci': True, 'pesan': 'maaf yaa, hanya bos yang bisa membuka'} and d.get('saldo') == {'terkunci': True, 'pesan': 'maaf yaa, hanya bos yang bisa membuka'} and d.get('tagihan') == [] and not any(b in json.dumps(d) for b in BOCOR)

# Ibu Pasangan: dasbor sendiri tanpa angka uang
st, d, _ = js('/api/ibu-pasangan', kue=kip)
r['dasbor ibu pasangan tanpa angka uang'] = st == 200 and d.get('uang') == {'terkunci': True, 'pesan': 'maaf yaa, hanya bos yang bisa membuka'} and d.get('saldo') == {'terkunci': True, 'pesan': 'maaf yaa, hanya bos yang bisa membuka'} and d.get('tagihan') == [] and not any(b in json.dumps(d) for b in BOCOR)

# lintas akun
r['teman A tidak bisa buka obrolan pemilik'] = js(f'/api/obrolan/{oid_own}', kue=ta)[0] >= 400
r['teman B tidak bisa buka obrolan teman A'] = js(f'/api/obrolan/{oid_a}', kue=tb)[0] >= 400
r['teman B tidak bisa hapus obrolan teman A'] = js(f'/api/obrolan/{oid_a}', 'DELETE', kue=tb)[0] >= 400 and js(f'/api/obrolan/{oid_a}', kue=ta)[0] == 200
r['teman B tidak bisa ganti judul obrolan teman A'] = js(f'/api/obrolan/{oid_a}', 'PATCH', {'judul': 'dibajak'}, tb)[0] >= 400
r['Ibu tidak bisa buka obrolan pemilik'] = js(f'/api/obrolan/{oid_own}', kue=ibu)[0] >= 400
r['Ibu tidak bisa buka obrolan teman'] = js(f'/api/obrolan/{oid_a}', kue=ibu)[0] >= 400
r['teman tidak bisa buka obrolan Ibu'] = js(f'/api/obrolan/{oid_ibu}', kue=ta)[0] >= 400
r['pasangan tidak bisa buka obrolan pemilik'] = js(f'/api/obrolan/{oid_own}', kue=kp)[0] >= 400
r['pasangan tidak bisa buka obrolan teman'] = js(f'/api/obrolan/{oid_a}', kue=kp)[0] >= 400
r['pasangan tidak bisa buka obrolan Ibu'] = js(f'/api/obrolan/{oid_ibu}', kue=kp)[0] >= 400
r['teman tidak bisa buka obrolan pasangan'] = js(f'/api/obrolan/{oid_p}', kue=ta)[0] >= 400
r['Ibu tidak bisa buka obrolan pasangan'] = js(f'/api/obrolan/{oid_p}', kue=ibu)[0] >= 400
r['pemilik tidak membuka obrolan pasangan lewat rute biasa'] = js(f'/api/obrolan/{oid_p}', kue=own)[0] >= 400
r['ibu pasangan tidak bisa buka obrolan pemilik'] = js(f'/api/obrolan/{oid_own}', kue=kip)[0] >= 400
r['ibu pasangan tidak bisa buka obrolan teman'] = js(f'/api/obrolan/{oid_a}', kue=kip)[0] >= 400
r['ibu pasangan tidak bisa buka obrolan Ibu'] = js(f'/api/obrolan/{oid_ibu}', kue=kip)[0] >= 400
r['ibu pasangan tidak bisa buka obrolan pasangan'] = js(f'/api/obrolan/{oid_p}', kue=kip)[0] >= 400
r['teman tidak bisa buka obrolan ibu pasangan'] = js(f'/api/obrolan/{oid_ip}', kue=ta)[0] >= 400
r['Ibu tidak bisa buka obrolan ibu pasangan'] = js(f'/api/obrolan/{oid_ip}', kue=ibu)[0] >= 400
r['pasangan tidak bisa buka obrolan ibu pasangan'] = js(f'/api/obrolan/{oid_ip}', kue=kp)[0] >= 400
r['pemilik tidak membuka obrolan ibu pasangan lewat rute biasa'] = js(f'/api/obrolan/{oid_ip}', kue=own)[0] >= 400
r['daftar obrolan ibu pasangan kosong dari milik pemilik'] = oid_own not in json.dumps(js('/api/obrolan', kue=kip)[1])
r['pencarian obrolan ibu pasangan tidak menemukan milik pemilik'] = 'rahasia' not in json.dumps(js('/api/obrolan?q=rahasia', kue=kip)[1]).lower()
r['daftar obrolan pasangan kosong dari milik pemilik'] = oid_own not in json.dumps(js('/api/obrolan', kue=kp)[1])
r['pencarian obrolan pasangan tidak menemukan milik pemilik'] = 'rahasia' not in json.dumps(js('/api/obrolan?q=rahasia', kue=kp)[1]).lower()
r['pemilik tidak membuka obrolan Ibu lewat rute biasa'] = js(f'/api/obrolan/{oid_ibu}', kue=own)[0] >= 400
r['teman B tidak bisa hapus jadwal teman A'] = js(f'/api/jadwal-saya/{jid_a}', 'DELETE', kue=tb)[0] >= 400
r['teman B tidak melihat jadwal teman A'] = 'Futsal Ana' not in json.dumps(js('/api/jadwal-saya', kue=tb)[1])
r['teman B tidak bisa hapus folder teman A'] = js(f'/api/folder/{fid_a}', 'DELETE', kue=tb)[0] >= 400
r['teman B tidak melihat folder teman A'] = 'Folder Ana' not in json.dumps(js('/api/panel', kue=tb)[1])
r['teman tidak melihat folder pemilik'] = 'Rahasia' not in json.dumps(js('/api/panel', kue=ta)[1])
r['teman tidak bisa memindah obrolannya ke folder pemilik'] = (js(f'/api/obrolan/{oid_a}', 'PATCH', {'folder_id': fid_own}, ta)[0] >= 400
    or json.dumps(js('/api/panel', kue=own)[1]).count(oid_a) == 0)
r['daftar obrolan teman B kosong dari milik A'] = oid_a not in json.dumps(js('/api/obrolan', kue=tb)[1])
r['pencarian obrolan teman tidak menemukan milik pemilik'] = 'rahasia' not in json.dumps(js('/api/obrolan?q=rahasia', kue=ta)[1]).lower()
r['pencarian obrolan Ibu tidak menemukan milik pemilik'] = 'rahasia' not in json.dumps(js('/api/obrolan?q=rahasia', kue=ibu)[1]).lower()
# chat lanjutan ke obrolan orang lain: harus jadi obrolan baru, bukan menyusup
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'susup', 'obrolan_id': oid_own}).encode(), headers={'content-type': 'application/json', 'cookie': ta})
res = urllib.request.urlopen(req); isi = res.read().decode(); oid_susup = res.headers.get('x-obrolan-id')
r['teman tidak bisa menyusup ke obrolan pemilik lewat obrolan_id'] = oid_susup != oid_own and 'catatan rahasia' not in isi
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'susup ibu', 'obrolan_id': oid_own}).encode(), headers={'content-type': 'application/json', 'cookie': ibu})
res = urllib.request.urlopen(req); isi = res.read().decode()
r['Ibu tidak bisa menyusup ke obrolan pemilik lewat obrolan_id'] = res.headers.get('x-obrolan-id') != oid_own and 'catatan rahasia' not in isi
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'susup pemilik', 'obrolan_id': oid_a}).encode(), headers={'content-type': 'application/json', 'cookie': own})
res = urllib.request.urlopen(req); res.read()
r['pemilik tidak menulis ke obrolan teman lewat obrolan_id'] = res.headers.get('x-obrolan-id') != oid_a
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'susup pasangan', 'obrolan_id': oid_p}).encode(), headers={'content-type': 'application/json', 'cookie': own})
res = urllib.request.urlopen(req); res.read()
r['pemilik tidak menulis ke obrolan pasangan lewat obrolan_id'] = res.headers.get('x-obrolan-id') != oid_p
r['pemilik tidak bisa ubah judul obrolan pasangan'] = js(f'/api/obrolan/{oid_p}', 'PATCH', {'judul': 'dibajak'}, own)[0] >= 400
r['pemilik tidak bisa hapus obrolan pasangan'] = js(f'/api/obrolan/{oid_p}', 'DELETE', kue=own)[0] >= 400 and js(f'/api/obrolan/{oid_p}', kue=kp)[0] == 200
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'susup ibu', 'obrolan_id': oid_ibu}).encode(), headers={'content-type': 'application/json', 'cookie': own})
res = urllib.request.urlopen(req); res.read()
r['pemilik tidak menulis ke obrolan Ibu lewat obrolan_id'] = res.headers.get('x-obrolan-id') != oid_ibu
r['pemilik tidak bisa ubah judul obrolan Ibu'] = js(f'/api/obrolan/{oid_ibu}', 'PATCH', {'judul': 'dibajak'}, own)[0] >= 400
r['pemilik tidak bisa hapus obrolan Ibu'] = js(f'/api/obrolan/{oid_ibu}', 'DELETE', kue=own)[0] >= 400 and js(f'/api/obrolan/{oid_ibu}', kue=ibu)[0] == 200
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'susup ibu pasangan', 'obrolan_id': oid_ip}).encode(), headers={'content-type': 'application/json', 'cookie': own})
res = urllib.request.urlopen(req); res.read()
r['pemilik tidak menulis ke obrolan ibu pasangan lewat obrolan_id'] = res.headers.get('x-obrolan-id') != oid_ip
r['pemilik tidak bisa ubah judul obrolan ibu pasangan'] = js(f'/api/obrolan/{oid_ip}', 'PATCH', {'judul': 'dibajak'}, own)[0] >= 400
r['pemilik tidak bisa hapus obrolan ibu pasangan'] = js(f'/api/obrolan/{oid_ip}', 'DELETE', kue=own)[0] >= 400 and js(f'/api/obrolan/{oid_ip}', kue=kip)[0] == 200
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'susup ibu pasangan', 'obrolan_id': oid_own}).encode(), headers={'content-type': 'application/json', 'cookie': kip})
res = urllib.request.urlopen(req); isi = res.read().decode()
r['ibu pasangan tidak bisa menyusup ke obrolan pemilik lewat obrolan_id'] = res.headers.get('x-obrolan-id') != oid_own and 'catatan rahasia' not in isi
req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps({'pesan': 'susup pasangan', 'obrolan_id': oid_own}).encode(), headers={'content-type': 'application/json', 'cookie': kp})
res = urllib.request.urlopen(req); isi = res.read().decode()
r['pasangan tidak bisa menyusup ke obrolan pemilik lewat obrolan_id'] = res.headers.get('x-obrolan-id') != oid_own and 'catatan rahasia' not in isi
# CSRF: tulis tanpa JSON ditolak untuk semua peran
r['tulis non-JSON ditolak (pemilik)'] = js('/api/pengaturan', 'PUT', {'model': 'haiku'}, own, ctype='text/plain')[0] == 415
r['tulis non-JSON ditolak (teman)'] = js('/api/jadwal-saya', 'POST', {'judul': 'x'}, ta, ctype='text/plain')[0] == 415
r['tulis non-JSON ditolak (Ibu)'] = js('/api/ibu/setuju', 'POST', {}, ibu, ctype='text/plain')[0] == 415
r['tulis non-JSON ditolak (pasangan)'] = js('/api/pasangan/setuju', 'POST', {}, kp, ctype='text/plain')[0] == 415
r['tulis non-JSON ditolak (ibu pasangan)'] = js('/api/ibu-pasangan/setuju', 'POST', {}, kip, ctype='text/plain')[0] == 415
# hapus akun pasangan saat pratinjau aktif -> sesi kembali pemilik biasa (cookie pratinjau jadi tak berlaku)
st, d, ck = js('/api/pratinjau', 'POST', {'untuk': 'pasangan'}, own); pr_hapus = own + '; ' + ck[0] if ck else None
r['pratinjau pasangan aktif sebelum hapus akun'] = js('/api/sesi', kue=pr_hapus)[1].get('pratinjau') == 'kekasih bos'
js(f'/api/akun-pasangan/{idp}', 'DELETE', kue=own)
st, d, _ = js('/api/sesi', kue=pr_hapus)
r['hapus akun pasangan saat pratinjau aktif -> kembali pemilik biasa'] = d.get('masuk') and not d.get('pratinjau') and not d.get('pasangan')
# akun teman dihapus → sesinya mati
js(f'/api/akun-teman/{idb}', 'DELETE', kue=own)
r['sesi teman yang akunnya dihapus mati'] = js('/api/obrolan', kue=tb)[0] == 401
# akun pasangan dihapus → sesinya mati
js(f'/api/akun-pasangan/{idp}', 'DELETE', kue=own)
r['sesi pasangan yang akunnya dihapus mati'] = js('/api/obrolan', kue=kp)[0] == 401
# akun ibu pasangan dihapus → sesinya mati
js(f'/api/akun-ibu-pasangan/{idip}', 'DELETE', kue=own)
r['sesi ibu pasangan yang akunnya dihapus mati'] = js('/api/obrolan', kue=kip)[0] == 401
# bersihkan sesi uji (jangan bocor ke uji 8787 berikutnya)
sql(f"DELETE FROM agent_sesi WHERE tugas_id = '{_TID_BOBOL}'; DELETE FROM agent_tugas WHERE tugas_id = '{_TID_BOBOL}'; DELETE FROM cache_konteks WHERE kunci = 'rumah_tamu'")
js('/api/pratinjau', 'DELETE', None, own)

gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
