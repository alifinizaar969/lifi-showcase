"""Rumah 3D: interaksi dengan fungsi nyata, data/kontrol lama, lifecycle, fallback."""
import os, json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
B = os.environ.get('LIFI_URL', 'http://localhost:8787')
out=Path(os.environ.get('LIFI_SHOTS','/tmp/lifi-uji')); out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    def siapkan(fallback=False,tanpa_webgl=False,muat_tertunda=False):
        context=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
        page=context.new_page(); errors=[]; requests=[]
        if tanpa_webgl: context.add_init_script("const getContextAsli=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(jenis,...args){return /webgl/.test(jenis)?null:getContextAsli.call(this,jenis,...args);};")
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('request',lambda r: requests.append((r.method,r.url)))
        agent={'nyala':{'agent':True},'biaya':{'bulan_usd':.1,'hari_usd':.01,'batas':{'bulanan':5,'harian':1},'bulan_panggilan':2},'sesi':[{'nama':'Tugas uji rumah','waktu':'Besok 09.00','status':'rencana'}], 'pelajaran':[{'id':'rumah-p','status':'usulan','teks':'Pelajaran dari kegiatan uji'}], 'jurnal':[{'waktu':1731000000000,'jenis':'rencana','isi':'Jurnal uji rumah'}], 'fitur':[]}
        jadwal=[{'kunci':'agent','kelompok':'agent','aktif':True,'nama':'Agent Li-Fi'}]
        gagal={'agent':False}
        def fixture(route):
            path=route.request.url.split('/api/',1)[1].split('?')[0]
            if path=='agent' and gagal['agent']: route.fulfill(status=503,content_type='application/json',body='{"galat":"Layanan uji sedang gagal"}'); return
            if path=='jadwal/agent' and route.request.method=='PATCH': jadwal[0]['aktif']=json.loads(route.request.post_data)['aktif']
            if path=='agent/pelajaran/rumah-p': agent['pelajaran'][0]['status']='aktif'
            data={'agent':agent,'agent/ringkas':{'perlu':[{'id':'rumah-p','judul':'Usulan uji','pesan':'Tinjau pelajaran'}],'kebiasaan':[{'nama':'Membaca','hari_ini':'sudah','streak':3,'tujuh':[]}],'sesi_pekan':1},'jadwal':{'jadwal':jadwal},'pengingat':{'pengingat':[]},'agent/pelajaran/rumah-p':{'pesan':'Tersimpan'}}
            if path in data: route.fulfill(status=200,content_type='application/json',body=json.dumps(data[path])); return
            if os.environ.get('LIFI_STATIS'):
                dasar={'sesi':{'masuk':False},'masuk':{},'memori':{'aktif':[],'usulan':[]},'notif':{'belum':0,'daftar':[]},'waktu-ibadah':{'sholat':None},'panel':{'tanpa':{'jumlah':0,'obrolan':[]},'folder':[]},'obrolan':{'obrolan':[]}}
                route.fulfill(status=200,content_type='application/json',body=json.dumps(dasar.get(path,{})))
            else: route.continue_()
        page.route('**/api/**',fixture)
        if fallback: page.route('**/rumah-3d.js',lambda r:r.abort())
        page.rute_rumah=[]
        if muat_tertunda: page.route('**/rumah-3d.js',lambda r:page.rute_rumah.append(r))
        page.goto(B); page.locator('#input-sandi').fill('sandi-uji-123'); page.locator('#btn-masuk').click()
        expect(page.locator('#lock-screen-overlay')).to_be_hidden()
        assert not any('/rumah-3d.js' in u for _,u in requests), '3D tidak boleh dimuat saat chat awal'
        page.locator('#btn-logo').click(); page.locator('#btn-ke-agent').click()
        return context,page,errors,requests,gagal
    context,page,errors,requests,gagal=siapkan()
    expect(page.locator('#rumah-panggung')).to_have_attribute('data-keadaan','siap',timeout=60000)
    expect(page.locator('#rumah-kanvas canvas')).to_be_visible()
    expect(page.locator('#rumah-status')).to_contain_text('rencana')
    page.locator('#agent-modal').screenshot(path=str(out/'rumah-awal.png'))
    assert page.locator('#rumah-panel-aktivitas').is_hidden()
    sebelum_tulis=[(m,u) for m,u in requests if '/api/' in u and m!='GET']
    # Ketuk geometri meja langsung (di bawah label), bukan hanya tombol HTML.
    page.emulate_media(reduced_motion='reduce'); page.locator('[data-rumah-tempat=sofa]').tap()
    kanvas=page.locator('#rumah-kanvas canvas')
    titik_monitor=kanvas.evaluate("""el=>{
      const unit=v=>v.map(n=>n/Math.hypot(...v));
      const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
      const belakang=unit([13,15.6,18]), kanan=unit(cross([0,1,0],belakang)), atas=cross(belakang,kanan);
      const relatif=[3.18,1.27-.4,-3.15-1];
      const dot=v=>relatif.reduce((total,n,i)=>total+n*v[i],0);
      const w=el.clientWidth,h=el.clientHeight,view=Math.max(15.7,18*h/w);
      return {x:w/2+dot(kanan)*h/view,y:h/2-dot(atas)*h/view};
    }""")
    titik=page.locator('#rumah-titik')
    titik.evaluate("el=>el.style.visibility='hidden'")
    kanvas.tap(position=titik_monitor)
    titik.evaluate("el=>el.style.removeProperty('visibility')")
    expect(page.locator('#rumah-kategori')).to_have_text('Meja kerja')
    # Periksa kartu dengan gerak dikurangi agar setiap pilihan langsung menetapkan titik awalnya.
    for tempat,teks in [('meja','Tugas uji rumah'),('buku','1 usulan'),('kebiasaan','1 dari 1'),('uang','Nominal tidak ditampilkan'),('sofa','cerita'),('lifi','Mau mengobrol')]:
        b=page.locator(f'[data-rumah-tempat={tempat}]'); b.tap(timeout=60000); expect(page.locator('#rumah-isi')).to_contain_text(teks)
        expect(b).to_have_attribute('aria-pressed','true')
        assert b.bounding_box()['height']>=44
    page.emulate_media(reduced_motion='no-preference')
    awal=[float(x) for x in page.locator('#rumah-kanvas').get_attribute('data-posisi').split(',')]
    page.locator('[data-rumah-tempat=meja]').tap()
    # Tunggu Li-Fi selesai menoleh/berdiri dan benar-benar berjalan.
    page.wait_for_function("""awal=>{
      const [x,z]=document.getElementById('rumah-kanvas').dataset.posisi.split(',').map(Number);
      return Math.hypot(x-awal[0],z-awal[1])>.35;
    }""",arg=awal,timeout=60000)
    assert not any('/api/chat' in u for _,u in requests), 'Dekorasi dan kartu tidak memanggil AI'
    assert [(m,u) for m,u in requests if '/api/' in u and m!='GET']==sebelum_tulis, 'Ketuk rumah tidak menulis data'
    # Zoom dan tema/reduced motion dapat digunakan tanpa mengganti konteks.
    page.locator('[data-rumah-zoom="1"]').tap(); page.locator('[data-rumah-zoom="0"]').tap()
    page.emulate_media(reduced_motion='reduce')
    expect(page.locator('#rumah-kanvas')).to_have_attribute('data-anime','false')
    page.locator('[data-rumah-tempat=buku]').tap()
    expect(page.locator('#rumah-kanvas')).to_have_attribute('data-aktivitas','buku')
    page.evaluate("document.documentElement.classList.add('gelap')")
    page.wait_for_timeout(100)
    page.locator('[data-rumah-tempat=lifi]').tap()
    page.locator('[data-rumah-aksi=dekat]').click()
    page.locator('#rumah-panggung').screenshot(path=str(out/'rumah-karakter-dekat.png'))
    page.locator('[data-rumah-tempat=lifi]').press('Tab')
    page.evaluate("rumahLifi.pilih('buku')")
    expect(page.locator('#rumah-panggung')).to_have_attribute('data-dekat','false')
    page.locator('#agent-modal').screenshot(path=str(out/'rumah-gelap.png'))
    page.evaluate("document.documentElement.classList.remove('gelap')")
    page.locator('#agent-modal').screenshot(path=str(out/'rumah-terang.png'))
    page.evaluate("pilihMode('santri')"); page.locator('#agent-modal').screenshot(path=str(out/'rumah-santri.png'))
    page.evaluate("pilihMode('skena')"); page.locator('[data-rumah-tempat=buku]').tap()
    # Tempat baru memakai interaksi dekoratif dan panel lama, tanpa panggilan AI.
    page.locator('.rumah-jelajah summary').click()
    for k,judul in [('kamar','Sudut istirahat'),('kopi','Seduh pelan'),('vinyl','Satu sisi'),('kaset','Putar cerita'),('papan','Yang perlu'),('poster','Album pilihan')]:
        page.locator(f'[data-rumah-jelajah={k}]').click(); expect(page.locator('#rumah-judul')).to_contain_text(judul)
        if k == 'kamar':
            expect(page.locator('#rumah-kehidupan')).not_to_contain_text('Beristirahat di kasur')
            page.locator('[data-rumah-aksi=istirahat]').click()
            expect(page.locator('#rumah-kehidupan')).to_contain_text('Beristirahat di kasur')
        if k == 'kopi':
            expect(page.locator('#rumah-kanvas')).to_have_attribute('data-aktivitas','terasKopi')
            page.locator('#rumah-panggung').screenshot(path=str(out/'rumah-ngopi.png'))
    poster_awal=page.locator('#rumah-panggung').get_attribute('data-poster')
    page.locator('[data-rumah-aksi=poster]').click()
    expect(page.locator('#rumah-poster-dialog')).to_be_visible()
    expect(page.locator('#rumah-poster-gambar')).to_have_attribute('src',page.evaluate('posterRumah.url(Number(document.getElementById("rumah-panggung").dataset.poster))'))
    page.locator('#rumah-poster-dialog').press('Escape')
    expect(page.locator('#rumah-poster-dialog')).to_be_hidden();expect(page.locator('#agent-modal')).to_be_visible()
    page.locator('[data-rumah-aksi=poster]').click();page.locator('#rumah-poster-tutup').click()
    page.locator('#rumah-tab-aktivitas').click(); page.locator('#rumah-panel-aktivitas [data-rumah-tutup]').click()
    assert page.locator('#rumah-panggung').get_attribute('data-poster')==poster_awal
    page.locator('#btn-tutup-agent').click(); expect(page.locator('#agent-modal')).to_be_hidden()
    page.evaluate('bukaAgent()')
    assert page.locator('#rumah-panggung').get_attribute('data-poster')!=poster_awal
    page.locator('[data-rumah-tempat=buku]').tap()
    # Pelajaran asli tetap bisa ditindak, riwayat dan biaya tetap dapat dibaca.
    page.locator('[data-rumah-aksi=pelajaran]').click()
    expect(page.locator('#rumah-panel-aktivitas')).to_be_visible()
    expect(page.locator('#agent-info')).to_contain_text('Biaya AI agent bulan ini')
    page.locator('#agent-info [data-pelajaran=rumah-p][data-tindak=terapkan]').click()
    expect(page.locator('#agent-info .agent-status')).to_have_text('Aktif')
    page.locator('.agent-jurnal summary').click(); expect(page.locator('.agent-jurnal')).to_contain_text('Jurnal uji rumah')
    # Pengaturan saklar lama tetap nyata.
    page.locator('#rumah-panel-aktivitas [data-rumah-tutup]').click(); page.locator('#rumah-tab-pengaturan').click()
    saklar=page.locator('[data-saklar=agent]'); expect(saklar).to_have_attribute('aria-checked','true')
    saklar.click(); expect(saklar).to_have_attribute('aria-checked','false')
    expect(page.locator('#rumah-panel-pengaturan')).to_contain_text('Pengingat pribadi')
    expect(page.locator('#rumah-panel-pengaturan')).to_contain_text('Kalender Ibadah')
    # Escape menutup panel internal dan mengembalikan fokus; loop render ikut pause.
    page.locator('#rumah-panel-pengaturan [data-rumah-tutup]').press('Escape'); expect(page.locator('#rumah-tab-pengaturan')).to_be_focused()
    page.emulate_media(reduced_motion='no-preference')
    expect(page.locator('#rumah-kanvas')).to_have_attribute('data-anime','true')
    page.locator('#rumah-tab-aktivitas').click(); page.wait_for_timeout(100)
    count=page.locator('#rumah-kanvas').get_attribute('data-frame'); page.wait_for_timeout(180)
    assert count==page.locator('#rumah-kanvas').get_attribute('data-frame')
    page.locator('#rumah-panel-aktivitas [data-rumah-tutup]').click(); page.locator('#btn-tutup-agent').click(); page.wait_for_timeout(350)
    count=page.locator('#rumah-kanvas').get_attribute('data-frame'); page.wait_for_timeout(180)
    assert count==page.locator('#rumah-kanvas').get_attribute('data-frame')
    page.locator('#btn-logo').click(); page.locator('#btn-ke-agent').click(); expect(page.locator('#rumah-kanvas canvas')).to_have_count(1)
    # Galat data tidak memakai catatan lama sebagai status sukses.
    gagal['agent']=True; page.locator('#rumah-segar').click()
    expect(page.locator('#rumah-status')).to_contain_text('belum berhasil')
    page.locator('[data-rumah-tempat=meja]').tap(); expect(page.locator('#rumah-isi')).to_contain_text('belum tersedia')
    gagal['agent']=False; page.locator('#rumah-segar').click(); expect(page.locator('#rumah-status')).to_contain_text('rencana')
    # Kembali dari halaman yang dibekukan browser membangun satu canvas baru.
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
    expect(page.locator('#rumah-kanvas canvas')).to_have_count(0)
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
    expect(page.locator('#rumah-kanvas canvas')).to_have_count(1)
    expect(page.locator('#rumah-panggung')).to_have_attribute('data-keadaan','siap')
    # Kehilangan WebGL menjadi fallback fungsional, dapat dicoba ulang.
    page.evaluate("document.querySelector('#rumah-kanvas canvas').dispatchEvent(new Event('webglcontextlost',{cancelable:true}))")
    expect(page.locator('#rumah-panggung')).to_have_attribute('data-keadaan','fallback')
    page.locator('#agent-modal').screenshot(path=str(out/'rumah-fallback.png'))
    page.locator('[data-rumah-tempat=uang]').click(); expect(page.locator('#rumah-isi')).to_contain_text('Nominal tidak ditampilkan')
    page.locator('#rumah-coba').click(); expect(page.locator('#rumah-panggung')).to_have_attribute('data-keadaan','siap')
    # Siapkan draf, tidak otomatis kirim dan tidak menimpa draf pengguna.
    page.locator('[data-rumah-tempat=meja]').tap(); page.locator('[data-rumah-aksi=agenda]').click()
    expect(page.locator('#chat-input')).to_have_value('Bantu saya meninjau tugas dan agenda terdekat.')
    assert not any('/api/chat' in u for _,u in requests)
    page.locator('#chat-input').fill('Draf saya')
    page.evaluate('bukaAgent()'); page.locator('[data-rumah-tempat=sofa]').tap(); page.locator('[data-rumah-aksi=santai]').click()
    expect(page.locator('#chat-input')).to_have_value('Draf saya')
    # Penjaga peran di aksiRumahLifi tidak boleh mematikan draf pemilik yang lain.
    # (Kartu Li-Fi dibuka lewat rumahLifi.pilih — tombol titiknya mengikuti karakter yang berjalan
    # sehingga Playwright menolak tap karena tidak stabil; tidak ada entri jelajah untuk Li-Fi.)
    for tempat, aksi, draf in [('uang', 'uang', 'Bantu saya meninjau kondisi keuangan saya.'), ('kebiasaan', 'kebiasaan', 'Bagaimana perkembangan kebiasaan saya?'), ('lifi', 'cek', 'Apa yang perlu saya perhatikan dari aktivitas agent terakhir?')]:
        page.locator('#chat-input').fill('')
        page.evaluate('bukaAgent()')
        if tempat == 'lifi':
            page.evaluate("window.rumahLifi.pilih('lifi', true)")
        else:
            page.locator(f'[data-rumah-tempat={tempat}]').tap()
        page.locator(f'[data-rumah-aksi={aksi}]').click()
        expect(page.locator('#chat-input')).to_have_value(draf)
    page.locator('#chat-input').fill('')
    page.evaluate('bukaAgent()'); page.locator('[data-rumah-tempat=buku]').tap(); page.locator('[data-rumah-aksi=ingatan]').click()
    expect(page.locator('#memori-modal')).to_be_visible()
    page.locator('#btn-tutup-memori').click(); expect(page.locator('#memori-modal')).to_be_hidden()
    page.evaluate('bukaAgent()'); page.emulate_media(reduced_motion='reduce'); page.set_viewport_size({'width':320,'height':430})
    for tempat in ['meja','buku','uang','kebiasaan','sofa','lifi']:
        page.locator(f'[data-rumah-tempat={tempat}]').tap()
        expect(page.locator(f'[data-rumah-tempat={tempat}]')).to_have_attribute('aria-pressed','true')
    assert not errors,errors
    context.close()
    # Bundel gagal sekalipun, daftar tempat/aktivitas/pengaturan masih dapat dipakai.
    context,page,errors,requests,gagal=siapkan(True)
    expect(page.locator('#rumah-panggung')).to_have_attribute('data-keadaan','fallback')
    page.locator('[data-rumah-tempat=buku]').click(); page.locator('[data-rumah-aksi=pelajaran]').click()
    expect(page.locator('#agent-info')).to_contain_text('Pelajaran dari kegiatan uji')
    page.locator('#rumah-panel-aktivitas [data-rumah-tutup]').click(); page.locator('#rumah-tab-pengaturan').click(); expect(page.locator('[data-saklar=agent]')).to_be_visible()
    assert not errors,errors
    context.close()
    context,page,errors,requests,gagal=siapkan(tanpa_webgl=True)
    expect(page.locator('#rumah-panggung')).to_have_attribute('data-keadaan','fallback')
    page.locator('[data-rumah-tempat=sofa]').click(); expect(page.locator('#rumah-kategori')).to_have_text('Sofa')
    assert not errors,errors
    context.close()
    context,page,errors,requests,gagal=siapkan(muat_tertunda=True)
    page.wait_for_timeout(150)
    assert len(page.rute_rumah)==1
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));")
    page.rute_rumah[0].continue_()
    expect(page.locator('#rumah-panggung')).to_have_attribute('data-keadaan','siap',timeout=60000)
    expect(page.locator('#rumah-kanvas canvas')).to_have_count(1)
    assert not errors,errors
    context.close(); browser.close()
print('SEMUA OK: rumah 3D interaktif, data/kontrol lama, tanpa AI otomatis, draf aman, lifecycle, fallback, tema/keyboard/reduced motion.')
