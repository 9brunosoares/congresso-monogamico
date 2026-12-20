import {openMember} from './larica-member.js?v=20261219m';
import {validReportPhoto} from './report-photo.js';
import {laricaData} from './larica-data.js?v=20261219q';
import {plannerView} from './larica-agenda.js?v=20261219s';
import {financeView} from './larica-finance.js?v=20261219m';
import {chatView,rankingView} from './larica-social.js?v=20261219m';
import {gamesView} from './larica-games.js?v=20261219m';
import {foundView} from './larica-found.js?v=20261219o';
import {memoriesView} from './larica-memories.js?v=20261219m';
import {mountFoundBadge} from './larica-found-badge.js?v=20261219g';
import {mountDailyQuiz} from './larica-daily-quiz.js?v=20261214b';
import {esc,name,picture,openProfile,showError} from './larica-ui.js?v=20261209b';

export {openProfile};
export {laricaData};

const navigation = [['home','Início'],['agenda','Agenda'],['chat','Chat'],['games','Jogos'],['finance','Racha Conta'],['ranking','Ranking']];

const navPaths={
  home:'M3 10 12 3l9 7v10H3z M9 20v-7h6v7',
  agenda:'M3 6h18v15H3z M3 10h18 M8 3v5 M16 3v5 M8 15h2 M14 15h2',
  chat:'M3 5Q3 3 6 3h12q3 0 3 3v9q0 3-3 3h-8l-6 4v-5q-1-1-1-3z M8 9h8 M8 13h5',
  games:'M8 6h8q4 0 5 6l1 6q-1 4-6-2H8q-5 6-6 2l1-6q1-6 5-6z M6 11h4 M8 9v4 M15 12h.3 M18 10h.3',
  finance:'M20 9V6H5q-3 0-2 4v9h17v-5 M5 6l12-4v4 M21 10h-6a2 2 0 0 0 0 4h6z',
  ranking:'M8 21V4h8v17 M8 10H3v11h18v-7h-5'
};

export function mountLarica(root,{who,uid,onLogout}) {
  const api=laricaData(who,uid), dialogs=new Set(), photos={};
  let stopView,activeSection,viewFailed=false;
  root.innerHTML=`<div class="lc-page">
    <div class="lc-scroll">
      <header class="lc-top"><button type="button" class="lc-brand" data-open-section="home" aria-label="Ir para o início">
        <img class="lc-mark" src="assets/larica/club-mark-dot-192.png" width="46" height="46" alt="">
        <h1>Larica <span>Social Club</span></h1>
      </button>
      <div class="lc-top-actions">
        <button class="lc-found-shortcut" type="button" data-open-section="found" aria-label="Achados e Perdidos" title="Achados e Perdidos">
          <span class="lc-found-disc" aria-hidden="true"><span class="lc-found-box"></span><span class="lc-found-lens"></span></span>
          <span class="lc-found-badge" data-found-badge aria-hidden="true" hidden></span>
        </button>
        <button type="button" class="lc-profile" aria-label="Meu perfil" data-profile>${picture(who)} <span>${esc(name(who))}</span></button>
      </div>
      </header><p class="lc-error" role="status" data-shell-status></p>
      <main class="lc-main"></main>
    </div>
    <nav class="lc-nav" aria-label="Seções do Larica Social Club">${navigation.map(([id,label])=>`<button type="button" data-lc-nav="${id}" aria-label="${label}">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${navPaths[id]}"/></svg>
      ${id==='finance'?'Contas':label}</button>`).join('')}</nav>
    </div>`;
  const page=root.querySelector('.lc-page'),main=root.querySelector('.lc-main'),profile=root.querySelector('[data-profile]');
  const scroller=root.querySelector('.lc-scroll');
  const foundBadge=mountFoundBadge(root.querySelector('.lc-found-shortcut'),api,uid);
  function attach(view) {
    dialogs.add(view);
    view.dialog.addEventListener('close',()=>dialogs.delete(view),{once:true});
    return view;
  }
  const stopPhotos=api.profiles(value=>{
    const {'club-night':cover,...members}=value;
    if(validReportPhoto(cover))page.style.setProperty('--lc-cover',`url("${cover}")`);
    else page.style.removeProperty('--lc-cover');
    Object.assign(photos,members);
    main.querySelector('[data-streaks]')?.dispatchEvent(new Event('portraits'));
    for(const row of main.querySelectorAll('.lc-chat-side li')){
      const id=row.querySelector('[data-member]')?.dataset.member;
      if(id)row.querySelector('.lc-avatar').outerHTML=picture(id,photos[id]);
    }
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
    foundBadge.show(false);
    const content=document.createElement('div');
    main.replaceChildren(content);
    scroller.scrollTop=0;
    const views={
      home:()=>plannerView(content,api,who,photos,attach,'home'),
      agenda:()=>plannerView(content,api,who,photos,attach,'agenda'),
      chat:()=>chatView(content,api,scroller,who,attach),
      found:()=>foundView(content,api,who,attach,()=>{if(content.isConnected)foundBadge.show(true);}),
      memories:()=>memoriesView(content,api,who,attach),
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
      const label=navigation.find(([id])=>id===section)?.[1]||(section==='memories'?'Memórias':'Achados e Perdidos');
      content.innerHTML=`<h2>${esc(label)}</h2><p role="alert">Não foi possível abrir esta tela.</p>
        <button class="lc-primary" type="button">Tentar novamente</button>`;
      content.querySelector('button').onclick=()=>activate(section);
    }
  }
  root.querySelector('.lc-nav').onclick=event=>{
    const button=event.target.closest('[data-lc-nav]');
    if(!button)return;
    const section=button.dataset.lcNav;
    if(section===activeSection&&!viewFailed&&!main.querySelector('.lc-playroom')){
      scroller.scrollTop=section==='chat'?scroller.scrollHeight:0;
      return;
    }
    activate(section);
  };
  page.addEventListener('click',event=>{
    const section=event.target.closest('[data-open-section]')?.dataset.openSection;
    if(!section)return;
    activate(section);
    const destination=root.querySelector('[aria-current="page"]')||main.querySelector('h2');
    if(destination?.matches('h2'))destination.setAttribute('tabindex','-1');
    destination?.focus({preventScroll:true});
  });
  const visit=id=>openMember(id,api,who,photos,attach,onLogout);
  function memberClick(event) {
    const link=event.target.closest?.('[data-member]');
    if(!link||(!page.contains(link)&&![...dialogs].some(v=>v.dialog.contains(link))))return;
    event.stopPropagation();
    visit(link.dataset.member);
  }
  document.addEventListener('click',memberClick,true);
  profile.onclick=()=>visit(who);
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
    document.removeEventListener('click',memberClick,true);
    releaseView();stopQuiz();stopPhotos();foundBadge.close();for(const view of dialogs)view.close();root.replaceChildren();
  }};
}
