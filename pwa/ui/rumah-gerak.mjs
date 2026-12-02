// Gerak berbasis detik; hasil tidak bergantung pada refresh rate layar.
export const redam = (a,b,k,dt) => a+(b-a)*(1-Math.exp(-k*dt));
export const sudutDekat = (a,b) => a+Math.atan2(Math.sin(b-a),Math.cos(b-a));
export class GerakLifi {
  constructor(x=0,z=3.8) { this.x=x;this.z=z;this.arah=.55;this.cepat=0;this.vx=0;this.vz=0;this.langkah=0;this.jalur=[]; }
  menuju(jalur,langsung=false) {
    this.jalur=jalur.map(p=>[...p]);
    if(langsung&&jalur.length) { [this.x,this.z]=jalur.at(-1);this.jalur=[];this.cepat=this.vx=this.vz=0; }
  }
  maju(dt,arahDiam=.55) {
    // Substep membatasi loncatan setelah browser sibuk, tanpa mempercepat waktu animasi.
    const n=Math.max(1,Math.ceil(Math.min(dt,.1)/.008));
    for(let i=0;i<n;i++) this._langkah(Math.min(dt,.1)/n,arahDiam);
    return this;
  }
  _langkah(dt,diam) {
    let tujuan=this.jalur[0];
    if(tujuan&&Math.hypot(tujuan[0]-this.x,tujuan[1]-this.z)<.045) { this.jalur.shift();tujuan=this.jalur[0]; }
    const jarak=tujuan?Math.hypot(tujuan[0]-this.x,tujuan[1]-this.z):0;
    const akhir=this.jalur.length===1;
    const ingin=tujuan?Math.min(1.65,akhir?Math.sqrt(2*2.4*jarak):1.65):0;
    this.cepat=redam(this.cepat,ingin,tujuan?5.5:9,dt);
    if(tujuan&&jarak>0) {
      const dx=tujuan[0]-this.x,dz=tujuan[1]-this.z;
      const arah=Math.atan2(dx,dz);
      this.vx=redam(this.vx,dx/jarak*this.cepat,12,dt);this.vz=redam(this.vz,dz/jarak*this.cepat,12,dt);
      this.arah=redam(this.arah,sudutDekat(this.arah,Math.atan2(this.vx,this.vz)),8,dt);
      const laju=Math.hypot(this.vx,this.vz),s=Math.min(jarak,laju*dt);
      if(laju){this.x+=this.vx/laju*s;this.z+=this.vz/laju*s;this.langkah+=s*8;}
    } else this.arah=redam(this.arah,sudutDekat(this.arah,diam),5,dt);
  }
}
