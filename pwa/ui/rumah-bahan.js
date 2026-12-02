import {CanvasTexture,RepeatWrapping,SRGBColorSpace,MeshStandardMaterial} from 'three';

// Tekstur kecil digambar deterministik, tanpa unduhan atau gambar raster eksternal.
export function bahanRumah(){
  const semua=[],tekstur=[];
  function buat(jenis,warna,ulang=1){
    const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
    g.fillStyle='#eeeeee';g.fillRect(0,0,128,128);
    let seed=73;const acak=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    if(jenis==='kayu'){
      for(let i=0;i<170;i++){const x=acak()*128;g.strokeStyle=`rgba(${acak()>.5?'255,255,255':'40,32,20'},${.02+acak()*.10})`;g.lineWidth=.3+acak();g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+Math.sin(i)*6,40,x-3,90,x,128);g.stroke();}
    }else{
      for(let i=0;i<6000;i++){const v=190+Math.floor(acak()*65);g.fillStyle=`rgba(${v},${v},${v},.12)`;g.fillRect(acak()*128,acak()*128,1,1);}
      if(jenis==='kain')for(let i=0;i<128;i+=3){g.fillStyle='#ffffff12';g.fillRect(i,0,1,128);g.fillStyle='#0000000a';g.fillRect(0,i,128,1);}
    }
    const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;t.wrapS=t.wrapT=RepeatWrapping;t.repeat.set(ulang,ulang);tekstur.push(t);
    const m=new MeshStandardMaterial({color:warna,map:t,roughness:jenis==='kayu'?.7:.95,bumpMap:t,bumpScale:jenis==='kain'?.008:.003});semua.push(m);return m;
  }
  return {kayu:buat('kayu','#e5c19a'),kayuGelap:buat('kayu','#b38b63'),kain:buat('kain','#fff4df',3),bantal:buat('kain','#c6b59d',2),selimut:buat('kain','#80746b',3),karpet:buat('kain','#e5d8c4',8),plester:buat('batu','#fff9ee',2),batu:buat('batu','#e6e0d5',3),hapus(){semua.forEach(m=>m.dispose());tekstur.forEach(t=>t.dispose());}};
}
