// Dua halaman utama mempertahankan node Chat/Rumah, draf, gulir, dan scene.
(() => {
  const $=id=>document.getElementById(id),menu=$('pemilih-halaman'),logo=$('btn-logo');
  const pop=window.buatPopoverTertambat(menu,logo);let kini='chat',gulirChat=0;
  history.scrollRestoration='manual';
  history.replaceState({...history.state,lifiHalaman:'chat'},'');
  function pilih(kunci,rekam=true){
    if(!['chat','rumah'].includes(kunci))return;
    if(kunci==='rumah'&&!window.bolehLihatRumahLifi?.())return;
    pop.tutup(false,true);if(kini===kunci)return;
    if(kini==='chat')gulirChat=$('chat-messages').scrollTop;
    kini=kunci;
    $('tab-chat').classList.toggle('hidden',kunci!=='chat');$('tab-chat').inert=kunci!=='chat';
    $('agent-modal').classList.toggle('hidden',kunci!=='rumah');
    $('app').dataset.halaman=kunci;$('halaman-label').textContent=kunci==='rumah'?'Rumah':'Chat';
    menu.querySelectorAll('[data-halaman]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.halaman===kunci)));
    if(rekam)history.pushState({...history.state,lifiHalaman:kunci},'');
    window.saatHalamanLifi?.(kunci);
    if(kunci==='chat')$('chat-messages').scrollTop=gulirChat;
    const tujuan=kunci==='rumah'?$('agent-modal'):$('tab-chat');tujuan.tabIndex=-1;tujuan.focus({preventScroll:true});
  }
  logo.addEventListener('click',()=>{if(!$('lock-screen-overlay').classList.contains('hidden'))return;
    $('btn-ke-agent').hidden=!window.bolehLihatRumahLifi?.();pop.ganti();if(menu.open)menu.querySelector('[aria-checked=true]')?.focus({preventScroll:true});});
  menu.addEventListener('click',e=>{const b=e.target.closest('[data-halaman]');if(b)pilih(b.dataset.halaman);});
  menu.addEventListener('keydown',e=>{
    if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();
    const a=[...menu.querySelectorAll('[data-halaman]')].filter(b=>!b.hidden&&getComputedStyle(b).display!=='none');const i=a.indexOf(document.activeElement);
    const n=e.key==='Home'?0:e.key==='End'?a.length-1:(i+(e.key==='ArrowDown'?1:a.length-1))%a.length;a[n]?.focus();
  });
  window.addEventListener('popstate',e=>pilih(e.state?.lifiHalaman==='rumah'?'rumah':'chat',false));
  window.halamanLifi={pilih,get aktif(){return kini;},reset(){pilih('chat',false);history.replaceState({...history.state,lifiHalaman:'chat'},'');pop.tutup(false,true);}};
})();
