# Uji jadwal teman (Tahap 4a): REST, pemisahan akun, alat chat Gemini, pratinjau hanya-baca, alat pemilik (wrangler 8787 + mock.py).
import json, subprocess, urllib.request, urllib.error, datetime
B = 'http://localhost:8787'
r = {}
def minta(path, metode='GET', body=None, kue=None):
    req = urllib.request.Request(B + path, method=metode, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'content-type': 'application/json', **({'cookie': kue} if kue else {})})
    try: res = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e: res = e
    isi = res.read().decode()
    sc = res.headers.get_all('set-cookie') or []
    return res.status, isi, [c.split(';')[0] for c in sc], res.headers
def js(path, metode='GET', body=None, kue=None):
    st, isi, ck, h = minta(path, metode, body, kue)
    try: return st, json.loads(isi), ck
    except Exception: return st, isi, ck
def chat(kue, pesan, obrolan=None):
    st, isi, ck, h = minta('/api/chat', 'POST', {'pesan': pesan, 'gaya': 'netral', **({'obrolan_id': obrolan} if obrolan else {})}, kue)
    if st != 200: return st, '', [], None
    ev = [json.loads(x) for x in isi.strip().split('\n') if x.strip()]
    return st, ''.join(e['v'] for e in ev if e['t'] == 'teks'), ev, h.get('x-obrolan-id')
def alat(kue, nama, arg, obrolan=None):
    return chat(kue, f'tolong [[alat:{nama} {json.dumps(arg)}]]', obrolan)

st, d, ck = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'}); own = ck[0]
for t in js('/api/akun-teman', kue=own)[1]['akun']: js('/api/akun-teman/' + t['id'], 'DELETE', kue=own)
ida = js('/api/akun-teman', 'POST', {'nama': 'Budi', 'sandi': 'sandi-teman-111'}, own)[1]['id']
idb = js('/api/akun-teman', 'POST', {'nama': 'Sari', 'sandi': 'sandi-teman-222'}, own)[1]['id']
ka = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-111'})[2][0]; js('/api/teman/setuju', 'POST', {}, ka)
kb = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-222'})[2][0]; js('/api/teman/setuju', 'POST', {}, kb)

# --- REST
J = '/api/jadwal-saya'
r['belum masuk ditolak'] = js(J)[0] == 401
r['daftar awal kosong'] = js(J, kue=ka)[1]['jadwal'] == []
st, d, _ = js(J, 'POST', {'judul': 'Kuliah Basis Data', 'mulai': '2027-01-15T09:00', 'selesai': '2027-01-15T10:40', 'catatan': 'ruang 3'}, ka)
j1 = d.get('jadwal', {}); r['tambah: 201 + id'] = st == 201 and j1.get('id')
r['jam WIB disimpan benar (09:00 WIB = 02:00 UTC)'] = j1.get('mulai') == int(datetime.datetime(2027, 1, 15, 2, tzinfo=datetime.timezone.utc).timestamp() * 1000)
st, d, _ = js(J, kue=ka); r['daftar memuat jadwal'] = len(d['jadwal']) == 1 and d['jadwal'][0]['judul'] == 'Kuliah Basis Data' and d['jadwal'][0]['catatan'] == 'ruang 3'
r['selesai kosong = 1 jam'] = (lambda x: x['selesai'] - x['mulai'] == 3600000)(js(J, 'POST', {'judul': 'Futsal', 'mulai': '2027-01-16 19:00'}, ka)[1]['jadwal'])
for nama, isi in [('judul kosong', {'judul': ' ', 'mulai': '2027-01-15T09:00'}), ('tanpa jam', {'judul': 'x'}), ('jam ngawur', {'judul': 'x', 'mulai': 'besok'}),
                  ('30 Februari', {'judul': 'x', 'mulai': '2027-02-30T09:00'}), ('selesai sebelum mulai', {'judul': 'x', 'mulai': '2027-01-15T09:00', 'selesai': '2027-01-15T08:00'}),
                  ('terlalu jauh', {'judul': 'x', 'mulai': '2090-01-15T09:00'})]:
    r['ditolak: ' + nama] = js(J, 'POST', isi, ka)[0] == 400
