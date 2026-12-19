import {memberLink} from './larica-member.js?v=20261219m';
import {CLUB_IDS,clubResults,clubScores} from './larica-model.js?v=20261209b';
import {action,esc,formAction,name,showError,picture} from './larica-ui.js?v=20261209b';
import {chatPollClosesAt,newPoll,openPoll,pollCard} from './larica-polls.js?v=20261219a';
import {sortRanking} from './larica-ranking-sort.js?v=20261214d';

export function chatView(container,api,scroller,who,attach) {
  container.innerHTML=`<h2>Chat anônimo</h2><button type="button" data-older hidden>Ver mensagens anteriores</button>
    <ol class="lc-chat"></ol>
    <form class="lc-compose"><input name="message" aria-label="Mensagem anônima" autocomplete="off" required maxlength="280" placeholder="Manda a boa…">
    <button class="lc-compose-poll" type="button" data-new-poll>
      <span class="lc-poll-glyph" aria-hidden="true"><i></i><i></i><i></i></span>Enquete
    </button>
    <button class="lc-primary" type="submit">Enviar</button><p role="status"></p></form>`;
  const list=container.querySelector('ol'), form=container.querySelector('form'), status=form.querySelector('[role=status]');
  const olderButton=container.querySelector('[data-older]');
  const messages={kind:'messages',head:[],history:new Map()};
  const polls={kind:'polls',head:[],history:new Map()};
  const streams=[messages,polls];
  const createdAt=row=>row?.createdAt?.toMillis()??Infinity;
  let owned=new Set(),closed=false,expiryTimer,previousMarkup;
  const report=error=>showError(status,error);
  container.querySelector('[data-new-poll]').onclick=()=>newPoll(api,'chat',attach);
  function entries(stream) {
    return new Map([...stream.history,...stream.head.map(row=>[row.id,row])]);
  }
  function draw() {
    if(closed||streams.some(stream=>!stream.ready))return;
    const now=Date.now();
    // Until the next page, the newer of the two cursors bounds the complete history.
    const oldest=Math.max(-Infinity,...streams.filter(stream=>stream.more).map(stream=>stream.boundary));
    const timeline=streams.flatMap(stream=>[...entries(stream).values()]
      .filter(row=>createdAt(row)>=oldest).map(row=>({row,poll:stream===polls})))
      .sort((a,b)=>createdAt(a.row)-createdAt(b.row));
    const markup=timeline.length?timeline.map(({row,poll})=>poll
      ?`<li class="lc-chat-poll">${pollCard(row,'chat',now)}</li>`
      :`<li class="${owned.has(row.id)?'lc-mine':''}"><span>${row.struck?'Mensagem apagada':esc(row.text)}</span>${owned.has(row.id)&&!row.struck?`<button class="lc-chat-delete" type="button" data-strike="${esc(row.id)}" aria-label="Apagar mensagem" title="Apagar mensagem"><i aria-hidden="true"></i></button>`:''}</li>`).join('')
      :'<li>Nenhuma mensagem ainda.</li>';
    if(markup!==previousMarkup){
      list.innerHTML=markup;
      previousMarkup=markup;
    }
    olderButton.hidden=!streams.some(stream=>stream.more);
    clearTimeout(expiryTimer);
    const expiry=Math.min(Infinity,...timeline.filter(item=>item.poll)
      .map(({row})=>chatPollClosesAt(row)).filter(deadline=>deadline>now));
    if(Number.isFinite(expiry))expiryTimer=setTimeout(draw,expiry-now+1);
  }
  olderButton.onclick=()=>void action(olderButton,status,async()=>{
    const pending=streams.filter(stream=>stream.more&&stream.cursor);
    for(const stream of pending)stream.paged=true;
    const pages=await Promise.all(pending.map(stream=>api.olderChat(stream.kind,stream.cursor)));
    if(closed)return;
    const previousHeight=scroller.scrollHeight,previousTop=scroller.scrollTop;
    pending.forEach((stream,index)=>{
      const page=pages[index];
      for(const row of page.rows)stream.history.set(row.id,row);
      stream.cursor=page.cursor;
      stream.more=page.more;
      stream.boundary=createdAt(page.rows.at(-1));
    });
    draw();
    scroller.scrollTop=previousTop+scroller.scrollHeight-previousHeight;
  });
  list.onclick=event=>{
    const button=event.target.closest('button');
    if(button?.dataset.strike)void action(button,status,async()=>{if(confirm('Apagar sua mensagem?'))await api.strike(button.dataset.strike);});
    if(button?.dataset.poll){
      const row=entries(polls).get(button.dataset.poll);
      if(row)openPoll(row,api,'chat',who,attach);
    }
  };
  formAction(form,async data=>{
    const message=data.get('message').trim();
    if(!message)throw Error('Escreva uma mensagem.');
    await api.say(message);
    if(form.elements.message.value.trim()===message)form.reset();
    if(!closed)form.elements.message.focus({preventScroll:true});
  });
  const stopOwned=api.ownedMessages(value=>{owned=value;draw();},report);
  const stopChat=streams.map(stream=>api.chat(stream.kind,(rows,cursor,more)=>{
    if(closed||!container.isConnected)return;
    const atBottom=scroller.scrollHeight-scroller.scrollTop-scroller.clientHeight<140;
    if(stream.paged){
      for(const row of stream.head)stream.history.set(row.id,row);
    }else{
      stream.cursor=cursor;
      stream.more=more;
      stream.boundary=createdAt(rows.at(-1));
    }
    stream.head=rows;
    stream.ready=true;
    draw();
    if(atBottom)scroller.scrollTop=scroller.scrollHeight;
  },error=>{stream.ready=true;report(error);draw();}));
  document.addEventListener('visibilitychange',draw);
  return ()=>{
    closed=true;
    clearTimeout(expiryTimer);
    stopOwned();
    stopChat.forEach(stop=>stop());
    document.removeEventListener('visibilitychange',draw);
  };
}

