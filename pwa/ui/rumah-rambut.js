import {Group,Vector3,CatmullRomCurve3,BufferGeometry,Float32BufferAttribute,Color} from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Curtain di depan, lapisan wolf cut pendek dan sedikit ekor di tengkuk.
export function rambutLifi(h,kepala){
  const akar=new Group();kepala.add(akar);
  h.bola(.49,0,.23,-.065,'#422c25',akar).scale.set(1.015,.91,.72);
  // Rambut dasar di balik helai tengkuk menutup celah saat dilihat dari belakang.
  h.bola(.49,0,-.14,-.20,'#422c25',akar).scale.set(.72,.48,.43);
  const warna=['#583a30','#644236','#725044','#604035'];
  const bahan=h.material('#ffffff'),lapisan=[];bahan.vertexColors=true;
  function helai(ps,lebar,w,normal=[0,0,1],tebal=.043){
    const kurva=new CatmullRomCurve3(ps.map(p=>new Vector3(...p))),pos=[],rgb=[],idx=[],N=32,M=48;
    const warnaDasar=new Color(w);
    const kilau=new Color('#bd8c74');
    const [xAwal,yAwal,zAwal]=ps[0];
    const fase=13*xAwal+7*yAwal+17*zAwal;
    const pusatSorot=.37+.12*Math.sin(fase);
    const kekuatanSorot=.83+.17*Math.cos(fase*1.7);
    for(let i=0;i<=N;i++){
      const u=i/N,p=kurva.getPointAt(u),t=kurva.getTangentAt(u),n=new Vector3(...normal);
      const b=new Vector3().crossVectors(t,n).normalize();n.crossVectors(b,t).normalize();
      const profil=(.4+.6*Math.sin(Math.PI*Math.min(1,u*1.25)))*Math.pow(1-u,.45)+.005;
      for(let j=0;j<=M;j++){
        const a=j/M*Math.PI*2,v=Math.cos(a),s=Math.sin(a);
        // Urat memanjang bersama kurva. Kombinasi pita lebar dan garis tipis menjaga tekstur di layar kecil.
        const arah=v+.021*Math.sin(u*Math.PI*2+fase)+.014*Math.sin(v*12-fase);
        const pita=Math.cos(arah*19+fase);
        const urat=Math.cos(arah*49+fase*.6+.85*Math.sin(arah*11+fase));
        const relief=1+.045*pita+.016*urat;
        const q=p.clone().addScaledVector(b,v*lebar*profil).addScaledVector(n,s*tebal*profil*relief);
        pos.push(q.x,q.y,q.z);
        const dasar=.67+.29*Math.abs(s)+.07*pita;
        const sorot=(.025+.023*pita+.018*urat)*Math.abs(s)*Math.sin(Math.PI*u)*kekuatanSorot*Math.exp(-3*(u-pusatSorot)**2);
        rgb.push(warnaDasar.r*dasar+kilau.r*sorot,warnaDasar.g*dasar+kilau.g*sorot,warnaDasar.b*dasar+kilau.b*sorot);
        if(i<N&&j<M){const k=i*(M+1)+j;idx.push(k,k+M+1,k+1,k+1,k+M+1,k+M+2);}
      }
    }
    const geo=new BufferGeometry();geo.setAttribute('position',new Float32BufferAttribute(pos,3));geo.setAttribute('color',new Float32BufferAttribute(rgb,3));geo.setIndex(idx);geo.computeVertexNormals();lapisan.push(geo);
  }
  for(let i=0;i<13;i++){
    const a=-Math.PI/2+i*Math.PI/12,x=Math.sin(a),z=-Math.cos(a);
    const gelombang=(x<0?-1:1)*(.035+.012*(i%3));
    const batas=.045-.17*Math.abs(z)-(i%3)*.024;
    // Variasikan arah di mahkota dan ujung, dengan perubahan lebih kecil di dekat telinga.
    const tengah=1-Math.abs(x);
    const ayun=tengah*(.046*Math.cos(i*1.91)+.022*Math.sin(i*.79));
    const tinggi=tengah*.032*Math.sin(i*1.64);
    helai([[x*.1+ayun*.35,.62,z*.12-.07],[x*.32+gelombang-ayun*.7,.55+tinggi,z*.29-.09],[x*.49+gelombang+ayun,.31+tinggi,z*.41-.07],[x*.5-gelombang+ayun*.5,.16-tinggi,z*.41-.06],[x*.45-gelombang-ayun,batas,z*.34-.08],[x*.48+gelombang-ayun*.4,batas+.045+tinggi,z*.31-.08]],.101+.012*Math.sin(i*1.8),warna[i%4],[x,.12,z],.07);
    if(Math.abs(x)>.84)continue;
    // Bagian terpanjang berhenti di tengkuk, di atas garis kerah.
    const tengkuk=-.34-.055*Math.abs(z)-(i%3)*.012;
    helai([[x*.4-ayun*.65,.12+tinggi,z*.39-.06],[x*.43+gelombang+ayun,-.06+tinggi,z*.39-.06],[x*.39-gelombang+ayun*.5,-.20,z*.35-.06],[x*.31-gelombang-ayun,tengkuk+.07,z*.28-.07],[x*.38+gelombang-ayun*.45,tengkuk,z*.28-.08]],.085+.009*Math.cos(i*1.44),warna[(i+1)%4],[x,0,z],.052);
  }
  for(const s of [-1,1]){
    const p=ps=>ps.map(([x,y,z])=>[s*x,y+(s<0?.035:0),z]);
    helai(p([[.025,.558,.151],[.092,.627,.108],[.224,.611,.077],[.352,.53,.046],[.437,.423,.047],[.484,.361,.069]]),.10,warna[0],[s*.35,.8,.5],.044);
    // Kedua sisi curtain berangkat dari belahan tengah dan melengkung menjauhi wajah.
    helai(p([[.02,.54,.16],[.105,.585,.207],[.228,.551,.255],[.29,.423,.309],[.335,.31,.309],[.425,.265,.258],[.516,.288,.191],[.57,.34,.14]]),.106,warna[2],[0,0,1],.058);
    helai(p([[.035,.52,.19],[.115,.541,.253],[.202,.469,.306],[.238,.343,.339],[.285,.239,.336],[.375,.19,.3],[.463,.204,.253],[.53,.25,.2]]),.077,warna[1],[0,0,1],.049);
    helai(p([[.075,.52,.225],[.152,.513,.283],[.225,.421,.34],[.266,.289,.353],[.348,.218,.323],[.44,.215,.266],[.505,.257,.219]]),.035,warna[2],[0,0,1],.034);
    helai(p([[.15,.58,.14],[.30,.55,.2],[.41,.45,.24],[.45,.33,.23],[.53,.28,.15],[.58,.32,.073]]),.096,warna[0]);
    helai(p([[.35,.36,.13],[.47,.28,.18],[.48,.145,.20],[.53,.085,.13],[.57,.13,.04]]),.08,warna[1]);
    helai(p([[.47,.18,-.08],[.5,.088,-.087],[.48,-.025,-.092],[.54,-.055,-.08],[.57,-.02,-.13]]),.079,warna[2],[s,.1,-.15],.048);
  }
  h.benda(mergeGeometries(lapisan),bahan,0,0,0,akar);lapisan.forEach(g=>g.dispose());
  return akar;
}
