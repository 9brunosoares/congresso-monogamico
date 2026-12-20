import {memberLink} from './larica-member.js?v=20261219m';
import {esc, name, picture, eventTime, showError, action, formAction, panel, fileForm} from './larica-ui.js?v=20261209b';
import {prepareReportPhoto, validReportPhoto} from './report-photo.js';
import {normalizeHttpsLink} from './official-links.js?v=20261209d';
import {allDayLabel,calendarDay,calendarLabel,calendarMonth,eventHour,eventsOnDay,monthMarkup} from './larica-calendar.js?v=20261210j';
import {homeMarkup} from './larica-home.js?v=20261219q';
import {newPoll,openPoll,pollCard} from './larica-polls.js?v=20261210i';
import {mountChatSummary} from './larica-chat-summary.js?v=20261219m';
import {mountDailyStreaks} from './larica-streaks.js?v=20261219m';

const places={map:'No mapa',smoking:'No fumódromo',gone:'Já foi embora'};
const stamp = value => value?.toMillis?.() || 0;
const dateInput = value => value?new Date(value-3*3600000).toISOString().slice(0,16):'';
const parseDate = value => Date.parse(value+':00-03:00');
const DAY=86_400_000;

function mapMode(event,now) {
  if(event.withMap!==true||!(event.end>event.start)||now>=event.end)return '';
  return now>=event.start?'live':'preview';
}

function eventLink(input) {
  const url=normalizeHttpsLink(input);
  if(!url)return '';
  const canonical=new URL(url).href;
  if(canonical.length>2000)throw Error('O link é longo demais.');
  return canonical;
}

function eventCard(event,label) {
  return `<button class="lc-event" type="button" data-event="${esc(event.id)}">
    <small>${esc(label)}${event.tentative?' · Em planejamento':''}</small><b>${esc(event.title)}</b>${event.place?`<span>${esc(event.place)}</span>`:''}<span aria-hidden="true">↗</span>
  </button>`;
}

