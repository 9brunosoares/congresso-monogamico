const DAY=86_400_000;

export const quizDay=(now=Date.now())=>Math.floor((now-10_800_000)/DAY);
export const quizDate=day=>new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long',timeZone:'UTC'}).format(day*DAY);

export function suggestionDay(queue,lastDay,today) {
  if(!queue)throw Error('A fila de perguntas ainda está sendo preparada.');
  if(lastDay>today)throw Error(`Sua pergunta já está na fila para ${quizDate(lastDay)}.`);
  const first=Math.max(today+1,queue.lockedThrough+1,lastDay+7);
  for(let day=first;day<=today+28;day++){
    if(queue.slots[day]!==-1)return day;
  }
  throw Error('A fila das próximas quatro semanas está cheia. Tente mais tarde.');
}

export function reserveSuggestion(queue,day) {
  const original=queue.slots[day];
  const slots={...queue.slots,[day]:-1};
  const through=original>0?queue.through+1:Math.max(queue.through,day);
  if(original>0)slots[through]=original;
  return {...queue,through,slots};
}
