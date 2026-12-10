import {ROUND_SECONDS,startRound} from './latinhas-round.js?v=20261209b';
import {loadThree,lakeScene} from './latinhas-scene.js?v=20261209b';
import {esc,name,panel,showError} from './larica-ui.js?v=20261209b';

const keys={ArrowUp:[0,-1],w:[0,-1],ArrowDown:[0,1],s:[0,1],ArrowLeft:[-1,0],a:[-1,0],ArrowRight:[1,0],d:[1,0]};

export function openLatinhas(api,who) {
  const view=panel('Peguem suas latinhas!',`
    <section class="latinhas-home">
      <div class="latinhas-cover"><span>Represa da chácara</span><h3>Peguem suas<br>latinhas!</h3></div>
      <p>Recolha o máximo de latinhas em 30 segundos. Coletas seguidas valem o dobro. Nos últimos cinco segundos, chove latinha!</p>
      <button type="button" class="lc-primary" data-latinhas-start>Embarcar no caiaque</button>
      <p role="status" class="latinhas-status"></p>
      <h3>Recordes da Larica</h3><div data-latinhas-scores>Carregando ranking…</div>
    </section>
    <section class="latinhas-play" hidden>
      <div class="latinhas-hud"><strong><span data-latinhas-score>0</span> pts</strong><strong data-latinhas-time>30 s</strong></div>
      <div class="latinhas-stage">
        <div class="latinhas-rain" hidden>Chuva de latinhas!</div>
        <div class="latinhas-direction" aria-hidden="true" hidden>➜</div>
        <div class="latinhas-stick" aria-hidden="true"><i></i></div>
      </div>
      <p class="latinhas-controls">Arraste o controle para remar. No teclado, use as setas ou WASD.</p>
    </section>
    <section class="latinhas-end" hidden>
      <h3>Fim de jogo!</h3><strong data-latinhas-final></strong><p data-latinhas-picked></p>
      <p role="status" data-latinhas-record></p>
      <div class="lc-actions">
        <button class="lc-primary" type="button" data-latinhas-again>Jogar de novo</button>
        <button type="button" data-latinhas-menu>Ver ranking</button>
        <button type="button" data-latinhas-retry hidden>Tentar salvar</button>
      </div>
    </section>`);
  const dialog=view.dialog,$=selector=>dialog.querySelector(selector);
  dialog.classList.add('latinhas-dialog');
  const home=$('.latinhas-home'),play=$('.latinhas-play'),end=$('.latinhas-end'),stage=$('.latinhas-stage');
  const control=$('.latinhas-stick'),dot=control.querySelector('i'),activeKeys=new Set();
  const scoreBox=$('[data-latinhas-score]'),timeBox=$('[data-latinhas-time]'),rainBox=$('.latinhas-rain');
  const record=$('[data-latinhas-record]'),retry=$('[data-latinhas-retry]');
  const input={id:null,x:0,z:0};
  let scene,round,animation=0,lastTime=0,closed=false,pending=null,saving=false;
  function resetInput() {
    input.id=null;input.x=0;input.z=0;activeKeys.clear();
    dot.style.transform='';
  }
  function stop() {
    cancelAnimationFrame(animation);
    animation=0;lastTime=0;resetInput();
    scene?.dispose();scene=null;
  }
  function show(section) {
    for(const item of [home,play,end])item.hidden=item!==section;
    dialog.scrollTop=0;
  }
  function ranking(rows) {
    if(closed)return;
    const sorted=[...rows].sort((a,b)=>b.score-a.score||name(a.id).localeCompare(name(b.id),'pt-BR'));
    $('[data-latinhas-scores]').innerHTML=sorted.length?`<ol class="lc-list latinhas-scores">${sorted.map(row=>
      `<li><span>${sorted.findIndex(item=>item.score===row.score)+1}º</span><b>${esc(name(row.id))}${row.id===who?' <small>Você</small>':''}</b><strong>${row.score} pts</strong></li>`).join('')}</ol>`:'<p>O primeiro recorde ainda está na água.</p>';
  }
  view.cleanup(api.canScores(ranking,error=>showError($('[data-latinhas-scores]'),error)));
  async function save() {
    if(pending===null||saving)return;
    saving=true;retry.hidden=true;record.textContent='Salvando pontuação…';
    const score=pending;
    try{
      const improved=await api.saveCanScore(score);
      pending=null;
      record.textContent=improved?'Novo recorde pessoal!':'Seu melhor resultado já está no ranking.';
    }catch(error){
      showError(record,error);retry.hidden=false;
    }finally{saving=false;}
  }
  function finish() {
    const {score,picked}=round;
    stop();show(end);
    $('[data-latinhas-final]').textContent=score+` ${score===1?'ponto':'pontos'}`;
    $('[data-latinhas-picked]').textContent=picked+` ${picked===1?'latinha recolhida':'latinhas recolhidas'}`;
    pending=score>0?score:null;
    if(score>0)void save();
    else record.textContent='';
    $('[data-latinhas-again]').focus({preventScroll:true});
  }
  function frame(time) {
    if(closed||!scene)return;
    const delta=lastTime&& !document.hidden?Math.min(.2,(time-lastTime)/1000):0;
    lastTime=time;
    let x=input.x,z=input.z;
    for(const key of activeKeys){x+=keys[key][0];z+=keys[key][1];}
    round.advance(delta,x,z);
    scene.draw(round,x,z);
    const seconds=Math.ceil(ROUND_SECONDS-round.elapsed);
    const timer=seconds+' s',score=String(round.score);
    if(timeBox.textContent!==timer)timeBox.textContent=timer;
    if(scoreBox.textContent!==score)scoreBox.textContent=score;
    timeBox.classList.toggle('latinhas-urgent',seconds<=5);
    rainBox.hidden=!round.raining;
    if(round.elapsed>=ROUND_SECONDS){finish();return;}
    animation=requestAnimationFrame(frame);
  }
  function failed(error) {
    stop();show(home);
    showError($('.latinhas-status'),error);
  }
  async function embark(button) {
    if(button.disabled||saving)return;
    button.disabled=true;
    $('.latinhas-status').textContent='Carregando a represa…';
    try{
      const T=await loadThree();
      if(closed)return;
      pending=null;retry.hidden=true;
      stop();show(play);
      round=startRound();
      scene=lakeScene(T,stage,who,event=>{
        event.preventDefault();
        failed(Error('A sessão 3D foi interrompida. Embarque para tentar de novo.'));
      });
      $('.latinhas-status').textContent='';
      animation=requestAnimationFrame(frame);
    }catch(error){if(!closed)failed(error);}
    finally{button.disabled=false;}
  }
  function steer(event) {
    const rect=control.getBoundingClientRect(),radius=rect.width*.36;
    const x=(event.clientX-rect.left-rect.width/2)/radius,z=(event.clientY-rect.top-rect.height/2)/radius;
    const range=Math.max(1,Math.hypot(x,z));
    input.x=x/range;input.z=z/range;
    dot.style.transform=`translate(${input.x*radius}px,${input.z*radius}px)`;
  }
  control.onpointerdown=event=>{
    if(input.id!==null)return;
    control.setPointerCapture(event.pointerId);
    input.id=event.pointerId;steer(event);
  };
  control.onpointermove=event=>{if(input.id===event.pointerId)steer(event);};
  control.onlostpointercapture=event=>{if(input.id===event.pointerId)resetInput();};
  const keyDown=event=>{
    const key=event.key.length===1?event.key.toLowerCase():event.key;
    if(scene&&Object.hasOwn(keys,key)){event.preventDefault();activeKeys.add(key);}
  };
  const keyUp=event=>activeKeys.delete(event.key.length===1?event.key.toLowerCase():event.key);
  const pause=()=>{lastTime=0;resetInput();};
  window.addEventListener('keydown',keyDown);
  window.addEventListener('keyup',keyUp);
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',pause);
  view.cleanup(()=>{
    closed=true;stop();
    window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);
    window.removeEventListener('blur',pause);document.removeEventListener('visibilitychange',pause);
  });
  $('[data-latinhas-start]').onclick=event=>void embark(event.currentTarget);
  $('[data-latinhas-again]').onclick=event=>void embark(event.currentTarget);
  $('[data-latinhas-menu]').onclick=()=>{
    show(home);
    $('.latinhas-status').textContent=pending===null?'':'Volte ao resultado para tentar salvar esta rodada.';
    if(pending!==null){retry.hidden=false;$('.latinhas-status').innerHTML='<button type="button" data-unsaved>Voltar ao resultado da rodada</button>';
      $('[data-unsaved]').onclick=()=>show(end);}
  };
  retry.onclick=()=>void save();
  return view;
}
