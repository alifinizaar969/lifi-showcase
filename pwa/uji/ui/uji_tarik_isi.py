"""Touch Events/native scrolling: tarik isi hanya Dasbor/Profil dan hanya mulai dari atas."""
import os, json
from playwright.sync_api import sync_playwright, expect
B = os.environ.get('LIFI_URL', 'http://localhost:8787')
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    context = browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
    page = context.new_page(); errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    if os.environ.get('LIFI_STATIS'):
        def fixture(route):
            path=route.request.url.split('/api/',1)[1].split('?')[0]
            data={'sesi':{'masuk':False},'masuk':{},'memori':{'aktif':[],'usulan':[]},'notif':{'belum':0,'daftar':[]},'waktu-ibadah':{'sholat':None},'panel':{'tanpa':{'jumlah':0,'obrolan':[]},'folder':[]},'obrolan':{'obrolan':[]}}
            route.fulfill(status=200,content_type='application/json',body=json.dumps(data.get(path,{})))
        page.route('**/api/**',fixture)
    page.goto(B)
    page.locator('#input-sandi').fill('sandi-uji-123'); page.locator('#btn-masuk').click()
    expect(page.locator('#lock-screen-overlay')).to_be_hidden()
    cdp=context.new_cdp_session(page)
    assert page.locator('[data-tarik-isi]').evaluate_all('es=>es.map(e=>e.dataset.tarikIsi).sort()') == ['settings-modal','tab-dasbor']
    def open_sheet(id):
        page.evaluate("id=>{const r=document.getElementById(id); bukaLembar(r); const h=r.querySelector('[data-pegangan-lembar]'); let area=r.querySelector('.uji-isi'); if(!area){ area=document.createElement('div'); area.className='uji-isi'; area.style.cssText='height:1800px;flex:none;padding:0'; area.textContent='Isi noninteraktif untuk uji gulir'; h.after(area); } (r.matches('.lembar')?r:r.firstElementChild).scrollTop=0; }",id)
        page.wait_for_timeout(500)
        return page.locator('#'+id if id=='tab-dasbor' else '#'+id+' > .sheet-bawah')
    def touch(surface,dy,dx=0,cancel=False,drag=False,point=None):
        r=surface.bounding_box(); x,y=point or (r['x']+r['width']*.55,min(r['y']+r['height']-100,506))
        top=r['y']; stamp=page.evaluate('(performance.timeOrigin+performance.now())/1000')
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','timestamp':stamp,'touchPoints':[{'x':x,'y':y,'id':1}]})
        for i in range(1,7):
            page.wait_for_timeout(75)
            cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','timestamp':stamp+i*.075,'touchPoints':[{'x':x+dx*i/6,'y':y+dy*i/6,'id':1}]})
        if drag:
            assert surface.evaluate("e=>e.classList.contains('lembar-ditarik')"), 'Tarikan dari isi atas harus menggerakkan lembar'
            assert surface.bounding_box()['y'] > top+8
        else:
            assert not surface.evaluate("e=>e.classList.contains('lembar-ditarik')"), 'Gulir/kontrol tidak boleh menjadi tarik-tutup'
        cdp.send('Input.dispatchTouchEvent',{'type':'touchCancel' if cancel else 'touchEnd','timestamp':stamp+.451,'touchPoints':[]})
        page.wait_for_timeout(300)
    for id in ['tab-dasbor','settings-modal']:
        surface=open_sheet(id); root=page.locator('#'+id)
        touch(surface,45,drag=True)
        expect(root).to_be_visible()
        assert surface.evaluate('e=>e.scrollTop') <= 1
        touch(surface,100,cancel=True,drag=True); expect(root).to_be_visible()
        touch(surface,-140); expect(root).to_be_visible()
        assert surface.evaluate('e=>e.scrollTop') > 0, 'Tarik naik tetap native scroll'
        # Mulai dari tengah, lalu sampai atas dalam sentuhan yang sama: tidak boleh menutup.
        surface.evaluate('e=>e.scrollTop=80'); page.wait_for_timeout(120)
        touch(surface,220); expect(root).to_be_visible()
        assert surface.evaluate('e=>e.scrollTop') <= 1
        # Lepas dan mulai tarikan baru dari posisi atas: kini boleh menutup.
        touch(surface,190,drag=True); expect(root).to_be_hidden()
        surface=open_sheet(id)
        if id=='settings-modal': page.evaluate('bukaPanel()'); page.wait_for_timeout(500)
        touch(surface,0,dx=90); expect(root).to_be_visible()
        if id=='settings-modal':
            assert page.evaluate("document.getElementById('app').classList.contains('panel-buka')")
            page.evaluate('tutupPanel()'); page.wait_for_timeout(400)
        # Scroller bersarang dan kontrol interaktif tidak diambil alih.
        page.locator('#'+id+' .uji-isi').evaluate("e=>{e.innerHTML='<div class=\"uji-nested\" style=\"height:120px;overflow:auto\"><div style=\"height:500px\">Gulir bersarang</div></div><input class=\"uji-input\" aria-label=\"Uji input\"><button type=\"button\" class=\"uji-tombol\">Ketuk</button><label><input class=\"uji-centang\" type=\"checkbox\">Pilihan</label><input class=\"uji-slider\" type=\"range\">'; e.querySelector('.uji-tombol').onclick=()=>window.ketukan=(window.ketukan||0)+1;}")
        nested=page.locator('#'+id+' .uji-nested'); r=nested.bounding_box()
        touch(surface,-65,point=(r['x']+r['width']/2,r['y']+80)); expect(root).to_be_visible()
        assert nested.evaluate('e=>e.scrollTop') > 0
        nested.evaluate('e=>e.scrollTop=0'); page.wait_for_timeout(100)
        touch(surface,80,point=(r['x']+r['width']/2,r['y']+60)); expect(root).to_be_visible()
        field=page.locator('#'+id+' .uji-input'); field.fill('tetap bisa mengetik')
        field.blur(); page.wait_for_timeout(400)
        r=field.bounding_box(); touch(surface,90,point=(r['x']+20,r['y']+r['height']/2)); expect(root).to_be_visible()
        page.locator('#'+id+' .uji-tombol').tap()
        assert page.evaluate('window.ketukan') >= 1
        page.locator('#'+id+' .uji-centang').check(); expect(page.locator('#'+id+' .uji-centang')).to_be_checked()
        slider=page.locator('#'+id+' .uji-slider'); r=slider.bounding_box()
        old=float(slider.input_value())
        touch(surface,0,dx=35,point=(r['x']+r['width']/2,r['y']+r['height']/2))
        assert float(slider.input_value()) > old, 'Slider harus tetap merespons sentuhan'
        slider.blur()
        # Pilihan/input tidak membuat gulir permanen nonaktif.
        page.locator('#'+id+' .uji-isi').evaluate("e=>e.textContent='Isi noninteraktif untuk uji gulir'")
        surface.evaluate('e=>e.scrollTop=0'); page.wait_for_timeout(200)
        page.emulate_media(reduced_motion='reduce')
        touch(surface,30,drag=True); expect(root).to_be_visible()
        assert not surface.evaluate('e=>e.getAnimations().some(a=>a.playState==="running")')
        touch(surface,190,drag=True); expect(root).to_be_hidden()
        page.emulate_media(reduced_motion='no-preference')
    # Notifikasi tetap kepala saja walaupun isi dimulai dari atas; Rumah kini halaman utama.
    surface=open_sheet('notif-modal'); touch(surface,190)
    expect(page.locator('#notif-modal')).to_be_visible()
    page.locator('#btn-tutup-notif').click(); expect(page.locator('#notif-modal')).to_be_hidden()
    assert not errors,errors
    browser.close()
print('SEMUA OK: isi hanya Dasbor/Profil, atas/tengah/lepas, native scroll, kontrol/nested, batal, reduced motion; Notifikasi tetap kepala.')
