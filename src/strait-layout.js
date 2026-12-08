import {CatmullRomCurve3,CubicBezierCurve3,CurvePath,Vector3} from 'three';

const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
export const straitBridge=Object.freeze({end:9,tower:4.4,top:7.85,cableLow:3.18,halfWidth:.69,cableOffset:.82,lane:.225,roadWidth:1.17});
export const straitTileHalf=12.5;
export const insideStraitTile=(x,z,margin=0)=>Math.max(Math.abs(x),Math.abs(z))<=straitTileHalf-margin;
// Clip full-width geometry at the diorama cut, not just its centreline.
export function clipStraitRoadSegment(a,b){
  let lo=0,hi=1;
  for(const axis of [0,2]){
    const delta=b[axis]-a[axis];
    if(Math.abs(delta)<1e-10){if(Math.abs(a[axis])>straitTileHalf)return null;continue;}
    const u=(-straitTileHalf-a[axis])/delta,v=(straitTileHalf-a[axis])/delta;
    lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));if(lo>hi)return null;
  }
  return [lo,hi].map(t=>a.map((v,i)=>mix(v,b[i],t)));
}
export function clipStraitRoadPolygon(points){
  let polygon=points;
  for(const axis of [0,2])for(const side of [-1,1]){
    const result=[];
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length],insideA=side*a[axis]<=straitTileHalf,insideB=side*b[axis]<=straitTileHalf;
      if(insideA)result.push(a);
      if(insideA!==insideB){const t=(side*straitTileHalf-a[axis])/(b[axis]-a[axis]);result.push(a.map((v,j)=>mix(v,b[j],t)));}
    }
    polygon=result;
  }
  return polygon;
}
export const leftShore=z=>-6.7+1.05*Math.sin(z*.35+.7)+.45*Math.cos(z*.8);
export const rightShore=z=>6.2+1.15*Math.sin(z*.32-1)+.38*Math.sin(z*.78);
export const straitLandDistance=(x,z)=>Math.max(leftShore(z)-x,x-rightShore(z));
export const bridgeDeckY=x=>2.22+.18*Math.cos(x/9*Math.PI/2);
export function bridgePoint(x,y=bridgeDeckY(x),side=0){return [x+side*.242535625,y,-x*.25+side*.9701425];}
export function bridgeCableY(x){
  const {tower,top,cableLow,end}=straitBridge,a=Math.abs(x);
  if(a<=tower)return cableLow+(top-cableLow)*(x/tower)**2;
  const t=Math.min(1,(a-tower)/(end-tower));return mix(top,2.55,1-(1-t)**2);
}
function rawHeight(x,z){
  const d=straitLandDistance(x,z),left=x<0;
  const hill=(cx,cz,sx,sz)=>Math.exp(-((x-cx)**2/sx+(z-cz)**2/sz));
  const upland=left?.86+1.75*hill(-10,-8,12,30)+1.15*hill(-10.7,6.5,11,23):1.05+4.3*hill(10,-8.2,20,29)+1.8*hill(11.3,-8.6,3.1,3)+1.7*hill(11,2.3,15,25)+1.25*hill(10,10,15,22);
  const ridge=.15*Math.sin(x*1.2+z*.9)+.12*Math.abs(Math.sin(z*1.45-x*.4));
  return d<0?mix(-.86,.015,smooth(-.8,0,d)):(upland+ridge)*smooth(0,left?2.05:3.1,d);
}
const curve=points=>new CatmullRomCurve3(points.map(p=>new Vector3(...p)),false,'centripetal');
// Turn inland, with a broad, nearly circular sweep instead of a tiny
// Catmull-Rom hairpin at the abutment. The final tangent matches the span.
const approachRadius=2.2,turnAngle=Math.PI/2+Math.atan(.25),handle=4/3*Math.tan(turnAngle/4)*approachRadius;
const turnEnd=new Vector3(...bridgePoint(-9));
const turnStart=new Vector3(turnEnd.x-approachRadius*(1+.242535625),2.06,turnEnd.z-approachRadius*.9701425);
export const leftApproach=new CurvePath();
leftApproach.add(new CubicBezierCurve3(new Vector3(-12.5,2.18,-7.3),new Vector3(-11,2.06,-6),new Vector3(turnStart.x,turnStart.y-(turnStart.z+3.6)*.06/handle,-3.6),turnStart));
leftApproach.add(new CubicBezierCurve3(turnStart,turnStart.clone().add(new Vector3(0,.06,handle)),turnEnd.clone().add(new Vector3(-handle*.9701425,-handle*.9701425*Math.PI*.01,handle*.242535625)),turnEnd));
export const rightApproach=curve([[9,bridgeDeckY(9),-2.25],[10.2,2.45,-2.55],[11.15,3.18,-4.4],[10.5,4.05,-6.25],[8.8,4.55,-8.05],[9.8,4.85,-10.2],[12.5,4.92,-11.2]]);
const leftRoadPoints=leftApproach.getSpacedPoints(150),rightRoadPoints=rightApproach.getPoints(150);
const spanRoadPoints=Array.from({length:181},(_,i)=>new Vector3(...bridgePoint(-9+i*.1)));
const approaches=[...leftRoadPoints,...spanRoadPoints,...rightRoadPoints];
export function roadNearest(x,z){
  let best=null,d2=Infinity;
  for(const p of approaches){const d=(x-p.x)**2+(z-p.z)**2;if(d<d2){d2=d;best=p;}}
  return {distance:Math.sqrt(d2),y:best.y,x:best.x,z:best.z};
}
function roadGround(x,z){
  const y=rawHeight(x,z),d=straitLandDistance(x,z);if(d<.05)return y;
  const road=roadNearest(x,z),k=(1-smooth(1.12,1.95,road.distance))*smooth(.05,.3,d);
  const underSpan=Math.abs(road.x)<=straitBridge.end+1e-6&&Math.abs(road.z+road.x*.25)<.01;
  // Cut a real bridgehead bench below the full steel / floorbeam envelope.
  // Approaches still have solid ground directly under their thin road surface.
  return mix(y,road.y-(underSpan?.34:.055),k);
}
export const straitHomes=[[-11.25,-10.35,.96,.8,1.1],[-9.65,-10.55,1.05,.84,1.32],[-8.35,-10.1,.82,.9,.95],[-11.1,-8.9,.84,.77,.88],[-9.6,-8.9,.9,.8,1.02]].map(([x,z,w,d,h],i)=>({x,z,w,d,h,roof:i%2?0x7c9291:0xae7560,y:roadGround(x,z)}));
export const straitLookout={x:-8.05,z:8.35,w:1.25,d:1.05,y:roadGround(-8.05,8.35)};
const groundPlots=[...straitHomes,straitLookout];
export function homeDistance(p,x,z,pad=0){return Math.max(Math.abs(x-p.x)-p.w/2-pad,Math.abs(z-p.z)-p.d/2-pad);}
export function straitHeight(x,z){
  const y=roadGround(x,z);let nearest=null,distance=.3;
  for(const p of groundPlots){const d=homeDistance(p,x,z,.16);if(d<=0)return p.y;if(d<distance){nearest=p;distance=d;}}
  return nearest?mix(y,nearest.y,1-smooth(0,.3,distance)):y;
}
export function straitWave(x,z,t,w=.38){return Math.sin(x*1.15+z*.6+t*.9)*(.035+w*.045)+Math.sin(z*2.05-x*.35-t*.8)*.025;}

