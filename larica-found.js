import {action,esc,eventTime,formAction,name,panel,showError} from './larica-ui.js?v=20261209b';
import {prepareReportPhoto,validReportPhoto} from './report-photo.js';

const protocol=item=>item.legacy===true?String(item.number):'LSC-'+String(item.number).padStart(3,'0');

function foundCard(item) {
  const state=item.returned?'Devolvido':item.claim?'Reconhecido':'Aguardando dono';
  return `<button class="lc-event lc-found-card" type="button" data-found="${esc(item.id)}">
    <small>Protocolo · ${esc(protocol(item))}</small><b>${esc(item.title)}</b>
    <span>${item.legacy===true?'':esc(item.place)+' · '}${state}</span><span aria-hidden="true">↗</span>
  </button>`;
}

export function openFound(item,api,who,attach) {
  const view=attach(panel(item.title,`<p class="lc-protocol">Protocolo ${esc(protocol(item))}</p>
    <div data-item-photo></div><div data-item-content>Carregando…</div><p role="status"></p>`));
  const status=view.dialog.querySelector('[role=status]'),target=view.dialog.querySelector('[data-item-content]');
  const photo=view.dialog.querySelector('[data-item-photo]');
  let current,closed=false;
  const report=error=>showError(status,error);
  view.cleanup(()=>{closed=true;});
  if(item.hasPhoto){
    photo.textContent='Carregando foto…';
    api.foundPhoto(item.id).then(image=>{
      if(closed)return;
      photo.innerHTML=validReportPhoto(image)?`<img class="lc-found-photo${item.legacy===true?' lc-found-photo-legacy':''}" alt="${esc(item.title)}" src="${image}">`:'';
    }).catch(error=>{if(!closed){photo.textContent='';report(error);}});
  }
  view.cleanup(api.foundItem(item.id,row=>{
    if(!row)return;
    current=row;
    const owner=row.by===who;
    const date=row.createdAt?.toMillis?.();
    const claim=row.claim?esc(name(row.claim)):'';
    target.innerHTML=`${row.legacy===true?'':`<p><b>Encontrado em</b> · ${esc(row.place)}</p>`}
      ${row.note?`<p class="lc-note">${esc(row.note)}</p>`:''}
      <p><b>Registrado por</b> · ${esc(name(row.by))}${date?' · '+esc(eventTime.format(date)):''}</p>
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
    } else void action(button,status,()=>api.claimFoundItem(item.id,button.hasAttribute('data-claim')));
  };
}

export function foundView(container,api,who,attach) {
  container.innerHTML=`<button class="lc-found-back" type="button" data-open-section="home">← Início</button>
    <h2>Achados e Perdidos</h2>
    <p>Reconheceu um objeto? Abra o protocolo e avise quem encontrou.</p>
    <button class="lc-primary" type="button" data-register-found>Registrar objeto</button>
    <p role="status"></p><div data-found-list>Carregando…</div>`;
  const list=container.querySelector('[data-found-list]'),status=container.querySelector('[role=status]');
  let items=[];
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
    if(item)openFound(item,api,who,attach);
  };
  return api.foundItems(rows=>{
    items=rows;
    const available=rows.filter(row=>!row.returned),returned=rows.filter(row=>row.returned);
    list.innerHTML=(available.length?available.map(row=>foundCard(row)).join(''):'<p class="lc-empty">Nenhum objeto aguardando retirada.</p>')
      +(returned.length?`<details class="lc-found-history"><summary>Devolvidos (${returned.length})</summary>${returned.map(row=>foundCard(row)).join('')}</details>`:'');
  },error=>{list.textContent='';showError(status,error);});
}
