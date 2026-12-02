// Uji mesin jalan Rumah (Putaran 81 PR B): rute menghindari penghalang dengan lebar badan, pintu = celah, tempat duduk di dalam benda.
import assert from 'node:assert/strict';
import {bangunPeta,rute,garisBebas} from '../../ui/rumah-jalur.mjs';

const BATAS=[-5,-5,5,5],R=.26;
// Tembok y=0 dengan celah pintu x -.4..+.4 (lebar .8, setelah badan .28 tersisa).
const tembok=[[-5,-.1,-.4,.1],[.4,-.1,5,.1]];
const peta=bangunPeta(tembok,{batas:BATAS,radius:R});

// 1. Medan terbuka: lurus, tanpa belokan sia-sia.
const terbuka=bangunPeta([],{batas:BATAS,radius:R});
let r=rute(terbuka,[-3,-3],[3,3]);
assert.equal(r.titik.length,2,'medan terbuka: garis lurus');
assert.ok(!r.lompatAwal&&!r.lompatAkhir&&!r.tidakAda);

// 2. Lewat celah pintu, tidak menembus tembok.
r=rute(peta,[-3,-3],[-3,3]);
assert.ok(!r.tidakAda,'rute lewat celah pintu ada');
for(let i=0;i<r.titik.length-1;i++)assert.ok(garisBebas(peta,r.titik[i],r.titik[i+1]),'ruas '+i+' tidak menembus tembok');
assert.ok(r.titik.some(([x,z])=>Math.abs(x)<.45&&Math.abs(z)<.6),'melewati celah');

// 3. Tempat duduk di dalam benda: mendekat lewat titik bebas lalu melangkah masuk.
const sofa=[[2,2,3.2,3.4]];
const petaSofa=bangunPeta(sofa,{batas:BATAS,radius:R});
r=rute(petaSofa,[-3,-3],[2.6,2.7]);
assert.ok(r.lompatAkhir&&!r.tidakAda,'duduk: langkah akhir masuk ke benda');
const sebelum=r.titik.at(-2);assert.ok(garisBebas(petaSofa,r.titik.at(-3)||r.titik[0],sebelum),'sampai titik dekat tanpa menembus');
assert.ok(Math.hypot(sebelum[0]-2.6,sebelum[1]-2.7)<1.5,'titik dekat berada di sekitar tempat duduk');

// 4. Berangkat dari dalam benda (bangun dari kursi): keluar lewat titik bebas terdekat.
r=rute(petaSofa,[2.6,2.7],[-3,-3]);
assert.ok(r.lompatAwal&&!r.tidakAda,'berdiri dari benda: langkah awal keluar');
for(let i=1;i<r.titik.length-1;i++)assert.ok(garisBebas(petaSofa,r.titik[i],r.titik[i+1]),'ruas keluar '+i+' bebas');

// 5. Tujuan terkurung: tidak ada rute, jatuh ke garis langsung dan ditandai.
const kurung=bangunPeta([[-1,-1,1,-.7],[-1,.7,1,1],[-1,-1,-.7,1],[.7,-1,1,1]],{batas:BATAS,radius:R});
r=rute(kurung,[-3,-3],[0,0]);
assert.ok(r.tidakAda&&r.titik.length===1,'rute terkurung tidak memberikan langkah lurus');

const kursi=bangunPeta([[-.25,-.25,.25,.25],[-.25,.25,.25,.36]],{batas:[-2,-2,2,2],radius:.3});
assert.ok(rute(kursi,[0,1.25],[0,0],[0,.85]).tidakAda,'akses dari belakang melintasi sandaran');
const dariSamping=rute(kursi,[0,1.25],[0,0],[-.65,0]);
assert.ok(dariSamping.lompatAkhir&&!dariSamping.tidakAda,'dudukan dapat dicapai dari samping');
const keluar=rute(kursi,[0,0],[0,1.25],null,[-.65,0]);
assert.deepEqual(keluar.titik[1],dariSamping.titik.at(-2),'berdiri memakai sisi aman yang sama');

// 6. Sifat acak: banyak pasangan di ruang berpenghalang, semua ruas bebas.
let seed=11;const acak=()=>(seed=(seed*1664525+1013904223)>>>0)/4294967296;
const kotakAcak=Array.from({length:14},()=>{const x=acak()*8-4,z=acak()*8-4;return [x,z,x+.4+acak()*1.4,z+.4+acak()*1.4];});
const petaAcak=bangunPeta(kotakAcak,{batas:BATAS,radius:R});
let uji=0;
for(let i=0;i<300;i++){const a=[acak()*9-4.5,acak()*9-4.5],b=[acak()*9-4.5,acak()*9-4.5];
  const rr=rute(petaAcak,a,b);if(rr.tidakAda)continue;uji++;
  for(let k=(rr.lompatAwal?1:0);k<rr.titik.length-1-(rr.lompatAkhir?1:0);k++)assert.ok(garisBebas(petaAcak,rr.titik[k],rr.titik[k+1]),'sifat acak: ruas tidak boleh menembus ('+i+')');}
assert.ok(uji>150,'cukup banyak pasangan teruji: '+uji);
// 7. Titik pendekatan duduk tidak boleh jatuh di kantong tertutup di dekat benda (harus di area utama yang tersambung).
const cincin=[[3.25,1.9,3.35,3.5],[4.75,1.9,4.85,3.5],[3.25,1.9,4.85,2.0],[3.25,3.4,4.85,3.5]]; // ruang tertutup 1,4 m di sisi timur kursi
const petaKantong=bangunPeta([[2,2,3.0,3.4],...cincin],{batas:BATAS,radius:R});
r=rute(petaKantong,[-3,-3],[2.9,2.7]);
assert.ok(!r.tidakAda&&r.lompatAkhir,'duduk di sisi kantong tertutup tetap terjangkau');
assert.ok(r.titik.at(-2)[0]<2.0||r.titik.at(-2)[1]<1.7||r.titik.at(-2)[1]>3.7,'titik pendekatan berada di luar kantong tertutup');
// 8. Sisi masuk tempat duduk: titik pendekatan dipilih dekat `sisi` (mis. depan sofa), bukan sisi terdekat dari titik duduk.
const petaSisi=bangunPeta([[2,2,3.2,3.4]],{batas:BATAS,radius:R});
r=rute(petaSisi,[-3,-3],[2.6,2.7],[2.6,3.9]);
assert.ok(r.lompatAkhir&&!r.tidakAda,'duduk lewat sisi yang ditentukan');
assert.ok(Math.hypot(r.titik.at(-2)[0]-2.6,r.titik.at(-2)[1]-3.9)<.5,'titik pendekatan di sekitar sisi depan');
assert.ok(r.titik.at(-2)[1]>3.4,'masuk dari sisi depan (z besar), bukan dari belakang');
console.log('SEMUA OK: mesin jalan Rumah (lurus, celah pintu, duduk, berdiri, terkurung, 300 pasangan acak).');
