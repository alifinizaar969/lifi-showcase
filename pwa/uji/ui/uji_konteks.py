# Uji fondasi: konteks Notion sesuai kebutuhan, aturan topik, cari obrolan lama, ringkasan otomatis, kerja panjang.
# Jalankan: pwa/uji/alat/jalan.sh ui/uji_konteks.py
import asyncio, json
from playwright.async_api import async_playwright, expect

async def chat(pg, pesan, oid=''):
    return await pg.evaluate("""async ([pesan, oid]) => {
      const r = await fetch('/api/chat', { method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({ pesan, obrolan_id: oid }) });
      const teks = await r.text(); let isi = '';
      for (const b of teks.split('\\n')) { if (!b.trim()) continue; try { const o = JSON.parse(b); if (o.t === 'teks') isi += o.v; } catch {} }
      return { oid: r.headers.get('X-Obrolan-Id'), isi };
    }""", [pesan, oid])

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8787'); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk')
        await expect(pg.locator('#lock-screen-overlay')).to_be_hidden(timeout=5000)
        r = {}
        # 1. topik biasa: tanpa data Notion, ada aturan topik, ada alat cari_obrolan, token lebih besar
        a = await chat(pg, 'cek konteks')
        r['topik umum tanpa data Notion'] = 'DATA=tidak' in a['isi']
        r['aturan ikuti topik ada'] = 'TOPIK=ya' in a['isi']
        r['alat cari_obrolan terdaftar'] = 'CARIALAT=ya' in a['isi']
        r['max_tokens 4096'] = 'MAXTOK=4096' in a['isi']
        # 2. topik data: data Notion dibawa
        d = await chat(pg, 'cek konteks tugas')
        r['topik tugas membawa data'] = 'DATA=ya' in d['isi']
        # 3. lanjutan setelah topik data tetap membawa data (kata di riwayat terdekat)
        d2 = await chat(pg, 'cek konteks', d['oid'])
        r['lanjutan topik data tetap bawa data'] = 'DATA=ya' in d2['isi']
        # 4. cari obrolan lama: simpan fakta di obrolan lain, lalu cari lewat alat
        await chat(pg, 'aku lagi suka durian montong dari Wanasari')
        c = await chat(pg, 'kenang durian')
        r['cari_obrolan menemukan pesan lama'] = 'CARI:' in c['isi'] and 'durian montong' in c['isi']
        r['cari_obrolan memuat judul/waktu'] = '"obrolan"' in c['isi'] and '"waktu"' in c['isi']
        # 5. kerja panjang: batas putaran lalu rangkuman, bukan terputus diam-diam
        k = await chat(pg, 'loop terus')
        r['kerja panjang berakhir dengan rangkuman'] = 'RANGKUMAN' in k['isi'] and 'lanjut' in k['isi']
        # 6. terpotong max_tokens: ada ajakan lanjut
        t = await chat(pg, 'potong panjang')
        r['terpotong ada ajakan lanjut'] = 'kepotong' in t['isi'] and 'lanjut' in t['isi']
        # 7. ringkasan otomatis: obrolan panjang (> 20 pesan) diringkas dan dibawa kembali
        oid = ''
        for i in range(14):
            x = await chat(pg, f'ngobrol soal kebun durian bagian {i}', oid); oid = x['oid']
        await pg.wait_for_timeout(1500)
        rg = await pg.evaluate("fetch('/api/ringkasan').then(r => r.json())")
        r['ringkasan terbentuk'] = any(x['id'] == oid and 'RINGKAS' in x['isi'] for x in rg['ringkasan'])
        y = await chat(pg, 'cek konteks', oid)
        r['ringkasan dibawa ke prompt'] = 'RINGK=ya' in y['isi']
        z = await chat(pg, 'cek konteks')
        r['obrolan lain tidak membawa ringkasan itu'] = 'RINGK=tidak' in z['isi']
        # 8. tampil di Memori
        await pg.evaluate('bukaPanel()'); await pg.click('#btn-pengaturan'); await pg.evaluate("document.querySelectorAll('#settings-modal .baris-lipat').forEach(x=>x.classList.add('buka'))"); await pg.wait_for_timeout(500); await pg.click('#btn-ke-memori'); await pg.wait_for_timeout(1200)
        r['ringkasan tampil di Memori'] = await pg.locator('#ringkasan-bagian:not(.hidden) #ringkasan-daftar > div').count() >= 1
        lok = await chat(pg, 'aku di mana sekarang?')
        r['lokasi terakhir ikut ke AI'] = 'LOKASI_ADA' in json.dumps(lok)
        await pg.wait_for_timeout(61000)  # cache lokasi 1 menit
        ip = await chat(pg, 'cek data iphone')
        r['data iPhone (langkah + musik) ikut ke AI'] = 'IPHONE_ADA' in json.dumps(ip)
        print(r); print('GAGAL:', [k for k, v in r.items() if not v]); print('errors', errs)
        await b.close()

asyncio.run(main())
