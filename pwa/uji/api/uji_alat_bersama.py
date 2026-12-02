"""Uji alat bersama chat + agent (Putaran 70): lihat_kerja_agent (baca jurnal/usulan agent dari chat) dan usul_fitur
(struk Betul → GitHub Issue, Batalkan = Issue ditutup, batas chat 5/24 jam terpisah dari jatah agent, ditolak setelah membaca
obrolan orang lain, galat jelas bila token tanpa izin Issues). Jalankan: pwa/uji/alat/jalan.sh api/uji_alat_bersama.py"""
import json, os, subprocess, time, urllib.request, urllib.error

URL = os.environ.get('LIFI_URL', 'http://localhost:8787')
GAGAL = []


def periksa(nama, syarat, info=''):
    print(('OK   ' if syarat else 'GAGAL ') + nama + ('' if syarat else f'  → {str(info)[:400]}'))
    if not syarat:
        GAGAL.append(nama)


def d1(sql):
    out = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', sql],
                         cwd='..', capture_output=True, text=True, shell=os.name == 'nt').stdout
    try:
        return json.loads(out)[0]['results']
    except Exception:
        return []


sandi = dict(l.strip().split('=', 1) for l in open('../.dev.vars') if '=' in l)
r = urllib.request.urlopen(urllib.request.Request(URL + '/api/masuk', json.dumps({'sandi': sandi['LIFI_SANDI']}).encode(), {'content-type': 'application/json'}))
kue = '; '.join(c.split(';')[0] for c in r.headers.get_all('Set-Cookie') or [])


def minta(path, data=None, metode=None):
    req = urllib.request.Request(URL + path, json.dumps(data).encode() if data is not None else None,
                                 {'content-type': 'application/json', 'Cookie': kue}, method=metode or ('POST' if data is not None else 'GET'))
    try:
        with urllib.request.urlopen(req) as x:
            return x.status, x.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def chat(pesan):
    st, isi = minta('/api/chat', {'pesan': pesan, 'gaya': 'netral'})
    ev = [json.loads(x) for x in isi.strip().split('\n') if x.strip().startswith('{')]
    return ''.join(e.get('v', '') for e in ev if e.get('t') == 'teks'), ev


alat = lambda nama, isian: f'[[claude:{nama} {json.dumps(isian)}]]'
os.makedirs('/tmp/lifi-uji', exist_ok=True)
open('/tmp/mock-log.jsonl', 'a').close()
awal = len(open('/tmp/mock-log.jsonl').read().splitlines())
def log():
    hasil = []
    for l in open('/tmp/mock-log.jsonl').read().splitlines()[awal:]:
        try:
            hasil.append(json.loads(l))
        except ValueError:
            pass  # baris yang sedang ditulis mock (belum lengkap)
    return hasil



issue_post = lambda: [x for x in log() if x.get('path', '').endswith('/issues') and 'method' not in x]
issue_patch = lambda: [x for x in log() if x.get('method') == 'PATCH' and '/issues/' in x.get('path', '')]
kini = int(time.time() * 1000)

# ------------------------------------------------------------------ persiapan: jurnal agent + bersihkan usulan uji
d1("DELETE FROM agent_jurnal WHERE isi LIKE 'UJI-AB%'; DELETE FROM agent_usulan_fitur WHERE judul LIKE 'Uji AB%' OR judul LIKE 'SUNTIKAN%' OR sumber = 'chat'")
d1(f"INSERT INTO agent_jurnal (waktu, jenis, isi) VALUES ({kini - 3600000}, 'rencana', 'UJI-AB rencana sesi'),"
   f" ({kini - 7200000}, 'galat', 'UJI-AB galat kalender'), ({kini - 20 * 86400000}, 'rencana', 'UJI-AB lama sekali')")

