// Keep read state separate for each account on shared devices.
export function mountFoundBadge(button, api, uid) {
  const key='larica-found-seen-'+uid;
  const badge=button.querySelector('[data-found-badge]');
  let seen, rows=[], ready=false, viewing=false;
  try {
    const saved=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(saved)) seen=new Set(saved.filter(id=>typeof id==='string'));
  } catch {}

  function draw() {
    const count=ready?rows.filter(row=>!seen.has(row.id)).length:0;
    const label=count===1?'1 novo item':count+' novos itens';
    badge.hidden=count===0;
    badge.textContent=count>99?'99+':String(count);
    button.setAttribute('aria-label',count?'Achados e Perdidos, '+label:'Achados e Perdidos');
    button.title=button.getAttribute('aria-label');
  }

  function acknowledge() {
    if(!ready||!viewing||document.hidden)return;
    rememberRows();
    draw();
  }

  function rememberRows() {
    seen=new Set(rows.map(row=>row.id));
    try { localStorage.setItem(key,JSON.stringify([...seen])); } catch {}
  }

  const stop=api.foundItems((items,confirmed=true)=>{
    if(!confirmed)return;
    rows=items;
    ready=true;
    if(!seen||(viewing&&!document.hidden))rememberRows();
    draw();
  },()=>{});
  document.addEventListener('visibilitychange',acknowledge);
  return {
    show(open) {
      viewing=open;
      acknowledge();
    },
    close() {
      stop();
      document.removeEventListener('visibilitychange',acknowledge);
    },
  };
}
