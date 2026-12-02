# Uji Tahap 4c (wrangler 8787 --test-scheduled + mock.py + mockpush.py): pengingat jadwal teman, ajakan pemilik <-> teman, notifikasi push.
import json, subprocess, urllib.request, urllib.error, datetime, time
B = 'http://localhost:8787'
LOG = '/tmp/lifi-uji/push-log.jsonl'
r = {}
def minta(path, metode='GET', body=None, kue=None):
    req = urllib.request.Request(B + path, method=metode, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'content-type': 'application/json', **({'cookie': kue} if kue else {})})
    try: res = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e: res = e
    isi = res.read().decode()
    return res.status, isi, [c.split(';')[0] for c in (res.headers.get_all('set-cookie') or [])], res.headers
def js(path, metode='GET', body=None, kue=None):
    st, isi, ck, h = minta(path, metode, body, kue)
    try: return st, json.loads(isi), ck
    except Exception: return st, isi, ck
def chat(kue, pesan, obrolan=None):
    st, isi, ck, h = minta('/api/chat', 'POST', {'pesan': pesan, 'gaya': 'netral', **({'obrolan_id': obrolan} if obrolan else {})}, kue)
    if st != 200: return st, '', []
    ev = [json.loads(x) for x in isi.strip().split('\n') if x.strip()]
    return st, ''.join(e['v'] for e in ev if e['t'] == 'teks'), ev
def d1(sql):
    return subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--json', '--command', sql], capture_output=True, text=True, cwd='..').stdout
def push_ke(akhiran):
    try: baris = [json.loads(x) for x in open(LOG) if x.strip()]
    except FileNotFoundError: baris = []
    return [json.loads(b['payload']) for b in baris if b.get('path') == '/push/' + akhiran and 'payload' in b]
sub = json.load(open('/tmp/lifi-uji/push-sub.json'))
langgan = lambda kue, akhiran: js('/api/push/langganan', 'POST', {'endpoint': f'http://127.0.0.1:8791/push/{akhiran}', 'keys': sub['keys']}, kue)
WIB = datetime.timezone(datetime.timedelta(hours=7))
def wib(menit):  # waktu WIB dari sekarang + menit, format "YYYY-MM-DD HH:mm"
    return (datetime.datetime.now(WIB) + datetime.timedelta(minutes=menit)).strftime('%Y-%m-%d %H:%M')
besok = (datetime.datetime.now(WIB) + datetime.timedelta(days=1)).strftime('%Y-%m-%d')
open(LOG, 'w').close()

st, d, ck = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'}); own = ck[0]
for t in js('/api/akun-teman', kue=own)[1]['akun']: js('/api/akun-teman/' + t['id'], 'DELETE', kue=own)
d1('DELETE FROM ajakan')
ida = js('/api/akun-teman', 'POST', {'nama': 'Budi', 'sandi': 'sandi-teman-111'}, own)[1]['id']
idb = js('/api/akun-teman', 'POST', {'nama': 'Sari', 'sandi': 'sandi-teman-222'}, own)[1]['id']
ka = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-111'})[2][0]; js('/api/teman/setuju', 'POST', {}, ka)
kb = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-222'})[2][0]; js('/api/teman/setuju', 'POST', {}, kb)

# --- langganan push per akun
r['teman bisa berlangganan push'] = langgan(ka, 'budi')[0] == 200
r['teman lain berlangganan'] = langgan(kb, 'sari')[0] == 200
r['pemilik berlangganan'] = langgan(own, 'pemilik')[0] == 200
r['teman bisa kirim tes push ke HP sendiri'] = js('/api/push/tes', 'POST', {}, ka)[0] in (200, 429)
r['langganan tercatat dengan peran teman'] = f'teman:{ida}' in d1("SELECT peran FROM langganan_push WHERE endpoint LIKE '%/push/budi'")

