"""Rumah 3D untuk tamu (Ibu/teman/pasangan/Ibu Pasangan): hanya lihat, tanpa data pemilik.
Login peran nyata x3 (bukan injeksi state): menu Rumah tampil, 3D jalan, kartu generik,
panel Aktivitas/Pengaturan tidak bisa dibuka, aksiRumahLifi paksa tidak mengisi draf,
tidak ada request /api/agent* / tulis, dan nama tugas tidak bocor ke mana pun.
Jalankan dengan wrangler 8787 + mock.py (pwa/uji/alat/jalan.sh ui/uji_rumah_tamu.py)."""
import os, json, subprocess, time, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
B = os.environ.get('LIFI_URL', 'http://localhost:8787')
out = Path(os.environ.get('LIFI_SHOTS', '/tmp/lifi-uji')); out.mkdir(parents=True, exist_ok=True)
NAMA_TUGAS = 'Tugas rahasia rumah'
r = {}

def sql(q):
    out = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--json', '--command', q],
                         cwd='..', capture_output=True, text=True).stdout
    try: return json.loads(out)[0]['results']
    except Exception: return []

def js(path, metode='GET', body=None, kue=None):
    req = urllib.request.Request(B + path, method=metode, data=json.dumps(body).encode() if body is not None else (b'{}' if metode != 'GET' else None),
                                 headers={'content-type': 'application/json', **({'cookie': kue} if kue else {})})
    try: res = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e: res = e
    isi = res.read().decode()
    try: d = json.loads(isi)
    except Exception: d = isi
    return res.status, d, [c.split(';')[0] for c in (res.headers.get_all('set-cookie') or [])]

# siapkan akun + sesi agent berjalan sekarang (nama khas, untuk pemeriksaan bocor)
own = js('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'})[2][0]
ibu_kue = js('/api/masuk', 'POST', {'sandi': 'sandi-ibu-123'})[2][0]
js('/api/ibu/setuju', 'POST', {}, ibu_kue)
for t in js('/api/akun-teman', kue=own)[1]['akun']: js('/api/akun-teman/' + t['id'], 'DELETE', kue=own)
js('/api/akun-teman', 'POST', {'nama': 'Citra', 'sandi': 'sandi-teman-rumah'}, own)
ta_kue = js('/api/masuk', 'POST', {'sandi': 'sandi-teman-rumah'})[2][0]; js('/api/teman/setuju', 'POST', {}, ta_kue)
for t in js('/api/akun-pasangan', kue=own)[1]['akun']: js('/api/akun-pasangan/' + t['id'], 'DELETE', kue=own)
js('/api/akun-pasangan', 'POST', {'nama': 'Dinda Lestari', 'sandi': 'sandi-pasangan-rumah'}, own)
kp_kue = js('/api/masuk', 'POST', {'sandi': 'sandi-pasangan-rumah'})[2][0]; js('/api/pasangan/setuju', 'POST', {}, kp_kue)
for t in js('/api/akun-ibu-pasangan', kue=own)[1]['akun']: js('/api/akun-ibu-pasangan/' + t['id'], 'DELETE', kue=own)
js('/api/akun-ibu-pasangan', 'POST', {'nama': 'Sri Wahyuni', 'sandi': 'sandi-ibu-pasangan-rumah'}, own)
kip_kue = js('/api/masuk', 'POST', {'sandi': 'sandi-ibu-pasangan-rumah'})[2][0]; js('/api/ibu-pasangan/setuju', 'POST', {}, kip_kue)
TID = 'c1c1c1c1d2d2e3e3f4f4a5a5a5a5a5a5'
kini = int(time.time() * 1000)
sql(f"DELETE FROM agent_sesi WHERE tugas_id = '{TID}'; DELETE FROM agent_tugas WHERE tugas_id = '{TID}'; DELETE FROM cache_konteks WHERE kunci = 'rumah_tamu'")
sql(f"INSERT INTO agent_tugas (tugas_id, nama, deadline, menit_total, menit_selesai, langkah, status, perlu_susun, diperbarui) "
    f"VALUES ('{TID}', '{NAMA_TUGAS}', '2026-12-10', 60, 0, '[]', 'aktif', 0, {kini})")
