import {esc, name, picture, eventTime, showError, action, formAction, panel, fileForm} from './larica-ui.js?v=20261209b';
import {prepareReportPhoto, validReportPhoto} from './report-photo.js';

const places={map:'No mapa',smoking:'No fumódromo',gone:'Já foi embora'};
const stamp = value => value?.toMillis?.() || 0;

export function agendaView(container,api,who,photos,attach) {
  container.innerHTML='<div class="lc-section"><h2>Agenda</h2><button class="lc-primary" type="button" data-add>Novo evento</button></div><p role="status"></p><div data-events>Carregando…</div>';
  const list=container.querySelector('[data-events]');
  let events=[];
  function edit(previous) {
    const date=previous?new Date(previous.start-3*3600000).toISOString().slice(0,16):'';
    const view=attach(panel(previous?'Editar evento':'Novo evento',`<form class="lc-form">
      <label>Nome do evento<input name="title" required maxlength="120" value="${esc(previous?.title)}"></label>
      <label>Data e hora em São Paulo<input name="date" required type="datetime-local" value="${date}"></label>
      <label>Local<input name="place" maxlength="160" value="${esc(previous?.place)}"></label>
      <label>Detalhes<textarea name="note" maxlength="600">${esc(previous?.note)}</textarea></label>
      <button class="lc-primary" type="submit">Salvar evento</button><p role="status"></p></form>`));
    formAction(view.dialog.querySelector('form'),async fields=>{
      const title=fields.get('title').trim(),start=Date.parse(fields.get('date')+':00-03:00');
      if(!title||!Number.isSafeInteger(start)||start<=0||start>=4133980800000)throw Error('Confira o nome e a data.');
      await api.saveEvent({title,start,place:fields.get('place').trim(),note:fields.get('note').trim()},previous);
      view.close();
    });
  }
  container.querySelector('[data-add]').onclick=()=>edit();
  list.onclick=event=>{
    if(!event.target.closest('[data-event]'))return;
    const selected=events.find(item=>item.id===event.target.closest('[data-event]').dataset.event);
    if(selected&&!selected.cancelled) openEvent(selected);
  };
  function openEvent(event) {
    const view=attach(panel(event.title,`<p>${esc(eventTime.format(event.start))}${event.place?` · ${esc(event.place)}`:''}</p>
      ${event.note?`<p class="lc-note">${esc(event.note)}</p>`:''}
      <div class="lc-section"><h3>Presença</h3><button type="button" class="lc-primary" data-rsvp disabled>Confirmar presença</button></div>
      <p data-attendees>Carregando…</p>
      <div class="lc-map">
        <h3>Onde você está?</h3><p>Compartilhe sua posição quando quiser. Ela aparece no evento por até 4 horas.</p>
        <div data-map></div><div class="lc-actions">
          <button data-location="smoking" type="button">Estou no fumódromo</button>
          <button data-location="gone" type="button">Já fui embora</button>
        </div><ul data-locations class="lc-list"></ul>
        ${who==='igor'?fileForm('Carregar ou trocar o mapa do local'):''}
      </div>
      ${event.by===who?'<div class="lc-actions"><button type="button" data-edit>Editar evento</button><button type="button" data-cancel>Cancelar evento</button></div>':''}
      <p role="status" data-event-status></p>`));
    const dialog=view.dialog,status=dialog.querySelector('[data-event-status]');
    const error=e=>showError(status,e);
    let going=false, floor=null, locations=[];
    const rsvp=dialog.querySelector('[data-rsvp]');
    view.cleanup(api.rsvps(event.id,rows=>{
      going=rows.some(row=>row.id===who&&row.going);
      rsvp.disabled=false;
      rsvp.textContent=going?'Desmarcar presença':'Confirmar presença';
      const people=rows.filter(row=>row.going).map(row=>name(row.id));
      dialog.querySelector('[data-attendees]').textContent=people.length?`Confirmados (${people.length}) · ${people.join(', ')}`:'Ninguém confirmou ainda.';
    },error));
    rsvp.onclick=()=>void action(rsvp,status,()=>api.setRsvp(event.id,!going));
    function showMap() {
      const active=locations.filter(p=>Date.now()-stamp(p.updatedAt)<4*3600000
        && (p.status!=='map'||(floor&&stamp(p.updatedAt)>=stamp(floor.updatedAt))));
      dialog.querySelector('[data-locations]').innerHTML=active.map(p=>`<li>${picture(p.id,photos[p.id])}<b>${esc(name(p.id))}</b><span>${places[p.status]}</span></li>`).join('');
      for(const button of dialog.querySelectorAll('[data-location]')) {
        button.setAttribute('aria-pressed',String(active.some(p=>p.id===who&&p.status===button.dataset.location)));
      }
      const target=dialog.querySelector('[data-map]');
      if(!validReportPhoto(floor?.image)){target.textContent='O mapa ainda não foi carregado.';return;}
      target.innerHTML=`<p>Toque no mapa para indicar seu lugar.</p>
        <button type="button" class="lc-floor" aria-label="Marcar minha posição no mapa">
          <img src="${floor.image}" alt="Mapa do local">${active.filter(p=>p.status==='map').map(p=>`<span class="lc-pin" title="${esc(name(p.id))}" style="left:${100*p.x}%;top:${100*p.y}%">${esc(name(p.id))}</span>`).join('')}
        </button>`;
      const map=target.querySelector('button');
      map.onclick=click=>{
        const rect=map.querySelector('img').getBoundingClientRect();
        const fraction=(coordinate,offset,size)=>Math.min(1,Math.max(0,(coordinate-offset)/size));
        const point=click.detail?{x:fraction(click.clientX,rect.left,rect.width),y:fraction(click.clientY,rect.top,rect.height)}:{x:.5,y:.5};
        void action(map,status,()=>api.setLocation(event.id,'map',point));
      };
    }
    view.cleanup(api.map(event.id,value=>{floor=value;showMap();},error));
    view.cleanup(api.locations(event.id,rows=>{locations=rows;showMap();},error));
    const expiry=setInterval(showMap,60000);view.cleanup(()=>clearInterval(expiry));
    for(const button of dialog.querySelectorAll('[data-location]')) {
      button.onclick=()=>void action(button,status,()=>api.setLocation(event.id,button.dataset.location));
    }
    if(who==='igor')formAction(dialog.querySelector('form'),async fields=>{
      await api.saveMap(event.id,await prepareReportPhoto(fields.get('image')));
      dialog.querySelector('form').reset();
    });
    const editButton=dialog.querySelector('[data-edit]'),cancelButton=dialog.querySelector('[data-cancel]');
    if(editButton)editButton.onclick=()=>{view.close();edit(events.find(e=>e.id===event.id)||event);};
    if(cancelButton)cancelButton.onclick=()=>void action(cancelButton,status,async()=>{
      if(!confirm('Cancelar este evento?'))return;
      await api.saveEvent({cancelled:true},event);view.close();
    });
  }
  return api.agenda(rows=>{
    events=rows;
    const active=rows.filter(event=>!event.cancelled);
    const now=Date.now(),soon=active.filter(event=>event.start>=now-8*3600000),past=active.filter(event=>!soon.includes(event)).reverse();
    const cards=items=>items.map(event=>`<button class="lc-event" type="button" data-event="${esc(event.id)}"><small>${esc(eventTime.format(event.start))}</small><b>${esc(event.title)}</b>${event.place?`<span>${esc(event.place)}</span>`:''}<span aria-hidden="true">↗</span></button>`).join('');
    list.innerHTML=(soon.length?cards(soon):'<p class="lc-empty">Nada marcado por enquanto.</p>')+(past.length?`<details><summary>Eventos passados</summary>${cards(past)}</details>`:'');
  },error=>showError(container.querySelector('[role=status]'),error));
}
