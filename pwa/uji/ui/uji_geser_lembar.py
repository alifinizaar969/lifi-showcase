"""Gestur sentuh asli (CDP) dari kepala, dengan UI/backend uji yang sama seperti suite."""
import os, json
from playwright.sync_api import sync_playwright, expect

B = os.environ.get('LIFI_URL', 'http://localhost:8787')
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    context = browser.new_context(viewport={'width':390,'height':844}, has_touch=True, is_mobile=True, service_workers='block')
    page = context.new_page(); errors = []
    page.route('**/rumah-3d.js',lambda r:r.abort())  # Gestur tidak membutuhkan renderer.
    page.on('pageerror', lambda e: errors.append(str(e)))
    if os.environ.get('LIFI_STATIS'):
        def fixture(route):
            path = route.request.url.split('/api/',1)[1].split('?')[0]
            data = {'sesi':{'masuk':False},'masuk':{},'memori':{'aktif':[],'usulan':[]},'notif':{'belum':0,'daftar':[]},'waktu-ibadah':{'sholat':None},'panel':{'tanpa':{'jumlah':0,'obrolan':[]},'folder':[]},'obrolan':{'obrolan':[]}}
            route.fulfill(status=200, content_type='application/json', body=json.dumps(data.get(path, {})))
        page.route('**/api/**', fixture)
    page.goto(B)
    page.locator('#input-sandi').fill('sandi-uji-123'); page.locator('#btn-masuk').click()
    expect(page.locator('#lock-screen-overlay')).to_be_hidden()
    cdp = context.new_cdp_session(page)
    if os.environ.get('LIFI_UJI_CPU'): cdp.send('Emulation.setCPUThrottlingRate', {'rate':int(os.environ['LIFI_UJI_CPU'])})
    page.evaluate("() => { window.ujiPointer={mulai:0,akhir:0,jejak:[]}; for(const tipe of ['pointerdown','pointermove','pointerup','pointercancel']) document.addEventListener(tipe,e=>{if(tipe==='pointerdown')ujiPointer.mulai++; if(tipe==='pointerup'||tipe==='pointercancel')ujiPointer.akhir++; ujiPointer.jejak.push([tipe,e.target.closest('[data-pegangan-lembar]')?.dataset.peganganLembar,e.clientY]); ujiPointer.jejak=ujiPointer.jejak.slice(-12);},true); }")
    def tunggu_pointer(expr, id, tahap, arg):
        try: page.wait_for_function(expr, arg=arg, timeout=2000)
        except Exception:
            info=page.evaluate("id=>{const r=document.getElementById(id),s=r.matches('.lembar')?r:r.firstElementChild,h=r.querySelector('[data-pegangan-lembar]');return {pointer:ujiPointer,kelas:s.className,gulir:s.scrollTop,kepala:h.getBoundingClientRect().toJSON()};}",id)
            raise AssertionError(f'{id} {tahap}: {json.dumps(info)}') from None
    def open_sheet(id):
        if id.startswith('rumah-panel-'):
            page.evaluate("id=>{bukaAgent();rumahLifi.panel(id.slice('rumah-panel-'.length));}",id)
        elif id == 'aksi-modal':
            page.evaluate("() => { window.hasilAksi='menunggu'; pilihAksi('Uji', [['batal','Batal']]).then(v=>window.hasilAksi=v===undefined?'batal':v); }")
        elif id == 'pindah-modal':
            page.evaluate("() => { state.folder=[]; window.hasilPindah='menunggu'; pilihFolder(null).then(v=>window.hasilPindah=v===undefined?'batal':v); }")
        else:
            page.evaluate("id=>bukaLembar(document.getElementById(id))", id)
        page.wait_for_timeout(500)
    def gesture(id, dy, dx=0, steps=6, wait=75, cancel=False):
        head = page.locator(f'[data-pegangan-lembar="{id}"]')
        r = head.bounding_box(); x = r['x']+12; y = r['y']+r['height']/2
        assert page.evaluate("p=>document.elementFromPoint(p.x,p.y)?.closest('[data-pegangan-lembar]')?.dataset.peganganLembar===p.id", {'x':x,'y':y,'id':id}), f'Kepala harus benar-benar dapat disentuh: {id}'
        top = page.locator('#'+id).evaluate("e=>(e.matches('.lembar')?e:e.firstElementChild).getBoundingClientRect().top")
        stamp = page.evaluate('(performance.timeOrigin + performance.now())/1000')
        sebelum = page.evaluate('({...ujiPointer})')
        cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','timestamp':stamp,'touchPoints':[{'x':x,'y':y,'id':1}]})
        tunggu_pointer('n=>ujiPointer.mulai>n', id, 'pointerdown', sebelum['mulai'])
        for i in range(1,steps+1):
            page.wait_for_timeout(wait)
            cdp.send('Input.dispatchTouchEvent', {'type':'touchMove','timestamp':stamp+wait*i/1000,'touchPoints':[{'x':x+dx*i/steps,'y':y+dy*i/steps,'id':1}]})
        if dy > 0 and not dx:
            # CDP dapat kembali sebelum pointermove diproses compositor (terutama flick 15ms).
            # Tunggu efek gerak sebelum touchEnd; timestamp tetap menguji kecepatan flick asli.
            tunggu_pointer("id=>{const e=document.getElementById(id); return e.matches('.lembar-ditarik') || !!e.querySelector('.lembar-ditarik');}", id, 'gerak', id)
            assert page.locator('#'+id).evaluate("e=> (e.matches('.lembar-ditarik') || !!e.querySelector('.lembar-ditarik'))"), f'Lembar harus mengikuti jari: {id}'
            assert page.locator('#'+id).evaluate("e=>(e.matches('.lembar')?e:e.firstElementChild).getBoundingClientRect().top") > top + 8, f'Geometri lembar harus ikut jari: {id}'
        cdp.send('Input.dispatchTouchEvent', {'type':'touchCancel' if cancel else 'touchEnd','timestamp':stamp+wait*steps/1000+.001,'touchPoints':[]})
        # Mulai menghitung jeda bounce hanya setelah pointerup/cancel benar-benar diterima UI.
        tunggu_pointer('n=>ujiPointer.akhir>n', id, 'pointerup/cancel', sebelum['akhir'])
    ids = page.locator('[data-pegangan-lembar]').evaluate_all('es=>es.map(e=>e.dataset.peganganLembar)')
    for id in ['notif-modal','settings-modal','memori-modal','skill-modal','tab-dasbor','rumah-panel-aktivitas','rumah-panel-pengaturan']:
        assert id in ids, id
    assert not page.locator('#privasi-modal [data-pegangan-lembar], #privasi-ibu-modal [data-pegangan-lembar], #sesuaikan-dialog [data-pegangan-lembar]').count()
    # Semua kepala yang didaftarkan menggunakan handler silang masing-masing.
    for id in ids:
        open_sheet(id)
        if id == 'memori-modal': page.evaluate("state.tab='memori'")
        if id == 'tab-dasbor': page.locator('#btn-dasbor').evaluate("e=>e.setAttribute('aria-expanded','true')")
        gesture(id, 190)
        expect(page.locator('#'+id)).to_be_hidden(timeout=3000)
        assert not page.locator('#'+id).evaluate("e=>e.style.getPropertyValue('--tarikan-lembar') || e.querySelector('.lembar-ditarik')")
        if id == 'memori-modal': assert page.evaluate('state.tab') == 'chat'
        if id == 'tab-dasbor': assert page.locator('#btn-dasbor').get_attribute('aria-expanded') == 'false'
    open_sheet('notif-modal')
    gesture('notif-modal', 45)
    page.wait_for_function("!document.querySelector('#notif-modal .sheet-bawah').style.getPropertyValue('--tarikan-lembar')", timeout=2000)
    expect(page.locator('#notif-modal')).to_be_visible()
    assert not page.locator('#notif-modal .sheet-bawah').evaluate("e=>e.style.getPropertyValue('--tarikan-lembar')")
    gesture('notif-modal', 75, cancel=True)
    page.wait_for_function("!document.querySelector('#notif-modal .sheet-bawah').style.getPropertyValue('--tarikan-lembar')", timeout=2000)
    expect(page.locator('#notif-modal')).to_be_visible()
    page.evaluate('bukaPanel()'); page.wait_for_timeout(500)
    gesture('notif-modal', 0, dx=90)
    expect(page.locator('#notif-modal')).to_be_visible()
    assert page.evaluate("document.getElementById('app').classList.contains('panel-buka')")
    page.evaluate('tutupPanel()'); page.wait_for_timeout(400)
    gesture('notif-modal', -50)
    expect(page.locator('#notif-modal')).to_be_visible()
    # Isi tetap scroll; tidak menjadi pegangan penutup.
    surface = page.locator('#notif-daftar')  # Daftar adalah area gulir Notifikasi, bukan bungkus lembar.
    surface.evaluate("e=>{const d=document.createElement('li'); d.style.cssText='height:1000px;flex:none'; d.textContent='Konten uji gulir'; e.appendChild(d);}")
    r = surface.bounding_box()  # Isi tambahan mengubah tinggi lembar yang sebelumnya kosong.
    x,y = r['x']+r['width']/2, r['y']+min(r['height']-30, 180)
    cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]})
    cdp.send('Input.dispatchTouchEvent', {'type':'touchMove','touchPoints':[{'x':x,'y':y-100,'id':1}]})
    cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
    page.wait_for_timeout(250)
    expect(page.locator('#notif-modal')).to_be_visible()
    assert not surface.evaluate("e=>e.classList.contains('lembar-ditarik')")
    assert surface.evaluate('e=>e.scrollTop') > 0, 'Area isi harus tetap dapat digulir'
    # Momentum gulir CDP dapat berlanjut setelah scrollTop=0 dan menggeser kepala keluar
    # dari clip permukaan. Akhiri skenario gulir sebelum menguji flick kepala yang terpisah.
    page.locator('#btn-tutup-notif').click(); expect(page.locator('#notif-modal')).to_be_hidden()
    surface.evaluate('e=>{e.lastElementChild.remove(); e.scrollTop=0;}')
    open_sheet('notif-modal')
    gesture('notif-modal', 65, steps=2, wait=15)
    expect(page.locator('#notif-modal')).to_be_hidden(timeout=3000)
    # Pointer di tombol silang tetap klik, bukan drag; form tidak direset oleh gestur.
    open_sheet('skill-modal')
    page.locator('#skill-prosedur').fill('Draf belum disimpan')
    gesture('skill-modal', 180)
    expect(page.locator('#skill-modal')).to_be_hidden()
    open_sheet('skill-modal')
    expect(page.locator('#skill-prosedur')).to_have_value('Draf belum disimpan')
    page.locator('#btn-tutup-skill').click(); expect(page.locator('#skill-modal')).to_be_hidden()
    # Buka kembali saat animasi tutup belum selesai tidak boleh disembunyikan timer lama.
    open_sheet('tab-dasbor'); gesture('tab-dasbor', 180)
    page.evaluate("bukaLembar(document.getElementById('tab-dasbor'))")
    page.wait_for_timeout(500); expect(page.locator('#tab-dasbor')).to_be_visible()
    page.locator('#btn-tutup-dasbor').click(); expect(page.locator('#tab-dasbor')).to_be_hidden()
    page.emulate_media(reduced_motion='reduce')
    open_sheet('notif-modal'); gesture('notif-modal', 30)
    page.wait_for_timeout(50)  # Izinkan event touchEnd dari compositor diproses; bounce normal berlangsung 240ms.
    assert not page.locator('#notif-modal .sheet-bawah').evaluate('e=>e.getAnimations().filter(a=>a.playState==="running").length')
    gesture('notif-modal',180); expect(page.locator('#notif-modal')).to_be_hidden()
    assert not errors, errors
    browser.close()
print('SEMUA OK: kepala semua lembar, ikuti jari, pendek/batal/flick, isi bukan pemicu, tombol silang/state, draf, reset/reopen, reduced motion.')
