export const DURASI_SETEL=2.2;
export const SAAT_MUSIK_MULAI=.9;
export const DURASI_SIRAM=8.1;
export const DURASI_TARUH_PENYIRAM=1.25;

const halus=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
const selang=(w,mulai,akhir)=>halus((w-mulai)/(akhir-mulai));

export function gerakSetel(w){
  return selang(w,0,.75)*(1-selang(w,1.25,DURASI_SETEL));
}

export function gerakSiram(w,kembali=null){
  const angkat=(1-selang(w,6.25,7.45))*(kembali===null?1:1-selang(kembali,0,.9));
  const raih=(1-selang(w,7.45,DURASI_SIRAM))*(kembali===null?1:1-selang(kembali,.9,DURASI_TARUH_PENYIRAM));
  const pegang=selang(w,.65,1.5)*angkat;
  const tuang=(selang(w,1.5,2.35)*(1-selang(w,3.3,3.8))+
    selang(w,4.3,4.9)*(1-selang(w,5.9,6.25)))*angkat;
  return {pegang,tuang,tangan:selang(w,0,.65)*raih,kedua:selang(w,3.65,4.38),
    air:kembali===null&&tuang>.75};
}

export function gerakMeja(waktu){
  const w=waktu%10;
  const mouse=selang(w,4.1,4.9)*(1-selang(w,7.1,7.85));
  const ketik=1-selang(w,3.85,4.35)+selang(w,8.2,8.65);
  return {mouse,ketik,klik:mouse*(.5+.5*Math.sin(w*4.5))**8};
}