# --- pengingat
J = '/api/jadwal-saya'
r['pengingat bawaan 30'] = js(J, kue=ka)[1].get('pengingat') == 30
r['pengingat tak sah ditolak'] = js(J, 'PUT', {'pengingat': 15}, ka)[0] == 400
r['pengingat diganti 60'] = js(J, 'PUT', {'pengingat': 60}, ka)[1].get('pengingat') == 60 and js(J, kue=ka)[1]['pengingat'] == 60
js(J, 'PUT', {'pengingat': 30}, ka)
js(J, 'POST', {'judul': 'Kuliah dekat', 'mulai': wib(20)}, ka)           # dalam 30 menit -> diingatkan
js(J, 'POST', {'judul': 'Kuliah jauh', 'mulai': wib(120)}, ka)           # belum
js(J, 'POST', {'judul': 'Rapat Sari', 'mulai': wib(20)}, kb); js(J, 'PUT', {'pengingat': 0}, kb)  # Sari mematikan pengingat
minta('/cdn-cgi/handler/scheduled?cron=*+*+*+*+*'); time.sleep(3)
pb = [p for p in push_ke('budi') if 'Kuliah' in p.get('judul', '')]
r['cron: pengingat jadwal dekat terkirim ke HP Budi'] = len(pb) == 1 and pb[0]['judul'] == 'Kuliah dekat' and 'menit lagi' in pb[0]['pesan']
r['cron: jadwal jauh belum diingatkan'] = not any(p['judul'] == 'Kuliah jauh' for p in push_ke('budi'))
r['cron: pengingat mati = tidak dikirim'] = not any('Rapat Sari' in p.get('judul', '') for p in push_ke('sari'))
r['pengingat tidak bocor ke HP lain'] = not any('Kuliah' in p.get('judul', '') for p in push_ke('sari') + push_ke('pemilik'))
minta('/cdn-cgi/handler/scheduled?cron=*+*+*+*+*'); time.sleep(3)
r['cron: tidak dikirim dua kali'] = len([p for p in push_ke('budi') if p['judul'] == 'Kuliah dekat']) == 1
idj = [x['id'] for x in js(J, kue=ka)[1]['jadwal'] if x['judul'] == 'Kuliah dekat'][0]
js(f'{J}/{idj}', 'PATCH', {'mulai': wib(25)}, ka); minta('/cdn-cgi/handler/scheduled?cron=*+*+*+*+*'); time.sleep(3)
r['jam diubah: diingatkan lagi'] = len([p for p in push_ke('budi') if p['judul'] == 'Kuliah dekat']) == 2

