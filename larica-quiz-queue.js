const DAY=86_400_000;

export const quizDay=(now=Date.now())=>Math.floor((now-10_800_000)/DAY);

export function recordSuggestion(sentDays,today) {
  if(sentDays.length===7&&sentDays[0]>today-7)throw Error('Você já enviou 7 sugestões nos últimos 7 dias.');
  return [...sentDays.slice(-6),today];
}

export function suggestionDay(queue,lastDay,today) {
  if(!queue)throw Error('A fila de perguntas ainda está sendo preparada.');
  let day=Math.max(today+1,queue.lockedThrough+1,lastDay+7);
  while(queue.slots[day]===-1)day++;
  return day;
}

export function reserveSuggestion(queue,day) {
  const original=queue.slots[day];
  const slots={...queue.slots,[day]:-1};
  let movedTo=0;
  if(original>0){
    movedTo=day+1;
    while(slots[movedTo]!==undefined)movedTo++;
    slots[movedTo]=original;
  }
  return {calendar:{...queue,through:Math.max(queue.through,day,movedTo),slots},movedTo};
}
