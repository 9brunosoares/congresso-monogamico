import {CLUB_IDS,clubResults,clubScores} from './larica-model.js?v=20261209b';
import {action,esc,formAction,name,showError,picture} from './larica-ui.js?v=20261209b';
import {newPoll,openPoll,pollCard} from './larica-polls.js?v=20261210i';
import {mountChatSummary} from './larica-chat-summary.js?v=20261210j';

export function chatView(container,api,scroller,who,attach) {
  container.innerHTML=`<h2>Chat anônimo</h2><button type="button" data-older hidden>Ver mensagens anteriores</button>
    <ol class="lc-chat"></ol><div data-chat-polls></div><div class="lc-actions">
    <button type="button" data-new-poll>Abrir votação</button></div>
    <form class="lc-compose"><input name="message" aria-label="Mensagem anônima" autocomplete="off" required maxlength="280" placeholder="Manda a boa…">
    <button class="lc-primary" type="submit">Enviar</button><p role="status"></p></form>`;
  const list=container.querySelector('ol'), form=container.querySelector('form'), status=form.querySelector('[role=status]');
  const olderButton=container.querySelector('[data-older]');
  const pollsSlot=container.querySelector('[data-chat-polls]');
  let head=[], archive=new Map(), owned=new Set(), cursor, more=false, closed=false, polls=[];
  const report=error=>showError(status,error);
  container.querySelector('[data-new-poll]').onclick=()=>newPoll(api,'chat',attach);
  pollsSlot.onclick=event=>{
    const id=event.target.closest('[data-poll]')?.dataset.poll;
    const row=polls.find(poll=>poll.id===id);
    if(row)openPoll(row,api,'chat',who,attach);
  };
  const stopPolls=api.polls('chat',rows=>{
    polls=rows;
    const previous=pollsSlot.querySelector('details')?.open;
    pollsSlot.innerHTML=rows.length?pollCard(rows[0]):'';
    if(rows.length>1)pollsSlot.insertAdjacentHTML('beforeend',`<details ${previous?'open':''}><summary>Votações anteriores</summary>
      ${rows.slice(1).map(pollCard).join('')}</details>`);
  },report);
  function draw() {
    const messages=[...new Map([...archive,...head.map(row=>[row.id,row])]).values()]
      .sort((a,b)=>(a.createdAt?.toMillis?.()??Infinity)-(b.createdAt?.toMillis?.()??Infinity));
    list.innerHTML=messages.length?messages.map(row=>`<li class="${owned.has(row.id)?'lc-mine':''}">
      <span>${row.struck?'Mensagem apagada':esc(row.text)}</span>${owned.has(row.id)&&!row.struck?`<button type="button" data-strike="${esc(row.id)}">Apagar</button>`:''}</li>`).join(''):'<li>Nenhuma mensagem ainda.</li>';
    olderButton.hidden=!more;
  }
  olderButton.onclick=()=>void action(olderButton,status,async()=>{
    if(!cursor)return;
    const page=await api.olderChat(cursor);
    if(closed)return;
    for(const row of page.messages)archive.set(row.id,row);
    cursor=page.cursor;more=page.more;draw();
  });
  list.onclick=event=>{
    const button=event.target.closest('[data-strike]');
    if(button)void action(button,status,async()=>{if(confirm('Apagar sua mensagem?'))await api.strike(button.dataset.strike);});
  };
  formAction(form,async data=>{
    const message=data.get('message').trim();
    if(!message)throw Error('Escreva uma mensagem.');
    await api.say(message);
    if(form.elements.message.value.trim()===message)form.reset();
    if(!closed)form.elements.message.focus({preventScroll:true});
  });
  const stopOwned=api.ownedMessages(value=>{owned=value;draw();},report);
  const stopChat=api.chat((value,last,hasMore)=>{
    if(closed||!container.isConnected)return;
    const atBottom=scroller.scrollHeight-scroller.scrollTop-scroller.clientHeight<140;
    if(archive.size)for(const row of head)archive.set(row.id,row);
    else {cursor=last;more=hasMore;}
    head=value;draw();
    if(atBottom)scroller.scrollTop=scroller.scrollHeight;
  },report);
  return ()=>{closed=true;stopOwned();stopChat();stopPolls();};
}

