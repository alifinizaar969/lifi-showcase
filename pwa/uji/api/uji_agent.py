"""Uji agent Li-Fi dengan waktu tiruan: rencana sesi, tagih, tombol, sinkron, pengaman biaya, notif bertingkat, akhir pekan.
Butuh wrangler dev (LIFI_UJI=1 di .dev.vars) + uji/alat/mock.py. Jalankan dari folder pwa/uji: python3 api/uji_agent.py."""
import json, os, re, subprocess, time, datetime, urllib.request, http.cookiejar

PERSIST = os.environ.get('LIFI_PERSIST', '/tmp/lifi-agent-state')  # D1 terpisah dari wrangler utama (hindari SQLITE_BUSY)
URL = os.environ.get('LIFI_URL', 'http://localhost:8788')  # wrangler kedua dengan kalender tiruan (lihat 06-pengujian)
GAGAL = []
WIB = datetime.timezone(datetime.timedelta(hours=7))
os.makedirs('/tmp/lifi-uji', exist_ok=True)


def periksa(nama, syarat, info=''):
    print(('OK   ' if syarat else 'GAGAL ') + nama + ('' if syarat else f'  → {info}'))
    if not syarat:
        GAGAL.append(nama)


def sql(perintah):
    out = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--persist-to', PERSIST, '--json', '--command', perintah],
                         cwd='..', capture_output=True, text=True).stdout
    try:
        return json.loads(out)[0]['results']
    except Exception:
        return []


def sesi_http(sandi):
    # cookie sesi bertanda Secure: cookiejar tidak menyimpannya di http lokal, jadi dikirim manual
    r = urllib.request.urlopen(urllib.request.Request(URL + '/api/masuk', json.dumps({'sandi': sandi}).encode(), {'content-type': 'application/json'}))
    kue = '; '.join(c.split(';')[0] for c in r.headers.get_all('Set-Cookie') or [])
    op = urllib.request.build_opener()
    op.addheaders = [('Cookie', kue)]
    return op


def panggil(op, path, data=None, metode=None):
    req = urllib.request.Request(URL + path, json.dumps(data).encode() if data is not None else None,
                                 {'content-type': 'application/json'}, method=metode or ('POST' if data is not None else 'GET'))
    try:
        with op.open(req) as r:
            return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}')


def detak(op, kini, **q):
    extra = ''.join(f'&{k}=1' for k in q)
    return panggil(op, f'/api/agent/detak?kini={int(kini * 1000)}{extra}', {})


def notif(op):
    return panggil(op, '/api/notif')[1]['daftar']


sandi = dict(l.strip().split('=', 1) for l in open('../.dev.vars') if '=' in l)
op = sesi_http(sandi['LIFI_SANDI'])

# bersihkan keadaan agent
sql("DELETE FROM agent_tugas; DELETE FROM agent_sesi; DELETE FROM agent_jurnal; DELETE FROM agent_biaya; DELETE FROM agent_notif; "
    "DELETE FROM notifikasi; DELETE FROM agent_pelajaran; DELETE FROM agent_sinyal; DELETE FROM pengaturan WHERE kunci LIKE 'agent:%'; UPDATE jadwal_lifi SET aktif = 1 WHERE kunci IN ('agent','pengawal_tugas','cek_akhir_pekan')")
for f in ['agent-ai-gagal']:
    if os.path.exists('/tmp/lifi-uji/' + f):
        os.remove('/tmp/lifi-uji/' + f)

besok = (datetime.datetime.now(WIB) + datetime.timedelta(days=1)).date()
kini0 = datetime.datetime.combine(besok, datetime.time(8, 0), WIB).timestamp()
dl = (besok + datetime.timedelta(days=3)).isoformat()
TID = 'a1a1a1a1b2b2c3c3d4d4e5e5e5e5e5e5'
json.dump([{'id': TID, 'nama': 'Laporan Basis Data', 'deadline': dl}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))

