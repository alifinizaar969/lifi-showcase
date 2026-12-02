"""Uji /api/rumah-tamu: blok generik Rumah untuk Ibu/teman/pasangan/Ibu Pasangan (hanya lihat).
Butuh wrangler 8788 + mock.py (kalender tiruan: kuliah "Basis Data" sedang berjalan,
"SIM (pengganti)" +240 menit; tanpa acara ibadah hari ini — ibadah hanya teruji di
unit pilihBlok). Asumsi jam siang (di luar jam tenang 23.00–06.00 WIB). SIM hanya
masuk hari_ini bila +240 menitnya masih hari ini — sesudah 20.00 WIB ia sudah esok
hari dan berikutnya kosong. Uji membersihkan agent_sesi di awal: sesi sisa uji lain
(mis. uji_agent.py) ikut jadi blok kerja dan mengacaukan "berikutnya".
Jalankan dari folder pwa/uji: python3 api/uji_rumah_api.py."""
import json, os, subprocess, time, datetime, urllib.request, urllib.error

PERSIST = os.environ.get('LIFI_PERSIST', '/tmp/lifi-agent-state')  # D1 wrangler 8788 (sama seperti uji_agent.py)
URL = os.environ.get('LIFI_URL', 'http://localhost:8788')
GAGAL = []
WIB = datetime.timezone(datetime.timedelta(hours=7))
BOCOR = ['Tugas rahasia rumah', 'Basis Data', 'Rekayasa Perangkat Lunak', 'Rapat media pesantren',
         'SIM', 'Lab 2', 'R. 301', 'R. 204', 'Lab Multimedia', 'Sesi kerja:', 'nama', 'judul', 'lokasi',
         'jurnal', 'biaya', 'pelajaran', 'kebiasaan', 'sesi_pekan', 'saldo', 'uang']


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


def js(path, metode='GET', body=None, kue=None):
    req = urllib.request.Request(URL + path, method=metode, data=json.dumps(body).encode() if body is not None else (b'{}' if metode != 'GET' else None),
                                 headers={'content-type': 'application/json', **({'cookie': kue} if kue else {})})
    try: res = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e: res = e
    isi = res.read().decode()
    try: d = json.loads(isi)
    except Exception: d = isi
    return res.status, d, [c.split(';')[0] for c in (res.headers.get_all('set-cookie') or [])]


def sesi(sandi):
    kue = js('/api/masuk', 'POST', {'sandi': sandi})[2][0]
    return kue


own = sesi('sandi-uji-123')
ibu = sesi('sandi-ibu-123')
js('/api/ibu/setuju', 'POST', {}, ibu)
for t in js('/api/akun-teman', kue=own)[1]['akun']: js('/api/akun-teman/' + t['id'], 'DELETE', kue=own)
ida = js('/api/akun-teman', 'POST', {'nama': 'Ana', 'sandi': 'sandi-teman-aaa'}, own)[1]['id']
ta = sesi('sandi-teman-aaa'); js('/api/teman/setuju', 'POST', {}, ta)
for t in js('/api/akun-pasangan', kue=own)[1]['akun']: js('/api/akun-pasangan/' + t['id'], 'DELETE', kue=own)
idp = js('/api/akun-pasangan', 'POST', {'nama': 'Dinda Lestari', 'sandi': 'sandi-pasangan-aaa'}, own)[1]['id']
kp = sesi('sandi-pasangan-aaa'); js('/api/pasangan/setuju', 'POST', {}, kp)
for t in js('/api/akun-ibu-pasangan', kue=own)[1]['akun']: js('/api/akun-ibu-pasangan/' + t['id'], 'DELETE', kue=own)
idip = js('/api/akun-ibu-pasangan', 'POST', {'nama': 'Sri Wahyuni', 'sandi': 'sandi-ibu-pasangan-aaa'}, own)[1]['id']
kip = sesi('sandi-ibu-pasangan-aaa'); js('/api/ibu-pasangan/setuju', 'POST', {}, kip)
st, d, ck = js('/api/pratinjau', 'POST', {'untuk': 'ibu'}, own); pr_ibu = own + '; ' + ck[0] if ck else None
periksa('sesi peran siap', all([own, ibu, ta, kp, pr_ibu, idp]))

