# Uji tampilan struk "kartu kaca ringkas" (rancangan E, Putaran 71; wrangler 8787 + mock.py):
# struk menunggu (kepala + status + baris data + Batal/Ubah/Konfirmasi), hapus merah, mode ubah, menyusut setelah
# Konfirmasi + Batalkan berhitung mundur, buka/tutup rincian, dibatalkan, tidak jadi, galat; terang & gelap; kurangi gerak.
# Jalankan: pwa/uji/alat/jalan.sh ui/uji_struk_kaca_ui.py
import asyncio, json, os, subprocess
from playwright.async_api import async_playwright, expect
B = os.environ.get('LIFI_URL', 'http://localhost:8787')
PWA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
r = {}
GAMBAR = os.environ.get('UJI_GAMBAR', '/tmp/struk-kaca')
os.makedirs(GAMBAR, exist_ok=True)


def d1(sql):
    subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--command', sql], cwd=PWA, capture_output=True, shell=os.name == 'nt')


async def kirim(pg, teks):
    await pg.fill('#chat-input', teks); await pg.click('#btn-kirim'); await pg.wait_for_timeout(2500)


def usul(judul, isi='Masalah: contoh uji tampilan struk. Usulan: struk ringkas dengan tombol Konfirmasi di kanan bawah.'):
    return '[[claude:usul_fitur ' + json.dumps({'judul': judul, 'isi': isi}) + ']]'


