import {CLUB_IDS} from './larica-model.js?v=20261209a';
import {ledgerBalances, moneyToCents, simplifiedTransfers} from './finance.js?v=20261209a';
import {PIX_TYPES} from './pix.js?v=20261107c';
import {esc, name, money, showError, formAction, action, panel} from './larica-ui.js?v=20261209a';

const options = (current, skipped) => CLUB_IDS.filter(id=>id!==skipped)
  .map(id=>`<option value="${id}" ${id===current?'selected':''}>${esc(name(id))}</option>`).join('');

export function financeView(container,api,who,attach,openArchive) {
  container.innerHTML=`<h2>Racha Conta</h2><div class="lc-actions">
    <button class="lc-primary" type="button" data-expense>Lançar gasto</button>
    <button type="button" data-payment>Registrar pagamento</button><button type="button" data-pix>Minha chave Pix</button>
    ${openArchive?'<button type="button" data-archive>Racha do Congresso XVI ↗</button>':''}
    </div><p role="status"></p><div data-accounts>Carregando saldos…</div>`;
  const status=container.querySelector('[role=status]'),target=container.querySelector('[data-accounts]');
  const state={};
  function draw() {
    if (!state.expenses || !state.payments || !state.pix) return;
    try {
      const expenses=state.expenses.filter(row=>!row.cancelled);
      const payments=state.payments.filter(row=>!row.cancelled);
      const balances=ledgerBalances(expenses,payments,CLUB_IDS);
      const transfers=simplifiedTransfers(balances,CLUB_IDS).filter(row=>row.from===who||row.to===who);
      target.innerHTML=`<section class="lc-balance"><small>Meu saldo</small><strong>${money(balances[who])}</strong></section>
        <h3>Meus acertos</h3>${transfers.length?`<ul class="lc-list">${transfers.map(row=>`<li><span>${row.from===who?'Pagar a '+esc(name(row.to)):'Receber de '+esc(name(row.from))}</span><strong>${money(row.amountCents)}</strong>
          ${row.from===who&&state.pix.find(p=>p.id===row.to)?`<button type="button" data-copy-pix="${row.to}">Copiar Pix</button>`:''}</li>`).join('')}</ul>`:'<p>Sem acertos pendentes.</p>'}
        <h3>Gastos</h3>${expenses.length?`<ul class="lc-list">${expenses.map(row=>`<li><span><b>${esc(row.title)}</b><small>${esc(name(row.payer))} pagou · ${row.split.length} no rateio</small></span><strong>${money(row.amountCents)}</strong>
          ${row.by===who?`<button type="button" data-edit-expense="${esc(row.id)}">Editar</button>`:''}</li>`).join('')}</ul>`:'<p>Sem gastos lançados.</p>'}
        <h3>Pagamentos</h3>${payments.length?`<ul class="lc-list">${payments.map(row=>`<li><span>${esc(name(row.from))} → ${esc(name(row.to))}</span><strong>${money(row.amountCents)}</strong>
          ${row.from===who?`<button type="button" data-cancel-payment="${esc(row.id)}">Cancelar</button>`:''}</li>`).join('')}</ul>`:'<p>Sem pagamentos registrados.</p>'}`;
    } catch(error) { showError(status,error); }
  }
  function expense(previous) {
    const selected=previous?.split || CLUB_IDS;
    const view=attach(panel(previous?'Editar gasto':'Lançar gasto',`<form class="lc-form">
      <label>Descrição<input required name="title" maxlength="120" value="${esc(previous?.title)}"></label>
      <label>Valor em R$<input required name="value" inputmode="decimal" value="${previous?previous.amountCents/100:''}"></label>
      <label>Quem pagou<select name="payer">${options(previous?.payer||who)}</select></label>
      <fieldset><legend>Dividir entre</legend><div class="lc-checks">${CLUB_IDS.map(id=>`<label><input type="checkbox" name="split" value="${id}" ${selected.includes(id)?'checked':''}> ${esc(name(id))}</label>`).join('')}</div></fieldset>
      <button class="lc-primary" type="submit">Salvar gasto</button>${previous?'<button type="button" data-cancel>Cancelar gasto</button>':''}<p role="status"></p></form>`));
    const form=view.dialog.querySelector('form');
    formAction(form,async fields=>{
      const title=fields.get('title').trim(), split=fields.getAll('split');
      if(!title||!split.length)throw Error('Informe a descrição e quem participa do rateio.');
      await api.saveExpense({title,payer:fields.get('payer'),amountCents:moneyToCents(fields.get('value')),split},previous);
      view.close();
    });
    const cancel=form.querySelector('[data-cancel]');
    if(cancel)cancel.onclick=()=>void action(cancel,form.querySelector('[role=status]'),async()=>{
      if(!confirm('Cancelar este gasto?'))return;
      await api.saveExpense({cancelled:true},previous);view.close();
    });
  }
  container.querySelector('[data-expense]').onclick=()=>expense();
  container.querySelector('[data-payment]').onclick=()=>{
    const view=attach(panel('Registrar pagamento',`<form class="lc-form"><label>Para quem você pagou<select name="to">${options('',who)}</select></label>
      <label>Valor em R$<input required name="value" inputmode="decimal"></label><button class="lc-primary" type="submit">Registrar</button><p role="status"></p></form>`));
    formAction(view.dialog.querySelector('form'),async fields=>{await api.addPayment(fields.get('to'),moneyToCents(fields.get('value')));view.close();});
  };
  container.querySelector('[data-pix]').onclick=()=>{
    const current=state.pix?.find(row=>row.id===who);
    const view=attach(panel('Minha chave Pix',`<form class="lc-form">
      <label>Tipo<select name="type">${Object.entries(PIX_TYPES).map(([id,label])=>`<option value="${id}" ${id===current?.type?'selected':''}>${esc(label)}</option>`).join('')}</select></label>
      <label>Chave<input required maxlength="77" name="value" value="${esc(current?.value)}"></label>
      <button class="lc-primary" type="submit">Salvar chave</button><p role="status"></p></form>`));
    formAction(view.dialog.querySelector('form'),async fields=>{await api.savePix(fields.get('type'),fields.get('value'));view.close();});
  };
  if(openArchive) container.querySelector('[data-archive]').onclick=openArchive;
  target.onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    const {copyPix,editExpense,cancelPayment}=button.dataset;
    if(copyPix)void action(button,status,async()=>{
      await navigator.clipboard.writeText(state.pix.find(p=>p.id===copyPix).value);status.textContent='Chave Pix copiada.';
    });
    if(editExpense)expense(state.expenses.find(row=>row.id===editExpense));
    if(cancelPayment)void action(button,status,async()=>{if(confirm('Cancelar o registro deste pagamento?'))await api.cancelPayment(cancelPayment);});
  };
  const stops=['expenses','payments','pix'].map(key=>api.finances(key,rows=>{state[key]=rows;draw();},error=>showError(status,error)));
  return ()=>stops.forEach(stop=>stop());
}