export function plannerView(container,api,who,photos,attach,section) {
  const home=section==='home';
  container.innerHTML=home?`<section class="lc-streaks" aria-label="Ofensivas da Pergunta do Dia" data-streaks hidden></section>
    <section class="lc-chat-board" aria-label="Top e Bottom do WhatsApp" data-chat-board></section>
    <p role="status"></p><div data-home>Carregando…</div>`:`
    <div class="lc-section"><h2>Agenda</h2><div class="lc-actions">
      <button class="lc-primary" type="button" data-add>Marcar rolê</button><button type="button" data-new-proposal>Ver quem anima</button>
    </div></div>
    <p role="status"></p>
    <div data-proposals></div>
    <section class="lc-calendar" aria-label="Calendário da agenda">
      <div class="lc-calendar-nav">
        <button type="button" data-month="-1" aria-label="Mês anterior">‹</button>
        <button type="button" data-today>Hoje</button>
        <button type="button" data-month="1" aria-label="Próximo mês">›</button>
      </div>
      <div data-calendar></div>
    </section>
    <section class="lc-calendar-events" aria-label="Eventos do dia selecionado">
      <h3 data-date-heading aria-live="polite"></h3>
      <div data-events>Carregando…</div>
    </section>
    <div data-event-radar></div>`;
  const homeSlot=container.querySelector('[data-home]');
  const calendar=container.querySelector('[data-calendar]');
  const list=container.querySelector('[data-events]');
  const heading=container.querySelector('[data-date-heading]');
  const status=container.querySelector('[role=status]');
  const proposalsSlot=container.querySelector('[data-proposals]');
  const radar=container.querySelector('[data-event-radar]');
  const chatBoard=home?container.querySelector('[data-chat-board]'):null;
  let events=[],proposals=[];
  let day=calendarDay(),month=calendarMonth(day),loaded=false,lastHome='';
  let ticketId,stopTicket,confirmed=false;
  function showStamp() {
    const stamp=homeSlot.querySelector('.lc-ticket-stamp');
    if(stamp)stamp.hidden=!confirmed;
  }
  function syncTicket() {
    const id=homeSlot.querySelector('.lc-ticket-stamp')?homeSlot.querySelector('.lc-ticket-event').dataset.event:undefined;
    if(id!==ticketId){
      stopTicket?.();
      ticketId=id;
      confirmed=false;
      const update=value=>{
        if(ticketId===id){confirmed=value;showStamp();}
      };
      stopTicket=id?api.myRsvp(id,update,()=>update(false)):undefined;
    }
    showStamp();
  }
  function draw() {
    if(home){
      if(!loaded)return;
      const markup=homeMarkup(events,Date.now(),eventCard,proposals[0]);
      if(markup!==lastHome){
        homeSlot.innerHTML=markup;
        homeSlot.querySelector('[data-home-chat-board]').append(chatBoard);
        lastHome=markup;
        syncTicket();
      }
      return;
    }
    proposalsSlot.innerHTML=proposals.length?`<section aria-label="Propostas de rolê">${proposals.map(pollCard).join('')}</section>`:'';
    calendar.innerHTML=monthMarkup(events,month,day,calendarDay());
    heading.textContent=calendarLabel.format(day);
    if(!loaded)return;
    const items=eventsOnDay(events,day);
    list.innerHTML=items.length?items.map(event=>eventCard(event,event.allDay?'Dia inteiro':calendarDay(event.start)===day?eventHour.format(event.start):'Continuação')).join('')
      :'<p class="lc-empty">Nada marcado para este dia.</p>';
    const now=Date.now(),today=calendarDay(now);
    const eligible=events.filter(event=>event.end>event.start?event.end>now:calendarDay(event.start)>=today);
    const recentTime=event=>stamp(event.createdAt||event.updatedAt);
    const isRecent=event=>recentTime(event)>=now-7*DAY;
    const upcoming=eligible.filter(event=>calendarDay(event.start)<=today+30*DAY);
    const recent=eligible.filter(event=>calendarDay(event.start)>today+30*DAY&&isRecent(event))
      .sort((a,b)=>recentTime(b)-recentTime(a));
    const cards=rows=>rows.map(event=>{
      const date=event.allDay?allDayLabel(event):eventTime.format(event.start);
      const tag=isRecent(event)?(event.createdAt?' · Novo':' · Atualizado recentemente'):'';
      return eventCard(event,date+tag);
    }).join('');
    radar.innerHTML=`<section class="lc-agenda-radar"><h3>Rolês no radar</h3>
      ${upcoming.length?`<h4>Nos próximos dias</h4>${cards(upcoming)}`:''}
      ${recent.length?`<h4>Mais novidades na agenda</h4>${cards(recent)}`:''}
      ${upcoming.length||recent.length?'':'<p class="lc-empty">Nenhum rolê próximo ou recente por enquanto.</p>'}</section>`;
  }
  function edit(previous,proposal) {
    const date=previous?dateInput(previous.start):home?'':new Date(day).toISOString().slice(0,10)+'T19:00';
    const view=attach(panel(previous?'Editar evento':'Novo evento',`<form class="lc-form">
      <label>Nome do evento<input name="title" required maxlength="120" value="${esc(previous?.title??proposal?.question.slice(0,120))}"></label>
      <label class="lc-map-choice"><input type="checkbox" name="allDay" ${previous?.allDay?'checked':''}> Dia inteiro</label>
      <label data-timed>Início em São Paulo<input name="date" type="datetime-local" value="${date}"></label>
      <label data-full-day>Primeiro dia<input name="firstDay" type="date" value="${date.slice(0,10)}"></label>
      <label data-full-day>Último dia<input name="lastDay" type="date" value="${previous?.allDay?dateInput(previous.end-1).slice(0,10):date.slice(0,10)}"></label>
      <label class="lc-map-choice"><input type="checkbox" name="tentative" ${previous?.tentative?'checked':''}> Em planejamento · receber interessados</label>
      <label>Local<input name="place" maxlength="160" value="${esc(previous?.place)}"></label>
      <label>Detalhes<textarea name="note" maxlength="600">${esc(previous?.note)}</textarea></label>
      <label>Etapas (opcional)<textarea name="stages" rows="2" maxlength="490" placeholder="Uma por linha, por exemplo Esquenta e Festa">${esc(previous?.stages?.join('\n'))}</textarea></label>
      <label>Link do evento (opcional)<input name="url" type="url" inputmode="url" autocomplete="url" placeholder="https://" maxlength="2000" value="${esc(previous?.url)}"></label>
      <label class="lc-map-choice" data-timed><input type="checkbox" name="withMap" ${previous?.withMap===true?'checked':''}> Evento com mapa</label>
      <label data-timed><span data-end-label>Fim em São Paulo</span><input name="end" type="datetime-local" value="${dateInput(previous?.end)}"></label>
      <button class="lc-primary" type="submit">Salvar evento</button><p role="status"></p></form>`));
    const form=view.dialog.querySelector('form'),toggle=form.elements.withMap,endField=form.elements.end;
    function updateEnd() {
      const allDay=form.elements.allDay.checked;
      for(const label of form.querySelectorAll('[data-timed],[data-full-day]')){
        label.hidden=label.hasAttribute('data-timed')?allDay:!allDay;
        label.querySelector('input').disabled=label.hidden;
      }
      form.elements.date.required=!allDay;
      form.elements.firstDay.required=allDay;
      form.elements.lastDay.required=allDay;
      endField.required=!allDay&&toggle.checked;
      form.querySelector('[data-end-label]').textContent=toggle.checked?'Fim em São Paulo':'Fim em São Paulo (opcional)';
    }
    toggle.onchange=updateEnd;
    form.elements.allDay.onchange=updateEnd;
    updateEnd();
    formAction(form,async fields=>{
      const allDay=fields.has('allDay'),tentative=fields.has('tentative');
      const title=fields.get('title').trim(),start=parseDate(allDay?fields.get('firstDay')+'T00:00':fields.get('date'));
      const withMap=fields.has('withMap');
      const end=allDay?parseDate(fields.get('lastDay')+'T00:00')+DAY:fields.get('end')?parseDate(fields.get('end')):null;
      if(!title||!Number.isSafeInteger(start)||start<=0||start>=4133980800000)throw Error('Confira o nome e a data.');
      if((withMap||end!==null)&&(!Number.isSafeInteger(end)||end<=start||end>=4133980800000))throw Error('O fim precisa ser depois do início.');
      const url=eventLink(fields.get('url'));
      const stages=fields.get('stages').split('\n').map(value=>value.trim()).filter(Boolean);
      if(stages.length>6||stages.some(label=>label.length>80)||new Set(stages).size!==stages.length)
        throw Error('Use até seis etapas diferentes, com até 80 caracteres por linha.');
      await api.saveEvent({title,start,end,allDay,tentative,withMap,url,stages,place:fields.get('place').trim(),note:fields.get('note').trim()},previous,proposal?.id);
      view.close();
      if(!home&&container.contains(calendar)){
        day=calendarDay(start);
        month=calendarMonth(day);
        draw();
      }
    });
  }
  function onClick(event) {
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-add')){edit();return;}
    if(button.hasAttribute('data-new-proposal')){newPoll(api,'agenda',attach);return;}
    if(button.dataset.poll){
      const row=proposals.find(item=>item.id===button.dataset.poll);
      if(row)openPoll(row,api,'agenda',who,attach,proposal=>edit(undefined,proposal));
      return;
    }
    if(button.dataset.event){
      const selected=events.find(item=>item.id===button.dataset.event);
      if(selected)openEvent(selected);
      return;
    }
    if(button.dataset.day){
      day=Number(button.dataset.day);
      draw();
      calendar.querySelector(`[data-day="${day}"]`)?.focus({preventScroll:true});
    }else if(button.dataset.month||button.hasAttribute('data-today')){
      day=button.dataset.month?calendarMonth(month,Number(button.dataset.month)):calendarDay();
      month=calendarMonth(day);
      draw();
    }
  }
  container.addEventListener('click',onClick);
  function openEvent(event) {
    const stages=event.stages||[];
    let url='';
    try { url=eventLink(event.url); } catch {}
    const view=attach(panel(event.title,`<p>${esc(event.allDay?allDayLabel(event):eventTime.format(event.start))}${event.place?` · ${esc(event.place)}`:''}</p>
      ${event.tentative?'<p class="lc-event-plan">Em planejamento</p>':''}
      ${event.end&&!event.allDay?`<p>Até ${esc(eventTime.format(event.end))}</p>`:''}
      ${event.note?`<p class="lc-note">${esc(event.note)}</p>`:''}
      ${url?`<a class="lc-event-url" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Abrir link do evento ↗</a>`:''}
      <div class="lc-section"><h3>${event.tentative?'Interessados':stages.length?'Presença por etapa':'Presença'}</h3>
        ${stages.length?'':`<button type="button" class="lc-primary" data-rsvp disabled>${event.tentative?'Tenho interesse':'Confirmar presença'}</button>`}</div>
      ${stages.length?`<form class="lc-form lc-stage-rsvp">
        ${stages.map((label,index)=>`<label class="lc-map-choice"><input name="stage" type="checkbox" value="${index}" disabled> ${esc(label)}</label>`).join('')}
        <button class="lc-primary" type="submit" disabled>${event.tentative?'Salvar interesse':'Salvar presença'}</button><p role="status"></p></form>`:''}
      <p data-attendees>Carregando…</p>
      <div data-location-feature></div>
      ${event.by===who?'<div class="lc-actions"><button type="button" data-edit>Editar evento</button><button type="button" data-cancel>Cancelar evento</button></div>':''}
      <p role="status" data-event-status></p>`));
    const dialog=view.dialog,status=dialog.querySelector('[data-event-status]');
    const error=e=>showError(status,e);
    let going=false,savedStages;
    const rsvp=dialog.querySelector('[data-rsvp]'),rsvpForm=dialog.querySelector('.lc-stage-rsvp');
    const attendees=dialog.querySelector('[data-attendees]');
    if(rsvpForm)formAction(rsvpForm,async fields=>{
      const selected=fields.getAll('stage').map(index=>stages[Number(index)]);
      await api.setRsvp(event.id,selected.length>0,selected,event.tentative);
      rsvpForm.querySelector('[role=status]').textContent=event.tentative?'Interesse atualizado.':'Presença atualizada.';
    });
    view.cleanup(api.rsvps(event.id,rows=>{
      const mine=rows.find(row=>row.id===who);
      if(rsvpForm){
        const selected=mine?.stages||[],signature=JSON.stringify(selected);
        if(signature!==savedStages){
          savedStages=signature;
          for(const input of rsvpForm.querySelectorAll('input')){
            input.checked=selected.includes(stages[Number(input.value)]);
            input.disabled=false;
          }
          rsvpForm.querySelector('button').disabled=false;
        }
        attendees.innerHTML=stages.map(label=>{
          const people=rows.filter(row=>row.stages?.includes(label)).map(row=>memberLink(row.id));
          return `<strong>${esc(label)}</strong> · ${people.length?people.join(', '):event.tentative?'Sem interessados':'Ninguém confirmou ainda'}`;
        }).join('<br>');
        const combined=rows.filter(row=>row.going&&!row.stages).map(row=>memberLink(row.id));
        if(combined.length)attendees.insertAdjacentHTML('beforeend',`<br>Confirmaram antes das etapas: ${combined.join(', ')}`);
        return;
      }
      going=!!mine?.going;
      rsvp.disabled=false;
      rsvp.textContent=event.tentative?(going?'Retirar interesse':'Tenho interesse'):(going?'Desmarcar presença':'Confirmar presença');
      const people=rows.filter(row=>row.going).map(row=>memberLink(row.id));
      attendees.innerHTML=people.length?`${event.tentative?'Interessados':'Confirmados'} (${people.length}) · ${people.join(', ')}`
        :event.tentative?'Ninguém marcou interesse ainda.':'Ninguém confirmou ainda.';
    },error,event.tentative));
    if(rsvp)rsvp.onclick=()=>void action(rsvp,status,()=>api.setRsvp(event.id,!going,undefined,event.tentative));
    const slot=dialog.querySelector('[data-location-feature]');
    let mode='',activeStart,stopMap;
    function syncLocation() {
      const current=events.find(item=>item.id===event.id);
      if(!current||current.cancelled||!!current.tentative!==!!event.tentative){view.close();return;}
      const next=mapMode(current,Date.now());
      if(next===mode&&current.start===activeStart)return;
      stopMap?.();
      mode=next;
      activeStart=current.start;
      slot.replaceChildren();
      stopMap=mode?showLocationFeature(slot,api,who,current,photos,mode):null;
    }
    syncLocation();
    const clock=setInterval(syncLocation,1000);
    document.addEventListener('visibilitychange',syncLocation);
    view.cleanup(()=>{
      clearInterval(clock);stopMap?.();
      document.removeEventListener('visibilitychange',syncLocation);
    });
    const editButton=dialog.querySelector('[data-edit]'),cancelButton=dialog.querySelector('[data-cancel]');
    if(editButton)editButton.onclick=()=>{view.close();edit(events.find(e=>e.id===event.id)||event);};
    if(cancelButton)cancelButton.onclick=()=>void action(cancelButton,status,async()=>{
      if(!confirm('Cancelar este evento?'))return;
      await api.saveEvent({cancelled:true},events.find(item=>item.id===event.id)||event);view.close();
    });
  }
  draw();
  const stop=api.agenda(rows=>{
    events=rows.filter(event=>!event.cancelled);
    loaded=true;
    status.textContent='';
    draw();
  },error=>{
    if(!loaded)(homeSlot||list).textContent='';
    showError(status,error);
  });
  const clock=home?setInterval(draw,60_000):null;
  const stopProposals=api.polls('agenda',rows=>{proposals=rows;draw();},error=>showError(status,error));
  const stopSummary=home?mountChatSummary(chatBoard,api,photos):null;
  const stopStreaks=home?mountDailyStreaks(container.querySelector('[data-streaks]'),api,attach,photos):null;
  return ()=>{stopTicket?.();stop();stopProposals();stopSummary?.();stopStreaks?.();clearInterval(clock);container.removeEventListener('click',onClick);};
}