# 1. tugas baru -> perkiraan AI 180 menit -> sesi di kalender + notif rencana
st, r = detak(op, kini0)
periksa('detak jalan', st == 200 and r.get('ok'), (st, r))
tg = sql(f"SELECT * FROM agent_tugas WHERE tugas_id = '{TID}'")
periksa('tugas dikawal dengan perkiraan AI', tg and tg[0]['menit_total'] == 180 and 'Baca soal' in tg[0]['langkah'], tg)
ss = sql(f"SELECT * FROM agent_sesi WHERE tugas_id = '{TID}' AND status = 'rencana' ORDER BY mulai")
periksa('sesi dibuat (±180 menit; sisa <45 menit diabaikan)', ss and 180 - 44 <= sum((s['selesai'] - s['mulai']) // 60000 for s in ss) <= 180, ss)
periksa('sesi punya acara kalender', ss and all(s['event_id'] and s['event_id'].startswith('agentev') for s in ss), ss)


def jam_wib(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, WIB)


# jam produktif pemilik (0 = Senin, seperti weekday() Python)
POLA = {0: [('16:00', '17:00'), ('20:00', '22:30')], 1: [('16:00', '17:00'), ('20:00', '22:30')], 2: [('16:00', '18:00')], 3: [('16:00', '17:00')],
        4: [('20:00', '22:30')], 5: [('13:30', '16:00'), ('20:00', '22:30')], 6: [('08:00', '10:00'), ('20:00', '22:30')]}


def di_jam_produktif(s):
    a, b = jam_wib(s['mulai']), jam_wib(s['selesai'])
    return a.date() == b.date() and any(m <= a.strftime('%H:%M') and b.strftime('%H:%M') <= k for m, k in POLA[a.weekday()])


periksa('sesi hanya di jam produktif', all(di_jam_produktif(s) for s in ss), [(jam_wib(s['mulai']), jam_wib(s['selesai'])) for s in ss])
# APS 08:00–09:40 tiap hari (mock) + jeda 15 menit -> tidak boleh ada sesi 07:45–09:55
periksa('sesi tidak menabrak kuliah (APS 08.00–09.40)', all(not (jam_wib(s['mulai']).time() < datetime.time(9, 55) and jam_wib(s['selesai']).time() > datetime.time(7, 45)) for s in ss), [(jam_wib(s['mulai']), jam_wib(s['selesai'])) for s in ss])
periksa('sesi sebelum hari deadline', all(jam_wib(s['selesai']).date().isoformat() < dl for s in ss), ss)
log = open('/tmp/mock-log.jsonl').read()
periksa('acara 📚 dikirim ke kalender', '\\ud83d\\udcda Laporan Basis Data' in log, log[-300:])
n = notif(op)
rencana = [x for x in n if x['judul'].startswith('Aku jadwalkan')]
periksa('notif rencana + 3 tombol (Bahas, Susun ulang, Lepas)', rencana and [t['label'][0] for t in rencana[0]['tombol']] == ['💬', '🔁', '✋'] and 'Sudah masuk kalender' in rencana[0]['pesan'], n[:2])

# 2. idempoten: detak lagi tidak menambah sesi
detak(op, kini0 + 60)
periksa('detak ulang tidak menambah sesi', len(sql(f"SELECT id FROM agent_sesi WHERE tugas_id = '{TID}'")) == len(ss))

# 3. tagih sesi pertama + tombol Sudah
s1 = ss[0]
detak(op, s1['mulai'] / 1000)
n = notif(op)
tagih = [x for x in n if x['judul'].startswith('Waktunya')]
periksa('sesi ditagih dengan 3 tombol', tagih and len(tagih[0]['tombol']) == 3, n[:2])
st, r = panggil(op, f"/api/notif/{tagih[0]['id']}/tombol/0", {})
periksa('tombol Sudah', st == 200 and 'Mantap' in r.get('pesan', ''), (st, r))
tg = sql(f"SELECT menit_selesai FROM agent_tugas WHERE tugas_id = '{TID}'")
periksa('menit selesai bertambah', tg and tg[0]['menit_selesai'] == (s1['selesai'] - s1['mulai']) // 60000, tg)
st, r = panggil(op, f"/api/notif/{tagih[0]['id']}/tombol/0", {})
periksa('tombol tidak bisa dipakai dua kali', st == 409, st)

# 4. geser sesi kedua ke besok
if len(ss) > 1:
    s2 = ss[1]
    detak(op, s2['mulai'] / 1000)
    tagih2 = [x for x in notif(op) if x['judul'].startswith('Waktunya') and x['id'] != tagih[0]['id']]
    st, r = panggil(op, f"/api/notif/{tagih2[0]['id']}/tombol/1", {}) if tagih2 else (0, {})
    periksa('tombol Geser ke besok', st == 200 and ('Digeser ke' in r.get('pesan', '') or 'Tidak ada jam produktif' in r.get('pesan', '')), (st, r))
    baru = sql(f"SELECT * FROM agent_sesi WHERE id = '{s2['id']}'")
    # tombol memakai jam nyata (bukan waktu tiruan): "besok" dihitung dari hari ini
    periksa('sesi pindah ke besok, tetap di jam produktif', baru and (baru[0]['status'] == 'dilewati' or (jam_wib(baru[0]['mulai']).date() > datetime.datetime.now(WIB).date() and di_jam_produktif(baru[0]))), baru)

# 5. pemilik menghapus acara sesi di kalender -> tidak dibuat ulang (cek tiap jam, menit < 15)
sisa = sql(f"SELECT * FROM agent_sesi WHERE tugas_id = '{TID}' AND status = 'rencana' ORDER BY mulai")
if sisa:
    urllib.request.urlopen(urllib.request.Request('http://localhost:8790/calendars/x/events/' + sisa[-1]['event_id'], method='DELETE'))
    jam_bulat = (int(kini0) // 3600 + 1) * 3600
    detak(op, jam_bulat)
    periksa('sesi yang dihapus pemilik ditandai', sql(f"SELECT status FROM agent_sesi WHERE id = '{sisa[-1]['id']}'")[0]['status'] == 'dihapus_pengguna')

# 6. tugas selesai di Notion -> sesi mendatang dibatalkan
json.dump([], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
detak(op, kini0 + 120)
periksa('tugas selesai: pengawalan berhenti', sql(f"SELECT status FROM agent_tugas WHERE tugas_id = '{TID}'")[0]['status'] == 'selesai')
periksa('tugas selesai: sesi rencana dibatalkan', not sql(f"SELECT id FROM agent_sesi WHERE tugas_id = '{TID}' AND status = 'rencana'"))

# 7. jatah notif: tidak mendesak ditunda lalu jadi rangkuman 21.00
hari = besok.isoformat()
sql(f"INSERT OR REPLACE INTO agent_notif (tanggal, jumlah, tertunda) VALUES ('{hari}', 6, '[]')")
TID2 = 'b1b1b1b1b2b2c3c3d4d4e5e5e5e5e5e6'
json.dump([{'id': TID2, 'nama': 'Setoran hafalan', 'kategori': 'Pondok', 'deadline': dl}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
sebelum = len(notif(op))
detak(op, kini0 + 600)
periksa('notif tidak mendesak ditunda saat jatah habis', len(notif(op)) == sebelum and 'Setoran hafalan' in sql(f"SELECT tertunda FROM agent_notif WHERE tanggal = '{hari}'")[0]['tertunda'])
detak(op, datetime.datetime.combine(besok, datetime.time(21, 0), WIB).timestamp())
periksa('rangkuman malam terkirim', any(x['judul'] == 'Catatan agent hari ini' and 'Setoran hafalan' in x['pesan'] for x in notif(op)))

# 8. jatah biaya harian habis -> AI tidak dipanggil, rencana tetap jalan dengan perkiraan bawaan
sql(f"INSERT OR REPLACE INTO agent_biaya (tanggal, panggilan, usd) VALUES ('{hari}', 10, 0.2)")
TID3 = 'c1c1c1c1b2b2c3c3d4d4e5e5e5e5e5e7'
json.dump([{'id': TID3, 'nama': 'Desain poster klien', 'kategori': 'Freelance', 'jenis': 'Individu', 'deadline': dl}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
detak(op, kini0 + 900)
tg = sql(f"SELECT menit_total FROM agent_tugas WHERE tugas_id = '{TID3}'")
periksa('jatah harian habis: pakai perkiraan bawaan (120 menit)', tg and tg[0]['menit_total'] == 120, tg)
periksa('jatah harian habis: dicatat di jurnal', sql("SELECT id FROM agent_jurnal WHERE jenis = 'pengaman' AND isi LIKE '%hari ini%'"))

# 9. pemutus: >30 panggilan AI dalam 1 jam -> agent mati + notif
sql(f"DELETE FROM agent_biaya")
kini9 = kini0 + 1800
nilai = ','.join(f"({int(kini9 * 1000) - 60000}, 'ai', 'uji')" for _ in range(30))
sql(f"INSERT INTO agent_jurnal (waktu, jenis, isi) VALUES {nilai}")
json.dump([{'id': 'd1d1d1d1b2b2c3c3d4d4e5e5e5e5e5e8', 'nama': 'Tugas pemicu', 'deadline': dl}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
detak(op, kini9)
periksa('pemutus mematikan agent', sql("SELECT aktif FROM jadwal_lifi WHERE kunci = 'agent'")[0]['aktif'] == 0)
periksa('pemutus mengirim notif', any(x['judul'] == 'Agent Li-Fi dihentikan' for x in notif(op)))
st, r = detak(op, kini9 + 60)
periksa('agent mati: detak berhenti', r.get('mati') is True, r)
sql("UPDATE jadwal_lifi SET aktif = 1 WHERE kunci = 'agent'; DELETE FROM agent_jurnal WHERE isi = 'uji'")

# 10. cek akhir pekan (Kamis 16.05) dengan kabar konser
d = datetime.datetime.now(WIB).date()
kamis = d + datetime.timedelta(days=(3 - d.weekday()) % 7)
kini10 = datetime.datetime.combine(kamis, datetime.time(16, 5), WIB).timestamp()
json.dump([], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
detak(op, kini10)
ap = [x for x in notif(op) if x['judul'] == 'Agenda akhir pekan']
periksa('tanya agenda akhir pekan + kabar konser', ap and 'AGENDA_WEEKEND KONSER' in ap[0]['pesan'] and len(ap[0]['tombol']) == 3, ap[:1])
if ap:
    st, r = panggil(op, f"/api/notif/{ap[0]['id']}/tombol/0", {})
    periksa('tombol Kosong', st == 200 and 'Wanasari' in r.get('pesan', ''), (st, r))
jml = len([x for x in notif(op) if x['judul'] == 'Agenda akhir pekan'])
detak(op, kini10 + 900)
periksa('akhir pekan hanya ditanya sekali', len([x for x in notif(op) if x['judul'] == 'Agenda akhir pekan']) == jml)

# 11. API dasbor agent & batas akses Ibu
st, r = panggil(op, '/api/agent')
periksa('API agent: meter biaya + jurnal', st == 200 and 'biaya' in r and r['biaya']['batas']['bulanan'] == 3 and r['jurnal'], (st, list(r)))
if sandi.get('LIFI_SANDI_IBU'):
    ibu = sesi_http(sandi['LIFI_SANDI_IBU'])
    periksa('Ibu tidak bisa membuka API agent', panggil(ibu, '/api/agent')[0] == 403)

# 12. tugas dicatat tengah malam: rencana langsung disusun, notif rencana ditahan sampai 06.00
lusa = besok + datetime.timedelta(days=2)
TID12 = 'e1e1e1e1b2b2c3c3d4d4e5e5e5e5e5e9'
json.dump([{'id': TID12, 'nama': 'Makalah malam', 'deadline': (lusa + datetime.timedelta(days=4)).isoformat()}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
sql("DELETE FROM agent_biaya; DELETE FROM agent_notif")
sebelum = len(notif(op))
detak(op, datetime.datetime.combine(lusa, datetime.time(0, 15), WIB).timestamp())
periksa('tengah malam: sesi langsung disusun', sql(f"SELECT id FROM agent_sesi WHERE tugas_id = '{TID12}'"))
periksa('tengah malam: notif ditahan', len(notif(op)) == sebelum)
detak(op, datetime.datetime.combine(lusa, datetime.time(6, 0), WIB).timestamp())
periksa('06.00: catatan semalam terkirim', any(x['judul'] == 'Catatan agent semalam' and 'Makalah malam' in x['pesan'] for x in notif(op)))

# 13. aturan penempatan berubah (versi) -> sesi mendatang yang lama dihapus dan disusun ulang sekali
lama = sql(f"SELECT id FROM agent_sesi WHERE tugas_id = '{TID12}' AND status = 'rencana'")
sql("UPDATE pengaturan SET nilai = '1' WHERE kunci = 'agent:versi_aturan'")
detak(op, datetime.datetime.combine(lusa, datetime.time(6, 15), WIB).timestamp())
ids_lama = {x['id'] for x in lama}
baru = sql(f"SELECT id FROM agent_sesi WHERE tugas_id = '{TID12}' AND status = 'rencana'")
periksa('versi aturan berubah: sesi lama diganti', lama and baru and not ids_lama & {x['id'] for x in baru}, (lama, baru))
periksa('versi aturan berubah: hanya sekali', sql("SELECT nilai FROM pengaturan WHERE kunci = 'agent:versi_aturan'")[0]['nilai'] == '4')

json.dump([], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
os.remove('/tmp/lifi-uji/agent-tugas.json')
print('\nGAGAL:', GAGAL)
