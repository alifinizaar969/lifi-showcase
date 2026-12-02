# Uji API pratinjau akun + kartu privasi baru + perbaikan galat Gemini (wrangler 8787 + mock.py).
import json, subprocess, urllib.request, urllib.error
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
    if st != 200: return st, None, None
    ev = [json.loads(x) for x in isi.strip().split('\n') if x.strip()]
    return st, ''.join(e['v'] for e in ev if e['t'] == 'teks'), h.get('x-obrolan-id')
def d1(sql):
    return subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--json', '--command', sql], capture_output=True, text=True, cwd='..').stdout

st, d, ck = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'}); own = ck[0]
for t in js('/api/akun-teman', kue=own)[1]['akun']: js('/api/akun-teman/' + t['id'], 'DELETE', kue=own)
for t in js('/api/akun-pasangan', kue=own)[1]['akun']: js('/api/akun-pasangan/' + t['id'], 'DELETE', kue=own)
for t in js('/api/akun-ibu-pasangan', kue=own)[1]['akun']: js('/api/akun-ibu-pasangan/' + t['id'], 'DELETE', kue=own)
st, a, _ = js('/api/akun-teman', 'POST', {'nama': 'Budi', 'sandi': 'sandi-teman-111'}, own); ida = a['id']
js('/api/akun-teman/' + ida, 'PATCH', {}, own)
st, d, ck = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-111'}); ka = ck[0]
js('/api/teman/setuju', 'POST', {}, ka)
st, t, oid = chat(ka, 'pesan asli budi'); r['teman chat asli'] = st == 200 and oid
st, d, ck = js('/api/masuk', 'POST', {'sandi': 'sandi-ibu-123'}); ki = ck[0]
js('/api/ibu/setuju', 'POST', {}, ki)
st, t, oid_ibu = chat(ki, 'pesan asli ibu'); r['ibu chat asli'] = st == 200 and oid_ibu

# --- pasangan & ibu pasangan: belum ada akun -> tidak terdaftar, POST ditolak
st, d, _ = js('/api/pratinjau', kue=own)
r['daftar tanpa akun pasangan/ibu pasangan'] = d.get('pasangan') is False and d.get('ibu_pasangan') is False
r['POST pasangan tanpa akun ditolak'] = js('/api/pratinjau', 'POST', {'untuk': 'pasangan'}, own)[0] == 400
r['POST ibu pasangan tanpa akun ditolak'] = js('/api/pratinjau', 'POST', {'untuk': 'ibu_pasangan'}, own)[0] == 400
for t in js('/api/akun-pasangan', kue=own)[1]['akun']: js('/api/akun-pasangan/' + t['id'], 'DELETE', kue=own)
st, a, _ = js('/api/akun-pasangan', 'POST', {'nama': 'Dinda Lestari', 'sandi': 'sandi-pasangan-123'}, own); idp = a['id']
st, d, ck = js('/api/masuk', 'POST', {'sandi': 'sandi-pasangan-123'}); kpas = ck[0]
js('/api/pasangan/setuju', 'POST', {}, kpas)
st, t, oid_p = chat(kpas, 'pesan asli pasangan'); r['pasangan chat asli'] = st == 200 and oid_p
for t in js('/api/akun-ibu-pasangan', kue=own)[1]['akun']: js('/api/akun-ibu-pasangan/' + t['id'], 'DELETE', kue=own)
st, a, _ = js('/api/akun-ibu-pasangan', 'POST', {'nama': 'Sri Wahyuni', 'sandi': 'sandi-ibu-pasangan-123'}, own); idip = a['id']
st, d, ck = js('/api/masuk', 'POST', {'sandi': 'sandi-ibu-pasangan-123'}); kip = ck[0]
js('/api/ibu-pasangan/setuju', 'POST', {}, kip)
st, t, oid_ip = chat(kip, 'pesan asli ibu pasangan'); r['ibu pasangan chat asli'] = st == 200 and oid_ip
# non-pemilik tak bisa memulai pratinjau pasangan/ibu pasangan; DELETE tanpa sesi ditolak
r['POST pasangan tanpa sesi ditolak'] = js('/api/pratinjau', 'POST', {'untuk': 'pasangan'})[0] == 401
r['POST ibu pasangan tanpa sesi ditolak'] = js('/api/pratinjau', 'POST', {'untuk': 'ibu_pasangan'})[0] == 401
r['Ibu tak bisa memulai pratinjau pasangan'] = js('/api/pratinjau', 'POST', {'untuk': 'pasangan'}, ki)[0] in (403, 404, 401)
r['teman tak bisa memulai pratinjau pasangan'] = js('/api/pratinjau', 'POST', {'untuk': 'pasangan'}, ka)[0] in (403, 404, 401)
r['pasangan tak bisa memulai pratinjau'] = js('/api/pratinjau', 'POST', {'untuk': 'pasangan'}, kpas)[0] in (403, 404, 401)
r['ibu pasangan tak bisa memulai pratinjau'] = js('/api/pratinjau', 'POST', {'untuk': 'ibu_pasangan'}, kip)[0] in (403, 404, 401)
r['DELETE pratinjau tanpa sesi ditolak'] = js('/api/pratinjau', 'DELETE')[0] == 401

