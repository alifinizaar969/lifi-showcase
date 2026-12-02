# Uji tampilan alat bersama (wrangler 8787 + mock.py): lencana "🤖 kerja agent dicek", struk "Usul fitur"
# (Belum dikirim → Konfirmasi → Usulan terkirim + Batalkan → Dibatalkan), dan kartu usulan di lembar Li-Fi Agent. Jalankan: pwa/uji/alat/jalan.sh ui/uji_alat_bersama_ui.py
import asyncio, json, os, subprocess
from playwright.async_api import async_playwright, expect
B = os.environ.get('LIFI_URL', 'http://localhost:8787')
PWA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
r = {}


def d1(sql):
    subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--command', sql], cwd=PWA, capture_output=True, shell=os.name == 'nt')


async def kirim(pg, teks):
    await pg.fill('#chat-input', teks); await pg.click('#btn-kirim'); await pg.wait_for_timeout(2500)


async def main():
    d1("DELETE FROM agent_usulan_fitur WHERE judul LIKE 'Uji UI%'")
    async with async_playwright() as p:
        # Linux (WSL/CI): Chrome di /usr/bin; Windows: Chrome terpasang lewat channel
        b = await (p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']) if os.path.exists('/usr/bin/google-chrome')
                   else p.chromium.launch(channel='chrome'))
        pg = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page()
        err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto(B); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk')
        await expect(pg.locator('#lock-screen-overlay')).to_be_hidden(timeout=5000)

        await kirim(pg, '[[claude:lihat_kerja_agent {}]]')
        r['lencana "🤖 kerja agent dicek" tampil'] = '🤖 kerja agent dicek' in await pg.locator('.lifi-alat').last.inner_text()

        isi = 'Masalah: struk uji tampilan. Usulan: cek alur Konfirmasi lalu Batalkan di layar iPhone.'
        await kirim(pg, '[[claude:usul_fitur ' + json.dumps({'judul': 'Uji UI usulan', 'isi': isi}) + ']]')
        s = pg.locator('[data-aksi-id]').last
        teks = await s.inner_text()
        r['struk berjudul "Usul fitur"'] = 'usul fitur' in teks.lower()  # CSS menampilkannya kapital
        r['status Belum dikirim'] = 'Belum dikirim' in teks
        r['judul dan isi tampil di struk'] = 'Uji UI usulan' in teks and 'struk uji tampilan' in teks
        r['tombol Batal, Ubah, Konfirmasi'] = await s.locator('button[data-struk]').count() == 3
        await pg.screenshot(path='/tmp/alat_bersama_struk.png')

        await s.locator('button[data-struk="jalankan"]').click(); await pg.wait_for_timeout(1500)
        teks = await s.inner_text()
        r['setelah Konfirmasi: baris ringkas Usulan terkirim'] = 'Usulan terkirim' in teks
        r['tombol Batalkan berhitung mundur'] = await s.locator('button[data-struk="batal"]').count() == 1
        await s.locator('button[data-struk="batal"]').click(); await pg.wait_for_timeout(1500)
        r['setelah Batalkan: Dibatalkan'] = 'Dibatalkan' in await s.inner_text()

        lembar = await pg.evaluate("fetch('/api/agent').then(r => r.json())")
        f = [x for x in lembar.get('fitur', []) if x['judul'] == 'Uji UI usulan']
        r['lembar agent: usulan dari chat berstatus ditutup'] = bool(f) and f[0]['sumber'] == 'chat' and f[0]['status'] == 'ditutup'
        r['tanpa galat JavaScript'] = not err
        if err: print('galat JS:', err)
        await b.close()
    d1("DELETE FROM agent_usulan_fitur WHERE judul LIKE 'Uji UI%'")


asyncio.run(main())
for k, v in r.items():
    print(('OK   ' if v else 'GAGAL ') + k)
gagal = [k for k, v in r.items() if not v]
print('\n' + ('LULUS' if not gagal else 'GAGAL: ' + ', '.join(gagal)))
raise SystemExit(1 if gagal else 0)
