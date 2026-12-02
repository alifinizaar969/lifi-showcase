import {Group,Vector2,Vector3,Quaternion,CatmullRomCurve3,TubeGeometry,TorusGeometry,Shape,ExtrudeGeometry,LatheGeometry,SphereGeometry} from 'three';
import {rambutLifi} from './rumah-rambut.js';
import {redam,sudutDekat} from './rumah-gerak.mjs';
import {KURSI_BACA,KURSI_KERJA,RANJANG,SOFA} from './rumah-bangunan.js';
const campur=(a,b,t)=>a+(b-a)*t;
const halus=t=>t*t*(3-2*t);
export function buatKarakter(h) {
  const {kotak,bola,benda,material,skalaRumah}=h,akar=new Group(),badan=new Group(),kepala=new Group();
  akar.add(badan);badan.add(kepala);kepala.position.y=1.74;
  const kulit='#efb17b',hitam='#282724';
  bola(.15,0,1.36,0,kulit,badan).scale.set(1,1.6,.85);
  const tubuh=benda(new LatheGeometry([[0,-.34],[.29,-.34],[.34,-.25],[.31,.1],[.36,.22],[.2,.34],[0,.35]].map(p=>new Vector2(...p)),32),hitam,0,.99,0,badan);tubuh.scale.z=.68;
  function bidang(bentuk,warna,z,g=kepala,tebal=.025,bevel=.012){return benda(new ExtrudeGeometry(bentuk,{depth:tebal,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:24}),warna,0,0,z,g);}
  // Profil pipi dan rahang membulat; permukaan tetap bervolume dari samping.
  const profil=[[0,-.36],[.18,-.35],[.33,-.29],[.43,-.18],[.47,-.04],[.46,.13],[.42,.33],[.33,.47],[.18,.53],[0,.54]];
  const wajah=benda(new LatheGeometry(profil.map(p=>new Vector2(...p)),48),kulit,0,0,0,kepala);wajah.scale.z=.76;
  for(const s of [-1,1]) bola(.105,s*.44,-.1,-.015,kulit,kepala).scale.set(.8,1,.65);
  function garis(titik,r,warna,g=kepala) { return benda(new TubeGeometry(new CatmullRomCurve3(titik.map(p=>new Vector3(...p))),16,r,6,false),warna,0,0,0,g); }
  const rambut3D=rambutLifi(h,kepala);
  const mata=[],alis=[],pupil=[];
  for(const s of [-1,1]) {
    const oog=new Group();oog.position.set(s*.19,.065,.319);oog.rotation.y=s*.22;oog.rotation.z=s*.08;kepala.add(oog);mata.push(oog);
    const wit=new Shape();wit.moveTo(-.125,-.01);wit.bezierCurveTo(-.09,.065,.07,.065,.13,.015);wit.bezierCurveTo(.07,-.035,-.06,-.048,-.125,-.01);bidang(wit,'#f8e9d1',0,oog,.008,.003);
    const p=bola(.052,-.025,.007,.027,hitam,oog);p.scale.set(.72,.82,.25);pupil.push(p);
    garis([[-.125,-.004,.032],[-.04,.045,.033],[.13,.017,.032]],.012,'#3b2a24',oog);
    const brow=new Group();brow.position.set(s*.19,.205,.322);brow.rotation.y=s*.22;kepala.add(brow);alis.push(brow);
    garis([[-.12,.0,0],[0,.025,.012],[.115,-.004,0]],.028,hitam,brow);
    for(let i=0;i<4;i++)garis([[s*(.023+i*.022),-.107,.354],[s*(.035+i*.022),-.09,.356]],.0045,'#654332');
  }
  bola(.044,0,-.02,.342,'#df9a63',kepala).scale.set(1,.58,.7);
  const mulut=new Group();mulut.position.set(0,-.17,.315);mulut.rotation.z=.07;kepala.add(mulut);
  const grin=new Shape();grin.moveTo(-.18,.012);grin.bezierCurveTo(-.04,-.04,.09,-.03,.195,.05);grin.bezierCurveTo(.13,-.105,-.07,-.12,-.18,.012);bidang(grin,'#573b2a',0,mulut,.008,.003);
  const gigi=new Shape();gigi.moveTo(-.15,-.002);gigi.bezierCurveTo(-.03,-.04,.1,-.025,.168,.028);gigi.bezierCurveTo(.1,-.066,-.04,-.08,-.15,-.002);bidang(gigi,'#f8ead2',.013,mulut,.006,.002);
  const peci=kotak(.82,.28,.66,0,.54,-.07,'#212421',kepala,true);
  const motif=new Group();badan.add(motif);
  kotak(.34,.32,.012,0,1,.208,'#e0b932',motif);
  benda(new TorusGeometry(.1,.018,8,24),'#c9c5b3',0,1,.222,motif);
  for(const s of [-1,1]) kotak(.045,.28,.016,s*.1,1,.23,'#b74633',motif);
  for(let i=0;i<19;i++){
    const a=Math.PI*i/18,x=Math.cos(a),y=Math.sin(a);
    const mataRantai=benda(new TorusGeometry(.024,.005,5,10),'#d5d6d3',.2*x,1.31-.14*y,.17+.085*y,motif);
    mataRantai.rotation.set(i%2?.9:.2,0,a);
  }
  const kancing=[1.08,1.19].map(y=>bola(.022,0,y,.21,hitam,badan));
  const tangan=[],kaki=[],lengan=[];
  for(const s of [-1,1]) {
    const bahu=new Group(),siku=new Group();bahu.position.set(s*.39,1.22,0);siku.position.y=-.25;bahu.add(siku);badan.add(bahu);
    const l=bola(.15,0,-.12,0,hitam,bahu);l.scale.set(.93,1.45,1);lengan.push(l);
    bola(.105,0,-.14,0,kulit,siku).scale.set(.86,1.6,.86);bola(.09,0,-.28,.015,kulit,siku);tangan.push({bahu,siku});
    const paha=new Group(),lutut=new Group();paha.position.set(s*.18,.67,0);lutut.position.y=-.25;paha.add(lutut);badan.add(paha);
    kotak(.23,.28,.25,0,-.13,0,'#3d443c',paha,true);kotak(.2,.22,.22,0,-.1,0,'#3d443c',lutut,true);
    const sepatu=kotak(.25,.13,.39,0,-.23,.075,'#d8d0b7',lutut,true);kaki.push({paha,lutut,sepatu});
  }
  let dudukBaca=0,sapa=0,kerja=0,condong=0;
  function pose(g,t,dt,kunci,tenang=false,aksi={}) {
    const gerak=Math.min(1,g.cepat/1.4),diam=!g.jalur.length&&gerak<.05;
    const d=tenang?1:dt;
    dudukBaca=redam(dudukBaca,diam&&kunci==='buku'?1:0,6,d);
    const kontakKerja=aksi.kerja?.duduk||0,dudukKerja=halus(kontakKerja);
    const geserKerja=halus(Math.max(0,(kontakKerja-.2)/.8)),duduk=dudukBaca+dudukKerja;
    sapa=redam(sapa,diam&&kunci==='lifi'?1:0,6,d);
    kerja=redam(kerja,Number(aksi.kerja?.aktif||false),6,d);
    condong=redam(condong,Math.max(aksi.musik?.setel||0,aksi.taman?.tangan||0),8,d);
    const sofa=halus(aksi.dudukSofa||0),tidur=aksi.tidur||0;
    const tepi=halus(Math.min(1,tidur/.45)),rebah=halus(Math.max(0,(tidur-.45)/.55));
    const ySofa=SOFA.atas-(.67-.075)/skalaRumah;
    const yTepi=RANJANG.selimut-(.67-.075)/skalaRumah;
    const yKasur=RANJANG.selimut+.245/skalaRumah;
    const zKasur=RANJANG.bantal[1]+1.74/skalaRumah;
    const majuBaca=KURSI_BACA.maju*dudukBaca;
    const xKursi=campur(g.x,KURSI_KERJA.duduk[0],geserKerja)+majuBaca*Math.sin(g.arah);
    const zKursi=campur(g.z,KURSI_KERJA.duduk[1],geserKerja)+majuBaca*Math.cos(g.arah);
    const x=campur(campur(xKursi,SOFA.duduk[0],sofa),campur(RANJANG.tepi[0],RANJANG.bantal[0],rebah),tepi);
    const z=campur(campur(zKursi,SOFA.duduk[1],sofa),campur(RANJANG.tepi[1],zKasur,rebah),tepi);
    const yBaca=KURSI_BACA.atas-(.67-.075-.26)/skalaRumah;
    const yKerja=KURSI_KERJA.atas-(.67-.075-.26)/skalaRumah;
    const yKursi=.08+(yBaca-.08)*dudukBaca+(yKerja-.08)*dudukKerja;
    const y=campur(campur(yKursi,ySofa,sofa),campur(yTepi,yKasur,rebah),tepi);
    akar.position.set(x,y,z);
    akar.rotation.y=campur(g.arah,sudutDekat(g.arah,campur(Math.PI/2,0,rebah)),tepi);
    akar.rotation.x=-Math.PI/2*rebah;
    kepala.position.z=rebah*(RANJANG.atas-RANJANG.selimut)*skalaRumah+rebah*.09;
    badan.position.y=-.26*duduk+(tenang?0:Math.abs(Math.sin(g.langkah))*gerak*.035);
    badan.rotation.x=condong*.115+kerja*.17;
    kepala.rotation.y=redam(kepala.rotation.y,aksi.menoleh?-.65-.25*dudukKerja:tenang?0:Math.sin(t*.65)*(.1+sapa*.13),5,d);
    const irama=!tenang&&aksi.musik?.dengar ? .035*Math.sin(t*4) : 0;
    kepala.rotation.x=redam(kepala.rotation.x,kerja*-.11+condong*.15+irama+(aksi.baca?.terbuka ? .32 : 0)+(aksi.ekspresi==='mengantuk'?.13:0),5,d);
    const e=aksi.ekspresi||'santai',kedip=!tenang&&t%4.9>4.68?Math.sin((t%4.9-4.68)/.22*Math.PI):0;
    for(let i=0;i<2;i++){
      const buka=e==='tidur'?.035:e==='mengantuk'?.35:e==='senang'?.74:.85;
      mata[i].scale.y=redam(mata[i].scale.y,Math.max(.035,buka*(1-kedip)),45,d);
      pupil[i].position.x=-.025+(tenang?0:Math.sin(t*.35)*.013);pupil[i].position.y=e==='fokus'?-.008:.007;
      alis[i].rotation.z=redam(alis[i].rotation.z,e==='penasaran'?(i?.18:-.2):e==='senang'?(i?-.08:.08):0,8,d);
      alis[i].position.y=redam(alis[i].position.y,.205+(e==='penasaran'&&!i?.055:e==='mengantuk'?-.025:0),8,d);
    }
    mulut.scale.y=redam(mulut.scale.y,e==='senang'?1.2:e==='tidur'?.1:e==='fokus'?.5:1,8,d);
    for(let i=0;i<2;i++) {
      const ayun=tenang?0:Math.sin(g.langkah+i*Math.PI)*.43*gerak;
      const kontak=sofa+tepi*(1-rebah);
      const tekuk=kontak*.92;
      const tinggiKaki=(y-SOFA.lantai)*skalaRumah+.67-.25*Math.cos(tekuk);
      const panjang=campur(1,Math.max(1,(tinggiKaki-.065)/.23),kontak);
      kaki[i].paha.rotation.x=ayun-duduk*1.25-tekuk;
      kaki[i].lutut.rotation.x=Math.max(0,-ayun)*.65+duduk*1.25+tekuk-.3*dudukBaca-.2*dudukKerja;
      kaki[i].lutut.scale.y=panjang;
      kaki[i].sepatu.scale.y=1/panjang;
      tangan[i].bahu.rotation.x=redam(tangan[i].bahu.rotation.x,-ayun*.7,10,d);
      tangan[i].bahu.rotation.z=redam(tangan[i].bahu.rotation.z,(i?-1:1)*.06-(i?sapa*(1.8+(tenang?0:Math.sin(t*4)*.16)):0),8,d);
      tangan[i].siku.rotation.x=redam(tangan[i].siku.rotation.x,-sapa*.45,8,d);
    }
  }
  const turun=new Vector3(0,-1,0),arahBahu=new Quaternion(),arahSiku=new Quaternion(),balikBahu=new Quaternion();
  const sasaran=new Vector3(),sisi=new Vector3(),sikuLokal=new Vector3(),lenganBawah=new Vector3();
  function jangkauTangan(i,dunia,berat,hasil){
    const {bahu,siku}=tangan[i],arahKeluar=i===1?.65:-.65;
    sasaran.copy(dunia);badan.worldToLocal(sasaran).sub(bahu.position);
    const panjang=Math.max(.04,Math.min(.528,sasaran.length()));
    const j=(.25**2-.28**2+panjang**2)/(2*panjang);
    sasaran.normalize();
    sisi.set(arahKeluar,-1,0).addScaledVector(sasaran,-(arahKeluar*sasaran.x-sasaran.y)).normalize();
    sikuLokal.copy(sasaran).multiplyScalar(j).addScaledVector(sisi,Math.sqrt(.25**2-j*j));
    lenganBawah.copy(sasaran).multiplyScalar(panjang).sub(sikuLokal);
    arahBahu.setFromUnitVectors(turun,sikuLokal.normalize());
    balikBahu.copy(arahBahu).invert();
    arahSiku.setFromUnitVectors(turun,lenganBawah.applyQuaternion(balikBahu).normalize());
    bahu.quaternion.slerp(arahBahu,berat);siku.quaternion.slerp(arahSiku,berat);
    return siku.localToWorld(hasil.set(0,-.28,.015));
  }
  return {akar,pose,jangkauTangan,
    titikBuku(terbuka,v){return badan.localToWorld(v.set(campur(-.23,0,terbuka),campur(.91,1.02,terbuka),campur(.25,.34,terbuka)));},
    titikCangkir(teguk,v){return badan.localToWorld(v.set(campur(.40,.16,teguk),campur(.94,1.55,teguk),campur(.27,.33,teguk)));},
    posisiKepala(v){return kepala.localToWorld(v.set(0,.6,0));},
    mode(santri){peci.visible=santri;rambut3D.visible=!santri;motif.visible=!santri;kancing.forEach(m=>m.visible=santri);tubuh.material=material(santri?'#ece3d3':hitam);lengan.forEach(m=>m.material=tubuh.material);}};
}
