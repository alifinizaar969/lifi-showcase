# Uji tampilan Mode ngobrol (wrangler 8788 + mock.py): pengalih di menu +, penanda di balasan, mode tersimpan.
import asyncio, os
from playwright.async_api import async_playwright
B = os.environ.get('LIFI_URL', 'http://localhost:8788')
r = {}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page()
        err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto(B); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk'); await pg.wait_for_timeout(1500)
        await pg.click('#btn-sesuaikan'); await pg.wait_for_timeout(400)
        r['pengalih ada di Sesuaikan, bawaan Otomatis'] = (await pg.locator('#ngobrol-label').inner_text()).strip() == 'Otomatis'
        await pg.click('#btn-ngobrol'); await pg.wait_for_timeout(300)
        r['sekali ketuk: Selalu'] = (await pg.locator('#ngobrol-label').inner_text()).strip() == 'Selalu'
        await pg.screenshot(path='/tmp/ngobrol_menu.png')
        await pg.keyboard.press('Escape'); await pg.mouse.click(200, 300); await pg.wait_for_timeout(300)
        await pg.fill('#chat-input', 'aku lagi galau banget'); await pg.click('#btn-kirim'); await pg.wait_for_timeout(3500)
        r['penanda "mode ngobrol" tampil di balasan'] = await pg.locator('.penanda-ngobrol').count() == 1
        await pg.screenshot(path='/tmp/ngobrol_balasan.png')
        await pg.click('#btn-sesuaikan'); await pg.wait_for_timeout(300); await pg.click('#btn-ngobrol'); await pg.wait_for_timeout(300)
        r['ketuk lagi: Mati'] = (await pg.locator('#ngobrol-label').inner_text()).strip() == 'Mati'
        await pg.reload(); await pg.wait_for_timeout(1500)
        await pg.click('#btn-sesuaikan'); await pg.wait_for_timeout(300)
        r['pilihan tersimpan setelah muat ulang'] = (await pg.locator('#ngobrol-label').inner_text()).strip() == 'Mati'
        r['tanpa galat JS'] = not err
        await b.close()
asyncio.run(main())
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
