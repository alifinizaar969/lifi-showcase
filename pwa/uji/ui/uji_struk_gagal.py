# Struk: klik ganda BETUL, batal, dan penyedia AI gagal (mode gagal mock). Jalankan: python3 uji_struk_gagal.py
import asyncio, json, os, subprocess
from playwright.async_api import async_playwright, expect

CHAT = """async ([pesan, oid]) => {
  const r = await fetch('/api/chat', { method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({ pesan, obrolan_id: oid || '' }) });
  const teks = await r.text(); const ev = [];
  for (const b of teks.split('\\n')) { if (b.trim()) { try { ev.push(JSON.parse(b)); } catch {} } }
  return { status: r.status, ev, oid: r.headers.get('X-Obrolan-Id') };
}"""
JALAN = "id => fetch('/api/aksi/' + id + '/jalankan', {method:'POST', headers:{'content-type':'application/json'}, body:'{}'}).then(async r => [r.status, (await r.text()).slice(0,200)])"

def gagal(mode):
    os.makedirs('/tmp/lifi-uji', exist_ok=True)
    open('/tmp/lifi-uji/gagal', 'w').write(mode)

def reset():
    pwa = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
    subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--command',
                    "UPDATE jadwal_lifi SET setelan = json_remove(setelan, '$.gaya') WHERE kunci = 'ringkasan_pagi'"], cwd=pwa, capture_output=True)

async def main():
    gagal('0'); reset()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk')
        await expect(pg.locator('#lock-screen-overlay')).to_be_hidden(timeout=5000)
        r = {}
        # klik ganda: dua BETUL bersamaan -> hanya satu yang dijalankan
        await pg.evaluate("fetch('/api/jadwal/ringkasan_pagi', {method:'PATCH', headers:{'content-type':'application/json'}, body: JSON.stringify({aktif:true})})")
        await pg.evaluate("fetch('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pesan:'x'})}).catch(()=>0)")
        ev = (await pg.evaluate(CHAT, ['hapus parkir', '']))['ev']
        struk = [e['v'] for e in ev if e.get('t') == 'struk']
        if struk:
            a, c = await asyncio.gather(pg.evaluate(JALAN, struk[0]['id']), pg.evaluate(JALAN, struk[0]['id']))
            kode = sorted([a[0], c[0]])
            r['klik ganda: satu sukses, satu ditolak'] = kode[0] == 200 and kode[1] >= 400
            r['klik ganda: tidak 500'] = 500 not in kode
        else:
            r['struk muncul'] = False
        # tambah data: langsung ditulis, tanpa struk; tersimpan sebagai aksi 'jalan' dan tidak tampil sebagai struk saat obrolan dibuka
        res = await pg.evaluate(CHAT, ['catat kopi 15 ribu', ''])
        r['catat: tanpa struk'] = not any(e.get('t') == 'struk' for e in res['ev'])
        r['catat: ada balasan teks'] = any(e.get('t') == 'teks' for e in res['ev'])
        out = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command',
                              "SELECT status, hasil FROM aksi WHERE jenis = 'catat_transaksi' ORDER BY dibuat DESC LIMIT 1"],
                             cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'), capture_output=True, text=True).stdout
        r['catat: tertulis (status jalan + id Notion)'] = '"jalan"' in out and 'halaman' in out
        def sql(q):
            return subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q],
                                  cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'), capture_output=True, text=True).stdout
        # kirim ulang pesan yang sama di obrolan yang sama -> tidak tertulis dobel
        oid = res['oid']
        await pg.evaluate(CHAT, ['catat kopi 15 ribu', oid])
        n = sql(f"SELECT COUNT(*) AS n FROM aksi WHERE obrolan_id = '{oid}' AND status = 'jalan'")
        r['kirim ulang: tidak dobel'] = '"n": 1' in n
        # AI gagal setelah menulis -> balasan tetap menyebut data yang sudah tertulis
        gagal('400')
        res = await pg.evaluate(CHAT, ['catat bensin 20 ribu', ''])
        r['AI gagal setelah tulis: sebut yang tertulis'] = 'Yang sudah tertulis' in json.dumps(res['ev'])
        gagal('0')
        # HP putus di tengah jawaban -> pesan Li-Fi dan tautan aksi tetap tersimpan
        oid2 = await pg.evaluate("""async () => { const c = new AbortController();
          const r = await fetch('/api/chat', { method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({ pesan: 'catat parkir 3 ribu' }), signal: c.signal });
          const id = r.headers.get('X-Obrolan-Id'); c.abort(); return id; }""")
        await pg.wait_for_timeout(4000)
        r['putus: pesan Li-Fi tersimpan'] = '"n": 1' in sql(f"SELECT COUNT(*) AS n FROM pesan WHERE obrolan_id = '{oid2}' AND peran = 'lifi'")
        r['putus: aksi tertaut ke pesan'] = '"n": 0' in sql(f"SELECT COUNT(*) AS n FROM aksi WHERE obrolan_id = '{oid2}' AND pesan_id IS NULL")
        # penyedia AI gagal (429 terus-menerus): bubble galat, bukan crash/diam
        gagal('400')
        res = await pg.evaluate(CHAT, ['kenang durian', ''])
        teks = json.dumps(res['ev'])
        r['AI gagal setelah alat: ada pesan galat (bukan diam)'] = any(e.get('t') in ('galat', 'error') for e in res['ev']) or 'HTTP 400' in teks
        r['AI gagal: server masih hidup'] = (await pg.evaluate("fetch('/api/sesi').then(r=>r.status)")) == 200
        gagal('0')
        res = await pg.evaluate(CHAT, ['halo lagi', ''])
        r['pulih setelah AI normal'] = any(e.get('t') == 'teks' for e in res['ev'])
        print(r); print('GAGAL:', [k for k, v in r.items() if not v]); print('errors', errs)
        await b.close()

asyncio.run(main())
