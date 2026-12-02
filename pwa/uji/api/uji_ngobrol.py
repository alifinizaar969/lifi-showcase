# Uji Mode ngobrol (wrangler KEDUA 8788 + mock.py; D1 di /tmp/lifi-agent-state): prompt khusus, tanpa data operasional dan alat aksi,
# alat baca ingatan, deteksi otomatis, pilihan manual, header X-Mode.
import json, os, subprocess, urllib.request, urllib.error
B = os.environ.get('LIFI_URL', 'http://localhost:8788')
r = {}
def minta(path, metode='GET', body=None, kue=None):
    req = urllib.request.Request(B + path, method=metode, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'content-type': 'application/json', **({'cookie': kue} if kue else {})})
    try: res = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e: res = e
    return res.status, res.read().decode(), res.headers, [c.split(';')[0] for c in (res.headers.get_all('set-cookie') or [])]
def d1(sql):
    return subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'lifi-db', '--local', '--persist-to', '/tmp/lifi-agent-state', '--json', '--command', sql],
                          capture_output=True, text=True, cwd='..').stdout
def teks(isi): return ''.join(json.loads(x)['v'] for x in isi.strip().split('\n') if x.strip() and json.loads(x)['t'] == 'teks')
def tanya(kue, pesan, **extra):
    st, isi, h, _ = minta('/api/chat', 'POST', {'pesan': pesan, 'gaya': 'skena', **extra}, kue)
    return st, teks(isi), h.get('X-Mode')
def info(kue, pesan, **extra):
    st, t, mode = tanya(kue, 'cek bentuk ' + pesan, **extra)
    return json.loads(t.split('NGOBROL=', 1)[1]), mode
st, _, _, ck = minta('/api/masuk', 'POST', {'sandi': 'sandi-uji-123'}); own = ck[0]
minta('/api/pengaturan', 'PUT', {'model': 'otomatis'}, own)
d1("DELETE FROM ingatan WHERE id LIKE 'uji-ng-%'")
now = 1700000000000
d1(f"INSERT INTO ingatan (id,kategori,isi,status,disematkan,sumber,dibuat,diubah) VALUES ('uji-ng-1','hobi','Suka ngopi hitam tanpa gula','aktif',0,'manual',{now},{now}),('uji-ng-2','hobi','Rahasia usulan kopi susu','usulan',0,'manual',{now},{now})")

a, m = info(own, 'aku lagi galau banget soal hubungan', mode='ngobrol')
r['manual ngobrol: prompt khusus'] = a['ngobrol'] and m == 'ngobrol'
r['ngobrol: tanpa data tugas/tagihan'] = not a['data']
r['ngobrol: hanya alat baca ingatan, tanpa web_search/alat aksi'] = a['alat'] == ['cari_ingatan']
r['ngobrol: Sonnet'] = a['model'] == 'claude-sonnet-5-5'
a, m = info(own, 'aku lagi galau banget soal hubungan', mode='biasa')
r['manual biasa: bukan ngobrol, alat penuh'] = not a['ngobrol'] and m == 'biasa' and 'catat_transaksi' in a['alat']
a, m = info(own, 'aku capek banget, pengen curhat soal pasangan')
r['otomatis: curhat -> ngobrol'] = a['ngobrol'] and m == 'ngobrol'
a, m = info(own, 'tampilkan obrolan pasangan terbaru')
r['otomatis: tanya obrolan pasangan -> biasa (alat baca tersedia)'] = not a['ngobrol'] and m == 'biasa' and 'lihat_obrolan_orang' in a['alat']
a, m = info(own, 'catat 15 ribu bakso')
r['otomatis: butuh alat -> biasa'] = not a['ngobrol'] and m == 'biasa'
a, m = info(own, 'catat 15 ribu bakso', mode='ngobrol')
r['manual ngobrol tidak menimpa permintaan alat'] = not a['ngobrol'] and m == 'biasa'
a, m = info(own, 'iya juga ya', mode='auto', mode_sebelumnya='ngobrol')
r['otomatis: lanjut ngobrol bila giliran sebelumnya ngobrol'] = a['ngobrol'] and m == 'ngobrol'
a, m = info(own, 'iya juga ya', mode='auto')
r['otomatis: pesan netral tanpa riwayat -> biasa'] = not a['ngobrol']
st, t, m = tanya(own, '[[claude:cari_ingatan {"kata":"ngopi"}]] curhat dong', mode='ngobrol')
r['cari_ingatan: menemukan ingatan aktif'] = 'ngopi hitam' in t
r['cari_ingatan: tidak membocorkan usulan'] = 'kopi susu' not in t
d1("DELETE FROM ingatan WHERE id LIKE 'uji-ng-%'")
gagal = [k for k, v in r.items() if not v]
print('SEMUA OK' if not gagal else 'GAGAL:', gagal if gagal else '', f'({len(r)} pemeriksaan)')
