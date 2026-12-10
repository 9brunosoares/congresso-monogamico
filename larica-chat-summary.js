import {CLUB_IDS} from './larica-model.js?v=20261209b';
import {esc,name,picture} from './larica-ui.js?v=20261209b';

const count = new Intl.NumberFormat('pt-BR');
const date = new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const shortDate = new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'short',timeZone:'UTC'});
const hour = value => String(value).padStart(2,'0')+'h';

function mentions(rows,photos) {
  return `<ol>${rows.map(({id,total})=>`<li>${picture(id,photos[id])}<b>${esc(name(id))}</b>
    <span>${count.format(total)}</span></li>`).join('')}</ol>`;
}

function markup(summary,photos) {
  const rows=CLUB_IDS.filter(id=>summary.counts[id]>0).map(id=>({id,total:summary.counts[id]}));
  const byName=(a,b)=>name(a.id).localeCompare(name(b.id),'pt-BR');
  const most=[...rows].sort((a,b)=>b.total-a.total||byName(a,b)).slice(0,3);
  const least=rows.sort((a,b)=>a.total-b.total||byName(a,b)).slice(0,3);
  const start=new Date(summary.start),end=new Date(summary.end);
  return `<p class="lc-chat-period">${esc(date.formatRange(start,end))} · WhatsApp</p>
    <div class="lc-chat-metrics">
      <div><strong>${count.format(summary.messages)}</strong><span>Mensagens</span></div>
      <div><strong>${summary.activeDays}</strong><span>Dias de conversa</span></div>
      <div><strong>${count.format(summary.stickers)}</strong><span>Figurinhas</span></div>
      <div><strong>${count.format(summary.polls)}</strong><span>Enquetes</span></div>
    </div>
    <div class="lc-chat-speakers">
      <section><h3>Mais mensagens</h3>${mentions(most,photos)}</section>
      <section><h3>Menos mensagens</h3>${mentions(least,photos)}</section>
    </div>
    <p><b>Dia mais movimentado</b> · ${esc(shortDate.format(new Date(summary.busiestDate)))} com ${count.format(summary.busiestDayMessages)} mensagens</p>
    <p><b>Horário de pico</b> · ${hour(summary.busiestHour)} às ${hour((summary.busiestHour+1)%24)}</p>
    <p class="lc-chat-period">Últimos três meses até a data da exportação. As contagens incluem mídias registradas e consideram os membros da Larica identificados no arquivo.</p>`;
}

export function mountChatSummary(details,api,photos) {
  const target=details.querySelector('div');
  let loaded=false,loading=false,closed=false;
  async function load() {
    if(!details.open||loaded||loading)return;
    loading=true;
    target.textContent='Carregando…';
    try {
      const summary=await api.chatSummary();
      if(closed)return;
      target.innerHTML=summary?markup(summary,photos):'<p>Ainda não há um resumo publicado.</p>';
      loaded=true;
    } catch {
      if(!closed)target.innerHTML='<p>Não foi possível carregar o resumo.</p><button type="button">Tentar novamente</button>';
    } finally {
      loading=false;
    }
  }
  details.ontoggle=()=>void load();
  target.onclick=event=>{if(event.target.closest('button'))void load();};
  return ()=>{closed=true;};
}