sql(f"INSERT INTO agent_sesi (id, tugas_id, mulai, selesai, status, dibuat) "
    f"VALUES ('{TID}1', '{TID}', {kini - 1800000}, {kini + 1800000}, 'rencana', {kini})")

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for peran, sandi, nama in (('ibu', 'sandi-ibu-123', 'Ibu'), ('teman', 'sandi-teman-rumah', 'Citra'), ('pasangan', 'sandi-pasangan-rumah', 'Dinda'), ('ibu-pasangan', 'sandi-ibu-pasangan-rumah', 'Ibu Dinda')):
        context = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block')
        page = context.new_page(); errors = []; requests = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('request', lambda req: requests.append((req.method, req.url)))
        page.goto(B); page.locator('#input-sandi').fill(sandi); page.locator('#btn-masuk').click()
        expect(page.locator('#lock-screen-overlay')).to_be_hidden()
        # menu Rumah tampil untuk tamu, lalu Rumah terbuka
        page.locator('#btn-logo').click(); expect(page.locator('#btn-ke-agent')).to_be_visible()
        page.locator('#btn-ke-agent').click()
        expect(page.locator('#agent-modal')).to_be_visible(); expect(page.locator('#tab-chat')).to_be_hidden()
        expect(page.locator('#rumah-panggung')).to_have_attribute('data-keadaan', 'siap', timeout=60000)
        # pemeriksaan inti: tidak ada nama tugas/judul acara di seluruh teks + log request
        teks = page.locator('body').inner_text()
        r[f'{peran}: tidak ada nama tugas di teks halaman'] = NAMA_TUGAS not in teks
        r[f'{peran}: label kehidupan generik (bukan "Sesi kerja:")'] = 'Sesi kerja:' not in (page.locator('#rumah-kehidupan').inner_text())
        r[f'{peran}: status rumah tanpa nama tugas'] = NAMA_TUGAS not in page.locator('#rumah-status').inner_text()
        r[f'{peran}: panel Aktivitas tidak pernah dimuat'] = page.locator('#agent-info').text_content() == ''
        # kartu tiap tempat generik (jalur data==null)
        page.emulate_media(reduced_motion='reduce')
        for tempat, isi in [('meja', 'Sesi kerja belum tersedia'), ('buku', 'Pelajaran belum berhasil dimuat.'),
                            ('kebiasaan', 'Ringkasan kebiasaan belum tersedia.'), ('uang', 'Nominal tidak ditampilkan'),
                            ('sofa', 'cerita')]:
            page.locator(f'[data-rumah-tempat={tempat}]').tap(timeout=60000)
            expect(page.locator('#rumah-isi')).to_contain_text(isi)
        page.locator('.rumah-jelajah summary').click()
        page.locator('[data-rumah-jelajah=papan]').click()
        expect(page.locator('#rumah-isi')).to_contain_text('Buka aktivitas untuk melihat catatan')
        # tombol aksi pemilik tidak dirender untuk tamu; yang lokal tetap ada
        page.locator('[data-rumah-tempat=meja]').tap()
        r[f'{peran}: tombol agenda tidak ada'] = page.locator('[data-rumah-aksi=agenda]').count() == 0
        page.locator('[data-rumah-tempat=buku]').tap()
        r[f'{peran}: tombol pelajaran/ingatan tidak ada'] = page.locator('[data-rumah-aksi=pelajaran]').count() == 0 and page.locator('[data-rumah-aksi=ingatan]').count() == 0
        page.evaluate("window.rumahLifi.pilih('lifi', true)")
        r[f'{peran}: tombol cek/aktivitas tidak ada, ngobrol ada'] = page.locator('[data-rumah-aksi=cek]').count() == 0 and page.locator('[data-rumah-aksi=aktivitas]').count() == 0 and page.locator('[data-rumah-aksi=ngobrol]').count() >= 1
        # panel tidak bisa dibuka (UI maupun paksa)
        r[f'{peran}: tab Aktivitas/Pengaturan tersembunyi'] = not page.locator('#rumah-tab-aktivitas').is_visible() and not page.locator('#rumah-tab-pengaturan').is_visible()
        r[f'{peran}: tombol Segarkan/Perlu tersembunyi'] = page.locator('#rumah-segar').is_hidden() and page.locator('#rumah-perlu').is_hidden()
        page.evaluate("window.rumahLifi.panel('aktivitas', true)")
        r[f'{peran}: panel Aktivitas paksa tetap tertutup'] = page.locator('#rumah-panel-aktivitas').is_hidden()
        page.evaluate("bukaAgent('aktivitas')")
        r[f'{peran}: bukaAgent paksa tidak membuka panel'] = page.locator('#agent-modal').is_visible() and page.locator('#rumah-panel-aktivitas').is_hidden()
        # aksiRumahLifi paksa tidak mengisi draf pemilik; ngobrol tetap jalan
        page.evaluate("document.getElementById('chat-input').value=''")
        for aksi in ('uang', 'agenda', 'cek', 'kebiasaan', 'santai'):
            page.evaluate(f"window.aksiRumahLifi('{aksi}')")
        r[f'{peran}: draf paksa tidak mengisi chat-input'] = page.locator('#chat-input').input_value() == ''
        page.evaluate("document.getElementById('chat-input').value='Draf tamu'")
        page.evaluate("window.aksiRumahLifi('uang')")
        r[f'{peran}: draf paksa tidak menimpa draf tamu'] = page.locator('#chat-input').input_value() == 'Draf tamu'
        # DATA_KOSONG: /api/jadwal & /api/pengingat mengembalikan daftar kosong lewat api()
        r[f'{peran}: /api/jadwal & /api/pengingat kosong (bukan galat)'] = page.evaluate(
            "async () => { const j = await apiJson('/api/jadwal'); const p = await apiJson('/api/pengingat'); return Array.isArray(j.jadwal) && j.jadwal.length === 0 && Array.isArray(p.pengingat) && p.pengingat.length === 0; }")
        # ketuk tempat + aksi lokal tidak memanggil rute pemilik / menulis apa pun
        sebelum = len(requests)
        page.evaluate("halamanLifi.pilih('rumah')")
        page.locator('.rumah-jelajah').evaluate("el=>{if(!el.open)el.querySelector('summary').click();}")
        page.locator('[data-rumah-jelajah=kopi]').click()
        page.locator('[data-rumah-aksi=seduh]').click()
        page.evaluate("window.rumahLifi.pilih('lifi', true)"); page.locator('[data-rumah-aksi=dekat]').click()
        baru = requests[sebelum:]
        r[f'{peran}: ketuk rumah tidak memanggil /api/agent*'] = not any('/api/agent' in u for _, u in baru)
        r[f'{peran}: ketuk rumah tidak memanggil /api/chat|jadwal|pengingat|memori'] = not any(
            any(k in u for k in ('/api/chat', '/api/jadwal', '/api/pengingat', '/api/memori')) for _, u in baru)
        r[f'{peran}: tidak ada tulis ke /api/ (selain masuk)'] = not any(m != 'GET' and '/api/masuk' not in u for m, u in requests)
        r[f'{peran}: /api/rumah-tamu dipanggil (GET)'] = any(m == 'GET' and u.endswith('/api/rumah-tamu') for m, u in requests)
        page.locator('#agent-modal').screenshot(path=str(out / f'rumah-tamu-{peran}.png'))
        # ngobrol menutup Rumah dan fokus ke chat tamu
        page.evaluate("window.aksiRumahLifi('ngobrol')")
        expect(page.locator('#agent-modal')).to_be_hidden()
        r[f'{peran}: ngobrol fokus ke chat tamu'] = page.evaluate("document.activeElement && document.activeElement.id") == 'chat-input'
        # keluar: tidak ada sisa data pemilik di DOM
        page.evaluate('keluar()')
        expect(page.locator('#lock-screen-overlay')).to_be_visible()
        r[f'{peran}: keluar mengosongkan #agent-info'] = page.locator('#agent-info').text_content() == ''
        r[f'{peran}: tanpa galat JS'] = not errors
        if errors: print(peran, 'ERRORS:', errors)
        context.close()
    # --- satu putaran pratinjau (pasangan + ibu pasangan): Rumah tamu yang sama, lewat cookie pratinjau pemilik
    for peran, untuk, label in (('pasangan', 'pasangan', 'kekasih bos'), ('ibu-pasangan', 'ibu_pasangan', 'Ibu Dinda')):
        context = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block')
        page = context.new_page(); errors = []; requests = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('request', lambda req: requests.append((req.method, req.url)))
        page.goto(B); page.locator('#input-sandi').fill('sandi-uji-123'); page.locator('#btn-masuk').click()
        expect(page.locator('#lock-screen-overlay')).to_be_hidden()
        page.evaluate("""async ([u]) => { const r = await fetch('/api/pratinjau', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({untuk: u})}); if (!r.ok) throw new Error('pratinjau gagal ' + r.status); }""", [untuk])
        awal_pratinjau = len(requests)  # login pemilik sebelum ini sah menembak POST /api/hangat (pemanasan konteks); yang dihitung hanya selama pratinjau
        page.reload(); page.wait_for_timeout(2000)
        r[f'pratinjau-{peran}: pita akun {label}'] = page.locator('#pita-pratinjau').is_visible() and f'akun {label}' in page.locator('#pita-teks').inner_text()
        r[f'pratinjau-{peran}: kelas peran + pratinjau'] = page.evaluate(f"document.documentElement.classList.contains('{peran}') && document.documentElement.classList.contains('pratinjau')")
        page.locator('#btn-logo').click(); expect(page.locator('#btn-ke-agent')).to_be_visible()
        page.locator('#btn-ke-agent').click()
        expect(page.locator('#agent-modal')).to_be_visible(); expect(page.locator('#tab-chat')).to_be_hidden()
        expect(page.locator('#rumah-panggung')).to_have_attribute('data-keadaan', 'siap', timeout=60000)
        teks = page.locator('body').inner_text()
        r[f'pratinjau-{peran}: tidak ada nama tugas di teks halaman'] = NAMA_TUGAS not in teks
        r[f'pratinjau-{peran}: label kehidupan generik (bukan "Sesi kerja:")'] = 'Sesi kerja:' not in (page.locator('#rumah-kehidupan').inner_text())
        r[f'pratinjau-{peran}: status rumah tanpa nama tugas'] = NAMA_TUGAS not in page.locator('#rumah-status').inner_text()
        r[f'pratinjau-{peran}: panel Aktivitas tidak pernah dimuat'] = page.locator('#agent-info').text_content() == ''
        r[f'pratinjau-{peran}: tab Aktivitas/Pengaturan tersembunyi'] = not page.locator('#rumah-tab-aktivitas').is_visible() and not page.locator('#rumah-tab-pengaturan').is_visible()
        r[f'pratinjau-{peran}: tombol Segarkan/Perlu tersembunyi'] = page.locator('#rumah-segar').is_hidden() and page.locator('#rumah-perlu').is_hidden()
        page.evaluate("window.rumahLifi.panel('aktivitas', true)")
        r[f'pratinjau-{peran}: panel Aktivitas paksa tetap tertutup'] = page.locator('#rumah-panel-aktivitas').is_hidden()
        page.evaluate("bukaAgent('aktivitas')")
        r[f'pratinjau-{peran}: bukaAgent paksa tidak membuka panel'] = page.locator('#agent-modal').is_visible() and page.locator('#rumah-panel-aktivitas').is_hidden()
        page.evaluate("document.getElementById('chat-input').value=''")
        for aksi in ('uang', 'agenda', 'cek', 'kebiasaan', 'santai'):
            page.evaluate(f"window.aksiRumahLifi('{aksi}')")
        r[f'pratinjau-{peran}: draf paksa tidak mengisi chat-input'] = page.locator('#chat-input').input_value() == ''
        sebelum = len(requests)
        page.evaluate("halamanLifi.pilih('rumah')")
        page.locator('.rumah-jelajah').evaluate("el=>{if(!el.open)el.querySelector('summary').click();}")
        page.locator('[data-rumah-jelajah=kopi]').click()
        page.locator('[data-rumah-aksi=seduh]').click()
        page.evaluate("window.rumahLifi.pilih('lifi', true)"); page.locator('[data-rumah-aksi=dekat]').click()
        baru = requests[sebelum:]
        r[f'pratinjau-{peran}: ketuk rumah tidak memanggil /api/agent*'] = not any('/api/agent' in u for _, u in baru)
        r[f'pratinjau-{peran}: /api/rumah-tamu dipanggil (GET)'] = any(m == 'GET' and u.endswith('/api/rumah-tamu') for m, u in requests)
        r[f'pratinjau-{peran}: tidak ada tulis ke /api/ (selain pratinjau)'] = not any(m != 'GET' and '/api/pratinjau' not in u for m, u in requests[awal_pratinjau:])
        page.locator('#agent-modal').screenshot(path=str(out / f'rumah-pratinjau-{peran}.png'))
        page.evaluate("window.aksiRumahLifi('ngobrol')")
        expect(page.locator('#agent-modal')).to_be_hidden()
        r[f'pratinjau-{peran}: ngobrol fokus ke chat'] = page.evaluate("document.activeElement && document.activeElement.id") == 'chat-input'
        page.locator('#btn-kembali-pratinjau').click(); page.wait_for_timeout(2500)
        r[f'pratinjau-{peran}: kembali ke pemilik (pita hilang, tetap masuk)'] = not page.locator('#pita-pratinjau').is_visible() and not page.evaluate(f"document.documentElement.classList.contains('{peran}')") and page.locator('#lock-screen-overlay').is_hidden()
        r[f'pratinjau-{peran}: tanpa galat JS'] = not errors
        if errors: print('pratinjau', peran, 'ERRORS:', errors)
        context.close()
    browser.close()

# bersih-bersih
sql(f"DELETE FROM agent_sesi WHERE tugas_id = '{TID}'; DELETE FROM agent_tugas WHERE tugas_id = '{TID}'; DELETE FROM cache_konteks WHERE kunci = 'rumah_tamu'")
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