# --- kartu privasi
r['sesi Ibu memuat setuju'] = js('/api/sesi', kue=ki)[1].get('setuju') is True
r['teman: sesi memuat setuju'] = js('/api/sesi', kue=ka)[1].get('setuju') is True
r['Ibu tak bisa memulai pratinjau'] = js('/api/pratinjau', 'POST', {'untuk': 'ibu'}, ki)[0] in (403, 404, 401)
r['teman tak bisa memulai pratinjau'] = js('/api/pratinjau', 'POST', {'untuk': 'ibu'}, ka)[0] in (403, 404, 401)

# --- daftar tujuan
st, d, _ = js('/api/pratinjau', kue=own)
r['daftar tujuan: Ibu + teman'] = st == 200 and d['ibu'] is True and any(t['id'] == ida for t in d['teman'])
r['daftar tujuan: pasangan + ibu pasangan'] = d.get('pasangan') is True and d.get('ibu_pasangan') is True
r['tanpa sesi ditolak'] = js('/api/pratinjau')[0] == 401
r['teman tak ada ditolak'] = js('/api/pratinjau', 'POST', {'untuk': 'tidak-ada-xx'}, own)[0] == 404
# akun pasangan nonaktif -> tidak terdaftar, POST ditolak; lalu aktifkan lagi
js('/api/akun-pasangan/' + idp, 'PATCH', {'aktif': False}, own)
st, d, _ = js('/api/pratinjau', kue=own)
r['pasangan nonaktif tak terdaftar'] = d.get('pasangan') is False
r['POST pasangan nonaktif ditolak'] = js('/api/pratinjau', 'POST', {'untuk': 'pasangan'}, own)[0] == 400
js('/api/akun-pasangan/' + idp, 'PATCH', {'aktif': True}, own)

# --- pratinjau Ibu
st, d, ck = js('/api/pratinjau', 'POST', {'untuk': 'ibu'}, own); pi = ck[0] if ck else None
r['mulai pratinjau Ibu: cookie'] = st == 200 and pi and pi.startswith('lifi_pratinjau=')
kp = own + '; ' + pi
st, d, _ = js('/api/sesi', kue=kp); r['sesi pratinjau Ibu'] = d.get('ibu') is True and d.get('pratinjau') == 'Ibu' and d.get('setuju') is True
st, l, _ = js('/api/obrolan', kue=kp); r['pratinjau Ibu melihat riwayat asli Ibu'] = st == 200 and any(o['id'] == oid_ibu for o in l['obrolan'])
st, dd, _ = js('/api/ibu', kue=kp); r['pratinjau Ibu memuat data Ibu'] = st == 200
r['pratinjau Ibu tak membuka data pemilik'] = js('/api/memori', kue=kp)[0] == 403
r['pratinjau Ibu: ubah dilarang'] = js('/api/obrolan/' + oid_ibu, 'PATCH', {'judul': 'x'}, kp)[0] == 403 and js('/api/obrolan/' + oid_ibu, 'DELETE', kue=kp)[0] == 403
r['pratinjau Ibu: setuju tidak tersimpan'] = js('/api/ibu/setuju', 'POST', {}, kp)[0] == 403
r['pratinjau Ibu: push dilarang'] = js('/api/push/langganan', 'POST', {'endpoint': 'x'}, kp)[0] == 403
st, t, oid_u = chat(kp, 'halo uji ibu'); r['pratinjau Ibu: chat uji jalan'] = st == 200 and oid_u and oid_u != oid_ibu
r['chat uji tak muncul di riwayat Ibu asli'] = not any(o['id'] == oid_u for o in js('/api/obrolan', kue=ki)[1]['obrolan'])
r['chat uji tak muncul di pratinjau'] = not any(o['id'] == oid_u for o in js('/api/obrolan', kue=kp)[1]['obrolan'])
# menyambung ke obrolan asli Ibu lewat pratinjau tidak boleh menulis ke obrolan itu
n0 = len(js('/api/obrolan/' + oid_ibu, kue=ki)[1]['pesan'])
st, t, oid_baru = chat(kp, 'sambung', obrolan=oid_ibu)
r['pratinjau tak menulis ke obrolan asli Ibu'] = st == 200 and oid_baru != oid_ibu and len(js('/api/obrolan/' + oid_ibu, kue=ki)[1]['pesan']) == n0

