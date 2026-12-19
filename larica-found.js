import {memberLink} from './larica-member.js?v=20261219m';
import {action,esc,eventTime,formAction,panel,showError} from './larica-ui.js?v=20261209b';
import {prepareReportPhoto,validReportPhoto} from './report-photo.js';

// The app's sequence began at 1 after historical protocol 161.
const protocol=item=>'LSC-'+String(item.legacy===true?item.number:item.number+161).padStart(3,'0');

function foundCard(item) {
  const state=item.returned?'returned':item.claim?'claimed':'unclaimed';
  const [mark,label]={
    returned:['✓','Devolvido'],claimed:['◷','Aguardando retirada'],unclaimed:['●','Aguardando dono'],
  }[state];
  return `<button class="lc-event lc-found-card${item.hasPhoto?' lc-found-card--photo':''}" type="button" data-found="${esc(item.id)}">
    ${item.hasPhoto?'<span class="lc-found-thumb" data-found-thumb aria-hidden="true"></span>':''}
    <small>Protocolo · ${esc(protocol(item))}</small><b>${esc(item.title)}</b>
    <span class="lc-found-meta">${item.legacy===true?'':`<span>${esc(item.place)}</span>`}
      <span class="lc-found-state lc-found-state--${state}"><i aria-hidden="true">${mark}</i> ${label}</span></span><span aria-hidden="true">↗</span>
  </button>`;
}

function openFound(item,api,who,attach,loadPhoto) {
  const view=attach(panel(item.title,`<p class="lc-protocol">Protocolo ${esc(protocol(item))}</p>
    <div data-item-photo></div><div data-item-content>Carregando…</div><p role="status"></p>`));
  const status=view.dialog.querySelector('[role=status]'),target=view.dialog.querySelector('[data-item-content]');
  const photo=view.dialog.querySelector('[data-item-photo]');
  let current,closed=false;
  const report=error=>showError(status,error);
  view.cleanup(()=>{closed=true;});
  if(item.hasPhoto){
    photo.textContent='Carregando foto…';
    loadPhoto(item.id).then(image=>{
      if(closed)return;
      photo.innerHTML=`<img class="lc-found-photo" alt="${esc(item.title)}" src="${image}">`;
    }).catch(error=>{if(!closed){photo.textContent='';report(error);}});
  }
  view.cleanup(api.foundItem(item.id,row=>{
    if(!row)return;
    current=row;
    const owner=row.by===who;
    const date=row.createdAt?.toMillis?.();
    const claim=row.claim?memberLink(row.claim):'';
    target.innerHTML=`${row.legacy===true?'':`<p><b>Encontrado em</b> · ${esc(row.place)}</p>`}
      ${row.note?`<p class="lc-note">${esc(row.note)}</p>`:''}
      <p><b>Registrado por</b> · ${memberLink(row.by)}${date?' · '+esc(eventTime.format(date)):''}</p>
      <p>${row.returned?'Devolvido':claim?`${claim} reconheceu o objeto.`:'Aguardando dono'}</p>
      ${row.returned?'':owner?'<button class="lc-primary" type="button" data-returned>Marcar como devolvido</button>':
        !row.claim?'<button class="lc-primary" type="button" data-claim>É meu</button>':
        row.claim===who?'<button type="button" data-unclaim>Desfazer reivindicação</button>':''}`;
  },report));
  target.onclick=event=>{
    const button=event.target.closest('button');
    if(!button||!current)return;
    if(button.hasAttribute('data-returned')){
      if(confirm('Marcar este objeto como devolvido?'))void action(button,status,()=>api.returnFoundItem(item.id));
    } else if(button.matches('[data-claim],[data-unclaim]')){
      void action(button,status,()=>api.claimFoundItem(item.id,button.hasAttribute('data-claim')));
    }
  };
}

