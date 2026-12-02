import {Group,Vector3,PlaneGeometry,CylinderGeometry,TorusGeometry,TubeGeometry,CatmullRomCurve3,TextureLoader,SRGBColorSpace,MeshStandardMaterial,PointLight} from 'three';
import {bahanRumah} from './rumah-bahan.js';
import {gerakTeguk,gerakTeko} from './rumah-kopi.mjs';
import {gerakMeja} from './rumah-aktivitas.mjs';
import {redam,sudutDekat} from './rumah-gerak.mjs';
// Dimensi kontak dalam satuan model rumah. Koordinat pendekatan tetap berada di lantai.
const jadiDunia=([x,z,arah],dx,dz)=>[x+Math.cos(arah)*dx+Math.sin(arah)*dz,z-Math.sin(arah)*dx+Math.cos(arah)*dz];
const SOFA_DENAH=[-3.83,1.45,Math.PI/2];
const MEJA_DENAH=[2.20,-2.57,-1.04];
const BACA_DENAH=[4.42,-1.74,.32];
const LAMPU_BACA=[5.24,-2.13];
const titikKerja=jadiDunia(MEJA_DENAH,0,-.74);
export const SOFA={pos:jadiDunia(SOFA_DENAH,0,.95),duduk:jadiDunia(SOFA_DENAH,0,.38),atas:.715,lantai:.10};
export const RANJANG={pos:[-2.19,-2.48],tepi:[-2.93,-2.48],bantal:[-3.23,-3.5],selimut:.82,atas:.95};
export const KURSI_BACA={atas:.63,tebal:.22,maju:.23};
export const KURSI_KERJA={atas:.59,tebal:.18,pos:jadiDunia(MEJA_DENAH,.80,0),duduk:jadiDunia(MEJA_DENAH,0,-.185)};
export const TEMPAT={
  lifi:{nama:'Li-Fi',pos:[-.95,3.42],label:[-.95,2.9,3.42]},
  meja:{nama:'Meja kerja',pos:KURSI_KERJA.pos,arah:Math.PI+MEJA_DENAH[2],label:[titikKerja[0],1.62,titikKerja[1]]},
  papan:{nama:'Papan aktivitas',pos:[.36,-2.9],arah:-2.48,label:[-.7,1.5,-4.2]},
  uang:{nama:'Keuangan',pos:[-.42,-2.96],arah:Math.PI,label:[-.42,.68,-3.48]},
  buku:{nama:'Ruang baca',pos:BACA_DENAH.slice(0,2),sisi:jadiDunia(BACA_DENAH,0,.91),arah:BACA_DENAH[2],label:[1.12,1.35,-3.87]},
  rakBuku:{pos:[1.12,-3.43],arah:2.76},
  sofa:{nama:'Ruang tamu',pos:SOFA.pos,arah:SOFA_DENAH[2],label:[-3.83,.79,1.45]},
  kamar:{nama:'Kamar Li-Fi',pos:RANJANG.pos,arah:-Math.PI/2,label:[-3.7,.87,-2.5]},
  poster:{nama:'Poster album',pos:[-2.1,-1.5],arah:-2.72,label:[-3.4,2.3,-4.3]},
  vinyl:{nama:'Piringan hitam',pos:[-4.08,3.48],arah:-Math.PI/2,label:[-4.96,1.02,3.47]},
  kaset:{nama:'Kaset pita',pos:[-4.08,4.32],arah:-Math.PI/2,label:[-4.96,1.1,4.31]},
  kopi:{nama:'Sudut V60',pos:[1.68,5.07],arah:.34,label:[2.55,1.5,5.46]},
  terasKopi:{pos:[-.2,5.08]},
  kebiasaan:{nama:'Teras & kebiasaan',pos:[.45,2.3],label:[1.15,.35,2.55]},
};
export function bangunRumah(h) {
  const {akar,kotak,bola,benda,silinder,material}=h;
  const bahan=bahanRumah(),kayu=bahan.kayu,pucat='#eee3d2',gelap='#42434a',tembok=bahan.plester;
  const lantai=bahan.kayu;
  const pijar=material('#ffe2ad');pijar.emissive.set('#ffc987');pijar.emissiveIntensity=.3;
  kotak(11.9,.3,11.8,0,-.2,.9,'#44464a',akar,true);
  kotak(11.5,.12,11.4,0,-.04,.9,bahan.batu);
  // Dua sayap membentuk L, ruang luar berada pada sudut dalam.
  kotak(11.4,.13,4.15,0,.015,-2.35,lantai);
  kotak(5.35,.13,4.8,-2.98,.015,2.1,lantai);
  kotak(6.9,.1,2.25,2.25,.01,5.55,bahan.kayuGelap); // dek hanya di sudut kopi (kanan-depan)
  kotak(4.5,.09,2.25,-3.45,.012,5.55,'#7a9459'); // taman tepi kiri-depan
  for(const [x,z] of [[-1.7,4.95],[-2.5,5.35],[-3.3,5.0],[-4.1,5.4],[-4.9,5.05]])kotak(.62,.05,.46,x,.075,z,'#dcd8cc',akar,true);
  for(let i=0;i<24;i++){const x=-5.5+i*.47;kotak(.012,.006,4.1,x,.086,-2.35,'#af9579');for(let n=0;n<3;n++)kotak(.46,.006,.012,x+.23,.087,-4.3+n*1.4+(i%2)*.6,'#b8a084');}
  for(let i=0;i<12;i++){const x=-5.5+i*.44;kotak(.012,.006,4.75,x,.086,2.1,'#b39a7e');for(let n=0;n<4;n++)kotak(.43,.006,.012,x+.22,.087,.1+n*1.2+(i%2)*.5,'#b8a084');}
  for(let i=0;i<7;i++)kotak(6.7,.008,.012,2.25,.066,4.55+i*.32,'#967957');
  // Potong dinding agar kaca punya bukaan sungguhan di belakang meja.
  kotak(6.6,2.65,.18,-2.4,1.36,-4.45,tembok);
  kotak(1.9,2.65,.18,4.75,1.36,-4.45,tembok);
  kotak(2.9,.37,.18,2.35,2.5,-4.45,tembok);
  kotak(2.9,.16,.18,2.35,.12,-4.45,tembok);
  kotak(.18,2.65,4.2,-5.6,1.36,-2.35,tembok);
  kotak(.18,2.4,4.7,-5.6,1.23,2.05,tembok);
  kotak(.18,1.1,4.1,5.6,.58,-2.35,tembok);
  kotak(11.6,.09,.25,0,2.72,-4.45,gelap);
  kotak(.25,.09,4.3,-5.6,2.72,-2.35,gelap);
  kotak(.25,.08,4.8,-5.6,2.46,2.05,gelap);
  // Jendela tinggi pada dinding belakang serta panel kayu kamar.
  for(const z of [.2,3.6]){kotak(.055,1.55,.45,-5.49,1.35,z,gelap);kotak(.022,1.4,.32,-5.45,1.35,z,'#b9c9c6');}
  for(const x of [-4.9,5]){kotak(.48,1.65,.05,x,1.6,-4.34,gelap);kotak(.35,1.5,.03,x,1.6,-4.3,'#c4d3cc');}
  for(const z of [-3.7,-2.6,-1.5])kotak(.04,.12,.95,-5.47,.16,z,kayu);
  // Kamar privat, ujung sekat tetap terbuka untuk jalur berjalan.
  // sekat depan kamar (z -.25) dengan pintu di x -2.45..-1.5; sekat samping (x -1.25) sepanjang kamar, bagian dekat kamera lebih rendah (potongan)
  kotak(3.15,1.65,.16,-4.025,.865,-.25,tembok);kotak(3.15,.06,.2,-4.025,1.7,-.25,gelap);
  kotak(.06,1.6,.18,-2.45,.84,-.25,gelap);kotak(.06,1.6,.18,-1.5,.84,-.25,gelap);kotak(1.0,.1,.18,-1.975,1.6,-.25,gelap);
  kotak(.05,1.5,.8,-1.52,.8,-.66,bahan.kayuGelap).userData.bukanHalangan=true; // daun pintu terbuka ke dalam kamar (dekoratif, tidak menghalangi jalan)
  kotak(.15,1.7,2.2,-1.25,.89,-3.35,tembok);kotak(.19,.06,2.2,-1.25,1.75,-3.35,gelap);
  kotak(.15,1.25,2.0,-1.25,.64,-1.35,tembok);kotak(.19,.05,2.0,-1.25,1.28,-1.35,gelap);
  for(let i=0;i<16;i++)kotak(.09,2.4,.07,-2.25+i*.061,1.3,-4.3,i%2?kayu:'#9a7859');
  const verre=new MeshStandardMaterial({color:'#bfd2ca',transparent:true,opacity:.09,roughness:.18,depthWrite:false});
  function vitrage(x,z,w,rotation=0){const g=new Group(),kusen=[];g.position.set(x,0,z);g.rotation.y=rotation;akar.add(g);
    for(const y of [.12,2.3])kusen.push(kotak(w,.055,.07,0,y,0,gelap,g));
    for(const dx of [-w/2,0,w/2])kusen.push(kotak(.045,2.2,.07,dx,1.2,0,gelap,g));
    const pane=kotak(w-.08,2.12,.018,0,1.2,0,verre,g);pane.userData.dinamis=true;
    return kusen;
  }
  const kusenBaca=vitrage(3.4,-.22,4.25);
  vitrage(-.28,2.0,1.9,Math.PI/2); // bukaan pintu ke taman di z -.1..1.05
  // Kanopi tipis pada sudut kopi, bukaan depan tetap menampilkan taman.
  const kanopi=[kotak(2.72,.12,.85,4.24,2.45,5.95,gelap),kotak(2.57,.045,.7,4.24,2.36,5.95,kayu)];
  for(const panel of [...kanopi,...kusenBaca]){panel.material=panel.material.clone();panel.userData.dinamis=true;}
  for(const x of [3.15,4.24,5.33])kotak(.25,.04,.1,x,2.33,5.95,pijar);
  for(const x of [3.28,5.5])kotak(.08,2.4,.08,x,1.23,6.1,gelap);
  kotak(2.3,.13,.55,.05,.48,5.9,kayu,akar,true);
  for(const x of [-.85,.95])kotak(.08,.42,.4,x,.24,5.9,gelap);
  const deplacements={papan:[-2.2,0,0],kopi:[6.9,0,0],uang:[-5.22,0,-2.53]};
  function grup(kunci,fn){const g=new Group();g.userData.tempat=kunci;akar.add(g);fn(g);if(deplacements[kunci])g.position.set(...deplacements[kunci]);return g;}
  function posisiGrup(g,[x,z,arah]){g.position.set(x,0,z);g.rotation.y=arah;}
  function meja(x,z,w,d,g){kotak(w,.12,d,x,.88,z,kayu,g,true);for(const dx of [-w/2+.1,w/2-.1]) for(const dz of [-d/2+.1,d/2-.1]) kotak(.08,.82,.08,x+dx,.42,z+dz,gelap,g);}
  function karpet(x,z,w,d,c){kotak(w,.018,d,x,.085,z,c,akar,true);}
  function batang(a,b,r,c,g=akar){const awal=new Vector3(...a),akhir=new Vector3(...b),arah=akhir.clone().sub(awal);const m=benda(new CylinderGeometry(r*.6,r,arah.length(),7),c,...awal.clone().add(akhir).multiplyScalar(.5).toArray(),g);m.quaternion.setFromUnitVectors(new Vector3(0,1,0),arah.normalize());}
  function daun(x,y,z,a,ukuran=.25,g=akar){const m=bola(1,x,y,z,['#7e9454','#93a35d','#647d45'][Math.abs(Math.floor(a*7))%3],g);m.scale.set(ukuran*.38,ukuran,ukuran*.075);m.rotation.set(.5,a,.7);}
  function tanaman(x,z,besar=false){const h=besar?1.15:.55,r=besar?.24:.15;silinder(r,h*.32,x,h*.16+.1,z,'#d7cbb7');silinder(r*.88,.025,x,h*.32+.11,z,'#62553a');for(let i=0;i<9;i++){const a=i*2.4,ujung=[x+Math.cos(a)*h*.3,.2+h*(.5+(i%3)*.2),z+Math.sin(a)*h*.3];batang([x,.2,z],ujung,.012,'#778348');daun(...ujung,a,h*.35);}}
  for(const x of [2.2,3,3.75])tanaman(x,-4.73,true);
  const lampu=[[-2.15,1.18,-3.65],[-4.8,1.52,.35],[LAMPU_BACA[0],1.73,LAMPU_BACA[1]],[3.55,2.26,5.7]].map(([x,y,z])=>{
    const sumber=new PointLight('#ffd19a',1.4,3,2);sumber.position.set(x,y,z);akar.add(sumber);return sumber;
  });
  silinder(.14,.03,-4.8,1.08,.35,gelap);silinder(.018,.27,-4.8,1.23,.35,kayu);
  benda(new CylinderGeometry(.13,.2,.2,20),pijar,-4.8,1.47,.35);
  karpet(-3.5,-2.5,3,2.8,bahan.karpet);karpet(3,-2.4,3.3,2.7,bahan.karpet);
  karpet(-2.85,1.53,3.1,3.65,bahan.karpet);
  // Taman tengah dengan jalan batu di tepi area tanaman.
  kotak(3.4,.14,2.9,2.7,.08,2,'#bbb9ab',akar,true).userData.halangan=true; // bedeng taman: tidak boleh diinjak
  kotak(3.15,.1,2.65,2.7,.17,2,'#8d8b67',akar,true).userData.halangan=true;
  batang([2.7,.2,2],[2.62,2.7,2.05],.085,'#846448');
  for(let i=0;i<12;i++){const a=i*2.4,ujung=[2.65+Math.cos(a)*(.55+(i%3)*.19),1.8+(i%4)*.3,2+Math.sin(a)*.8];batang([2.65,1.3+i*.07,2],ujung,.035,'#8e704b');for(let j=0;j<22;j++){const b=j*2.4;daun(ujung[0]+Math.cos(b)*.35,ujung[1]+Math.sin(j*3.1)*.22,ujung[2]+Math.sin(b)*.35,b,.17);}}
  for(let i=0;i<35;i++){const a=i*2.4,x=2.7+Math.cos(a)*(1.1+(i%3)*.1),z=2+Math.sin(a)*1;for(let j=0;j<4;j++)daun(x,.3+j*.05,z,a+j,.13);}
  for(const [x,z]of[[1.4,1.1],[3.9,2.8],[1.5,2.9]])tanaman(x,z);
  for(const z of [.35,1.2,2.05,2.9,3.75])kotak(.65,.045,.6,.45,.12,z,'#efebe1',akar,true);
  for(const x of [1.4,2.3,3.2,4.1,5])kotak(.75,.045,.6,x,.12,3.9,'#efebe1',akar,true);
  let mejaKerja,layarKerja,kursor,mouseKerja;
  grup('meja',g=>{
    mejaKerja=g;posisiGrup(g,MEJA_DENAH);
    meja(0,-1,2.10,1.02,g);
    const monitor=new Group();monitor.position.z=-1.2;monitor.rotation.y=.33;g.add(monitor);
    kotak(1,.58,.08,0,1.26,0,gelap,monitor,true);
    kotak(.9,.48,.02,0,1.27,.06,'#536765',monitor);
    layarKerja=new Group();monitor.add(layarKerja);layarKerja.userData.dinamis=true;layarKerja.visible=false;
    kotak(.87,.446,.012,0,1.273,.075,'#9dbfbd',layarKerja);
    kotak(.85,.06,.008,0,1.455,.085,'#516d71',layarKerja);
    kotak(.61,.32,.008,.074,1.256,.089,'#edeadb',layarKerja);
    kotak(.135,.307,.008,-.34,1.26,.089,'#65847e',layarKerja);
    for(let i=0;i<5;i++){
      const lebar=[.36,.43,.29,.41,.31][i];
      kotak(lebar,.013,.005,-.179+lebar/2,1.354-i*.045,.095,'#88978a',layarKerja);
    }
    kursor=kotak(.014,.027,.008,.14,1.146,.104,'#42665e',layarKerja);
    kotak(.78,.027,.16,0,.958,-.582,'#4d564d',g);
    for(let baris=0;baris<3;baris++)for(let i=0;i<12;i++){
      kotak(.05,.009,.038,(i-5.5)*.061,.976,-.633+baris*.05,'#788076',g);
    }
    kotak(.23,.008,.25,-.56,.944,-.633,'#77766a',g);
    mouseKerja=bola(1,-.56,.978,-.598,'#454e49',g);
    mouseKerja.scale.set(.060,.042,.09);mouseKerja.userData.dinamis=true;
    kotak(.65,KURSI_KERJA.tebal,.65,0,KURSI_KERJA.atas-KURSI_KERJA.tebal/2,0,'#5b6955',g,true);
    kotak(.65,.5,.13,0,.8,.32,'#5b6955',g,true);
    silinder(.12,.43,0,.25,0,gelap,g);
  });
  grup('papan',g=>{kotak(1.5,.95,.1,1.5,1.5,-4.27,kayu,g);kotak(1.35,.81,.03,1.5,1.5,-4.2,'#576653',g);for(let i=0;i<4;i++)kotak(.22,.22,.03,1.07+i*.28,1.53+(i%2)*.16,-4.16,i%2?'#d1b375':'#ddd8be',g);});
  grup('uang',g=>{kotak(.8,.68,1,4.8,.43,-1.45,kayu,g,true);for(let i=0;i<3;i++){kotak(.74,.025,.02,4.8,.3+i*.18,-.94,'#604b38',g);kotak(.12,.025,.035,4.8,.37+i*.18,-.92,pucat,g);}kotak(.5,.05,.4,4.8,.82,-1.45,'#dfd3b9',g);});
  let buku,sampulBuku,halamanBuku;
  const posisiBukuDiRak=new Vector3(1.29,1.268,-3.85);
  grup('buku',g=>{
    kotak(1.48,1.95,.08,1.12,1.05,-4.23,kayu,g);
    for(const x of [.4,1.84])kotak(.075,1.95,.36,x,1.05,-4.07,kayu,g);
    for(let n=0;n<5;n++)kotak(1.48,.055,.37,1.12,.17+n*.46,-4.07,kayu,g);
    for(let n=0;n<4;n++)for(let i=0;i<7;i++){
      if(n===2&&(i===4||i===5))continue;
      kotak(.11,.25+(i%3)*.04,.22,.54+i*.18,.33+n*.46,-4.03,['#d3c6ab','#8b947f','#aa7b62','#ece2cb'][i%4],g);
    }
    buku=new Group();buku.position.copy(posisiBukuDiRak);buku.rotation.x=Math.PI/2;
    buku.userData.dinamis=true;g.add(buku);
    sampulBuku=new Group();halamanBuku=new Group();buku.add(sampulBuku,halamanBuku);
    for(const belahan of [buku,sampulBuku]){
      const atas=belahan===buku?-1:1;
      kotak(.17,.012,.278,.086,.014*atas,0,'#ae493d',belahan);
      kotak(.155,.012,.258,.082,.006*atas,0,'#f7e5bb',belahan);
      for(let i=0;i<6;i++)kotak(.099-(i%3)*.012,.001,.002,.082,0,-.078+i*.025,'#b49a73',belahan);
    }
    kotak(.154,.003,.255,.081,.001,0,'#fff0cc',halamanBuku);
    for(let i=0;i<6;i++)kotak(.099-(i%3)*.012,.001,.002,.082,.003,-.078+i*.025,'#b49a73',halamanBuku);
    const kursi=new Group();g.add(kursi);posisiGrup(kursi,BACA_DENAH);
    for(const x of [-.4,.4])for(const z of [-.31,.31])kotak(.06,.48,.06,x,.32,z,kayu,kursi);
    kotak(.84,KURSI_BACA.tebal,.78,0,KURSI_BACA.atas-KURSI_BACA.tebal/2,0,bahan.kain,kursi,true);
    const sandaran=kotak(.84,.69,.17,0,.88,-.35,bahan.kain,kursi,true);sandaran.rotation.x=.12;
    for(const x of [-.47,.47])kotak(.07,.09,.83,x,.77,0,kayu,kursi,true);
    const bantal=kotak(.43,.4,.13,0,.86,-.23,'#c99b4d',kursi,true);bantal.rotation.z=.12;
    const [x,z]=LAMPU_BACA;
    silinder(.17,.04,x,.14,z,gelap,g);silinder(.022,1.55,x,.92,z,kayu,g);
    benda(new CylinderGeometry(.23,.28,.35,24),pijar,x,1.75,z,g);
  });
  grup('sofa',luar=>{
    posisiGrup(luar,SOFA_DENAH);
    const g=new Group();luar.add(g);g.position.set(-3.6,0,-2);
    for(const x of [2.4,4.8])for(const z of [1.45,2.25])silinder(.06,.22,x,.2,z,kayu,g);
    kotak(2.7,.28,1.1,3.6,.4,1.95,bahan.kain,g,true);
    for(const x of [2.72,3.6,4.48]){kotak(.85,.19,.88,x,.62,2,bahan.kain,g,true);const b=kotak(.85,.75,.23,x,.95,1.5,bahan.kain,g,true);b.rotation.x=.12;}
    for(const x of [2.2,5])kotak(.25,.57,1.12,x,.64,1.95,bahan.kain,g,true);
    for(const [x,a]of[[2.7,-.16],[4.4,.16]]){const b=kotak(.5,.48,.16,x,.96,1.8,bahan.bantal,g,true);b.rotation.set(.16,0,a);}
    kotak(1.45,.11,.8,3.5,.47,4,kayu,g,true); // meja kopi digeser +0,5 m (sisi depan sofa terbuka)
    for(const x of [2.98,4.02])for(const z of [3.75,4.25])kotak(.075,.35,.075,x,.25,z,kayu,g);
    kotak(.46,.04,.32,3.3,.56,4,'#e4d5ba',g);kotak(.4,.025,.3,3.35,.59,4,'#77836a',g);
    silinder(.08,.12,3.85,.58,4,'#ede1cd',g);
  });
  grup('kamar',g=>{
    kotak(2.05,.32,2.75,-3.7,.3,-2.8,kayu,g,true);
    kotak(2.1,1.15,.15,-3.7,.74,-4.05,kayu,g,true);
    kotak(1.95,.28,2.63,-3.7,.6,-2.8,bahan.kain,g,true);
    kotak(1.96,.08,1.65,-3.7,.78,-2.25,bahan.selimut,g,true);
    for(let i=0;i<8;i++)kotak(.018,.012,1.5,-4.57+i*.25,.826,-2.25,'#8b8074',g,true);
    for(const x of [-4.17,-3.23]){const p=kotak(.8,.2,.57,x,.85,-3.63,bahan.kain,g,true);p.rotation.z=x<-3.7?.04:-.04;}
    kotak(.66,.57,.66,-2.15,.4,-3.7,kayu,g,true);
    kotak(.58,.025,.025,-2.15,.46,-3.35,'#967958',g);
    silinder(.14,.035,-2.15,.72,-3.7,'#9a8059',g);silinder(.025,.3,-2.15,.87,-3.7,'#a58b62',g);
    benda(new CylinderGeometry(.18,.23,.29,24),pijar,-2.15,1.12,-3.7,g);
  });
  // Poster gambar asli persegi, tanpa crop; tekstur lama dilepas setiap pergantian.
  let tekstur=null,serial=0;const muat=new TextureLoader();
  const bingkai=grup('poster',g=>{kotak(1.62,1.62,.08,-3.35,1.53,-4.31,'#42382f',g);});
  const matPoster=new MeshStandardMaterial({color:'#ece2cd',roughness:1});
  const poster=benda(new PlaneGeometry(1.44,1.44),matPoster,-3.35,1.53,-4.255,bingkai);poster.userData.dinamis=true;
  let piringan,lenganVinyl;
  const roda=[],kontrolMusik={};
  // Kedua perangkat berbagi konsol, dengan sasaran ketuk tersendiri.
  kotak(.78,.68,2.13,-4.96,.46,3.62,kayu,akar,true);
  kotak(.82,.07,2.17,-4.96,.83,3.62,kayu,akar,true);
  for(const z of [3,3.62,4.24])kotak(.01,.51,.016,-4.564,.47,z,'#927251');
  function tombolMusik(k,g,x,y,z){
    const tombol=kotak(.084,.035,.07,x,y,z,'#d9bb77',g);
    const lampu=bola(.025,x+.13,y,z,'#6e7661',g);
    tombol.userData.dinamis=lampu.userData.dinamis=true;
    kontrolMusik[k]={tombol,lampu,y,padam:lampu.material};
  }
  grup('vinyl',g=>{
    posisiGrup(g,[-4.96,3.47,Math.PI/2]);
    kotak(.89,.09,.70,0,.91,0,gelap,g,true);
    piringan=silinder(.245,.025,-.045,.97,-.035,'#242622',g);piringan.userData.dinamis=true;
    silinder(.087,.016,0,.014,0,'#b16648',piringan);
    kotak(.047,.003,.02,.115,.013,.045,'#d7aa73',piringan);
    lenganVinyl=new Group();g.add(lenganVinyl);lenganVinyl.position.set(.30,1.01,-.21);lenganVinyl.userData.dinamis=true;
    silinder(.044,.07,.30,.985,-.21,'#343937',g);
    kotak(.025,.025,.29,0,0,.145,'#c0b897',lenganVinyl);
    kotak(.06,.04,.075,0,-.01,.284,'#a37256',lenganVinyl);
    tombolMusik('vinyl',g,-.31,.983,.327);
  });
  grup('kaset',g=>{
    posisiGrup(g,[-4.86,4.31,Math.PI/2]);
    kotak(.58,.36,.39,0,1.042,0,'#444b40',g,true);
    kotak(.43,.19,.018,0,1.07,.202,'#2b3433',g);
    for(const x of [-.135,.135]){
      const gulung=new Group();gulung.position.set(x,1.07,.222);gulung.userData.dinamis=true;g.add(gulung);
      benda(new TorusGeometry(.058,.013,6,14),pucat,0,0,0,gulung);
      kotak(.10,.014,.012,0,0,0,pucat,gulung);roda.push(gulung);
    }
    for(let i=0;i<2;i++)kotak(.16,.04,.15,-.16+i*.18,.885,-.22,['#9d6c53','#c0af86'][i],g);
    tombolMusik('kaset',g,-.24,1.225,.159);
  });
  kotak(.24,.5,.31,-4.96,1.1,2.92,gelap,akar,true);
  bola(.075,-4.81,1.12,2.92,'#717266');
  let teko,cangkir,V60,air,uap=[];
  const tekoDiMeja=new Vector3(-4.71,1.065,5.29);
  const tekoDiAtas=new Vector3(-4.71,1.59,5.46);
  const cangkirDiKonter=new Vector3(2.43,1.0,5.17);
  const cangkirDiTeras=new Vector3(.33,1.03,5.24);
  function pipa(titik,radius,bahan,g){
    const kurva=new CatmullRomCurve3(titik.map(p=>new Vector3(...p)));
    return benda(new TubeGeometry(kurva,16,radius,8,false),bahan,0,0,0,g);
  }
  // Kabinet kopi dan lis pintu di bawah bidang seduh.
  kotak(2.6,.76,.82,3.4,.47,5.67,kayu,akar,true);
  for(const x of [2.54,3.4,4.26]){
    kotak(.8,.61,.036,x,.47,5.24,kayu,akar,true);
    kotak(.14,.026,.026,x,.68,5.21,gelap);
  }
  grup('kopi',g=>{
    meja(-3.5,5.6,2.7,.95,g);
    const xSeduh=-4.35;
    kotak(.48,.06,.48,xSeduh,.98,5.46,gelap,g);
    silinder(.14,.3,xSeduh,1.16,5.46,'#c4c6b1',g);
    V60=benda(new CylinderGeometry(.23,.08,.23,24),'#e9dec9',xSeduh,1.43,5.46,g);
    V60.userData.dinamis=true; // acuan ujung aliran tetap menjadi anak konter setelah penggabungan mesh
    teko=new Group();teko.position.copy(tekoDiMeja);teko.userData.dinamis=true;g.add(teko);
    silinder(.16,.25,0,0,0,'#454c42',teko);
    silinder(.13,.035,0,.133,0,'#545b50',teko);
    silinder(.034,.04,0,.167,0,'#777b6b',teko);
    pipa([[.13,-.06,0],[.23,-.048,0],[.27,.08,0],[.37,.12,0]],.024,'#777b6b',teko);
    pipa([[-.12,.09,-.05],[-.219,.052,-.082],[-.219,-.13,-.082],[-.125,-.09,-.05]],.023,'#454c42',teko);
    kotak(.3,.05,.15,-2.7,1.01,5.6,'#765e44',g);silinder(.1,.34,-2.7,1.2,5.6,'#765e44',g);
    for(let i=0;i<3;i++){
      const m=bola(.028,xSeduh,1.62+i*.068,5.46,'#c6c5b1',g);m.userData.dinamis=true;m.visible=false;uap.push(m);
    }
  });
  // Dua permukaan tetap memberi tempat aman untuk meletakkan satu cangkir yang sama.
  kotak(.25,.06,.24,.33,.94,5.24,kayu,akar,true);
  silinder(.022,.82,.33,.49,5.24,gelap);silinder(.082,.045,.33,.1,5.24,gelap);
  cangkir=new Group();cangkir.position.copy(cangkirDiKonter);cangkir.userData.dinamis=true;akar.add(cangkir);
  benda(new CylinderGeometry(.075,.062,.12,20),'#f2ede0',0,0,0,cangkir);
  silinder(.062,.012,0,.058,0,'#634330',cangkir);
  benda(new TorusGeometry(.068,.009,8,20),'#f2ede0',0,.065,0,cangkir).rotation.x=Math.PI/2;
  benda(new TorusGeometry(.037,.009,6,16),'#f2ede0',.083,0,0,cangkir);
  air=silinder(.009,1,0,0,0,'#a7c1cf');air.userData.dinamis=true;air.visible=false;
  const peganganTeko=new Vector3(-.219,-.13,-.082),ujungTeko=new Vector3(.37,.12,0),peganganCangkir=new Vector3(.109,0,0);
  const tanganKopi=new Vector3(),targetKopi=new Vector3(),bendaDunia=new Vector3(),titikA=new Vector3(),titikB=new Vector3();
  const sumberCangkir=new Vector3(),lokalCangkir=new Vector3(),gravitasi=new Vector3(0,1,0);
  let teguk=0;
  function gerakkanKopi(t,dt,r,karakter,ringan){
    const aksi=r.kopi,gerak=gerakTeko(aksi);
    teko.position.lerpVectors(tekoDiMeja,tekoDiAtas,gerak.angkat);
    teko.rotation.z=-.29*gerak.miring;
    if(gerak.tangan>0){
      targetKopi.copy(peganganTeko);teko.localToWorld(targetKopi);
      karakter.jangkauTangan(1,targetKopi,gerak.tangan,tanganKopi);
      if(gerak.angkat>0){
        bendaDunia.copy(tanganKopi).sub(targetKopi);
        teko.getWorldPosition(targetKopi).addScaledVector(bendaDunia,Math.min(1,gerak.angkat*9));
        teko.position.copy(teko.parent.worldToLocal(targetKopi));
      }
    }
    air.visible=gerak.tuang;
    if(air.visible){
      teko.localToWorld(titikA.copy(ujungTeko));V60.localToWorld(titikB.set(0,.106,0));
      akar.worldToLocal(titikA);akar.worldToLocal(titikB);
      bendaDunia.subVectors(titikA,titikB);
      air.position.copy(titikA).add(titikB).multiplyScalar(.5);
      air.scale.y=bendaDunia.length();air.quaternion.setFromUnitVectors(gravitasi,bendaDunia.normalize());
    }
    const naik=aksi.minum?(ringan?.4:gerakTeguk(aksi.waktu)):0;
    teguk=redam(teguk,naik,9,ringan?1:dt);
    const lokasi=aksi.tahap==='taruh-cangkir'?r.tujuan:aksi.cangkirDi;
    sumberCangkir.copy(lokasi==='terasKopi'?cangkirDiTeras:cangkirDiKonter);
    cangkir.position.copy(sumberCangkir);cangkir.rotation.set(0,Math.PI,0);
    const meraih=aksi.tahap==='ambil-cangkir'?Math.min(1,aksi.waktu/.48):aksi.tahap==='taruh-cangkir'?Math.min(1,(1.25-aksi.waktu)/.44):0;
    if(aksi.cangkirTangan>0||meraih>0){
      cangkir.localToWorld(targetKopi.copy(peganganCangkir));
      karakter.titikCangkir(teguk,bendaDunia);
      targetKopi.lerp(bendaDunia,aksi.cangkirTangan);
      karakter.jangkauTangan(1,targetKopi,Math.max(aksi.cangkirTangan>0?1:0,meraih),tanganKopi);
      if(aksi.cangkirTangan>0){
        cangkir.rotation.x=-.48*teguk*aksi.cangkirTangan;
        cangkir.rotation.y=Math.PI+(sudutDekat(Math.PI,karakter.akar.rotation.y)-Math.PI)*aksi.cangkirTangan;
        lokalCangkir.copy(peganganCangkir).applyQuaternion(cangkir.quaternion);
        cangkir.position.copy(akar.worldToLocal(tanganKopi)).sub(lokalCangkir);
      }
    }
    uap.forEach((m,i)=>{m.visible=gerak.tuang||aksi.tahap==='tunggu-kopi';m.position.y=1.62+i*.068+(ringan?0:(t*.12+i*.07)%.14);});
  }
  const asalPenyiram=new Vector3(.94,.84,2.59),peganganPenyiram=new Vector3(-.105,.194,0);
  const ujungPenyiram=new Vector3(.352,.17,0);
  let penyiram;
  grup('kebiasaan',g=>{
    kotak(.06,.61,.06,1.09,.47,2.59,gelap,g).userData.bukanHalangan=true;
    kotak(.27,.05,.30,.96,.76,2.59,kayu,g).userData.bukanHalangan=true;
    penyiram=new Group();g.add(penyiram);penyiram.position.copy(asalPenyiram);penyiram.userData.dinamis=true;
    const warna='#4c8a75';
    const kepalaPenyiram=benda(new CylinderGeometry(.057,.035,.061,14),warna,.317,.15,0,penyiram);
    kepalaPenyiram.rotation.z=-1;
    for(const mesh of [
      kepalaPenyiram,
      benda(new CylinderGeometry(.123,.14,.15,16),warna,0,0,0,penyiram),
      benda(new TorusGeometry(.088,.016,8,18),warna,-.119,.113,0,penyiram),
      pipa([[.08,.006,0],[.20,.065,0],[.31,.154,0]],.029,warna,penyiram),
      benda(new CylinderGeometry(.052,.052,.004,14),'#303c38',0,.077,0,penyiram)
    ])mesh.userData.bukanHalangan=true;
  });
  const titikAir=Array.from({length:10},()=>{
    const m=bola(.023,0,0,0,'#78b5d4');m.userData.dinamis=true;
    m.castShadow=false;m.visible=false;return m;
  });
  for(const [x,z] of [[-5.28,5.42],[5.1,5.9],[-5.1,-.1],[5.2,-3.8]])tanaman(x,z,true);
  for(const [x,z]of[[1,3.2],[4.5,.7],[-5,4.5]]){kotak(.12,.45,.12,x,.28,z,gelap);kotak(.13,.08,.13,x,.51,z,'#f5d8a0');}
  // Tepi rumah rimbun: semak berlapis di tepi depan dan samping (konsep), tanpa menutup batu pijak.
  const hijau=['#5f7f45','#6f8c4a','#527240','#7f9a52'];
  function semak(x,z,r=.26){for(let i=0;i<4;i++){const a=i*1.7+x;bola(1,x+Math.cos(a)*r*.7,.2+(i%2)*.09,z+Math.sin(a)*r*.7,hijau[(i+Math.round(z*3))%4]).scale.set(r,r*.8,r);}} // bola(1) = geometri ringan (7x5 segmen) yang dibagi bersama; ukuran lewat skala
  for(let x=-5.45;x<=-1.25;x+=.42)semak(x,6.52,.26);
  for(let z=4.7;z<=6.45;z+=.44)semak(-5.45,z,.26);
  for(let x=1.0;x<=5.5;x+=.7)semak(x,6.78,.22);
  for(let z=4.65;z<=6.3;z+=.5)semak(5.6,z,.22);
  for(const [x,z] of [[-1.9,4.75],[-3.8,4.7],[-2.6,6.0]])tanaman(x,z);
  let hidup=true;
  const pusatBuku=new Vector3(),peganganBuku=new Vector3(),targetBuku=new Vector3(),tanganBuku=new Vector3();
  let bukaanBuku=0;
  const targetKegiatan=new Vector3(),tanganKegiatan=new Vector3(),aliran=new Vector3();
  const menyalaMusik=material('#a9d485');
  const perangkat=Object.entries(kontrolMusik);
  let jangkauMeja=0;
  function gerakkanMeja(dt,r,karakter,ringan){
    jangkauMeja=redam(jangkauMeja,Number(r.kerja.aktif),7,ringan?1:dt);
    layarKerja.visible=r.kerja.duduk>.4;
    if(!layarKerja.visible&&jangkauMeja<.01)return;
    const w=ringan?0:r.kerja.waktu,aksi=gerakMeja(w);
    mouseKerja.position.x=-.56+Math.sin(w*4)*.026*aksi.mouse;
    mouseKerja.position.z=-.598+Math.sin(w*2.6)*.021*aksi.mouse;
    kursor.position.set(aksi.mouse>0?.10+Math.sin(w*4)*.15:.14,
      aksi.mouse>0?1.23+Math.sin(w*2.6)*.065:1.146,.104);
    kursor.visible=ringan||aksi.mouse>0||w%1<.56;
    for(let i=0;i<2;i++){
      const ketuk=ringan?0:aksi.ketik*(.5+.5*Math.sin(w*16+i*2.4));
      targetKegiatan.set(i?-.268:.268,1.047+.041*ketuk,-.545+ketuk*.015);
      if(i)targetKegiatan.lerp(tanganKegiatan.set(mouseKerja.position.x,1.061-.02*aksi.klik,mouseKerja.position.z),aksi.mouse);
      mejaKerja.localToWorld(targetKegiatan);
      karakter.jangkauTangan(i,targetKegiatan,jangkauMeja,tanganKegiatan);
    }
  }
  function gerakkanMusik(dt,r,karakter,ringan){
    for(const [k,{tombol,lampu,y,padam}] of perangkat){
      const putar=k===r.musik.putar,tekan=k===r.tujuan?r.musik.setel:0;
      tombol.position.y=y-.015*tekan;
      lampu.material=putar?menyalaMusik:padam;
      if(tekan>0){
        tombol.localToWorld(targetKegiatan.set(0,.056,0));
        karakter.jangkauTangan(1,targetKegiatan,tekan,tanganKegiatan);
      }
    }
    const vinyl=r.musik.putar==='vinyl';
    lenganVinyl.rotation.y=redam(lenganVinyl.rotation.y,vinyl?-1.04:0,6,ringan?1:dt);
    lenganVinyl.rotation.x=-.18*Math.sin(Math.min(1,Math.abs(lenganVinyl.rotation.y)/1.04)*Math.PI);
    if(vinyl&&!ringan)piringan.rotation.y+=dt*3.49;
    if(r.musik.putar==='kaset'&&!ringan)roda.forEach(r=>r.rotation.z-=dt*3);
  }
  function gerakkanTaman(t,r,karakter,ringan){
    const aksi=r.taman;
    penyiram.position.copy(asalPenyiram);penyiram.rotation.z=0;
    if(aksi?.tangan>0){
      penyiram.position.x+=(.09+.09*aksi.tuang)*aksi.pegang;
      penyiram.position.y+=(.26-.05*aksi.tuang)*aksi.pegang;
      penyiram.position.z+=(-.23+.42*aksi.kedua)*aksi.pegang;
      penyiram.rotation.z=-.57*aksi.tuang;
      penyiram.localToWorld(targetKegiatan.copy(peganganPenyiram));
      karakter.jangkauTangan(0,targetKegiatan,aksi.tangan,tanganKegiatan);
      if(aksi.pegang>0){
        tanganKegiatan.sub(targetKegiatan);
        penyiram.getWorldPosition(targetKegiatan).addScaledVector(tanganKegiatan,Math.min(1,aksi.pegang*8));
        penyiram.position.copy(akar.worldToLocal(targetKegiatan));
      }
    }
    if(aksi?.air&&!ringan)akar.worldToLocal(penyiram.localToWorld(aliran.copy(ujungPenyiram)));
    titikAir.forEach((m,i)=>{
      m.visible=!!aksi?.air&&!ringan;
      if(!m.visible)return;
      const umur=(t*2.2+i*.1)%1,sebar=(i%3-1)*umur;
      m.position.set(aliran.x+umur*(.39+sebar*.10),aliran.y-(aliran.y-.22)*umur*umur,aliran.z+.14*sebar);
      m.scale.set(.56,1+umur*1.9,.56);
    });
  }
  function redupkan(panel,opasitas,dt,ringan){
    for(const {material} of panel){
      const nilai=ringan?opasitas:opasitas+(material.opacity-opasitas)*Math.exp(-dt*10);
      material.opacity=Math.abs(opasitas-nilai)<.01?opasitas:nilai;
      const transparan=material.opacity<1;
      if(material.transparent!==transparan){
        material.transparent=transparan;material.depthWrite=!transparan;material.needsUpdate=true;
      }
    }
  }
  function gerakkanBuku(dt,r,karakter,ringan){
    const aksi=r.baca;
    bukaanBuku=redam(bukaanBuku,Number(aksi.terbuka),7,ringan?1:dt);
    const putar=aksi.terbuka&&!ringan?Math.max(0,Math.min(1,((aksi.waktu+2)%7-5.9)/.8)):0;
    sampulBuku.rotation.z=Math.PI*bukaanBuku;
    halamanBuku.rotation.z=Math.PI*bukaanBuku*putar;
    karakter.titikBuku(bukaanBuku,pusatBuku);buku.parent.worldToLocal(pusatBuku);
    buku.position.lerpVectors(posisiBukuDiRak,pusatBuku,aksi.pegang);
    buku.rotation.set(Math.PI/2*(1-aksi.pegang)+.2*bukaanBuku,karakter.akar.rotation.y*aksi.pegang,0);
    if(aksi.raih>0||aksi.pegang>0){
      peganganBuku.set(.11-.24*bukaanBuku,0,.07);
      buku.localToWorld(targetBuku.copy(peganganBuku));
      karakter.jangkauTangan(0,targetBuku,aksi.pegang>0?1:aksi.raih,tanganBuku);
      if(aksi.pegang>0){
        peganganBuku.applyQuaternion(buku.quaternion);
        targetBuku.copy(tanganBuku);
        buku.position.lerp(buku.parent.worldToLocal(targetBuku).sub(peganganBuku),aksi.pegang);
      }
    }
    if(bukaanBuku>.02){
      targetBuku.set(putar>0&&putar<1?.138*Math.cos(putar*Math.PI):.14,.138*Math.sin(putar*Math.PI),.065);
      buku.localToWorld(targetBuku);
      karakter.jangkauTangan(1,targetBuku,bukaanBuku,tanganBuku);
    }
  }
  return {
    poster(url){const id=++serial;muat.load(url,t=>{if(!hidup||id!==serial){t.dispose();return;}t.colorSpace=SRGBColorSpace;tekstur?.dispose();tekstur=t;matPoster.map=t;matPoster.needsUpdate=true;h.gambar?.();},undefined,()=>{if(hidup&&id===serial){tekstur?.dispose();tekstur=null;matPoster.map=null;matPoster.needsUpdate=true;h.gambar?.();}});},
    suasana(malam,gelapMode){lantai.color.set(gelapMode?'#bda58a':'#e5c19a');tembok.color.set(gelapMode?'#c9c3b9':'#fff9ee');pijar.emissiveIntensity=malam?.62:.22;lampu.forEach(sumber=>sumber.intensity=malam?4:1.8);},
    animasi(t,dt,r,bergerak,ringan,karakter){const sampai=!bergerak,kunci=r.pose;
      redupkan(kanopi,kunci==='kopi'&&sampai?.15:1,dt,ringan);
      redupkan(kusenBaca,r.baca.terbuka?.24:1,dt,ringan);
      gerakkanMusik(dt,r,karakter,ringan);
      gerakkanTaman(t,r,karakter,ringan);
      gerakkanKopi(t,dt,r,karakter,ringan);
      gerakkanBuku(dt,r,karakter,ringan);
      gerakkanMeja(dt,r,karakter,ringan);
    },
    hapus(){hidup=false;++serial;tekstur?.dispose();matPoster.dispose();verre.dispose();[...kanopi,...kusenBaca].forEach(panel=>panel.material.dispose());bahan.hapus();},
  };
}
