# Mode Ibu: login sandi ibu, hanya data yang diizinkan, rute pemilik ditolak, chat tanpa alat. Jalankan: python3 uji_ibu.py
import asyncio, json, os, re, subprocess
from playwright.async_api import async_playwright, expect

DIIZINKAN = {'transaksi_bulan_ini', 'diperbarui', 'saldo', 'pengeluaran', 'jadwal_hari_ini', 'tugas_mendesak', 'langkah_hari_ini', 'lokasi_terakhir', 'kabar'}

async def main():
    subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--command',
                    "DELETE FROM pesan WHERE obrolan_id IN (SELECT id FROM obrolan WHERE peran = 'ibu'); DELETE FROM obrolan WHERE peran = 'ibu'"],
                   cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'), capture_output=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-ibu-123'); await pg.click('#btn-masuk')
        await expect(pg.locator('#lock-screen-overlay')).to_be_hidden(timeout=5000)
        r = {}
        # Kartu pemberitahuan Ibu muncul sekali setelah login pertama; tutup dulu agar tidak menghalangi klik
        if await pg.locator('#privasi-ibu-modal').is_visible():
            r['kartu pemberitahuan Ibu muncul'] = True
            await pg.click('#btn-setuju-ibu'); await pg.wait_for_timeout(600)
        sesi = await pg.evaluate("fetch('/api/sesi').then(r => r.json())")
        r['sesi ibu'] = sesi.get('ibu') is True
        d = await pg.evaluate("fetch('/api/ibu').then(r => r.json())")
        r['data ibu hanya kunci yang diizinkan'] = set(d) == DIIZINKAN
        r['transaksi ibu tanpa pemasukan'] = all(t.get('jenis') != 'Pemasukan' for t in (d.get('transaksi_bulan_ini') or []))
        teks = json.dumps(d)
        r['tanpa tagihan'] = 'tagihan' not in teks.lower() and 'jatuh_tempo' not in teks and 'cicil' not in teks.lower()
        r['saldo ada'] = bool(d.get('saldo')) and 'total' in d['saldo']
        for rute in ['/api/dasbor', '/api/dasbor/tagihan', '/api/memori', '/api/ringkasan', '/api/jadwal', '/api/skill', '/api/info']:
            st = await pg.evaluate("u => fetch(u).then(r => r.status)", rute)
            r[f'ditolak {rute}'] = st == 403
        st = await pg.evaluate("fetch('/api/push/tes', {method:'POST', headers:{'content-type':'application/json'}, body:'{}'}).then(r => r.status)")
        r['tes push ke HP Ibu sendiri boleh (Putaran 63)'] = st == 200
        r['tombol panel, kabar, dan + ada'] = all([await pg.locator(x).is_visible() for x in ('#btn-panel', '#btn-dasbor', '#btn-plus')])
        await pg.fill('#chat-input', 'anak saya di mana?'); await pg.click('#btn-kirim'); await pg.wait_for_timeout(2500)
        balas = await pg.locator('#chat-messages').inner_text()
        r['chat ibu: data terbatas, hanya web_search'] = 'IBU kunci=' in balas and 'alat=web_search,titip_ke_raka msgs' in balas and 'tagihan' not in balas.lower()
        r['chat ibu: boleh topik umum'] = 'UMUM' in balas
        await pg.fill('#chat-input', 'uangnya cukup?'); await pg.click('#btn-kirim'); await pg.wait_for_timeout(2500)
        r['chat ibu: riwayat ikut'] = 'msgs=3' in await pg.locator('#chat-messages').inner_text()
        # titip pesan: diteruskan ke pemilik
        await pg.fill('#chat-input', 'tolong titipkan jadwal ngaji ke Raka Rabu jam 7 malam'); await pg.click('#btn-kirim'); await pg.wait_for_timeout(3000)
        r['titip: berhasil diteruskan'] = 'BERHASIL diteruskan ke Raka' in await pg.locator('#chat-messages').inner_text()
        await pg.click('#btn-dasbor')
        await pg.wait_for_selector('#dasbor-ibu .ibu-kotak', timeout=8000); await pg.wait_for_timeout(500)
        r['kabar: kalimat + 3 kotak'] = await pg.locator('#dasbor-ibu .ibu-kotak').count() == 3 and 'Raka' in await pg.locator('.ibu-kalimat').inner_text() and not await pg.locator('#linimasa').is_visible()
        await pg.screenshot(path='/tmp/lifi-uji/ibu.png')
        r['rincian tertutup di awal'] = not await pg.locator('#ibu-rinci-uang').is_visible()
        await pg.locator('.ibu-kotak-kepala').nth(1).click(); await pg.wait_for_timeout(300)
        r['kotak uang bisa dibuka'] = await pg.locator('#ibu-rinci-uang').is_visible()
        await pg.locator('.ibu-kotak-kepala').nth(0).click(); await pg.wait_for_timeout(300)
        r['rincian posisi tidak terpotong'] = await pg.evaluate("[...document.querySelectorAll('#ibu-rinci-posisi .ibu-baris span')].every(e => e.scrollWidth <= e.clientWidth + 1)")
        await pg.screenshot(path='/tmp/lifi-uji/ibu2.png', full_page=False)
        await pg.click('#btn-tutup-dasbor'); await pg.wait_for_timeout(500)
        # riwayat: obrolan Ibu tersimpan, obrolan pemilik tidak terlihat dan tidak bisa dibuka
        daftar = await pg.evaluate("fetch('/api/obrolan').then(r => r.json())")
        r['riwayat ibu: satu obrolan miliknya'] = len(daftar['obrolan']) == 1 and 'anak saya' in daftar['obrolan'][0]['judul']
        out = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', "SELECT id FROM obrolan WHERE peran = 'pemilik' LIMIT 1"],
                             cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'), capture_output=True, text=True).stdout
        idp = re.findall(r'"id": "([^"]+)"', out)
        if idp:
            st = await pg.evaluate("u => fetch(u).then(r => r.status)", '/api/obrolan/' + idp[0])
            r['obrolan pemilik tidak bisa dibuka ibu'] = st == 404
            st = await pg.evaluate("u => fetch(u, {method:'DELETE', headers:{'content-type':'application/json'}}).then(r => r.status)", '/api/obrolan/' + idp[0])
            r['obrolan pemilik tidak bisa dihapus ibu'] = st == 404
        await pg.click('#btn-panel'); await pg.wait_for_timeout(500)
        r['panel: memori & skill tersembunyi'] = not await pg.locator('#btn-ke-memori').is_visible() and not await pg.locator('#btn-ke-skill').is_visible() and await pg.locator('#btn-notif').is_visible()
        await pg.click('#btn-pengaturan'); await pg.evaluate("document.querySelectorAll('#settings-modal .baris-lipat').forEach(x=>x.classList.add('buka'))"); await pg.wait_for_timeout(400)
        r['pengaturan: ukuran huruf ada, karakter & passkey tidak'] = await pg.locator('[data-huruf="besar"]').is_visible() and not await pg.locator('#btn-passkey-tambah').is_visible() and not await pg.locator('[data-mode-setelan="skena"]').is_visible()
        await pg.click('[data-huruf="besar"]')
        r['ukuran huruf berlaku'] = await pg.evaluate("document.documentElement.classList.contains('huruf-besar')")
        await pg.click('#btn-tutup-pengaturan')
        # sesi pemilik tidak terpengaruh
        await pg.evaluate("fetch('/api/keluar', {method:'POST', headers:{'content-type':'application/json'}, body:'{}'})")
        st = await pg.evaluate("fetch('/api/ibu').then(r => r.status)")
        r['keluar: sesi ibu habis'] = st == 401
        print(r); print('GAGAL:', [k for k, v in r.items() if not v]); print('errors', errs)
        await b.close()