# --- teman -> pemilik
A = '/api/ajakan'
r['ajakan tanpa jam ditolak'] = js(A, 'POST', {'judul': 'Nongkrong'}, ka)[0] == 400
r['ajakan waktu lewat ditolak'] = js(A, 'POST', {'judul': 'x', 'mulai': wib(-60)}, ka)[0] == 400
st, d, _ = js(A, 'POST', {'judul': 'Nongkrong Klotok', 'mulai': besok + ' 19:00', 'tempat': 'Kopi Klotok', 'catatan': 'bawa laptop'}, ka)
r['teman ajak pemilik: 201'] = st == 201
pp = push_ke('pemilik')
r['pemilik dapat push ajakan berisi rincian + 2 tombol'] = any('Budi ngajak kamu: Nongkrong Klotok' in p['judul'] and '19.00' in p['pesan'] and 'Kopi Klotok' in p['pesan'] and len(p.get('tombol', [])) == 2 for p in pp)
st, nt, _ = js('/api/notif', kue=own)
na = [n for n in nt['daftar'] if 'Nongkrong Klotok' in n['judul']][0]
r['notif pemilik di kotak notifikasi, tombol Terima/Tolak'] = [t['label'] for t in na['tombol']] == ['✅ Terima', '❌ Tolak']
r['teman: ajakan keluar menunggu'] = js(A, kue=ka)[1]['keluar'][0]['status'] == 'menunggu'
r['Sari tidak melihat ajakan Budi'] = js(A, kue=kb)[1] == {'masuk': [], 'keluar': []}
# pemilik menolak lewat tombol notifikasi
st, d, _ = js(f"/api/notif/{na['id']}/tombol/1", 'POST', {}, own)
r['tombol Tolak: berhasil'] = st == 200 and 'ditolak' in d.get('pesan', '')
r['Budi dikabari ditolak'] = any('Raka menolak ajakanmu' in p['judul'] for p in push_ke('budi'))
r['status keluar Budi: tolak'] = js(A, kue=ka)[1]['keluar'][0]['status'] == 'tolak'
r['tombol Terima setelah ditolak: ditolak'] = (lambda x: x[0] != 200 and 'sudah dijawab' in x[1].get('galat', ''))(js(f"/api/notif/{na['id']}/tombol/0", 'POST', {}, own))
# pemilik menerima lewat chat (Google lokal: berhasil atau ditolak bersih)
js(A, 'POST', {'judul': 'Futsal', 'mulai': besok + ' 16:00'}, ka)
st, t, ev = chat(own, '[[claude:lihat_ajakan {}]]')
masuk = json.loads(t.split('AJAKAN:', 1)[1])['masuk']
r['pemilik: lihat_ajakan memuat ajakan Futsal (kutipan)'] = any(m['judul'] == 'Futsal' and m['dari'] == 'Budi' for m in masuk) and 'KUTIPAN' in t
idf = [m['id'] for m in masuk if m['judul'] == 'Futsal'][0]
st, t, ev = chat(own, f'[[claude:jawab_ajakan {{"id":"{idf}","terima":true}}]]')
status_f = js(A, kue=ka)[1]['keluar'][0]['status']
r['pemilik terima: masuk Google Kalender, atau gagal bersih tanpa mengubah status'] = ('BERHASIL' in t and status_f == 'terima') or ('Google Kalender' in t and status_f == 'menunggu')
st, t, ev = chat(own, f'[[claude:jawab_ajakan {{"id":"{idf}","terima":false,"catatan":"Minggu aja"}}]]')
r['pemilik tolak dengan catatan lewat chat'] = 'BERHASIL' in t and any('Minggu aja' in p['pesan'] for p in push_ke('budi')) if status_f == 'menunggu' else 'GAGAL' in t
# batas 5 per 24 jam
for i in range(5): js(A, 'POST', {'judul': f'isi {i}', 'mulai': besok + ' 20:00'}, ka)
st, d, _ = js(A, 'POST', {'judul': 'kelebihan', 'mulai': besok + ' 21:00'}, ka)
r['batas 5 ajakan per 24 jam'] = st == 400 and '5' in d.get('galat', '')
# lewat chat Gemini
st, t, ev = chat(kb, f'[[alat:ajak_raka {{"judul":"Nonton","mulai":"{besok} 18:30"}}]]')
r['teman ajak lewat chat: kartu + TERKIRIM'] = 'TERKIRIM' in t and any(e['t'] == 'ajakan' and e['v']['aksi'] == 'kirim' for e in ev)
st, t, ev = chat(kb, '[[alat:ajak_raka {"judul":"Nonton"}]]')
r['chat tanpa jam: GAGAL, tak terkirim'] = 'GAGAL' in t and not any(e['t'] == 'ajakan' for e in ev)

