import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calendarDay,calendarMonth,eventsOnDay,monthMarkup} from '../larica-calendar.js';
import {homeMarkup} from '../larica-home.js';

const sp = (date,time='00:00') => Date.parse(`${date}T${time}:00-03:00`);

test('agenda usa o dia de São Paulo e navega pela virada do ano',()=>{
  assert.equal(calendarDay(Date.parse('2027-01-01T02:59Z')),Date.UTC(2026,11,31));
  assert.equal(calendarDay(Date.parse('2027-01-01T03:00Z')),Date.UTC(2027,0,1));
  assert.equal(calendarMonth(Date.UTC(2026,11,31),1),Date.UTC(2027,0,1));
  assert.equal(calendarMonth(Date.UTC(2027,0,15),-1),Date.UTC(2026,11,1));
});

test('viagem marca todos os dias e o término à meia-noite não ocupa o dia seguinte',()=>{
  const trip={start:sp('2026-12-30','21:00'),end:sp('2027-01-03')};
  const party={start:sp('2026-12-31','22:00'),end:sp('2027-01-01','09:00')};
  const lunch={start:sp('2027-01-02','12:00')};
  const events=[trip,party,lunch];
  assert.deepEqual(eventsOnDay(events,Date.UTC(2027,0,1)),[trip,party]);
  assert.deepEqual(eventsOnDay(events,Date.UTC(2027,0,2)),[trip,lunch]);
  assert.deepEqual(eventsOnDay(events,Date.UTC(2027,0,3)),[]);
  const markup=monthMarkup(events,Date.UTC(2027,0,1),Date.UTC(2027,0,1),Date.UTC(2027,0,2));
  assert.equal((markup.match(/data-day=/g)||[]).length,31);
  assert.match(markup,/1 de janeiro de 2027, 2 eventos" aria-pressed="true"/);
  assert.match(markup,/2 de janeiro de 2027, 2 eventos" aria-pressed="false" aria-current="date"/);
});

test('a Home destaca o próximo evento ou o evento em curso, e mantém os próximos na sequência',()=>{
  const party={id:'festa',title:'Festa <da Firma>',start:sp('2026-12-11','22:00'),end:sp('2026-12-12','10:00')};
  const lunch={id:'almoco',title:'Almoço',start:sp('2026-12-12','12:00')};
  const rows=[party,lunch];
  const card=event=>`[card:${event.id}]`;
  const before=homeMarkup(rows,sp('2026-12-10'),card);
  assert.match(before,/Próximo rolê/);
  assert.match(before,/Festa &lt;da Firma&gt;/);
  assert.match(before,/\[card:almoco\]/);
  assert.match(homeMarkup(rows,sp('2026-12-12','09:00'),card),/Acontecendo agora/);
  assert.match(homeMarkup(rows,sp('2026-12-12','10:00'),card),/data-event="almoco"/);
  assert.match(homeMarkup(rows,sp('2026-12-13'),card),/Marcar um rolê/);
});
