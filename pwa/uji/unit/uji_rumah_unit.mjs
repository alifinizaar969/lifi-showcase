import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {GerakLifi,sudutDekat} from '../../ui/rumah-gerak.mjs';
import {pilihAktivitas} from '../../ui/rumah-jadwal.mjs';
// Klasifikasi server (/api/rumah-tamu): impor .js butuh --experimental-detect-module
// (semua.py memakainya; Node 24 juga mendeteksi otomatis). Lihat doc 06.
import {pilihBlok} from '../../src/rumah_tamu.js';
import {RutinitasLifi} from '../../ui/rumah-rutinitas.mjs';
import {DURASI_CANGKIR,DURASI_SEDUH,DURASI_TARUH_TEKO,gerakTeko,lebihDekatKopi} from '../../ui/rumah-kopi.mjs';
import {DURASI_SETEL,SAAT_MUSIK_MULAI,DURASI_SIRAM,DURASI_TARUH_PENYIRAM,gerakSiram,gerakMeja} from '../../ui/rumah-aktivitas.mjs';
function simulasi(fps){const g=new GerakLifi();g.menuju([[3,-2.2]]);for(let i=0;i<fps*5;i++)g.maju(1/fps,Math.PI);return g;}
const a=simulasi(30),b=simulasi(60),c=simulasi(120);
assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.035,'30/60fps tidak boleh mengubah jarak tempuh');
assert.ok(Math.hypot(b.x-c.x,b.z-c.z)<.035,'60/120fps tidak boleh mengubah jarak tempuh');
const g=new GerakLifi();g.menuju([[0,1]]);g.maju(1/60);assert.ok(g.cepat>0&&g.cepat<.3,'mulai dengan akselerasi');
for(let i=0;i<600;i++)g.maju(1/60);assert.ok(Math.abs(g.z-1)<.05&&g.cepat<.01,'sampai dan berhenti');
assert.ok(Math.abs(sudutDekat(3.13,-3.13)-3.13)<.03,'belok melalui sudut terpendek');
const ctx={window:{}};runInNewContext(readFileSync(new URL('../../public/rumah-poster.js',import.meta.url),'utf8'),ctx);
let s=null;const storage={getItem:()=>s,setItem:(k,v)=>s=v},rotasi=ctx.window.posterRumah;
const urutan=Array.from({length:40},()=>rotasi.berikut(storage,()=>.37));
for(let i=0;i<40;i+=4)assert.equal(new Set(urutan.slice(i,i+4)).size,4,'semua poster mendapat giliran');
for(let i=1;i<40;i++)assert.notEqual(urutan[i],urutan[i-1],'tidak ada pengulangan langsung');
const ctx2={window:{}};runInNewContext(readFileSync(new URL('../../public/rumah-poster.js',import.meta.url),'utf8'),ctx2);
assert.notEqual(ctx2.window.posterRumah.berikut(storage,()=>.37),urutan.at(-1),'berlanjut setelah reload');
const rusak={getItem:()=>'{rusak',setItem:()=>{throw Error('blocked');}};
const x=rotasi.berikut(rusak),y=rotasi.berikut(rusak);assert.notEqual(x,y,'penyimpanan gagal tetap aman');
console.log('SEMUA OK: gerak lintas FPS, akselerasi/rem, belok/pintu, rotasi poster/persistensi/storage gagal.');
// Mesin fase dengan jadwal yang diatur (tanpa jam nyata).
const urut=['kopi','kebiasaan','buku','vinyl','sofa','meja'];let n=0;
const jadwal=()=>({tujuan:urut[n++%urut.length],durasi:20,label:'uji'});
const rutin=new RutinitasLifi(jadwal),fase=new Set(),tujuan=new Set();
for(let i=0;i<3000;i++){const r=rutin.maju(.1,true);fase.add(r.fase);tujuan.add(r.tujuan);}
for(const f of ['sapa','jalan','duduk','kegiatan','bereskan','berdiri'])assert.ok(fase.has(f),'rutinitas mandiri '+f);
for(const t of urut)assert.ok(tujuan.has(t),'aktivitas dikunjungi: '+t);
const interupsi=new RutinitasLifi(()=>({tujuan:'meja',durasi:20,label:'uji'}));while(interupsi.fase!=='kegiatan')interupsi.maju(.1,true);
interupsi.maju(4,true);interupsi.perintah('lifi');assert.equal(interupsi.fase,'menoleh');
for(let i=0;i<50&&interupsi.fase!=='jalan-manual';i++)interupsi.maju(.1,true);
assert.equal(interupsi.tujuan,'lifi');assert.equal(interupsi.fase,'jalan-manual');
interupsi.maju(.1,true);assert.equal(interupsi.fase,'manual');
for(let i=0;i<220&&interupsi.fase!=='kegiatan';i++)interupsi.maju(.1,true);
assert.equal(interupsi.fase,'kegiatan','kembali ke jadwal setelah interaksi');
const diam=JSON.stringify(interupsi);interupsi.maju(0,false);assert.equal(JSON.stringify(interupsi),diam,'pause tidak memajukan jam');
// Tidur berkelanjutan: tujuan sama berturut-turut tidak membuat Li-Fi bangun.
const tidur=new RutinitasLifi(()=>({tujuan:'kamar',durasi:5,label:'tidur'}));let bangun=false;
for(let i=0;i<600;i++){const r=tidur.maju(.1,true);if(r.fase==='bereskan'||r.fase==='berdiri')bangun=true;}
assert.ok(!bangun&&tidur.fase==='kegiatan','tidur tidak terputus bila jadwal tetap kamar');
tidur.perintah('sofa');
assert.equal(tidur.lihat().label,'Bangun, lalu menuju sofa');
assert.equal(tidur.lihat().tidur,1);
assert.ok(tidur.maju(.08,false,.4).tidur<1,'bangun langsung mengikuti waktu nyata');
assert.equal(tidur.maju(.08,false,.5).label,'Menuju sofa');
assert.equal(tidur.maju(.08,true).label,'Sedang duduk');
assert.equal(tidur.maju(1.2,true).label,'Duduk di sofa');
assert.equal(tidur.lihat().dudukSofa,1);
const kamar=new RutinitasLifi();
kamar.perintah('kamar');kamar.maju(.1,true);
assert.equal(kamar.lihat().tidur,0,'mengetuk kamar hanya mendekati ranjang');
kamar.perintah('istirahat');
assert.equal(kamar.fase,'berbaring');
assert.equal(kamar.maju(1.55,true).tidur,1,'Istirahat berbaring setelah berada di kamar');
const baca=new RutinitasLifi();
baca.perintah('buku');assert.equal(baca.lihat().tujuan,'rakBuku');
baca.maju(.1,true);assert.equal(baca.fase,'ambil-buku');
baca.maju(.9,true);assert.ok(baca.lihat().baca.pegang>0);
baca.maju(.65,true);assert.equal(baca.lihat().tujuan,'buku');
baca.maju(.1,true);assert.equal(baca.fase,'duduk');
baca.maju(1.2,true);assert.equal(baca.fase,'manual');
assert.equal(baca.lihat().baca.terbuka,true);
baca.perintah('vinyl');assert.equal(baca.fase,'bereskan','bangkit terlebih dahulu saat berpindah dari pilihan manual');
baca.maju(1,true);baca.maju(1.1,true);
assert.equal(baca.fase,'kembali-buku');
baca.maju(.1,true);assert.equal(baca.fase,'taruh-buku');
baca.maju(1.5,true);assert.equal(baca.tujuan,'vinyl');
assert.equal(baca.lihat().baca.pegang,0);
const selaBaca=new RutinitasLifi();
selaBaca.perintah('buku');selaBaca.maju(.1,true);selaBaca.maju(.9,true);
selaBaca.perintah('sofa');assert.equal(selaBaca.fase,'taruh-buku');
assert.ok(selaBaca.lihat().baca.pegang>0);
selaBaca.maju(1.5,true);assert.equal(selaBaca.tujuan,'sofa');

