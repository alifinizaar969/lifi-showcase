// Mesin jalan Rumah Li-Fi (Putaran 81 PR B). Murni (tanpa three.js) supaya bisa diuji di node.
// Penghalang berupa kotak [x0,z0,x1,z1] di bidang lantai (satuan rumah). Badan Li-Fi dihitung lewat `radius`.
// Pencarian: A* pada grid, lalu rute diluruskan (string pulling) selama garis lurus tetap bebas.
export const SEL=.1;

export function bangunPeta(kotak,{batas,radius=.26,sel=SEL}){
  const [bx0,bz0,bx1,bz1]=batas,n=Math.ceil((bx1-bx0)/sel),m=Math.ceil((bz1-bz0)/sel);
  const blok=new Uint8Array(n*m);
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){
    const x=bx0+(i+.5)*sel,z=bz0+(j+.5)*sel;
    if(x<bx0+radius||x>bx1-radius||z<bz0+radius||z>bz1-radius){blok[j*n+i]=1;continue;}
    for(const k of kotak)if(x>k[0]-radius&&x<k[2]+radius&&z>k[1]-radius&&z<k[3]+radius){blok[j*n+i]=1;break;}
  }
  // Komponen sel bebas yang saling tersambung; `utama` = yang terbesar. Titik pendekatan hanya dipilih di area utama,
  // supaya tidak jatuh di kantong tertutup di antara perabot.
  const komp=new Int32Array(n*m).fill(-1),ukuran=[];
  for(let k0=0;k0<n*m;k0++){if(blok[k0]||komp[k0]>=0)continue;const id=ukuran.length;let cacah=0;const tumpuk=[k0];komp[k0]=id;
    while(tumpuk.length){const k=tumpuk.pop();cacah++;const i=k%n,j=(k-i)/n;
      for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){const ni=i+di,nj=j+dj;if(ni<0||nj<0||ni>=n||nj>=m)continue;const nk=nj*n+ni;if(!blok[nk]&&komp[nk]<0){komp[nk]=id;tumpuk.push(nk);}}}
    ukuran.push(cacah);}
  const utama=ukuran.length?ukuran.indexOf(Math.max(...ukuran)):-1;
  return {x0:bx0,z0:bz0,n,m,sel,radius,blok,kotak,batas,komp,utama};
}
const idx=(p,x,z)=>{const i=Math.floor((x-p.x0)/p.sel),j=Math.floor((z-p.z0)/p.sel);return i<0||j<0||i>=p.n||j>=p.m?-1:j*p.n+i;};
export const bebas=(p,x,z)=>{const k=idx(p,x,z);return k>=0&&!p.blok[k];};

// Garis lurus a→b bebas bila setiap sampel (tiap ±setengah sel) jatuh pada sel bebas.
export function garisBebas(p,a,b){
  const d=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(d/(p.sel*.5)));
  for(let t=0;t<=n;t++)if(!bebas(p,a[0]+(b[0]-a[0])*t/n,a[1]+(b[1]-a[1])*t/n))return false;
  return true;
}

// Titik bebas terdekat (pusat sel) di area utama dari (x,z) dalam jarak maks; null bila tidak ada.
export function terdekat(p,x,z,maks=1.6){
  const k0=idx(p,x,z);if(k0>=0&&!p.blok[k0]&&p.komp[k0]===p.utama)return [x,z];
  let terbaik=null,jarak=1e9;
  const r=Math.ceil(maks/p.sel),i0=Math.floor((x-p.x0)/p.sel),j0=Math.floor((z-p.z0)/p.sel);
  for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++){
    const i=i0+di,j=j0+dj;if(i<0||j<0||i>=p.n||j>=p.m||p.blok[j*p.n+i]||p.komp[j*p.n+i]!==p.utama)continue;
    const cx=p.x0+(i+.5)*p.sel,cz=p.z0+(j+.5)*p.sel,d=Math.hypot(cx-x,cz-z);
    if(d<jarak&&d<=maks){jarak=d;terbaik=[cx,cz];}
  }
  return terbaik;
}

