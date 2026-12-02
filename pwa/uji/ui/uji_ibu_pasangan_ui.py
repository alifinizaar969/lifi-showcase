# Uji tampilan Akun Ibu Pasangan (wrangler 8787 + mock.py): kelola dari Profil, masuk sebagai Ibu Dinda, kartu privasi, chat, dasbor tanpa uang, bagian pemilik tersembunyi.
# Pola uji_pasangan_ui.py: Playwright, viewport 390x844, dua konteks, dict r + print OK/GAGAL. Peran ini BERBEDA dari peran 'ibu' (ibu raka).
import asyncio, subprocess
from playwright.async_api import async_playwright
r = {}
KUNCI = 'maaf yaa, hanya bos yang bisa membuka'
def d1(sql):
    subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--json', '--command', sql], capture_output=True, text=True, cwd='..')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page()
        err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk'); await pg.wait_for_timeout(1500)
        api = lambda u, m='GET', body=None: pg.evaluate("""async ([u,m,b]) => { const r = await fetch(u, {method:m, headers:{'content-type':'application/json'}, body: b ? JSON.stringify(b) : undefined}); return r.json(); }""", [u, m, body])
        for t in (await api('/api/akun-ibu-pasangan'))['akun']: await api('/api/akun-ibu-pasangan/' + t['id'], 'DELETE')
        # --- pemilik: lembar Akun ibu pasangan
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500); await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(700)
        r['pemilik melihat baris Akun ibu pasangan'] = await pg.locator('#btn-akun-ibu-pasangan').is_visible()
        await pg.click('#btn-akun-ibu-pasangan'); await pg.wait_for_timeout(700)
        r['lembar Akun ibu pasangan terbuka'] = await pg.locator('#ibu-pasangan-modal').is_visible()
        r['kosong: ajakan tambah'] = 'Belum ada akun ibu pasangan' in await pg.locator('#ibu-pasangan-daftar').inner_text()
        r['peringatan kunci AI tidak muncul (kunci uji ada)'] = not await pg.locator('#ibu-pasangan-peringatan').is_visible()
        await pg.click('#btn-ibu-pasangan-tambah'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'Sri Wahyuni'); await pg.click('#konf-ya'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'pendek'); await pg.click('#konf-ya'); await pg.wait_for_timeout(700)
        r['sandi pendek ditolak lewat toast'] = '8' in await pg.locator('#pwa-toast-text').inner_text()
        await pg.click('#btn-ibu-pasangan-tambah'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'Sri Wahyuni'); await pg.click('#konf-ya'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'sandi-ibu-pasangan-123'); await pg.click('#konf-ya'); await pg.wait_for_timeout(900)
        r['akun Sri Wahyuni tampil'] = 'Sri Wahyuni' in await pg.locator('#ibu-pasangan-daftar').inner_text()
        r['nilai di baris Profil'] = 'Aktif' in await pg.locator('#nilai-akun-ibu-pasangan').inner_text()
        await pg.screenshot(path='/tmp/ibu_pasangan_lembar.png')
        # --- Ibu Dinda: konteks terpisah (cookie sendiri)
        ctx2 = await b.new_context(viewport={'width': 390, 'height': 844}); t = await ctx2.new_page()
        err2 = []; t.on('pageerror', lambda e: err2.append(str(e)))
        dikirim = []
        t.on('request', lambda q: dikirim.append(q.url) if '/api/' in q.url else None)
        await t.goto('http://localhost:8787'); await t.wait_for_timeout(800)
        await t.fill('#input-sandi', 'sandi-ibu-pasangan-123'); await t.click('#btn-masuk'); await t.wait_for_timeout(1500)
        r['Ibu Dinda masuk (kunci hilang)'] = await t.locator('#lock-screen-overlay').is_hidden()
        r['kelas ibu-pasangan aktif'] = await t.evaluate("document.documentElement.classList.contains('ibu-pasangan')")
        r['kartu privasi muncul di awal'] = await t.locator('#privasi-ibu-pasangan-modal').is_visible()
        r['kartu privasi: Raka bisa membaca'] = 'Raka bisa membacanya' in await t.locator('#privasi-ibu-pasangan-modal').inner_text()
        r['kartu privasi: obrolan tersimpan'] = 'Obrolan Ibu di sini tersimpan' in await t.locator('#privasi-ibu-pasangan-modal').inner_text()
        r['kartu privasi: uang tidak terlihat'] = 'tidak bisa Ibu lihat' in await t.locator('#privasi-ibu-pasangan-modal').inner_text()
        await t.screenshot(path='/tmp/ibu_pasangan_privasi.png')
        await t.click('#btn-setuju-ibu-pasangan'); await t.wait_for_timeout(700)
        r['kartu privasi tertutup'] = await t.locator('#privasi-ibu-pasangan-modal').is_hidden()
        # persetujuan ulang setelah reset: kartu muncul lagi, setuju menutupnya
        d1("UPDATE akun_ibu_pasangan SET setuju_privasi = 0")
        await t.reload(); await t.wait_for_timeout(1500)
        r['setuju ulang: kartu muncul lagi setelah reset'] = await t.locator('#privasi-ibu-pasangan-modal').is_visible()
        r['setuju ulang: teks baru tampil'] = 'Raka bisa membacanya' in await t.locator('#privasi-ibu-pasangan-modal').inner_text()
        await t.screenshot(path='/tmp/ibu_pasangan_privasi_baru.png')
        await t.click('#btn-setuju-ibu-pasangan'); await t.wait_for_timeout(700)
        r['setuju ulang: kartu tertutup lagi'] = await t.locator('#privasi-ibu-pasangan-modal').is_hidden()
        r['sapaan memakai Ibu Dinda'] = 'Ibu Dinda' in await t.locator('.hero-salam h1').inner_text()
        r['chips tanpa "Uangnya cukup?"'] = 'Uangnya cukup?' not in await t.inner_text('body')
        await t.fill('#chat-input', 'halo cari-web'); await t.click('#btn-kirim'); await t.wait_for_timeout(2500)
        isi = await t.locator('#chat-box').inner_text() if await t.locator('#chat-box').count() else await t.inner_text('body')
        r['balasan Claude Ibu Dinda muncul'] = 'IBU-PASANGAN' in isi and 'cari=True' in isi
        r['tanpa kebocoran uang'] = 'bocor=False' in isi
        r['sumber web tampil'] = 'contoh.test' in isi
        await t.screenshot(path='/tmp/ibu_pasangan_chat.png')
        r['riwayat Ibu Dinda terisi'] = await t.evaluate("fetch('/api/obrolan').then(r=>r.json()).then(d=>d.obrolan.length>=1)")
        # bagian pemilik tersembunyi
        await t.evaluate('bukaPanel()'); await t.wait_for_timeout(500)
        r['panel: Notifikasi dan Agent tersembunyi, Cari juga tersembunyi'] = not await t.locator('#btn-notif').is_visible() and not await t.locator('#btn-ke-agent').is_visible() and not await t.locator('#btn-cari-panel').is_visible()
        r['tombol Dasbor tampil'] = await t.locator('#btn-dasbor').is_visible()
        # dasbor Ibu Dinda: dua kartu uang terkunci, bukan angka (tutup panel dulu: tirai #tutup-panel menutupi tombol Dasbor di kepala)
        await t.evaluate('tutupPanel()'); await t.wait_for_timeout(300)
        await t.click('#btn-dasbor'); await t.wait_for_timeout(1500)
        r['dasbor Ibu Dinda terbuka'] = await t.locator('#dasbor-ibu-pasangan').is_visible()
        dsb = await t.locator('#dasbor-ibu-pasangan').inner_text()
        r['dua kartu uang terkunci'] = dsb.count(KUNCI) >= 2
        r['dasbor tanpa angka uang'] = '412500' not in dsb and 'Bank BRI' not in dsb
        r['dasbor Ibu dan dasbor pasangan tersembunyi'] = not await t.locator('#dasbor-ibu').is_visible() and not await t.locator('#dasbor-pasangan').is_visible()
        r['linimasa pemilik tersembunyi'] = not await t.locator('#linimasa').is_visible()
        await t.screenshot(path='/tmp/ibu_pasangan_dasbor.png')
        await t.evaluate('tutupDasbor()'); await t.wait_for_timeout(500)
        await t.evaluate('bukaPanel()'); await t.wait_for_timeout(500)
        await t.click('#btn-pengaturan'); await t.wait_for_timeout(700)
        for h in await t.locator('#settings-modal .kepala-lipat').all():
            if await h.is_visible() and await h.get_attribute('aria-expanded') == 'false': await h.click(); await t.wait_for_timeout(120)
        r['Profil: kepala memakai Ibu Dinda'] = 'Ibu Dinda' in await t.locator('#profil-kepala-nama').inner_text()
        r['Profil: Memori/Skill/Akun teman/Akun pasangan/Akun ibu pasangan/Model/Passkey tersembunyi'] = not any([await t.locator(x).is_visible() for x in ['#btn-ke-memori', '#btn-ke-skill', '#btn-akun-teman', '#btn-akun-pasangan', '#btn-akun-ibu-pasangan', '#pengaturan-model', '#btn-passkey-tambah']])
        r['Ibu Dinda tak memanggil rute pemilik di server'] = not any(x for x in dikirim if any(k in x for k in ['/api/dasbor', '/api/memori', '/api/agent', '/api/skills', '/api/jadwal', '/api/akun-teman', '/api/akun-pasangan', '/api/akun-ibu-pasangan', '/api/pasangan'])) and not any(x.split('?')[0].endswith('/api/ibu') for x in dikirim)
        # keluar
        await t.evaluate('bukaPengaturan()'); await t.wait_for_timeout(700); await t.click('#btn-keluar'); await t.wait_for_timeout(1500)
        r['keluar: kembali ke kunci'] = await t.locator('#lock-screen-overlay').is_visible()
        r['tanpa galat js (pemilik)'] = not err
        r['tanpa galat js (Ibu Dinda)'] = not err2
        for tt in (await api('/api/akun-ibu-pasangan'))['akun']: await api('/api/akun-ibu-pasangan/' + tt['id'], 'DELETE')
        await b.close()
    for k, v in r.items(): print('OK ' if v else 'GAGAL', k)
    print('SEMUA OK' if all(r.values()) else 'ADA YANG GAGAL', err, err2)
asyncio.run(main())
