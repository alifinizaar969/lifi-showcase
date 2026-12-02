# Uji tampilan penggeseran (8788 + kalender tiruan + mock): notif dengan tombol Bahas membuka obrolan pembuka, kartu struk geser + Batalkan.
import asyncio, json, os, subprocess, datetime
from playwright.async_api import async_playwright
B = os.environ.get('LIFI_URL', 'http://localhost:8788')
WIB = datetime.timezone(datetime.timedelta(hours=7))
r = {}
def sql(q):
    out = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--persist-to', '/tmp/lifi-agent-state', '--json', '--command', q], cwd='..', capture_output=True, text=True).stdout
    try: return json.loads(out)[0]['results']
    except Exception: return []
ms = lambda tgl, hh, mm=0: int(datetime.datetime(*map(int, tgl.split('-')), hh, mm, tzinfo=WIB).timestamp() * 1000)
L, U = 'aaaa1111bbbb2222cccc3333dddd4444', 'eeee5555ffff6666aaaa7777bbbb8888'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page()
        err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto(B); await pg.wait_for_timeout(800)
        await pg.fill('#input-sandi', 'sandi-uji-123'); await pg.click('#btn-masuk'); await pg.wait_for_timeout(1500)
        api = lambda u, m='GET', body=None: pg.evaluate("""async ([u,m,b]) => { const r = await fetch(u, {method:m, headers:{'content-type':'application/json'}, body: b ? JSON.stringify(b) : undefined}); return r.json(); }""", [u, m, body])
        sql("DELETE FROM agent_tugas; DELETE FROM agent_sesi; DELETE FROM agent_notif; DELETE FROM notifikasi; DELETE FROM pengaturan WHERE kunci LIKE 'agent:%'; UPDATE jadwal_lifi SET aktif = 1 WHERE kunci IN ('agent','pengawal_tugas')")
        kini = ms('2026-11-23', 8)
        json.dump([{'id': L, 'nama': 'Esai Filsafat', 'deadline': '2026-12-03'}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
        await api(f'/api/agent/detak?kini={kini}', 'POST', {})
        json.dump([{'id': L, 'nama': 'Esai Filsafat', 'deadline': '2026-12-03'}, {'id': U, 'nama': 'Laporan Praktikum', 'deadline': '2026-11-25'}], open('/tmp/lifi-uji/agent-tugas.json', 'w'))
        sql(f"INSERT INTO agent_tugas (tugas_id, nama, deadline, menit_total, menit_selesai, langkah, status, perlu_susun, diperbarui, kategori) VALUES ('{U}', 'Laporan Praktikum', '2026-11-25', 330, 0, '[]', 'aktif', 1, {kini}, 'Kuliah')")
        await api(f'/api/agent/detak?kini={kini + 60000}', 'POST', {})
        await pg.evaluate('bukaPanel()'); await pg.wait_for_timeout(500); await pg.click('#btn-notif'); await pg.wait_for_timeout(1200)
        kartu = pg.locator('li', has_text='Aku geser jadwal').first
        r['notif penggeseran tampil dengan tombol Bahas & Batalkan'] = await kartu.locator('a', has_text='Bahas').count() == 1 and await kartu.locator('button', has_text='Batalkan penggeseran').count() == 1
        await pg.screenshot(path='/tmp/geser_notif.png')
        await kartu.locator('a', has_text='Bahas').click(); await pg.wait_for_timeout(2000)
        isi = await pg.locator('#chat-messages').inner_text()
        r['Bahas membuka obrolan berisi pesan pembuka (tanpa muat ulang)'] = 'Mau ada yang diubah' in isi and 'Esai Filsafat' in isi and await pg.evaluate('!location.search')
        await pg.screenshot(path='/tmp/geser_bahas.png')
        sid = sql(f"SELECT id FROM agent_sesi WHERE tugas_id = '{L}' AND status = 'rencana' ORDER BY mulai DESC LIMIT 1")[0]['id']
        await pg.fill('#chat-input', f'[[claude:geser_sesi_kerja {{"sesi_id":"{sid[:8]}","tanggal":"2026-11-28","jam_mulai":"20:00"}}]]'); await pg.click('#btn-kirim'); await pg.wait_for_timeout(3500)
        st = pg.locator('[data-aksi-id]').last
        teks = (await st.inner_text()).lower()
        r['kartu struk Geser sesi kerja + tombol Batalkan'] = 'sesi digeser' in teks and 'sab 28' in teks and await st.locator('[data-struk="batal"]').count() == 1
        await pg.screenshot(path='/tmp/geser_struk.png')
        await st.locator('[data-struk="batal"]').click(); await pg.wait_for_timeout(1500)
        r['Batalkan dari kartu: sesi kembali'] = 'dibatalkan' in (await pg.locator('[data-aksi-id]').last.inner_text()).lower() and sql(f"SELECT mulai FROM agent_sesi WHERE id = '{sid}'")[0]['mulai'] != ms('2026-11-28', 20)
        r['tanpa galat JS'] = not err
        await b.close()
asyncio.run(main())
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