const bacaMandiri=new RutinitasLifi(terakhir=>terakhir==='buku'?
  {tujuan:'meja',durasi:30,label:'Bekerja'}:{tujuan:'buku',durasi:10,label:'Membaca'});
bacaMandiri.maju(2,true);bacaMandiri.maju(.1,true);bacaMandiri.maju(1.5,true);
bacaMandiri.maju(.1,true);bacaMandiri.maju(1.2,true);
assert.equal(bacaMandiri.lihat().baca.terbuka,true);
bacaMandiri.maju(10,true);bacaMandiri.maju(1,true);bacaMandiri.maju(1.1,true);
assert.equal(bacaMandiri.fase,'kembali-buku');
bacaMandiri.maju(.1,true);bacaMandiri.maju(1.5,true);
assert.equal(bacaMandiri.tujuan,'meja','buku dikembalikan sebelum menjalankan kegiatan mandiri berikutnya');

const kopi=new RutinitasLifi();
kopi.perintah('kopi');kopi.maju(.1,true);assert.equal(kopi.fase,'seduh');
assert.equal(kopi.lihat().kopi.tahap,'raih-teko');
assert.equal(kopi.maju(2.75,true).kopi.tahap,'tuang');
assert.ok(gerakTeko(kopi.lihat().kopi).tuang);
kopi.maju(DURASI_SEDUH,true);assert.equal(kopi.fase,'ambil-cangkir');
assert.equal(kopi.lihat().kopi.cangkirDi,'kopi');
kopi.maju(DURASI_CANGKIR,true);assert.equal(kopi.tujuan,'terasKopi');
assert.equal(kopi.lihat().kopi.cangkirDi,'tangan');
kopi.maju(.1,true);assert.equal(kopi.fase,'manual');
assert.equal(kopi.lihat().kopi.minum,true);
kopi.perintah('sofa',false,'terasKopi');assert.equal(kopi.fase,'taruh-cangkir');
kopi.maju(DURASI_CANGKIR,true);assert.equal(kopi.tujuan,'sofa');
assert.equal(kopi.lihat().kopi.cangkirDi,'terasKopi');
kopi.perintah('kopi');assert.equal(kopi.fase,'jalan-ambil-cangkir');
kopi.maju(.1,true);kopi.maju(DURASI_CANGKIR,true);assert.equal(kopi.fase,'antar-cangkir');
kopi.maju(.1,true);kopi.maju(DURASI_CANGKIR,true);assert.equal(kopi.fase,'seduh','cangkir kembali ke konter sebelum siklus berikutnya');
kopi.maju(2.75,true);kopi.perintah('sofa');
assert.equal(kopi.fase,'taruh-teko');
assert.ok(gerakTeko(kopi.lihat().kopi).angkat>0,'tetap pegang teko pada awal interupsi');
assert.equal(gerakTeko(kopi.lihat().kopi).tuang,false,'hentikan aliran air ketika mengembalikan teko');
kopi.maju(DURASI_TARUH_TEKO,true);assert.equal(kopi.tujuan,'sofa');
assert.equal(gerakTeko(kopi.lihat().kopi).angkat,0);