# --- pratinjau teman
st, d, ck = js('/api/pratinjau', 'POST', {'untuk': ida}, own); pt = ck[0]
kt = own + '; ' + pt
st, d, _ = js('/api/sesi', kue=kt); r['sesi pratinjau teman'] = d.get('teman') is True and d.get('pratinjau') == 'Budi' and d.get('setuju') is True
r['pratinjau teman melihat riwayat asli'] = any(o['id'] == oid for o in js('/api/obrolan', kue=kt)[1]['obrolan'])
r['pratinjau teman tak membuka data pemilik'] = js('/api/memori', kue=kt)[0] == 403
r['pratinjau teman: profil tak bisa diubah'] = js('/api/profil', 'POST', {'panggilan': 'Diubah'}, kt)[0] == 403
r['pratinjau teman: hapus obrolan dilarang'] = js('/api/obrolan/' + oid, 'DELETE', kue=kt)[0] == 403
r['pratinjau teman: tak bisa lewati privasi (setuju diblok)'] = js('/api/teman/setuju', 'POST', {}, kt)[0] == 403
st, t, oid_ut = chat(kt, 'halo uji teman'); r['pratinjau teman: chat uji jalan'] = st == 200 and 'TEMAN nama=Budi' in t
r['chat uji teman tak masuk riwayat Budi'] = not any(o['id'] == oid_ut for o in js('/api/obrolan', kue=ka)[1]['obrolan'])
st, t, _ = chat(kt, 'kena-429'); r['detail galat tampil untuk pemilik di pratinjau'] = st == 200 and 'Detail untuk pemilik' in t and 'RESOURCE_EXHAUSTED' in t
st, t, _ = chat(ka, 'kena-429'); r['detail galat TIDAK tampil untuk teman asli'] = st == 200 and 'Jatah gratis AI' in t and 'Detail untuk pemilik' not in t and 'RESOURCE_EXHAUSTED' not in t
st, t, _ = chat(kt, 'kena-429-cari ya'); r['429 saat pencarian: coba lagi tanpa pencarian'] = st == 200 and 'cari=False' in t and 'Jatah gratis' not in t

