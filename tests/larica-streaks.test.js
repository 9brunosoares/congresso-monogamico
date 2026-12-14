import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dailyStreakLeaders} from '../larica-streaks.js';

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
