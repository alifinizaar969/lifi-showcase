"""Uji perilaku UI dengan mesin suara tiruan; bukan bukti dukungan iPhone."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

folder = Path(__file__).resolve().parent
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(folder)))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://localhost:{server.server_port}'
fake = """
window.level = 0;
window.tracksStopped = 0;
window.AudioContext = class {
  constructor() { this.state = 'running'; }
  async resume() {}
  async close() { this.state = 'closed'; }
  createMediaStreamSource() { return {connect() {}, disconnect() {}}; }
  createAnalyser() { return {fftSize:2048, getFloatTimeDomainData(a) { a.fill(window.level); }}; }
};
Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {value: async () => {
  if (window.monitorFail) throw Error('permission');
  return {getTracks: () => [{stop: () => window.tracksStopped++}]};
}});
window.SpeechRecognition = class {
  constructor() { window.engine = this; }
  start() { if (window.failStart) throw Error('start'); this.onstart(); }
  stop() { window.stopped = true; }
  abort() { window.aborted = true; }
};
window.result = (parts) => engine.onresult({results: parts.map(([text, final]) => Object.assign([{transcript:text}], {isFinal:final}))});
"""
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        context = browser.new_context(viewport={'width': 390, 'height': 844})
        context.add_init_script(fake)
        page = context.new_page()
        errors = []
        requests = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('request', lambda req: requests.append(req.url))
        page.goto(url)
        page.screenshot(path=str(folder / 'pratinjau-kosong.png'), full_page=True, animations='disabled')
        empty_width = page.locator('.capsule').bounding_box()['width']
        page.get_by_role('button', name='Mulai bicara', exact=True).click()
        expect(page.locator('#text')).to_have_attribute('readonly', '')
        page.evaluate("result([['catat kopi', false]])")
        expect(page.locator('#interim')).to_have_text('')
        expect(page.locator('#text')).to_have_value('catat kopi')
        page.evaluate("result([['catat kopi 15000', true]])")
        expect(page.locator('#text')).to_have_value('catat kopi 15000')
        expect(page.get_by_role('button', name='Berhenti mendengarkan')).to_be_visible()
        assert page.evaluate('engine.continuous && engine.interimResults')
        page.get_by_role('button', name='Berhenti mendengarkan').click()
        assert page.evaluate('window.stopped')
        page.evaluate('engine.onend()')
        expect(page.locator('#text')).to_have_value('catat kopi 15000')
        page.locator('#text').fill('catat kopi 16000')
        page.get_by_role('button', name='Kirim simulasi').click()
        expect(page.locator('#messages')).to_have_text('catat kopi 16000')
        page.clock.install()
        page.evaluate('window.stopped = false')
        page.get_by_role('button', name='Mulai bicara', exact=True).click()
        expect(page.locator('#sound-level')).to_be_visible()
        page.evaluate("window.level = .05; result([['satu', false]])")
        page.clock.run_for(320)
        page.evaluate('window.level = 0')
        page.clock.run_for(1000)
        assert not page.evaluate('window.stopped')
        page.evaluate("window.level = .05; result([['satu dua', false]])")
        page.clock.run_for(2000)
        assert not page.evaluate('window.stopped'), 'Ucapan baru harus membatalkan hitungan jeda'
        page.evaluate('window.level = 0')
        page.clock.run_for(1700)
        assert not page.evaluate('window.stopped')
        page.clock.run_for(200)
        assert page.evaluate('window.stopped'), 'Jeda diam harus menghentikan mesin'
        assert page.evaluate('window.tracksStopped > 0')
        expect(page.locator('#sound-level')).to_be_hidden()
        page.evaluate("result([['satu dua.', true]]); engine.onend()")
        expect(page.locator('#text')).to_have_value('satu dua.')
        expect(page.locator('#messages')).to_have_text('catat kopi 16000')
        page.get_by_role('button', name='Kosongkan', exact=True).click()
        page.evaluate('window.monitorFail = true')
        page.get_by_role('button', name='Mulai bicara', exact=True).click()
        expect(page.locator('#status')).to_contain_text('Deteksi jeda mikrofon tidak tersedia')
        page.get_by_role('button', name='Batalkan ucapan').click()
        page.evaluate('window.monitorFail = false')
        page.get_by_role('button', name='Mulai bicara', exact=True).click()
        page.evaluate("result([['hapus semuanya', true]])")
        page.get_by_role('button', name='Batalkan ucapan').click()
        page.evaluate("result([['hasil terlambat', true]])")
        expect(page.locator('#text')).to_have_value('')
        assert page.evaluate('window.aborted')
        page.get_by_role('button', name='Mulai bicara', exact=True).click()
        page.evaluate("engine.onerror({error:'not-allowed'})")
        expect(page.locator('#status')).to_contain_text('ditolak')
        expect(page.locator('#text')).to_be_editable()
        page.get_by_role('button', name='Mulai bicara', exact=True).click()
        page.evaluate("engine.onerror({error:'network', message:'speech service unavailable'})")
        expect(page.locator('#status')).to_contain_text('belum tentu terputus')
        expect(page.locator('#diagnostics')).to_be_visible()
        page.locator('#diagnostics summary').click()
        expect(page.locator('#error-detail')).to_contain_text('speech service unavailable')
        page.locator('#text').fill('masih bisa mengetik setelah network error')
        page.get_by_role('button', name='Kirim simulasi').click()
        page.get_by_role('button', name='Mulai bicara', exact=True).click()
        page.evaluate("engine.onend()")
        expect(page.locator('#status')).to_contain_text('Tidak ada hasil akhir')
        page.get_by_role('button', name='Mulai bicara', exact=True).click()
        page.evaluate("Object.defineProperty(document, 'hidden', {value:true, configurable:true}); document.dispatchEvent(new Event('visibilitychange'))")
        expect(page.locator('#status')).to_contain_text('halaman ditinggalkan')
        page.evaluate("window.failStart = true")
        page.get_by_role('button', name='Mulai bicara', exact=True).click()
        expect(page.locator('#status')).to_contain_text('gagal dimulai')
        page.locator('#text').fill('Pesan panjang ' * 100)
        assert page.locator('#text').evaluate('(e) => e.clientHeight <= 156')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.locator('#text').fill('Teks hasil uji yang bisa dikoreksi')
        page.wait_for_function("document.querySelector('.capsule').getBoundingClientRect().right >= document.querySelector('.composer').getBoundingClientRect().right - 1")
        capsule = page.locator('.capsule').bounding_box()
        button = page.locator('#action').bounding_box()
        assert capsule['width'] > empty_width + 50
        assert button['x'] >= capsule['x'] and button['x'] + button['width'] <= capsule['x'] + capsule['width']
        assert page.locator('#action').evaluate("e => getComputedStyle(e, '::before').backgroundColor") == 'rgb(14, 14, 16)'
        assert page.locator('#action svg').evaluate('e => e.getBoundingClientRect().width') == 18
        page.locator('#text').blur()
        page.screenshot(path=str(folder / 'pratinjau.png'), full_page=True)
        page.locator('#text').fill('')
        page.wait_for_function("parseFloat(getComputedStyle(document.querySelector('.capsule')).marginRight) > 63")
        capsule = page.locator('.capsule').bounding_box()
        button = page.locator('#action').bounding_box()
        assert button['x'] >= capsule['x'] + capsule['width'] + 8
        page.emulate_media(reduced_motion='reduce')
        assert page.locator('.capsule').evaluate("e => getComputedStyle(e).transitionDuration") == '0s'
        page.reload()
        expect(page.locator('#text')).to_have_value('')
        assert all(r.startswith(url) for r in requests), requests
        assert not errors, errors
        context.close()
        # Integrasi analyser Web Audio asli, hanya sumber mic dan pengenal kata yang ditiru.
        audio_context = browser.new_context(viewport={'width': 390, 'height': 844})
        audio_context.add_init_script(fake[fake.index('window.SpeechRecognition'):])
        audio_context.add_init_script("""
          navigator.mediaDevices.getUserMedia = async () => {
            const c = new AudioContext(); await c.resume();
            const oscillator = c.createOscillator(), gain = c.createGain();
            const destination = c.createMediaStreamDestination();
            oscillator.connect(gain); gain.connect(destination);
            gain.gain.value = .08; oscillator.start();
            gain.gain.setValueAtTime(0, c.currentTime + .6);
            return destination.stream;
          };
        """)
        audio_page = audio_context.new_page()
        audio_page.goto(url)
        audio_page.get_by_role('button', name='Mulai bicara', exact=True).click()
        expect(audio_page.locator('#sound-level')).to_be_visible()
        expect(audio_page.get_by_role('button', name='Berhenti mendengarkan')).to_be_disabled(timeout=6000)
        assert audio_page.evaluate('window.stopped'), 'Sinyal audio nyata lalu diam harus memanggil stop tanpa event speechend'
        audio_context.close()
        unsupported = browser.new_context(viewport={'width': 390, 'height': 844})
        unsupported.add_init_script('window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined;')
        page = unsupported.new_page()
        page.goto(url)
        expect(page.get_by_role('button', name='Mulai bicara', exact=True)).to_be_disabled()
        page.locator('#text').fill('tetap bisa mengetik')
        page.get_by_role('button', name='Kirim simulasi').click()
        expect(page.locator('#messages')).to_have_text('tetap bisa mengetik')
        browser.close()
        print('LULUS: hasil sementara/final, stop, edit/kirim simulasi, batal/event terlambat, izin ditolak, senyap, pindah halaman, start gagal, layout 390px, tanpa persistensi/request luar, fallback tanpa API.')
finally:
    server.shutdown()
