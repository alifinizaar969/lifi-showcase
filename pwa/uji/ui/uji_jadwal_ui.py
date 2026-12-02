# Uji tampilan Jadwal teman (wrangler 8787 + mock.py): lembar Jadwal, tambah/ubah/hapus, kartu di chat, pratinjau hanya-baca, kurangi gerak.
import asyncio, datetime
from playwright.async_api import async_playwright
r = {}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page()
        err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk'); await pg.wait_for_timeout(1500)
        api = lambda u, m='GET', body=None: pg.evaluate("""async ([u,m,b]) => { const r = await fetch(u, {method:m, headers:{'content-type':'application/json'}, body: b ? JSON.stringify(b) : undefined}); return r.json(); }""", [u, m, body])
        for t in (await api('/api/akun-teman'))['akun']: await api('/api/akun-teman/' + t['id'], 'DELETE')
        ida = (await api('/api/akun-teman', 'POST', {'nama': 'Budi', 'sandi': 'sandi-budi-777'}))['id']
        # pemilik tidak melihat baris Jadwal
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500); await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(700)
        r['pemilik: baris Jadwal saya tersembunyi'] = not await pg.locator('#btn-jadwal').is_visible()

        ctx2 = await b.new_context(viewport={'width': 390, 'height': 844}); t = await ctx2.new_page()
        err2 = []; t.on('pageerror', lambda e: err2.append(str(e)))
        await t.goto('http://localhost:8787'); await t.wait_for_timeout(800)
        await t.fill('#input-sandi', 'sandi-budi-777'); await t.click('#btn-masuk'); await t.wait_for_timeout(1500)
        await t.click('#btn-setuju-privasi'); await t.wait_for_timeout(700)
        await t.evaluate('bukaPanel()'); await t.wait_for_timeout(500); await t.click('#btn-pengaturan'); await t.wait_for_timeout(700)
        r['teman: baris Jadwal saya terlihat'] = await t.locator('#btn-jadwal').is_visible()
        await t.click('#btn-jadwal'); await t.wait_for_timeout(800)
        r['lembar terbuka, kosong'] = await t.locator('#jadwal-modal').is_visible() and 'Belum ada jadwal' in await t.locator('#jadwal-daftar').inner_text()
        await t.click('#btn-jadwal-tambah'); await t.wait_for_timeout(400)
        r['form tampil, tombol tambah sembunyi'] = await t.locator('#jadwal-form').is_visible() and not await t.locator('#btn-jadwal-tambah').is_visible()
        r['form baru: tombol Hapus tersembunyi'] = not await t.locator('#btn-jadwal-hapus').is_visible()
        await t.click('#btn-jadwal-simpan'); await t.wait_for_timeout(700)
        r['judul kosong ditolak (toast), form tetap'] = 'Judul' in await t.locator('#pwa-toast-text').inner_text() and await t.locator('#jadwal-form').is_visible()
        besok = (datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))) + datetime.timedelta(days=1)).strftime('%Y-%m-%d')
        await t.fill('#jadwal-judul', 'Kuliah Basis Data'); await t.fill('#jadwal-mulai', besok + 'T09:00'); await t.fill('#jadwal-selesai', besok + 'T10:40'); await t.fill('#jadwal-catatan', 'ruang 3')
        await t.click('#btn-jadwal-simpan'); await t.wait_for_timeout(900)
        teks = await t.locator('#jadwal-daftar').inner_text()
        r['tersimpan: judul, jam 09:00–10:40, catatan'] = 'Kuliah Basis Data' in teks and '09:00–10:40' in teks and 'ruang 3' in teks
        r['form menutup setelah simpan'] = not await t.locator('#jadwal-form').is_visible() and await t.locator('#btn-jadwal-tambah').is_visible()
        await t.screenshot(path='/tmp/jadwal_daftar.png')
        await t.click('.baris-jadwal'); await t.wait_for_timeout(400)
        r['ketuk baris: form berisi data lama + tombol Hapus'] = await t.input_value('#jadwal-judul') == 'Kuliah Basis Data' and await t.input_value('#jadwal-mulai') == besok + 'T09:00' and await t.locator('#btn-jadwal-hapus').is_visible()
        await t.screenshot(path='/tmp/jadwal_form.png')
        await t.fill('#jadwal-judul', 'Kuliah DB'); await t.click('#btn-jadwal-simpan'); await t.wait_for_timeout(900)
        r['ubah judul'] = 'Kuliah DB' in await t.locator('#jadwal-daftar').inner_text()
        await t.click('.baris-jadwal'); await t.wait_for_timeout(300); await t.click('#btn-jadwal-batal'); await t.wait_for_timeout(300)
        r['batal menutup form tanpa mengubah'] = not await t.locator('#jadwal-form').is_visible() and 'Kuliah DB' in await t.locator('#jadwal-daftar').inner_text()
        await t.click('#btn-tutup-jadwal'); await t.wait_for_timeout(500)
        # chat: kartu jadwal
        await t.click('#btn-tutup-pengaturan'); await t.wait_for_timeout(500); await t.evaluate('tutupPanel()'); await t.wait_for_timeout(700)
        await t.fill('#chat-input', f'tolong [[alat:tambah_jadwal {{"judul":"Nongkrong","mulai":"{besok} 19:00"}}]]'); await t.click('#btn-kirim'); await t.wait_for_timeout(2500)
        r['chat: kartu jadwal muncul'] = await t.locator('.kartu-jadwal-chat').count() == 1 and 'Nongkrong' in await t.locator('.kartu-jadwal-chat').inner_text() and 'dicatat' in await t.locator('.kartu-jadwal-chat').inner_text()
        await t.screenshot(path='/tmp/jadwal_chat.png')
        await t.evaluate('bukaPanel()'); await t.wait_for_timeout(500); await t.click('#btn-pengaturan'); await t.wait_for_timeout(600); await t.click('#btn-jadwal'); await t.wait_for_timeout(800)
        r['jadwal dari chat ada di lembar'] = 'Nongkrong' in await t.locator('#jadwal-daftar').inner_text()
        # hapus lewat form
        await t.locator('.baris-jadwal', has_text='Nongkrong').click(); await t.wait_for_timeout(300)
        await t.click('#btn-jadwal-hapus'); await t.wait_for_timeout(400); await t.click('#konf-ya'); await t.wait_for_timeout(900)
        r['hapus: baris hilang, yang lain tetap'] = 'Nongkrong' not in await t.locator('#jadwal-daftar').inner_text() and 'Kuliah DB' in await t.locator('#jadwal-daftar').inner_text()
        # --- Dasbor teman
        await t.click('#btn-tutup-jadwal'); await t.wait_for_timeout(500); await t.click('#btn-tutup-pengaturan'); await t.wait_for_timeout(500); await t.evaluate('tutupPanel()'); await t.wait_for_timeout(500)
        await t.evaluate("fetch('/api/jadwal-saya',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({judul:'Makan siang',mulai:new Date(Date.now()+7*3600*1000).toISOString().slice(0,10)+' 12:00',selesai:new Date(Date.now()+7*3600*1000).toISOString().slice(0,10)+' 13:00'})})"); await t.wait_for_timeout(500)
        r['teman: tombol Dasbor terlihat'] = await t.locator('#btn-dasbor').is_visible()
        await t.click('#btn-dasbor'); await t.wait_for_timeout(1000)
        r['dasbor teman terbuka'] = await t.locator('#tab-dasbor').is_visible() and await t.locator('#dasbor-teman').is_visible()
        r['sapaan memakai nama teman, bukan pemilik'] = 'Budi' in await t.locator('#dasbor-salam').inner_text() and 'raka' not in await t.locator('#tab-dasbor').inner_text()
        r['kartu Hari ini memuat jadwal hari ini'] = 'Makan siang' in await t.locator('#dsb-teman-hari').inner_text()
        r['kartu Mendatang memuat jadwal besok'] = 'Kuliah DB' in await t.locator('#dsb-teman-nanti').inner_text()
        tampak = await t.evaluate("[...document.querySelectorAll('#tab-dasbor > *')].filter(e => e.offsetParent !== null).map(e => e.id || e.className)")
        r['dasbor teman hanya memuat bagiannya (tanpa kartu pemilik)'] = set(tampak) <= {'lembar-pegangan', 'dsb-sapa', 'dasbor-teman'} or all(x in ('lembar-pegangan', 'dsb-sapa', 'dasbor-teman') for x in tampak)
        await t.screenshot(path='/tmp/jadwal_dasbor.png')
        await t.click('#btn-dsb-atur'); await t.wait_for_timeout(800)
        r['Atur jadwal membuka lembar Jadwal di atas Dasbor'] = await t.locator('#jadwal-modal').is_visible() and 'Kuliah DB' in await t.locator('#jadwal-daftar').inner_text()
        await t.click('#btn-tutup-jadwal'); await t.wait_for_timeout(500)
        r['teman: tanpa galat JS'] = not err2

        # --- pratinjau pemilik: hanya baca
        await api('/api/pratinjau', 'POST', {'untuk': ida}); await pg.reload(); await pg.wait_for_timeout(1800)
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500); await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(700)
        await pg.click('#btn-jadwal'); await pg.wait_for_timeout(900)
        r['pratinjau: pemilik melihat jadwal teman'] = 'Kuliah DB' in await pg.locator('#jadwal-daftar').inner_text()
        r['pratinjau: tombol tambah tersembunyi, baris nonaktif'] = not await pg.locator('#btn-jadwal-tambah').is_visible() and await pg.locator('.baris-jadwal').first.is_disabled()
        await pg.screenshot(path='/tmp/jadwal_pratinjau.png')
        await pg.click('#btn-tutup-jadwal'); await pg.wait_for_timeout(500); await pg.click('#btn-tutup-pengaturan'); await pg.wait_for_timeout(500); await pg.evaluate('tutupPanel()'); await pg.wait_for_timeout(500)
        await pg.click('#btn-dasbor'); await pg.wait_for_timeout(1000)
        r['pratinjau: pemilik melihat Dasbor teman'] = await pg.locator('#dasbor-teman').is_visible() and 'Budi' in await pg.locator('#dasbor-salam').inner_text()
        await api('/api/pratinjau', 'DELETE')

        # --- kurangi gerak
        ctx3 = await b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce'); k = await ctx3.new_page()
        await k.goto('http://localhost:8787'); await k.wait_for_timeout(800)
        await k.fill('#input-sandi', 'sandi-budi-777'); await k.click('#btn-masuk'); await k.wait_for_timeout(1500)
        await k.evaluate('bukaPanel()'); await k.wait_for_timeout(500); await k.click('#btn-pengaturan'); await k.wait_for_timeout(700); await k.click('#btn-jadwal'); await k.wait_for_timeout(600)
        await k.evaluate('tutupPanel()')
        r['kurangi gerak: tanpa animasi baris jadwal'] = await k.evaluate("getComputedStyle(document.querySelector('.baris-jadwal')).animationName") == 'none'
        r['pemilik: tanpa galat JS'] = not err
        await api('/api/akun-teman/' + ida, 'DELETE')
        await b.close()
asyncio.run(main())
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
