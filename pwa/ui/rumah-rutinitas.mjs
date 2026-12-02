// Keseharian ilustratif lokal; tidak mengirim permintaan AI atau mengubah pekerjaan agent.
// Aktivitas dipilih penjadwal (rumah-jadwal.mjs): kegiatan nyata → blok jam WIB → variasi. Di sini hanya mesin fasenya.
import {pilihAktivitas} from './rumah-jadwal.mjs';
import {DURASI_CANGKIR,DURASI_SEDUH,DURASI_TARUH_TEKO,tahapSeduh} from './rumah-kopi.mjs';
import {DURASI_SETEL,SAAT_MUSIK_MULAI,DURASI_SIRAM,DURASI_TARUH_PENYIRAM,gerakSetel,gerakSiram} from './rumah-aktivitas.mjs';
const DUDUK=['meja','sofa','buku'];
const MUSIK=['vinyl','kaset'];
const tujuanPertama=kunci=>kunci==='buku'?'rakBuku':kunci;
const tujuanKegiatan=kunci=>kunci==='kopi'?'terasKopi':kunci;
const tahapBangun=.9;
const durasiBuku=1.5;
const progres=(waktu,durasi)=>Math.min(1,waktu/durasi);
const NAMA={sofa:'sofa',meja:'meja kerja',kamar:'kamar',rakBuku:'rak buku',buku:'kursi baca',
  papan:'papan aktivitas',uang:'sudut keuangan',kopi:'sudut V60',terasKopi:'teras',kebiasaan:'taman',
  poster:'poster album',vinyl:'pemutar vinyl',kaset:'pemutar kaset',lifi:'tempat menyapa'};
