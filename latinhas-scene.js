import {rowerModel,canShape} from './latinhas-models.js?v=20261209b';
import {CAN_LIMIT} from './latinhas-round.js?v=20261209b';

let threeReady;
export function loadThree() {
  if(window.THREE?.REVISION==='128')return Promise.resolve(window.THREE);
  threeReady??=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
    const cleanup=()=>{clearTimeout(timeout);script.remove();};
    const fail=()=>{cleanup();reject(Error('Não foi possível carregar o jogo 3D. Confira a conexão.'));};
    const timeout=setTimeout(fail,14000);
    script.onload=()=>{if(!window.THREE){fail();return;}cleanup();resolve(window.THREE);};
    script.onerror=fail;
    document.head.append(script);
  }).catch(error=>{threeReady=null;throw error;});
  return threeReady;
}

export function lakeScene(T,stage,who,onLost) {
  let renderer;
  try{renderer=new T.WebGLRenderer({antialias:true,alpha:false});}
  catch{throw Error('Este navegador não conseguiu abrir o modo 3D.');}
  renderer.setPixelRatio(Math.min(1.5,window.devicePixelRatio||1));
  renderer.domElement.setAttribute('aria-label','Represa em 3D, com caiaque e latinhas');
  stage.prepend(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(51,1,.1,235);
  scene.background=new T.Color(0x98d9d9);
  scene.add(new T.HemisphereLight(0xfff2dc,0x728281,1.05));
  const sun=new T.DirectionalLight(0xffefd0,.64);
  sun.position.set(-15,24,14);scene.add(sun);
  function mesh(shape,color,x,y,z,parent=scene) {
    const object=new T.Mesh(shape,new T.MeshLambertMaterial({color,flatShading:true}));
    object.position.set(x,y,z);parent.add(object);
    return object;
  }
  const water=mesh(new T.PlaneGeometry(240,160),0x378fa4,0,0,0);
  water.rotation.x=-Math.PI/2;
  mesh(new T.BoxGeometry(138,1,14),0xe8c780,0,-.35,40);
  mesh(new T.BoxGeometry(138,2,16),0x7ca946,0,.3,50);
  mesh(new T.BoxGeometry(138,1,7),0x92a85f,0,-.3,-37);
  const trunk=new T.CylinderGeometry(.25,.4,2.5,6),leaves=new T.IcosahedronGeometry(2,0);
  for(let i=0;i<18;i++){
    const x=-61+7*i,z=48+Math.sin(i*2)*4;
    mesh(trunk,0x806348,x,2,z);
    const crown=mesh(leaves,i%2?0x558345:0x698b40,x,4.3,z);
    crown.scale.y=1.1+i%3*.22;crown.rotation.y=i;
  }
  for(let i=0;i<10;i++){
    const x=-66+15*i,z=-42-i%2*3;
    mesh(trunk,0x6b553b,x,1,z);
    mesh(leaves,0x61804f,x,3.1,z).rotation.y=i;
  }
  // Ripple instancing keeps the water animated without a custom shader.
  const rippleGeometry=new T.PlaneGeometry(2.1,.12);
  const rippleMaterial=new T.MeshBasicMaterial({color:0xc0eee5,transparent:true,opacity:.4,depthWrite:false});
  const ripples=new T.InstancedMesh(rippleGeometry,rippleMaterial,110),matrix=new T.Object3D();
  for(let i=0;i<110;i++){
    matrix.position.set(Math.sin(i*321.45)*59,.025+(i%3)*.002,Math.cos(i*125.5)*32);
    matrix.rotation.x=-Math.PI/2;matrix.scale.x=.6+i%4*.35;matrix.updateMatrix();
    ripples.setMatrixAt(i,matrix.matrix);
  }
  scene.add(ripples);
  const kayak=new T.Group();scene.add(kayak);
  const hull=mesh(new T.SphereGeometry(1,20,9),0xffaa35,0,.26,0,kayak);
  hull.scale.set(.63,.27,2.34);
  const seat=mesh(new T.SphereGeometry(1,16,8),0x5b3d37,0,.48,0,kayak);
  seat.scale.set(.43,.13,.58);
  const rower=rowerModel(T,who);rower.group.position.set(0,.04,-.14);kayak.add(rower.group);
  const oar=new T.Group();oar.position.set(0,1.07,.46);kayak.add(oar);
  mesh(new T.BoxGeometry(2.6,.054,.054),0x674e40,0,0,0,oar);
  for(const x of [-1.45,1.45])mesh(new T.BoxGeometry(.52,.085,.28),0x633778,x,0,0,oar);
  const palette=[0xc4122f,0x1f8a4c,0xe0b33c,0x2b5fae,0xd8dbe0];
  const canMaterial=new T.MeshLambertMaterial({vertexColors:true});
  const skins=palette.map((color,i)=>canShape(T,color,i%2===0));
  const ringGeometry=new T.RingGeometry(.88,1.05,20);
  const ringMaterial=new T.MeshBasicMaterial({color:0xfff6c9,transparent:true,opacity:.68,depthWrite:false});
  const models=Array.from({length:CAN_LIMIT},(_,i)=>{
    const can=new T.Mesh(skins[i%skins.length],canMaterial),ring=new T.Mesh(ringGeometry,ringMaterial);
    can.scale.setScalar(1.27);ring.rotation.x=-Math.PI/2;scene.add(can,ring);
    return {can,ring};
  });
  const following=new T.Vector3(0,0,23),target=new T.Vector3(),projected=new T.Vector3();
  const hint=stage.querySelector('.latinhas-direction');
  let angle=Math.PI;
  function resize() {
    const {width,height}=stage.getBoundingClientRect(),aspect=Math.max(.1,width/Math.max(1,height));
    camera.aspect=aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(Math.max(1,width),Math.max(1,height),false);
  }
  const observer=new ResizeObserver(resize);observer.observe(stage);resize();
  renderer.domElement.addEventListener('webglcontextlost',onLost);
  function draw(round,x=0,z=0) {
    const t=round.elapsed,{boat,cans}=round,moving=Math.hypot(x,z)>.05;
    if(moving){const desired=Math.atan2(x,z);angle+=.18*Math.atan2(Math.sin(desired-angle),Math.cos(desired-angle));}
    kayak.position.set(boat.x,Math.sin(t*4)*.05,boat.z);kayak.rotation.y=angle;
    kayak.rotation.z=Math.sin(t*(moving?8:2))*(moving?.045:.018);
    oar.rotation.z=Math.sin(t*9)*(moving?.53:.09);
    rower.left.rotation.x=-.92+.13*Math.sin(t*9);rower.right.rotation.x=-.92-.13*Math.sin(t*9);
    following.lerp(target.set(boat.x,0,boat.z),.17);
    camera.position.set(following.x,12,following.z+14.5);
    camera.lookAt(following.x,0,following.z-5);
    rippleMaterial.opacity=.37+.08*Math.sin(t*2.2);
    for(let i=0;i<models.length;i++){
      const {can,ring}=models[i],item=cans[i];
      can.visible=Boolean(item&&item.age>=0);ring.visible=false;
      if(!can.visible)continue;
      const u=Math.min(1,item.age/item.flight);
      can.position.set(item.fromX+(item.x-item.fromX)*u,.49+4*item.height*u*(1-u)+.06*Math.sin(t*3+item.turn),item.fromZ+(item.z-item.fromZ)*u);
      can.rotation.set(.3+(1-u)*item.age*8,item.turn+t*.55,.24);
      if(u===1){
        const splash=Math.max(0,1-(item.age-item.flight)*2.3);
        ring.visible=cans.length<=14||splash>0;
        ring.position.set(item.x,.048,item.z);
        ring.scale.setScalar(1.1+1.2*splash+.16*Math.sin(t*4+item.turn));
      }
    }
    renderer.render(scene,camera);
    let nearest=null,distance=Infinity;
    for(const can of cans) {
      if(can.age<0)continue;
      const separation=Math.hypot(can.x-boat.x,can.z-boat.z);
      if(separation<distance){nearest=can;distance=separation;}
    }
    if(!nearest){hint.hidden=true;return;}
    projected.set(nearest.x,0,nearest.z).project(camera);
    hint.hidden=projected.z<1&&Math.abs(projected.x)<.94&&Math.abs(projected.y)<.87;
    if(!hint.hidden){
      if(projected.z>1){projected.x*=-1;projected.y=-1;}
      const edge=(value,extent)=>50+Math.min(extent,Math.max(-extent,value*45));
      hint.style.left=edge(projected.x,44)+'%';
      hint.style.top=edge(-projected.y,40)+'%';
      hint.style.rotate=Math.atan2(-projected.y,projected.x)+'rad';
    }
  }
  return {draw,dispose(){
    observer.disconnect();renderer.domElement.removeEventListener('webglcontextlost',onLost);
    const parts=new Set();
    scene.traverse(node=>{
      if(node.geometry)parts.add(node.geometry);
      if(node.material){parts.add(node.material);if(node.material.map)parts.add(node.material.map);}
    });
    parts.forEach(part=>part.dispose());
    renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
  }};
}
