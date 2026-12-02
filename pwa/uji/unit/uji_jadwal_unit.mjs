// Uji penjadwal aktivitas Rumah: lapis kegiatan nyata, blok jam WIB, variasi tanpa pengulangan langsung.
import assert from 'node:assert/strict';
import {pilihAktivitas,jamWib,jamTenang,sesiBerjalan,BLOK} from '../../ui/rumah-jadwal.mjs';
// Waktu WIB tertentu → ms UTC (WIB = UTC+7).
const wib=(j,m=0)=>Date.UTC(2026,10,20,j-7,m);
assert.equal(jamWib(wib(9,30)),9.5);
for(const j of [23,0,3,5])assert.equal(pilihAktivitas({kini:wib(j,30)}).tujuan,'kamar','jam tenang → kamar ('+j+')');
assert.equal(pilihAktivitas({kini:wib(6)}).tujuan!=='kamar',true,'06.00 sudah bangun');
assert.ok(jamTenang(23)&&jamTenang(5.99)&&!jamTenang(6)&&!jamTenang(22.99));
// Sesi kerja berlangsung → meja dengan label generik (tanpa nama sesi), mengalahkan blok jam; tidak berlaku di jam tenang.
const sesi=[{nama:'Skripsi',mulai:wib(10),selesai:wib(11)}];
let a=pilihAktivitas({kini:wib(10,20),sesi});assert.equal(a.tujuan,'meja');assert.equal(a.label,'Bekerja di meja');assert.ok(!a.label.includes('Skripsi'),'label tidak memuat nama sesi');assert.equal(a.lapis,1);
assert.equal(pilihAktivitas({kini:wib(11,1),sesi}).lapis,2,'sesi selesai tidak dipakai (kembali ke lapis 2)');
assert.equal(pilihAktivitas({kini:wib(10,20),sesi:[{nama:'x',mulai:wib(12),selesai:wib(13)}]}).lapis,2,'sesi mendatang diabaikan');
const malam=[{nama:'Malam',mulai:wib(23,10),selesai:wib(23,50)}];assert.equal(pilihAktivitas({kini:wib(23,20),sesi:malam}).tujuan,'kamar','jam tenang mengalahkan sesi');
// Data sesi rusak/kosong tidak melempar galat.
for(const bad of [null,undefined,'x',[null],[{}],[{mulai:'a',selesai:'b'}]])assert.doesNotThrow(()=>pilihAktivitas({kini:wib(10),sesi:bad}));
assert.equal(sesiBerjalan([{mulai:1,selesai:2}],5),null);
const limaDetik=pilihAktivitas({kini:wib(11)-5000,sesi});
assert.equal(limaDetik.durasi,5,'sesi hampir berakhir tidak diperpanjang menjadi 30 detik');
assert.equal(limaDetik.batas,wib(11));
assert.equal(pilihAktivitas({kini:wib(9,55),sesi}).batas,wib(10),'mulai sesi membatasi kegiatan sebelumnya');
assert.equal(pilihAktivitas({kini:wib(12,30),sesi}).batas,wib(15),'akhir blok WIB membatasi kegiatan');
// Blok jam: tujuan selalu dari daftar blok itu; durasi 60–180 dtk; tidak mengulang tujuan sebelumnya bila ada pilihan lain.
let seed=7;const acak=()=>(seed=(seed*1664525+1013904223)>>>0)/4294967296;
for(const [m,s,tuj] of BLOK){
  for(const jam of [m,m+(s-m)/2,s-.01]){let terakhir=null;const lihat=new Set();
    for(let i=0;i<200;i++){const r=pilihAktivitas({kini:wib(Math.floor(jam),Math.round((jam%1)*60)),terakhir,acak});
      assert.ok(tuj.includes(r.tujuan),`blok ${m}-${s}: ${r.tujuan} dari ${tuj}`);
      assert.ok(r.durasi>=60&&r.durasi<=180,'durasi 1–3 menit: '+r.durasi);
      if(new Set(tuj).size>1)assert.notEqual(r.tujuan,terakhir,`blok ${m}-${s}: tanpa pengulangan langsung`);
      terakhir=r.tujuan;lihat.add(r.tujuan);}
    assert.equal(lihat.size,new Set(tuj).size,`blok ${m}-${s}: semua aktivitas muncul`);}
}
// Acak berbenih menghasilkan hasil sama.
assert.deepEqual(pilihAktivitas({kini:wib(13),acak:()=>.3}),pilihAktivitas({kini:wib(13),acak:()=>.3}));
console.log('SEMUA OK: penjadwal Rumah (jam tenang, sesi kerja, blok jam WIB, variasi tanpa pengulangan, data rusak).');
