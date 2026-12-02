// Geometri asli Li-Fi; referensi suasana rumah kayu pengguna, tanpa aset/kode template.
/*! Three.js MIT: /lisensi-three.txt */
import {Scene,WebGLRenderer,OrthographicCamera,HemisphereLight,DirectionalLight,Mesh,Group,BoxGeometry,SphereGeometry,CylinderGeometry,MeshStandardMaterial,Vector3,Vector2,Raycaster,SRGBColorSpace,PCFSoftShadowMap,Box3,MeshBasicMaterial} from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {buatKarakter} from './rumah-karakter.js';
import {GerakLifi} from './rumah-gerak.mjs';
import {pilihAktivitas} from './rumah-jadwal.mjs';
import {bangunPeta,rute as ruteJalur} from './rumah-jalur.mjs';
import {bangunRumah,TEMPAT} from './rumah-bangunan.js';
import {RutinitasLifi} from './rumah-rutinitas.mjs';
import {lebihDekatKopi} from './rumah-kopi.mjs';
window.buatRumah3D=(wadah,tombol,saatPilih,saatGagal)=>{
  const adegan=new Scene(),akar=new Group();adegan.add(akar);
  const SKALA=1.18; // rumah diperbesar ±18% (Putaran 81 ulang); koordinat tujuan/jalur tetap dalam satuan rumah
  const POS_KAMERA=[13*SKALA,16*SKALA,19*SKALA],FOKUS=[0,.4*SKALA,SKALA];
  const kamera=new OrthographicCamera(-9,9,9,-9,.1,110);kamera.position.set(...POS_KAMERA);kamera.lookAt(...FOKUS);
  const renderer=new WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.outputColorSpace=SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  renderer.domElement.setAttribute('aria-hidden','true');wadah.replaceChildren(renderer.domElement);wadah.parentElement.dataset.dekat='false';
  const ambien=new HemisphereLight(0xfff6e9,0xb9b1a6,2.4),cahaya=new DirectionalLight(0xffe8ce,2.8);cahaya.position.set(-5*SKALA,9*SKALA,8*SKALA);adegan.add(ambien,cahaya);
  const pantulan=new DirectionalLight(0xe9f1ff,.7);pantulan.position.set(8,5,-3);adegan.add(pantulan);
  cahaya.castShadow=true;cahaya.shadow.mapSize.set(1024,1024);Object.assign(cahaya.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:.5,far:45});cahaya.shadow.bias=-.0008;cahaya.shadow.normalBias=.025;
  const bahan=new Map(),geometri=new Set(),geoBola=new Map();
  let dbg=null,aktif=false,terlihat=true,hancur=false,frame=0,sebelum=0,jumlah=0,elapsed=0,pilih='lifi';
  const ringan=matchMedia('(prefers-reduced-motion: reduce)');
  const material=c=>{if(!bahan.has(c))bahan.set(c,new MeshStandardMaterial({color:c,roughness:.9}));return bahan.get(c);};
  function benda(g,c,x,y,z,parent=akar){geometri.add(g);const m=new Mesh(g,typeof c==='string'?material(c):c);m.position.set(x,y,z);m.castShadow=!m.material.transparent;m.receiveShadow=true;parent.add(m);return m;}
  const kotak=(w,h,d,x,y,z,c,p=akar,bulat=false)=>benda(bulat?new RoundedBoxGeometry(w,h,d,2,Math.min(w,h,d)*.2):new BoxGeometry(w,h,d),c,x,y,z,p);
  const bola=(r,x,y,z,c,p=akar)=>{if(!geoBola.has(r))geoBola.set(r,new SphereGeometry(r,r===1?7:24,r===1?5:20));return benda(geoBola.get(r),c,x,y,z,p);};
  const silinder=(r,h,x,y,z,c,p=akar)=>benda(new CylinderGeometry(r,r,h,20),c,x,y,z,p);
  const bangunan=bangunRumah({akar,kotak,bola,benda,silinder,material,gambar});
  // Satukan geometri statis per material/tempat; sendi dan alat bergerak tetap terpisah.
  akar.updateMatrixWorld(true);
  // Penghalang jalan diambil dari bentuk yang tergambar: kotak pembatas benda setinggi badan (bukan lantai, karpet, atau atap).
  // Dihitung sebelum geometri digabung dan sebelum skala rumah dipasang, jadi satuannya sama dengan TEMPAT/gerak.
  const halangan=[],kotakB=new Box3();
  akar.traverse(m=>{if(!m.isMesh)return;kotakB.setFromObject(m);const {min,max}=kotakB;
    if(m.userData.bukanHalangan)return;
    if(!(m.userData.halangan||(max.y>.28&&min.y<1.5&&max.y-min.y>.12)))return;
    if(max.x-min.x<.04&&max.z-min.z<.04)return;halangan.push([min.x,min.z,max.x,max.z]);});
  const peta=bangunPeta(halangan,{batas:[-5.5,-4.3,5.55,6.7],radius:.4});
  const kumpulan=new Map();
  akar.traverse(m=>{if(!m.isMesh)return;let p=m,kunci='',dinamis=false;while(p&&p!==akar){kunci||=p.userData.tempat||'';dinamis||=!!p.userData.dinamis;p=p.parent;}if(dinamis)return;
    const id=kunci+':'+m.material.uuid;if(!kumpulan.has(id))kumpulan.set(id,{kunci,mat:m.material,list:[]});kumpulan.get(id).list.push(m);});
  for(const {kunci,mat,list}of kumpulan.values()){
    const bagian=list.map(m=>(m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()).applyMatrix4(m.matrixWorld));const gabung=mergeGeometries(bagian);bagian.forEach(g=>g.dispose());
    if(gabung){list.forEach(m=>m.removeFromParent());const m=benda(gabung,mat,0,0,0);m.userData.tempat=kunci;}
  }
  const karakter=buatKarakter({kotak,bola,benda,material,skalaRumah:SKALA});akar.add(karakter.akar);karakter.akar.userData.tempat='lifi';
  akar.scale.setScalar(SKALA);karakter.akar.scale.setScalar(1/SKALA); // dipasang setelah geometri statis digabung (matriks dunia sudah terpakai)
  // Bungkus bangunan tetap memakai bayangan statis. Karakter berjalan tanpa merender peta bayangan ulang.
  karakter.akar.traverse(m=>{if(m.isMesh)m.castShadow=false;});
  let sesiKerja=[];const gerak=new GerakLifi(...TEMPAT.lifi.pos),rutinitas=new RutinitasLifi(terakhir=>pilihAktivitas({sesi:sesiKerja,terakhir}));let fotoDekat=false,tujuanAktif='lifi',sudutStudi='depan',ekspresiStudi='santai';
  const ukuran=new Map();
  const geserTitik=[[0,0]];
  for(const jarak of [12,24,36,48])for(let i=0;i<8;i++){
    const arah=i*Math.PI/4;geserTitik.push([Math.cos(arah)*jarak,Math.sin(arah)*jarak]);
  }
  function labels(){
    const w=wadah.clientWidth,h=wadah.clientHeight,terpakai=[{x:w-124,y:10,w:114,h:44}];
    // Tempat tetap didahulukan agar pergerakan Li-Fi tidak menggeser sasaran sentuh.
    for(const b of [...tombol].sort((a,b)=>(a.dataset.rumahTempat==='lifi')-(b.dataset.rumahTempat==='lifi'))){const k=b.dataset.rumahTempat;if(!TEMPAT[k]||(fotoDekat&&k!=='lifi'))continue;
      const v=k==='lifi'?karakter.posisiKepala(new Vector3()):akar.localToWorld(new Vector3(...TEMPAT[k].label));
      v.project(kamera);
      if(!ukuran.has(b))ukuran.set(b,[b.offsetWidth,b.offsetHeight]);const [bw,bh]=ukuran.get(b);
      const ox=(v.x+1)*w/2,oy=(1-v.y)*h/2;
      b.toggleAttribute('data-di-luar',k!=='lifi'&&(ox<0||ox>w||oy<0||oy>h));
      if(b.hasAttribute('data-di-luar'))continue;
      let terbaik,minimum=Infinity;
      for(const [dx,dy]of geserTitik){
        const x=Math.max(bw/2+4,Math.min(w-bw/2-4,ox+dx)),y=Math.max(bh/2+4,Math.min(h-bh/2-4,oy+dy));
        const r={x:x-bw/2,y:y-bh/2,w:bw,h:bh};
        const bentur=terpakai.reduce((total,q)=>total+Math.max(0,Math.min(r.x+r.w,q.x+q.w)-Math.max(r.x,q.x))*Math.max(0,Math.min(r.y+r.h,q.y+q.h)-Math.max(r.y,q.y)),0);
        if(bentur<minimum){minimum=bentur;terbaik=r;}
        if(!bentur)break;
      }
      terpakai.push(terbaik);
      const x=terbaik.x+bw/2,y=terbaik.y+bh/2,jarak=Math.hypot(ox-x,oy-y);
      b.style.left=x+'px';b.style.top=y+'px';
      b.toggleAttribute('data-geser',jarak>10);
      if(jarak>10){
        b.style.setProperty('--rumah-garis-panjang',jarak+'px');
        b.style.setProperty('--rumah-garis-sudut',Math.atan2(oy-y,ox-x)+'rad');
      }
    }
  }
  function gambar(){if(hancur)return;renderer.render(adegan,kamera);labels();wadah.dataset.frame=String(++jumlah);wadah.dataset.posisi=[gerak.x.toFixed(3),gerak.z.toFixed(3)].join(',');}
  let lebar=0,tinggi=0;
  function ukuranUlang(){if(hancur||!wadah.clientWidth||!wadah.clientHeight)return;const w=wadah.clientWidth,h=wadah.clientHeight;if(w===lebar&&h===tinggi)return;lebar=w;tinggi=h;const a=w/h,v=Math.max(15.7*SKALA,18*SKALA/a);kamera.left=-v*a/2;kamera.right=v*a/2;kamera.top=v/2;kamera.bottom=-v/2;kamera.updateProjectionMatrix();renderer.setSize(w,h,false);ukuran.clear();}
  function tema(){const gelap=document.documentElement.classList.contains('gelap'),jam=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',hour:'2-digit',hourCycle:'h23'}).format(new Date()));const malam=jam>=18||jam<5;
    bangunan.suasana(malam,gelap);ambien.intensity=gelap?1.4:2.2;cahaya.intensity=malam?2.1:2.7;pantulan.intensity=gelap?.3:.65;karakter.mode(document.documentElement.dataset.mode==='santri');gambar();}
  function diamArah(){return TEMPAT[pilih].arah??(['meja','buku','rakBuku'].includes(pilih)?Math.PI:pilih==='kebiasaan'?Math.PI/2:['kopi','sofa','kaset'].includes(pilih)?0:pilih==='vinyl'?-Math.PI/2:.55);}
  function ruteAntar(dari,ke,asal){
    const awal=TEMPAT[asal],akhir=TEMPAT[ke];
    const sisiAwal=awal?.sisi&&Math.hypot(dari[0]-awal.pos[0],dari[1]-awal.pos[1])<1.2?awal.sisi:null;
    return ruteJalur(peta,dari,akhir?.pos||ke,akhir?.sisi,sisiAwal);
  }
  let ruteGagal=false,labelAktivitas;
  function terbit(r){
    if(wadah.dataset.fase===r.fase&&wadah.dataset.aktivitas===r.tujuan&&labelAktivitas===r.label)return;
    labelAktivitas=r.label;wadah.dataset.fase=r.fase;wadah.dataset.aktivitas=r.tujuan;
    wadah.dispatchEvent(new CustomEvent('rumah:aktivitas',{detail:r}));
  }
  function pose(dt,dtAktivitas=dt){
    if(fotoDekat){karakter.pose({...gerak,arah:0,jalur:[],cepat:0},elapsed,dt,'diam',ringan.matches,{ekspresi:ekspresiStudi});return;}
    let r=rutinitas.lihat();pilih=r.tujuan;
    if(tujuanAktif!==r.tujuan||(ruteGagal&&r.fase!=='terhalang')){
      const rute=ruteAntar([gerak.x,gerak.z],r.tujuan,tujuanAktif);
      tujuanAktif=r.tujuan;ruteGagal=rute.tidakAda;
      gerak.menuju(rute.titik.slice(1),ringan.matches);
      if(ruteGagal)rutinitas.gagalRute();
      else if(ringan.matches)gerak.arah=diamArah();
    }
    gerak.maju(dt,diamArah());r=rutinitas.maju(dt,!gerak.jalur.length&&gerak.cepat<.08,dtAktivitas);
    karakter.pose(gerak,elapsed,dt,r.pose,ringan.matches,r);
    bangunan.animasi(elapsed,dt,r,gerak.jalur.length>0,ringan.matches,karakter);
    terbit(r);
  }
  function tick(t){frame=0;if(!aktif||!terlihat||hancur||ringan.matches)return;if(t-sebelum>=15){const dtNyata=(t-sebelum)/1000,dt=Math.min(dtNyata,.08);sebelum=t;elapsed+=dt;pose(dt,dtNyata);gambar();}frame=requestAnimationFrame(tick);}
  function hidup(){cancelAnimationFrame(frame);frame=0;sebelum=performance.now();wadah.dataset.anime=String(aktif&&terlihat&&!hancur&&!ringan.matches);if(aktif&&terlihat&&!hancur){if(ringan.matches){if(gerak.jalur.length){gerak.menuju([gerak.jalur.at(-1)],true);gerak.arah=diamArah();}pose(0);gambar();}else frame=requestAnimationFrame(tick);}}
  const resize=new ResizeObserver(()=>{ukuranUlang();if(aktif)gambar();});resize.observe(wadah);
  const intersection=new IntersectionObserver(e=>{terlihat=e[0].isIntersecting;hidup();});intersection.observe(wadah);
  const ubahTema=new MutationObserver(tema);ubahTema.observe(document.documentElement,{attributes:true,attributeFilter:['class','data-mode']});ringan.addEventListener('change',hidup);
  const ray=new Raycaster(),point=new Vector2();let awal=null;
  const turun=e=>{if(e.isPrimary)awal=[e.clientX,e.clientY];},batal=()=>{awal=null;};
  const naik=e=>{if(!awal||Math.hypot(e.clientX-awal[0],e.clientY-awal[1])>10){awal=null;return;}awal=null;const r=renderer.domElement.getBoundingClientRect();point.set((e.clientX-r.x)/r.width*2-1,-(e.clientY-r.y)/r.height*2+1);ray.setFromCamera(point,kamera);
    for(const hit of ray.intersectObjects(akar.children,true)){let p=hit.object;while(p&&!p.userData.tempat)p=p.parent;if(p){saatPilih(p.userData.tempat);break;}}
  };
  renderer.domElement.addEventListener('pointerdown',turun);renderer.domElement.addEventListener('pointerup',naik);renderer.domElement.addEventListener('pointercancel',batal);
  const hilang=e=>{e.preventDefault();api.hapus();saatGagal();};renderer.domElement.addEventListener('webglcontextlost',hilang);
  const api={
    aktif(ya){aktif=ya;if(ya){ukuranUlang();tema();}hidup();},
    pilih(k){
      if((!TEMPAT[k]?.nama&&k!=='istirahat')||hancur)return;
      rutinitas.perintah(k,ringan.matches,lebihDekatKopi([gerak.x,gerak.z],TEMPAT.kopi.pos,TEMPAT.terasKopi.pos));
      if(ringan.matches){pose(0);gambar();}
      else terbit(rutinitas.lihat());
    },
    poster(url){bangunan.poster(url);},
    sesi(daftar){
      const baru=Array.isArray(daftar)?daftar:[];
      if(JSON.stringify(baru)===JSON.stringify(sesiKerja))return;
      sesiKerja=baru;rutinitas.segarkanJadwal();
    },
    jadwal(kini,sesi,terakhir=null,acak){return pilihAktivitas({kini,sesi,terakhir,acak});}, // untuk uji
    // Untuk uji dan debug: penghalang, rute antar tempat/koordinat, dan lapisan merah di atas penghalang.
    peta(){return {kotak:halangan,batas:peta.batas,radius:peta.radius};},
    tempat(){return Object.keys(TEMPAT);},
    // Simulasi gerak nyata (GerakLifi, peredaman kecepatan) di sepanjang rute; mengembalikan jarak terdekat badan ke penghalang (tanpa langkah duduk/berdiri).
    simulasi(a,b){const r=api.rute(a,b),g=new GerakLifi(r.titik[0][0],r.titik[0][1]);g.menuju(r.titik.slice(1));
      const N=r.titik.length-1;let min=9;for(let i=0;i<2400&&g.jalur.length;i++){g.maju(1/60);const k=N-g.jalur.length;if((k===0&&r.lompatAwal)||(k>=N-1&&r.lompatAkhir))continue;
        for(const b of halangan){const d=Math.hypot(Math.max(b[0]-g.x,0,g.x-b[2]),Math.max(b[1]-g.z,0,g.z-b[3]));if(d<min)min=d;}}
      return {min,tidakAda:r.tidakAda};},
    rute(a,b){return ruteAntar(TEMPAT[a]?.pos||a,b,a);},
    info(k){return TEMPAT[k];},
    debug(ya){if(!dbg){dbg=new Group();const mat=new MeshBasicMaterial({color:'#ff2a2a',transparent:true,opacity:.35,depthTest:false});for(const k of halangan){const m=new Mesh(new BoxGeometry(k[2]-k[0],.05,k[3]-k[1]),mat);m.position.set((k[0]+k[2])/2,1.2,(k[1]+k[3])/2);dbg.add(m);}akar.add(dbg);}dbg.visible=!!ya;gambar();},
    dekat(){fotoDekat=!fotoDekat;wadah.parentElement.dataset.dekat=String(fotoDekat);akar.children.forEach(m=>{if(m!==karakter.akar)m.visible=!fotoDekat;});renderer.shadowMap.needsUpdate=true;if(fotoDekat){api.contoh('depan','santai');}else{api.zoom(0);}},
    contoh(sudut=sudutStudi,ekspresi=ekspresiStudi){
      if(!fotoDekat)return;sudutStudi=sudut;ekspresiStudi=ekspresi;
      const offset={depan:[0,2,8],samping:[8,2,0],isometrik:[5,3,8],belakang:[-5,3,-8]}[sudut]||[0,2,8];
      kamera.position.set(gerak.x*SKALA+offset[0],offset[1],gerak.z*SKALA+offset[2]);kamera.lookAt(gerak.x*SKALA,1.73,gerak.z*SKALA);kamera.zoom=8;kamera.updateProjectionMatrix();pose(0);gambar();
    },
    zoom(d){if(fotoDekat)renderer.shadowMap.needsUpdate=true;fotoDekat=false;wadah.parentElement.dataset.dekat='false';akar.children.forEach(m=>m.visible=true);kamera.position.set(...POS_KAMERA);kamera.lookAt(...FOKUS);kamera.zoom=d===0?1:Math.max(.85,Math.min(2,kamera.zoom+d*.15));kamera.updateProjectionMatrix();gambar();},
    hapus(){if(hancur)return;hancur=true;aktif=false;hidup();resize.disconnect();intersection.disconnect();ubahTema.disconnect();ringan.removeEventListener('change',hidup);renderer.domElement.removeEventListener('webglcontextlost',hilang);bangunan.hapus();geometri.forEach(g=>g.dispose());bahan.forEach(m=>m.dispose());renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();},
  };
  pose(0);ukuranUlang();return api;
};
