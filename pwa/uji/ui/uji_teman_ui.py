# Uji tampilan akun teman (wrangler 8787 + mock.py): kelola dari Profil, masuk sebagai teman, kartu privasi, chat, bagian pemilik tersembunyi.
import asyncio, json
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
        # --- pemilik: lembar Akun teman
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500); await pg.click('#btn-pengaturan'); await pg.wait_for_timeout(700)
        r['pemilik melihat baris Akun teman'] = await pg.locator('#btn-akun-teman').is_visible()
        await pg.click('#btn-akun-teman'); await pg.wait_for_timeout(700)
        r['lembar Akun teman terbuka'] = await pg.locator('#teman-modal').is_visible()
        r['kosong: ajakan tambah'] = 'Belum ada akun teman' in await pg.locator('#teman-daftar').inner_text()
        r['peringatan kunci AI tidak muncul (kunci uji ada)'] = not await pg.locator('#teman-peringatan').is_visible()
        await pg.click('#btn-teman-tambah'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'Budi'); await pg.click('#konf-ya'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'pendek'); await pg.click('#konf-ya'); await pg.wait_for_timeout(700)
        r['sandi pendek ditolak lewat toast'] = '8' in await pg.locator('#pwa-toast-text').inner_text()
        await pg.click('#btn-teman-tambah'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'Budi'); await pg.click('#konf-ya'); await pg.wait_for_timeout(300)
        await pg.fill('#konf-input', 'sandi-budi-777'); await pg.click('#konf-ya'); await pg.wait_for_timeout(900)
        r['akun Budi tampil'] = 'Budi' in await pg.locator('#teman-daftar').inner_text()
        r['tombol hapus akun teman: ikon terlihat'] = await pg.evaluate("(()=>{const s=document.querySelector('#teman-daftar .hapus-teman svg');if(!s)return false;const r=s.getBoundingClientRect(),c=getComputedStyle(s);return r.width>=12&&r.width<=24&&c.stroke!=='none'&&c.fill==='none'})()")
        r['nilai di baris Profil'] = '1 akun' in await pg.locator('#nilai-akun-teman').inner_text()
        await pg.screenshot(path='/tmp/teman_lembar.png')
        # nonaktif lalu aktif
        await pg.locator('#teman-daftar [data-teman="aktif"]').click(); await pg.wait_for_timeout(600)
        r['nonaktif tampil'] = await pg.locator('#teman-daftar .baris-teman.nonaktif').count() == 1
        await pg.locator('#teman-daftar [data-teman="aktif"]').click(); await pg.wait_for_timeout(600)
        r['aktif lagi'] = await pg.locator('#teman-daftar .baris-teman.nonaktif').count() == 0
        # --- teman: konteks terpisah (cookie sendiri)
        ctx2 = await b.new_context(viewport={'width': 390, 'height': 844}); t = await ctx2.new_page()
        err2 = []; t.on('pageerror', lambda e: err2.append(str(e)))
        dikirim = []
        t.on('request', lambda q: dikirim.append(q.url) if '/api/' in q.url else None)
        await t.goto('http://localhost:8787'); await t.wait_for_timeout(800)
        await t.fill('#input-sandi', 'sandi-budi-777'); await t.click('#btn-masuk'); await t.wait_for_timeout(1500)
        r['teman masuk (kunci hilang)'] = await t.locator('#lock-screen-overlay').is_hidden()
        r['kelas teman aktif'] = await t.evaluate("document.documentElement.classList.contains('teman')")
        r['kartu privasi muncul di awal'] = await t.locator('#privasi-modal').is_visible()
        await t.screenshot(path='/tmp/teman_privasi.png')
        await t.click('#btn-setuju-privasi'); await t.wait_for_timeout(700)
        r['kartu privasi tertutup'] = await t.locator('#privasi-modal').is_hidden()
        r['sapaan memakai nama teman'] = 'Budi' in await t.locator('.hero-salam h1').inner_text()
        await t.fill('#chat-input', 'halo cari-web'); await t.click('#btn-kirim'); await t.wait_for_timeout(2500)
        isi = await t.locator('#chat-box').inner_text() if await t.locator('#chat-box').count() else await t.inner_text('body')
        r['balasan Gemini muncul'] = 'TEMAN nama=Budi' in isi and 'cari=True' in isi
        r['tanpa kebocoran identitas pemilik'] = 'bocor=False' in isi
        r['sumber web tampil'] = 'contoh.test' in isi
        await t.screenshot(path='/tmp/teman_chat.png')
        r['riwayat teman terisi'] = await t.evaluate("fetch('/api/obrolan').then(r=>r.json()).then(d=>d.obrolan.length>=1)")
        # bagian pemilik tersembunyi
        await t.evaluate('bukaPanel()'); await t.wait_for_timeout(500)
        r['panel: Notifikasi dan Agent tersembunyi, Cari tersedia'] = not await t.locator('#btn-notif').is_visible() and not await t.locator('#btn-ke-agent').is_visible() and await t.locator('#btn-cari-panel').is_visible()
        r['tombol Dasbor tampil (Dasbor kecil teman)'] = await t.locator('#btn-dasbor').is_visible()
        await t.click('#btn-pengaturan'); await t.wait_for_timeout(700)
        for h in await t.locator('#settings-modal .kepala-lipat').all():
            if await h.is_visible() and await h.get_attribute('aria-expanded') == 'false': await h.click(); await t.wait_for_timeout(120)
        r['Profil: kepala memakai nama teman'] = 'Budi' in await t.locator('#profil-kepala-nama').inner_text()
        r['Profil: Memori/Skill/Akun teman/Model/Passkey tersembunyi'] = not any([await t.locator(x).is_visible() for x in ['#btn-ke-memori', '#btn-ke-skill', '#btn-akun-teman', '#pengaturan-model', '#btn-passkey-tambah']])
        r['Profil: nama, panggilan, cara merespons tersedia'] = all([await t.locator(x).is_visible() for x in ['#profil-nama', '#profil-panggilan', '#profil-preferensi']])
        await t.fill('#profil-nama', 'Budi Santoso'); await t.fill('#profil-panggilan', 'Bud'); await t.fill('#profil-preferensi', 'jawab singkat'); await t.click('#btn-simpan-profil'); await t.wait_for_timeout(900)
        r['Profil tersimpan: kepala berubah'] = 'Budi Santoso' in await t.locator('#profil-kepala-nama').inner_text() and 'Bud' in await t.locator('#profil-kepala-panggil').inner_text()
        r['Profil tersimpan: sapaan memakai panggilan'] = await t.evaluate('namaSapa()') == 'Bud'
        r['Profil: karakter tersedia'] = await t.locator('[data-mode-setelan="netral"]').is_visible()
        r['Profil: baris Notifikasi push ada (4c), tombol tes tersembunyi'] = await t.locator('.kepala-lipat', has_text='Notifikasi push').is_visible() and not await t.locator('#btn-push-tes').is_visible()
        await t.screenshot(path='/tmp/teman_profil.png')
        r['teman tak memanggil rute pemilik di server'] = not any(x for x in dikirim if any(k in x for k in ['/api/dasbor', '/api/memori', '/api/agent', '/api/skills', '/api/jadwal', '/api/akun-teman']))
        await t.evaluate('tutupPengaturan()'); await t.wait_for_timeout(500)
        await t.evaluate("fetch('/api/folder', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({nama:'Kampus'})})"); await t.wait_for_timeout(300)
        await t.evaluate('muatRiwayat()'); await t.wait_for_timeout(900)
        r['panel teman: folder buatannya tampil'] = 'Kampus' in await t.locator('#history-list-container').inner_text()
        await t.locator('#history-list-container .baris-panel').first.click(button='right'); await t.wait_for_timeout(500)
        r['menu obrolan teman memuat Pindah ke folder'] = await t.locator('#aksi-daftar [data-pilih="pindah"]').count() == 1
        await t.locator('#aksi-daftar [data-pilih="pindah"]').click(); await t.wait_for_timeout(700)
        await t.locator('#pindah-daftar [data-tujuan]').nth(0).click(); await t.wait_for_timeout(1100)
        pn = await t.evaluate("fetch('/api/panel').then(r=>r.json())")
        r['obrolan pindah ke folder teman'] = any(f['jumlah'] == 1 for f in pn['folder'])
        await t.evaluate('bukaPanel()'); await t.wait_for_timeout(500); await t.click('#btn-cari-panel'); await t.wait_for_timeout(900)
        r['Semua obrolan terbuka untuk teman'] = await t.locator('#semua-modal').is_visible() and await t.locator('#semua-daftar .baris-riwayat').count() >= 1
        await t.screenshot(path='/tmp/teman_semua.png')
        await t.evaluate("tutupLembar(document.getElementById('semua-modal'))"); await t.wait_for_timeout(500)
        r['pilih Netral berlaku untuk teman'] = (await t.evaluate("pilihMode('netral'), window.MODE_KARAKTER")) == 'netral'
        # keluar
        await t.evaluate('bukaPengaturan()'); await t.wait_for_timeout(700); await t.click('#btn-keluar'); await t.wait_for_timeout(1500)
        r['keluar: kembali ke kunci'] = await t.locator('#lock-screen-overlay').is_visible()
        # sandi diganti pemilik -> sesi lama habis
        r['tanpa galat js (pemilik)'] = not err
        r['tanpa galat js (teman)'] = not err2
        for tt in (await api('/api/akun-teman'))['akun']: await api('/api/akun-teman/' + tt['id'], 'DELETE')
        await b.close()
    for k, v in r.items(): print('OK ' if v else 'GAGAL', k)
    print('SEMUA OK' if all(r.values()) else 'ADA YANG GAGAL', err, err2)
asyncio.run(main())
