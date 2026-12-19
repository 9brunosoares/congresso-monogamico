import {action,esc,formAction,panel,showError} from './larica-ui.js?v=20261209b';

const letters=['a','b','c','d','e','f'];

export function chatPollClosesAt(row) {
  const created=row.createdAt?.toMillis();
  return Number.isFinite(created)?created+48*60*60*1000:Infinity;
}

export function newPoll(api,scope,attach) {
  const agenda=scope==='agenda';
  const view=attach(panel(agenda?'Ver quem anima':'Abrir votação',`<form class="lc-form">
    <label>Pergunta<input name="question" maxlength="160" required placeholder="${agenda?'Boliche: que dia preferes?':''}"></label>
    ${letters.map((_,index)=>`<label>Opção ${index+1}${index>1?' (opcional)':''}
      <input name="choice" maxlength="80" ${index<2?'required':''}></label>`).join('')}
    <button class="lc-primary" type="submit">Publicar votação</button><p role="status"></p></form>`));
  formAction(view.dialog.querySelector('form'),async fields=>{
    const question=fields.get('question').trim();
    const choices=fields.getAll('choice').map(value=>value.trim()).filter(Boolean);
    if(!question||choices.length<2||new Set(choices.map(value=>value.toLocaleLowerCase('pt-BR'))).size!==choices.length)
      throw Error('Escreva a pergunta e pelo menos duas opções diferentes.');
    await api.createPoll(scope,question,choices);
    view.close();
  });
}

export function pollCard(row,scope,now=Date.now()) {
  const ended=scope==='chat'&&now>=chatPollClosesAt(row);
  return `<button class="lc-event lc-poll-card${ended?' is-ended':''}" type="button" data-poll="${esc(row.id)}">
    <small>${ended?'Votação encerrada':'Votação aberta'}</small><b>${esc(row.question)}</b><span aria-hidden="true">↗</span>
  </button>`;
}

export function openPoll(row,api,scope,who,attach,convert) {
  const view=attach(panel(row.question,'<div data-choices>Carregando…</div><p role="status"></p>'));
  const target=view.dialog.querySelector('[data-choices]'),status=view.dialog.querySelector('[role=status]');
  let poll,choice,timer,voting=false,closed=false;
  const report=error=>showError(status,error);
  function draw() {
    clearTimeout(timer);
    if(closed||!poll||choice===undefined||voting)return;
    const deadline=scope==='chat'?chatPollClosesAt(poll):Infinity;
    const remaining=deadline-Date.now();
    const ended=remaining<=0;
    if(!ended&&Number.isFinite(remaining))timer=setTimeout(draw,remaining+1);
    const reveal=choice!==null||!!poll.event||ended;
    target.innerHTML=`<div class="lc-poll-options">${poll.choices.map((label,index)=>{
      const key=letters[index],count=poll.counts[key]||0;
      if(!reveal)return `<button type="button" data-choice="${key}">${esc(label)}</button>`;
      return `<div class="lc-poll-option">
        <span>${esc(label)}${choice===key?' <small>Seu voto</small>':''}</span><b>${count} ${count===1?'voto':'votos'}</b>
        <progress max="${poll.total||1}" value="${count}" aria-label="${esc(label)}"></progress></div>`;
    }).join('')}</div>
    ${ended?'<p>Votação encerrada.</p>':''}
    ${reveal?`<p>${poll.total} ${poll.total===1?'voto registrado':'votos registrados'}</p>`:''}
    ${poll.event?'<p>Esta proposta virou um evento na Agenda.</p>':''}
    ${scope==='agenda'&&poll.by===who&&!poll.event?'<button class="lc-primary" type="button" data-convert>Transformar em evento</button>':''}`;
  }
  target.onclick=event=>{
    const button=event.target.closest('button');
    if(button?.hasAttribute('data-convert')){
      view.close();
      convert(row);
    } else if(button?.dataset.choice&&!voting&&choice===null){
      void action(button,status,async()=>{
        voting=true;
        const buttons=target.querySelectorAll('button');
        for(const option of buttons)option.disabled=true;
        try{await api.votePoll(scope,row.id,button.dataset.choice);}
        catch(error){if(scope!=='chat'||Date.now()<chatPollClosesAt(poll))throw error;}
        finally{
          voting=false;
          for(const option of buttons)option.disabled=false;
          draw();
        }
      });
    }
  };
  document.addEventListener('visibilitychange',draw);
  view.cleanup(()=>{
    closed=true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange',draw);
  });
  view.cleanup(api.poll(scope,row.id,value=>{poll=value;draw();},report));
  view.cleanup(api.pollReceipt(scope,row.id,value=>{choice=value;draw();},report));
}
