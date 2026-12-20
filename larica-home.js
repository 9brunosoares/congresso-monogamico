import {esc,eventTime} from './larica-ui.js?v=20261209b';
import {pollCard} from './larica-polls.js?v=20261210i';
import {allDayLabel} from './larica-calendar.js?v=20261210j';

const ticketDay = new Intl.DateTimeFormat('pt-BR',{day:'2-digit',timeZone:'America/Sao_Paulo'});
const ticketMonth = new Intl.DateTimeFormat('pt-BR',{month:'short',timeZone:'America/Sao_Paulo'});

export function homeMarkup(events,now,eventCard,proposal) {
  const running=events.find(event=>!event.tentative&&event.start<=now&&event.end>now);
  const upcoming=events.filter(event=>event.start>now);
  const first=running||upcoming[0];
  const queue=(running?upcoming:upcoming.slice(1)).slice(0,2);
  return `<section class="lc-home" aria-label="Início">
    <div class="lc-home-ticket">
      <div class="lc-ticket-face">
      ${first?`<div class="lc-ticket-top">
        <span>${running?'Acontecendo agora':first.tentative?'Em planejamento':'Próximo rolê'}</span>
        ${first.tentative?'':'<span class="lc-ticket-stamp" hidden>✓ Presença confirmada</span>'}
        <div class="lc-ticket-date" aria-hidden="true"><b>${ticketDay.format(first.start)}</b><small>${ticketMonth.format(first.start).replace('.','')}</small></div>
      </div>`:''}
      <h2>${first?esc(first.title):'Qual é o próximo rolê?'}</h2>
      ${first?`<p class="lc-ticket-time">${esc(first.allDay?allDayLabel(first):running?'Até '+eventTime.format(first.end):eventTime.format(first.start))}</p>
      ${first.place?`<p class="lc-ticket-place">${esc(first.place)}</p>`:''}`:''}
      </div>
      ${first?'<div class="lc-ticket-tear" aria-hidden="true"></div>':''}
      <div class="lc-ticket-actions">
        ${first?`<button class="lc-primary lc-ticket-event" type="button" data-event="${esc(first.id)}" aria-label="Ver evento: ${esc(first.title)}">Ver evento</button>`:'<button class="lc-primary" type="button" data-add>Marcar um rolê</button><button class="lc-ticket-link" type="button" data-new-proposal>Ver quem anima</button>'}
        <button class="lc-ticket-link" type="button" data-open-section="agenda">Abrir agenda <span aria-hidden="true">↗</span></button>
        ${first?'<span class="lc-ticket-bars" aria-hidden="true"></span>':''}
      </div>
    </div>
    <div data-home-chat-board></div>
    <button type="button" class="lc-memory-entry" data-open-section="memories">
      <span class="lc-memory-stack" aria-hidden="true"></span>
      <span><b>Memórias</b><small>Nosso álbum de fotos favoritas</small></span>
      <span aria-hidden="true">↗</span>
    </button>
    ${queue.length?`<section class="lc-home-queue"><h3>Em seguida</h3>${queue.map(event=>eventCard(event,event.allDay?allDayLabel(event):eventTime.format(event.start))).join('')}</section>`:''}
    ${proposal?`<div class="lc-home-notices">${pollCard(proposal)}</div>`:''}
    <div class="lc-home-links">
      <button class="lc-home-chat" type="button" data-open-section="chat">Chat anônimo <span aria-hidden="true">↗</span></button>
      <button class="lc-home-games" type="button" data-open-section="games">Jogos <span aria-hidden="true">↗</span></button>
    </div>
  </section>`;
}