function locationForm(save) {
  const view=panel('Marcar minha posição',`<form class="lc-form">
    <div class="lc-actions">
      <button type="button" data-pick-photo="camera">Tirar foto</button>
      <button type="button" data-pick-photo="gallery">Escolher da galeria</button>
    </div>
    <input type="file" accept="image/*" capture="environment" name="camera" hidden>
    <input type="file" accept="image/*" name="gallery" hidden>
    <img class="lc-location-preview" alt="Sua foto de referência" hidden>
    <button type="button" data-remove-photo hidden>Remover foto</button>
    <button type="submit" class="lc-primary">Marcar posição</button>
    <p role="status"></p>
  </form>`);
  const form=view.dialog.querySelector('form'),preview=form.querySelector('img');
  const remove=form.querySelector('[data-remove-photo]'),submit=form.querySelector('[type=submit]');
  const status=form.querySelector('[role=status]');
  const choices=form.querySelectorAll('[data-pick-photo]');
  let photo;
  function showPhoto(image) {
    photo=image;
    if(image)preview.src=image;
    else preview.removeAttribute('src');
    preview.hidden=remove.hidden=!image;
  }
  for(const button of choices) {
    const input=form.elements[button.dataset.pickPhoto];
    button.onclick=()=>input.click();
    input.onchange=async()=>{
      const file=input.files[0];
      input.value='';
      if(!file)return;
      submit.disabled=remove.disabled=true;
      for(const choice of choices)choice.disabled=true;
      status.textContent='';
      try { showPhoto(await prepareReportPhoto(file)); }
      catch(error) { showError(status,error); }
      finally {
        submit.disabled=remove.disabled=false;
        for(const choice of choices)choice.disabled=false;
      }
    };
  }
  remove.onclick=()=>{showPhoto();status.textContent='';};
  formAction(form,async()=>{
    for(const choice of choices)choice.disabled=true;
    remove.disabled=true;
    try { await save(photo);view.close(); }
    finally {
      for(const choice of choices)choice.disabled=false;
      remove.disabled=false;
    }
  });
  return view;
}

