import {action,esc,panel} from './larica-ui.js?v=20261209b';
import {quizDay} from './larica-quiz-queue.js?v=20261214b';

const launchDay=Date.parse('2026-12-10T00:00:00Z')/86_400_000;
const luanRetryDay=Date.parse('2026-12-11T00:00:00Z')/86_400_000;

export function mountDailyQuiz(api,uid,attach,{startDay=launchDay,who}={}) {
  let closed=false,checkedDay,activeView;

  async function checkDay() {
    const day=quizDay();
    if(closed||document.hidden||checkedDay===day)return;
    checkedDay=day;
    activeView?.close();
    if(day<startDay)return;
    const key=`larica-quiz-seen-${uid}`;
    const seenKey=who==='luan'&&day===luanRetryDay?`${key}-retry`:key;
    try{if(localStorage.getItem(seenKey)===String(day))return;}catch{}
    let data;
    try{data=await api.dailyQuestion(day);}
    catch{checkedDay=undefined;return;}
    if(closed||day!==quizDay())return;
    if(document.hidden){checkedDay=undefined;return;}
    if(!data.question||data.answered)return;
    const {question}=data;
    const view=attach(panel('Pergunta do dia',`
      <p class="lc-question-prompt">${esc(question.prompt)}</p>
      <div class="lc-question-choices">${question.choices.map((label,index)=>
        `<button type="button" data-question-choice="${index}">${esc(label)}</button>`).join('')}</div>
      <p role="status" class="lc-question-status"></p>`));
    activeView=view;
    try{
      localStorage.setItem(seenKey,String(day));
      if(seenKey!==key)localStorage.setItem(key,String(day));
    }catch{}
    const choices=view.dialog.querySelector('.lc-question-choices');
    const status=view.dialog.querySelector('[role=status]');
    let timer;
    view.cleanup(()=>{clearTimeout(timer);if(activeView===view)activeView=undefined;});
    choices.onclick=event=>{
      const button=event.target.closest('[data-question-choice]');
      if(!button)return;
      void action(button,status,async()=>{
        const buttons=[...choices.querySelectorAll('button')];
        for(const other of buttons)if(other!==button)other.disabled=true;
        try{
          const result=await api.answerDailyQuestion(day,Number(button.dataset.questionChoice),question.correct);
          if(!view.dialog.open)return;
          const correct=result.streak>0;
          const reply=correct
            ? result.streak>1?`Parabéns! ${result.streak} strikes seguidos 🔥`:'Parabéns, você acertou! 🎉'
            : `Quase! A resposta certa era ${question.choices[question.correct]}.`;
          status.textContent=reply;
          status.classList.toggle('is-correct',correct);
          if(correct){
            choices.replaceChildren();
            timer=setTimeout(()=>view.close(),2600);
          }else{
            choices.innerHTML='<button type="button" data-question-done>Fechar</button>';
            const done=choices.querySelector('button');
            done.onclick=()=>view.close();
            done.focus();
          }
        }finally{for(const other of buttons)if(other!==button)other.disabled=false;}
      });
    };
  }

  document.addEventListener('visibilitychange',checkDay);
  window.addEventListener('online',checkDay);
  const clock=setInterval(checkDay,60_000);
  void checkDay();
  return ()=>{
    closed=true;
    clearInterval(clock);
    activeView?.close();
    document.removeEventListener('visibilitychange',checkDay);
    window.removeEventListener('online',checkDay);
  };
}