const kopiBerjalan=new RutinitasLifi();
kopiBerjalan.perintah('kopi');kopiBerjalan.maju(.1,true);kopiBerjalan.maju(DURASI_SEDUH,true);kopiBerjalan.maju(DURASI_CANGKIR,true);
kopiBerjalan.perintah('sofa',false,lebihDekatKopi([1.5,5],[1.68,5.07],[-.2,5.08]));
assert.equal(kopiBerjalan.tujuan,'kopi');
assert.equal(kopiBerjalan.fase,'antar-cangkir');
kopiBerjalan.maju(.1,true);kopiBerjalan.maju(DURASI_CANGKIR,true);
assert.equal(kopiBerjalan.tujuan,'sofa');
assert.equal(kopiBerjalan.lihat().kopi.cangkirDi,'kopi');

const musik=new RutinitasLifi(()=>({tujuan:'vinyl',durasi:10,label:'Musik'}));
musik.maju(2,true);musik.maju(.1,true);assert.equal(musik.fase,'setel-musik','kontrol vinyl dijangkau sambil berdiri');
assert.equal(musik.lihat().musik.putar,'');
assert.equal(musik.maju(SAAT_MUSIK_MULAI,true).musik.putar,'vinyl');
assert.equal(musik.maju(DURASI_SETEL,true).tujuan,'sofa','setelah vinyl dinyalakan menuju sofa');
musik.maju(.1,true);musik.maju(1.2,true);
assert.equal(musik.lihat().musik.putar,'vinyl');
assert.equal(musik.lihat().label,'Mendengarkan vinyl di sofa');
musik.perintah('meja');musik.maju(1,true);musik.maju(1.1,true);
assert.equal(musik.lihat().musik.putar,'');

const kaset=new RutinitasLifi();
kaset.perintah('kaset');kaset.maju(.1,true);kaset.maju(DURASI_SETEL,true);
assert.equal(kaset.fase,'manual');assert.equal(kaset.lihat().musik.putar,'kaset');

