import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dailyStreakLeaders} from '../larica-streaks.js';
import {recordSuggestion,suggestionDay,reserveSuggestion} from '../larica-quiz-queue.js';

test('classifica ofensivas válidas e expira a sequência na virada em São Paulo',()=>{
  const now=Date.parse('2026-12-14T23:59:00-03:00');
  const day=Math.floor((now-10_800_000)/86_400_000);
  const rows=[
    {id:'luan',day:day-1,streak:3},
    {id:'caio',day,streak:3},
    {id:'bruno',day,streak:4},
    {id:'igor',day,streak:2},
    {id:'nanu',day,streak:0},
    {id:'cadu',day:day-2,streak:5},
    {id:'sadano',day,streak:9},
  ];
  assert.deepEqual(dailyStreakLeaders(rows,now).map(({id})=>id),['bruno','caio','luan']);
  assert.deepEqual(dailyStreakLeaders(rows,now+60_000).map(({id})=>id),['bruno','caio','igor']);
  assert.deepEqual(dailyStreakLeaders(rows,now+86_460_000),[]);
});

test('sugestões entram nas primeiras datas livres, respeitam o dia reservado e reencaminham a pergunta que ocupava a data',()=>{
  const queue={through:109,lockedThrough:101,slots:{101:101,102:102,103:-1,107:-1,109:109}};
  const day=suggestionDay(queue,0,100);
  assert.equal(day,102);
  const {calendar,movedTo}=reserveSuggestion(queue,day);
  assert.equal(movedTo,104);
  assert.deepEqual(calendar,{through:109,lockedThrough:101,slots:{101:101,102:-1,103:-1,104:102,107:-1,109:109}});
  assert.equal(suggestionDay(calendar,0,100),104);
  assert.equal(queue.slots[102],102);
});

test('um autor pode ter sete sugestões pendentes sem publicar duas em sete dias',()=>{
  const queue={through:111,lockedThrough:101,slots:{111:-1}};
  let calendar=queue, day=0, sentDays=[];
  const published=[];
  for(let count=0;count<7;count++){
    sentDays=recordSuggestion(sentDays,105);
    day=suggestionDay(calendar,day,105);
    calendar=reserveSuggestion(calendar,day).calendar;
    published.push(day);
  }
  assert.deepEqual(published,[106,113,120,127,134,141,148]);
  assert.throws(()=>recordSuggestion(sentDays,111),/7 sugestões/);
  assert.equal(recordSuggestion(sentDays,112).at(-1),112);
});
