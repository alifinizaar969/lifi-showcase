# Uji tampilan Akun Pasangan (wrangler 8787 + mock.py): kelola dari Profil, masuk sebagai pasangan, kartu privasi, chat, dasbor tanpa uang, bagian pemilik tersembunyi.
# Pola uji_teman_ui.py: Playwright, viewport 390x844, dua konteks, dict r + print OK/GAGAL.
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
        for t in (await api('/api/akun-pasangan'))['akun']: await api('/api/akun-pasangan/' + t['id'], 'DELETE')
        # --- pemilik: lembar Akun pasangan
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500); await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(700)
        r['pemilik melihat baris Akun pasangan'] = await pg.locator('#btn-akun-pasangan').is_visible()
        await pg.click('#btn-akun-pasangan'); await pg.wait_for_timeout(700)
        r['lembar Akun pasangan terbuka'] = await pg.locator('#pasangan-modal').is_visible()
        r['kosong: ajakan tambah'] = 'Belum ada akun pasangan' in await pg.locator('#pasangan-daftar').inner_text()
        r['peringatan kunci AI tidak muncul (kunci uji ada)'] = not await pg.locator('#pasangan-peringatan').is_visible()
        await pg.click('#btn-pasangan-tambah'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'Dinda Lestari'); await pg.click('#konf-ya'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'pendek'); await pg.click('#konf-ya'); await pg.wait_for_timeout(700)
        r['sandi pendek ditolak lewat toast'] = '8' in await pg.locator('#pwa-toast-text').inner_text()
        await pg.click('#btn-pasangan-tambah'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'Dinda Lestari'); await pg.click('#konf-ya'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'sandi-pasangan-123'); await pg.click('#konf-ya'); await pg.wait_for_timeout(900)
        r['akun Dinda Lestari tampil'] = 'Dinda Lestari' in await pg.locator('#pasangan-daftar').inner_text()
        r['nilai di baris Profil'] = 'Aktif' in await pg.locator('#nilai-akun-pasangan').inner_text()
        await pg.screenshot(path='/tmp/pasangan_lembar.png')
        # --- pasangan: konteks terpisah (cookie sendiri)
        ctx2 = await b.new_context(viewport={'width': 390, 'height': 844}); t = await ctx2.new_page()
        err2 = []; t.on('pageerror', lambda e: err2.append(str(e)))
        dikirim = []
        t.on('request', lambda q: dikirim.append(q.url) if '/api/' in q.url else None)
        await t.goto('http://localhost:8787'); await t.wait_for_timeout(800)
        await t.fill('#input-sandi', 'sandi-pasangan-123'); await t.click('#btn-masuk'); await t.wait_for_timeout(1500)
        r['pasangan masuk (kunci hilang)'] = await t.locator('#lock-screen-overlay').is_hidden()
        r['kelas pasangan aktif'] = await t.evaluate("document.documentElement.classList.contains('pasangan')")
        r['kartu privasi muncul di awal'] = await t.locator('#privasi-pasangan-modal').is_visible()
        r['kartu privasi baru: Raka bisa membaca'] = 'Raka bisa membacanya' in await t.locator('#privasi-pasangan-modal').inner_text()
        r['kartu privasi baru: tanpa janji lama'] = 'hanya kamu yang bisa membukanya' not in await t.locator('#privasi-pasangan-modal').inner_text()
        await t.screenshot(path='/tmp/pasangan_privasi.png')
        await t.click('#btn-setuju-pasangan'); await t.wait_for_timeout(700)
        r['kartu privasi tertutup'] = await t.locator('#privasi-pasangan-modal').is_hidden()
        # persetujuan ulang setelah kartu diganti (migrasi 0026): kartu muncul lagi, setuju menutupnya
        d1("UPDATE akun_pasangan SET setuju_privasi = 0")
        await t.reload(); await t.wait_for_timeout(1500)
        r['setuju ulang: kartu muncul lagi setelah reset'] = await t.locator('#privasi-pasangan-modal').is_visible()
        r['setuju ulang: teks baru tampil'] = 'Raka bisa membacanya' in await t.locator('#privasi-pasangan-modal').inner_text()
        await t.screenshot(path='/tmp/pasangan_privasi_baru.png')
        await t.click('#btn-setuju-pasangan'); await t.wait_for_timeout(700)
        r['setuju ulang: kartu tertutup lagi'] = await t.locator('#privasi-pasangan-modal').is_hidden()
        r['sapaan memakai kekasih bos'] = 'kekasih bos' in await t.locator('.hero-salam h1').inner_text()
        await t.fill('#chat-input', 'halo cari-web'); await t.click('#btn-kirim'); await t.wait_for_timeout(2500)
        isi = await t.locator('#chat-box').inner_text() if await t.locator('#chat-box').count() else await t.inner_text('body')
        r['balasan Claude pasangan muncul'] = 'PASANGAN' in isi and 'cari=True' in isi
        r['tanpa kebocoran uang'] = 'bocor=False' in isi
        r['sumber web tampil'] = 'contoh.test' in isi
        await t.screenshot(path='/tmp/pasangan_chat.png')
        r['riwayat pasangan terisi'] = await t.evaluate("fetch('/api/obrolan').then(r=>r.json()).then(d=>d.obrolan.length>=1)")
        # bagian pemilik tersembunyi
        await t.evaluate('bukaPanel()'); await t.wait_for_timeout(500)
        r['panel: Notifikasi dan Agent tersembunyi, Cari juga tersembunyi'] = not await t.locator('#btn-notif').is_visible() and not await t.locator('#btn-ke-agent').is_visible() and not await t.locator('#btn-cari-panel').is_visible()
        r['tombol Dasbor tampil'] = await t.locator('#btn-dasbor').is_visible()
        # dasbor pasangan: dua kartu uang terkunci, bukan angka (tutup panel dulu: tirai #tutup-panel menutupi tombol Dasbor di kepala)
        await t.evaluate('tutupPanel()'); await t.wait_for_timeout(300)
        await t.click('#btn-dasbor'); await t.wait_for_timeout(1500)
        r['dasbor pasangan terbuka'] = await t.locator('#dasbor-pasangan').is_visible()
        dsb = await t.locator('#dasbor-pasangan').inner_text()
        r['dua kartu uang terkunci'] = dsb.count(KUNCI) >= 2
        r['dasbor tanpa angka uang'] = '412500' not in dsb and 'Bank BRI' not in dsb
        r['linimasa pemilik tersembunyi'] = not await t.locator('#linimasa').is_visible()
        await t.screenshot(path='/tmp/pasangan_dasbor.png')
        await t.evaluate('tutupDasbor()'); await t.wait_for_timeout(500)
        await t.evaluate('bukaPanel()'); await t.wait_for_timeout(500)
        await t.click('#btn-pengaturan'); await t.wait_for_timeout(700)
        for h in await t.locator('#settings-modal .kepala-lipat').all():
            if await h.is_visible() and await h.get_attribute('aria-expanded') == 'false': await h.click(); await t.wait_for_timeout(120)
        r['Profil: kepala memakai kekasih bos'] = 'kekasih bos' in await t.locator('#profil-kepala-nama').inner_text()
        r['Profil: Memori/Skill/Akun teman/Akun pasangan/Model/Passkey tersembunyi'] = not any([await t.locator(x).is_visible() for x in ['#btn-ke-memori', '#btn-ke-skill', '#btn-akun-teman', '#btn-akun-pasangan', '#pengaturan-model', '#btn-passkey-tambah']])
        r['pasangan tak memanggil rute pemilik di server'] = not any(x for x in dikirim if any(k in x for k in ['/api/dasbor', '/api/memori', '/api/agent', '/api/skills', '/api/jadwal', '/api/akun-teman', '/api/akun-pasangan', '/api/ibu']))
        # keluar
        await t.evaluate('bukaPengaturan()'); await t.wait_for_timeout(700); await t.click('#btn-keluar'); await t.wait_for_timeout(1500)
        r['keluar: kembali ke kunci'] = await t.locator('#lock-screen-overlay').is_visible()
        r['tanpa galat js (pemilik)'] = not err
        r['tanpa galat js (pasangan)'] = not err2
        for tt in (await api('/api/akun-pasangan'))['akun']: await api('/api/akun-pasangan/' + tt['id'], 'DELETE')
        await b.close()
    for k, v in r.items(): print('OK ' if v else 'GAGAL', k)
    print('SEMUA OK' if all(r.values()) else 'ADA YANG GAGAL', err, err2)
asyncio.run(main())