function astar(p,dari,ke){
  const s=idx(p,dari[0],dari[1]),g=idx(p,ke[0],ke[1]);
  if(s<0||g<0||p.blok[s]||p.blok[g])return null;
  const N=p.n*p.m,biaya=new Float32Array(N).fill(Infinity),asal=new Int32Array(N).fill(-1),tutup=new Uint8Array(N);
  const gi=g%p.n,gj=Math.floor(g/p.n);
  const heur=k=>{const i=k%p.n,j=Math.floor(k/p.n);const dx=Math.abs(i-gi),dz=Math.abs(j-gj);return (dx+dz)+(Math.SQRT2-2)*Math.min(dx,dz);};
  // tumpukan biner sederhana: [f,k]
  const h=[];const dorong=(f,k)=>{h.push([f,k]);let c=h.length-1;while(c>0){const q=(c-1)>>1;if(h[q][0]<=h[c][0])break;[h[q],h[c]]=[h[c],h[q]];c=q;}};
  const ambil=()=>{const a=h[0],z=h.pop();if(h.length){h[0]=z;let c=0;for(;;){let l=2*c+1,r=l+1,m=c;if(l<h.length&&h[l][0]<h[m][0])m=l;if(r<h.length&&h[r][0]<h[m][0])m=r;if(m===c)break;[h[m],h[c]]=[h[c],h[m]];c=m;}}return a;};
  biaya[s]=0;dorong(heur(s),s);
  while(h.length){
    const [,k]=ambil();if(tutup[k])continue;tutup[k]=1;if(k===g)break;
    const i=k%p.n,j=Math.floor(k/p.n);
    for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){
      if(!di&&!dj)continue;const ni=i+di,nj=j+dj;if(ni<0||nj<0||ni>=p.n||nj>=p.m)continue;
      const nk=nj*p.n+ni;if(p.blok[nk]||tutup[nk])continue;
      if(di&&dj&&(p.blok[j*p.n+ni]||p.blok[nj*p.n+i]))continue; // jangan memotong sudut penghalang
      const c=biaya[k]+(di&&dj?Math.SQRT2:1);
      if(c<biaya[nk]){biaya[nk]=c;asal[nk]=k;dorong(c+heur(nk),nk);}
    }
  }
  if(!tutup[g])return null;
  const jalur=[];for(let k=g;k!==-1;k=asal[k])jalur.unshift([p.x0+(k%p.n+.5)*p.sel,p.z0+(Math.floor(k/p.n)+.5)*p.sel]);
  return jalur;
}

function luruskan(p,jalur){
  if(jalur.length<3)return jalur;
  const hasil=[jalur[0]];let i=0;
  while(i<jalur.length-1){
    let j=jalur.length-1;while(j>i+1&&!garisBebas(p,jalur[i],jalur[j]))j--;
    hasil.push(jalur[j]);i=j;
  }
  return hasil;
}

// rute(peta,dari,ke) → {titik:[dari,...,ke], lompatAwal, lompatAkhir, tidakAda}
// lompatAwal: `dari` berada di dalam benda (mis. duduk), ruas pertama keluar ke titik bebas terdekat.
// lompatAkhir: `ke` berada di dalam benda (tempat duduk), ruas terakhir melangkah masuk dari titik bebas terdekat.
// Ruas pendekatan boleh menyentuh dudukan yang memuat posisi duduk, tetapi tidak boleh menyeberangi benda lain.
function aksesBebas(p,ujung,bebas){
  const dalam=([x,z],k)=>x>k[0]&&x<k[2]&&z>k[1]&&z<k[3];
  const kotak=p.kotak.filter(k=>!dalam(ujung,k));
  const n=Math.max(1,Math.ceil(Math.hypot(bebas[0]-ujung[0],bebas[1]-ujung[1])/.02));
  for(let i=1;i<=n;i++){
    const titik=ujung.map((x,j)=>x+(bebas[j]-x)*i/n);
    if(kotak.some(k=>dalam(titik,k)))return false;
  }
  return true;
}

// `sisi` dan `sisiAwal` adalah acuan pendekatan duduk dan berdiri.
export function rute(p,dari,ke,sisi=null,sisiAwal=null){
  const gagal={titik:[dari],lompatAwal:false,lompatAkhir:false,tidakAda:true};
  // Titik di ruang kosong yang tertutup (bukan di dalam benda) tidak boleh dimasuki lewat lompatan menembus dinding.
  const kantong=q=>{const k=idx(p,q[0],q[1]);return k>=0&&!p.blok[k]&&p.komp[k]!==p.utama;};
  if(kantong(dari)||kantong(ke))return gagal;
  const mulai=terdekat(p,...(sisiAwal&&!bebas(p,...dari)?sisiAwal:dari));
  const akhir=terdekat(p,...(sisi||ke));
  if(!mulai||!akhir)return gagal;
  const lompatAwal=!!mulai&&(mulai[0]!==dari[0]||mulai[1]!==dari[1]),lompatAkhir=!!akhir&&(akhir[0]!==ke[0]||akhir[1]!==ke[1]);
  if((lompatAwal&&!aksesBebas(p,dari,mulai))||(lompatAkhir&&!aksesBebas(p,ke,akhir)))return gagal;
  const mentah=astar(p,mulai,akhir);
  if(!mentah)return gagal;
  let tengah=luruskan(p,mentah);
  // titik pertama/terakhir hasil A* adalah pusat sel; ganti dengan posisi sebenarnya bila bebas
  if(!lompatAwal&&tengah.length&&garisBebas(p,dari,tengah[1]||tengah[0]))tengah=[dari,...tengah.slice(1)];
  if(!lompatAkhir&&tengah.length&&garisBebas(p,tengah.at(-2)||tengah[0],ke))tengah=[...tengah.slice(0,-1),ke];
  const titik=[];
  if(lompatAwal)titik.push(dari);else if(Math.hypot(tengah[0][0]-dari[0],tengah[0][1]-dari[1])>.02)titik.push(dari);
  titik.push(...tengah);
  if(lompatAkhir)titik.push(ke);else if(Math.hypot(tengah.at(-1)[0]-ke[0],tengah.at(-1)[1]-ke[1])>.02)titik.push(ke);
  return {titik,lompatAwal,lompatAkhir,tidakAda:false};
}