st, d, _ = js(f'{J}/{j1["id"]}', 'PATCH', {'mulai': '2027-01-15T13:00'}, ka)
r['pindah jam: durasi tetap 1j40m'] = st == 200 and d['jadwal']['selesai'] - d['jadwal']['mulai'] == 6000000
r['ubah judul saja'] = js(f'{J}/{j1["id"]}', 'PATCH', {'judul': 'Kuliah DB'}, ka)[1]['jadwal']['judul'] == 'Kuliah DB'
r['ubah jadwal tak dikenal 404'] = js(f'{J}/tidak-ada-123', 'PATCH', {'judul': 'x'}, ka)[0] == 404
# pemisahan akun
r['B tidak melihat jadwal A'] = js(J, kue=kb)[1]['jadwal'] == []
r['B tak bisa ubah jadwal A'] = js(f'{J}/{j1["id"]}', 'PATCH', {'judul': 'dibajak'}, kb)[0] == 404
r['B tak bisa hapus jadwal A'] = js(f'{J}/{j1["id"]}', 'DELETE', kue=kb)[0] == 404
r['jadwal A utuh'] = any(x['judul'] == 'Kuliah DB' for x in js(J, kue=ka)[1]['jadwal'])
r['rute jadwal pemilik tak membocorkan jadwal teman'] = 'Kuliah DB' not in json.dumps(js('/api/jadwal', kue=own)[1])
st, d, _ = js(f'{J}/{j1["id"]}', 'DELETE', kue=ka); r['hapus'] = st == 200 and len(js(J, kue=ka)[1]['jadwal']) == 1
# batas 200
sql = "INSERT INTO jadwal_teman (id, akun_id, judul, mulai, selesai, catatan, dibuat) VALUES " + ','.join(f"('isi{i:04d}-aaaa','{ida}','isi',1893456000000,1893459600000,'',1)" for i in range(199))
subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--command', sql], capture_output=True, text=True, cwd='..')
st, d, _ = js(J, 'POST', {'judul': 'ke-201', 'mulai': '2027-01-20T09:00'}, ka); r['batas 200 jadwal'] = st == 400 and '200' in d.get('galat', '')
subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--command', "DELETE FROM jadwal_teman WHERE judul = 'isi'"], capture_output=True, text=True, cwd='..')

# --- alat chat Gemini
st, t, ev, oid = alat(ka, 'tambah_jadwal', {'judul': 'Rapat BEM', 'mulai': '2027-02-01 14:00', 'selesai': '2027-02-01 15:30'})
kartu = [e for e in ev if e['t'] == 'jadwal']
r['chat tambah: kartu jadwal + BERHASIL'] = st == 200 and kartu and kartu[0]['v']['aksi'] == 'tambah' and kartu[0]['v']['judul'] == 'Rapat BEM' and 'BERHASIL' in t
r['jadwal chat masuk daftar'] = any(x['judul'] == 'Rapat BEM' for x in js(J, kue=ka)[1]['jadwal'])
st, t, ev, _ = alat(ka, 'lihat_jadwal', {'dari': '2027-02-01', 'sampai': '2027-02-02'}, oid)
r['chat lihat: memuat Rapat BEM, id, WIB'] = 'Rapat BEM' in t and '2027-02-01 14:00' in t and 'tidak ada' not in t.lower()
idr = [x['id'] for x in js(J, kue=ka)[1]['jadwal'] if x['judul'] == 'Rapat BEM'][0]
st, t, ev, _ = alat(ka, 'ubah_jadwal', {'id': idr, 'mulai': '2027-02-01 16:00'}, oid)
r['chat ubah'] = 'BERHASIL' in t and any(x['mulai'] > 0 and x['judul'] == 'Rapat BEM' for x in js(J, kue=ka)[1]['jadwal']) and any(e['t'] == 'jadwal' and e['v']['aksi'] == 'ubah' for e in ev)
st, t, ev, _ = alat(ka, 'tambah_jadwal', {'judul': 'Salah', 'mulai': 'besok pagi'}, oid)
r['chat tambah gagal: GAGAL, tanpa kartu'] = 'GAGAL' in t and not [e for e in ev if e['t'] == 'jadwal']
st, t, ev, _ = alat(ka, 'hapus_jadwal', {'id': idb}, oid)
r['chat tak bisa hapus jadwal milik orang lain / tak ada'] = 'GAGAL' in t
js(J, 'POST', {'judul': 'Milik Sari', 'mulai': '2027-03-01T09:00'}, kb)
idsari = js(J, kue=kb)[1]['jadwal'][0]['id']
st, t, ev, _ = alat(ka, 'hapus_jadwal', {'id': idsari}, oid)
r['id jadwal Sari tak bisa dihapus lewat chat Budi'] = 'GAGAL' in t and len(js(J, kue=kb)[1]['jadwal']) == 1
st, t, ev, _ = alat(ka, 'hapus_jadwal', {'id': idr}, oid)
r['chat hapus'] = 'BERHASIL' in t and not any(x['judul'] == 'Rapat BEM' for x in js(J, kue=ka)[1]['jadwal'])
st, t, ev, _ = alat(ka, 'lihat_jadwal', {}, oid)
r['lihat tak membocorkan jadwal Sari'] = 'Milik Sari' not in t
st, t, ev, _ = chat(ka, 'tanpa-gabungan [[alat:lihat_jadwal {}]]')
r['gabungan ditolak Google: jatuh ke alat tanpa pencarian'] = st == 200 and 'SELESAI-ALAT' in t
st, t, ev, _ = chat(ka, 'tanpa-gabungan halo')
r['model yang menolak gabungan diingat (tanpa pencarian)'] = 'cari=False alat=True' in t

