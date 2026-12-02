"""Uji penggeseran sesi agent (wrangler KEDUA 8788 + kalender tiruan + mock.py, waktu tiruan lewat /api/agent/detak?kini=).
Otomatis: tugas mendesak mengambil slot tugas longgar; Batalkan penggeseran; 💬 Bahas; alat chat lihat/geser/kosongkan/dahulukan/atur."""
import json, os, subprocess, datetime, urllib.request, urllib.error

PERSIST = '/tmp/lifi-agent-state'
URL = os.environ.get('LIFI_URL', 'http://localhost:8788')
WIB = datetime.timezone(datetime.timedelta(hours=7))
r = {}
def sql(q):
    out = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--persist-to', PERSIST, '--json', '--command', q], cwd='..', capture_output=True, text=True).stdout
    try: return json.loads(out)[0]['results']
    except Exception: return []
def minta(path, data=None, metode=None):
    req = urllib.request.Request(URL + path, json.dumps(data).encode() if data is not None else None, {'content-type': 'application/json', 'cookie': KUE}, method=metode or ('POST' if data is not None else 'GET'))
    try:
        with urllib.request.urlopen(req) as x: return x.status, x.read().decode(), x.headers
    except urllib.error.HTTPError as e: return e.code, e.read().decode(), e.headers
def js(path, data=None, metode=None):
    st, isi, _ = minta(path, data, metode)
    try: return st, json.loads(isi)
    except Exception: return st, isi
def chat(pesan):
    st, isi, h = minta('/api/chat', {'pesan': pesan, 'gaya': 'netral'})
    ev = [json.loads(x) for x in isi.strip().split('\n') if x.strip()]
    return ''.join(e['v'] for e in ev if e['t'] == 'teks'), ev
ms = lambda tgl, hh, mm=0: int(datetime.datetime(*map(int, tgl.split('-')), hh, mm, tzinfo=WIB).timestamp() * 1000)
jam = lambda m: datetime.datetime.fromtimestamp(m / 1000, WIB).strftime('%a %d %H:%M')
def sesi(tid, status="'rencana'"):
    return sql(f"SELECT * FROM agent_sesi WHERE tugas_id = '{tid}' AND status IN ({status}) ORDER BY mulai")

sandi = dict(l.strip().split('=', 1) for l in open('../.dev.vars') if '=' in l)
q = urllib.request.urlopen(urllib.request.Request(URL + '/api/masuk', json.dumps({'sandi': sandi['LIFI_SANDI']}).encode(), {'content-type': 'application/json'}))
KUE = '; '.join(c.split(';')[0] for c in q.headers.get_all('Set-Cookie') or [])
sql("DELETE FROM agent_tugas; DELETE FROM agent_sesi; DELETE FROM agent_jurnal; DELETE FROM agent_biaya; DELETE FROM agent_notif; DELETE FROM notifikasi; "
    "DELETE FROM agent_pelajaran; DELETE FROM agent_sinyal; DELETE FROM pengaturan WHERE kunci LIKE 'agent:%'; UPDATE jadwal_lifi SET aktif = 1 WHERE kunci IN ('agent','pengawal_tugas','cek_akhir_pekan')")

