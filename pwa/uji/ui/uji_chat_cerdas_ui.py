# Uji tampilan chat lebih cerdas (wrangler 8788 + mock.py): jejak alat di gelembung (juga setelah dibuka ulang), pilihan model Otomatis, biaya chat.
import asyncio, datetime, os
from playwright.async_api import async_playwright
B = os.environ.get('LIFI_URL', 'http://localhost:8788')
r = {}
hari = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)).strftime('%Y-%m-%d')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page()
        err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto(B); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk'); await pg.wait_for_timeout(1500)
        await pg.fill('#chat-input', f'[[claude:lihat_jadwal {{"tanggal":"{hari}"}}]]'); await pg.click('#btn-kirim'); await pg.wait_for_timeout(3000)
        r['jejak "📅 kalender dicek" tampil di gelembung'] = '📅 kalender dicek' in await pg.locator('.lifi-alat').last.inner_text()
        await pg.screenshot(path='/tmp/chat_jejak.png')
        await pg.reload(); await pg.wait_for_timeout(2000)
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(800)
        await pg.locator('[data-aksi="buka"]:visible').first.click(force=True); await pg.wait_for_timeout(1500)
        await pg.evaluate('tutupPanel()'); await pg.wait_for_timeout(500)
        r['jejak tetap ada setelah obrolan dibuka ulang'] = await pg.locator('.lifi-alat', has_text='kalender dicek').count() >= 1
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(600); await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(800)
        await pg.locator('#pengaturan-model .kepala-lipat').click(); await pg.wait_for_timeout(500)
        r['kartu model Otomatis ada dan terpilih'] = await pg.locator('[data-model="otomatis"]').get_attribute('aria-pressed') == 'true'
        r['label model: Otomatis'] = (await pg.locator('#profil-model').inner_text()).strip() == 'Otomatis'
        await pg.screenshot(path='/tmp/chat_model.png')
        await pg.click('[data-model="haiku"]'); await pg.wait_for_timeout(800)
        r['ganti ke Haiku'] = (await pg.locator('#profil-model').inner_text()).strip() == 'Haiku'
        await pg.click('[data-model="otomatis"]'); await pg.wait_for_timeout(800)
        r['kembali ke Otomatis'] = (await pg.locator('#profil-model').inner_text()).strip() == 'Otomatis'
        r['status pagu Sonnet tampil'] = 'dari $' in await pg.locator('#pagu-status').inner_text()
        await pg.click('#btn-pagu'); await pg.wait_for_timeout(400); await pg.fill('#konf-input', '7'); await pg.click('#konf-ya'); await pg.wait_for_timeout(800)
        r['pagu diubah lewat Profil'] = 'dari $7' in await pg.locator('#pagu-status').inner_text()
        await pg.screenshot(path='/tmp/chat_pagu.png')
        await pg.click('#btn-pagu'); await pg.wait_for_timeout(400); await pg.fill('#konf-input', '5'); await pg.click('#konf-ya'); await pg.wait_for_timeout(800)
        r['baris biaya AI menampilkan angka'] = (await pg.locator('#profil-biaya').inner_text()).startswith('$')
        r['tanpa galat JS'] = not err
        await b.close()
asyncio.run(main())
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