# --- pratinjau: hanya baca
kp = own + '; ' + js('/api/pratinjau', 'POST', {'untuk': ida}, own)[2][0]
r['pratinjau: pemilik melihat jadwal teman'] = any(x['judul'] == 'Futsal' for x in js(J, kue=kp)[1]['jadwal'])
st, d, _ = js(J, 'POST', {'judul': 'dari pratinjau', 'mulai': '2027-04-01T09:00'}, kp); r['pratinjau: tambah ditolak'] = st == 403
st, d, _ = js(f'{J}/{idsari}', 'DELETE', kue=kp); r['pratinjau: hapus ditolak'] = st == 403
n0 = len(js(J, kue=ka)[1]['jadwal'])
st, t, ev, _ = alat(kp, 'tambah_jadwal', {'judul': 'dari chat uji', 'mulai': '2027-04-01 09:00'})
r['pratinjau: alat chat tidak mengubah jadwal asli'] = st == 200 and len(js(J, kue=ka)[1]['jadwal']) == n0 and not [e for e in ev if e['t'] == 'jadwal']
js('/api/pratinjau', 'DELETE', kue=kp)

# --- alat Li-Fi pemilik (rentang bawaan = 14 hari ke depan)
besok = (datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))) + datetime.timedelta(days=1)).strftime('%Y-%m-%d')
js(J, 'POST', {'judul': 'Futsal besok', 'mulai': besok + 'T19:00'}, ka)
st, t, _, _ = chat(own, 'cek jadwal teman budi')
r['pemilik: lihat_jadwal_orang memuat jadwal Budi'] = 'JADWALORANG:' in t and 'Futsal besok' in t and 'KUTIPAN' in t
r['pemilik: tak membocorkan jadwal Sari lewat nama Budi'] = 'Milik Sari' not in t
st, t, _, _ = chat(own, 'cek jadwal teman ibu')
r['pemilik: Ibu tidak punya jadwal'] = 'tidak punya jadwal' in t
st, t, _, _ = chat(own, 'cek jadwal teman zzz')
r['pemilik: orang tak dikenal'] = 'Tidak ada orang' in t
st, t, _, _ = chat(ka, 'cek jadwal teman budi')
r['teman tidak punya alat pemilik'] = 'JADWALORANG' not in t

js('/api/akun-teman/' + ida, 'DELETE', kue=own); js('/api/akun-teman/' + idb, 'DELETE', kue=own)
sisa = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--json', '--command', f"SELECT COUNT(*) AS n FROM jadwal_teman WHERE akun_id IN ('{ida}','{idb}')"], capture_output=True, text=True, cwd='..').stdout
r['jadwal ikut terhapus saat akun dihapus'] = '"n": 0' in sisa
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
