# Uji folder obrolan (wrangler 8787 + mock.py): buat, pindah, urutan, sematan, hapus, Semua obrolan, obrolan baru di folder
import asyncio, json
from playwright.async_api import async_playwright
r = {}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844})
        err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk'); await pg.wait_for_timeout(1500)
        api = lambda u, m='GET', body=None: pg.evaluate("""async ([u,m,b]) => { const r = await fetch(u, {method:m, headers:{'content-type':'application/json'}, body: b ? JSON.stringify(b) : undefined}); return r.json(); }""", [u, m, body])
        # bersihkan folder lama
        for f in (await api('/api/folder'))['folder']: await api('/api/folder/' + f['id'], 'DELETE')
        # siapkan 6 obrolan lewat chat
        ids = []
        for i in range(6):
            d = await pg.evaluate("""async (t) => { const r = await fetch('/api/chat', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({pesan:t})}); await r.text(); return r.headers.get('X-Obrolan-Id'); }""", f'halo folder uji {i}')
            ids.append(d)
        a = (await api('/api/folder', 'POST', {'nama': 'Kuliah', 'ikon': '🎓'}))['id']
        k = (await api('/api/folder', 'POST', {'nama': 'Keuangan', 'ikon': '💰'}))['id']
        for i in ids[:4]: await api('/api/obrolan/' + i, 'PATCH', {'folder_id': a})
        await api('/api/obrolan/' + ids[4], 'PATCH', {'folder_id': k})
        await api('/api/obrolan/' + ids[0], 'PATCH', {'disematkan': True})
        panel = await api('/api/panel')
        fa = next(f for f in panel['folder'] if f['id'] == a)
        r['panel: folder urut dibuat'] = [f['nama'] for f in panel['folder']] == ['Kuliah', 'Keuangan']
        r['panel: 3 obrolan per folder + jumlah'] = len(fa['obrolan']) == 3 and fa['jumlah'] == 4
        r['panel: sematan di atas foldernya'] = fa['obrolan'][0]['id'] == ids[0]
        r['folder tidak dikenal ditolak'] = 'galat' in await api('/api/obrolan/' + ids[5], 'PATCH', {'folder_id': '00000000-0000-0000-0000-000000000000'})
        # urutan
        await api('/api/folder/urutan', 'POST', {'ids': [k, a]})
        r['urutan diubah'] = [f['nama'] for f in (await api('/api/panel'))['folder']] == ['Keuangan', 'Kuliah']
        # tampilan panel
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(1200)
        nama = await pg.locator('#history-list-container .nama-blok').all_inner_texts()
        r['panel menampilkan folder lalu Tanpa folder'] = nama[:2] == ['Keuangan', 'Kuliah'] and nama[-1] == 'Tanpa folder'
        await pg.screenshot(path='/tmp/f_panel.png')
        # lipat folder diingat
        await pg.locator('[data-blok="' + a + '"] .judul-blok').click(); await pg.wait_for_timeout(400)
        await pg.evaluate('muatRiwayat()'); await pg.wait_for_timeout(800)
        r['lipat diingat'] = await pg.locator('[data-blok="' + a + '"]').get_attribute('class') and 'terlipat' in await pg.locator('[data-blok="' + a + '"]').get_attribute('class')
        await pg.locator('[data-blok="' + a + '"] .judul-blok').click(); await pg.wait_for_timeout(300)
        # seret ≡ di Atur folder: Kuliah ke atas
        # tekan lama (tahan mouse ±0,6 dtk) di judul folder → menu → Atur urutan
        jb = await pg.locator('[data-blok="' + a + '"] .judul-blok').bounding_box()
        await pg.mouse.move(jb['x'] + 20, jb['y'] + 10); await pg.mouse.down(); await pg.wait_for_timeout(650); await pg.mouse.up(); await pg.wait_for_timeout(500)
        r['tekan lama folder membuka menu'] = await pg.locator('#aksi-modal').is_visible()
        r['tekan lama tidak melipat folder'] = 'terlipat' not in (await pg.locator('[data-blok="' + a + '"]').get_attribute('class'))
        await pg.locator('#aksi-daftar [data-pilih="atur"]').click(); await pg.wait_for_timeout(900)
        h = pg.locator('#atur-folder-daftar .baris-atur').nth(1).locator('.pegangan')
        box = await h.bounding_box(); top = await pg.locator('#atur-folder-daftar .baris-atur').nth(0).bounding_box()
        await pg.mouse.move(box['x'] + 10, box['y'] + 10); await pg.mouse.down()
        await pg.mouse.move(box['x'] + 10, top['y'] + 5, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(900)
        r['seret mengubah urutan'] = [f['nama'] for f in (await api('/api/panel'))['folder']] == ['Kuliah', 'Keuangan']
        await pg.screenshot(path='/tmp/f_atur.png')
        await pg.click('#btn-tutup-atur'); await pg.wait_for_timeout(500)
        # pindah lewat menu
        blok_tanpa = pg.locator('[data-blok="tanpa"]')
        await blok_tanpa.scroll_into_view_if_needed(); await blok_tanpa.locator('.baris-panel').last.click(button='right'); await pg.wait_for_timeout(500)
        await pg.locator('#aksi-daftar [data-pilih="pindah"]').click(); await pg.wait_for_timeout(600)
        await pg.screenshot(path='/tmp/f_pindah.png')
        await pg.locator('#pindah-daftar [data-tujuan="' + k + '"]').click(); await pg.wait_for_timeout(1200)
        pk = next(f for f in (await api('/api/panel'))['folder'] if f['id'] == k)
        r['pindah lewat menu'] = pk['jumlah'] == 2
        # Semua obrolan + filter
        await pg.locator('[data-blok="tanpa"] .lihat-semua').click(); await pg.wait_for_timeout(1200)
        r['#app tidak tergulir saat Semua dibuka'] = await pg.evaluate("document.getElementById('app').scrollTop === 0")
        await pg.evaluate("document.getElementById('app').scrollTop = 120"); await pg.wait_for_timeout(100)
        r['#app dikembalikan bila tergulir'] = await pg.evaluate("document.getElementById('app').scrollTop === 0")
        r['semua obrolan terbuka'] = await pg.locator('#semua-modal').is_visible() and await pg.locator('#semua-daftar .baris-riwayat').count() >= 6
        r['label folder di Semua'] = await pg.locator('#semua-daftar .label-folder').count() >= 6
        await pg.screenshot(path='/tmp/f_semua.png')
        await pg.locator('#semua-filter [data-filter="' + a + '"]').click(); await pg.wait_for_timeout(1000)
        r['filter folder'] = await pg.locator('#semua-daftar .baris-riwayat').count() == 4
        sem = await api('/api/obrolan?folder=semua')
        r['halaman: urut terbaru'] = all(sem['obrolan'][i]['diubah'] >= sem['obrolan'][i+1]['diubah'] for i in range(len(sem['obrolan'])-1))
        if sem['lagi']:
            lanjut = await api('/api/obrolan?folder=semua&sebelum=' + str(sem['obrolan'][-1]['diubah']))
            r['halaman: muat berikutnya'] = len(lanjut['obrolan']) > 0 and lanjut['obrolan'][0]['diubah'] < sem['obrolan'][-1]['diubah']
        await pg.click('#btn-tutup-semua'); await pg.wait_for_timeout(500)
        # obrolan baru di folder
        await pg.locator('[data-blok="' + k + '"] .judul-blok').click(button='right'); await pg.wait_for_timeout(500)
        await pg.locator('#aksi-daftar [data-pilih="baru-di"]').click(); await pg.wait_for_timeout(600)
        await pg.fill('#chat-input', 'obrolan baru di keuangan'); await pg.click('#btn-kirim'); await pg.wait_for_timeout(2500)
        pk = next(f for f in (await api('/api/panel'))['folder'] if f['id'] == k)
        r['obrolan baru masuk folder'] = pk['jumlah'] == 3
        # hapus folder: obrolan pindah ke Tanpa folder
        sebelum = (await api('/api/panel'))['tanpa']['jumlah']
        await api('/api/folder/' + a, 'DELETE')
        r['hapus folder: obrolan tetap ada'] = (await api('/api/panel'))['tanpa']['jumlah'] == sebelum + 4
        # profil: simpan nama panggilan
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500)
        await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(700)
        await pg.locator('#settings-modal .kepala-lipat').first.click(); await pg.wait_for_timeout(500)
        await pg.fill('#profil-nama', 'Raka Uji'); await pg.fill('#profil-panggilan', 'bos'); await pg.fill('#profil-preferensi', 'jawab singkat')
        await pg.click('#btn-simpan-profil'); await pg.wait_for_timeout(800)
        pr = await api('/api/profil')
        r['profil tersimpan'] = pr['panggilan'] == 'bos' and pr['nama_lengkap'] == 'Raka Uji' and pr['preferensi'] == 'jawab singkat'
        r['inisial di tombol profil'] = (await pg.locator('#profil-inisial').inner_text()) == 'AU'
        await pg.screenshot(path='/tmp/p_profil.png')
        await api('/api/profil', 'POST', {'nama_lengkap': '', 'panggilan': 'raka', 'preferensi': ''})
        r['tanpa error halaman'] = not err
        await b.close()
asyncio.run(main())
for k, v in r.items(): print('OK ' if v else 'GAGAL', k)
print('GAGAL:', [k for k, v in r.items() if not v])
