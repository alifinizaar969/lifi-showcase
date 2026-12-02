(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const text = $('text'), action = $('action'), cancel = $('cancel');
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const supported = !!Recognition && window.isSecureContext;
  let session = null;
  const JEDA_DIAM_MS = 1800;
  const icons = {
    mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4M5 11l7-7 7 7"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  };
  function status(message) { $('status').textContent = message; }
  function refresh() {
    const mode = session ? 'stop' : text.value.trim() ? 'send' : 'mic';
    if (action.dataset.mode !== mode) {
      action.innerHTML = icons[mode];
      action.dataset.mode = mode;
    }
    document.querySelector('.composer').dataset.mode = mode;
    action.setAttribute('aria-label', session ? 'Berhenti mendengarkan' : mode === 'send' ? 'Kirim simulasi' : 'Mulai bicara');
    action.dataset.active = String(!!session);
    action.disabled = session ? session.stopping : mode === 'mic' && !supported;
    cancel.hidden = !session;
    text.readOnly = !!session;
    $('clear').disabled = !!session;
    text.style.height = 'auto';
    text.style.height = Math.min(text.scrollHeight, 156) + 'px';
  }
  function finish(s, message, apply = false) {
    if (session !== s) return;
    clearTimeout(s.timer);
    clearTimeout(s.silence);
    releaseMonitor(s);
    if (apply) {
      const combined = [s.before.trimEnd(), s.draft].filter(Boolean).join(' ');
      text.value = combined.slice(0, 4000);
      if (combined.length > 4000) message = 'Batas 4.000 karakter tercapai; hasil dipotong. Periksa teks sebelum kirim.';
    }
    session = null; // Abaikan event hasil yang datang setelah batal/selesai.
    $('interim').textContent = '';
    status(message);
    refresh();
  }
  function discard(message) {
    const s = session;
    if (!s) return;
    text.value = s.before;
    finish(s, message);
    try { s.engine.abort(); } catch { /* Sudah dihentikan browser. */ }
  }
  function stop(s) {
    if (session !== s || s.stopping) return;
    s.stopping = true;
    clearTimeout(s.silence);
    releaseMonitor(s);
    status('Menyelesaikan teks…');
    refresh();
    clearTimeout(s.timer);
    s.timer = setTimeout(() => {
      finish(s, 'Pengenalan berhenti. Periksa teks yang berhasil diterima.', true);
      try { s.engine.abort(); } catch { /* Sudah berhenti. */ }
    }, 5000);
    try { s.engine.stop(); } catch { discard('Mikrofon dihentikan. Silakan coba lagi.'); }
  }
  function releaseMonitor(s) {
    clearInterval(s.monitor);
    if (s.source) s.source.disconnect();
    if (s.stream) s.stream.getTracks().forEach((track) => track.stop());
    if (s.audio) s.audio.close().catch(() => {});
    s.stream = null;
    s.audio = null;
    if (session === s) $('sound-level').hidden = true;
  }
  async function monitorSilence(s) {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio || !navigator.mediaDevices?.getUserMedia) throw Error('Monitor suara tidak tersedia');
      const audio = new Audio();
      s.audio = audio;
      await audio.resume();
      if (session !== s || s.stopping) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
      if (session !== s || s.stopping) {
        stream.getTracks().forEach((track) => track.stop());
        if (audio.state !== 'closed') await audio.close();
        return;
      }
      s.stream = stream;
      const source = audio.createMediaStreamSource(stream);
      s.source = source;
      const analyser = audio.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser); // Tidak dihubungkan ke speaker, tidak merekam audio.
      const samples = new Float32Array(analyser.fftSize);
      let voiced = 0, heard = false, lastVoice = Date.now();
      $('sound-level').hidden = false;
      status('Mendengarkan… deteksi jeda mikrofon aktif (1,8 detik).');
      s.monitor = setInterval(() => {
        if (session !== s || s.stopping) return;
        if (audio.state !== 'running') {
          status('Pemantauan suara terjeda. Ketuk berhenti untuk menyelesaikan teks.');
          return;
        }
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
        $('sound-meter').value = rms;
        if (rms >= 0.012) {
          voiced += 80;
          heard = heard || voiced >= 160;
          lastVoice = Date.now();
        } else {
          voiced = 0;
          if (Date.now() - lastVoice >= (heard ? JEDA_DIAM_MS : 8000)) stop(s);
        }
      }, 80);
    } catch {
      releaseMonitor(s);
      if (session === s && !s.stopping) status('Deteksi jeda mikrofon tidak tersedia. Ketuk berhenti setelah selesai bicara.');
    }
  }
  function start() {
    if (!supported || session) return;
    $('diagnostics').hidden = true;
    let engine;
    try { engine = new Recognition(); }
    catch { status('Pengenalan suara tidak bisa dibuka. Anda tetap bisa mengetik.'); return; }
    const s = { engine, before: text.value, final: '', draft: '', speaking: false, stopping: false, timer: null, silence: null };
    session = s;
    engine.lang = 'id-ID';
    engine.interimResults = true;
    engine.continuous = true;
    engine.onstart = () => { if (session === s && !s.stopping) status('Mendengarkan… menyiapkan deteksi jeda mikrofon.'); };
    engine.onspeechstart = () => {
      if (session !== s || s.stopping) return;
      s.speaking = true;
      clearTimeout(s.silence);
    };
    engine.onspeechend = () => {
      if (session !== s || s.stopping) return;
      s.speaking = false;
    };
    engine.onresult = (event) => {
      if (session !== s) return;
      let final = '', interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const r = event.results[i];
        if (r.isFinal) final += r[0].transcript + ' ';
        else interim += r[0].transcript + ' ';
      }
      s.final = final.trim();
      s.draft = (final + interim).trim();
      text.value = [s.before.trimEnd(), s.draft].filter(Boolean).join(' ').slice(0, 4000);
      refresh();
    };
    engine.onerror = (event) => {
      if (session !== s) return;
      const errors = {
        'not-allowed': 'Izin mikrofon/pengenalan suara ditolak. Periksa izin browser lalu coba lagi.',
        'service-not-allowed': 'Layanan pengenalan suara tidak diizinkan pada perangkat ini.',
        'audio-capture': 'Mikrofon tidak tersedia atau sedang dipakai aplikasi lain.',
        'no-speech': 'Belum ada suara yang dikenali. Coba bicara lagi.',
        network: 'Browser gagal terhubung ke layanan pengenalan suara. Internet Anda belum tentu terputus. Coba lagi atau gunakan dikte keyboard; lihat rincian di bawah.',
        'language-not-supported': 'Bahasa Indonesia belum tersedia pada layanan suara ini.',
        aborted: 'Pengenalan suara dihentikan.',
      };
      $('diagnostics').hidden = false;
      $('error-detail').textContent = `Kode: ${event.error || 'tidak tersedia'}\nPesan browser: ${event.message || 'tidak disediakan'}\nOnline menurut browser: ${navigator.onLine ? 'ya (bukan jaminan layanan suara terjangkau)' : 'tidak'}\nBrowser: ${navigator.userAgent}`;
      finish(s, errors[event.error] || 'Pengenalan suara gagal. Anda tetap bisa mengetik.');
      try { engine.abort(); } catch { /* Sudah berhenti. */ }
    };
    engine.onend = () => finish(s, s.draft ? 'Teks siap diperiksa. Koreksi bila perlu, lalu kirim simulasi.' : 'Tidak ada hasil akhir. Silakan coba lagi atau ketik pesan.', true);
    status('Meminta akses mikrofon…');
    refresh();
    s.timer = setTimeout(() => stop(s), 60000);
    try { engine.start(); monitorSilence(s); }
    catch { finish(s, 'Mikrofon gagal dimulai. Silakan coba lagi.'); }
  }
  action.addEventListener('click', () => {
    if (session) {
      stop(session);
    } else if (text.value.trim()) {
      const bubble = document.createElement('p');
      bubble.textContent = text.value.trim();
      $('messages').appendChild(bubble);
      text.value = '';
      status('Simulasi selesai — teks tidak dikirim ke Li-Fi.');
      refresh();
    } else start();
  });
  cancel.addEventListener('click', () => discard('Ucapan dibatalkan.'));
  $('clear').addEventListener('click', () => { text.value = ''; status('Kolom dikosongkan.'); refresh(); });
  text.addEventListener('input', refresh);
  document.addEventListener('visibilitychange', () => { if (document.hidden) discard('Mikrofon dihentikan karena halaman ditinggalkan.'); });
  window.addEventListener('pagehide', () => discard('Mikrofon dihentikan.'));
  $('environment').textContent = `Konteks: ${window.isSecureContext ? 'aman' : 'tidak aman'} · API suara: ${Recognition ? 'tersedia' : 'tidak tersedia'} · ${window.matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'PWA' : 'tab browser'}. Ketersediaan API belum menjamin layanan berhasil.`;
  status(supported ? 'Siap. Ketuk mikrofon untuk mulai.' : 'Suara tidak tersedia di sini. Gunakan HTTPS/browser yang mendukung; mengetik tetap bisa.');
  refresh();
})();
