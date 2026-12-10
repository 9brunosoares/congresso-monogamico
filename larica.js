import {laricaData} from './larica-data.js?v=20261209b';
import {plannerView} from './larica-agenda.js?v=20261210b';
import {financeView} from './larica-finance.js?v=20261209b';
import {chatView,rankingView} from './larica-social.js?v=20261209b';
import {esc,name,picture,openProfile,showError} from './larica-ui.js?v=20261209b';

export {openProfile};
export {laricaData};

const GAMES = [{
  title:'Super Thiaga’s World',
  url:'https://9brunosoares.github.io/super-thiaga-world/',
}];
const navigation = [['home','Início'],['agenda','Agenda'],['chat','Chat'],['games','Jogos'],['finance','Racha Conta'],['ranking','Ranking']];

export function mountLarica(root,{who,uid,onLogout}) {
  const api=laricaData(who,uid), dialogs=new Set(), photos={};
  let stopView;
  root.innerHTML=`<div class="lc-page">
    <header class="lc-top"><div class="lc-brand">
      <img class="lc-mark" src="assets/larica/club-mark-192.png" width="46" height="46" alt="">
      <h1>Larica <span>Social Club</span></h1>
    </div>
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
      home:()=>plannerView(main,api,who,photos,attach,'home'),
      agenda:()=>plannerView(main,api,who,photos,attach,'agenda'),
      chat:()=>chatView(main,api),
      finance:()=>financeView(main,api,who,attach),
      ranking:()=>rankingView(main,api,who,uid,photos),
      games:()=>{
        main.innerHTML=`<h2>Jogos</h2><div class="lc-games">${GAMES.map(game=>`<a class="lc-game" href="${esc(game.url)}" target="_blank" rel="noopener">
          <span class="lc-game-emblem" aria-hidden="true">✷</span><strong>${esc(game.title)}</strong><span>Jogar ↗</span></a>`).join('')}
          <button class="lc-game lc-can-game" type="button" aria-haspopup="dialog" data-latinhas>
          <span class="lc-can-icon" aria-hidden="true"></span><strong>Peguem suas latinhas!</strong><span>Jogar ↗</span></button></div><p role="status" data-games-status></p>`;
        const button=main.querySelector('[data-latinhas]');
        button.onclick=async()=>{
          button.disabled=true;
          try{
            const {openLatinhas}=await import('./latinhas.js?v=20261209b');
            if(button.isConnected) attach(openLatinhas(api,who));
          }catch(error){
            if(button.isConnected)showError(main.querySelector('[data-games-status]'),error);
          }finally{button.disabled=false;}
        };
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
  main.addEventListener('click',event=>{
    const section=event.target.closest('[data-open-section]')?.dataset.openSection;
    if(!section)return;
    activate(section);
    root.querySelector('[aria-current="page"]').focus({preventScroll:true});
  });
  profile.onclick=()=>attach(openProfile(api,who,onLogout));
  activate('home');
  return {close(){stopView?.();stopPhotos();for(const view of dialogs)view.close();root.replaceChildren();}};
}
