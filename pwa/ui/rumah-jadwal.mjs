// Penjadwal aktivitas Li-Fi di Rumah (Putaran 81 PR B bagian 2). Murni (tanpa three) supaya bisa diuji di node.
// Tiga lapis, dicek berurutan: (1) kegiatan nyata (jam tenang, sesi kerja agent), (2) blok jam WIB, (3) variasi acak.
// Ilustrasi saja: tanpa AI, tanpa biaya, tidak mengubah pekerjaan agent.
export const JAM_TENANG_MULAI=23,JAM_TENANG_SELESAI=6; // sama dengan jam tenang notifikasi server (agent.js)
export const LABEL={kamar:'Tidur di kamar',meja:'Bekerja di meja',kopi:'Ngopi di sudut V60',kebiasaan:'Merawat taman',buku:'Membaca',vinyl:'Mendengarkan piringan hitam',sofa:'Bersantai di sofa'};
// Jenis blok generik dari server (/api/rumah-tamu) atau sesi pemilik (/api/agent).
// Label SELALU dari peta tertutup ini — nama tugas tidak pernah dicetak di label
// (dulu: 'Sesi kerja: ' + s.nama). Sesi tanpa jenis dianggap kerja.
export const JENIS={kerja:{tujuan:'meja',label:'Bekerja di meja'},kuliah:{tujuan:'meja',label:'Kuliah'},ibadah:{tujuan:'buku',label:'Ibadah'},istirahat:{tujuan:'kamar',label:'Tidur di kamar'}};
// [jam mulai, jam selesai, tujuan]; tujuan yang diulang diberi bobot lebih besar.
export const BLOK=[
  [6,9,['kopi','kebiasaan']],
  [9,12,['buku','buku','meja']],
  [12,15,['vinyl','sofa']],
  [15,18,['kebiasaan','kopi']],
  [18,23,['buku','vinyl','sofa']],
];
export const jamWib=ms=>{const w=new Date(ms+7*3600000);return w.getUTCHours()+w.getUTCMinutes()/60;};
export const jamTenang=jam=>jam>=JAM_TENANG_MULAI||jam<JAM_TENANG_SELESAI;
export const sesiBerjalan=(sesi,ms)=>(Array.isArray(sesi)?sesi:[]).find(s=>Number.isFinite(s?.mulai)&&Number.isFinite(s?.selesai)&&s.mulai<=ms&&ms<s.selesai)||null;

const JAM_MS=3600000;
const tengahMalamWib=ms=>Math.floor((ms+7*JAM_MS)/(24*JAM_MS))*24*JAM_MS-7*JAM_MS;

// Durasi mengatur variasi. Batas absolut dipakai ketika jam tenang, blok WIB, atau sesi berganti.
export function pilihAktivitas({kini=Date.now(),sesi=[],terakhir=null,acak=Math.random}={}){
  const jam=jamWib(kini);
  const hari=tengahMalamWib(kini);
  if(jamTenang(jam)){
    const batas=hari+(jam>=JAM_TENANG_MULAI?24+JAM_TENANG_SELESAI:JAM_TENANG_SELESAI)*JAM_MS;
    return {tujuan:'kamar',durasi:180,batas,label:LABEL.kamar,lapis:1};
  }
  const s=sesiBerjalan(sesi,kini);
  if(s){
    const j=JENIS[s.jenis]||JENIS.kerja;
    const batas=Math.min(s.selesai,hari+JAM_TENANG_MULAI*JAM_MS);
    return {tujuan:j.tujuan,durasi:Math.min(180,(batas-kini)/1000),batas,label:j.label,lapis:1};
  }
  const blok=BLOK.find(b=>jam>=b[0]&&jam<b[1])||BLOK.at(-1);
  const sama=blok[2].filter(t=>t!==terakhir),calon=sama.length?sama:blok[2];
  const tujuan=calon[Math.min(calon.length-1,Math.floor(acak()*calon.length))];
  let batas=hari+blok[1]*JAM_MS;
  for(const jadwal of Array.isArray(sesi)?sesi:[]){
    // Blok berikutnya boleh tanpa selesai (hanya mulai yang dipakai sebagai batas).
    if(Number.isFinite(jadwal?.mulai)&&jadwal.mulai>kini&&(jadwal.selesai===undefined||jadwal.selesai>jadwal.mulai))batas=Math.min(batas,jadwal.mulai);
  }
  return {tujuan,durasi:60+Math.floor(acak()*121),batas,label:LABEL[tujuan],lapis:2};
}
