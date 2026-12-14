import {CLUB_IDS} from './larica-model.js?v=20261209a';
import {esc,name} from './larica-ui.js?v=20261209b';

export function dailyStreakLeaders(rows,now=Date.now()) {
  const day=Math.floor((now-10_800_000)/86_400_000);
  return rows.filter(row=>CLUB_IDS.includes(row.id) && (row.day===day || row.day===day-1)
      && Number.isSafeInteger(row.streak) && row.streak>0)
    .sort((a,b)=>b.streak-a.streak || name(a.id).localeCompare(name(b.id),'pt-BR'))
    .slice(0,3);
}

export function mountDailyStreaks(slot,api) {
  let rows=[],previous='';
  function draw() {
    const leaders=dailyStreakLeaders(rows);
    const markup=leaders.length?`<h2><span aria-hidden="true">🔥</span> Ofensivas de acertos</h2>
      <ul>${leaders.map(({id,streak})=>`<li><span>${esc(name(id))}</span><b aria-label="${streak} ${streak===1?'acerto seguido':'acertos seguidos'}">${streak}</b></li>`).join('')}</ul>`:'';
    if(markup===previous)return;
    slot.innerHTML=markup;
    slot.hidden=!markup;
    previous=markup;
  }
  const stop=api.dailyStreaks(value=>{rows=value;draw();},()=>{rows=[];draw();});
  const clock=setInterval(draw,60_000);
  document.addEventListener('visibilitychange',draw);
  return ()=>{
    stop();
    clearInterval(clock);
    document.removeEventListener('visibilitychange',draw);
  };
}
