import {panel} from './larica-ui.js?v=20261209b';
import {prepareReportPhoto} from './report-photo.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

// Live preview and the final JPEG share the same normalized rectangle.
export function dogRect(aspect,dogAspect,scale,x,y) {
  const height=scale*Math.min(1,aspect/dogAspect);
  const width=height*dogAspect/aspect;
  return {width,height,left:clamp(x-width/2,0,1-width),top:clamp(y-height/2,0,1-height)};
}

function placeDog(frame,dog,size) {
  let aspect=1,box;
  const touches=new Map();
  function render(x,y,scale) {
    size.value=Math.round(clamp(scale,.12,.98)*100);
    box=dogRect(aspect,dog.naturalWidth/dog.naturalHeight,size.value/100,x,y);
    for(const key of ['left','top','width','height'])dog.style[key]=box[key]*100+'%';
  }
  function move(dx=0,dy=0,zoom=1) {
    render(box.left+box.width/2+dx,box.top+box.height/2+dy,size.value/100*zoom);
  }
  size.oninput=()=>move();
  function gesture() {
    const [a,b=a]=touches.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  frame.onpointerdown=e=>{
    if(!box||dog.hidden||touches.size>=2||e.button!==0)return;
    frame.setPointerCapture(e.pointerId);
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  };
  frame.onpointermove=e=>{
    if(!touches.has(e.pointerId))return;
    const from=gesture();
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const to=gesture();
    move((to.x-from.x)/frame.clientWidth,(to.y-from.y)/frame.clientHeight,
      from.span>2?to.span/from.span:1);
  };
  frame.onlostpointercapture=frame.onpointercancel=frame.onpointerup=e=>touches.delete(e.pointerId);
  dog.onkeydown=e=>{
    const step={ArrowLeft:[-.03,0],ArrowRight:[.03,0],ArrowUp:[0,-.03],ArrowDown:[0,.03]}[e.key];
    if(step){e.preventDefault();move(...step);}
  };
  return {
    fit(ratio){
      aspect=ratio;
      if(box)move();
      else render(.75,.78,size.value/100);
    },
    paint(ctx){
      if(!dog.hidden)ctx.drawImage(dog,box.left*ctx.canvas.width,box.top*ctx.canvas.height,
        box.width*ctx.canvas.width,box.height*ctx.canvas.height);
    }
  };
}

export function openMemoryCamera(attach,onSelect) {
  const view=attach(panel('Foto com a Larica',`
    <div class="lc-camera-space">
      <div class="lc-camera-frame" hidden>
        <video autoplay playsinline muted aria-hidden="true"></video>
        <canvas hidden></canvas>
        <img alt="Larica" tabindex="0" draggable="false" aria-describedby="lc-camera-tip">
      </div>
      <div class="lc-camera-message">
        <p role="status"></p>
        <button type="button" data-retry hidden>Tentar novamente</button>
        <button type="button" data-native hidden>Usar câmera do celular</button>
        <input type="file" data-image-camera accept="image/*" capture="environment" hidden>
      </div>
    </div>
    <footer hidden>
      <div class="lc-camera-size">
        <label for="lc-dog-scale">Tamanho</label>
        <input id="lc-dog-scale" type="range" min="12" max="98" value="36">
      </div>
      <div class="lc-camera-buttons">
        <button type="button" data-toggle aria-pressed="true">Larica</button>
        <button type="button" data-shutter aria-label="Tirar foto"></button>
        <button type="button" data-flip aria-label="Virar câmera">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11a9 9 0 0 1 16-5l2 2m0-5v5h-5M21 13a9 9 0 0 1-16 5l-2-2m0 5v-5h5"/></svg>
        </button>
        <button type="button" data-again hidden>Refazer</button>
        <button type="button" class="lc-primary" data-accept hidden>Usar foto</button>
      </div>
      <p id="lc-camera-tip">Arraste a Larica e use dois dedos para ajustar.</p>
    </footer>`));
  const {dialog}=view;
  dialog.classList.add('lc-camera');
  const find=s=>dialog.querySelector(s);
  const space=find('.lc-camera-space'),frame=find('.lc-camera-frame'),video=find('video');
  const still=find('canvas'),dog=find('img'),size=find('[type=range]'),controls=find('footer');
  const message=find('.lc-camera-message'),status=find('[role=status]'),fallback=find('[data-native]');
  const native=find('[data-image-camera]'),retry=find('[data-retry]'),shutter=find('[data-shutter]');
  const flip=find('[data-flip]'),toggle=find('[data-toggle]'),again=find('[data-again]'),accept=find('[data-accept]');
  const placement=placeDog(frame,dog,size);
  let facing='environment',mirror=false,stream,version=0,timeout,ratio=1;
  function fit() {
    const width=Math.min(space.clientWidth,space.clientHeight*ratio);
    frame.style.width=width+'px';
    frame.style.height=width/ratio+'px';
  }
  const observer=new ResizeObserver(fit);
  observer.observe(space);
  function showFrame(review) {
    clearTimeout(timeout);
    frame.style.opacity='';
    frame.inert=false;
    message.hidden=true;
    controls.hidden=frame.hidden=false;
    video.hidden=shutter.hidden=flip.hidden=review;
    still.hidden=again.hidden=accept.hidden=!review;
    ratio=review?still.width/still.height:video.videoWidth/video.videoHeight;
    placement.fit(ratio);
    fit();
  }
  function stop() {
    version++;
    clearTimeout(timeout);
    timeout=null;
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;
    video.srcObject=null;
  }
  function notice(text,canRetry=false,canCapture=false) {
    stop();
    frame.hidden=controls.hidden=true;
    message.hidden=false;
    status.textContent=text;
    retry.hidden=!canRetry;
    fallback.hidden=!canCapture;
  }
  function interrupted() {
    notice('A câmera foi pausada.',true,true);
  }
  function background(event) {
    if((event.type==='pagehide'||document.hidden)&&(stream||timeout))interrupted();
  }
  document.addEventListener('visibilitychange',background);
  window.addEventListener('pagehide',background);
  view.cleanup(()=>{
    stop();
    observer.disconnect();
    document.removeEventListener('visibilitychange',background);
    window.removeEventListener('pagehide',background);
  });
  async function start() {
    notice('Abrindo a câmera…');
    const current=version;
    try {
      if(!dog.naturalWidth){
        dog.src=new URL('./assets/larica/larica-camera.webp',import.meta.url).href;
        await dog.decode();
      }
      if(!dialog.open||version!==current)return;
      if(document.hidden)return interrupted();
      timeout=setTimeout(()=>notice('A câmera demorou para abrir. Você também pode encaixar a Larica depois do clique.',true,true),18000);
      const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{
        facingMode:{ideal:facing},width:{ideal:1920},height:{ideal:1440}
      }});
      if(!dialog.open||version!==current){media.getTracks().forEach(t=>t.stop());return;}
      stream=media;
      const [track]=stream.getVideoTracks();
      track.onended=()=>{if(current===version)interrupted();};
      mirror=(track.getSettings?.().facingMode||facing)==='user';
      // Keep the inline player rendered while Safari starts the stream.
      video.muted=true;
      frame.hidden=video.hidden=false;
      still.hidden=true;
      frame.inert=true;
      frame.style.width=frame.style.height='1px';
      frame.style.opacity='0';
      video.style.transform=mirror?'scaleX(-1)':'';
      video.srcObject=media;
      await video.play();
      if(current===version&&dialog.open&&video.videoWidth)showFrame(false);
    } catch(error) {
      if(current!==version||!dialog.open)return;
      if(!dog.naturalWidth)return notice('Não consegui carregar a Larica. Confira a conexão.',true);
      notice(error.name==='NotAllowedError'?'Permita o acesso à câmera ou encaixe a Larica depois de tirar a foto.':
        'A prévia ao vivo não está disponível. Dá para encaixar a Larica depois de tirar a foto.',true,true);
    }
  }
  video.onresize=()=>{
    if(stream&&!frame.hidden&&!video.hidden&&video.readyState>=2&&video.videoWidth)showFrame(false);
  };
  function freeze(source,w,h,mirrored) {
    const scale=Math.min(1,960/Math.max(w,h));
    still.width=Math.round(w*scale);
    still.height=Math.round(h*scale);
    const ctx=still.getContext('2d');
    if(mirrored)ctx.setTransform(-1,0,0,1,still.width,0);
    ctx.drawImage(source,0,0,still.width,still.height);
    stop();
    showFrame(true);
  }
  shutter.onclick=()=>{
    if(video.readyState<2||!video.videoWidth)return;
    freeze(video,video.videoWidth,video.videoHeight,mirror);
  };
  retry.onclick=start;
  flip.onclick=()=>{facing=mirror?'environment':'user';void start();};
  toggle.onclick=()=>{
    dog.hidden=!dog.hidden;
    size.disabled=dog.hidden;
    toggle.setAttribute('aria-pressed',String(!dog.hidden));
    find('#lc-camera-tip').textContent=dog.hidden?'Toque em Larica para trazê-la de volta.':'Arraste a Larica e use dois dedos para ajustar.';
  };
  let usedNative=false;
  fallback.onclick=()=>native.click();
  native.onchange=async()=>{
    const file=native.files[0];
    native.value='';
    if(!file)return;
    const src=URL.createObjectURL(file);
    const photo=new Image(),current=version;
    try {
      photo.src=src;
      await photo.decode();
      if(dialog.open&&current===version){
        usedNative=true;
        freeze(photo,photo.naturalWidth,photo.naturalHeight,false);
      }
    } catch {
      if(current===version)notice('Não consegui abrir esta foto. Tente outra.',true,true);
    } finally {URL.revokeObjectURL(src);}
  };
  again.onclick=()=>usedNative?native.click():start();
  accept.onclick=async()=>{
    const result=document.createElement('canvas');
    result.width=still.width;
    result.height=still.height;
    const ctx=result.getContext('2d');
    ctx.drawImage(still,0,0);
    placement.paint(ctx);
    controls.inert=frame.inert=true;
    try {
      const blob=await new Promise(resolve=>result.toBlob(resolve));
      const jpeg=await prepareReportPhoto(blob);
      if(dialog.open){view.close();onSelect(jpeg);}
    } catch {
      find('#lc-camera-tip').textContent='Não consegui preparar a foto. Tente novamente.';
    } finally {controls.inert=frame.inert=false;}
  };
  void start();
}
