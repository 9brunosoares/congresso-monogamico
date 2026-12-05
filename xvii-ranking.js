import {ALL, P} from './roster.js?v=20261120j';
import {collectiveRanking, validOrder} from './xvii-ranking-model.js?v=20261204b';
import {createXviiRankingData} from './xvii-ranking-data.js?v=20261204b';

const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[char]);

function initialOrder(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (validOrder(saved)) return saved;
  } catch {}
  const order = [...ALL];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function openXviiRanking({who, uid, onClose}) {
  const api = createXviiRankingData(who, uid);
  const key = 'xvii-ranking-draft-' + uid;
  const order = initialOrder(key);
  const dialog = document.createElement('dialog');
  dialog.className = 'xvii-ranking';
  dialog.setAttribute('aria-labelledby','xvii-ranking-title');
  dialog.innerHTML = `
    <div class="xvii-shell">
      <header class="xvii-bar">
        <span>XVII <span aria-hidden="true">✦</span> CONGRESSO MONOGÂMICO</span>
        <button type="button" data-xvii-close>Fechar</button>
      </header>
      <h2 id="xvii-ranking-title" tabindex="-1">Ranking dos malucos</h2>
      <div class="xvii-body"></div>
    </div>`;
  const body = dialog.querySelector('.xvii-body');
  const title = dialog.querySelector('h2');
  let closed = false, busy = false, unsubscribe;

  function close() {
    if (closed) return;
    closed = true;
    unsubscribe?.();
    dialog.close();
    dialog.remove();
    onClose();
  }

  function drawBallot(message = '') {
    const scroll = dialog.scrollTop;
    body.innerHTML = `
      <p class="xvii-intro">Do mais maluco ao menos maluco. Sua própria posição também conta.</p>
      <p class="xvii-hint">A ordem inicial é aleatória. Use as setas ou escolha uma posição.</p>
      <ol class="xvii-list">${order.map((id, index) => {
        const name = escape(P[id].nick);
        return `<li>
          <select data-xvii-position="${id}" aria-label="Posição de ${name}" ${busy?'disabled':''}>
            ${order.map((_, i) => `<option value="${i}" ${i===index?'selected':''}>${i+1}º</option>`).join('')}
          </select>
          <span class="xvii-name">${name}${id===who?'<small>Você</small>':''}</span>
          <button type="button" data-xvii-move="${id}" data-step="-1" aria-label="Subir ${name}" ${busy||index===0?'disabled':''}>↑</button>
          <button type="button" data-xvii-move="${id}" data-step="1" aria-label="Descer ${name}" ${busy||index===order.length-1?'disabled':''}>↓</button>
        </li>`;
      }).join('')}</ol>
      ${message?`<p role="alert" class="xvii-error">${escape(message)}</p>`:''}
      <footer class="xvii-submit">
        <p>Um voto por pessoa. Ao enviar, você desbloqueia o resultado.</p>
        <button type="button" class="xvii-primary" data-xvii-send ${busy?'disabled':''}>${busy?'Enviando…':'Enviar ranking ↗'}</button>
      </footer>`;
    dialog.scrollTop = scroll;
  }

  function move(id, next, focus) {
    const previous = order.indexOf(id);
    if (busy || previous < 0 || next < 0 || next >= order.length || next === previous) return;
    order.splice(previous, 1);
    order.splice(next, 0, id);
    try { localStorage.setItem(key, JSON.stringify(order)); } catch {}
    drawBallot();
    const control = focus && dialog.querySelector(focus);
    (control && !control.disabled ? control : dialog.querySelector(`[data-xvii-position="${id}"]`))?.focus({preventScroll:true});
  }

  function showResults() {
    if (closed) return;
    unsubscribe?.();
    dialog.scrollTop = 0;
    title.textContent = 'Classificação geral';
    title.focus({preventScroll:true});
    body.innerHTML = '<p role="status">Carregando a classificação…</p>';
    unsubscribe = api.watchResults(({voters, sums}, fromCache) => {
      if (closed) return;
      body.innerHTML = `
        <p class="xvii-live" role="status">${voters} de ${ALL.length} votos · ${fromCache?'Última atualização disponível':'Ao vivo'}</p>
        <ol class="xvii-list xvii-results">${collectiveRanking(sums).map(({id, rank, points}) => `
          <li><span class="xvii-place">${rank}º</span><span class="xvii-name">${escape(P[id].nick)}${id===who?'<small>Você</small>':''}</span>
          <strong>${points} <small>pts</small></strong>
          <span class="xvii-meter" style="--share:${100*points/(12*voters)}%" aria-hidden="true"></span></li>`).join('')}</ol>
        <p class="xvii-hint">Cada voto dá 12 pontos ao primeiro, 11 ao segundo e assim por diante, até zero ao último. Em caso de empate, a posição é compartilhada.</p>`;
    }, () => {
      if (!closed) body.innerHTML = '<p role="alert">Não foi possível atualizar a classificação.</p><button type="button" data-xvii-retry>Tentar novamente</button>';
    });
  }

  async function load() {
    body.innerHTML = '<p role="status">Carregando sua participação…</p>';
    try {
      const voted = await api.hasVoted();
      if (closed) return;
      if (voted) showResults(); else drawBallot();
    } catch {
      if (!closed) body.innerHTML = '<p role="alert">Não foi possível abrir o ranking.</p><button type="button" data-xvii-retry>Tentar novamente</button>';
    }
  }

  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('change', event => {
    const id = event.target.dataset.xviiPosition;
    if (id) move(id, Number(event.target.value));
  });
  dialog.addEventListener('click', async event => {
    if (event.target.closest('[data-xvii-close]')) return close();
    if (event.target.closest('[data-xvii-retry]')) return load();
    const button = event.target.closest('[data-xvii-move]');
    if (button) {
      const {xviiMove:id, step} = button.dataset;
      return move(id, order.indexOf(id) + Number(step), `[data-xvii-move="${id}"][data-step="${step}"]`);
    }
    if (!event.target.closest('[data-xvii-send]') || busy) return;
    busy = true;
    drawBallot();
    try {
      await api.vote(order);
    } catch {
      busy = false;
      if (!closed) {
        drawBallot('Não foi possível confirmar o envio. Confira a conexão e tente novamente.');
        dialog.querySelector('[data-xvii-send]').focus({preventScroll:true});
      }
      return;
    }
    try { localStorage.removeItem(key); } catch {}
    if (!closed) showResults();
  });

  document.body.append(dialog);
  dialog.showModal();
  void load();
  return {close};
}
