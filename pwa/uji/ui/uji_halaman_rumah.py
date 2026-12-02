"""Halaman utama Rumah: navigasi logo, draf/gulir/history, panel dan rutinitas lokal."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
B=os.environ.get('LIFI_URL','http://localhost:8787')
out=Path(os.environ.get('LIFI_SHOTS','/tmp/lifi-uji'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    context=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
    page=context.new_page();errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
    if os.environ.get('LIFI_STATIS'):
        def fixture(route):
            k=route.request.url.split('/api/',1)[1].split('?')[0]
            data={'sesi':{'masuk':False},'masuk':{},'panel':{'tanpa':{'jumlah':0,'obrolan':[]},'folder':[]},'obrolan':{'obrolan':[]},'memori':{'aktif':[],'usulan':[]},'notif':{'belum':0,'daftar':[]},'waktu-ibadah':{'sholat':None},'jadwal':{'jadwal':[]},'pengingat':{'pengingat':[]},'agent/ringkas':{'perlu':[],'kebiasaan':[],'sesi_pekan':0},'agent':{'biaya':{'bulan_usd':0,'hari_usd':0,'batas':{'bulanan':5,'harian':1},'bulan_panggilan':0},'sesi':[],'jurnal':[],'pelajaran':[],'fitur':[]}}
            route.fulfill(status=200,content_type='application/json',body=json.dumps(data.get(k,{})))
        page.route('**/api/**',fixture)
    page.goto(B);page.locator('#input-sandi').fill('sandi-uji-123');page.locator('#btn-masuk').click()
    expect(page.locator('#lock-screen-overlay')).to_be_hidden();expect(page.locator('#tab-chat')).to_be_visible()
    assert not any('/rumah-3d.js' in u for u in requests)
    page.locator('#chat-input').fill('Draf yang harus tetap ada')
    page.locator('#chat-input').blur();page.wait_for_timeout(500)  # Selesaikan penyesuaian keyboard sebelum pengguna menggulir.
    page.locator('#chat-messages').evaluate("e=>{e.innerHTML='<div style=\"height:2000px\">Percakapan uji</div>';e.scrollTop=170;e.dataset.uji='tetap';}")
    page.locator('#btn-logo').click();expect(page.locator('#pemilih-halaman')).to_be_visible()
    gulir_sebelum=page.locator('#chat-messages').evaluate('e=>e.scrollTop')
    assert abs(gulir_sebelum-170)<2,gulir_sebelum
    page.locator('#btn-ke-chat').press('ArrowDown');expect(page.locator('#btn-ke-agent')).to_be_focused();page.locator('#btn-ke-agent').press('Enter')
    expect(page.locator('#agent-modal')).to_be_visible();expect(page.locator('#tab-chat')).to_be_hidden()
    assert page.locator('#agent-modal').evaluate("e=>e.parentElement.tagName")=='MAIN'
    assert page.locator('#panel-kiri #btn-ke-agent').count()==0
    expect(page.locator('#rumah-panggung')).to_have_attribute('data-keadaan','siap',timeout=60000)
    page.wait_for_function("['jalan','duduk','kegiatan'].includes(document.getElementById('rumah-kanvas').dataset.fase)",timeout=60000)  # waktu simulasi mengikuti FPS; renderer perangkat lunak CI lambat
    expect(page.locator('#rumah-kehidupan')).to_contain_text('Ilustrasi')
    page.emulate_media(reduced_motion='reduce')
    page.locator('[data-rumah-tempat=lifi]').click();page.locator('[data-rumah-aksi=dekat]').click()
    for sudut in ['depan','samping','belakang','isometrik']:
        page.locator(f'[data-rumah-sudut={sudut}]').click()
        page.locator('#rumah-panggung').screenshot(path=str(out/f'rumah-studi-{sudut}.png'))
    page.locator('[data-rumah-sudut=depan]').click()
    for ekspresi in ['santai','senang','penasaran','fokus','mengantuk','tidur']:
        page.locator(f'[data-rumah-ekspresi={ekspresi}]').click()
        page.locator('#rumah-panggung').screenshot(path=str(out/f'rumah-ekspresi-{ekspresi}.png'))
    page.locator('[data-rumah-zoom="0"]').click();page.emulate_media(reduced_motion='no-preference')
    poster=page.locator('#rumah-panggung').get_attribute('data-poster')
    page.locator('#rumah-tab-aktivitas').click();expect(page.locator('#rumah-panel-aktivitas')).to_be_visible()
    expect(page.locator('#agent-info')).to_contain_text('Biaya AI agent')
    expect(page.locator('#rumah-panel-rumah')).to_have_attribute('inert','')
    count=page.locator('#rumah-kanvas').get_attribute('data-frame');page.wait_for_timeout(150)
    assert count==page.locator('#rumah-kanvas').get_attribute('data-frame')
    page.locator('#rumah-panel-aktivitas [data-rumah-tutup]').press('Escape')
    expect(page.locator('#rumah-panel-aktivitas')).to_be_hidden();expect(page.locator('#agent-modal')).to_be_visible()
    expect(page.locator('#rumah-tab-aktivitas')).to_be_focused()
    page.locator('#rumah-tab-pengaturan').click();expect(page.locator('#rumah-panel-pengaturan')).to_be_visible()
    page.locator('#rumah-panel-pengaturan [data-rumah-tutup]').click()
    assert page.locator('#rumah-panggung').get_attribute('data-poster')==poster
    page.go_back();expect(page.locator('#tab-chat')).to_be_visible()
    expect(page.locator('#chat-input')).to_have_value('Draf yang harus tetap ada')
    assert page.locator('#chat-messages').get_attribute('data-uji')=='tetap'
    gulir_sesudah=page.locator('#chat-messages').evaluate('e=>e.scrollTop')
    assert abs(gulir_sesudah-gulir_sebelum)<2,(gulir_sebelum,gulir_sesudah)
    page.go_forward();expect(page.locator('#agent-modal')).to_be_visible()
    assert page.locator('#rumah-panggung').get_attribute('data-poster')!=poster
    page.locator('#btn-logo').click();page.locator('#btn-ke-chat').click();expect(page.locator('#tab-chat')).to_be_visible()
    page.set_viewport_size({'width':320,'height':430});page.locator('#btn-logo').click()
    box=page.locator('#pemilih-halaman').bounding_box();assert box['x']>=0 and box['x']+box['width']<=320
    page.locator('#btn-ke-chat').press('Escape');expect(page.locator('#pemilih-halaman')).to_be_hidden()
    # Gerbang peran sesudah Rumah dibuka untuk tamu: tombol tampil, Rumah terbuka (mode hanya-lihat),
    # tetapi panel pemilik dan draf pemilik tetap tertutup. Simulasi lewat state + kelas html
    # (bukan login sungguhan — login peran nyata ada di uji_rumah_tamu.py).
    for peran, kelas in (('ibu', 'ibu'), ('teman', 'teman'), ('pasangan', 'pasangan')):
        page.evaluate(f"state.ibu=false;state.teman=false;state.pasangan=false;document.documentElement.classList.remove('ibu','teman','pasangan');state.{peran}=true;document.documentElement.classList.add('{kelas}')")
        page.locator('#btn-logo').click(); expect(page.locator('#btn-ke-agent')).to_be_visible()
        page.evaluate("halamanLifi.pilih('rumah')"); expect(page.locator('#agent-modal')).to_be_visible()
        page.evaluate("bukaAgent('aktivitas')")
        assert page.locator('#rumah-panel-aktivitas').is_hidden(), peran + ': bukaAgent paksa membuka panel'
        page.evaluate("window.aksiRumahLifi('uang')")
        expect(page.locator('#chat-input')).to_have_value('Draf yang harus tetap ada')
        page.go_back(); expect(page.locator('#tab-chat')).to_be_visible()
        page.go_forward(); expect(page.locator('#agent-modal')).to_be_visible()
        page.evaluate("halamanLifi.pilih('chat')"); expect(page.locator('#tab-chat')).to_be_visible()
    assert not any('/api/chat' in u for u in requests)
    assert not errors, errors
    context.close();browser.close()
print('SEMUA OK: logo/popover/keyboard, Rumah utama, draf/gulir/history, panel/fokus, rutinitas otomatis, akses peran, tanpa AI.')
