import {CLUB_IDS} from './larica-model.js?v=20261209b';
import {esc,name,picture} from './larica-ui.js?v=20261209b';

const count = new Intl.NumberFormat('pt-BR');
const date = new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});

function panel(title,caption,kind,rows,photos) {
  return `<section class="lc-chat-side lc-chat-side--${kind}" aria-label="${title}, ${caption}">
    <div class="lc-chat-side-head">
      <div><h3>${title}</h3><p>${caption}</p></div>
      <span class="lc-chat-signal" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
    </div>
    <ol>${rows.map(({id,total})=>`<li>
      <span class="lc-chat-portrait">${picture(id,photos[id])}</span>
      <b>${esc(name(id))}</b><span><strong>${count.format(total)}</strong> <span class="lc-chat-unit">mensagens</span></span>
    </li>`).join('')}</ol>
  </section>`;
}

function markup(summary,photos) {
  const rows=CLUB_IDS.filter(id=>summary.counts[id]>0).map(id=>({id,total:summary.counts[id]}));
  const byName=(a,b)=>name(a.id).localeCompare(name(b.id),'pt-BR');
  const most=[...rows].sort((a,b)=>b.total-a.total||byName(a,b)).slice(0,3);
  const least=rows.sort((a,b)=>a.total-b.total||byName(a,b)).slice(0,3);
  return `<header class="lc-chat-board-head"><h2 id="lc-chat-board-title">Top &amp; Bottom</h2>
    <p>WhatsApp · ${esc(date.formatRange(new Date(summary.start),new Date(summary.end)))}</p></header>
    ${panel('No megafone','Quem mais falou','loud',most,photos)}
    ${panel('Na moita','Quem menos falou','quiet',least,photos)}`;
}

export function mountChatSummary(target,api,photos) {
  let closed=false,loading=false;
  async function load() {
    if(closed||loading)return;
    loading=true;
    target.replaceChildren();
    try {
      const summary=await api.chatSummary();
      if(!closed&&summary)target.innerHTML=markup(summary,photos);
    } catch {
      if(!closed)target.innerHTML='<button type="button">Recarregar Top &amp; Bottom</button>';
    } finally {
      loading=false;
    }
  }
  target.onclick=event=>{if(event.target.closest('button'))void load();};
  void load();
  return ()=>{closed=true;};
}
