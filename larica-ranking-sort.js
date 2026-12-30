export function sortRanking(list,scroller,announcement,saveOrder) {
  const listeners=new AbortController();
  const listen=(type,callback)=>list.addEventListener(type,callback,{signal:listeners.signal});
  const animations=new Map();
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let pointer,keyboard,frame;

  function rows() {
    return [...list.querySelectorAll('[data-rank-row]')];
  }
  function movingRows() {
    return pointer?.marker?[...list.children].filter(row=>row!==pointer.row)
      .map(row=>row===pointer.marker?pointer.row:row):rows();
  }
  function updateRanks() {
    movingRows().forEach((row,index)=>{
      row.querySelector('[data-rank-number]').textContent=`${index+1}º`;
      const handle=row.querySelector('[data-rank-handle]');
      handle.setAttribute('aria-label',`Mover ${handle.dataset.name}, posição ${index+1}`);
    });
  }
  function announce(row,action) {
    const name=row.querySelector('[data-rank-handle]').dataset.name;
    announcement.textContent=`${name}, posição ${movingRows().indexOf(row)+1}. ${action}`;
  }
  function interpolate(move) {
    if(reduceMotion.matches){move();return;}
    const items=rows().filter(row=>row!==pointer?.row);
    const positions=items.map(row=>row.getBoundingClientRect().top);
    move();
    for(const row of items)animations.get(row)?.cancel();
    const distances=items.map((row,index)=>positions[index]-row.getBoundingClientRect().top);
    items.forEach((row,index)=>{
      if(Math.abs(distances[index])<1)return;
      animations.set(row,row.animate([
        {transform:`translateY(${distances[index]}px)`},{transform:'none'},
      ],{duration:170,easing:'cubic-bezier(.2,.75,.25,1)'}));
    });
  }
  function save() {
    saveOrder(rows().map(row=>row.dataset.rankRow));
  }
  function place(row,index) {
    const items=rows().filter(item=>item!==row);
    interpolate(()=>list.insertBefore(row,items[index]||null));
    updateRanks();
  }
  function keyboardFinish(keep) {
    if(!keyboard)return;
    const {row,index}=keyboard;
    keyboard=undefined;
    if(!keep&&rows().indexOf(row)!==index)place(row,index);
    row.classList.remove('is-grabbed');
    const handle=row.querySelector('[data-rank-handle]');
    handle.setAttribute('aria-pressed','false');
    handle.focus({preventScroll:true});
    if(keep)save();
    announce(row,keep?'Posição definida.':'Movimento cancelado.');
  }

  function drawDrag() {
    frame=undefined;
    if(!pointer?.marker)return;
    const {row,marker,y,offset,height}=pointer;
    const viewport=scroller.getBoundingClientRect();
    const edge=64;
    const speed=y<viewport.top+edge?y-(viewport.top+edge):Math.max(0,y-(viewport.bottom-edge));
    const scrollBefore=scroller.scrollTop;
    scroller.scrollTop+=Math.max(-19,Math.min(19,speed*.29));
    const top=Math.min(viewport.bottom-height,Math.max(viewport.top,y-offset));
    row.style.setProperty('--lc-rank-drag-top',`${top}px`);
    const listTop=list.getBoundingClientRect().top;
    const before=rows().find(item=>item!==row&&listTop+item.offsetTop+item.offsetHeight/2>top+height/2)||null;
    const next=marker.nextElementSibling===row?row.nextElementSibling:marker.nextElementSibling;
    if(before!==next){
      interpolate(()=>list.insertBefore(marker,before));
      updateRanks();
    }
    if(scrollBefore!==scroller.scrollTop)frame=requestAnimationFrame(drawDrag);
  }
  function endDrag(keep) {
    if(!pointer)return;
    const {id,row,marker}=pointer;
    cancelAnimationFrame(frame);
    frame=undefined;
    if(keep&&marker)marker.replaceWith(row);
    else marker?.remove();
    pointer=undefined;
    if(list.hasPointerCapture(id))list.releasePointerCapture(id);
    if(!marker)return;
    row.classList.remove('is-dragging');
    for(const property of ['left','top','width'])row.style.removeProperty(`--lc-rank-drag-${property}`);
    updateRanks();
    if(keep)save();
    announce(row,keep?'Posição definida.':'Movimento cancelado.');
  }

  listen('pointerdown',event=>{
    const row=event.target.closest('[data-rank-row]');
    const handle=row?.querySelector('[data-rank-handle]');
    if(event.target.closest('[data-member]'))return;
    if(!handle||handle.disabled||pointer||!event.isPrimary||event.button!==0)return;
    if(event.pointerType!=='mouse'&&!handle.contains(event.target))return;
    keyboardFinish(true);
    const rect=row.getBoundingClientRect();
    pointer={id:event.pointerId,row,start:event.clientY,y:event.clientY,offset:event.clientY-rect.top};
    list.setPointerCapture(event.pointerId);
  });
  listen('pointermove',event=>{
    if(event.pointerId!==pointer?.id)return;
    pointer.y=event.clientY;
    if(!pointer.marker){
      if(Math.abs(pointer.y-pointer.start)<5)return;
      const {row}=pointer;
      animations.get(row)?.cancel();
      const {left,width,height}=row.getBoundingClientRect();
      const marker=document.createElement('li');
      marker.className='lc-rank-placeholder';
      marker.setAttribute('aria-hidden','true');
      marker.style.height=`${height}px`;
      row.before(marker);
      pointer.marker=marker;
      pointer.height=height;
      row.style.setProperty('--lc-rank-drag-left',`${left}px`);
      row.style.setProperty('--lc-rank-drag-width',`${width}px`);
      row.classList.add('is-dragging');
    }
    if(frame===undefined)frame=requestAnimationFrame(drawDrag);
  });
  listen('pointerup',event=>{
    if(event.pointerId!==pointer?.id)return;
    if(pointer.marker){
      pointer.y=event.clientY;
      cancelAnimationFrame(frame);
      drawDrag();
    }
    endDrag(true);
  });
  for(const type of ['pointercancel','lostpointercapture'])listen(type,event=>{
    if(event.pointerId===pointer?.id)endDrag(false);
  });
  listen('click',event=>{
    const handle=event.target.closest('[data-rank-handle]');
    if(!handle||event.detail!==0||pointer)return;
    const row=handle.closest('[data-rank-row]');
    if(keyboard?.row===row){keyboardFinish(true);return;}
    keyboardFinish(true);
    keyboard={row,index:rows().indexOf(row)};
    row.classList.add('is-grabbed');
    handle.setAttribute('aria-pressed','true');
    announce(row,'Use as setas para mover.');
  });
  listen('keydown',event=>{
    if(!keyboard)return;
    if(event.key==='Escape'){event.preventDefault();keyboardFinish(false);return;}
    if(event.key==='Tab'){keyboardFinish(true);return;}
    const current=rows(),{row}=keyboard,index=current.indexOf(row);
    const next={ArrowUp:index-1,ArrowDown:index+1,Home:0,End:current.length-1}[event.key];
    if(typeof next!=='number')return;
    event.preventDefault();
    if(next<0||next>=current.length||next===index)return;
    place(row,next);
    row.querySelector('[data-rank-handle]').focus({preventScroll:true});
    row.scrollIntoView({block:'nearest'});
    announce(row,'');
  });
  return ()=>{
    listeners.abort();
    endDrag(false);
    keyboardFinish(false);
    for(const animation of animations.values())animation.cancel();
  };
}
