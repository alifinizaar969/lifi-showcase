# Uji gaya notifikasi per jadwal: usul lewat chat -> struk -> BETUL -> tersimpan; jadwal tanpa AI menolak gaya.
# Jalankan: python3 uji_gaya_notif.py (server mock + wrangler hidup)
import asyncio, json, subprocess, os
from playwright.async_api import async_playwright, expect

JS = """async ([pesan]) => {
  const r = await fetch('/api/chat', { method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({ pesan }) });
  const teks = await r.text(); const ev = [];
  for (const b of teks.split('\\n')) { if (b.trim()) { try { ev.push(JSON.parse(b)); } catch {} } }
  return ev;
}"""

def reset():
    # tes harus bisa diulang: kembalikan gaya ke bawaan di D1 lokal
    pwa = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
    subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--command',
                    "UPDATE jadwal_lifi SET setelan = json_remove(setelan, '$.gaya') WHERE kunci = 'ringkasan_pagi'"],
                   cwd=pwa, capture_output=True)

async def main():
    reset()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk')
        await expect(pg.locator('#lock-screen-overlay')).to_be_hidden(timeout=5000)
        r = {}
        ev = await pg.evaluate(JS, ['notif pagi santri'])
        struk = [e['v'] for e in ev if e.get('t') == 'struk']
        r['tanpa struk (langsung diubah)'] = len(struk) == 0
        j = await pg.evaluate("fetch('/api/jadwal').then(r => r.json())")
        pagi = [x for x in j['jadwal'] if x['kunci'] == 'ringkasan_pagi'][0]
        r['tersimpan gaya santri'] = pagi['setelan'].get('gaya') == 'santri' and 'gaya santri' in pagi['keterangan']
        r['jam tidak ikut berubah'] = pagi['setelan'].get('jam') == '06:30'
        ev2 = await pg.evaluate(JS, ['notif patroli skena'])
        r['patroli menolak gaya (tanpa struk)'] = not any(e.get('t') == 'struk' for e in ev2)
        print(r); print('GAGAL:', [k for k, v in r.items() if not v]); print('errors', errs)
        await b.close()

asyncio.run(main())
