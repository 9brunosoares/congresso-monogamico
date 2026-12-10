import {laricaData} from './larica-data.js?v=20261209a';
import {agendaView} from './larica-agenda.js?v=20261209a';
import {financeView} from './larica-finance.js?v=20261209a';
import {chatView,rankingView} from './larica-social.js?v=20261209a';
import {esc,name,picture,openProfile,showError} from './larica-ui.js?v=20261209a';

export {openProfile};
export {laricaData};

const GAMES = [{
  title:'Super Thiaga’s World',
  url:'https://9brunosoares.github.io/super-thiaga-world/',
}];
const navigation = [['agenda','Agenda'],['chat','Chat'],['games','Jogos'],['finance','Racha Conta'],['ranking','Ranking']];

export function mountLarica(root,{who,uid,onLogout,openArchive,initial='agenda'}) {
  const api=laricaData(who,uid), dialogs=new Set(), photos={};
  let stopView;
  root.innerHTML=`<div class="lc-page">
    <header class="lc-top"><div class="lc-brand"><span>Social Club</span><h1>Larica</h1></div>
      <button type="button" class="lc-profile" aria-label="Meu perfil" data-profile>${picture(who)} <span>${esc(name(who))}</span></button>
    </header><p class="lc-error" role="status" data-shell-status></p>
    <main class="lc-main"></main>
    <nav class="lc-nav" aria-label="Seções da Larica">${navigation.map(([id,label])=>`<button type="button" data-lc-nav="${id}">${label}</button>`).join('')}</nav>
    </div>`;
  const main=root.querySelector('.lc-main'),profile=root.querySelector('[data-profile]');
  function attach(view) {
    dialogs.add(view);
    view.dialog.addEventListener('close',()=>dialogs.delete(view),{once:true});
    return view;
  }
  const stopPhotos=api.profiles(value=>{
    Object.assign(photos,value);
    profile.innerHTML=`${picture(who,photos[who])} <span>${esc(name(who))}</span>`;
  },error=>showError(root.querySelector('[data-shell-status]'),error));
  function activate(section) {
    stopView?.();
    const views={
      agenda:()=>agendaView(main,api,who,photos,attach),
      chat:()=>chatView(main,api),
      finance:()=>financeView(main,api,who,attach,openArchive),
      ranking:()=>rankingView(main,api,who,uid,photos),
      games:()=>{
        main.innerHTML=`<h2>Jogos</h2><div class="lc-games">${GAMES.map(game=>`<a class="lc-game" href="${esc(game.url)}" target="_blank" rel="noopener">
          <span class="lc-game-emblem" aria-hidden="true">✷</span><strong>${esc(game.title)}</strong><span>Jogar ↗</span></a>`).join('')}</div>`;
      },
    };
    for(const button of root.querySelectorAll('[data-lc-nav]')) {
      if(button.dataset.lcNav===section)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
    stopView=views[section]();
    window.scrollTo(0,0);
  }
  root.querySelector('.lc-nav').onclick=event=>{
    const button=event.target.closest('[data-lc-nav]');
    if(button&&!button.hasAttribute('aria-current'))activate(button.dataset.lcNav);
  };
  profile.onclick=()=>attach(openProfile(api,who,onLogout));
  activate(initial);
  return {close(){stopView?.();stopPhotos();for(const view of dialogs)view.close();root.replaceChildren();}};
}
