import {action,esc,formAction,name,panel,picture,showError,eventTime,openProfile} from './larica-ui.js?v=20261209b';
import {CLUB_IDS} from './larica-model.js?v=20261209a';
import {PIX_TYPES} from './pix.js?v=20261107c';
import {allDayLabel} from './larica-calendar.js?v=20261210j';

export function memberLink(id) {
  return CLUB_IDS.includes(id)?`<button type="button" class="lc-person" data-member="${id}">${esc(name(id))}</button>`:esc(name(id));
}

function edit(api,attach,info,pix,draft) {
  const key=pix||draft?.pix;
  const view=attach(panel('Editar perfil',`<form class="lc-form">
    <p>O que você salvar fica visível para os membros do Larica Social Club.</p>
    ${draft?'<p class="lc-draft">Confira os dados sugeridos pelo histórico. Só você vê as sugestões até salvar. Apague o que não quiser compartilhar.</p>':''}
    <label>WhatsApp com DDD<input name="phone" type="tel" placeholder="(11) 99999-9999" maxlength="24" value="${info.phone?'+'+esc(info.phone):''}"></label>
    <label>Endereço<input name="address" maxlength="180" value="${esc(info.address??draft?.address)}"></label>
    <label>Tipo sanguíneo<select name="blood"><option value="">Não informado</option>
      ${['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(b=>`<option ${b===info.blood?'selected':''}>${b}</option>`).join('')}</select></label>
    <fieldset><legend>Pix do Racha Conta</legend>
      <label>Tipo<select name="type">${Object.entries(PIX_TYPES).map(([id,label])=>`<option value="${id}" ${id===key?.type?'selected':''}>${label}</option>`).join('')}</select></label>
      <label>Chave<input name="key" maxlength="77" value="${esc(key?.value)}"></label>
      ${pix?'<small>Apague a chave para removê-la também das Contas.</small>':''}</fieldset>
    <button type="submit" class="lc-primary">Salvar perfil</button><p role="status"></p></form>`));
  formAction(view.dialog.querySelector('form'),async fields=>{
    const raw=fields.get('phone').trim();
    let phone=raw.replace(/\D/g,'');
    if(raw&&!/^\+?[\d .()-]+$/.test(raw))throw Error('Confira o número de WhatsApp.');
    if(!raw.startsWith('+')&&[10,11].includes(phone.length))phone='55'+phone;
    if(raw&&!/^[1-9]\d{9,14}$/.test(phone))throw Error('Informe o WhatsApp com DDD.');
    const value=fields.get('key').trim(),type=fields.get('type');
    const change=value===pix?.value&&type===pix?.type?undefined:value?{type,value}:pix?null:undefined;
    await api.saveMember({phone,address:fields.get('address').trim(),blood:fields.get('blood')},change,!!draft);
    view.close();
  });
}

export function openMember(id,api,who,photos,attach,onLogout) {
  if(!CLUB_IDS.includes(id))return;
  const mine=id===who;
  const view=attach(panel(name(id),`<div class="lc-member">
    <div class="lc-member-head">${picture(id,photos[id])}<div><small>LARICA SOCIAL CLUB</small>
    ${mine?'<button type="button" data-edit-member disabled>Editar perfil</button>':''}</div></div>
    <dl><dt>Recorde de ofensiva</dt><dd data-best-streak>Carregando…</dd></dl>
    <div data-contact>Carregando perfil…</div>
    <div data-key></div><p role="status"></p>
    <h3>Rolês confirmados</h3><div data-outings>Consultando agenda…</div>
    ${mine?'<button type="button" data-account>Foto, PIN e conta</button>':''}
    </div>`));
  const find=s=>view.dialog.querySelector(s),status=find('[role=status]');
  const error=e=>showError(status,e);
  let info,pix,keyReady=false;
  const enable=()=>{if(mine)find('[data-edit-member]').disabled=!info||!keyReady;};
  const record=find('[data-best-streak]');
  view.cleanup(api.dailyRecord(id,best=>{
    record.textContent=best===1?'1 dia':best+' dias';
  },()=>{record.textContent='Indisponível';}));
  view.cleanup(api.member(id,data=>{
    info=data;
    find('[data-contact]').innerHTML=`<dl>
      <dt>WhatsApp</dt><dd>${data.phone?`<a class="lc-whats" href="https://wa.me/${esc(data.phone)}" target="_blank" rel="noopener noreferrer">Falar no Whats ↗</a> +${esc(data.phone)}`:'Não informado'}</dd>
      <dt>Endereço</dt><dd>${esc(data.address)||'Não informado'}</dd>
      <dt>Tipo sanguíneo</dt><dd>${esc(data.blood)||'Não informado'}</dd></dl>`;
    enable();
  },error));
  view.cleanup(api.memberPix(id,data=>{
    pix=data;keyReady=true;
    find('[data-key]').innerHTML=`<dl><dt>Chave Pix</dt><dd>${pix?esc(pix.value)+' <button type="button" data-copy-key>Copiar</button>':'Não informada'}</dd></dl>`;
    if(pix)find('[data-copy-key]').onclick=e=>void action(e.currentTarget,status,async()=>{
      await navigator.clipboard.writeText(pix.value);status.textContent='Chave copiada.';
    });
    enable();
  },error));
  api.confirmedEvents(id).then(events=>{
    if(!view.dialog.open)return;
    find('[data-outings]').innerHTML=events.map(e=>`<p><b>${esc(e.title)}</b><br><small>${esc(e.allDay?allDayLabel(e):eventTime.format(e.start))}</small></p>`).join('')||'Nenhum rolê confirmado por enquanto.';
  }).catch(()=>{if(view.dialog.open)find('[data-outings]').textContent='Agenda indisponível.';});
  if(mine){
    find('[data-account]').onclick=()=>attach(openProfile(api,who,onLogout));
    find('[data-edit-member]').onclick=e=>void action(e.currentTarget,status,async()=>{
      const draft=await api.myDraft();
      if(view.dialog.open)edit(api,attach,info,pix,draft);
    });
    view.cleanup(api.ownPhoto(image=>{find('.lc-member-head .lc-avatar').outerHTML=picture(id,image);},error));
  }
}
