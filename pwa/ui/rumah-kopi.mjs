// Waktu koreografi relatif terhadap awal tiap fase, dalam detik.
export const DURASI_SEDUH=5.6;
export const DURASI_CANGKIR=1.25;
export const DURASI_TARUH_TEKO=.85;

export function tahapSeduh(waktu){
  if(waktu<.9)return 'raih-teko';
  if(waktu<2.15)return 'angkat-teko';
  if(waktu<4.1)return 'tuang';
  if(waktu<5.15)return 'kembali-teko';
  return 'tunggu-kopi';
}

export function lebihDekatKopi([x,z],konter,teras){
  const jarak=([a,b])=>Math.hypot(a-x,b-z);
  return jarak(konter)<=jarak(teras)?'kopi':'terasKopi';
}

const halus=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};

export function gerakTeguk(waktu){
  const umur=waktu%5.2;
  return halus(umur/.52)*halus((1.52-umur)/.52);
}

export function gerakTeko(aksi){
  const aktif=aksi.tahap==='taruh-teko'||['raih-teko','angkat-teko','tuang','kembali-teko','tunggu-kopi'].includes(aksi.tahap);
  if(!aktif)return {angkat:0,miring:0,tangan:0,tuang:false};
  const w=aksi.tahap==='taruh-teko'?aksi.awalTeko:aksi.waktu;
  const kembali=aksi.tahap==='taruh-teko'?1-halus(aksi.waktu/DURASI_TARUH_TEKO):1;
  const angkat=halus((w-.9)/1.25)*(1-halus((w-4.1)/1.05))*kembali;
  const miring=halus((w-2.15)/.46)*(1-halus((w-3.65)/.45))*kembali;
  return {angkat,miring,tangan:halus(w/.8)*(1-halus((w-5.15)/.45))*kembali,tuang:aksi.tahap==='tuang'&&miring>.75};
}
