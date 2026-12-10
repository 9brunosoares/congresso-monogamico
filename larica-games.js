import {showError} from './larica-ui.js?v=20261209b';

const THIAGA_URL='https://9brunosoares.github.io/super-thiaga-world/';
const TRUNFO_URL='https://super-trunfo-larica.bruno-soares-09.chatgpt.site/';

function mountTrunfo(container) {
  container.innerHTML=`<iframe class="lc-trunfo-frame" title="Super Trunfo da Larica" src="${TRUNFO_URL}"
    sandbox="allow-scripts allow-same-origin allow-forms"></iframe>
    <a class="lc-event-url" href="${TRUNFO_URL}" target="_blank" rel="noopener noreferrer">Abrir em outra janela ↗</a>`;
  return ()=>container.replaceChildren();
}

function mountThiaga(container) {
  container.innerHTML=`
    <div class="lc-super-stage"></div>
    <p role="status"></p>
    <button type="button" data-reload-game hidden>Tentar novamente</button>`;
  const stage=container.querySelector('.lc-super-stage'),status=container.querySelector('[role=status]');
  const retry=container.querySelector('[data-reload-game]');
  let current,timer;
  function load() {
    clearTimeout(timer);
    retry.hidden=true;
    status.textContent='Carregando o jogo…';
    const frame=document.createElement('iframe');
    frame.title='Super Thiaga’s World';
    current=frame;
    function failed() {
      if(current!==frame)return;
      clearTimeout(timer);
      status.textContent='O jogo demorou a carregar.';
      retry.hidden=false;
    }
    frame.addEventListener('load',()=>{
      if(current!==frame)return;
      const game=frame.contentDocument;
      if(game&&!game.querySelector('#c')){failed();return;}
      if(game?.head){
        const style=game.createElement('style');
        style.textContent=`html,body{background:#20152a}
          #fs{display:none!important}
          #bar button{border:1px solid #e3b9ff;border-radius:6px;background:#20152ae0;color:#fff4df}
          .t button{background:#34214be0;border-color:#cda9e9;color:#fff4df}
          .t button[data-k="j"]{background:#ffe65ed9;border-color:#ffe65e;color:#20152a}
          .t button.on{background:#ffe65e;color:#20152a}
          @media(orientation:portrait) and (pointer:coarse){#w{padding-top:0}}`;
        game.head.append(style);
      }
      clearTimeout(timer);
      status.textContent='';
      retry.hidden=true;
    });
    frame.addEventListener('error',failed);
    frame.src=THIAGA_URL;
    stage.replaceChildren(frame);
    timer=setTimeout(failed,18_000);
  }
  retry.onclick=load;
  load();
  return ()=>{current=null;clearTimeout(timer);stage.replaceChildren();};
}

export function gamesView(container,api,who,scroller) {
  container.innerHTML=`<h2>Jogos</h2><div class="lc-games">
    <button class="lc-game lc-super-game" type="button" data-game="thiaga">
      <span class="lc-game-emblem" aria-hidden="true">✷</span><strong>Super Thiaga’s World</strong><span>Jogar <span aria-hidden="true">→</span></span>
    </button>
    <button class="lc-game lc-can-game" type="button" data-game="latinhas">
      <span class="lc-can-icon" aria-hidden="true"></span><strong>Peguem suas latinhas!</strong><span>Jogar <span aria-hidden="true">→</span></span>
    </button>
    <button class="lc-game lc-trunfo-game" type="button" data-game="trunfo">
      <span class="lc-game-emblem" aria-hidden="true">▤</span><strong>Super Trunfo da Larica</strong><span>Jogar <span aria-hidden="true">→</span></span>
    </button>
    </div><p role="status"></p>`;
  let stopGame,closed=false,opening=false;
  async function open(game) {
    if(opening||closed)return;
    opening=true;
    const status=container.querySelector('[role=status]');
    try {
      status.textContent='Abrindo o jogo…';
      const mount=game==='latinhas'?(await import('./latinhas.js?v=20261210g')).mountLatinhas:game==='trunfo'?mountTrunfo:mountThiaga;
      if(closed)return;
      container.innerHTML=`<section class="lc-playroom">
        <div class="lc-game-nav"><button type="button" data-open-section="games">← Voltar aos jogos</button></div>
        <div class="${game==='latinhas'?'lc-latinhas-room':'lc-super-room'}"></div>
      </section>`;
      const room=container.querySelector('.lc-playroom').lastElementChild;
      scroller.scrollTop=0;
      stopGame=mount(room,api,who,scroller);
      container.querySelector('[data-open-section]').focus({preventScroll:true});
    } catch(error) {
      if(!closed){
        const target=container.contains(status)?status:container.querySelector('.lc-playroom');
        if(target===status)showError(status,error);
        else{
          const failure=document.createElement('p');
          failure.setAttribute('role','status');
          target.append(failure);
          showError(failure,error);
        }
      }
    } finally {
      opening=false;
    }
  }
  container.querySelector('.lc-games').onclick=event=>{
    const button=event.target.closest('[data-game]');
    if(button)void open(button.dataset.game);
  };
  return ()=>{closed=true;stopGame?.();};
}
