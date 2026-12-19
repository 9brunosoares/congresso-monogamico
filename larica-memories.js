import {action,esc,eventTime,name,panel,showError} from './larica-ui.js?v=20261209b';
import {prepareReportPhoto,validReportPhoto} from './report-photo.js';

const momentDate=new Intl.DateTimeFormat('pt-BR',{dateStyle:'long',timeZone:'UTC'});

function formatMoment(memory) {
  if(memory.date) {
    const time=Date.parse(memory.date+'T12:00:00Z');
    if(Number.isFinite(time))return momentDate.format(time);
  }
  const uploaded=memory.createdAt?.toMillis?.();
  return uploaded==null?'':eventTime.format(uploaded);
}

function openUpload(api,attach,onSaved) {
  const view=attach(panel('Guardar memória',`<form class="lc-form lc-memory-form">
    <div class="lc-memory-pickers">
      <button type="button" data-pick-image>Escolher foto</button>
      <button type="button" data-take-image>Abrir câmera</button>
      <input type="file" data-image-library accept="image/*" hidden>
      <input type="file" data-image-camera accept="image/*" capture="environment" hidden>
    </div>
    <img class="lc-memory-preview" alt="Prévia da foto" hidden>
    <label>Título<input name="title" maxlength="80" placeholder="Como vocês lembram desse dia?" required></label>
    <label>O que estava acontecendo?<textarea name="caption" maxlength="600" required></textarea></label>
    <label>Data da foto (opcional)<input type="date" name="date"></label>
    <button type="submit" class="lc-primary" disabled>Guardar no álbum</button>
    <p role="status"></p>
  </form>`));
  const form=view.dialog.querySelector('form');
  const status=form.querySelector('[role=status]');
  const preview=form.querySelector('img');
  const submit=form.querySelector('[type=submit]');
  const library=form.querySelector('[data-image-library]');
  const camera=form.querySelector('[data-image-camera]');
  const pickers=[...form.querySelectorAll('.lc-memory-pickers button')];
  let selected='',selection=0;
  pickers[0].onclick=()=>library.click();
  pickers[1].onclick=()=>camera.click();
  async function select(event) {
    const file=event.target.files[0];
    event.target.value='';
    if(!file)return;
    const version=++selection;
    selected='';
    submit.disabled=true;
    preview.hidden=true;
    status.textContent='Preparando a foto…';
    try {
      const photo=await prepareReportPhoto(file);
      if(selection!==version||!view.dialog.open)return;
      selected=photo;
      preview.src=photo;
      preview.hidden=false;
      submit.disabled=false;
      status.textContent='';
    } catch(error) {
      if(selection===version&&view.dialog.open)showError(status,error);
    }
  }
  library.onchange=camera.onchange=select;
  form.onsubmit=event=>{
    event.preventDefault();
    if(!selected||submit.disabled)return;
    const fields=new FormData(form);
    void action(submit,status,async()=>{
      const title=fields.get('title').trim(),caption=fields.get('caption').trim();
      if(!title||!caption)throw Error('Preencha o título e o contexto da foto.');
      pickers.forEach(picker=>{picker.disabled=true;});
      try {
        const id=await api.addMemory({title,caption,date:fields.get('date'),image:selected});
        view.close();
        onSaved({id,title,caption,date:fields.get('date'),image:selected});
      } finally {
        pickers.forEach(picker=>{picker.disabled=false;});
      }
    });
  };
}