# --- pemilik -> teman (struk)
st, t, ev = chat(own, f'[[claude:ajak_teman {{"siapa":["Budi","Sari"],"judul":"Makan bakso","tanggal":"{besok}","jam_mulai":"12:00","tempat":"Bakso Pak Min"}}]]')
struk = [e['v'] for e in ev if e['t'] == 'struk']
r['ajak_teman: struk usulan, belum terkirim'] = struk and struk[0]['jenis'] == 'ajak_teman' and struk[0]['status'] == 'usulan' and struk[0]['data']['untuk'] == 'Budi, Sari' and struk[0]['data']['jam_selesai'] == '14:00'
r['belum ada ajakan masuk sebelum Betul'] = js(A, kue=ka)[1]['masuk'] == []
st, d, _ = js(f"/api/aksi/{struk[0]['id']}/jalankan", 'POST', {}, own)
r['Betul: terkirim'] = st == 200
mb, ms = js(A, kue=ka)[1]['masuk'], js(A, kue=kb)[1]['masuk']
r['Budi dan Sari menerima ajakan'] = len(mb) == 1 and len(ms) == 1 and mb[0]['dari'] == 'Raka' and mb[0]['tempat'] == 'Bakso Pak Min'
r['push ajakan ke HP Budi & Sari'] = any('Makan bakso' in p['judul'] for p in push_ke('budi')) and any('Makan bakso' in p['judul'] for p in push_ke('sari'))
st, d, _ = js(f"{A}/{mb[0]['id']}/jawab", 'POST', {'terima': True}, ka)
r['Budi terima: masuk Jadwal saya'] = st == 200 and any(x['judul'] == 'Makan bakso' and 'Bakso Pak Min' in x['catatan'] for x in js(J, kue=ka)[1]['jadwal'])
r['pemilik dikabari Budi menerima'] = any('Budi menerima ajakanmu' in p['judul'] for p in push_ke('pemilik'))
r['Sari tak bisa menjawab ajakan Budi'] = js(f"{A}/{mb[0]['id']}/jawab", 'POST', {'terima': False}, kb)[0] == 404
r['jawab dua kali ditolak'] = js(f"{A}/{mb[0]['id']}/jawab", 'POST', {'terima': False}, ka)[0] == 409
st, d, _ = js(f"{A}/{ms[0]['id']}/jawab", 'POST', {'terima': False, 'catatan': 'lagi pulkam'}, kb)
r['Sari tolak dengan catatan, pemilik dikabari'] = st == 200 and any('Sari menolak' in p['judul'] and 'lagi pulkam' in p['pesan'] for p in push_ke('pemilik'))
# batalkan (≤10 menit) menarik yang belum dijawab
st, t, ev = chat(own, f'[[claude:ajak_teman {{"siapa":"Budi","judul":"Batal ini","tanggal":"{besok}","jam_mulai":"09:00"}}]]')
sid = [e['v']['id'] for e in ev if e['t'] == 'struk'][0]; js(f'/api/aksi/{sid}/jalankan', 'POST', {}, own)
st, d, _ = js(f'/api/aksi/{sid}/batal', 'POST', {}, own)
r['batalkan: ajakan ditarik dari Budi + dikabari'] = st == 200 and not any(m['judul'] == 'Batal ini' for m in js(A, kue=ka)[1]['masuk']) and any('membatalkan ajakan' in p['judul'] for p in push_ke('budi'))
st, t, ev = chat(own, f'[[claude:ajak_teman {{"siapa":"Ibu","judul":"x","tanggal":"{besok}","jam_mulai":"09:00"}}]]')
r['Ibu tidak bisa diajak'] = 'Ibu tidak bisa diajak' in t and not any(e['t'] == 'struk' for e in ev)

# --- pratinjau: hanya baca
kp = own + '; ' + js('/api/pratinjau', 'POST', {'untuk': ida}, own)[2][0]
r['pratinjau: ajakan terbaca'] = js(A, kue=kp)[0] == 200
r['pratinjau: kirim ajakan ditolak'] = js(A, 'POST', {'judul': 'x', 'mulai': besok + ' 10:00'}, kp)[0] == 403
n0 = len(js(A, kue=ka)[1]['keluar'])
st, t, ev = chat(kp, f'[[alat:ajak_raka {{"judul":"Uji","mulai":"{besok} 10:00"}}]]')
r['pratinjau: alat chat tidak mengirim'] = len(js(A, kue=ka)[1]['keluar']) == n0 and 'pratinjau' in t.lower()
js('/api/pratinjau', 'DELETE', kue=kp)

js('/api/akun-teman/' + ida, 'DELETE', kue=own); js('/api/akun-teman/' + idb, 'DELETE', kue=own)
r['hapus akun: ajakan & langganan ikut terhapus'] = '"n": 0' in d1(f"SELECT (SELECT COUNT(*) FROM ajakan WHERE dari LIKE 'teman:%' OR untuk LIKE 'teman:%') + (SELECT COUNT(*) FROM langganan_push WHERE peran LIKE 'teman:%') AS n")
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
