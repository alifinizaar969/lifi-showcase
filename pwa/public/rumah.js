// Kendali rumah tetap kecil dan bekerja tanpa WebGL/bundel 3D.
(() => {
  const $ = id => document.getElementById(id);
  const modal = $('agent-modal'), panggung = $('rumah-panggung');
  let mesin = null, memuat = null, data = null, ringkas = null, tempat = 'lifi', bagian = 'rumah';
  let sesiTamu = []; // blok generik tamu ({mulai, selesai?, jenis}) — tanpa nama sesi, tanpa data pemilik
  // Tamu = peran non-pemilik (kelas html dipasang saat login; pratinjau Ibu/teman ikut).
  const tamu = () => document.documentElement.classList.contains('ibu') || document.documentElement.classList.contains('teman') || document.documentElement.classList.contains('pasangan') || document.documentElement.classList.contains('ibu-pasangan');
  // Satu-satunya aksi kartu yang aman untuk tamu: lokal, atau ngobrol di chat tamu sendiri.
  const AKSI_TAMU = new Set(['ngobrol', 'dekat', 'istirahat', 'poster', 'seduh', 'vinyl', 'kaset']);
  let pilihanTitik='lifi';
  let urutanMuat = 0;
  let poster=0,posterBaru=true;
  const nama = { lifi: 'Li-Fi', meja: 'Meja kerja', uang: 'Sudut keuangan', buku: 'Rak buku', kebiasaan: 'Area kebiasaan', sofa: 'Sofa',papan:'Papan aktivitas',kamar:'Kamar Li-Fi',poster:'Poster album',kopi:'Sudut V60',vinyl:'Piringan hitam',kaset:'Kaset pita' };
  const jam = w => new Date(w).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  function kartu() {
    $('rumah-kategori').textContent = nama[tempat];
    const sesi = data?.sesi || [], pelajaran = data?.pelajaran || [];
    const kebiasaan = ringkas?.kebiasaan || [];
    const isi = {
      lifi: ['Hai, senang Anda mampir.', 'Saya di sini. Mau mengobrol atau melihat apa yang sudah saya kerjakan?', [['ngobrol', 'Ngobrol'], ['dekat','Lihat Li-Fi dari dekat'], ['aktivitas', 'Lihat aktivitas'], ['cek', 'Siapkan pertanyaan']]],
      meja: ['Ada yang ingin kita bereskan?', data ? (sesi.length ? `Sesi berikutnya: ${sesi[0].nama} · ${sesi[0].waktu}.` : 'Belum ada sesi kerja mendatang dalam catatan.') : 'Sesi kerja belum tersedia. Anda tetap bisa membuka aktivitas atau bertanya lewat chat.', [['agenda', 'Tanyakan tugas & agenda'], ['aktivitas', 'Lihat sesi kerja']]],
      uang: ['Mari meninjau keuangan.', 'Nominal tidak ditampilkan di rumah. Buka percakapan untuk meninjau keuangan bersama Li-Fi.', [['uang', 'Siapkan pertanyaan keuangan'], ['aktivitas', 'Lihat catatan aktivitas']]],
      buku: ['Sedikit demi sedikit, saya belajar.', data ? `${pelajaran.filter(p => p.status === 'aktif').length} pelajaran aktif · ${pelajaran.filter(p => p.status === 'usulan').length} usulan menunggu ditinjau.` : 'Pelajaran belum berhasil dimuat.', [['pelajaran', 'Tinjau pelajaran'], ['ingatan', 'Buka ingatan']]],
      kebiasaan: ['Hal kecil yang kita jaga.', ringkas ? (kebiasaan.length ? `${kebiasaan.filter(k => k.hari_ini === 'sudah').length} dari ${kebiasaan.length} kebiasaan tercatat selesai hari ini.` : 'Belum ada kebiasaan dalam ringkasan.') : 'Ringkasan kebiasaan belum tersedia.', [['kebiasaan', 'Tanyakan kebiasaan'], ['pengaturan', 'Atur penjaga kebiasaan']]],
      sofa: ['Duduk dulu, yuk.', 'Ada cerita apa hari ini? Kita bisa melanjutkan obrolan dari sini.', [['ngobrol', 'Mulai ngobrol'], ['santai', 'Siapkan sapaan']]],
      papan:['Yang perlu kita perhatikan.',ringkas?.perlu?.length?`${ringkas.perlu.length} hal menunggu ditinjau.`:'Buka aktivitas untuk melihat catatan dan usulan terbaru.',[['aktivitas','Buka aktivitas']]],
      kamar:['Sudut istirahat Li-Fi.','Poster album, lampu hangat, dan waktu untuk beristirahat. Pengingat dan agent tetap mengikuti pengaturan meski Li-Fi terlihat tidur.',[...(panggung.dataset.keadaan==='siap'?[['istirahat','Istirahat']]:[]),['weker','Buka pengingat & weker'],['poster','Lihat poster album']]],
      poster:['Album pilihan Anda.',`Poster ${poster+1} dari 4. Berganti ketika Rumah dibuka kembali; tetap sama selama Anda di sini.`,[['poster','Perbesar poster']]],
      kopi:['Seduh pelan, nikmati harinya.','Li-Fi menuju sudut V60 untuk menyeduh kopi. Animasi ini tidak memanggil AI atau membuat pengingat.',[['seduh','Seduh kopi'],['ngobrol','Temani ngobrol']]],
      vinyl:['Satu sisi piringan dulu.','Ketuk untuk melihat Li-Fi memutar piringan. Animasi visual tanpa audio; sumber musik belum ditentukan.',[['vinyl','Putar piringan'],['ngobrol','Ngobrol soal musik']]],
      kaset:['Putar cerita dari pita.','Pemutar kaset dan koleksi pita di ruang tamu. Animasi visual tanpa audio.',[['kaset','Putar kaset'],['ngobrol','Ngobrol']]],
    }[tempat];
    $('rumah-judul').textContent = isi[0]; $('rumah-isi').textContent = isi[1];
    const tombol = tamu() ? isi[2].filter(([aksi]) => AKSI_TAMU.has(aksi)) : isi[2];
    $('rumah-tindakan').replaceChildren(...tombol.map(([aksi, teks]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = teks; b.dataset.rumahAksi = aksi; return b;
    }));
    panggung.querySelectorAll('[data-rumah-tempat]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rumahTempat === pilihanTitik)));
  }
  function pilih(kunci, fokus = false) {
    if (!(kunci in nama)) return;
    if(kunci!=='lifi'&&panggung.dataset.dekat==='true')mesin?.zoom(0);
    tempat = pilihanTitik = kunci; kartu(); mesin?.pilih(kunci);
    if (fokus) $('rumah-judul').focus({ preventScroll: true });
  }
  function aktif() { return !modal.classList.contains('hidden') && !modal.classList.contains('menutup') && bagian === 'rumah' && !document.hidden && !$('rumah-poster-dialog').open && $('lock-screen-overlay').classList.contains('hidden'); }
  function sinkron() { mesin?.aktif(aktif()); }
  function fallback() {
    // Ganti node label saat berpindah dari lapisan 3D ke grid, supaya hit-test browser
    // tidak menyisakan posisi tombol yang sebelumnya ditransformasi compositor.
    const fokus = document.activeElement?.dataset.rumahTempat;
    const label = [...panggung.querySelectorAll('[data-rumah-tempat]')].map(b => { const baru = b.cloneNode(true); baru.removeAttribute('style'); return baru; });
    $('rumah-titik').replaceChildren(...label);
    panggung.dataset.keadaan = 'fallback'; $('rumah-muat').textContent = 'Tampilan 3D belum tersedia. Semua tempat tetap bisa dibuka di bawah.';
    if(tempat==='kamar')kartu();
    if (fokus) label.find(b => b.dataset.rumahTempat === fokus)?.focus({ preventScroll: true });
    if (!$('rumah-coba')) {
      const b = document.createElement('button'); b.id = 'rumah-coba'; b.type = 'button'; b.textContent = 'Coba muat 3D lagi';
      b.onclick = () => { b.remove(); mesin?.hapus(); mesin = null; mulai3D(); };
      $('rumah-muat').after(b);
    }
  }
  async function mulai3D() {
    if (mesin || memuat || !aktif()) return;
    const urutan = ++urutanMuat;
    panggung.dataset.keadaan = 'memuat'; $('rumah-muat').textContent = 'Menyiapkan rumah…';
    memuat = (async () => {
      if (!window.buatRumah3D) await new Promise((resolve, reject) => {
        const s = document.createElement('script'); s.src = '/rumah-3d.js'; s.async = true;
        const timer = setTimeout(() => { s.remove(); reject(new Error('waktu muat')); }, 12000);
        s.onload = () => { clearTimeout(timer); resolve(); }; s.onerror = () => { clearTimeout(timer); s.remove(); reject(new Error('bundel')); };
        document.head.append(s);
      });
      if (urutan !== urutanMuat) return;
      mesin = window.buatRumah3D($('rumah-kanvas'), panggung.querySelectorAll('[data-rumah-tempat]'), k => pilih(k, true), fallback);
      panggung.dataset.keadaan = 'siap'; if(tempat==='kamar')kartu();if(tempat!=='lifi')mesin.pilih(tempat);mesin.poster(window.posterRumah.url(poster));mesin.sesi(data?.sesi || sesiTamu); sinkron();
    })().catch(() => { if (urutan === urutanMuat) fallback(); }).finally(() => {
      memuat = null;
      // pageshow dapat datang sebelum unduhan lama selesai; lanjutkan generasi baru.
      if (aktif() && !mesin && panggung.dataset.keadaan === 'memuat') mulai3D();
    });
    await memuat;
  }
  let asalPanel=null;
  function panel(kunci,fokus=false){
    if(!['rumah','aktivitas','pengaturan'].includes(kunci))return;
    if(tamu()&&kunci!=='rumah')return; // tamu hanya melihat rumah; panel data pemilik tertutup
    const sebelumnya=bagian;bagian=kunci;
    if(kunci==='rumah'&&posterBaru){let simpan;try{simpan=localStorage;}catch{simpan=null;}poster=window.posterRumah.berikut(simpan);posterBaru=false;panggung.dataset.poster=String(poster);mesin?.poster(window.posterRumah.url(poster));kartu();}
    if(kunci!=='rumah')asalPanel=document.activeElement;
    $('rumah-panel-rumah').hidden=false;$('rumah-panel-rumah').inert=kunci!=='rumah';
    for(const p of ['aktivitas','pengaturan']){
      const el=$('rumah-panel-'+p),isi=el.firstElementChild,terlihat=!el.hidden;
      el._animasi?.cancel();el._animasi=null;el.classList.remove('menutup');
      const ya=p===kunci,ringan=matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.inert=!ya;
      const sembunyi=()=>{el.hidden=true;el.classList.add('hidden');el.classList.remove('menutup');};
      if(ya){el.hidden=false;el.classList.remove('hidden');el.dispatchEvent(new Event('lembar:buka'));}
      if(!ringan&&isi.animate&&(ya||terlihat)){
        if(!ya)el.classList.add('menutup');
        const akhir={transform:'translateY(0)',opacity:1},awal={transform:'translateY(28px)',opacity:0};
        const animasi=isi.animate(ya?[awal,akhir]:[akhir,awal],{duration:ya?220:160,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});el._animasi=animasi;
        animasi.finished.then(()=>{if(el._animasi!==animasi)return;if(!ya)sembunyi();el._animasi=null;animasi.cancel();}).catch(()=>{});
      }else if(!ya)sembunyi();
      $('rumah-tab-'+p).setAttribute('aria-expanded',String(ya));
    }
    if(kunci!=='rumah')$('rumah-panel-'+kunci).querySelector('[data-rumah-tutup]').focus({preventScroll:true});
    else if(sebelumnya!=='rumah'&&fokus)asalPanel?.focus({preventScroll:true});
    sinkron();if(kunci==='rumah')mulai3D();
  }
  modal.addEventListener('keydown',e=>{
    if(bagian==='rumah')return;
    const el=$('rumah-panel-'+bagian);
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();panel('rumah',true);}
    if(e.key==='Tab'){
      const a=[...el.querySelectorAll('button,a,input,textarea,select,[tabindex="0"]')].filter(b=>!b.disabled&&b.getClientRects().length);
      if(!a.length)return;
      if(e.shiftKey&&document.activeElement===a[0]){e.preventDefault();a.at(-1).focus();}
      else if(!e.shiftKey&&document.activeElement===a.at(-1)){e.preventDefault();a[0].focus();}
    }
  });
  modal.addEventListener('click', e => {
    if(e.target.classList.contains('rumah-drawer')){panel('rumah',true);return;}
    const b = e.target.closest('button'); if (!b) return;
    if(b.hasAttribute('data-rumah-tutup')){panel('rumah',true);return;}
    if (b.dataset.rumahTab) panel(b.dataset.rumahTab);
    if (b.dataset.rumahTempat) pilih(b.dataset.rumahTempat, true);
    if(b.dataset.rumahJelajah)pilih(b.dataset.rumahJelajah,true);
    if(b.dataset.rumahSudut)mesin?.contoh(b.dataset.rumahSudut);
    if(b.dataset.rumahEkspresi)mesin?.contoh(undefined,b.dataset.rumahEkspresi);
    if (b.dataset.rumahZoom !== undefined) mesin?.zoom(Number(b.dataset.rumahZoom));
    const aksi=b.dataset.rumahAksi;
    if(aksi==='poster'){$('rumah-poster-gambar').src=window.posterRumah.url(poster);$('rumah-poster-dialog').showModal();sinkron();}
    else if(aksi==='dekat'){mesin?.dekat();$('rumah-acuan').src=window.MODE_KARAKTER==='santri'?'/maskot/santri-santai.webp':'/maskot/skena-santai.webp';}
    else if(aksi==='istirahat')mesin?.pilih('istirahat');
    else if(['seduh','vinyl','kaset'].includes(aksi))pilih(aksi==='seduh'?'kopi':aksi);
    else if(aksi)window.aksiRumahLifi?.(aksi);
  });
  for(const p of ['aktivitas','pengaturan']){
    const el=$('rumah-panel-'+p);
    window.pasangTarikLembar(el,el.firstElementChild,el.querySelector('.rumah-drawer-kepala'),el.querySelector('[data-rumah-tutup]'));
  }
  $('rumah-poster-tutup').onclick=()=>$('rumah-poster-dialog').close();
  $('rumah-kanvas').addEventListener('rumah:aktivitas',e=>{
    $('rumah-kehidupan').textContent='Ilustrasi · '+e.detail.label;
    if(!e.detail.manual&&e.detail.fase!=='sapa'&&pilihanTitik){
      pilihanTitik=null;
      panggung.querySelectorAll('[data-rumah-tempat]').forEach(b=>b.setAttribute('aria-pressed','false'));
    }
  });
  $('rumah-poster-dialog').addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
  $('rumah-poster-dialog').addEventListener('close',sinkron);
  new MutationObserver(sinkron).observe(modal, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(sinkron).observe($('lock-screen-overlay'), { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', sinkron);
  window.addEventListener('pagehide', () => { mesin?.hapus(); mesin = null; ++urutanMuat; });
  window.addEventListener('pageshow', () => { if (aktif()) mulai3D(); });
  window.rumahLifi = {
    buka(tab) {
      data = null; ringkas = null; sesiTamu = []; posterBaru=true;panggung.dataset.dekat='false';mesin?.zoom(0); kartu();
      $('rumah-status').textContent = tamu() ? 'Memuat suasana rumah…' : 'Memuat aktivitas terakhir…'; $('rumah-perlu').classList.add('hidden');
      const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
      $('rumah-waktu').textContent = h >= 5 && h < 11 ? 'Pagi yang tenang' : h < 15 && h >= 11 ? 'Selamat siang' : h >= 15 && h < 18 ? 'Sore di rumah' : 'Malam yang hangat';
      panel(typeof tab === 'string' ? tab : 'rumah');
    },
    panel, pilih,
    data(d) { data = d; sesiTamu = []; mesin?.sesi(d.sesi); kartu(); const j = d.jurnal?.[0]; $('rumah-status').textContent = j ? `Catatan terakhir · ${jam(j.waktu)} · ${j.jenis}` : 'Belum ada catatan aktivitas.'; },
    // Tamu: JANGAN pakai data() pemilik. Kartu tetap di jalur data==null (teks generik),
    // panel tetap tertutup, dan mesin hanya menerima blok generik {mulai, selesai?, jenis}.
    dataTamu(d) {
      data = null; ringkas = null; sesiTamu = [];
      if (d.blok_saat_ini) sesiTamu.push({ mulai: d.blok_saat_ini.mulai, selesai: d.blok_saat_ini.selesai, jenis: d.blok_saat_ini.jenis });
      if (d.blok_berikutnya) sesiTamu.push({ mulai: d.blok_berikutnya.mulai, jenis: d.blok_berikutnya.jenis });
      mesin?.sesi(sesiTamu); kartu();
      $('rumah-status').textContent = 'Suasana rumah Li-Fi hari ini. Hanya melihat — tanpa data pribadi.';
      $('rumah-perlu').classList.add('hidden');
    },
    ringkas(d) { ringkas = d; kartu(); $('rumah-perlu').classList.toggle('hidden', !d.perlu?.length); },
    gagal() { data = null; sesiTamu = []; mesin?.sesi([]); kartu(); $('rumah-status').textContent = tamu() ? 'Suasana rumah belum berhasil dimuat.' : 'Aktivitas belum berhasil dimuat. Coba segarkan.'; },
    bersih() {
      mesin?.hapus(); mesin = null; data = ringkas = null; sesiTamu = []; tempat = pilihanTitik = 'lifi'; ++urutanMuat; kartu();
      $('rumah-status').textContent = 'Belum memuat aktivitas.'; $('rumah-perlu').classList.add('hidden');
    },
  };
  kartu();
})();