SEN = '2026-11-23'  # Senin
kini = ms(SEN, 8)
L, U = 'aaaa1111bbbb2222cccc3333dddd4444', 'eeee5555ffff6666aaaa7777bbbb8888'
# 1. tugas longgar L (deadline 3 Des, 180 menit) dijadwalkan lebih dulu
json.dump([{'id': L, 'nama': 'Esai Filsafat', 'deadline': '2026-12-03'}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
js(f'/api/agent/detak?kini={kini}', {})
sl = sesi(L)
r['tugas longgar dijadwalkan (Senin 16.00 terpakai)'] = any(s['mulai'] == ms(SEN, 16) for s in sl)
# 2. tugas mendesak U (deadline Rabu 25, 330 menit) masuk: jam produktif kosong tidak cukup -> geser L
json.dump([{'id': L, 'nama': 'Esai Filsafat', 'deadline': '2026-12-03'}, {'id': U, 'nama': 'Laporan Praktikum', 'deadline': '2026-11-25'}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
sql(f"INSERT INTO agent_tugas (tugas_id, nama, deadline, menit_total, menit_selesai, langkah, status, perlu_susun, diperbarui, kategori) VALUES ('{U}', 'Laporan Praktikum', '2026-11-25', 330, 0, '[]', 'aktif', 1, {kini}, 'Kuliah')")
js(f'/api/agent/detak?kini={kini + 60000}', {})
su, sl2 = sesi(U), sesi(L)
r['tugas mendesak mendapat slot Senin 16.00 (bekas tugas longgar)'] = any(s['mulai'] == ms(SEN, 16) for s in su)
r['sesi tugas longgar dipindah, bukan dihapus (jumlah menit tetap)'] = sum(s['selesai'] - s['mulai'] for s in sl2) == sum(s['selesai'] - s['mulai'] for s in sl)
r['tugas longgar tetap selesai sebelum H-2 (1 Des)'] = all(s['selesai'] <= ms('2026-12-02', 0) for s in sl2)
r['tidak ada sesi yang bertabrakan'] = all(a['selesai'] <= b['mulai'] or b['selesai'] <= a['mulai'] for a in su + sl2 for b in su + sl2 if a['id'] != b['id'])
st, d = js('/api/notif')
ng = [n for n in d['daftar'] if n['judul'].startswith('Aku geser jadwal')]
r['notif penggeseran berisi rincian + tombol Batalkan & Bahas'] = ng and 'Esai Filsafat' in ng[0]['pesan'] and [t['label'][0] for t in ng[0]['tombol']][:2] == ['↩', '💬']
r['tidak ada notif waktu mepet (sudah cukup)'] = not any(n['judul'].startswith('Waktu mepet') for n in d['daftar'])
# 3. Bahas: obrolan baru dengan pesan pembuka, tanpa AI
url = ng[0]['tombol'][1]['url']
kunci = url.split('bahas=')[1]
st, b1 = js('/api/agent/bahas', {'kunci': kunci})
st2, b2 = js('/api/agent/bahas', {'kunci': kunci})
r['Bahas membuat obrolan (sekali; ketuk ulang = obrolan sama)'] = st == 200 and b1['id'] == b2['id']
st, o = js('/api/obrolan/' + b1['id'])
r['obrolan Bahas berisi pesan pembuka Li-Fi'] = o['pesan'][0]['peran'] == 'lifi' and 'Esai Filsafat' in o['pesan'][0]['isi'] and 'Mau ada yang diubah' in o['pesan'][0]['isi']
r['kunci Bahas palsu ditolak'] = js('/api/agent/bahas', {'kunci': '0' * 8 + '-0000-0000-0000-' + '0' * 12})[0] == 404
# 4. Batalkan penggeseran
st, x = js(f"/api/notif/{ng[0]['id']}/tombol/0", {})
r['Batalkan penggeseran berhasil'] = st == 200 and 'dibatalkan' in x.get('pesan', '')
r['sesi tugas longgar kembali ke Senin 16.00'] = any(s['mulai'] == ms(SEN, 16) for s in sesi(L))
r['sesi tugas mendesak dari penggeseran dihapus'] = not sesi(U)
js(f'/api/agent/detak?kini={kini + 120000}', {})
r['setelah dibatalkan, tidak langsung digeser ulang'] = any(s['mulai'] == ms(SEN, 16) for s in sesi(L))
st, x = js(f"/api/notif/{ng[0]['id']}/tombol/0", {})
r['Batalkan dua kali ditolak'] = st != 200

# 5. alat chat
t, ev = chat('[[claude:lihat_sesi_kerja {}]]')
r['lihat_sesi_kerja: daftar dengan id & tugas'] = 'Esai Filsafat' in t and '"id"' in t
s0 = sesi(L)[0]
t, ev = chat(f'[[claude:geser_sesi_kerja {{"sesi_id":"{s0["id"][:8]}","tanggal":"2026-11-27","jam_mulai":"20:00"}}]]')
st_ = [e['v'] for e in ev if e['t'] == 'struk']
baru = sql(f"SELECT mulai FROM agent_sesi WHERE id = '{s0['id']}'")[0]['mulai']
r['geser_sesi_kerja: sesi pindah ke Jumat 20.00 + struk'] = baru == ms('2026-11-27', 20) and st_ and st_[0]['jenis'] == 'geser_sesi_kerja' and st_[0]['status'] == 'jalan'
st, x = js(f"/api/aksi/{st_[0]['id']}/batal", {})
r['Batalkan struk geser: sesi kembali'] = st == 200 and sql(f"SELECT mulai FROM agent_sesi WHERE id = '{s0['id']}'")[0]['mulai'] == s0['mulai']
t, ev = chat(f'[[claude:geser_sesi_kerja {{"sesi_id":"{s0["id"][:8]}","tanggal":"2026-11-27","jam_mulai":"08:30"}}]]')
r['bentrok dengan kuliah (APS 08.00) ditolak tanpa paksa'] = 'Bentrok' in t and 'APS' in t and sql(f"SELECT mulai FROM agent_sesi WHERE id = '{s0['id']}'")[0]['mulai'] == s0['mulai']
t, ev = chat('[[claude:geser_sesi_kerja {"sesi_id":"zzzzzzzz","tanggal":"2026-11-27","jam_mulai":"20:00"}]]')
r['id sesi tak dikenal ditolak'] = 'tidak ditemukan' in t
# kosongkan
target = sesi(L)[0]
tg = datetime.datetime.fromtimestamp(target['mulai'] / 1000, WIB)
t, ev = chat(f'[[claude:kosongkan_waktu {{"tanggal":"{tg.strftime("%Y-%m-%d")}","jam_mulai":"{tg.strftime("%H:%M")}","jam_selesai":"{(tg + datetime.timedelta(hours=1)).strftime("%H:%M")}"}}]]')
stk = [e['v'] for e in ev if e['t'] == 'struk']
pindah = sql(f"SELECT mulai, status FROM agent_sesi WHERE id = '{target['id']}'")[0]
r['kosongkan_waktu: sesi di rentang itu dipindah'] = stk and pindah['mulai'] != target['mulai'] and pindah['status'] == 'rencana'
blok = json.loads((sql("SELECT nilai FROM pengaturan WHERE kunci = 'agent:blok'") or [{'nilai': '[]'}])[0]['nilai'])
r['rentang dikosongkan dicatat (agent tidak mengisinya lagi)'] = any(b['mulai'] == target['mulai'] for b in blok)
js(f"/api/aksi/{stk[0]['id']}/batal", {})
blok2 = json.loads((sql("SELECT nilai FROM pengaturan WHERE kunci = 'agent:blok'") or [{'nilai': '[]'}])[0]['nilai'])
r['Batalkan kosongkan: sesi kembali + blok dihapus'] = sql(f"SELECT mulai FROM agent_sesi WHERE id = '{target['id']}'")[0]['mulai'] == target['mulai'] and not any(b['mulai'] == target['mulai'] for b in blok2)
# dahulukan
t, ev = chat('[[claude:dahulukan_tugas {"tugas":"Esai"}]]')
r['dahulukan_tugas: dijalankan atau ditolak dengan alasan jelas'] = ('ALAT:' in t) and ('dimajukan' in t or 'paling awal' in t or 'DIJALANKAN' in t)
r['dahulukan tidak membuat tugas mendesak lewat target'] = all(s['selesai'] <= ms('2026-11-25', 0) for s in sesi(U))
t, ev = chat('[[claude:dahulukan_tugas {"tugas":"Tidak Ada"}]]')
r['dahulukan tugas tak dikenal ditolak'] = 'Tidak ada tugas aktif' in t
# atur
t, ev = chat('[[claude:atur_tugas_agent {"tugas":"Esai","tindak":"lepas"}]]')
r['atur_tugas_agent lepas: tugas jadi manual, sesi mendatang dihapus'] = 'BERHASIL' in t and sql(f"SELECT status FROM agent_tugas WHERE tugas_id = '{L}'")[0]['status'] == 'manual' and not sesi(L)

# 6. Google Kalender gagal di tengah penggeseran → semua dikembalikan, tidak ada jadwal setengah jadi
sql("DELETE FROM agent_tugas; DELETE FROM agent_sesi; DELETE FROM agent_jurnal; DELETE FROM agent_notif; DELETE FROM notifikasi; DELETE FROM pengaturan WHERE kunci LIKE 'agent:%'")
json.dump([{'id': L, 'nama': 'Esai Filsafat', 'deadline': '2026-12-03'}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
js(f'/api/agent/detak?kini={kini}', {})
awal = {s['id']: (s['mulai'], s['event_id']) for s in sesi(L)}
json.dump([{'id': L, 'nama': 'Esai Filsafat', 'deadline': '2026-12-03'}, {'id': U, 'nama': 'Laporan Praktikum', 'deadline': '2026-11-25'}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
sql(f"INSERT INTO agent_tugas (tugas_id, nama, deadline, menit_total, menit_selesai, langkah, status, perlu_susun, diperbarui, kategori) VALUES ('{U}', 'Laporan Praktikum', '2026-11-25', 330, 0, '[]', 'aktif', 1, {kini}, 'Kuliah')")
open('/tmp/lifi-uji/gcal-gagal-post', 'w').write('1')  # memindah (PATCH) berhasil, membuat sesi baru (POST) gagal
js(f'/api/agent/detak?kini={kini + 60000}', {})
os.remove('/tmp/lifi-uji/gcal-gagal-post')
r['kalender gagal di tengah: sesi tugas longgar kembali ke jam semula'] = {s['id']: s['mulai'] for s in sesi(L)} == {k: v[0] for k, v in awal.items()} and len(awal) > 0
r['kalender gagal di tengah: tidak ada sesi setengah jadi untuk tugas mendesak'] = not sesi(U)
st, d = js('/api/notif')
r['kalender gagal di tengah: tidak ada notif "Aku geser"'] = not any(n['judul'].startswith('Aku geser') for n in d['daftar'])
jr = ' '.join(x['isi'] for x in sql("SELECT isi FROM agent_jurnal"))
r['kalender gagal di tengah: tercatat di jurnal agent'] = 'Penggeseran gagal' in jr and 'dikembalikan' in jr
r['tugas mendesak ditandai untuk disusun ulang'] = (sql(f"SELECT perlu_susun FROM agent_tugas WHERE tugas_id = '{U}'") or [{}])[0].get('perlu_susun') == 1
# acara 📚 dihapus manual di Google → penggeseran membuat acara baru, bukan gagal
sql(f"UPDATE agent_tugas SET perlu_susun = 1 WHERE tugas_id = '{U}'")
sql(f"UPDATE agent_sesi SET event_id = 'agentev99999' WHERE tugas_id = '{L}'")
js(f'/api/agent/detak?kini={kini + 120000}', {})
sl3 = sesi(L)
r['acara terhapus manual: penggeseran tetap jalan'] = bool(sesi(U)) and any(s['mulai'] != awal.get(s['id'], (0,))[0] for s in sl3 if s['id'] in awal)
r['acara terhapus manual: sesi yang dipindah dapat acara baru'] = all(s['event_id'] != 'agentev99999' for s in sl3 if s['id'] in awal and s['mulai'] != awal[s['id']][0])

gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
