import {PROFILES} from './larica-model.js?v=20261209a';
import {prepareReportPhoto, validReportPhoto} from './report-photo.js';

export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[char]);
export const name = id => PROFILES[id]?.nick || '';
export function picture(id,image) {
  const person=PROFILES[id],uploaded=validReportPhoto(image);
  const source=uploaded?image:person&&!['thiaga','caio'].includes(id)?'img/'+id+'.jpg':'';
  const frame=uploaded?null:person?.frame;
  const style=frame?crop(frame):'';
  return `<span class="lc-avatar" aria-hidden="true">${esc(person?.nick[0])}${source?`<img src="${source}" alt="" ${style}>`:''}</span>`;
}
function crop([width,height,x,y,side]) {
  return `style="width:${100*width/side}%;height:${100*height/side}%;left:${-100*x/side}%;top:${-100*y/side}%;object-fit:fill;max-width:none"`;
}
export const money = cents => (cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const eventTime = new Intl.DateTimeFormat('pt-BR',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Sao_Paulo'});

export function showError(node,error) {
  node.textContent = ({
    'permission-denied':'Sua conta não tem permissão para esta ação.',
    'auth/requires-recent-login':'Saia e entre com seu PIN atual para trocá-lo.',
    'unavailable':'A conexão caiu. Tente novamente.',
  })[error.code] || error.message || 'Não foi possível concluir.';
}

export async function action(button,status,run) {
  if (button.disabled) return;
  button.disabled = true;
  status.textContent = '';
  try { await run(); }
  catch (error) { showError(status,error); }
  finally { button.disabled = false; }
}

export function formAction(form,run) {
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const values = new FormData(form);
    void action(event.submitter || form.querySelector('[type=submit]'),form.querySelector('[role=status]'),()=>run(values));
  });
}

export function panel(title,content) {
  const dialog = document.createElement('dialog');
  const tasks = [];
  dialog.className='lc-dialog';
  dialog.setAttribute('aria-label',title);
  dialog.innerHTML=`<header><h2>${esc(title)}</h2><button data-lc-close type="button" aria-label="Fechar">✕</button></header>${content}`;
  dialog.querySelector('[data-lc-close]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{for(const stop of tasks)stop();dialog.remove();},{once:true});
  document.body.append(dialog);
  dialog.showModal();
  return {dialog,close:()=>dialog.close(), cleanup:stop=>tasks.push(stop)};
}

export function fileForm(label) {
  return `<form class="lc-form"><label>${label}<input type="file" name="image" accept="image/*" required></label>
    <button class="lc-primary" type="submit">Salvar</button><p role="status"></p></form>`;
}

export function openProfile(api,who,onLogout) {
  const view=panel(name(who),`<div class="lc-profile-image">${picture(who)}</div>${fileForm('Trocar foto de perfil')}
    <details><summary>Trocar PIN</summary><form class="lc-form"><label>Novo PIN de 6 dígitos
    <input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" required maxlength="6" autocomplete="new-password"></label>
    <label>Confirme o PIN<input name="confirm" type="password" inputmode="numeric" pattern="[0-9]{6}" required maxlength="6" autocomplete="new-password"></label>
    <button type="submit">Salvar PIN</button><p role="status"></p></form></details>
    <button type="button" data-logout>Sair da conta</button><p class="lc-profile-status" role="status"></p>`);
  const {dialog}=view, [photo,pin]=dialog.querySelectorAll('form');
  view.cleanup(api.ownPhoto(image=>{dialog.querySelector('.lc-profile-image').innerHTML=picture(who,image);},
    error=>showError(dialog.querySelector('.lc-profile-status'),error)));
  formAction(photo,async fields=>{
    await api.savePhoto(await prepareReportPhoto(fields.get('image')));
    photo.reset();
    photo.querySelector('[role=status]').textContent='Foto atualizada.';
  });
  formAction(pin,async fields=>{
    if(fields.get('pin')!==fields.get('confirm')) throw Error('Os dois PINs precisam ser iguais.');
    await api.changePin(fields.get('pin'));
    pin.reset();
    pin.querySelector('[role=status]').textContent='PIN atualizado.';
  });
  dialog.querySelector('[data-logout]').onclick=event=>void action(event.currentTarget,dialog.querySelector('.lc-profile-status'),async()=>{
    await onLogout();
    view.close();
  });
  return view;
}