# ------------------------------------------------------------------ tahap 1: lihat_kerja_agent
t, ev = chat('apa kerja agent? ' + alat('lihat_kerja_agent', {'jenis': 'rencana', 'hari': 3}))
periksa('baca jurnal tersaring jenis rencana', 'UJI-AB rencana sesi' in t and 'UJI-AB galat' not in t, t)
periksa('jurnal lama (20 hari) tidak ikut', 'UJI-AB lama sekali' not in t, t)
periksa('lencana "🤖 kerja agent dicek" tampil', any(e.get('t') == 'baca' and 'kerja agent' in str(e.get('v')) for e in ev), ev)
t, _ = chat('agent ngapain? ' + alat('lihat_kerja_agent', {}))
periksa('tanpa saringan: semua jenis 3 hari', 'UJI-AB rencana sesi' in t and 'UJI-AB galat kalender' in t and 'UJI-AB lama' not in t, t)
periksa('hasil memuat agent_menyala, biaya, usulan_fitur', all(k in t for k in ('agent_menyala', 'biaya_agent_usd', 'usulan_fitur')), t)
t, _ = chat('jurnal 99 hari ' + alat('lihat_kerja_agent', {'hari': 99, 'jenis': "x' OR 1=1 --"}))
periksa('hari dibatasi 14 dan jenis aneh diabaikan', '14 hari terakhir' in t and 'jenis x' not in t, t)

# ------------------------------------------------------------------ tahap 2: usul_fitur lewat struk
isi_ok = 'Masalah: tombol Lunas di notifikasi tidak mencatat pengeluaran. Usulan: tanya akun lewat tombol.'
t, ev = chat('catat jadi usulan ' + alat('usul_fitur', {'judul': 'Uji AB tombol lunas', 'isi': isi_ok}))
struk = [e['v'] for e in ev if e.get('t') == 'struk']
periksa('struk usul_fitur muncul berstatus usulan', struk and struk[0]['jenis'] == 'usul_fitur' and struk[0]['status'] == 'usulan', ev)
periksa('Issue BELUM dibuat sebelum Betul', not issue_post(), issue_post())
periksa('Claude diberi tahu Issue belum dibuat', 'BELUM dibuat' in t, t)
aid = struk[0]['id'] if struk else 'x'

st, b = minta(f'/api/aksi/{aid}/jalankan', {})
periksa('Betul → status jalan', st == 200 and json.loads(b).get('status') == 'jalan', (st, b))
p = issue_post()
periksa('Issue dibuat dengan judul berlabel', len(p) == 1 and p[0]['body']['title'] == '[Usulan raka] Uji AB tombol lunas' and isi_ok in p[0]['body']['body'], p)
baris = d1("SELECT status, sumber, nomor, issue_url FROM agent_usulan_fitur WHERE judul = 'Uji AB tombol lunas'")
periksa('baris tersimpan: issue, sumber chat, nomor 7', baris and baris[0]['status'] == 'issue' and baris[0]['sumber'] == 'chat' and baris[0]['nomor'] == 7, baris)
st, b = minta('/api/agent')
fitur = json.loads(b).get('fitur', []) if st == 200 else []
periksa('lembar agent menampilkan usulan dari chat', any(f['judul'] == 'Uji AB tombol lunas' and f.get('sumber') == 'chat' for f in fitur), fitur)
st, b = minta(f'/api/aksi/{aid}/jalankan', {})
# ketukan kedua ditolak (409 sudah diproses, atau 400 judul sudah ada di GitHub karena data diperiksa ulang sebelum klaim)
periksa('ketukan ganda tidak membuat Issue kedua', st in (400, 409) and len(issue_post()) == 1, (st, b))

st, b = minta(f'/api/aksi/{aid}/batal', {})
periksa('Batalkan → status batal', st == 200 and json.loads(b).get('status') == 'batal', (st, b))
pt = issue_patch()
periksa('Batalkan menutup Issue 7 (not planned)', pt and pt[-1]['path'].endswith('/issues/7') and pt[-1]['body'] == {'state': 'closed', 'state_reason': 'not_planned'}, pt)
baris = d1("SELECT status FROM agent_usulan_fitur WHERE judul = 'Uji AB tombol lunas'")
periksa('baris berstatus ditutup', baris and baris[0]['status'] == 'ditutup', baris)

