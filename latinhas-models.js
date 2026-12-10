// Malhas da Chácara, usadas aqui só para o caiaque e as latinhas.
const PEOPLE=[
 {id:'bruno',nick:'Bru',org:1,s:1,skin:0xf29a56,hair:0xe0627a,style:'shoulder',beard:0,sunga:0x2a2f7a},
 {id:'igor',nick:'Igor',org:1,s:1.1,skin:0xf29a56,hair:0x4a2f25,style:'quiff',beard:0x4a2c1e,sunga:0xb3202f},
 {id:'pig',nick:'Pig',org:1,s:1,skin:0xf29a56,hair:0x8a4420,style:'curlfade',beard:0x7a3a18,sunga:0x2f6b35},
 {id:'ob',nick:'OB',s:.9,skin:0xf49d5e,hair:0x653824,style:'curly',beard:0,sunga:0x5a2a7a,cap:0x1b2350},
 {id:'luan',nick:'Luan',s:1.1,skin:0xf4a160,hair:0x5a3020,style:'quiff',beard:0x5a3020,sunga:0x2f6b35},
 {id:'pelado',nick:'Pelado',s:.9,skin:0xf29a5e,hair:0x5e3d34,style:'quiff',beard:0x55301f,sunga:0xefa778,bare:1},
 {id:'gherardi',nick:'Gherardi',s:1.1,skin:0xf6ab7a,hair:0x6a3c2c,style:'quiff',beard:0x5e3426,sunga:0x2a3070},
 {id:'nanu',nick:'Nanu',s:1.1,skin:0xf5a56a,hair:0x4a2c22,style:'spiky',beard:0x3a2018,sunga:0x7a2a8a},
 {id:'sadano',nick:'Sadano',s:.9,skin:0xf4a05e,hair:0x3a241c,style:'curlfade',beard:0x3a2117,sunga:0x2a3070},
 {id:'ibrahim',nick:'Ibrahim',s:1,skin:0xf09856,hair:0x35221a,style:'curly',beard:0x2a1a12,sunga:0x2f5a35},
 {id:'cadu',nick:'Cadu',s:1.1,skin:0xf49d54,hair:0x4a2c1e,style:'short',beard:0x4a2a1a,sunga:0x7a1f2f},
 {id:'diogo',nick:'Diogo',s:1.1,skin:0xf4a15e,hair:0x744029,style:'spiky',beard:0x6a3e28,sunga:0x2f6b35},
 {id:'felipe',nick:'Felipe',s:.9,skin:0xf6ab86,hair:0xb9814f,style:'quiff',beard:0x9a6238,sunga:0xc4202a,steth:1}];

