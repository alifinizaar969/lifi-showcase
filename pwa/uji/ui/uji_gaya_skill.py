import asyncio
from playwright.async_api import async_playwright, expect
async def kirim(pg, t, tunggu=2200):
    await pg.fill('#chat-input', t); await pg.click('#btn-kirim'); await pg.wait_for_timeout(tunggu)
    return await pg.locator('.lifi-isi').last.inner_text()
async def atur_skill(pg, nyala):
    await pg.evaluate('bukaPanel()'); await pg.click('#btn-pengaturan'); await pg.evaluate("document.querySelectorAll('#settings-modal .baris-lipat').forEach(x=>x.classList.add('buka'))"); await pg.wait_for_timeout(500); await pg.click('#btn-ke-memori'); await pg.wait_for_timeout(500); await pg.click('#sub-skill'); await pg.wait_for_timeout(800)
    n = await pg.locator('[data-skill-alih]').count()
    for i in range(n):
        sw = pg.locator('[data-skill-alih]').nth(i)
        if (await sw.get_attribute('aria-checked') == 'true') != nyala: await sw.click(); await pg.wait_for_timeout(150)
    await pg.evaluate("gantiTab('chat')"); await pg.wait_for_timeout(400)
    return n
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)).new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
        r = {}
        # layar kunci: pose berbalik dan ikon
        r['pose login berbalik'] = await pg.locator('#lock-mascot-slot img[data-pose-nama="pengaturan-terbalik"]').count() == 1
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.wait_for_timeout(150); await pg.click('#btn-masuk')
        await expect(pg.locator('#lock-screen-overlay')).to_be_hidden(timeout=5000)
        await atur_skill(pg, True)
        # mode Skena
        await pg.evaluate("localStorage.setItem('lifi_mode','skena')"); await pg.reload(); await pg.wait_for_timeout(1200)
        t = await kirim(pg, 'cek gaya'); r['gaya skena terkirim'] = 'GAYA=skena' in t; r['prompt ada bercanda'] = 'BERCANDA=ya' in t; r['prompt ada daftar belum ada'] = 'BELUMADA=ya' in t
        # mode Santri
        await pg.evaluate("localStorage.setItem('lifi_mode','santri')"); await pg.reload(); await pg.wait_for_timeout(1200)
        t = await kirim(pg, 'cek gaya'); r['gaya santri terkirim'] = 'GAYA=santri' in t
        # skill otomatis: pemicu "rencana" -> pakai_skill -> lencana + jawaban
        t = await kirim(pg, 'aku punya rencana beli laptop baru', 3500)
        r['skill otomatis lencana'] = await pg.locator('.lifi-skill-wadah').last.inner_text() != ''
        r['skill jawaban lanjut'] = 'Titik lemah' in t
        # pesan ringan tidak memicu skill
        await kirim(pg, 'halo'); r['sapaan tanpa skill'] = (await pg.locator('.lifi-skill-wadah').last.inner_text()).strip() == ''
        # toggle skill mati -> tidak dipakai
        n = await atur_skill(pg, False); r['jumlah skill 16+'] = n >= 16
        await pg.evaluate('bukaPanel()'); await pg.click('#btn-obrolan-baru'); await pg.wait_for_timeout(400)
        t = await kirim(pg, 'aku punya rencana beli motor', 3500)
        r['skill mati tidak dipakai'] = (await pg.locator('.lifi-skill-wadah').last.inner_text()).strip() == ''
        await atur_skill(pg, True)  # pulihkan supaya uji lain tidak terganggu
        print(r); print('GAGAL:', [k for k, v in r.items() if not v]); print('errors', errs)
        await b.close()
asyncio.run(main())