asyncio.run(main())

# Notifikasi terpisah: langganan ibu tidak menerima notif pemilik
import hmac, hashlib, re, urllib.request, os
def notif_terpisah():
    sub = json.load(open('/tmp/lifi-uji/push-sub.json'))
    vars_ = dict(l.split('=', 1) for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.dev.vars')).read().splitlines() if '=' in l)
    async def daftar():
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            for sandi, akhir in (('sandi-ibu-123', 'hp-ibu'), (vars_['LIFI_SANDI'].strip(), 'hp-pemilik')):
                pg = await (await b.new_context()).new_page()
                await pg.goto('http://localhost:8787')
                await pg.evaluate("s => fetch('/api/masuk', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({sandi: s})})", sandi)
                isi = {**sub, 'endpoint': sub['endpoint'].replace('hp1', akhir)}
                await pg.evaluate("x => fetch('/api/push/langganan', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(x)})", isi)
            await b.close()
    asyncio.run(daftar())
    open('/tmp/lifi-uji/push-log.jsonl', 'w').close()
    kunci = hmac.new(vars_['LIFI_SESI_RAHASIA'].strip().encode(), b'lifi-push-kirim', hashlib.sha256).hexdigest()
    req = urllib.request.Request('http://localhost:8787/api/notif/kirim', data=json.dumps({'judul': 'Tes', 'pesan': 'untuk pemilik'}).encode(),
                                 headers={'Authorization': 'Bearer ' + kunci, 'Content-Type': 'application/json'}, method='POST')
    urllib.request.urlopen(req).read()
    import time; time.sleep(1.5)
    log = open('/tmp/lifi-uji/push-log.jsonl').read()
    r = {'notif pemilik sampai ke HP pemilik': 'hp-pemilik' in log, 'notif pemilik TIDAK ke HP ibu': 'hp-ibu' not in log}
    print(r); print('GAGAL:', [k for k, v in r.items() if not v])
notif_terpisah()

def titip_ditindak():
    vars_ = dict(l.split('=', 1) for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.dev.vars')).read().splitlines() if '=' in l)
    async def jalan():
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            pg = await (await b.new_context()).new_page()
            await pg.goto('http://localhost:8787')
            await pg.evaluate("s => fetch('/api/masuk', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({sandi: s})})", vars_['LIFI_SANDI'].strip())
            d = await pg.evaluate("fetch('/api/notif').then(r => r.json())")
            n = next((x for x in d['daftar'] if x['judul'] == 'Ibu menitipkan jadwal'), None)
            r = {'pemilik dapat notif titipan': bool(n), 'notif titipan punya tombol kalender': bool(n) and 'kalender' in n['tombol'][0]['label'].lower()}
            open('/tmp/lifi-uji/push-log.jsonl', 'w').close()
            hasil = await pg.evaluate("u => fetch(u, {method:'POST', headers:{'content-type':'application/json'}, body:'{}'}).then(r => r.json())", f"/api/notif/{n['id']}/tombol/0") if n else {}
            # lokal tanpa akun Google: kalender menolak dengan jelas dan tombol tetap bisa dicoba lagi
            r['tombol kalender jalan (atau Google lokal belum tersambung)'] = 'masuk kalender' in str(hasil.get('pesan', '')) or 'Google Calendar belum tersambung' in str(hasil.get('galat', ''))
            open('/tmp/lifi-uji/push-log.jsonl', 'w').close()
            hasil = await pg.evaluate("u => fetch(u, {method:'POST', headers:{'content-type':'application/json'}, body:'{}'}).then(r => r.json())", f"/api/notif/{n['id']}/tombol/{len(n['tombol']) - 1}")
            r['tombol oke jalan'] = 'Ibu sudah dikabari' in str(hasil.get('pesan', ''))
            import time; time.sleep(1.5)
            log = open('/tmp/lifi-uji/push-log.jsonl').read()
            r['ibu dapat kabar balik'] = 'hp-ibu' in log and 'hp-pemilik' not in log
            # Li-Fi pemilik tahu titipan Ibu (isi titipan saja)
            teks = await pg.evaluate("fetch('/api/chat', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({pesan:'ibu nitip apa?'})}).then(r => r.text())")
            r['Li-Fi pemilik tahu titipan ibu'] = 'TITIPAN_ADA' in teks
            await b.close()
            print(r); print('GAGAL:', [k for k, v in r.items() if not v])
    asyncio.run(jalan())
titip_ditindak()