const taman=new RutinitasLifi();
taman.perintah('kebiasaan');taman.maju(.1,true);
const siram=taman.maju(2.55,true).taman;
assert.ok(siram.air&&siram.pegang===1);
taman.perintah('vinyl');
assert.equal(taman.fase,'taruh-penyiram');
assert.equal(taman.lihat().taman.pegang,siram.pegang);
assert.equal(taman.lihat().taman.air,false);
taman.perintah('sofa');
assert.equal(taman.maju(DURASI_TARUH_PENYIRAM,true).tujuan,'sofa');
assert.equal(taman.lihat().taman,null);
for(const waktu of [.3,1,2.55,5.3,6.8,7.75]){
  const normal=gerakSiram(waktu),kembali=gerakSiram(waktu,0);
  assert.deepEqual(kembali,{...normal,air:false},'interupsi melanjutkan posisi penyiram dan tangan');
}

const tamanMandiri=new RutinitasLifi(terakhir=>({tujuan:terakhir==='kebiasaan'?'meja':'kebiasaan',durasi:30}));
tamanMandiri.maju(2,true);tamanMandiri.maju(.1,true);
assert.ok(tamanMandiri.maju(5.2,true).taman.kedua===1&&tamanMandiri.lihat().taman.air);
assert.equal(tamanMandiri.maju(DURASI_SIRAM,true).tujuan,'meja');
const agenda=[{tujuan:'meja',durasi:60,batas:400,label:'Bekerja di meja'},
  {tujuan:'meja',durasi:60,label:'Sesi kerja: Uji'},{tujuan:'sofa',durasi:60,label:'Istirahat'}];
const kerja=new RutinitasLifi(()=>agenda.shift());
kerja.maju(2,true,.1,100);kerja.maju(.1,true,.1,100);kerja.maju(1.2,true,.1,100);
const sesiBaru=kerja.maju(.08,true,.2,400);
assert.equal(sesiBaru.label,'Sesi kerja: Uji','batas sesi mengganti label tanpa bangkit');
assert.deepEqual(sesiBaru.kerja,{duduk:1,aktif:true,waktu:.08});
assert.equal(kerja.maju(.08,true,60,401).fase,'bereskan','durasi kegiatan mengikuti waktu nyata, meski langkah animasi dibatasi');

const meja=new RutinitasLifi();
meja.perintah('meja');meja.maju(.1,true);
assert.deepEqual(meja.maju(.6,true).kerja,{duduk:.5,aktif:false,waktu:0});
meja.maju(.6,true);
assert.deepEqual(meja.maju(5,true).kerja,{duduk:1,aktif:true,waktu:5});
assert.equal(gerakMeja(5).mouse,1);
assert.equal(gerakMeja(1).ketik,1);
assert.equal(gerakMeja(8).ketik,0);
assert.deepEqual(gerakMeja(10),gerakMeja(0));
meja.perintah('lifi');
assert.equal(meja.lihat().label,'Menanggapi Anda');
assert.deepEqual(meja.lihat().kerja,{duduk:1,aktif:false,waktu:5});
meja.maju(1.4,true);meja.maju(1,true);
assert.equal(meja.maju(.55,true).kerja.duduk,.5);
assert.equal(meja.maju(.55,true).tujuan,'lifi');
console.log('SEMUA OK: mesin fase aktivitas, interupsi dan kembali ke jadwal, tidur berkelanjutan.');

// Penjadwal: label tidak pernah memakai nama sesi (mode tamu maupun pemilik).
const siang=Date.parse('2026-11-26T10:00:00+07:00'),M=60000;
const kosong=pilihAktivitas({kini:siang,sesi:[]});
assert.ok(!kosong.label.includes('Sesi kerja:'),'tanpa sesi tidak ada label sesi');
assert.equal(kosong.lapis,2,'tanpa sesi memakai blok jam');
const kerjaAktif=pilihAktivitas({kini:siang,sesi:[{mulai:siang-10*M,selesai:siang+50*M,nama:'Tugas rahasia rumah',jenis:'kerja'}]});
assert.equal(kerjaAktif.label,'Bekerja di meja','sesi kerja berlabel generik');
assert.equal(kerjaAktif.tujuan,'meja');assert.equal(kerjaAktif.lapis,1);
assert.ok(!JSON.stringify(kerjaAktif).includes('Tugas rahasia rumah'),'nama sesi tidak bocor ke label');
const tanpaJenis=pilihAktivitas({kini:siang,sesi:[{mulai:siang-10*M,selesai:siang+50*M,nama:'Tugas rahasia rumah'}]});
assert.equal(tanpaJenis.label,'Bekerja di meja','sesi tanpa jenis tetap generik, bukan nama');
const kuliahAktif=pilihAktivitas({kini:siang,sesi:[{mulai:siang-10*M,selesai:siang+50*M,jenis:'kuliah'}]});
assert.deepEqual([kuliahAktif.label,kuliahAktif.tujuan],['Kuliah','meja']);
const ibadahAktif=pilihAktivitas({kini:siang,sesi:[{mulai:siang-10*M,selesai:siang+50*M,jenis:'ibadah'}]});
assert.deepEqual([ibadahAktif.label,ibadahAktif.tujuan],['Ibadah','buku']);
const tenangAktif=pilihAktivitas({kini:Date.parse('2026-11-26T23:30:00+07:00'),sesi:[]});
assert.deepEqual([tenangAktif.label,tenangAktif.tujuan,tenangAktif.lapis],['Tidur di kamar','kamar',1]);
const berikutAktif=pilihAktivitas({kini:siang,sesi:[{mulai:siang+100*M,jenis:'kerja'}],acak:()=>0});
assert.equal(berikutAktif.batas,siang+100*M,'blok berikutnya tanpa selesai tetap memotong durasi');
console.log('SEMUA OK: penjadwal label generik per jenis, tanpa nama sesi.');

