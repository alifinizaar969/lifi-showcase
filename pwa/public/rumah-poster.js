// Satu putaran acak tanpa duplikat, dan tanpa mengulang poster terakhir lintas putaran.
(() => {
  const berkas=['album-1.jpg','album-2.png','album-3.jpg','album-4.png'];let cadangan={sisa:[],terakhir:-1};
  window.posterRumah={
    url:i=>'/rumah/poster/'+berkas[i],
    berikut(storage,acak=Math.random){
      let d=cadangan;
      try{const v=JSON.parse(storage.getItem('lifi_poster_v1'));if(v&&Array.isArray(v.sisa)&&new Set(v.sisa).size===v.sisa.length&&v.sisa.every(n=>Number.isInteger(n)&&n>=0&&n<4)&&Number.isInteger(v.terakhir)&&v.terakhir>=0&&v.terakhir<4&&!v.sisa.includes(v.terakhir))d=v;}catch{/* Penyimpanan diblokir: urutan dalam sesi tetap bekerja. */}
      let q=[...d.sisa];if(!q.length){q=[0,1,2,3];for(let i=3;i>0;i--){const j=Math.floor(acak()*(i+1));[q[i],q[j]]=[q[j],q[i]];}if(q[0]===d.terakhir)[q[0],q[1]]=[q[1],q[0]];}
      const i=q.shift();cadangan={sisa:q,terakhir:i};try{storage.setItem('lifi_poster_v1',JSON.stringify(cadangan));}catch{}
      return i;
    },
  };
})();