export function foundView(container,api,who,attach,onViewed=()=>{}) {
  container.innerHTML=`<button class="lc-found-back" type="button" data-open-section="home">← Início</button>
    <h2>Achados e Perdidos</h2>
    <p>Reconheceu um objeto? Abra o protocolo e avise quem encontrou.</p>
    <button class="lc-primary" type="button" data-register-found>Registrar objeto</button>
    <div class="lc-found-switch" role="group" aria-label="Filtrar objetos" hidden>
      <button type="button" data-found-tab="available" aria-pressed="true">Sem dono</button>
      <button type="button" data-found-tab="history" aria-pressed="false">Histórico</button>
    </div>
    <p role="status"></p><div data-found-list>Carregando…</div>`;
  const list=container.querySelector('[data-found-list]'),status=container.querySelector('[role=status]');
  const switcher=container.querySelector('.lc-found-switch');
  const photos=new Map();
  let items=[],tab='available';
  function loadPhoto(id) {
    if(!photos.has(id)){
      photos.set(id,api.foundPhoto(id).then(image=>{
        if(!validReportPhoto(image))throw Error('Foto indisponível.');
        return image;
      }).catch(error=>{photos.delete(id);throw error;}));
    }
    return photos.get(id);
  }
  function fillThumbnail(slot) {
    const id=slot.closest('[data-found]').dataset.found;
    void loadPhoto(id).then(source=>{
      if(!slot.isConnected)return;
      const img=document.createElement('img');
      img.alt='';
      img.decoding='async';
      img.src=source;
      slot.replaceChildren(img);
    }).catch(()=>{if(slot.isConnected)slot.classList.add('lc-found-thumb-unavailable');});
  }
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting||!entry.target.isConnected)continue;
      observer.unobserve(entry.target);
      fillThumbnail(entry.target);
    }
  },{root:container.closest('.lc-scroll'),rootMargin:'96px'}):null;
  container.querySelector('[data-register-found]').onclick=()=>{
    const view=attach(panel('Registrar objeto',`<form class="lc-form">
      <label>O que você encontrou?<input name="title" required maxlength="80"></label>
      <label>Onde encontrou?<input name="place" required maxlength="120"></label>
      <label>Como combinar a retirada? (opcional)<textarea name="note" maxlength="300"></textarea></label>
      <label>Foto (opcional)<input type="file" name="image" accept="image/*"></label>
      <button class="lc-primary" type="submit">Emitir protocolo</button><p role="status"></p></form>`));
    formAction(view.dialog.querySelector('form'),async fields=>{
      const title=fields.get('title').trim(),place=fields.get('place').trim();
      if(!title||!place)throw Error('Preencha o nome do objeto e onde encontrou.');
      const file=fields.get('image');
      await api.registerFoundItem(title,place,fields.get('note').trim(),file?.name?await prepareReportPhoto(file):'');
      view.close();
    });
  };
  list.onclick=event=>{
    const id=event.target.closest('[data-found]')?.dataset.found;
    const item=items.find(row=>row.id===id);
    if(item)openFound(item,api,who,attach,loadPhoto);
  };
  function draw() {
    observer?.disconnect();
    const available=items.filter(row=>!row.returned&&!row.claim);
    const claimed=items.filter(row=>!row.returned&&row.claim);
    const returned=items.filter(row=>row.returned);
    for(const button of switcher.querySelectorAll('button')){
      const primary=button.dataset.foundTab==='available';
      button.setAttribute('aria-pressed',String(button.dataset.foundTab===tab));
      button.textContent=primary?`Sem dono (${available.length})`:`Histórico (${claimed.length+returned.length})`;
    }
    const group=(title,rows)=>rows.length?`<section><h3>${title}</h3>${rows.map(foundCard).join('')}</section>`:'';
    list.innerHTML=tab==='available'
      ?available.map(foundCard).join('')||'<p class="lc-empty">Nenhum objeto aguardando dono.</p>'
      :group('Aguardando retirada',claimed)+group('Devolvidos',returned)||'<p class="lc-empty">Nenhum objeto reconhecido ou devolvido.</p>';
    for(const slot of list.querySelectorAll('[data-found-thumb]')){
      if(observer)observer.observe(slot);else fillThumbnail(slot);
    }
  }
  switcher.onclick=event=>{
    const next=event.target.closest('[data-found-tab]')?.dataset.foundTab;
    if(!next||next===tab)return;
    tab=next;
    draw();
  };
  const stop=api.foundItems((rows,confirmed=true)=>{
    items=rows;
    switcher.hidden=false;
    status.textContent='';
    draw();
    if(confirmed)onViewed();
  },error=>{switcher.hidden=true;list.textContent='';showError(status,error);});
  return ()=>{observer?.disconnect();stop();};
}