// Klasifikasi server: prioritas jam tenang > kuliah > kerja > ibadah; tanpa nama/judul keluar.
const blok=(o)=>pilihBlok({kini:siang,...o});
const malam=Date.parse('2026-11-26T23:30:00+07:00'),pagi=Date.parse('2026-11-26T05:30:00+07:00');
assert.deepEqual(pilihBlok({kini:malam}).saat_ini,{jenis:'istirahat',tujuan:'kamar',mulai:Date.parse('2026-11-26T23:00:00+07:00'),selesai:Date.parse('2026-11-27T06:00:00+07:00')});
assert.deepEqual(pilihBlok({kini:pagi}).saat_ini,{jenis:'istirahat',tujuan:'kamar',mulai:Date.parse('2026-11-26T00:00:00+07:00'),selesai:Date.parse('2026-11-26T06:00:00+07:00')});
assert.equal(blok({kuliah:[{mulai:siang-30*M,selesai:siang+70*M}],sesi:[{mulai:siang-10*M,selesai:siang+50*M}]}).saat_ini.jenis,'kuliah','kuliah menang atas kerja');
assert.equal(blok({sesi:[{mulai:siang-10*M,selesai:siang+50*M}]}).saat_ini.jenis,'kerja');
assert.equal(blok({acara:[{judul:'Mengaji',mulai:siang-10*M,selesai:siang+50*M}]}).saat_ini.jenis,'ibadah');
assert.equal(blok({acara:[{judul:'Mengaji',mulai:siang-10*M,selesai:siang+50*M}]}).saat_ini.tujuan,'buku');
for(const judul of ['Tahsin pagi','tilawah','Tadarus malam','Ngaji Rabu malam'])
  assert.equal(blok({acara:[{judul,mulai:siang-10*M,selesai:siang+50*M}]}).saat_ini.jenis,'ibadah','kata kunci '+judul);
assert.equal(blok({acara:[{judul:'Rapat media pesantren',mulai:siang-10*M,selesai:siang+50*M}]}).saat_ini,null,'judul tanpa kata kunci bukan ibadah');
assert.equal(blok({}).saat_ini,null,'tanpa blok nyata -> null (klien memakai blok jam)');
const dua=blok({kuliah:[{mulai:siang+240*M,selesai:siang+340*M}],sesi:[{mulai:siang+100*M,selesai:siang+130*M}]});
assert.deepEqual(dua.berikutnya,{jenis:'kerja',tujuan:'meja',mulai:siang+100*M},'berikutnya = yang paling awal, tanpa selesai');
assert.ok(!('selesai' in (dua.berikutnya||{})),'berikutnya tidak membawa selesai');
const lewatTengahMalam=pilihBlok({kini:Date.parse('2026-11-26T21:00:00+07:00'),kuliah:[{mulai:Date.parse('2026-11-26T22:55:00+07:00'),selesai:Date.parse('2026-11-27T00:35:00+07:00')}]});
assert.equal(lewatTengahMalam.berikutnya.jenis,'kuliah','kuliah melewati tengah malam tetap jadi berikutnya');
assert.ok(!JSON.stringify(blok({kuliah:[{mulai:siang-30*M,selesai:siang+70*M}],acara:[{judul:'Mengaji',mulai:siang+120*M,selesai:siang+180*M}]})).includes('Mengaji'),'judul tidak keluar dari klasifikasi');
console.log('SEMUA OK: klasifikasi blok tamu (jam tenang, kuliah, kerja, ibadah, berikutnya).');
