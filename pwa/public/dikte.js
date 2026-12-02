// Pengenal kata milik browser + pengukur diam lokal. Tidak merekam/menyimpan audio.
window.buatDikte = ({ input, ubah, aktif, kabar }) => {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let sesi = null;
  function lepas(s) {
    clearInterval(s.monitor); clearTimeout(s.batas); clearTimeout(s.akhir);
    s.source?.disconnect();
    s.stream?.getTracks().forEach(t => t.stop()); s.stream = null;
    if (s.audio && s.audio.state !== 'closed') s.audio.close().catch(() => {});
    s.audio = null;
  }
  function selesai(s, pesan) {
    if (sesi !== s) return;
    lepas(s); sesi = null; input.readOnly = false; aktif(false, 0); ubah();
    kabar(pesan);
  }
  function batal() {
    const s = sesi; if (!s) return;
    input.value = s.awal;
    selesai(s, 'Dikte dibatalkan.');
    try { s.engine.abort(); } catch { /* Sudah berakhir. */ }
  }
  function berhenti() {
    const s = sesi; if (!s || s.menutup) return;
    s.menutup = true;
    clearInterval(s.monitor); clearTimeout(s.batas);
    s.source?.disconnect(); s.source = null;
    s.stream?.getTracks().forEach(t => t.stop()); s.stream = null;
    if (s.audio) s.audio.close().catch(() => {}); s.audio = null;
    kabar('Menyelesaikan teks…');
    s.akhir = setTimeout(() => {
      selesai(s, 'Periksa teks sebelum kirim.');
      try { s.engine.abort(); } catch { /* Sudah berakhir. */ }
    }, 3000);
    try { s.engine.stop(); } catch { selesai(s, 'Periksa teks sebelum kirim.'); }
  }
  async function monitor(s) {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio || !navigator.mediaDevices?.getUserMedia) throw Error('monitor');
      const audio = new Audio(); s.audio = audio; await audio.resume();
      if (sesi !== s || s.menutup) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
      if (sesi !== s || s.menutup) {
        stream.getTracks().forEach(t => t.stop());
        if (audio.state !== 'closed') await audio.close();
        return;
      }
      s.stream = stream; s.source = audio.createMediaStreamSource(stream);
      const analyser = audio.createAnalyser(); analyser.fftSize = 2048; s.source.connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      let terakhir = Date.now(), terdengar = false, durasi = 0;
      s.monitor = setInterval(() => {
        if (sesi !== s || s.menutup) return;
        if (audio.state !== 'running') { kabar('Pemantauan suara terjeda. Ketuk berhenti.'); return; }
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((n, v) => n + v * v, 0) / samples.length);
        aktif(true, Math.min(1, rms * 12));
        if (rms >= .012) { durasi += 80; terdengar ||= durasi >= 160; terakhir = Date.now(); }
        else { durasi = 0; if (Date.now() - terakhir >= (terdengar ? 1800 : 8000)) berhenti(); }
      }, 80);
    } catch {
      // Lepaskan monitor saja; pengenal kata tetap dapat dihentikan manual.
      clearInterval(s.monitor); s.stream?.getTracks().forEach(t => t.stop()); s.stream = null;
      if (s.audio && s.audio.state !== 'closed') s.audio.close().catch(() => {}); s.audio = null;
      if (sesi === s && !s.menutup) kabar('Deteksi jeda tidak tersedia. Ketuk berhenti setelah bicara.');
    }
  }
  function mulai() {
    if (sesi) { berhenti(); return; }
    if (!Recognition || !window.isSecureContext) { kabar('Dikte tidak tersedia di browser ini. Gunakan dikte keyboard atau ketik pesan.'); return; }
    let engine;
    try { engine = new Recognition(); } catch { kabar('Layanan suara tidak tersedia. Anda tetap bisa mengetik.'); return; }
    const s = { engine, awal: input.value, menutup: false }; sesi = s;
    input.readOnly = true; aktif(true, 0); kabar('Mendengarkan…');
    engine.lang = 'id-ID'; engine.continuous = true; engine.interimResults = true;
    engine.onresult = e => {
      if (sesi !== s) return;
      let hasil = '';
      for (let i = 0; i < e.results.length; i++) hasil += e.results[i][0].transcript + ' ';
      input.value = [s.awal.trimEnd(), hasil.trim()].filter(Boolean).join(' ').slice(0, 4000); ubah();
    };
    engine.onend = () => selesai(s, input.value.trim() ? 'Periksa teks sebelum kirim.' : 'Belum ada ucapan yang dikenali.');
    engine.onerror = e => {
      const pesan = { network: 'Layanan suara browser gagal terhubung. Coba browser utama atau dikte keyboard.', 'not-allowed': 'Izin mikrofon ditolak. Anda tetap bisa mengetik.', 'no-speech': 'Belum ada suara yang dikenali.', 'audio-capture': 'Mikrofon tidak tersedia.' };
      selesai(s, pesan[e.error] || 'Pengenalan suara terhenti. Periksa teks atau ketik pesan.');
      try { engine.abort(); } catch { /* Sudah berakhir. */ }
    };
    s.batas = setTimeout(berhenti, 60000);
    try { engine.start(); monitor(s); } catch { selesai(s, 'Mikrofon gagal dimulai.'); }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) batal(); });
  window.addEventListener('pagehide', batal);
  return { mulai, batal, berhenti, get berjalan() { return !!sesi; } };
};