export function rowerModel(T,id){
 const materials=new Map(),texLoader=new T.TextureLoader(),icoG=new T.IcosahedronGeometry(1,0);
 const lam=color=>new T.MeshLambertMaterial({color});
 function S(color){if(!materials.has(color))materials.set(color,lam(color));return materials.get(color);}
 function ball(radius,color,x,y,z,parent,sx,sy,sz){
  const mesh=new T.Mesh(new T.SphereGeometry(radius,12,8),typeof color==='number'?S(color):color);
  mesh.position.set(x,y,z);if(sx)mesh.scale.set(sx,sy,sz);parent.add(mesh);return mesh;
 }
 function rod(rt,rb,h,color,x,y,z,parent){
  const mesh=new T.Mesh(new T.CylinderGeometry(rt,rb,h,8),typeof color==='number'?S(color):color);
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
 }
 function makeChar(p,i){var g=new T.Group(),roll=new T.Group(),b=new T.Group(),s=p.s,skin=S(p.skin),hairM=lam(p.hair),shirt=p.bare?skin:S(p.shirt||(p.org?0x1c1c1e:0xf4f1ee)),sg=S(p.sunga);
  roll.position.y=1.15*s;b.position.y=-1.15*s;b.scale.set(s,s,s);roll.add(b);g.add(roll);
  function limb(x,y,r1,r2,l1,l2,up,low,end){var a=new T.Group(),k=new T.Group();a.position.set(x,y,0);k.position.y=-l1;a.add(k);b.add(a);
    rod(r1,r1*.9,l1,up,0,-l1/2,0,a);ball(r1*.92,up,0,-l1,0,a);rod(r1*.88,r2,l2,low,0,-l2/2,0,k);end(k,l2);return {a:a,k:k};}
  var LL=limb(-.19,.72,.17,.13,.32,.3,skin,skin,function(k,l){ball(1,skin,0,-l-.03,.07,k,.14,.08,.22);}),LR=limb(.19,.72,.17,.13,.32,.3,skin,skin,function(k,l){ball(1,skin,0,-l-.03,.07,k,.14,.08,.22);});
  var AL=limb(-.52,1.38,.125,.1,.3,.28,shirt,skin,function(k,l){ball(.125,skin,0,-l-.06,0,k);}),AR=limb(.52,1.38,.125,.1,.3,.28,shirt,skin,function(k,l){ball(.125,skin,0,-l-.06,0,k);});
  ball(.14,shirt,-.5,1.4,0,b);ball(.14,shirt,.5,1.4,0,b);
  ball(1,shirt,0,1.14,0,b,.43,.4,.29);ball(1,sg,0,.76,0,b,.37,.2,.27);rod(.13,.15,.16,skin,0,1.5,0,b);
  if(p.collar){var cl=new T.Mesh(new T.TorusGeometry(.17,.035,6,18),S(p.collar));cl.position.set(0,1.5,.02);cl.rotation.x=1.45;b.add(cl);}
  if(p.steth){var stt=new T.Mesh(new T.TorusGeometry(.2,.025,6,16),S(0x2a2a2e));stt.position.set(0,1.42,.1);stt.rotation.x=1.15;b.add(stt);ball(.05,0xb9bec6,.12,1.2,.3,b);}
  /* cabeça: volume em 3D, rosto do atlas na frente, cabelo por estilo */
  var hd=new T.Group();hd.position.y=1.98;b.add(hd);ball(1,skin,0,0,0,hd,.4,.47,.4);ball(1,skin,-.4,-.03,0,hd,.07,.11,.09);ball(1,skin,.4,-.03,0,hd,.07,.11,.09);
  if(p.stock){
    for(const x of [-.12,.12])ball(.028,0x23192b,x,.02,.378,hd);
    ball(1,0x8a5146,0,-.11,.375,hd,.08,.021,.016);
  }else{
    var ft=texLoader.load('mapa/spr/face_'+p.id+'.webp');ft.minFilter=T.LinearFilter;ft.generateMipmaps=false;
    var fc=new T.Mesh(new T.SphereGeometry(1,18,14,Math.PI/2-1.02,2.04,.42,2.3),new T.MeshLambertMaterial({map:ft,transparent:true,depthWrite:false}));fc.scale.set(.406,.477,.406);fc.renderOrder=2;hd.add(fc);
  }
  if(p.beard){var bd=new T.Mesh(new T.SphereGeometry(1,16,8,.05,Math.PI-.1,1.9,1.1),S(p.beard));bd.scale.set(.403,.474,.403);hd.add(bd);}
  var cap=new T.Mesh(new T.SphereGeometry(1,16,8,0,6.2832,0,1.42),hairM);cap.scale.set(.415,.485,.415);cap.rotation.x=-.5;hd.add(cap);
  function lump(x,y,z,r,sy){var m=new T.Mesh(icoG,hairM);m.position.set(x,y,z);m.scale.set(r,r*(sy||1),r);m.rotation.set(x*7+i,y*5,z*9);hd.add(m);}
  var k,a,st=p.style;
  if(st==='shoulder'){
    for(k=0;k<16;k++){a=k/16*6.283;if(Math.sin(a)<-.35)continue;
      lump(Math.cos(a)*.42,.12+Math.sin(k*2.3)*.06,-Math.sin(a)*.4-.02,.2);
      lump(Math.cos(a)*.45,-.09,-Math.sin(a)*.42-.04,.18);
      lump(Math.cos(a)*.43,-.26+Math.sin(k*1.9)*.02,-Math.sin(a)*.38-.06,.15);}
    for(k=0;k<7;k++){a=(k/6-.5)*2.2;lump(Math.sin(a)*.3,.52,-.02-Math.abs(a)*.05,.19);lump(Math.sin(a)*.34,.44,-.24,.2);}
    lump(-.43,.28,.1,.14);lump(.43,.28,.1,.14);lump(-.46,0,.1,.14);lump(.46,0,.1,.14);lump(-.44,-.22,.1,.13);lump(.44,-.22,.1,.13);}
  else if(st==='curly'||st==='curlfade'){var sd=st==='curly'?1:.45;if(!p.cap){for(k=0;k<12;k++){a=k/12*6.283;lump(Math.cos(a)*.3,.4+Math.sin(k*1.7)*.03,Math.sin(a)*.27-.04,.15);}
    for(k=0;k<6;k++){a=k/6*6.283;lump(Math.cos(a)*.14,.52,Math.sin(a)*.13-.02,.15);}}
    if(sd===1)for(k=0;k<10;k++){a=Math.PI*.1+k/9*Math.PI*1.8;if(Math.sin(a)<-.2)continue;lump(Math.cos(a)*.41,.2,-Math.sin(a)*.38,.14);}}
  else{var up=st==='spiky'?1.5:st==='short'?.8:1.15;for(k=0;k<5;k++){a=(k/4-.5)*1.5;lump(Math.sin(a)*.28,.44,.2-Math.abs(a)*.08,.16,up);lump(Math.sin(a)*.3,.47,-.02,.17,up*.9);lump(Math.sin(a)*.28,.42,-.22,.16);}
    if(st!=='short'){lump(.06,.56,.22,.14,up);lump(-.1,.54,.14,.13,up);}}
  /* boné: copa por cima do cabelo e aba para a frente */
  if(p.cap){var capM=S(p.cap),dome=new T.Mesh(new T.SphereGeometry(1,18,10,0,6.2832,0,1.4),capM);dome.scale.set(.44,.5,.45);dome.position.set(0,.07,-.01);dome.rotation.x=-.16;hd.add(dome);
    var visor=ball(1,capM,0,.25,.47,hd,.3,.028,.22);visor.rotation.x=.1;ball(.045,capM,0,.57,-.1,hd);
    if(p.capStar){var sh=new T.Shape();for(var q=0;q<10;q++){var ra=q%2?.045:.11,an=q/10*6.2832+Math.PI/2;sh[q?'lineTo':'moveTo'](Math.cos(an)*ra,Math.sin(an)*ra);}
      var star=new T.Mesh(new T.ShapeGeometry(sh),new T.MeshBasicMaterial({color:p.capStar,side:T.DoubleSide}));star.position.set(0,.38,.41);star.rotation.x=-.42;hd.add(star);}}
  LL.a.rotation.x=LR.a.rotation.x=-1.2;
  LL.k.rotation.x=LR.k.rotation.x=.4;
  AL.a.rotation.x=AR.a.rotation.x=-.92;
  AL.k.rotation.x=AR.k.rotation.x=-.42;
  return {group:g,left:AL.a,right:AR.a};
 }

 const index=PEOPLE.findIndex(person=>person.id===id);
 const person=PEOPLE[index]||{stock:true,s:1,skin:id==='thiaga'?0xd69b76:0xb98260,hair:0x38272c,style:'short',shirt:id==='thiaga'?0xe887ba:0x61b5a3,sunga:0x4b3976};
 return makeChar(person,Math.max(0,index));
}
export function canShape(T,hex,straw){var pos=[],nor=[],col=[],c=new T.Color(),m=new T.Matrix4(),e=new T.Euler(),q=new T.Quaternion(),v=new T.Vector3(),one=new T.Vector3(1,1,1);
      function add(g,color,x,y,z,rx,rz,sx,sz){if(g.index){var indexed=g;g=indexed.toNonIndexed();indexed.dispose();}m.compose(v.set(x,y,z),q.setFromEuler(e.set(rx||0,0,rz||0)),one.set(sx||1,1,sz||1));g.applyMatrix4(m);
        var p=g.attributes.position.array,n=g.attributes.normal.array,k;c.set(color);for(k=0;k<p.length;k+=3){pos.push(p[k],p[k+1],p[k+2]);nor.push(n[k],n[k+1],n[k+2]);col.push(c.r,c.g,c.b);}g.dispose();}
      add(new T.CylinderGeometry(.27,.27,.8,12,1,true),hex,0,0,0);                       // corpo
      add(new T.CylinderGeometry(.276,.276,.2,12,1,true),hex===0xd8dbe0?0xc4122f:0xfbf7ea,0,-.02,0); // rótulo
      add(new T.CylinderGeometry(.2,.27,.11,12,1,true),0xd8dbe0,0,.455,0);               // gargalo
      add(new T.CylinderGeometry(.2,.2,.02,12),0xeceef2,0,.52,0);                        // tampa
      add(new T.CylinderGeometry(.27,.2,.09,12),0xb9bdc7,0,-.445,0);                     // fundo
      add(new T.CylinderGeometry(.075,.075,.012,8),0x15111f,0,.535,.075,0,0,1,1.35);     // boca aberta
      add(new T.BoxGeometry(.085,.014,.15),0xf6f7fa,0,.565,-.05,-.55);                   // lacre levantado
      if(straw){add(new T.CylinderGeometry(.026,.026,.5,6,1,true),0xfbf7ea,.03,.72,.11,0,-.12);add(new T.CylinderGeometry(.027,.027,.14,6,1,true),0xc4122f,.03,.8,.11,0,-.12);
        add(new T.CylinderGeometry(.026,.026,.2,6),0xc4122f,.14,1,.11,0,-1.15);}         // canudo dobrado
      var g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));return g;}
