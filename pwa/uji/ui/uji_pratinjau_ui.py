# Uji tampilan pratinjau akun + kartu privasi baru (wrangler 8787 + mock.py).
import asyncio, json, subprocess
from playwright.async_api import async_playwright
r = {}
def d1(sql): subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--command', sql], capture_output=True, text=True, cwd='..')
async def masuk(pg, sandi):
    await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
    await pg.fill('#input-sandi', sandi); await pg.click('#btn-masuk'); await pg.wait_for_timeout(1500)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page()
        err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        reqs = []; pg.on('request', lambda req: reqs.append(req.url))
        await masuk(pg, 'sandi-uji-123')
        api = lambda u, m='GET', body=None: pg.evaluate("""async ([u,m,b]) => { const r = await fetch(u, {method:m, headers:{'content-type':'application/json'}, body: b ? JSON.stringify(b) : undefined}); return r.json().catch(() => ({})); }""", [u, m, body])
        for t in (await api('/api/akun-teman'))['akun']: await api('/api/akun-teman/' + t['id'], 'DELETE')
        await api('/api/akun-teman', 'POST', {'nama': 'Budi', 'sandi': 'sandi-budi-777'})
        for t in (await api('/api/akun-pasangan'))['akun']: await api('/api/akun-pasangan/' + t['id'], 'DELETE')
        await api('/api/akun-pasangan', 'POST', {'nama': 'Dinda Lestari', 'sandi': 'sandi-pasangan-777'})
        for t in (await api('/api/akun-ibu-pasangan'))['akun']: await api('/api/akun-ibu-pasangan/' + t['id'], 'DELETE')
        await api('/api/akun-ibu-pasangan', 'POST', {'nama': 'Sri Wahyuni', 'sandi': 'sandi-ibu-pasangan-777'})
        d1("DELETE FROM pengaturan WHERE kunci = 'ibu:privasi'")

        # --- pemilik: baris + lembar pilih
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500); await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(700)
        r['pemilik melihat baris Pratinjau akun'] = await pg.locator('#btn-pratinjau').is_visible()
        r['pita tersembunyi untuk pemilik'] = not await pg.locator('#pita-pratinjau').is_visible()
        await pg.click('#btn-pratinjau'); await pg.wait_for_timeout(800)
        daftar = await pg.locator('#pratinjau-daftar').inner_text()
        r['lembar pilih: Ibu dan Budi'] = 'Ibu' in daftar and 'Budi' in daftar
        r['lembar pilih: kekasih bos dan Ibu Dinda'] = 'kekasih bos' in daftar and 'Ibu Dinda' in daftar
        await pg.screenshot(path='/tmp/pratinjau_pilih.png')

        # --- pratinjau Ibu
        await pg.locator('#pratinjau-daftar [data-untuk="ibu"]').click(); await pg.wait_for_timeout(2500)
        r['pita: Pratinjau akun Ibu'] = await pg.locator('#pita-pratinjau').is_visible() and 'akun Ibu' in await pg.locator('#pita-teks').inner_text()
        r['tampilan Ibu aktif'] = await pg.evaluate("document.documentElement.classList.contains('ibu') && document.documentElement.classList.contains('pratinjau')")
        r['kartu Ibu tidak muncul di pratinjau'] = not await pg.locator('#privasi-ibu-modal').is_visible()
        await pg.evaluate('bukaPengaturan()'); await pg.wait_for_timeout(700)
        r['Keluar disembunyikan saat pratinjau'] = not await pg.locator('#btn-keluar').is_visible()
        await pg.evaluate('tutupPengaturan()'); await pg.wait_for_timeout(500)
        # iPhone: area aman atas ~59px (jam/poni). Pita harus berada di bawahnya dan tombol Kembali harus bisa diketuk
        await pg.add_style_tag(content='.pita-pratinjau { --aman-atas: 59px !important; }')
        await pg.wait_for_timeout(200)
        kotak = await pg.locator('#btn-kembali-pratinjau').bounding_box()
        r['pita: tombol Kembali di bawah area aman iPhone'] = kotak is not None and kotak['y'] >= 59
        r['pita: tombol Kembali tidak tertutup'] = await pg.evaluate("(() => { const b = document.getElementById('btn-kembali-pratinjau').getBoundingClientRect(); const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!e && (e.id === 'btn-kembali-pratinjau' || e.closest('#btn-kembali-pratinjau') !== null); })()")
        await pg.screenshot(path='/tmp/pratinjau_ibu.png')
        await pg.click('#btn-kembali-pratinjau'); await pg.wait_for_timeout(2500)
        r['kembali: pita hilang, tampilan pemilik'] = not await pg.locator('#pita-pratinjau').is_visible() and not await pg.evaluate("document.documentElement.classList.contains('ibu')")

        # --- pratinjau teman
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500); await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(700)
        await pg.click('#btn-pratinjau'); await pg.wait_for_timeout(800)
        budi_id = [t['id'] for t in (await api('/api/akun-teman'))['akun'] if t['nama'] == 'Budi'][0]
        await pg.locator(f'#pratinjau-daftar [data-untuk="{budi_id}"]').click(); await pg.wait_for_timeout(2500)
        r['pita: Pratinjau akun Budi'] = 'akun Budi' in await pg.locator('#pita-teks').inner_text()
        r['tampilan teman aktif'] = await pg.evaluate("document.documentElement.classList.contains('teman')")
        r['kartu privasi teman tidak muncul di pratinjau'] = not await pg.locator('#privasi-modal').is_visible()
        await pg.screenshot(path='/tmp/pratinjau_teman.png')
        # pratinjau teman: dasbor + rumah + pengaturan tampil (pilihan pemilik 27 Nov 02.11)
        await pg.evaluate('tutupPanel()'); await pg.wait_for_timeout(300)
        await pg.click('#btn-dasbor'); await pg.wait_for_timeout(1500)
        r['pratinjau teman: dasbor teman tampil'] = await pg.locator('#dasbor-teman').is_visible()
        await pg.evaluate('tutupDasbor()'); await pg.wait_for_timeout(500)
        n_req = len(reqs)
        await pg.locator('#btn-logo').click(); await pg.wait_for_timeout(500)
        await pg.locator('#btn-ke-agent').click(); await pg.wait_for_timeout(2000)
        r['pratinjau teman: Rumah terbuka'] = await pg.locator('#agent-modal').is_visible()
        r['pratinjau teman: tab Aktivitas/Pengaturan tersembunyi'] = not await pg.locator('#rumah-tab-aktivitas').is_visible() and not await pg.locator('#rumah-tab-pengaturan').is_visible()
        r['pratinjau teman: rumah-tamu dipanggil, tanpa /api/agent'] = any(u.endswith('/api/rumah-tamu') for u in reqs[n_req:]) and not any('/api/agent' in u for u in reqs[n_req:])
        await pg.evaluate("window.aksiRumahLifi('ngobrol')"); await pg.wait_for_timeout(500)
        # pratinjau teman: tombol Simpan Profil tetap bisa diklik, lalu server menolak + toast (perilaku lama, tidak diubah)
        await pg.evaluate('bukaPengaturan()'); await pg.wait_for_timeout(700)
        r['pratinjau teman: tombol Simpan Profil tampil'] = await pg.locator('#btn-simpan-profil').is_visible()
        for h in await pg.locator('#settings-modal .kepala-lipat').all():
            if await h.is_visible() and await h.get_attribute('aria-expanded') == 'false': await h.click(); await pg.wait_for_timeout(120)
        await pg.click('#btn-simpan-profil'); await pg.wait_for_timeout(800)
        r['pratinjau teman: Simpan Profil ditolak + toast'] = await pg.locator('#pwa-toast').is_visible() and 'hanya untuk melihat' in await pg.locator('#pwa-toast-text').inner_text()
        await pg.evaluate('tutupPengaturan()'); await pg.wait_for_timeout(500)
        await pg.click('#btn-kembali-pratinjau'); await pg.wait_for_timeout(2500)
        r['kembali dari teman: tampilan pemilik'] = not await pg.evaluate("document.documentElement.classList.contains('teman')")
        r['tetap masuk sebagai pemilik (tanpa sandi lagi)'] = not await pg.locator('#lock-screen-overlay').is_visible()

        # --- pratinjau pasangan
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500); await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(700)
        await pg.click('#btn-pratinjau'); await pg.wait_for_timeout(800)
        await pg.locator('#pratinjau-daftar [data-untuk="pasangan"]').click(); await pg.wait_for_timeout(2500)
        r['pita: Pratinjau akun kekasih bos'] = await pg.locator('#pita-pratinjau').is_visible() and 'akun kekasih bos' in await pg.locator('#pita-teks').inner_text()
        r['tampilan pasangan aktif'] = await pg.evaluate("document.documentElement.classList.contains('pasangan') && document.documentElement.classList.contains('pratinjau')")
        r['kartu pasangan tidak muncul di pratinjau'] = not await pg.locator('#privasi-pasangan-modal').is_visible()
        await pg.evaluate('tutupPanel()'); await pg.wait_for_timeout(300)
        await pg.click('#btn-dasbor'); await pg.wait_for_timeout(1500)
        r['pratinjau pasangan: dasbor pasangan tampil'] = await pg.locator('#dasbor-pasangan').is_visible()
        dsb_p = await pg.locator('#dasbor-pasangan').inner_text()
        r['pratinjau pasangan: dua kartu uang terkunci'] = dsb_p.count('maaf yaa, hanya bos yang bisa membuka') >= 2
        r['pratinjau pasangan: dasbor tanpa angka uang'] = '412500' not in dsb_p and 'Bank BRI' not in dsb_p
        r['pratinjau pasangan: dasbor lain tersembunyi'] = not await pg.locator('#dasbor-ibu').is_visible() and not await pg.locator('#dasbor-ibu-pasangan').is_visible() and not await pg.locator('#linimasa').is_visible()
        await pg.evaluate('tutupDasbor()'); await pg.wait_for_timeout(500)
        await pg.evaluate('bukaPengaturan()'); await pg.wait_for_timeout(700)
        r['pratinjau pasangan: kepala kekasih bos, Keluar & Pratinjau tersembunyi'] = 'kekasih bos' in await pg.locator('#profil-kepala-nama').inner_text() and not await pg.locator('#btn-keluar').is_visible() and not await pg.locator('#btn-pratinjau').is_visible()
        await pg.evaluate('tutupPengaturan()'); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/pratinjau_pasangan.png')
        await pg.click('#btn-kembali-pratinjau'); await pg.wait_for_timeout(2500)
        r['kembali dari pasangan: tampilan pemilik'] = not await pg.locator('#pita-pratinjau').is_visible() and not await pg.evaluate("document.documentElement.classList.contains('pasangan')")
        r['kembali dari pasangan: dasbor pemilik'] = not await pg.locator('#dasbor-pasangan').is_visible()

        # --- pratinjau ibu pasangan
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500); await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(700)
        await pg.click('#btn-pratinjau'); await pg.wait_for_timeout(800)
        await pg.locator('#pratinjau-daftar [data-untuk="ibu_pasangan"]').click(); await pg.wait_for_timeout(2500)
        r['pita: Pratinjau akun Ibu Dinda'] = await pg.locator('#pita-pratinjau').is_visible() and 'akun Ibu Dinda' in await pg.locator('#pita-teks').inner_text()
        r['tampilan ibu pasangan aktif'] = await pg.evaluate("document.documentElement.classList.contains('ibu-pasangan') && document.documentElement.classList.contains('pratinjau')")
        r['kartu ibu pasangan tidak muncul di pratinjau'] = not await pg.locator('#privasi-ibu-pasangan-modal').is_visible()
        await pg.evaluate('tutupPanel()'); await pg.wait_for_timeout(300)
        await pg.click('#btn-dasbor'); await pg.wait_for_timeout(1500)
        r['pratinjau ibu pasangan: dasbor tampil'] = await pg.locator('#dasbor-ibu-pasangan').is_visible()
        dsb_ip = await pg.locator('#dasbor-ibu-pasangan').inner_text()
        r['pratinjau ibu pasangan: dua kartu uang terkunci'] = dsb_ip.count('maaf yaa, hanya bos yang bisa membuka') >= 2
        r['pratinjau ibu pasangan: dasbor tanpa angka uang'] = '412500' not in dsb_ip and 'Bank BRI' not in dsb_ip
        await pg.evaluate('tutupDasbor()'); await pg.wait_for_timeout(500)
        await pg.evaluate('bukaPengaturan()'); await pg.wait_for_timeout(700)
        r['pratinjau ibu pasangan: kepala Ibu Dinda, Keluar & Pratinjau tersembunyi'] = 'Ibu Dinda' in await pg.locator('#profil-kepala-nama').inner_text() and not await pg.locator('#btn-keluar').is_visible() and not await pg.locator('#btn-pratinjau').is_visible()
        await pg.evaluate('tutupPengaturan()'); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/pratinjau_ibu_pasangan.png')
        await pg.click('#btn-kembali-pratinjau'); await pg.wait_for_timeout(2500)
        r['kembali dari ibu pasangan: tampilan pemilik'] = not await pg.locator('#pita-pratinjau').is_visible() and not await pg.evaluate("document.documentElement.classList.contains('ibu-pasangan')")
        r['tetap masuk sebagai pemilik setelah semua pratinjau'] = not await pg.locator('#lock-screen-overlay').is_visible()

        # --- kartu Ibu (login asli)
        ci = await b.new_context(viewport={'width': 390, 'height': 844}); i = await ci.new_page()
        erri = []; i.on('pageerror', lambda e: erri.append(str(e)))
        await masuk(i, 'sandi-ibu-123')
        r['kartu Ibu muncul'] = await i.locator('#privasi-ibu-modal').is_visible() and 'Untuk Ibu' in await i.locator('#privasi-ibu-judul').inner_text()
        r['kartu Ibu: dapat dilihat Raka'] = 'dilihat Raka' in await i.locator('#privasi-ibu-modal').inner_text()
        await i.screenshot(path='/tmp/privasi_ibu.png')
        await i.click('#btn-setuju-ibu'); await i.wait_for_timeout(700)
        r['kartu Ibu menutup'] = not await i.locator('#privasi-ibu-modal').is_visible()
        await i.reload(); await i.wait_for_timeout(1500)
        r['kartu Ibu tidak muncul lagi'] = not await i.locator('#privasi-ibu-modal').is_visible()

        # --- kartu teman baru
        ct = await b.new_context(viewport={'width': 390, 'height': 844}); t = await ct.new_page()
        errt = []; t.on('pageerror', lambda e: errt.append(str(e)))
        d1("UPDATE akun_teman SET setuju_privasi = 0")
        await masuk(t, 'sandi-budi-777')
        teks = await t.locator('#privasi-modal').inner_text()
        r['kartu teman muncul'] = await t.locator('#privasi-modal').is_visible() and 'Tentang obrolanmu' in teks
        r['kartu teman: dilihat Raka + diproses Claude'] = 'dilihat Raka' in teks and 'Claude' in teks
        r['kartu teman tak lagi mengaku terpisah dari pemilik'] = 'tidak punya akses ke data pemilik' not in teks
        await t.screenshot(path='/tmp/privasi_teman.png')
        await t.click('#btn-setuju-privasi'); await t.wait_for_timeout(700)
        r['kartu teman menutup'] = not await t.locator('#privasi-modal').is_visible()

        r['tanpa galat js'] = not err and not erri and not errt
        for tt in (await api('/api/akun-teman'))['akun']: await api('/api/akun-teman/' + tt['id'], 'DELETE')
        for tt in (await api('/api/akun-pasangan'))['akun']: await api('/api/akun-pasangan/' + tt['id'], 'DELETE')
        for tt in (await api('/api/akun-ibu-pasangan'))['akun']: await api('/api/akun-ibu-pasangan/' + tt['id'], 'DELETE')
        await b.close()
    for k, v in r.items(): print('OK ' if v else 'GAGAL', k)
    print('SEMUA OK' if all(r.values()) else 'ADA YANG GAGAL', err, erri, errt)
asyncio.run(main())
