import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dailyStreakLeaders} from '../larica-streaks.js';
import {suggestionDay,reserveSuggestion} from '../larica-quiz-queue.js';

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
  const next=reserveSuggestion(queue,day);
  assert.deepEqual(next,{through:110,lockedThrough:101,slots:{101:101,102:-1,103:-1,107:-1,109:109,110:102}});
  assert.equal(suggestionDay(next,0,100),104);
  assert.equal(queue.slots[102],102);
});

test('cada pessoa aguarda a própria pergunta ir ao ar e pode aparecer de novo após sete dias',()=>{
  const queue={through:111,lockedThrough:101,slots:{111:-1}};
  assert.throws(()=>suggestionDay(queue,106,105),{message:'Você só pode enviar uma sugestão por vez.'});
  assert.equal(suggestionDay(queue,106,106),113);
  assert.deepEqual(reserveSuggestion(queue,113).slots,{111:-1,113:-1});
});
