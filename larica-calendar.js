import {esc} from './larica-ui.js?v=20261209b';

const DAY = 86_400_000;
const SAO_PAULO_OFFSET = 10_800_000;
const weekdays = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const monthFormat = new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
export const calendarLabel = new Intl.DateTimeFormat('pt-BR',{dateStyle:'full',timeZone:'UTC'});
export const eventHour = new Intl.DateTimeFormat('pt-BR',{timeStyle:'short',timeZone:'America/Sao_Paulo'});
const fullDate = new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Sao_Paulo'});

export function allDayLabel(event) {
  const last=event.end-1;
  return calendarDay(event.start)===calendarDay(last)?fullDate.format(event.start):fullDate.formatRange(event.start,last);
}

// Civil dates use UTC midnight as a date key. Event times keep the agenda's São Paulo offset.
export function calendarDay(time=Date.now()) {
  return Math.floor((time-SAO_PAULO_OFFSET)/DAY)*DAY;
}

export function calendarMonth(day,offset=0) {
  const date=new Date(day);
  return Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+offset,1);
}

export function eventsOnDay(events,day) {
  const start=day+SAO_PAULO_OFFSET;
  return events.filter(event=>event.start<start+DAY && (event.end>event.start?event.end>start:event.start>=start));
}

export function monthMarkup(events,month,selected,today) {
  const firstWeekday=new Date(month).getUTCDay();
  const days=(calendarMonth(month,1)-month)/DAY;
  const padding='<span aria-hidden="true"></span>'.repeat(firstWeekday);
  const buttons=Array.from({length:days},(_,i)=>{
    const day=month+i*DAY,count=eventsOnDay(events,day).length;
    const label=calendarLabel.format(day)+(count?`, ${count} ${count===1?'evento':'eventos'}`:'');
    return `<button type="button" data-day="${day}" aria-label="${esc(label)}" aria-pressed="${day===selected}" ${day===today?'aria-current="date"':''}>
      ${i+1}${count?'<i class="lc-calendar-dot" aria-hidden="true"></i>':''}
    </button>`;
  }).join('');
  return `<h3 class="lc-calendar-month" aria-live="polite">${esc(monthFormat.format(month))}</h3>
    <div class="lc-calendar-grid" role="group" aria-label="Dias do mês">
      ${weekdays.map(label=>`<span class="lc-calendar-weekday" aria-hidden="true">${label}</span>`).join('')}
      ${padding}${buttons}
    </div>`;
}
