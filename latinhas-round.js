export const ROUND_SECONDS=30;
export const LAKE={left:-59,right:59,far:-33,shore:33};
export const CAN_LIMIT=72;
const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));

export function startRound(random=Math.random) {
  const boat={x:0,z:23};
  const cans=[];
  let elapsed=0, score=0, picked=0, last=-9, rain=false;
  function spawn(wanted,gap=.08) {
    const quantity=Math.min(wanted,CAN_LIMIT-cans.length);
    for(let i=0;i<quantity;i++){
      let x,z;
      for(let attempt=0;attempt<60;attempt++){
        const angle=random()*Math.PI*2, radius=8+random()*(10+cans.length*.3);
        x=clamp(boat.x+Math.cos(angle)*radius,LAKE.left+3,LAKE.right-3);
        z=clamp(boat.z+Math.sin(angle)*radius,LAKE.far+3,LAKE.shore-3);
        if(Math.hypot(x-boat.x,z-boat.z)>=7&&!cans.some(can=>Math.hypot(x-can.x,z-can.z)<5))break;
      }
      const fromX=(random()-.5)*45,fromZ=LAKE.shore+4;
      const distance=Math.hypot(x-fromX,z-fromZ);
      cans.push({x,z,fromX,fromZ,age:-i*gap,flight:.75+distance*.007,height:3+distance*.11,turn:random()*6});
    }
  }
  spawn(1);
  return {
    boat,cans,
    get elapsed(){return elapsed;},
    get score(){return score;},
    get picked(){return picked;},
    get raining(){return rain;},
    advance(seconds,x,z) {
      const dt=clamp(seconds,0,ROUND_SECONDS-elapsed);
      if(dt===0)return;
      elapsed+=dt;
      const scale=6*dt/Math.max(1,Math.hypot(x,z));
      boat.x=clamp(boat.x+x*scale,LAKE.left+1,LAKE.right-1);
      boat.z=clamp(boat.z+z*scale,LAKE.far+1,LAKE.shore-1);
      if(!rain&&elapsed>=ROUND_SECONDS-5){rain=true;spawn(Math.max(8,picked),.05);}
      for(const can of cans)can.age+=dt;
      for(let i=cans.length-1;i>=0;i--){
        const can=cans[i];
        if(can.age<can.flight||Math.hypot(can.x-boat.x,can.z-boat.z)>=2)continue;
        cans.splice(i,1);
        score+=elapsed-last<1.5?2:1;
        last=elapsed;picked++;
        spawn(2+Math.min(2,Math.floor(elapsed/10)));
      }
    },
  };
}
