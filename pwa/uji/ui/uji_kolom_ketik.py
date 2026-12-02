"""UI kolom nyata, mesin suara tiruan; backend asli di suite / fixtures untuk QA lokal ringan."""
import os, json, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

B = os.environ.get('LIFI_URL', 'http://localhost:8787')
FAKE = """
window.level = 0; window.stopped = false; window.trackStops = 0;
window.SpeechRecognition = class {
 constructor() { window.voice = this; }
 start() {} stop() { window.stopped = true; } abort() {}
};
window.AudioContext = class {
 constructor() { this.state = 'running'; } async resume() {} async close() { this.state='closed'; }
 createMediaStreamSource() { return {connect(){},disconnect(){}}; }
 createAnalyser() { window.monitorReady=true; return {fftSize:2048,getFloatTimeDomainData(a){a.fill(window.level)}}; }
};
navigator.mediaDevices.getUserMedia = async () => ({getTracks:()=>[{stop(){window.trackStops++}}]});
"""
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    context = browser.new_context(viewport={'width':390, 'height':844}, service_workers='block')
    context.add_init_script(FAKE)
    page = context.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    if os.environ.get('LIFI_STATIS'):
        def fixture(route):
            path = route.request.url.split('/api/',1)[1].split('?')[0]
            data = {'sesi': {'masuk':False}, 'masuk': {}, 'memori':{'aktif':[], 'usulan':[]}, 'notif':{'belum':0,'daftar':[]}, 'waktu-ibadah':{'sholat':None}, 'panel':{'tanpa':{'jumlah':0,'obrolan':[]},'folder':[]}, 'obrolan':{'obrolan':[]}, 'info':{'claude':True,'otak':'Claude','model':'otomatis'}}
            route.fulfill(status=200, content_type='application/json', body=json.dumps(data.get(path, {})))
        page.route('**/api/**', fixture)
    page.goto(B)
    page.locator('#input-sandi').fill('sandi-uji-123'); page.locator('#btn-masuk').click()
    expect(page.locator('#lock-screen-overlay')).to_be_hidden()
    page.evaluate("pilihTema('terang')")
    expect(page.locator('#btn-sesuaikan')).to_be_visible()
    expect(page.locator('#btn-kirim')).to_be_hidden()
    expect(page.locator('#btn-mikrofon')).to_be_visible()
    initial = page.locator('.kapsul-ketik').bounding_box()
    page.locator('#btn-sesuaikan').click()
    expect(page.locator('#sesuaikan-dialog')).to_be_visible()
    page.wait_for_function("document.querySelector('#sesuaikan-dialog').getAnimations().length === 0")
    anchor = page.locator('#btn-sesuaikan').bounding_box()
    pop = page.locator('#sesuaikan-dialog').bounding_box()
    assert abs(pop['y'] + pop['height'] + 10 - page.locator('#form-chat').bounding_box()['y']) < 2
    assert pop['x'] >= 11 and pop['x'] + pop['width'] <= 379
    assert page.locator('#sesuaikan-dialog').evaluate("e=>!e.matches(':modal')")
    assert page.locator('#btn-sesuaikan').get_attribute('aria-expanded') == 'true'
    # Tutup beranimasi, lalu buka kembali sebelum animasi selesai.
    page.evaluate("document.querySelector('#btn-sesuaikan').click()")
    assert page.locator('#sesuaikan-dialog').evaluate('e=>e.open && e.getAnimations().length > 0')
    page.evaluate("document.querySelector('#btn-sesuaikan').click()")
    page.wait_for_function("document.querySelector('#sesuaikan-dialog').getAnimations().length === 0")
    expect(page.locator('#sesuaikan-dialog')).to_be_visible()
    for theme in ['terang', 'gelap']:
        page.evaluate('(t)=>pilihTema(t)', theme)
        page.screenshot(path=str(Path(tempfile.gettempdir()) / f'sesuaikan-{theme}.png'))
    page.set_viewport_size({'width':320, 'height':430})
    page.wait_for_function("document.querySelector('#sesuaikan-dialog').getBoundingClientRect().right <= innerWidth - 11")
    pop = page.locator('#sesuaikan-dialog').bounding_box()
    assert pop['y'] >= 11 and pop['y'] + pop['height'] <= 419
    page.set_viewport_size({'width':390, 'height':844})
    page.locator('#btn-gaya').click(); page.locator('#btn-ngobrol').click()
    chosen = page.evaluate("[localStorage.lifi_mode,localStorage.lifi_ngobrol]")
    page.keyboard.press('Escape')
    expect(page.locator('#sesuaikan-dialog')).not_to_be_visible()
    expect(page.locator('#btn-sesuaikan')).to_be_focused()
    page.locator('#chat-input').fill('Pesan uji')
    page.wait_for_function("document.querySelector('.kapsul-ketik').getBoundingClientRect().right > document.querySelector('#form-chat').getBoundingClientRect().right-1")
    expect(page.locator('#btn-mikrofon')).to_be_hidden()
    capsule = page.locator('.kapsul-ketik').bounding_box()
    settings = page.locator('#btn-sesuaikan').bounding_box()
    send = page.locator('#btn-kirim').bounding_box()
    assert capsule['width'] > initial['width'] + 40
    assert settings['y'] >= capsule['y'] + 24
    assert send['x'] >= capsule['x'] and send['x']+send['width'] <= capsule['x']+capsule['width']
    page.locator('#btn-sesuaikan').click()
    page.wait_for_function("document.querySelector('#sesuaikan-dialog').getAnimations().length === 0")
    pop = page.locator('#sesuaikan-dialog').bounding_box()
    anchor = page.locator('#btn-sesuaikan').bounding_box()
    assert abs(pop['y'] + pop['height'] + 10 - page.locator('#form-chat').bounding_box()['y']) < 2
    page.locator('#chat-input').click()
    expect(page.locator('#sesuaikan-dialog')).not_to_be_visible()
    expect(page.locator('#chat-input')).to_be_focused()
    assert page.locator('#chat-input').evaluate("e=>getComputedStyle(e).fontSize") == '16px'
    assert page.locator('#chat-input').evaluate("e=>getComputedStyle(e).transform") == 'matrix(0.875, 0, 0, 0.875, 0, 0)'
    for theme in ['terang','gelap']:
        page.evaluate('(t)=>pilihTema(t)', theme)
        page.screenshot(path=str(Path(tempfile.gettempdir()) / f'kolom-{theme}.png'))
        color = page.locator('#btn-kirim').evaluate("e=>getComputedStyle(e,'::before').backgroundColor")
        assert color == ('rgb(14, 14, 16)' if theme=='terang' else 'rgb(245, 245, 247)')
    page.locator('#chat-input').fill('')
    page.locator('#btn-plus').click()
    expect(page.locator('#menu-plus button')).to_have_count(2)
    page.locator('#btn-plus').click()
    page.locator('#input-dokumen').set_input_files({'name':'uji.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4\n%%EOF'})
    expect(page.locator('#btn-kirim')).to_be_visible()
    expect(page.locator('#btn-mikrofon')).to_be_hidden()
    page.locator('#btn-hapus-foto').click()
    page.locator('#chat-input').fill('halo')
    page.locator('#btn-kirim').click()
    expect(page.locator('#btn-mikrofon')).to_be_enabled(timeout=15000)
    page.clock.install()
    page.locator('#btn-mikrofon').click()
    expect(page.locator('#dikte-indikator')).to_be_visible()
    page.evaluate("voice.onresult({results:[Object.assign([{transcript:'catat kopi'}],{isFinal:false})]})")
    expect(page.locator('#chat-input')).to_have_value('catat kopi')
    expect(page.locator('#btn-kirim')).to_be_hidden()
    page.wait_for_function('window.monitorReady')
    page.evaluate('window.level=.05')
    page.clock.run_for(320); page.evaluate('window.level=0'); page.clock.run_for(2000)
    assert page.evaluate('window.stopped')
    page.evaluate('voice.onend()')
    expect(page.locator('#chat-input')).to_be_editable()
    expect(page.locator('#btn-kirim')).to_be_visible()
    assert page.evaluate('window.trackStops > 0')
    page.locator('#chat-input').fill('')
    page.locator('#btn-mikrofon').click()
    page.evaluate("voice.onresult({results:[[{transcript:'batalkan saya'}]]})")
    page.locator('#btn-batal-dikte').click()
    expect(page.locator('#chat-input')).to_have_value('')
    page.locator('#btn-mikrofon').click()
    page.evaluate("voice.onresult({results:[[{transcript:'jangan kirim'}]]})")
    page.locator('#btn-plus').click()
    expect(page.locator('#dikte-indikator')).to_be_hidden()
    expect(page.locator('#chat-input')).to_have_value('')
    page.locator('#btn-plus').click()
    page.emulate_media(reduced_motion='reduce')
    assert page.locator('.kapsul-ketik').evaluate("e=>getComputedStyle(e).transitionDuration") == '0s'
    page.locator('#btn-sesuaikan').click()
    assert page.locator('#sesuaikan-dialog').evaluate('e=>e.getAnimations().length === 0')
    page.locator('#btn-tutup-sesuaikan').click()
    expect(page.locator('#sesuaikan-dialog')).not_to_be_visible()
    page.evaluate('obrolanBaru()')
    assert page.evaluate("[localStorage.lifi_mode,localStorage.lifi_ngobrol]") == chosen
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors, errors
    browser.close()
print('SEMUA OK: kapsul, ikon/tema, Sesuaikan global, PDF tanpa teks, font dasar, dikte langsung/jeda/batal/cleanup, reduced motion, tanpa galat JS.')