// Traffic, painted lanes and the structural deck all share this exact 3-D
// alignment. Arc-length sampling prevents cars speeding up in the bends.
export const bridgeRoadPoints=[...leftRoadPoints,...spanRoadPoints.slice(1),...rightRoadPoints.slice(1)];
const lengths=[0];for(let i=1;i<bridgeRoadPoints.length;i++)lengths.push(lengths.at(-1)+bridgeRoadPoints[i].distanceTo(bridgeRoadPoints[i-1]));
export const bridgeRoadLength=lengths.at(-1);
export function bridgeRoadPose(distance,direction=1,lane=straitBridge.lane){
  const d=((distance%bridgeRoadLength)+bridgeRoadLength)%bridgeRoadLength;let lo=1,hi=lengths.length-1;
  while(lo<hi){const m=(lo+hi)>>1;if(lengths[m]<d)lo=m+1;else hi=m;}
  const i=lo,a=bridgeRoadPoints[i-1],b=bridgeRoadPoints[i],p=a.clone().lerp(b,(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1)),f=b.clone().sub(a).normalize(),horizontal=Math.hypot(f.x,f.z),nx=f.z/horizontal,nz=-f.x/horizontal;
  return {x:p.x+nx*lane*direction,y:p.y,z:p.z+nz*lane*direction,fx:f.x*direction,fy:f.y*direction,fz:f.z*direction};
}
export function straitBoatPose(time,index){
  const z=((time*(.14+index*.008)+index*7.1)%26)-13;
  const x=[-1.65,1.55,.1][index]+Math.sin(z*.18+index)*.17;
  return {x,z,a:Math.atan2(.17*.18*Math.cos(z*.18+index),1)};
}
