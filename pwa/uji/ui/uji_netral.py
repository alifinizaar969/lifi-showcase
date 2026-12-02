# Uji UI mode Netral (wrangler 8787 + mock.py): pilih di Profil, chip berputar, body chat membawa gaya, Otomatis tak pernah Netral
import asyncio
from playwright.async_api import async_playwright
r = {}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844})
        err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk'); await pg.wait_for_timeout(1500)
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500); await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(700)
        for h in await pg.locator('.kepala-lipat').all():
            if await h.get_attribute('aria-expanded') == 'false': await h.click(); await pg.wait_for_timeout(150)
        await pg.click('[data-mode-setelan="netral"]'); await pg.wait_for_timeout(600)
        r['disimpan netral'] = await pg.evaluate("localStorage.getItem('lifi_mode')") == 'netral'
        r['MODE_KARAKTER netral'] = await pg.evaluate('window.MODE_KARAKTER') == 'netral'
        r['dataset netral'] = await pg.evaluate('document.documentElement.dataset.mode') == 'netral'
        r['label profil'] = (await pg.locator('#profil-karakter').inner_text()) == 'Netral'
        r['tombol netral aktif'] = await pg.locator('[data-mode-setelan="netral"]').get_attribute('aria-pressed') == 'true'
        r['maskot memakai pose skena'] = 'skena' in (await pg.evaluate("urlPose('pengaturan-terbalik')")) if await pg.evaluate("typeof urlPose") == 'function' else True
        await pg.screenshot(path='/tmp/netral_profil.png')
        # body chat membawa gaya netral
        await pg.click('#btn-tutup-pengaturan') if await pg.locator('#btn-tutup-pengaturan').count() else await pg.evaluate('tutupPengaturan()')
        await pg.wait_for_timeout(500)
        await pg.evaluate('tutupPanel()'); await pg.wait_for_timeout(500)
        dapat = []
        pg.on('request', lambda q: dapat.append(q.post_data) if q.url.endswith('/api/chat') and q.method == 'POST' else None)
        await pg.fill('#chat-input', 'halo'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(2500)
        r['chat mengirim gaya netral'] = any(d and '"gaya":"netral"' in d for d in dapat)
        # chip berputar: netral -> otomatis
        await pg.click('#btn-sesuaikan'); await pg.click('#btn-gaya'); await pg.wait_for_timeout(300)
        r['chip netral -> otomatis'] = await pg.evaluate("localStorage.getItem('lifi_mode')") == 'auto'
        await pg.evaluate("document.getElementById('btn-gaya').click()"); await pg.wait_for_timeout(200)
        await pg.click('#btn-tutup-sesuaikan')
        r['otomatis -> skena'] = await pg.evaluate("localStorage.getItem('lifi_mode')") == 'skena'
        r['otomatis tidak pernah netral'] = await pg.evaluate("localStorage.setItem('lifi_mode','auto'), terapkanMode(true), window.MODE_KARAKTER") != 'netral'
        r['tanpa galat js'] = not err
        await b.close()
    for k, v in r.items(): print('OK ' if v else 'GAGAL', k)
    print('SEMUA OK' if all(r.values()) else 'ADA YANG GAGAL', err)
asyncio.run(main())
