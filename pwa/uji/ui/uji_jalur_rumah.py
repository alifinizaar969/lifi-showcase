"""Mesin jalan Rumah di adegan 3D sebenarnya (Putaran 81 PR B): semua pasangan tujuan, berangkat dari tiap tempat/posisi duduk,
dan titik acak. Syarat: tidak ada ruas rute yang masuk penghalang (kotak dari bentuk tergambar + lebar badan) dan semua terjangkau.
Jalankan: pwa/uji/alat/jalan.sh ui/uji_jalur_rumah.py   (LIFI_URL = server yang menyajikan /rumah-3d.js)"""
import os, math, random
from playwright.sync_api import sync_playwright
B = os.environ.get('LIFI_URL', 'http://localhost:8787')
HTML = '''<html><style>body{margin:0}#scene{width:390px;height:520px}</style><div><div id="scene"></div></div><script src="/rumah-3d.js"></script><script>window.studi=buatRumah3D(document.getElementById('scene'),[],()=>{},()=>{});</script></html>'''
GAGAL = []
def periksa(nama, ok, info=''):
    print(('OK   ' if ok else 'GAGAL ') + nama + ('' if ok else f'  -> {info}'))
    if not ok: GAGAL.append(nama)
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = b.new_page(viewport={'width': 390, 'height': 520}); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.route('**/__studi', lambda r: r.fulfill(content_type='text/html', body=HTML))
    page.goto(B + '/__studi'); page.wait_for_function('window.studi')
    peta = page.evaluate('studi.peta()'); tempat = page.evaluate('studi.tempat()')
    R = peta['radius'] - .08;  # toleransi grid 10 cm (setengah diagonal sel ±.07)
    kotak = peta['kotak']; x0, z0, x1, z1 = peta['batas']
    periksa('penghalang terbaca dari adegan', len(kotak) > 40, len(kotak))
    def menembus(a, b_):
        d = math.hypot(b_[0]-a[0], b_[1]-a[1]); n = max(1, int(d/.03))
        for t in range(n+1):
            x = a[0]+(b_[0]-a[0])*t/n; z = a[1]+(b_[1]-a[1])*t/n
            if x < x0+R or x > x1-R or z < z0+R or z > z1-R: return ('batas', x, z)
            for k in kotak:
                if k[0]-R < x < k[2]+R and k[1]-R < z < k[3]+R: return (k, x, z)
        return None
    def cek(r, a, b_):
        if r['tidakAda']: return 'tidak terjangkau'
        t = r['titik']
        for i in range(len(t)-1):
            awal = i == 0 and r['lompatAwal']
            akhir = i == len(t)-2 and r['lompatAkhir']
            if awal or akhir:
                # Kontak dengan dudukan diizinkan. Sandaran atau furnitur lain di sepanjang ruas tidak boleh dilintasi.
                ujung = t[i] if awal else t[i+1]
                def di_dalam(p, k):
                    return k[0] < p[0] < k[2] and k[1] < p[1] < k[3]
                benda_lain = [k for k in kotak if not di_dalam(ujung, k)]
                n = max(1, math.ceil(math.dist(t[i], t[i+1])/.015))
                for j in range(n+1):
                    q = [x+(y-x)*j/n for x,y in zip(t[i],t[i+1])]
                    if any(di_dalam(q,k) for k in benda_lain):
                        return f'akses masuk/keluar melintasi benda pada {q}'
                continue
            if (m := menembus(t[i], t[i+1])): return f'ruas {i} menembus {m}'
        return None
    # 1. semua pasangan tempat
    pasang = [(a, c) for a in tempat for c in tempat if a != c]
    hasil = page.evaluate('ps=>ps.map(([a,c])=>studi.rute(a,c))', pasang)
    salah = [(a, c, e) for (a, c), r in zip(pasang, hasil) if (e := cek(r, a, c))]
    periksa(f'semua {len(pasang)} pasangan tujuan: tidak menembus dan terjangkau', not salah, salah[:3])
    # 1a. tempat yang berada di dalam benda: langkah masuk pendek, dan lewat sisi yang ditentukan bila ada (mis. sofa dari depan)
    info = {k: page.evaluate(f"studi.info('{k}')") for k in tempat}
    panjang = []; salah_sisi = []
    for k in tempat:
        r = page.evaluate(f"studi.rute('lifi','{k}')")
        if r['lompatAkhir']:
            t = r['titik']; langkah = math.hypot(t[-1][0]-t[-2][0], t[-1][1]-t[-2][1])
            if langkah > 1.2: panjang.append((k, round(langkah, 2)))
            sisi = info[k].get('sisi')
            if sisi and math.hypot(t[-2][0]-sisi[0], t[-2][1]-sisi[1]) > .6: salah_sisi.append((k, [round(v, 2) for v in t[-2]], sisi))
    periksa('langkah masuk ke dalam benda <= 1,2 m (tidak menembus jauh)', not panjang, panjang)
    periksa('tempat duduk dimasuki dari sisi yang ditentukan', not salah_sisi, salah_sisi)
    # 1b. gerak nyata (peredaman kecepatan bisa memotong tikungan): badan (radius ±.31) tidak boleh masuk penghalang
    sim = page.evaluate('ps=>ps.map(([a,c])=>studi.simulasi(a,c))', pasang)
    masuk = [(a, c, round(h['min'], 3)) for (a, c), h in zip(pasang, sim) if not h['tidakAda'] and h['min'] < .31]
    periksa(f'gerak nyata {len(pasang)} rute: badan tidak masuk benda (jarak terdekat {min(h["min"] for h in sim if not h["tidakAda"]):.2f} m >= 0,31)', not masuk, masuk[:3])
    # 2. berangkat dari titik acak (ganti tujuan di tengah jalan) ke semua tempat
    random.seed(5); titik = []
    while len(titik) < 25:
        q = [random.uniform(x0+.4, x1-.4), random.uniform(z0+.4, z1-.4)]
        # hanya titik bebas yang tersambung ke area utama (kantong tertutup di antara semak bukan tempat Li-Fi berdiri)
        if page.evaluate('q=>{const r=studi.rute(q,q);return !r.lompatAkhir&&!studi.rute("lifi",q).tidakAda}',q): titik.append(q)
    pasang2 = [(q, c) for q in titik for c in tempat]
    hasil2 = page.evaluate('ps=>ps.map(([a,c])=>studi.rute(a,c))', pasang2)
    salah2 = [(a, c, e) for (a, c), r in zip(pasang2, hasil2) if (e := cek(r, a, c))]
    periksa(f'{len(pasang2)} rute dari titik acak (tujuan diganti di tengah jalan)', not salah2, salah2[:3])
    # 3. tidak ada jalan memutar yang konyol
    def rasio_dari(t): return sum(math.hypot(t[i+1][0]-t[i][0], t[i+1][1]-t[i][1]) for i in range(len(t)-1)) / max(.5, math.hypot(t[-1][0]-t[0][0], t[-1][1]-t[0][1]))
    # rute yang berpangkal/berujung di dalam benda (duduk di tengah sofa) wajar memutar benda besar; yang dihitung hanya titik berdiri bebas
    urut = sorted(((rasio_dari(r['titik']), a, c) for (a, c), r in zip(pasang, hasil) if not r['lompatAwal'] and not r['lompatAkhir']), reverse=True)
    periksa(f'rute tidak terlalu berkelok (rasio terbesar {urut[0][0]:.2f} <= 6)', urut[0][0] <= 6, urut[:3])
    print('   rasio terbesar:', [(round(x, 2), a, c) for x, a, c in urut[:4]])
    periksa('tanpa galat JavaScript', not errs, errs[:1])
    b.close()
print('\n' + ('LULUS' if not GAGAL else 'GAGAL: ' + ', '.join(GAGAL)))
raise SystemExit(1 if GAGAL else 0)
