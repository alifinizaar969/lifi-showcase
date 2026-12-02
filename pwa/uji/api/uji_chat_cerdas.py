# Uji chat lebih cerdas (wrangler KEDUA 8788 dengan kalender tiruan + mock.py): kalender di konteks, sistem dua blok untuk cache,
# model otomatis, jejak alat baca, tandai tanpa pengeluaran, pencatat biaya chat.
import json, os, urllib.request, urllib.error
B = os.environ.get('LIFI_URL', 'http://localhost:8788')
r = {}
def minta(path, metode='GET', body=None, kue=None):
    req = urllib.request.Request(B + path, method=metode, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'content-type': 'application/json', **({'cookie': kue} if kue else {})})
    try: res = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e: res = e
    return res.status, res.read().decode(), [c.split(';')[0] for c in (res.headers.get_all('set-cookie') or [])]
TERAKHIR = {}
def chat(kue, pesan, lanjut=False):
    body = {'pesan': pesan, 'gaya': 'netral', **({'obrolan_id': TERAKHIR['id']} if lanjut and TERAKHIR.get('id') else {})}
    req = urllib.request.Request(B + '/api/chat', method='POST', data=json.dumps(body).encode(), headers={'content-type': 'application/json', 'cookie': kue})
    res = urllib.request.urlopen(req); isi = res.read().decode(); TERAKHIR['id'] = res.headers.get('x-obrolan-id')
    ev = [json.loads(x) for x in isi.strip().split('\n') if x.strip()]
    return ''.join(e['v'] for e in ev if e['t'] == 'teks'), ev
st, _, ck = minta('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'}); own = ck[0]
minta('/api/pengaturan', 'PUT', {'model': 'otomatis'}, own)
info = json.loads(minta('/api/info', kue=own)[1])
r['model bawaan otomatis'] = info['model'] == 'otomatis' and 'otomatis' in info['otak']

t, ev = chat(own, 'cek sistem jadwal agenda hari ini')
s = json.loads(t.split('SISTEM=', 1)[1])
r['sistem satu blok tetap ber-cache'] = s['blok'] == 1 and s['cache'] == [True]
r['waktu & konteks di blok KONTEKS pesan terakhir, bukan di sistem'] = s['waktu_di_berubah'] and not s['waktu_di_tetap']
r['titik cache di pesan terakhir'] = s['titik_pesan'] and s['titik_pesan'][-1] == s['jml_pesan'] - 1
r['topik jadwal: tugas+kalender ada, tagihan/keuangan tidak'] = s['tugas'] and s['kalender'] and not s['tagihan'] and not s['keuangan']
r['aturan CEK DULU di blok tetap'] = s['cek_dulu']
r['kalender hari ini+besok ikut di konteks (topik jadwal), dengan jam selesai'] = s['kalender'] and s['selesai_kalender']
r['otomatis: topik data rutin → Haiku (hemat biaya, Putaran 72)'] = s['model'] == 'claude-haiku-5-5'
r['alat tandai_tanpa_pengeluaran tersedia'] = s['alat_nihil']
t, ev = chat(own, 'cek sistem berapa saldo dan tagihan bulan ini', lanjut=True)
s = json.loads(t.split('SISTEM=', 1)[1])
r['topik uang: keuangan+tagihan ada, kalender tidak'] = s['tagihan'] and s['keuangan'] and not s['kalender']
r['riwayat ikut diberi titik cache (pesan ke-2 dst.)'] = len(s['titik_pesan']) == 2 and s['titik_pesan'][0] == s['jml_pesan'] - 2
t, ev = chat(own, 'cek sistem halo apa kabar')
s = json.loads(t.split('SISTEM=', 1)[1])
r['otomatis: obrolan ringan → Haiku, tanpa kalender'] = s['model'] == 'claude-haiku-5-5' and not s['kalender']
t, ev = chat(own, 'cek sistem tolong jelaskan kenapa langit biru')
r['otomatis: butuh penalaran → Sonnet'] = json.loads(t.split('SISTEM=', 1)[1])['model'] == 'claude-sonnet-5-5'
minta('/api/pengaturan', 'PUT', {'model': 'haiku'}, own)
t, ev = chat(own, 'cek sistem jadwal agenda hari ini')
r['pilihan Haiku tetap Haiku walau topik data'] = json.loads(t.split('SISTEM=', 1)[1])['model'] == 'claude-haiku-5-5'
minta('/api/pengaturan', 'PUT', {'model': 'otomatis'}, own)
r['model tak dikenal ditolak'] = minta('/api/pengaturan', 'PUT', {'model': 'opus'}, own)[0] == 400

# jejak alat baca
import datetime
hari = (datetime.datetime.utcnow() + datetime.timedelta(hours=7)).strftime('%Y-%m-%d')
t, ev = chat(own, f'[[claude:lihat_jadwal {{"tanggal":"{hari}"}}]]')
r['lihat_jadwal: jam selesai ikut terbaca'] = 'ALAT:' in t and 'selesai' in t
r['jejak "📅 kalender dicek" dikirim'] = any(e['t'] == 'baca' and e['v'] == '📅 kalender dicek' for e in ev)
st, isi, _ = minta('/api/obrolan', kue=own); oid = json.loads(isi)['obrolan'][0]['id']
psn = json.loads(minta('/api/obrolan/' + oid, kue=own)[1])['pesan']
r['jejak tersimpan di pesan (muncul lagi saat dibuka)'] = any(p.get('alat') == '📅 kalender dicek' for p in psn)
t, ev = chat(own, 'cek sistem halo')
r['pesan tanpa alat: tanpa jejak'] = not any(e['t'] == 'baca' for e in ev)

# tanpa pengeluaran
t, ev = chat(own, '[[claude:tandai_tanpa_pengeluaran {}]]')
r['tandai tanpa pengeluaran: berhasil'] = 'ALAT:BERHASIL' in t and ('tidak akan muncul' in t or 'tidak aktif' in t)
r['jejak 🙅 dikirim'] = any(e['t'] == 'baca' and 'tanpa pengeluaran' in e['v'] for e in ev)

# biaya chat
info = json.loads(minta('/api/info', kue=own)[1])
bc = info.get('biaya_chat') or {}
r['biaya chat tercatat (pesan & usd > 0)'] = bc.get('hari_pesan', 0) >= 6 and bc.get('bulan_usd', 0) > 0
per = {m['model']: m for m in bc.get('per_model', [])}
r['biaya dipisah per model'] = 'sonnet' in per and 'haiku' in per
r['Sonnet per pesan lebih mahal dari Haiku'] = per and per['sonnet']['usd'] / per['sonnet']['pesan'] > 10 * per['haiku']['usd'] / per['haiku']['pesan']
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