function showLocationFeature(slot,api,who,event,photos,mode) {
  const live=mode==='live';
  slot.innerHTML=`<section class="lc-map">
    ${live?`<h3>Onde você está?</h3><p>Sua posição fica visível por até 4 horas, dentro do horário do evento.</p>
      <div data-map></div><div class="lc-actions">
      <button data-location="smoking" type="button">Estou no fumódromo</button>
      <button data-location="gone" type="button">Já fui embora</button></div><ul data-locations class="lc-list"></ul>`
      :'<h3>Mapa do evento</h3><div data-map></div>'}
    ${who==='igor'?fileForm('Carregar ou trocar o mapa do local'):''}
    <p role="status" data-location-status></p></section>`;
  const area=slot.firstElementChild,status=area.querySelector('[data-location-status]');
  const target=area.querySelector('[data-map]'),error=err=>showError(status,err);
  let floor,locations=[],closed=false,expiry,positionForm,photoView,draft,openPhoto;
  function draw() {
    if(closed)return;
    const hasMap=validReportPhoto(floor?.image);
    if(!live){
      target.innerHTML=hasMap
        ?`<p>A marcação de posição abre no início do evento.</p><div class="lc-floor"><img src="${floor.image}" alt="Mapa do local"></div>`
        :floor===undefined?'Carregando mapa…':'O mapa ainda não foi carregado.';
      return;
    }
    const now=Date.now();
    const active=locations.filter(position=>{
      const time=stamp(position.updatedAt);
      return time>=event.start&&now-time<4*3600000
        && (position.status!=='map'||(hasMap&&time>=stamp(floor.updatedAt)));
    });
    if(openPhoto&&!active.some(p=>p.id===openPhoto.id&&p.updatedAt.isEqual(openPhoto.updatedAt)))photoView?.close();
    if(draft&&floor!==draft.floor)positionForm?.close();
    const list=area.querySelector('[data-locations]');
    list.innerHTML=active.map(p=>`<li>${picture(p.id,photos[p.id])}
      <b class="lc-location-name">${memberLink(p.id)}<small>${places[p.status]}</small></b>
      ${p.hasPhoto===true&&p.status==='map'?`<button type="button" data-position-photo="${esc(p.id)}" aria-label="Ver foto de ${esc(name(p.id))}">Ver foto</button>`:''}</li>`).join('');
    for(const button of list.querySelectorAll('[data-position-photo]')) {
      button.onclick=async()=>{
        const position=active.find(p=>p.id===button.dataset.positionPhoto);
        const person=name(position.id);
        const view=panel(`Foto de ${person}`,'<p role="status">Carregando…</p>');
        openPhoto=position;
        photoView=view;
        view.cleanup(()=>{if(photoView===view){photoView=openPhoto=undefined;button.focus();}});
        const label=view.dialog.querySelector('[role=status]');
        try {
          const image=await api.locationPhoto(event.id,position.id,position.updatedAt);
          if(!view.dialog.open)return;
          if(!validReportPhoto(image))throw Error('Esta foto não está mais disponível.');
          label.insertAdjacentHTML('beforebegin',`<img class="lc-location-picture" src="${image}" alt="Foto da posição de ${esc(person)}">`);
          label.textContent='';
        } catch(error) { showError(label,error); }
      };
    }
    for(const button of area.querySelectorAll('[data-location]')) {
      button.setAttribute('aria-pressed',String(active.some(p=>p.id===who&&p.status===button.dataset.location)));
    }
    if(!hasMap){target.textContent=floor===undefined?'Carregando mapa…':'O mapa ainda não foi carregado.';return;}
    target.innerHTML=`<p>Toque no mapa para indicar seu lugar.</p>
      <button type="button" class="lc-floor" aria-label="Marcar minha posição no mapa">
        <img src="${floor.image}" alt="Mapa do local">${active.filter(p=>p.status==='map').map(p=>`<span class="lc-pin" title="${esc(name(p.id))}" style="left:${100*p.x}%;top:${100*p.y}%">${esc(name(p.id))}</span>`).join('')}
        ${draft?`<span class="lc-pin lc-pin-draft" aria-hidden="true" style="left:${100*draft.point.x}%;top:${100*draft.point.y}%"></span>`:''}
      </button>`;
    const map=target.querySelector('button');
    map.onclick=click=>{
      const rect=map.querySelector('img').getBoundingClientRect();
      const fraction=(coordinate,offset,size)=>Math.min(1,Math.max(0,(coordinate-offset)/size));
      const point=click.detail?{x:fraction(click.clientX,rect.left,rect.width),y:fraction(click.clientY,rect.top,rect.height)}:{x:.5,y:.5};
      draft={point,floor};
      draw();
      positionForm=locationForm(photo=>api.setLocation(event.id,'map',point,photo));
      positionForm.cleanup(()=>{
        draft=positionForm=undefined;
        draw();
        target.querySelector('button')?.focus({preventScroll:true});
      });
    };
  }
  draw();
  const stopMap=api.map(event.id,value=>{floor=value??null;draw();},error);
  const stopLocations=live?api.locations(event.id,rows=>{locations=rows;draw();},error):null;
  if(live)expiry=setInterval(draw,60000);
  for(const button of area.querySelectorAll('[data-location]')) {
    button.onclick=()=>void action(button,status,()=>api.setLocation(event.id,button.dataset.location));
  }
  const form=area.querySelector('form');
  if(form)formAction(form,async fields=>{
    await api.saveMap(event.id,await prepareReportPhoto(fields.get('image')));
    form.reset();
  });
  return ()=>{closed=true;positionForm?.close();photoView?.close();stopMap();stopLocations?.();clearInterval(expiry);};
}