async def main():
    d1("DELETE FROM agent_usulan_fitur WHERE judul LIKE 'Uji kaca%'")
    async with async_playwright() as p:
        b = await (p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']) if os.path.exists('/usr/bin/google-chrome')
                   else p.chromium.launch(channel='chrome'))
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
        pg = await ctx.new_page()
        err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto(B); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk')
        await expect(pg.locator('#lock-screen-overlay')).to_be_hidden(timeout=5000)

        # --- 1. menunggu konfirmasi (usul fitur, panjang)
        panjang = 'Masalah: ' + 'teks usulan yang sangat panjang supaya dipotong tiga baris. ' * 6
        await kirim(pg, usul('Uji kaca menunggu', panjang))
        s = pg.locator('[data-aksi-id]').last
        k = s.locator('.struk')
        r['wadah kaca .struk ada (bukan .struk-aksi lama)'] = await k.count() == 1 and await s.locator('.struk-aksi').count() == 0
        r['kepala: ikon garis SVG, judul, status "Belum dikirim"'] = (await k.locator('.struk-kepala svg').count() == 1
            and (await k.locator('.struk-judul-jenis').inner_text()).strip() == 'Usul fitur'
            and (await k.locator('.struk-status').inner_text()).strip() == 'Belum dikirim')
        r['tanpa judul "Struk aksi", cap besar, dan emoji ikon'] = 'Struk aksi' not in await s.inner_text() and await s.locator('.struk-cap').count() == 0
        r['baris data: judul tampil'] = 'Uji kaca menunggu' in await k.inner_text()
        r['isi panjang dipotong + tombol Selengkapnya'] = await k.locator('.struk-potong').count() == 1 and await k.locator('[data-struk="selengkapnya"]').count() == 1
        tombol = [ (await x.inner_text()).strip() for x in await k.locator('.struk-kaki button').all() ]
        r['kaki: Batal, Ubah, Konfirmasi (urut)'] = tombol == ['Batal', 'Ubah', 'Konfirmasi']
        r['tidak ada kata "Betul" di struk'] = 'betul' not in (await s.inner_text()).lower()
        tinggi = await k.locator('.struk-kaki button').evaluate_all('xs => xs.map(x => x.getBoundingClientRect().height)')
        r['tombol setinggi ≥42px'] = all(h >= 42 for h in tinggi)
        warna = await k.locator('[data-struk="jalankan"]').evaluate('e => getComputedStyle(e).backgroundColor')
        r['Konfirmasi biasa berwarna gelap (bukan merah/hijau)'] = warna in ('rgb(14, 14, 16)',)
        await k.locator('[data-struk="selengkapnya"]').click(); await pg.wait_for_timeout(200)
        r['Selengkapnya membuka teks penuh'] = await k.locator('.struk-potong').count() == 0
        await pg.screenshot(path=f'{GAMBAR}/1-menunggu-terang.png')

        # --- 2. mode ubah → kembali
        await k.locator('[data-struk="ubah"]').click(); await pg.wait_for_timeout(200)
        r['mode ubah: kolom isian + Kembali/Konfirmasi'] = (await k.locator('.struk-kolom input').count() >= 1
            and [ (await x.inner_text()).strip() for x in await k.locator('.struk-kaki button').all() ] == ['Kembali', 'Konfirmasi'])
        await pg.screenshot(path=f'{GAMBAR}/2-ubah-terang.png')
        await k.locator('[data-struk="batal-ubah"]').click(); await pg.wait_for_timeout(200)

        # --- 3. konfirmasi → menyusut + Batalkan berhitung
        await k.locator('[data-struk="jalankan"]').click(); await pg.wait_for_timeout(1500)
        k = s.locator('.struk')
        r['berhasil: menyusut jadi satu baris ringkas'] = await k.locator('.struk-ringkas').count() == 1 and await k.locator('.struk-kaki').count() == 0
        r['teks hasil "Usulan terkirim · judul"'] = 'Usulan terkirim' in await k.inner_text() and 'Uji kaca menunggu' in await k.inner_text()
        r['tanpa gambar maskot besar di struk'] = await s.locator('img').count() == 0
        btn_b = k.locator('[data-struk="batal"]')
        t1 = (await btn_b.inner_text()).strip(); await pg.wait_for_timeout(2200); t2 = (await btn_b.inner_text()).strip()
        r['kapsul "Batalkan m:ss" berhitung mundur'] = t1.startswith('Batalkan') and t1 != t2
        await pg.screenshot(path=f'{GAMBAR}/3-berhasil-terang.png')
        await k.locator('[data-struk="buka"]').click(); await pg.wait_for_timeout(250)
        r['ketuk baris membuka rincian (aria-expanded)'] = (await k.locator('[data-struk="buka"]').get_attribute('aria-expanded') == 'true'
            and await k.locator('.struk-rincian').count() == 1)
        await k.locator('[data-struk="buka"]').click(); await pg.wait_for_timeout(250)
        r['ketuk lagi menutup rincian'] = await k.locator('.struk-rincian').count() == 0
        await btn_b.click(); await pg.wait_for_timeout(1200)
        r['Batalkan → baris "Dibatalkan" pudar'] = 'Dibatalkan' in await k.inner_text() and await k.locator('.struk-redup').count() == 1

        # --- 4. tidak jadi (Batal)
        await kirim(pg, usul('Uji kaca tolak'))
        s2 = pg.locator('[data-aksi-id]').last
        await s2.locator('[data-struk="tolak"]').click(); await pg.wait_for_timeout(1000)
        r['Batal → baris "Tidak jadi" pudar'] = 'Tidak jadi' in await s2.inner_text() and await s2.locator('.struk-redup').count() == 1

        # --- 5. galat: struk tetap, pesan merah, tombol aktif lagi
        os.makedirs('/tmp/lifi-uji', exist_ok=True)
        await kirim(pg, usul('Uji kaca galat'))
        s3 = pg.locator('[data-aksi-id]').last
        open('/tmp/lifi-uji/github-403', 'w').write('1')
        try:
            await s3.locator('[data-struk="jalankan"]').click(); await pg.wait_for_timeout(1500)
        finally:
            os.remove('/tmp/lifi-uji/github-403')
        g = s3.locator('.struk-galat')
        r['galat tampil, struk tidak menyusut, Konfirmasi aktif lagi'] = (await g.is_visible() and 'Issues' in await g.inner_text()
            and await s3.locator('.struk-kaki').count() == 1 and await s3.locator('[data-struk="jalankan"]').is_enabled())
        await pg.screenshot(path=f'{GAMBAR}/4-galat-terang.png')

        # --- 6. hapus: merah hanya di kepala + tombol
        await kirim(pg, 'hapus parkir')
        s4 = pg.locator('[data-aksi-id]').last
        k4 = s4.locator('.struk')
        r['hapus: kelas bahaya + status "Akan dihapus"'] = (await k4.locator('.struk-kepala.bahaya').count() == 1
            and (await k4.locator('.struk-status').inner_text()).strip() == 'Akan dihapus')
        tombol4 = [ (await x.inner_text()).strip() for x in await k4.locator('.struk-kaki button').all() ]
        r['hapus: Batal + Konfirmasi (tanpa Ubah)'] = tombol4 == ['Batal', 'Konfirmasi']
        merah = await k4.locator('[data-struk="jalankan"]').evaluate('e => getComputedStyle(e).backgroundColor')
        r['hapus: Konfirmasi merah'] = merah == 'rgb(200, 25, 31)'
        r['hapus: catatan Sampah Notion menyebut Konfirmasi, bukan BETUL'] = 'Sampah Notion' in await k4.inner_text() and 'BETUL' not in await k4.inner_text()
        await pg.screenshot(path=f'{GAMBAR}/5-hapus-terang.png')

        # --- 7. gelap
        await pg.evaluate("document.documentElement.classList.add('gelap')"); await pg.wait_for_timeout(300)
        warna_g = await k4.locator('[data-struk="jalankan"]').evaluate('e => getComputedStyle(e).backgroundColor')
        latar_k = await pg.locator('[data-aksi-id] .struk').first.evaluate('e => getComputedStyle(e).backgroundColor')
        r['gelap: Konfirmasi hapus merah gelap'] = warna_g == 'rgb(229, 37, 42)'
        r['gelap: kartu kaca gelap (bukan putih)'] = latar_k.startswith('rgba(255, 255, 255, 0.0')
        await pg.screenshot(path=f'{GAMBAR}/6-hapus-gelap.png')
        await s.scroll_into_view_if_needed()
        await pg.screenshot(path=f'{GAMBAR}/7-ringkas-gelap.png')

        # --- 8. kurangi gerak: tidak ada transisi di struk
        dur = await pg.locator('[data-aksi-id] .struk').first.evaluate('e => getComputedStyle(e).transitionDuration')
        r['kurangi gerak: tanpa transisi'] = all(x in ('0s', '0') for x in dur.split(', '))
        r['tanpa galat JavaScript'] = not err
        if err: print('galat JS:', err)
        await b.close()
    d1("DELETE FROM agent_usulan_fitur WHERE judul LIKE 'Uji kaca%'")


asyncio.run(main())
for k_, v in r.items():
    print(('OK   ' if v else 'GAGAL ') + k_)
gagal = [k_ for k_, v in r.items() if not v]
print('\n' + ('LULUS' if not gagal else 'GAGAL: ' + ', '.join(gagal)))
raise SystemExit(1 if gagal else 0)
