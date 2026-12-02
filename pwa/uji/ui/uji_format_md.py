# Uji tampilan format jawaban Li-Fi (wrangler 8787): tabel markdown, daftar, judul, tebal; teks tanpa tabel tidak berubah.
import asyncio
from playwright.async_api import async_playwright
r = {}
CONTOH = """### Agenda hari ini
| Waktu | Kegiatan |
|---|---|
| **10.00–18.00** | Core Time |
| 18.15–19.30 | Mengaji Al-Qur'an |

Tidak ada deadline hari ini.

Tagihan terdekat:
- **My Im3**: Rp111.000, 24 Nov
- **Dana Cicil**: Rp28.755, 27 Nov"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for nama, opsi in [('gelap', {'color_scheme': 'dark'}), ('terang', {'color_scheme': 'light'})]:
            pg = await (await b.new_context(viewport={'width': 390, 'height': 844}, **opsi)).new_page()
            err = []; pg.on('pageerror', lambda e: err.append(str(e)))
            await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
            await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk'); await pg.wait_for_timeout(1500)
            h = await pg.evaluate('(t) => renderMd(t)', CONTOH)
            if nama == 'gelap':
                r['tabel jadi <table> dengan 2 kolom, 2 baris'] = h.count('<th>') == 2 and h.count('<tr>') == 3 and '<div class="tabel-md">' in h
                r['garis |---| tidak tampil'] = '---' not in h
                r['tebal di dalam sel'] = '<td><strong>10.00–18.00</strong></td>' in h
                r['daftar poin tetap'] = h.count('<li>') == 2
                r['judul ### jadi judul-md'] = '<p class="judul-md">Agenda hari ini</p>' in h
                r['kode HTML tetap di-escape'] = '<script>' not in await pg.evaluate("(t) => renderMd(t)", '| a | b |\n|---|---|\n| <script>x</script> | 1 |')
                r['pipa biasa tanpa garis bukan tabel'] = '<table' not in await pg.evaluate("(t) => renderMd(t)", 'pilih A | B saja')
                r['baris kurang sel tetap rapi'] = (await pg.evaluate("(t) => renderMd(t)", '| a | b | c |\n|---|---|---|\n| 1 |')).count('<td>') == 3
                r['blok kode berisi | tidak jadi tabel'] = '<table' not in await pg.evaluate("(t) => renderMd(t)", '```\n| a | b |\n|---|---|\n```')
            await pg.evaluate("""(t) => { const box = document.getElementById('chat-messages'); box.innerHTML = ''; box.appendChild(gelembungLifi(t, '03.28')); }""", CONTOH)
            await pg.wait_for_timeout(500)
            await pg.screenshot(path=f'/tmp/format_{nama}.png')
            r[f'{nama}: tanpa galat JS'] = not err
        k = await (await b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')).new_page()
        await k.goto('http://localhost:8787'); await k.wait_for_timeout(800)
        await k.fill('#input-sandi', 'sandi-uji-123'); await k.click('#btn-masuk'); await k.wait_for_timeout(1500)
        await k.evaluate("(t) => { const d = document.createElement('div'); d.innerHTML = renderMd(t); document.body.appendChild(d); }", CONTOH)
        r['kurangi gerak: tabel tanpa animasi'] = await k.evaluate("getComputedStyle(document.querySelector('.tabel-md')).animationName") == 'none'
        await b.close()
asyncio.run(main())
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