export function memoriesView(container,api,who,attach) {
  container.innerHTML=`<div class="lc-memories-heading">
    <p class="lc-memories-kicker">Fofocas da Larica</p><h2>Memórias do Larica</h2>
    <p>As fotos que sempre voltam à roda de conversa.</p>
    <button type="button" class="lc-primary" data-add-memory>+ Guardar memória</button>
  </div>
  <label class="lc-memory-search">Buscar no álbum<input type="search" placeholder="Título ou legenda" data-memory-search></label>
  <p role="status" data-memory-status></p>
  <div class="lc-memory-grid" data-memory-grid aria-busy="true"></div>
  <button type="button" data-more-memories hidden>Carregar mais fotos</button>`;
  const grid=container.querySelector('[data-memory-grid]');
  const search=container.querySelector('[data-memory-search]');
  const status=container.querySelector('[data-memory-status]');
  const more=container.querySelector('[data-more-memories]');
  const rows=new Map();
  const photoCache=new Map();
  const removed=new Set();
  let closed=false,busy=false,loaded=false,cursor,searchTimer;

  const normalized=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim();
  function matches(memory,needle) {
    return normalized([memory.title,memory.caption,name(memory.by)].join(' ')).includes(needle);
  }
  function loadPhoto(id) {
    if(!photoCache.has(id)){
      photoCache.set(id,api.memoryPhoto(id).then(image=>{
        if(!validReportPhoto(image))throw Error('Foto indisponível.');
        return image;
      }).catch(error=>{photoCache.delete(id);throw error;}));
    }
    return photoCache.get(id);
  }
  function fill(slot) {
    const id=slot.closest('[data-memory]').dataset.memory;
    void loadPhoto(id).then(source=>{
      if(!slot.isConnected)return;
      const image=new Image();
      image.alt='';
      image.decoding='async';
      image.src=source;
      slot.replaceChildren(image);
    }).catch(()=>{if(slot.isConnected)slot.textContent='Foto indisponível';});
  }
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries) {
      if(!entry.isIntersecting)continue;
      observer.unobserve(entry.target);
      fill(entry.target);
    }
  },{root:container.closest('.lc-scroll'),rootMargin:'160px'}):null;
  function draw() {
    if(closed)return;
    observer?.disconnect();
    const needle=normalized(search.value);
    const visible=[...rows.values()].filter(memory=>matches(memory,needle));
    grid.innerHTML=visible.map(memory=>`<button type="button" class="lc-memory-card" data-memory="${esc(memory.id)}">
      <span class="lc-memory-thumb" data-memory-thumb></span>
      <span class="lc-memory-title">${esc(memory.title)}</span>
      <small>${esc(formatMoment(memory))}</small>
    </button>`).join('');
    if(!visible.length&&loaded&&!busy)grid.innerHTML=needle
      ?'<p class="lc-empty">Nenhuma memória encontrada.</p>'
      :'<p class="lc-empty">O álbum ainda está vazio. Qual foto você quer guardar primeiro?</p>';
    for(const slot of grid.querySelectorAll('[data-memory-thumb]')){
      if(observer)observer.observe(slot);else fill(slot);
    }
    more.hidden=loaded&&!cursor;
  }
  async function load() {
    if(busy||closed||(loaded&&!cursor))return;
    busy=true;
    more.disabled=true;
    grid.setAttribute('aria-busy','true');
    status.textContent=normalized(search.value)?'Buscando no álbum…':'Carregando memórias…';
    try {
      do {
        const page=await api.memories(cursor);
        if(closed)return;
        for(const memory of page.rows)if(!removed.has(memory.id))rows.set(memory.id,memory);
        cursor=page.cursor;
        loaded=true;
      } while(cursor&&normalized(search.value));
      status.textContent='';
    } catch(error) {
      if(!closed)showError(status,error);
    } finally {
      busy=false;
      more.disabled=false;
      grid.removeAttribute('aria-busy');
      draw();
    }
  }
  search.oninput=()=>{
    draw();
    clearTimeout(searchTimer);
    if(normalized(search.value)&&cursor)searchTimer=setTimeout(()=>void load(),260);
  };
  more.onclick=()=>void load();
  container.querySelector('[data-add-memory]').onclick=()=>openUpload(api,attach,memory=>{
    if(closed)return;
    const {image,...entry}=memory;
    photoCache.set(entry.id,Promise.resolve(image));
    const savedAt=Date.now(),createdAt={toMillis:()=>savedAt};
    const previous=[...rows.values()];
    rows.clear();
    rows.set(entry.id,{...entry,by:who,createdAt});
    for(const row of previous)rows.set(row.id,row);
    search.value='';
    draw();
  });
  grid.onclick=event=>{
    const id=event.target.closest('[data-memory]')?.dataset.memory;
    const memory=rows.get(id);
    if(!memory)return;
    const view=attach(panel(memory.title,`<div class="lc-memory-full" data-full-memory>Carregando foto…</div>
      <p class="lc-note">${esc(memory.caption)}</p>
      <p class="lc-memory-by">${esc(formatMoment(memory))} · Guardada por ${esc(name(memory.by))}</p>
      ${memory.by===who?'<button type="button" data-delete-memory>Remover memória</button>':''}
      <p role="status"></p>`));
    const full=view.dialog.querySelector('[data-full-memory]');
    const feedback=view.dialog.querySelector('[role=status]');
    void loadPhoto(id).then(source=>{
      if(!view.dialog.open)return;
      const photo=new Image();
      photo.alt=memory.title;
      photo.src=source;
      full.replaceChildren(photo);
    }).catch(error=>{if(view.dialog.open){full.textContent='';showError(feedback,error);}});
    const remove=view.dialog.querySelector('[data-delete-memory]');
    if(remove)remove.onclick=()=>{
      if(!confirm('Remover esta memória do álbum do grupo?'))return;
      void action(remove,feedback,async()=>{
        await api.removeMemory(id);
        removed.add(id);
        rows.delete(id);
        photoCache.delete(id);
        view.close();
        draw();
      });
    };
  };
  void load();
  return ()=>{closed=true;clearTimeout(searchTimer);observer?.disconnect();photoCache.clear();};
}
