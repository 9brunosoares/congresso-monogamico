const DAY=86_400_000;

export const quizDay=(now=Date.now())=>Math.floor((now-10_800_000)/DAY);

export function suggestionDay(queue,lastDay,today) {
  if(!queue)throw Error('A fila de perguntas ainda está sendo preparada.');
  if(lastDay>today)throw Error('Você só pode enviar uma sugestão por vez.');
  const first=Math.max(today+1,queue.lockedThrough+1,lastDay+7);
  for(let day=first;day<=today+28;day++){
    if(queue.slots[day]!==-1)return day;
  }
  throw Error('A fila está cheia. Tente mais tarde.');
}

export function reserveSuggestion(queue,day) {
  const original=queue.slots[day];
  const slots={...queue.slots,[day]:-1};
  const through=original>0?queue.through+1:Math.max(queue.through,day);
  if(original>0)slots[through]=original;
  return {...queue,through,slots};
}