TID = 'a1a1a1a1b2b2c3c3d4d4e5e5e5e5e5e7'
kini = int(time.time() * 1000)
MNT = 60000
# SIM (+240 mnt) hanya ada di hari_ini bila belum melewati tengah malam WIB.
sekarang_wib = datetime.datetime.now(WIB)
tengah_malam = (sekarang_wib + datetime.timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
cms_hari_ini = (sekarang_wib + datetime.timedelta(minutes=240)) < tengah_malam
sql("DELETE FROM cache_konteks WHERE kunci IN ('kuliah', 'rumah_tamu')")
sql("DELETE FROM agent_sesi")  # sesi sisa uji lain ikut jadi blok kerja
sql(f"DELETE FROM agent_sesi WHERE tugas_id = '{TID}'; DELETE FROM agent_tugas WHERE tugas_id = '{TID}'")


def rumah(kue):
    return js('/api/rumah-tamu', kue=kue)


def dekat(ms, target, toleransi=2 * MNT):
    return abs(ms - target) <= toleransi


# Fase A: tanpa sesi agent — blok dari kalender tiruan saja
st, d, _ = rumah(ibu)
periksa('Ibu: 200', st == 200, (st, d))
periksa('kunci respons persis', set(d) == {'diperbarui', 'jam_tenang', 'blok_saat_ini', 'blok_berikutnya'}, d.keys() if isinstance(d, dict) else d)
periksa('jam tenang 23-06', d.get('jam_tenang') == {'mulai': 23, 'selesai': 6}, d.get('jam_tenang'))
periksa('saat ini = kuliah (Basis Data sedang berjalan)', (d.get('blok_saat_ini') or {}).get('jenis') == 'kuliah', d.get('blok_saat_ini'))
periksa('saat ini tujuan meja + jam masuk akal', (d.get('blok_saat_ini') or {}).get('tujuan') == 'meja'
        and dekat(d['blok_saat_ini']['mulai'], kini - 30 * MNT) and dekat(d['blok_saat_ini']['selesai'], kini + 70 * MNT), d.get('blok_saat_ini'))
periksa('saat ini kuncinya persis', set(d.get('blok_saat_ini') or {}) == {'jenis', 'tujuan', 'mulai', 'selesai'}, d.get('blok_saat_ini'))
if cms_hari_ini:
    periksa('berikutnya = kuliah SIM', (d.get('blok_berikutnya') or {}).get('jenis') == 'kuliah'
            and dekat(d['blok_berikutnya']['mulai'], kini + 240 * MNT), d.get('blok_berikutnya'))
else:
    periksa('berikutnya kosong bila SIM sudah esok hari', d.get('blok_berikutnya') is None, d.get('blok_berikutnya'))
periksa('berikutnya tanpa selesai', d.get('blok_berikutnya') is None or set(d.get('blok_berikutnya')) == {'jenis', 'tujuan', 'mulai'}, d.get('blok_berikutnya'))
periksa('tanpa nama/judul/lokasi/uang di respons', not any(b in json.dumps(d) for b in BOCOR), json.dumps(d)[:300])

# Fase B: tambah sesi agent — berjalan sekarang + satu lagi di celah kuliah (+100 mnt)
sql(f"INSERT INTO agent_tugas (tugas_id, nama, deadline, menit_total, menit_selesai, langkah, status, perlu_susun, diperbarui) "
    f"VALUES ('{TID}', 'Tugas rahasia rumah', '2026-12-10', 60, 0, '[]', 'aktif', 0, {kini})")
sql(f"INSERT INTO agent_sesi (id, tugas_id, mulai, selesai, status, dibuat) VALUES "
    f"('{TID}1', '{TID}', {kini - 10 * MNT}, {kini + 50 * MNT}, 'rencana', {kini}), "
    f"('{TID}2', '{TID}', {kini + 100 * MNT}, {kini + 130 * MNT}, 'rencana', {kini})")
sql("DELETE FROM cache_konteks WHERE kunci = 'rumah_tamu'")
for nama, kue in (('Ibu', ibu), ('teman', ta), ('pasangan', kp), ('Ibu Pasangan', kip)):
    st, d, _ = rumah(kue)
    periksa(f'{nama}: 200 setelah seed', st == 200, (st, d))
    periksa(f'{nama}: kuliah tetap menang atas kerja yang berjalan', (d.get('blok_saat_ini') or {}).get('jenis') == 'kuliah', d.get('blok_saat_ini'))
    periksa(f'{nama}: berikutnya = kerja +100 mnt', (d.get('blok_berikutnya') or {}).get('jenis') == 'kerja'
            and d['blok_berikutnya'].get('mulai') == kini + 100 * MNT, d.get('blok_berikutnya'))
    periksa(f'{nama}: nama tugas tidak bocor', 'Tugas rahasia rumah' not in json.dumps(d), json.dumps(d)[:300])
st, d, _ = rumah(pr_ibu)
periksa('pratinjau Ibu: 200 (tampilan Ibu)', st == 200 and (d.get('blok_saat_ini') or {}).get('jenis') == 'kuliah', (st, d))

# Fase C: cache 60 detik — hapus sesi +100 mnt tanpa membersihkan cache, respons harus tetap lama
sql(f"DELETE FROM agent_sesi WHERE id = '{TID}2'")
st, d, _ = rumah(ibu)
periksa('cache: berikutnya masih kerja +100 mnt sesudah baris dihapus', (d.get('blok_berikutnya') or {}).get('mulai') == kini + 100 * MNT, d.get('blok_berikutnya'))
sql("DELETE FROM cache_konteks WHERE kunci = 'rumah_tamu'")
st, d, _ = rumah(ibu)
if cms_hari_ini:
    periksa('sesudah cache dibersihkan: berikutnya kembali kuliah SIM', (d.get('blok_berikutnya') or {}).get('jenis') == 'kuliah'
            and dekat(d['blok_berikutnya']['mulai'], kini + 240 * MNT), d.get('blok_berikutnya'))
else:
    periksa('sesudah cache dibersihkan: berikutnya tetap kosong (SIM esok hari)', d.get('blok_berikutnya') is None, d.get('blok_berikutnya'))

# Fase D: penolakan — pemilik 404, tanpa sesi 401, /api/agent tetap 403 untuk tamu
periksa('pemilik: /api/rumah-tamu 404', rumah(own)[0] == 404, rumah(own)[0])
periksa('tanpa sesi: /api/rumah-tamu 401', rumah(None)[0] == 401, rumah(None)[0])
for nama, kue in (('Ibu', ibu), ('teman', ta), ('pasangan', kp), ('Ibu Pasangan', kip), ('pratinjau Ibu', pr_ibu)):
    periksa(f'{nama}: /api/agent tetap 403', js('/api/agent', kue=kue)[0] == 403, js('/api/agent', kue=kue)[0])
    periksa(f'{nama}: /api/agent/ringkas tetap 403', js('/api/agent/ringkas', kue=kue)[0] == 403, js('/api/agent/ringkas', kue=kue)[0])
periksa('tanpa sesi: /api/agent 401', js('/api/agent')[0] == 401, js('/api/agent')[0])
periksa('pemilik: /api/agent tetap 200 (kontrol)', js('/api/agent', kue=own)[0] == 200, js('/api/agent', kue=own)[0])

# bersih-bersih
sql(f"DELETE FROM agent_sesi WHERE tugas_id = '{TID}'; DELETE FROM agent_tugas WHERE tugas_id = '{TID}'; DELETE FROM cache_konteks WHERE kunci = 'rumah_tamu'")
js('/api/pratinjau', 'DELETE', None, own)
js('/api/akun-teman/' + ida, 'DELETE', kue=own)
js('/api/akun-pasangan/' + idp, 'DELETE', kue=own)
js('/api/akun-ibu-pasangan/' + idip, 'DELETE', kue=own)
print('\nGAGAL:', GAGAL)
