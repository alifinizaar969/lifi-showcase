# Uji tampilan Tahap 4c (wrangler 8787 + mock.py): struk ajak_teman di chat pemilik, ajakan di Dasbor teman, form Ajak Raka, setelan pengingat, baris notifikasi teman.
import asyncio, datetime
from playwright.async_api import async_playwright
r = {}
besok = (datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))) + datetime.timedelta(days=1)).strftime('%Y-%m-%d')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page()
        err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk'); await pg.wait_for_timeout(1500)
        api = lambda u, m='GET', body=None: pg.evaluate("""async ([u,m,b]) => { const r = await fetch(u, {method:m, headers:{'content-type':'application/json'}, body: b ? JSON.stringify(b) : undefined}); return r.json(); }""", [u, m, body])
        for t in (await api('/api/akun-teman'))['akun']: await api('/api/akun-teman/' + t['id'], 'DELETE')
        ida = (await api('/api/akun-teman', 'POST', {'nama': 'Budi', 'sandi': 'sandi-budi-777'}))['id']
        # --- pemilik: struk ajak_teman
        await pg.fill('#chat-input', f'[[claude:ajak_teman {{"siapa":["Budi"],"judul":"Nongkrong Klotok","tanggal":"{besok}","jam_mulai":"19:00","tempat":"Kopi Klotok"}}]]')
        await pg.click('#btn-kirim'); await pg.wait_for_timeout(3000)
        s = pg.locator('[data-aksi-id]').last
        teks = await s.inner_text()
        r['struk Ajak nongkrong tampil, Belum dikirim'] = 'ajak nongkrong' in teks.lower() and 'Belum dikirim' in teks and 'Budi' in teks and 'Kopi Klotok' in teks
        await pg.screenshot(path='/tmp/ajak_struk.png')
        await s.locator('[data-struk="jalankan"]').click(); await pg.wait_for_timeout(1500)
        teks = await pg.locator('[data-aksi-id]').last.inner_text()
        r['Konfirmasi: baris ringkas Ajakan terkirim'] = 'Ajakan terkirim' in teks

        # --- teman
        t = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page()
        err2 = []; t.on('pageerror', lambda e: err2.append(str(e)))
        await t.goto('http://localhost:8787'); await t.wait_for_timeout(800)
        await t.fill('#input-sandi', 'sandi-budi-777'); await t.click('#btn-masuk'); await t.wait_for_timeout(1500)
        await t.click('#btn-setuju-privasi'); await t.wait_for_timeout(600)
        await t.click('#btn-dasbor'); await t.wait_for_timeout(1300)
        aj = await t.locator('#dsb-teman-ajakan').inner_text()
        r['Dasbor teman: ajakan dari Raka tampil'] = 'Nongkrong Klotok' in aj and 'Dari Raka' in aj and 'Kopi Klotok' in aj
        r['tombol Ajak Raka terlihat'] = await t.locator('#btn-dsb-ajak').is_visible()
        await t.screenshot(path='/tmp/ajak_dasbor.png', full_page=True)
        await t.locator('[data-jawab="terima"]').click(); await t.wait_for_timeout(1500)
        r['Terima: kartu hilang, jadwal masuk Mendatang'] = 'Nongkrong Klotok' not in await t.locator('#dsb-teman-ajakan').inner_text() and 'Nongkrong Klotok' in await t.locator('#dsb-teman-nanti').inner_text()
        # Ajak Raka lewat form
        await t.click('#btn-dsb-ajak'); await t.wait_for_timeout(600)
        r['form Ajak Raka terbuka'] = await t.locator('#ajak-modal').is_visible()
        await t.click('#btn-ajak-kirim'); await t.wait_for_timeout(700)
        r['acara kosong ditolak'] = 'acara' in (await t.locator('#pwa-toast-text').inner_text()).lower() and await t.locator('#ajak-modal').is_visible()
        await t.fill('#ajak-judul', 'Futsal'); await t.fill('#ajak-mulai', besok + 'T16:00'); await t.fill('#ajak-tempat', 'GOR UNY')
        await t.screenshot(path='/tmp/ajak_form.png')
        await t.click('#btn-ajak-kirim'); await t.wait_for_timeout(1500)
        aj = await t.locator('#dsb-teman-ajakan').inner_text()
        r['terkirim: muncul di Ajakanmu, menunggu'] = not await t.locator('#ajak-modal').is_visible() and 'Futsal' in aj and 'Menunggu jawaban' in aj
        # pemilik menolak dengan catatan lewat chat -> teman melihat status
        d = await api('/api/notif')
        n = [x for x in d['daftar'] if 'Futsal' in x['judul']][0]
        await api(f"/api/notif/{n['id']}/tombol/1", 'POST', {})
        await t.click('#btn-tutup-dasbor'); await t.wait_for_timeout(600); await t.click('#btn-dasbor'); await t.wait_for_timeout(1300)
        r['status Ditolak tampil'] = 'Ditolak' in await t.locator('#dsb-teman-ajakan').inner_text()
        # --- Dasbor pemilik: kartu ajakan
        await pg.click('#btn-dasbor'); await pg.wait_for_timeout(1500)
        r['pemilik: kartu ajakan tampil (ada ajakan terkirim)'] = await pg.locator('#dasbor-ajakan').is_visible() and 'Ajakan yang kamu kirim' in await pg.locator('#dasbor-ajakan').inner_text()
        await t.click('#btn-tutup-dasbor'); await t.wait_for_timeout(500); await t.click('#btn-dasbor'); await t.wait_for_timeout(1000)
        await t.click('#btn-dsb-ajak'); await t.wait_for_timeout(500)
        await t.fill('#ajak-judul', 'Nonton'); await t.fill('#ajak-mulai', besok + 'T20:00'); await t.click('#btn-ajak-kirim'); await t.wait_for_timeout(1200)
        await pg.click('#btn-tutup-dasbor'); await pg.wait_for_timeout(600); await pg.click('#btn-dasbor'); await pg.wait_for_timeout(1500)
        kartu = await pg.locator('#dasbor-ajakan').inner_text()
        r['pemilik: ajakan masuk dari Budi + tombol'] = 'Nonton' in kartu and 'Dari Budi' in kartu and await pg.locator('#dasbor-ajakan [data-jawab="tolak"]').count() == 1
        await pg.screenshot(path='/tmp/ajak_dasbor_pemilik.png')
        await pg.locator('#dasbor-ajakan [data-jawab="tolak"]').click(); await pg.wait_for_timeout(500)
        r['pemilik: prompt catatan menyebut Budi'] = 'Budi' in await pg.locator('#konf-judul').inner_text()
        await pg.fill('#konf-input', 'besoknya aja'); await pg.click('#konf-ya'); await pg.wait_for_timeout(1500)
        r['pemilik tolak dari Dasbor: kartu masuk hilang'] = 'Dari Budi' not in await pg.locator('#dasbor-ajakan').inner_text()
        r['Budi melihat Ditolak + catatan'] = 'besoknya aja' in await t.evaluate("fetch('/api/ajakan').then(r=>r.text())")
        await pg.click('#btn-tutup-dasbor'); await pg.wait_for_timeout(600)
        # Tolak dengan catatan dari teman
        pesan = f'[[claude:ajak_teman {{"siapa":"Budi","judul":"Makan","tanggal":"{besok}","jam_mulai":"12:00"}}]]'
        sid = await pg.evaluate("""async (pesan) => { const r = await fetch('/api/chat', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({pesan, gaya:'netral'})});
          const ev = (await r.text()).trim().split('\\n').map(x => JSON.parse(x)); return ev.find(e => e.t === 'struk').v.id; }""", pesan)
        await api(f'/api/aksi/{sid}/jalankan', 'POST', {})
        await t.click('#btn-tutup-dasbor'); await t.wait_for_timeout(600); await t.click('#btn-dasbor'); await t.wait_for_timeout(1300)
        await t.locator('.ajakan-baris', has_text='Makan').locator('[data-jawab="tolak"]').click(); await t.wait_for_timeout(500)
        await t.fill('#konf-input', 'lagi kuliah'); await t.click('#konf-ya'); await t.wait_for_timeout(1500)
        r['Tolak dengan catatan: pemilik dikabari'] = any('menolak' in x['judul'] and 'lagi kuliah' in x['pesan'] for x in (await api('/api/notif'))['daftar'])
        # setelan pengingat
        await t.click('#btn-dsb-atur'); await t.wait_for_timeout(800)
        r['pengingat bawaan 30 menit'] = await t.input_value('#jadwal-pengingat') == '30'
        await t.select_option('#jadwal-pengingat', '10'); await t.wait_for_timeout(800)
        r['pengingat diganti 10 tersimpan'] = (await t.evaluate("fetch('/api/jadwal-saya').then(r=>r.json())"))['pengingat'] == 10
        await t.click('#btn-tutup-jadwal'); await t.wait_for_timeout(400); await t.click('#btn-tutup-dasbor'); await t.wait_for_timeout(500)
        # baris notifikasi untuk teman
        await t.evaluate('bukaPanel()'); await t.wait_for_timeout(400); await t.click('#btn-pengaturan'); await t.wait_for_timeout(700)
        r['teman: baris Notifikasi push terlihat'] = await t.locator('.kepala-lipat', has_text='Notifikasi push').is_visible()
        r['teman: tanpa galat JS'] = not err2
        r['pemilik: tanpa galat JS'] = not err
        # kurangi gerak
        k = await (await b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')).new_page()
        await k.goto('http://localhost:8787'); await k.wait_for_timeout(800)
        await k.fill('#input-sandi', 'sandi-budi-777'); await k.click('#btn-masuk'); await k.wait_for_timeout(1500)
        await k.click('#btn-dasbor'); await k.wait_for_timeout(1200)
        r['kurangi gerak: baris ajakan tanpa animasi'] = await k.evaluate("getComputedStyle(document.querySelector('.ajakan-baris')).animationName") == 'none'
        await api('/api/akun-teman/' + ida, 'DELETE')
        await b.close()
asyncio.run(main())
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