export function rankingView(container,api,who,uid,photos) {
  container.innerHTML=`<h2>Ranking das malucas</h2>
    <details class="lc-chat-summary"><summary>O grupo em números</summary><div aria-live="polite"></div></details>
    <p role="status"></p><div data-ranking>Carregando…</div>`;
  const stopSummary=mountChatSummary(container.querySelector('.lc-chat-summary'),api,photos);
  const status=container.querySelector('[role=status]'),target=container.querySelector('[data-ranking]');
  const key='larica-ranking-'+uid;
  let unsubscribe,closed=false,editing=false,order;
  const report=error=>showError(status,error);
  function startOrder(saved) {
    try {
      const draft=JSON.parse(localStorage.getItem(key));
      clubScores(draft);
      return draft;
    } catch {}
    if(saved)return [...saved];
    const random=[...CLUB_IDS];
    for(let i=random.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [random[i],random[j]]=[random[j],random[i]];
    }
    return random;
  }
  function drawBallot() {
    editing=true;
    target.innerHTML=`<p>Da mais maluca à menos maluca. Sua posição também conta.</p>
      <ol class="lc-list lc-ranking">${order.map((id,index)=>`<li>
        <select data-position="${id}" aria-label="Posição de ${esc(name(id))}">${order.map((_,i)=>`<option value="${i}" ${i===index?'selected':''}>${i+1}º</option>`).join('')}</select>
        ${picture(id,photos[id])}<b>${esc(name(id))}${id===who?' <small>Você</small>':''}</b>
        <button type="button" data-move="${id}" data-step="-1" aria-label="Subir ${esc(name(id))}" ${index===0?'disabled':''}>↑</button>
        <button type="button" data-move="${id}" data-step="1" aria-label="Descer ${esc(name(id))}" ${index===order.length-1?'disabled':''}>↓</button>
      </li>`).join('')}</ol><div class="lc-actions"><button data-save type="button" class="lc-primary">Salvar ranking</button></div>`;
  }
  function move(id,position) {
    const index=order.indexOf(id);
    if(index<0||position<0||position>=order.length||position===index)return;
    order.splice(index,1);order.splice(position,0,id);
    try{localStorage.setItem(key,JSON.stringify(order));}catch{}
    drawBallot();
    target.querySelector(`[data-position="${id}"]`)?.focus({preventScroll:true});
  }
  function seeResults() {
    editing=false;unsubscribe?.();
    target.innerHTML='<p>Carregando classificação…</p>';
    unsubscribe=api.results(({voters,sums})=>{
      if(closed||editing)return;
      target.innerHTML=`<div class="lc-section"><p>${voters} de ${CLUB_IDS.length} votos · Ao vivo</p><button type="button" data-edit-ranking>Reordenar</button></div>
        <ol class="lc-list lc-result">${clubResults(sums).map(row=>`<li><strong>${row.rank}º</strong>${picture(row.id,photos[row.id])}<b>${esc(name(row.id))}</b><span>${row.points} pts</span></li>`).join('')}</ol>
        <p>11 pontos para a primeira posição e zero para a última. Você pode atualizar seu voto quando quiser.</p>`;
    },report);
  }
  target.onchange=event=>{
    const id=event.target.dataset.position;
    if(id) move(id,Number(event.target.value));
  };
  target.onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    const id=button.dataset.move;
    if(id) move(id,order.indexOf(id)+Number(button.dataset.step));
    if(button.hasAttribute('data-edit-ranking')) drawBallot();
    if(button.hasAttribute('data-save'))void action(button,status,async()=>{
      const sent=[...order];
      for(const control of target.querySelectorAll('button,select'))if(control!==button)control.disabled=true;
      try { await api.vote(sent); }
      catch(error){if(!closed)drawBallot();throw error;}
      try{localStorage.removeItem(key);}catch{}
      if(!closed)seeResults();
    });
  };
  api.ballot().then(saved=>{
    if(closed)return;
    order=startOrder(saved);
    if(saved)seeResults();else drawBallot();
  }).catch(error=>{if(!closed){target.textContent='';report(error);}});
  return ()=>{closed=true;stopSummary();unsubscribe?.();};
}
