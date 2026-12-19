import {laricaData} from './larica-data.js?v=20261219a';
import {plannerView} from './larica-agenda.js?v=20261214c';
import {financeView} from './larica-finance.js?v=20261209b';
import {chatView,rankingView} from './larica-social.js?v=20261219a';
import {gamesView} from './larica-games.js?v=20261212a';
import {foundView} from './larica-found.js?v=20261210q';
import {mountDailyQuiz} from './larica-daily-quiz.js?v=20261214b';
import {esc,name,picture,openProfile,showError} from './larica-ui.js?v=20261209b';

export {openProfile};
export {laricaData};

const navigation = [['home','Início'],['agenda','Agenda'],['chat','Chat'],['games','Jogos'],['finance','Racha Conta'],['ranking','Ranking']];

export function mountLarica(root,{who,uid,onLogout}) {
  const api=laricaData(who,uid), dialogs=new Set(), photos={};
  let stopView,activeSection,viewFailed=false;
  root.innerHTML=`<div class="lc-page">
    <div class="lc-scroll">
      <header class="lc-top"><div class="lc-brand">
        <img class="lc-mark" src="assets/larica/club-mark-192.png" width="46" height="46" alt="">
        <h1>Larica <span>Social Club</span></h1>
      </div>
      <div class="lc-top-actions">
        <button class="lc-found-shortcut" type="button" data-open-section="found" aria-label="Achados e Perdidos" title="Achados e Perdidos">
          <span class="lc-found-disc" aria-hidden="true"><span class="lc-found-box"></span><span class="lc-found-lens"></span></span>
        </button>
        <button type="button" class="lc-profile" aria-label="Meu perfil" data-profile>${picture(who)} <span>${esc(name(who))}</span></button>
      </div>
      </header><p class="lc-error" role="status" data-shell-status></p>
      <main class="lc-main"></main>
    </div>
    <nav class="lc-nav" aria-label="Seções da Larica">${navigation.map(([id,label])=>`<button type="button" data-lc-nav="${id}">${label}</button>`).join('')}</nav>
    </div>`;
  const page=root.querySelector('.lc-page'),main=root.querySelector('.lc-main'),profile=root.querySelector('[data-profile]');
  const scroller=root.querySelector('.lc-scroll');
  function attach(view) {
    dialogs.add(view);
    view.dialog.addEventListener('close',()=>dialogs.delete(view),{once:true});
    return view;
  }
  const stopPhotos=api.profiles(value=>{
    Object.assign(photos,value);
    profile.innerHTML=`${picture(who,photos[who])} <span>${esc(name(who))}</span>`;
  },error=>showError(root.querySelector('[data-shell-status]'),error));
  function releaseView() {
    const stop=stopView;
    stopView=undefined;
    try{stop?.();}catch(error){console.error(error);}
  }
  function activate(section) {
    if(section===activeSection&&!viewFailed&&(section!=='games'||!main.querySelector('.lc-playroom')))return;
    if(main.contains(document.activeElement))document.activeElement.blur();
    releaseView();
    const content=document.createElement('div');
    main.replaceChildren(content);
    scroller.scrollTop=0;
    const views={
      home:()=>plannerView(content,api,who,photos,attach,'home'),
      agenda:()=>plannerView(content,api,who,photos,attach,'agenda'),
      chat:()=>chatView(content,api,scroller,who,attach),
      found:()=>foundView(content,api,who,attach),
      finance:()=>financeView(content,api,who,attach),
      ranking:()=>rankingView(content,api,who,uid,photos,scroller),
      games:()=>gamesView(content,api,who,scroller),
    };
    for(const button of root.querySelectorAll('[data-lc-nav]')) {
      if(button.dataset.lcNav===section)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
    activeSection=section;
    viewFailed=false;
    try {
      stopView=views[section]();
    } catch(error) {
      viewFailed=true;
      console.error(error);
      const label=navigation.find(([id])=>id===section)?.[1]||'Achados e Perdidos';
      content.innerHTML=`<h2>${esc(label)}</h2><p role="alert">Não foi possível abrir esta tela.</p>
        <button class="lc-primary" type="button">Tentar novamente</button>`;
      content.querySelector('button').onclick=()=>activate(section);
    }
  }
  root.querySelector('.lc-nav').onclick=event=>{
    const button=event.target.closest('[data-lc-nav]');
    if(button)activate(button.dataset.lcNav);
  };
  page.addEventListener('click',event=>{
    const section=event.target.closest('[data-open-section]')?.dataset.openSection;
    if(!section)return;
    activate(section);
    const destination=root.querySelector('[aria-current="page"]')||main.querySelector('h2');
    if(section==='found')destination?.setAttribute('tabindex','-1');
    destination?.focus({preventScroll:true});
  });
  profile.onclick=()=>attach(openProfile(api,who,onLogout));
  activate('home');
  const stopQuiz=mountDailyQuiz(api,uid,attach,{who});
  const viewport=window.visualViewport;
  function fitViewport() {
    // The keyboard can shrink what the user sees without resizing the CSS viewport.
    // Leave the CSS fallback in control during pinch zoom.
    const useViewport=viewport&&viewport.height>0&&Math.abs(viewport.scale-1)<.01;
    page.style.setProperty('--lc-visible-height',useViewport?`${viewport.height}px`:'');
    page.style.setProperty('--lc-visible-top',useViewport?`${viewport.pageTop}px`:'');
  }
  viewport?.addEventListener('resize',fitViewport);
  viewport?.addEventListener('scroll',fitViewport);
  window.addEventListener('pageshow',fitViewport);
  document.addEventListener('visibilitychange',fitViewport);
  fitViewport();
  return {close(){
    viewport?.removeEventListener('resize',fitViewport);
    viewport?.removeEventListener('scroll',fitViewport);
    window.removeEventListener('pageshow',fitViewport);
    document.removeEventListener('visibilitychange',fitViewport);
    releaseView();stopQuiz();stopPhotos();for(const view of dialogs)view.close();root.replaceChildren();
  }};
}