const tujuanManual=kunci=>kunci==='istirahat'?'kamar':tujuanPertama(kunci);
export class RutinitasLifi {
  // jadwal(terakhir) → {tujuan,durasi,label}; bisa diganti (uji, data sesi kerja).
  constructor(jadwal=terakhir=>pilihAktivitas({terakhir})){
    this.jadwal=jadwal;this.fase='sapa';this.tujuan='lifi';this.waktu=0;this.manual=null;this.akt=null;
    this.lanjutan=null;this.terakhir=null;this.perluJadwal=false;this.cangkirDi='kopi';this.kembaliSeduh=false;
    this.bukuDiTangan=false;this.awalBuku=0;
    this.musik='';this.awalSiram=0;this.waktuKerja=0;
  }
  pindah(fase,tujuan=this.tujuan){
    if(['bangun','berdiri','bereskan','menoleh'].includes(fase)){
      this.poseAwal=this.lihat();
    }
    if(fase==='duduk'&&tujuan==='meja')this.waktuKerja=0;
    this.fase=fase;this.tujuan=tujuan;this.waktu=0;
  }
  pilihBaru(kini=Date.now()){
    const a=this.lanjutan&&!(kini>=this.lanjutan.batas)?this.lanjutan:this.jadwal(this.terakhir);
    this.lanjutan=null;this.perluJadwal=false;this.akt=a;this.terakhir=a.tujuan;
    this.mulaiJalan('jalan',a.tujuan);
  }
  mulaiJalan(fase,tujuan){
    if(tujuan!=='sofa'||this.musik!=='vinyl')this.musik='';
    this.kembaliSeduh=tujuan==='kopi'&&this.cangkirDi==='terasKopi';
    this.pindah(this.kembaliSeduh?'jalan-ambil-cangkir':fase,this.kembaliSeduh?'terasKopi':tujuanManual(tujuan));
  }
  lepasCangkir(tujuan,bagian=1){
    this.awalCangkir=bagian;
    this.pindah(tujuan===this.tujuan&&this.fase!=='jalan'&&this.fase!=='jalan-manual'&&this.fase!=='antar-cangkir'?
      'taruh-cangkir':'antar-cangkir',tujuan);
  }
  segarkanJadwal(){this.perluJadwal=true;this.lanjutan=null;}
  gagalRute(){this.manual=null;this.lanjutan=null;this.pindah('terhalang');}
  perintah(kunci,langsung=false,taruh='kopi'){
    const sebelum=this.lihat();
    this.manual=kunci;this.lanjutan=null;
    if(langsung){
      if(kunci==='kopi')this.cangkirDi='tangan';
      else if(this.cangkirDi==='tangan')this.cangkirDi=taruh;
      this.kembaliSeduh=false;
      this.bukuDiTangan=kunci==='buku';
      this.musik=MUSIK.includes(kunci)?kunci:'';
      this.pindah('manual',kunci==='istirahat'?'kamar':tujuanKegiatan(kunci));return;
    }
    this.kembaliSeduh=false;
    if(this.fase==='taruh-penyiram')return;
    if(this.fase==='siram-taman'){
      this.awalSiram=this.waktu;this.pindah('taruh-penyiram');return;
    }
    if(this.fase==='setel-musik'){
      if(kunci!==this.tujuan)this.pindah('bereskan');
      return;
    }
    if(['taruh-teko','taruh-cangkir','antar-cangkir'].includes(this.fase))return;
    if(this.fase==='seduh'&&this.waktu>=.9&&this.waktu<5.15){
      this.awalTeko=this.waktu;this.pindah('taruh-teko');return;
    }
    if(this.fase==='ambil-cangkir'&&sebelum.kopi.cangkirTangan>0){
      this.lepasCangkir(this.tujuan,sebelum.kopi.cangkirTangan);return;
    }
    if(this.cangkirDi==='tangan'){this.lepasCangkir(taruh);return;}
    if(['kembali-buku','taruh-buku'].includes(this.fase))return;
    if(this.fase==='ambil-buku'&&sebelum.baca.pegang>0){
      this.awalBuku=sebelum.baca.pegang;this.pindah('taruh-buku');return;
    }
    if(this.bukuDiTangan&&this.fase==='terhalang'){this.pindah('kembali-buku','rakBuku');return;}
    if(this.bukuDiTangan&&this.fase.startsWith('jalan')){this.pindah('kembali-buku','rakBuku');return;}
    if(this.fase==='bangun')return;
    if(kunci==='istirahat'&&this.tujuan==='kamar'&&this.fase==='manual'){
      if(!sebelum.tidur)this.pindah('berbaring');
      return;
    }
    if(sebelum.tidur>0){this.pindah('bangun');this.poseAwal=sebelum;return;}
    if(['kegiatan','duduk','manual','ambil-buku','seduh'].includes(this.fase))this.pindah(kunci==='lifi'?'menoleh':'bereskan');
    else if(['bereskan','menoleh','berdiri'].includes(this.fase))return;
    else this.mulaiJalan('jalan-manual',kunci);
  }
  maju(dt,sampai,dtAktivitas=dt,kini=Date.now()){
    if(this.tujuan==='meja'&&['manual','kegiatan'].includes(this.fase))this.waktuKerja+=dt;
    this.waktu+=['kegiatan','bangun'].includes(this.fase)?dtAktivitas:dt;
    switch(this.fase){
      case 'sapa':if(this.waktu>=2)this.pilihBaru(kini);break;
      case 'jalan':
      case 'jalan-manual':
        if(sampai){
          if(this.tujuan==='rakBuku')this.pindah('ambil-buku');
          else if(this.tujuan==='kopi')this.pindah('seduh');
          else if(MUSIK.includes(this.tujuan))this.pindah('setel-musik');
          else if(this.tujuan==='kebiasaan')this.pindah('siram-taman');
          else if(this.tujuan==='kamar'&&(!this.manual||this.manual==='istirahat'))this.pindah('berbaring');
          else if(DUDUK.includes(this.tujuan))this.pindah('duduk');
          else this.pindah(this.manual?'manual':'kegiatan');
        }break;
      case 'setel-musik':
        if(this.waktu>=SAAT_MUSIK_MULAI)this.musik=this.tujuan;
        if(this.waktu>=DURASI_SETEL){
          if(!this.manual&&this.musik==='vinyl')this.pindah('jalan','sofa');
          else this.pindah(this.manual?'manual':'kegiatan');
        }break;
      case 'siram-taman':if(this.waktu>=DURASI_SIRAM){
        if(this.manual)this.pindah('manual');else this.pilihBaru(kini);
      }break;
      case 'taruh-penyiram':if(this.waktu>=DURASI_TARUH_PENYIRAM)this.mulaiJalan('jalan-manual',this.manual);break;
      case 'ambil-buku':if(this.waktu>=durasiBuku){
        this.bukuDiTangan=true;this.pindah(this.manual?'jalan-manual':'jalan','buku');
      }break;
      case 'kembali-buku':if(sampai){this.awalBuku=1;this.pindah('taruh-buku');}break;
      case 'taruh-buku':if(this.waktu>=durasiBuku){
        this.bukuDiTangan=false;
        if(this.manual)this.mulaiJalan('jalan-manual',this.manual);else this.pilihBaru(kini);
      }break;
      case 'seduh':if(this.waktu>=DURASI_SEDUH)this.pindah('ambil-cangkir');break;
      case 'taruh-teko':if(this.waktu>=DURASI_TARUH_TEKO)this.mulaiJalan('jalan-manual',this.manual);break;
      case 'jalan-ambil-cangkir':if(sampai)this.pindah('ambil-cangkir');break;
      case 'ambil-cangkir':if(this.waktu>=DURASI_CANGKIR){
        this.cangkirDi='tangan';
        if(this.kembaliSeduh){this.awalCangkir=1;this.pindah('antar-cangkir','kopi');}
        else this.pindah(this.manual?'jalan-manual':'jalan','terasKopi');
      }break;
      case 'antar-cangkir':if(sampai)this.pindah('taruh-cangkir');break;
      case 'taruh-cangkir':if(this.waktu>=DURASI_CANGKIR){
        this.cangkirDi=this.tujuan;
        if(this.kembaliSeduh){this.kembaliSeduh=false;this.pindah('seduh');}
        else if(this.manual)this.mulaiJalan('jalan-manual',this.manual);
        else this.pilihBaru(kini);
      }break;
      case 'duduk':if(this.waktu>=1.2)this.pindah(this.manual?'manual':'kegiatan');break;
      case 'berbaring':if(this.waktu>=1.55)this.pindah(this.manual?'manual':'kegiatan');break;
      case 'kegiatan':if(this.perluJadwal||this.waktu>=this.akt.durasi||kini>=this.akt.batas){
        const b=this.jadwal(this.terakhir);this.terakhir=b.tujuan;this.perluJadwal=false;
        if(tujuanKegiatan(b.tujuan)===this.tujuan){this.akt=b;this.waktu=0;}
        else{
          this.lanjutan=b;
          if(this.cangkirDi==='tangan')this.lepasCangkir(this.tujuan);
          else this.pindah(this.lihat().tidur>0?'bangun':'bereskan');
        }}break;
      case 'menoleh':if(this.waktu>=1.4)this.pindah('bereskan');break;
      case 'bereskan':if(this.waktu>=1)this.pindah('berdiri');break;
      case 'bangun':if(this.waktu>=tahapBangun){if(this.manual)this.mulaiJalan('jalan-manual',this.manual);else this.pilihBaru(kini);}break;
      case 'berdiri':if(this.waktu>=1.1){
        if(this.bukuDiTangan)this.pindah('kembali-buku','rakBuku');
        else if(this.manual)this.mulaiJalan('jalan-manual',this.manual);else this.pilihBaru(kini);
      }break;
      case 'manual':if(this.waktu>=14){
        if(this.cangkirDi==='tangan')this.lepasCangkir(this.tujuan);
        else this.pindah(this.lihat().tidur>0?'bangun':'bereskan');
        this.manual=null;
      }break;
      case 'terhalang':if(this.waktu>=4&&this.cangkirDi!=='tangan'&&!this.bukuDiTangan)this.pilihBaru(kini);break;
    }
    return this.lihat();
  }
  lihat(){
    const f=this.fase,t=this.tujuan,akt=this.akt?.label||'';
    const pose=['berdiri','terhalang'].includes(f)?'diam':t;
    const diam=['manual','kegiatan'].includes(f),tahan=['bereskan','menoleh'].includes(f);
    const tidur=f==='bangun'?(this.poseAwal?.tidur||0)*(1-progres(this.waktu,tahapBangun)):
      f==='berbaring'?progres(this.waktu,1.55):diam&&t==='kamar'&&(!this.manual||this.manual==='istirahat')?1:0;
    const dudukSofa=t==='sofa'?(f==='duduk'?progres(this.waktu,1.2):diam?1:
      f==='berdiri'?(this.poseAwal?.dudukSofa||0)*(1-progres(this.waktu,1.1)):tahan?this.poseAwal?.dudukSofa||0:0):0;
    const dudukMeja=t==='meja'?(f==='duduk'?progres(this.waktu,1.2):diam?1:
      f==='berdiri'?(this.poseAwal?.kerja.duduk||0)*(1-progres(this.waktu,1.1)):tahan?this.poseAwal?.kerja.duduk||0:0):0;
    const bekerja=diam&&t==='meja';
    const ekspresi=tidur>.94?'tidur':f==='menoleh'?'penasaran':bekerja?'fokus':f==='sapa'?'senang':'santai';
    const beralih=t==='rakBuku'?'Menuju rak buku':t==='terasKopi'?'Membawa kopi ke teras':t==='sofa'&&this.musik==='vinyl'?'Menuju sofa':'';
    const tahap=f==='seduh'?tahapSeduh(this.waktu):f;
    const labelSeduh={'raih-teko':'Meraih teko','angkat-teko':'Mengangkat teko',tuang:'Menuang ke V60','kembali-teko':'Meletakkan teko','tunggu-kopi':'Menunggu seduhan'};
    const cangkirTangan=f==='ambil-cangkir'?Math.max(0,(this.waktu-.48)/(DURASI_CANGKIR-.48)):
      f==='taruh-cangkir'?this.awalCangkir*Math.max(0,1-this.waktu/.81):Number(this.cangkirDi==='tangan');
    const pegangBuku=f==='ambil-buku'?Math.max(0,(this.waktu-.55)/.95):
      f==='taruh-buku'?this.awalBuku*Math.max(0,1-this.waktu/.92):Number(this.bukuDiTangan);
    const baca=diam&&t==='buku'&&this.bukuDiTangan;
    const dengar=t==='sofa'&&this.musik==='vinyl';
    const labelMusik=t==='kaset'?'Memutar kaset':'Memutar piringan hitam';
    const label={sapa:'Menyapa Anda',jalan:beralih||'Menuju: '+akt,duduk:t==='sofa'?'Sedang duduk':'Duduk',
      'ambil-buku':'Mengambil buku di rak',seduh:labelSeduh[tahap],'taruh-teko':'Meletakkan teko',
      'kembali-buku':'Membawa buku kembali ke rak','taruh-buku':'Mengembalikan buku',
      'jalan-ambil-cangkir':'Menuju cangkir di teras','ambil-cangkir':'Mengambil cangkir',
      'antar-cangkir':'Menuju tempat meletakkan cangkir','taruh-cangkir':'Meletakkan cangkir',
      'setel-musik':labelMusik,'siram-taman':'Merawat taman','taruh-penyiram':'Mengembalikan penyiram',
      kegiatan:dengar?'Mendengarkan vinyl di sofa':t==='sofa'?'Duduk di sofa':t==='terasKopi'?'Minum kopi di teras':akt,menoleh:'Menanggapi Anda',
      bereskan:'Menyelesaikan gerakan',berdiri:'Berdiri',berbaring:'Berbaring di kasur',
      bangun:this.manual?'Bangun, lalu menuju '+NAMA[tujuanManual(this.manual)]:'Bangun dari kasur',
      'jalan-manual':beralih||'Menuju '+NAMA[t],
      manual:dengar?'Mendengarkan vinyl di sofa':t==='sofa'?'Duduk di sofa':MUSIK.includes(t)?labelMusik:baca?'Membaca buku':tidur?'Beristirahat di kasur':t==='terasKopi'?'Minum kopi di teras':'Menanggapi pilihan Anda',terhalang:'Tujuan terhalang'}[f];
    return {fase:f,tujuan:t,pose,ekspresi,label,kerja:{duduk:dudukMeja,aktif:bekerja,waktu:this.waktuKerja},
      tidur,dudukSofa,manual:!!this.manual,menoleh:f==='menoleh',
      kopi:{waktu:this.waktu,tahap,awalTeko:this.awalTeko,cangkirDi:this.cangkirDi,cangkirTangan,
        minum:diam&&t==='terasKopi'&&this.cangkirDi==='tangan'},
      musik:{putar:this.musik,setel:f==='setel-musik'?gerakSetel(this.waktu):0,dengar:dengar&&diam},
      taman:f==='siram-taman'?gerakSiram(this.waktu):f==='taruh-penyiram'?gerakSiram(this.awalSiram,this.waktu):null,
      baca:{pegang:pegangBuku,terbuka:baca,waktu:this.waktu,
        raih:f==='ambil-buku'?progres(this.waktu,.55):f==='taruh-buku'?Math.min(1,(durasiBuku-this.waktu)/.58):0}};
  }
}