# --- pratinjau pasangan
st, d, ck, h = minta('/api/pratinjau', 'POST', {'untuk': 'pasangan'}, own); pp = ck[0] if ck else None
r['mulai pratinjau pasangan: cookie pratinjau (bukan sesi pasangan)'] = st == 200 and pp and pp.startswith('lifi_pratinjau=')
r['cookie pratinjau pasangan: Max-Age 2 jam'] = any('Max-Age=7200' in c for c in (h.get_all('set-cookie') or []))
kpp = own + '; ' + pp
st, d, _ = js('/api/sesi', kue=kpp); r['sesi pratinjau pasangan'] = d.get('pasangan') is True and d.get('pratinjau') == 'kekasih bos' and d.get('setuju') is True
r['pratinjau pasangan melihat riwayat asli'] = any(o['id'] == oid_p for o in js('/api/obrolan', kue=kpp)[1]['obrolan'])
st, t, oid_up = chat(kpp, 'halo uji pasangan'); r['pratinjau pasangan: chat uji jalan'] = st == 200 and oid_up and oid_up != oid_p and 'PASANGAN' in (t or '')
r['chat uji pasangan tak muncul di riwayat asli'] = not any(o['id'] == oid_up for o in js('/api/obrolan', kue=kpas)[1]['obrolan'])
r['chat uji pasangan tak muncul di pratinjau'] = not any(o['id'] == oid_up for o in js('/api/obrolan', kue=kpp)[1]['obrolan'])
n0p = len(js('/api/obrolan/' + oid_p, kue=kpas)[1]['pesan'])
st, t, oid_baru_p = chat(kpp, 'sambung', obrolan=oid_p)
r['pratinjau tak menulis ke obrolan asli pasangan'] = st == 200 and oid_baru_p != oid_p and len(js('/api/obrolan/' + oid_p, kue=kpas)[1]['pesan']) == n0p
# galat 429 di pratinjau pasangan: sama ramahnya dengan akun asli (tanpa detail pemilik — diputuskan begitu, tidak seperti teman)
st, t, _ = chat(kpp, 'kena-429'); r['galat 429 pratinjau pasangan tanpa detail pemilik'] = st == 200 and 'Detail untuk pemilik' not in (t or '') and 'RESOURCE_EXHAUSTED' not in (t or '') and 'tidak bisa dihubungi' in (t or '')
st, t, _ = chat(kpas, 'kena-429'); r['galat 429 pasangan asli tanpa detail'] = st == 200 and 'Detail untuk pemilik' not in (t or '')
# chat uji jalan walau pasangan asli belum setuju privasi (pengecualian uji, pola teman)
d1("UPDATE akun_pasangan SET setuju_privasi = 0")
st, t, oid_up2 = chat(kpp, 'halo uji sebelum setuju'); r['chat uji pasangan sebelum setuju tetap jalan'] = st == 200 and oid_up2
r['pratinjau pasangan: setuju diblok, privasi DB tetap 0'] = js('/api/pasangan/setuju', 'POST', {}, kpp)[0] == 403 and '"n": 0' in d1("SELECT setuju_privasi AS n FROM akun_pasangan")
r['pratinjau pasangan: kelola akun diblok'] = js('/api/akun-pasangan', 'POST', {'nama': 'X', 'sandi': 'sandi-baru-123'}, kpp)[0] == 403 and js('/api/akun-pasangan/' + idp, 'PATCH', {'sandi': 'sandi-baru-123'}, kpp)[0] == 403 and js('/api/akun-pasangan/' + idp, 'DELETE', kue=kpp)[0] == 403
r['pratinjau pasangan: setuju Ibu/teman diblok'] = js('/api/ibu/setuju', 'POST', {}, kpp)[0] == 403 and js('/api/teman/setuju', 'POST', {}, kpp)[0] == 403
r['pratinjau pasangan: profil & pengaturan & passkey diblok'] = js('/api/profil', 'POST', {'panggilan': 'Diubah'}, kpp)[0] == 403 and js('/api/pengaturan', 'PUT', {'model': 'haiku'}, kpp)[0] == 403 and js('/api/passkey/daftar/mulai', 'POST', {}, kpp)[0] == 403
st, dd, _ = js('/api/pasangan', kue=kpp); r['pratinjau pasangan: dasbor terkunci'] = st == 200 and dd.get('uang') == {'terkunci': True, 'pesan': 'maaf yaa, hanya bos yang bisa membuka'} and dd.get('saldo') == {'terkunci': True, 'pesan': 'maaf yaa, hanya bos yang bisa membuka'} and dd.get('tagihan') == [] and '412500' not in json.dumps(dd) and 'Bank BRI' not in json.dumps(dd)
r['pratinjau pasangan: dasbor lain ditolak'] = js('/api/ibu', kue=kpp)[0] == 403 and js('/api/ibu-pasangan', kue=kpp)[0] == 403
st, dd, _ = js('/api/rumah-tamu', kue=kpp); r['pratinjau pasangan: rumah tamu 200 tanpa bocor'] = st == 200 and set(dd.keys()) == {'diperbarui', 'jam_tenang', 'blok_saat_ini', 'blok_berikutnya'} and '412500' not in json.dumps(dd)
r['pratinjau pasangan: rute pemilik ditolak'] = all(js(p, kue=kpp)[0] == 403 for p in ('/api/dasbor', '/api/memori', '/api/agent', '/api/agent/ringkas'))
d1("UPDATE akun_pasangan SET setuju_privasi = 1")
# POST pratinjau saat pratinjau sudah aktif menimpa cookie (perilaku lama, dikunci di sini)
st, d, ck = js('/api/pratinjau', 'POST', {'untuk': 'ibu_pasangan'}, kpp); pip = ck[0] if ck else None
r['POST pratinjau saat aktif menimpa ke ibu pasangan'] = st == 200 and pip and js('/api/sesi', kue=own + '; ' + pip)[1].get('pratinjau') == 'Ibu Dinda'