export function rankingView(container,api,who,uid,photos,scroller) {
  container.innerHTML='<h2>Ranking das malucas</h2><p role="status"></p><div data-ranking>Carregando…</div>';
  const status=container.querySelector('[role=status]'),target=container.querySelector('[data-ranking]');
  const key='larica-ranking-'+uid;
  let unsubscribe,stopSorting,closed=false,editing=false,order;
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
    stopSorting?.();
    unsubscribe?.();
    unsubscribe=undefined;
    editing=true;
    target.innerHTML=`<p>Da mais maluca à menos maluca. Arraste pela alça para ordenar.</p>
      <p id="lc-rank-keys" class="lc-rank-access">Pressione Enter ou Espaço para pegar. Use as setas para mover e Enter ou Espaço para soltar. Escape cancela.</p>
      <ol class="lc-list lc-ranking" aria-label="Sua classificação">${order.map((id,index)=>`<li class="lc-rank-row" data-rank-row="${id}">
        <span class="lc-rank-number" data-rank-number>${index+1}º</span>
        ${picture(id,photos[id])}<b>${memberLink(id)}${id===who?' <small>Você</small>':''}</b>
        <button type="button" class="lc-rank-handle" data-rank-handle data-name="${esc(name(id))}" aria-label="Mover ${esc(name(id))}, posição ${index+1}" aria-describedby="lc-rank-keys" aria-pressed="false"></button>
      </li>`).join('')}</ol>
      <p class="lc-rank-access" role="status" data-rank-announcement></p>
      <div class="lc-actions"><button data-save type="button" class="lc-primary">Salvar ranking</button></div>`;
    stopSorting=sortRanking(target.querySelector('ol'),scroller,target.querySelector('[data-rank-announcement]'),next=>{
      if(next.every((id,index)=>id===order[index]))return;
      order=next;
      try{localStorage.setItem(key,JSON.stringify(order));}catch{}
    });
  }
  function seeResults() {
    editing=false;unsubscribe?.();
    stopSorting?.();
    stopSorting=undefined;
    target.innerHTML='<p>Carregando classificação…</p>';
    unsubscribe=api.results(({voters,sums})=>{
      if(closed||editing)return;
      target.innerHTML=`<div class="lc-section"><p>${voters} de ${CLUB_IDS.length} votos · Ao vivo</p><button type="button" data-edit-ranking>Reordenar</button></div>
        <ol class="lc-list lc-result">${clubResults(sums).map(row=>`<li><strong>${row.rank}º</strong>${picture(row.id,photos[row.id])}<b>${memberLink(row.id)}</b><span>${row.points} pts</span></li>`).join('')}</ol>
        <p>11 pontos para a primeira posição e zero para a última. Você pode atualizar seu voto quando quiser.</p>`;
    },report);
  }
  target.onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-edit-ranking')) drawBallot();
    if(button.hasAttribute('data-save'))void action(button,status,async()=>{
      stopSorting?.();
      stopSorting=undefined;
      const sent=[...order];
      for(const control of target.querySelectorAll('[data-rank-handle]'))control.disabled=true;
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
  return ()=>{closed=true;stopSorting?.();unsubscribe?.();};
}
