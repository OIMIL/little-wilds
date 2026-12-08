const clamp=x=>Math.max(0,Math.min(1,x));
const ease=(a,b,x)=>{const k=clamp((x-a)/(b-a));return k*k*(3-2*k);};
const mix=(a,b,k)=>a+(b-a)*k;
export const harbor={quayY:1.25,quayZ:2.8,seaY:-.12,shipZ:5.2,cranes:[-7.4,-.5,6.4],loaderX:-.5,dockZ:-.15,cycleSeconds:72};
// A single one-way service loop. The circular ends keep a real turn radius;
// splines through closely spaced lane ends used to sweep trucks into furniture.
export const portRoad=Object.freeze({halfStraight:8.4,radius:1.9,centerZ:-2.05,width:1.55,turnWidth:2.15});
export const roadLength=4*portRoad.halfStraight+2*Math.PI*portRoad.radius;
const wrap=(n,length)=>((n%length)+length)%length;
export function truckPose(distance){
  const {halfStraight:a,radius:r,centerZ:z}=portRoad;
  // At distance zero the trailer is directly below the active spreader.
  let d=wrap(distance+a+harbor.loaderX+.36,roadLength);
  if(d<2*a)return {x:-a+d,z:z+r,fx:1,fz:0,curvature:0};
  d-=2*a;
  if(d<Math.PI*r){const angle=Math.PI/2-d/r;return {x:a+r*Math.cos(angle),z:z+r*Math.sin(angle),fx:Math.sin(angle),fz:-Math.cos(angle),curvature:-1/r};}
  d-=Math.PI*r;
  if(d<2*a)return {x:a-d,z:z-r,fx:-1,fz:0,curvature:0};
  d-=2*a;
  const angle=-Math.PI/2-d/r;
  return {x:-a+r*Math.cos(angle),z:z+r*Math.sin(angle),fx:Math.sin(angle),fz:-Math.cos(angle),curvature:-1/r};
}
export function portRoadWidth(distance){
  const p=truckPose(distance),approach=p.curvature?0:Math.max(0,portRoad.halfStraight-Math.abs(p.x));
  return mix(portRoad.turnWidth,portRoad.width,ease(0,1.7,approach));
}

// Positions are accumulated in metres, never reset at a timed animation cut.
// Every driver brakes for the next vehicle, including the stationary loader.
export function createHarborTraffic(){
  const vehicles=[0,1,2].map(id=>({id,distance:id*roadLength/3,speed:0,scale:id?.82:1}));
  let elapsed=0,lap=0,driving=false;
  const minGap=4.65,releaseTime=harbor.cycleSeconds*.76;
  function step(dt){
    const count=Math.ceil(Math.max(0,dt)*60),h=count?dt/count:0;
    for(let n=0;n<count;n++){
      elapsed+=h;
      if(elapsed>=releaseTime)driving=true;
      const advances=vehicles.map(v=>{
        let gap=roadLength;
        for(const other of vehicles)if(other!==v)gap=Math.min(gap,wrap(other.distance-v.distance,roadLength));
        const station=v.id===0?Math.max(0,(lap+(driving?1:0))*roadLength-v.distance):Infinity;
        const room=Math.max(0,Math.min(gap-minGap,station));
        const target=Math.min(v.id===0?1.6:v.id===1?1.3:1.45,Math.sqrt(2*1.1*room));
        v.speed=Math.max(0,Math.min(target,v.speed+.65*h));
        return Math.min(v.speed*h,room);
      });
      vehicles.forEach((v,i)=>v.distance+=advances[i]);
      if(driving&&(lap+1)*roadLength-vehicles[0].distance<1e-5){
        vehicles[0].distance=(++lap)*roadLength;vehicles[0].speed=0;elapsed=0;driving=false;
      }
    }
    const loading=harborCycle(Math.min(elapsed,harbor.cycleSeconds-.00001));
    return {loading,driving,elapsed,lap,cargoVisible:!loading.onTruck||vehicles[0].distance-lap*roadLength<roadLength*.52,
      vehicles:vehicles.map(v=>({...v,...truckPose(v.distance)}))};
  }
  return {step};
}
export function containerManifest(){
  const yard=[],ship=[];
  for(let row=0;row<3;row++)for(let col=0;col<6;col++){
    const levels=2+(col*3+row*5)%3;
    for(let level=0;level<levels;level++)yard.push({x:-10.35+col*2.43,z:-10.6+row*1.82,level,color:(col*2+row*3+level)%6,reefer:false});
  }
  for(let col=0;col<3;col++)for(let level=0;level<2;level++)yard.push({x:4.4+col*2.5,z:-10.6,level,color:(col+2)%6,reefer:false});
  for(let col=0;col<3;col++)yard.push({x:5.15+col*2.6,z:-6.25,level:0,color:5,reefer:true});
  for(let row=0;row<3;row++)for(let col=0;col<7;col++){
    const levels=col===2&&row===1?3:1+(col+row)%3;
    for(let level=0;level<levels;level++){
      // The central top box belongs to the animated spreader, never to both.
      if(col===2&&row===1&&level===2)continue;
      ship.push({x:-4.5+col*2,z:(row-1)*1.1,level,color:(col+row*2+level)%6});
    }
  }
  return {yard,ship};
}
export function harborCycle(time){
  const p=((time/harbor.cycleSeconds)%1+1)%1;
  const trolleyZ=p<.23?harbor.shipZ:p<.46?mix(harbor.shipZ,harbor.dockZ,ease(.23,.46,p)):p<.76?harbor.dockZ:mix(harbor.dockZ,harbor.shipZ,ease(.76,1,p));
  let hookY=7.4;
  if(p<.10)hookY=mix(7.4,2.97,ease(0,.10,p));
  else if(p<.16)hookY=2.97;
  else if(p<.23)hookY=mix(2.97,7.4,ease(.16,.23,p));
  else if(p>=.46&&p<.58)hookY=mix(7.4,2.575,ease(.46,.58,p));
  else if(p>=.58&&p<.64)hookY=2.575;
  else if(p>=.64&&p<.76)hookY=mix(2.575,7.4,ease(.64,.76,p));
  return {phase:p,trolleyZ,hookY,attached:p>=.16&&p<.64,onTruck:p>=.64};
}