# --- pratinjau ibu pasangan
kpip = own + '; ' + pip
st, d, _ = js('/api/sesi', kue=kpip); r['sesi pratinjau ibu pasangan'] = d.get('ibu_pasangan') is True and d.get('pratinjau') == 'Ibu Dinda' and d.get('setuju') is True
r['cookie pratinjau ibu pasangan bukan sesi asli'] = pip.startswith('lifi_pratinjau=')
r['pratinjau ibu pasangan melihat riwayat asli'] = any(o['id'] == oid_ip for o in js('/api/obrolan', kue=kpip)[1]['obrolan'])
st, t, oid_uip = chat(kpip, 'halo uji ibu pasangan'); r['pratinjau ibu pasangan: chat uji jalan'] = st == 200 and oid_uip and oid_uip != oid_ip and 'IBU-PASANGAN' in (t or '')
r['chat uji ibu pasangan tak muncul di riwayat asli'] = not any(o['id'] == oid_uip for o in js('/api/obrolan', kue=kip)[1]['obrolan'])
r['chat uji ibu pasangan tak muncul di pratinjau'] = not any(o['id'] == oid_uip for o in js('/api/obrolan', kue=kpip)[1]['obrolan'])
n0ip = len(js('/api/obrolan/' + oid_ip, kue=kip)[1]['pesan'])
st, t, oid_baru_ip = chat(kpip, 'sambung', obrolan=oid_ip)
r['pratinjau tak menulis ke obrolan asli ibu pasangan'] = st == 200 and oid_baru_ip != oid_ip and len(js('/api/obrolan/' + oid_ip, kue=kip)[1]['pesan']) == n0ip
st, t, _ = chat(kpip, 'kena-429'); r['galat 429 pratinjau ibu pasangan tanpa detail pemilik'] = st == 200 and 'Detail untuk pemilik' not in (t or '') and 'tidak bisa dihubungi' in (t or '')
d1("UPDATE akun_ibu_pasangan SET setuju_privasi = 0")
st, t, oid_uip2 = chat(kpip, 'halo uji sebelum setuju'); r['chat uji ibu pasangan sebelum setuju tetap jalan'] = st == 200 and oid_uip2
r['pratinjau ibu pasangan: setuju diblok'] = js('/api/ibu-pasangan/setuju', 'POST', {}, kpip)[0] == 403
r['pratinjau ibu pasangan: kelola akun diblok'] = js('/api/akun-ibu-pasangan', 'POST', {'nama': 'X', 'sandi': 'sandi-baru-123'}, kpip)[0] == 403 and js('/api/akun-ibu-pasangan/' + idip, 'PATCH', {'sandi': 'sandi-baru-123'}, kpip)[0] == 403 and js('/api/akun-ibu-pasangan/' + idip, 'DELETE', kue=kpip)[0] == 403
st, dd, _ = js('/api/ibu-pasangan', kue=kpip); r['pratinjau ibu pasangan: dasbor terkunci'] = st == 200 and dd.get('uang') == {'terkunci': True, 'pesan': 'maaf yaa, hanya bos yang bisa membuka'} and dd.get('tagihan') == [] and '412500' not in json.dumps(dd)
r['pratinjau ibu pasangan: dasbor pasangan ditolak'] = js('/api/pasangan', kue=kpip)[0] == 403
st, dd, _ = js('/api/rumah-tamu', kue=kpip); r['pratinjau ibu pasangan: rumah tamu 200'] = st == 200 and set(dd.keys()) == {'diperbarui', 'jam_tenang', 'blok_saat_ini', 'blok_berikutnya'}
r['pratinjau ibu pasangan: rute pemilik ditolak'] = all(js(p, kue=kpip)[0] == 403 for p in ('/api/dasbor', '/api/memori', '/api/agent', '/api/agent/ringkas'))
d1("UPDATE akun_ibu_pasangan SET setuju_privasi = 1")
# cookie pratinjau pasangan tanpa sesi pemilik / dengan sesi pasangan asli tidak berlaku
r['cookie pratinjau pasangan tanpa sesi pemilik tidak berlaku'] = js('/api/sesi', kue=pp)[1].get('masuk') is False
r['pasangan asli tak bisa memakai cookie pratinjau'] = not js('/api/sesi', kue=kpas + '; ' + pp)[1].get('pratinjau')

