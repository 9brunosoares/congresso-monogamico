import {CLUB_IDS} from './larica-model.js?v=20261209a';
import {esc,formAction,name,panel} from './larica-ui.js?v=20261209b';
import {quizDate,quizDay} from './larica-quiz-queue.js?v=20261214b';

export function dailyStreakLeaders(rows,now=Date.now()) {
  const day=quizDay(now);
  return rows.filter(row=>CLUB_IDS.includes(row.id) && (row.day===day || row.day===day-1)
      && Number.isSafeInteger(row.streak) && row.streak>0)
    .sort((a,b)=>b.streak-a.streak || name(a.id).localeCompare(name(b.id),'pt-BR'))
    .slice(0,3);
}

function suggestionForm(api) {
  const view=panel('Sugerir pergunta',`<form class="lc-form">
    <label>Pergunta<input name="prompt" required maxlength="200"></label>
    <fieldset class="lc-quiz-suggestion"><legend>Alternativas e resposta correta</legend>
      ${[0,1,2].map((value,index)=>`<div>
        <label><span>Alternativa ${'ABC'[index]}</span><input name="choice" required maxlength="80"></label>
        <label class="lc-map-choice"><input name="correct" type="radio" value="${value}" aria-label="Alternativa ${'ABC'[index]} é a correta" required> Correta</label>
      </div>`).join('')}
    </fieldset>
    <button type="submit" class="lc-primary">Enviar sugestão</button>
    <p role="status"></p></form>`);
  const form=view.dialog.querySelector('form');
  formAction(form,async values=>{
    const prompt=values.get('prompt').trim();
    const choices=values.getAll('choice').map(choice=>choice.trim());
    if(!prompt||choices.some(choice=>!choice))throw Error('Preencha a pergunta e as três alternativas.');
    if(new Set(choices.map(choice=>choice.toLocaleLowerCase('pt-BR'))).size!==3)throw Error('As três alternativas precisam ser diferentes.');
    const day=await api.suggestDailyQuestion(prompt,choices,Number(values.get('correct')));
    view.dialog.querySelector('form').replaceWith(Object.assign(document.createElement('p'),{
      role:'status',textContent:`Sua pergunta está na fila para ${quizDate(day)}.`
    }));
  });
  return view;
}

export function mountDailyStreaks(slot,api,attach) {
  slot.innerHTML=`<div class="lc-streaks-header"><h2>Pergunta do dia</h2>
    <button type="button" data-quiz-suggestion>Sugerir pergunta</button></div><ul hidden></ul>`;
  slot.hidden=false;
  const title=slot.querySelector('h2'),list=slot.querySelector('ul');
  slot.querySelector('button').onclick=()=>attach(suggestionForm(api));
  let rows=[],previous='';
  function draw() {
    const leaders=dailyStreakLeaders(rows);
    const markup=leaders.map(({id,streak})=>`<li><span>${esc(name(id))}</span><b aria-label="${streak} ${streak===1?'acerto seguido':'acertos seguidos'}">${streak}</b></li>`).join('');
    if(markup===previous)return;
    title.innerHTML=markup?'<span aria-hidden="true">🔥</span> Ofensivas de acertos':'Pergunta do dia';
    list.innerHTML=markup;
    list.hidden=!markup;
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