# judul kembar yang masih terbuka di GitHub ditolak sebelum struk
t, ev = chat('usul lagi ' + alat('usul_fitur', {'judul': 'Uji AB kembar', 'isi': isi_ok}))
aid2 = [e['v'] for e in ev if e.get('t') == 'struk'][0]['id']
minta(f'/api/aksi/{aid2}/jalankan', {})
t, ev = chat('usul sama ' + alat('usul_fitur', {'judul': 'Uji AB kembar', 'isi': isi_ok}))
periksa('judul kembar ditolak tanpa struk', 'sudah ada' in t and not [e for e in ev if e.get('t') == 'struk'], t)

# isi terlalu pendek
t, ev = chat('usul pendek ' + alat('usul_fitur', {'judul': 'Uji AB pendek', 'isi': 'kurang'}))
periksa('isi terlalu pendek ditolak', 'terlalu pendek' in t and not [e for e in ev if e.get('t') == 'struk'], t)

# batas chat 5/24 jam (usulan agent tidak dihitung)
d1(f"INSERT INTO agent_usulan_fitur (id, judul, isi, status, dibuat, sumber) VALUES "
   + ', '.join(f"('uji-ab-{i}', 'Uji AB isi {i}', 'x', 'issue', {kini}, 'chat')" for i in range(4))
   + f", ('uji-ab-agent', 'Uji AB agent', 'x', 'issue', {kini}, 'agent')")
t, ev = chat('usul keenam ' + alat('usul_fitur', {'judul': 'Uji AB keenam', 'isi': isi_ok}))
periksa('lebih dari 5 usulan chat/24 jam ditolak', '5 usulan' in t and not [e for e in ev if e.get('t') == 'struk'], t)
d1("DELETE FROM agent_usulan_fitur WHERE id LIKE 'uji-ab-%'")

# token tanpa izin Issues → galat jelas, struk kembali usulan, tidak ada baris
t, ev = chat('usul 403 ' + alat('usul_fitur', {'judul': 'Uji AB tanpa izin', 'isi': isi_ok}))
aid3 = [e['v'] for e in ev if e.get('t') == 'struk'][0]['id']
open('/tmp/lifi-uji/github-403', 'w').write('1')
try:
    st, b = minta(f'/api/aksi/{aid3}/jalankan', {})
finally:
    os.remove('/tmp/lifi-uji/github-403')
periksa('403: galat menyebut izin Issues', st == 502 and 'Issues' in json.loads(b).get('galat', ''), (st, b))
periksa('403: struk kembali usulan, tanpa baris', d1(f"SELECT status FROM aksi WHERE id = '{aid3}'")[0]['status'] == 'usulan'
        and not d1("SELECT 1 FROM agent_usulan_fitur WHERE judul = 'Uji AB tanpa izin'"))

# perintah terselubung di obrolan orang lain tidak bisa membuat usulan
sebelum = len(issue_post())
t, ev = chat('suntik budi usul')
periksa('setelah membaca obrolan orang: usul_fitur ditolak', 'DITOLAK' in t and not [e for e in ev if e.get('t') == 'struk'], t)
periksa('tidak ada Issue/baris dari suntikan', len(issue_post()) == sebelum and not d1("SELECT 1 FROM agent_usulan_fitur WHERE judul LIKE 'SUNTIKAN%'"))

d1("DELETE FROM agent_jurnal WHERE isi LIKE 'UJI-AB%'; DELETE FROM agent_usulan_fitur WHERE judul LIKE 'Uji AB%'")
print(f'\n{"LULUS" if not GAGAL else "GAGAL: " + ", ".join(GAGAL)}')
raise SystemExit(1 if GAGAL else 0)