# --- uji teman dibuang saat kembali; riwayat asli utuh
st, d, ck = js('/api/pratinjau', 'DELETE', kue=kt)
r['kembali: cookie pratinjau dihapus'] = st == 200 and any(c.startswith('lifi_pratinjau=') and c == 'lifi_pratinjau=' for c in ck)
sisa = d1("SELECT COUNT(*) AS n FROM obrolan WHERE peran = 'uji'")
r['kembali: obrolan uji dibuang'] = '"n": 0' in sisa
sisa = d1("SELECT COUNT(*) AS n FROM pesan WHERE obrolan_id NOT IN (SELECT id FROM obrolan)")
r['kembali: pesan yatim tidak tersisa'] = '"n": 0' in sisa
st, d, _ = js('/api/sesi', kue=own); r['setelah kembali: sesi pemilik biasa'] = d.get('masuk') and not d.get('ibu') and not d.get('teman') and not d.get('pratinjau')
r['riwayat asli Ibu utuh'] = len(js('/api/obrolan/' + oid_ibu, kue=ki)[1]['pesan']) == n0
r['riwayat asli Budi utuh'] = any(o['id'] == oid for o in js('/api/obrolan', kue=ka)[1]['obrolan'])
r['riwayat asli pasangan utuh'] = len(js('/api/obrolan/' + oid_p, kue=kpas)[1]['pesan']) == n0p
r['riwayat asli ibu pasangan utuh'] = len(js('/api/obrolan/' + oid_ip, kue=kip)[1]['pesan']) == n0ip

# --- cookie pratinjau palsu / tanpa sesi pemilik
r['cookie pratinjau tanpa sesi pemilik tidak berlaku'] = js('/api/sesi', kue=pi)[1].get('masuk') is False
rusak = pi[:-3] + 'xyz'
st, d, _ = js('/api/sesi', kue=own + '; ' + rusak); r['cookie pratinjau dipalsukan diabaikan'] = d.get('masuk') and not d.get('ibu') and not d.get('pratinjau')
r['Ibu tak bisa memakai cookie pratinjau'] = not js('/api/sesi', kue=ki + '; ' + pi)[1].get('pratinjau')

# --- persetujuan ulang teman (migrasi 0020 mengatur ulang; di sini lewat pengaturan akun)
r['teman baru wajib setuju'] = js('/api/sesi', kue=js('/api/masuk', 'POST', {'sandi': 'sandi-teman-111'})[2][0])[1].get('setuju') is True  # sudah setuju di uji ini
d1("UPDATE akun_teman SET setuju_privasi = 0")
r['setelah reset, teman diminta setuju lagi'] = js('/api/sesi', kue=ka)[1].get('setuju') is False
r['chat ditolak sebelum setuju ulang'] = chat(ka, 'halo')[0] == 403

for t in js('/api/akun-teman', kue=own)[1]['akun']: js('/api/akun-teman/' + t['id'], 'DELETE', kue=own)
for t in js('/api/akun-pasangan', kue=own)[1]['akun']: js('/api/akun-pasangan/' + t['id'], 'DELETE', kue=own)
for t in js('/api/akun-ibu-pasangan', kue=own)[1]['akun']: js('/api/akun-ibu-pasangan/' + t['id'], 'DELETE', kue=own)
gagal = [k for k, v in r.items() if not v]
for k, v in r.items(): print('OK ' if v else 'GAGAL', k)
print('SEMUA OK' if not gagal else 'GAGAL:', len(r), 'pemeriksaan', gagal if gagal else '')
