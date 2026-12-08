import {fishingStair} from './fishing-architecture.js';

// Small homes occupy the contour terraces; the harbour is carved into the
// south-east shore. All builders use this field for the same solid shoreline.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function islandDistance(x,z){
  const main=(Math.hypot((x+.6)/10,(z+2.3)/9)-1)*9;
  const west=(Math.hypot((x+5)/4.9,(z-3.1)/5.2)-1)*4.9;
  const bay=(Math.hypot((x-3.6)/5.0,(z-6.4)/4.55)-1)*4.55;
  return Math.max(Math.min(main,west),-bay)+.12*Math.sin(x*1.7+z*.6)+.08*Math.sin(z*2.2);
}
export function islandRawHeight(x,z){
  const d=-islandDistance(x,z);
  const slope=1.1+(7-z)*.145+1.1*Math.exp(-((x+1.9)**2/28+(z+6.9)**2/15));
  return -.8*(1-smooth(-1,0,d))+slope*smooth(0,1.2,d);
}
const rows=[
  [[-4.9,-7.5],[-2,-8],[.7,-7.3],[3.65,-7.0]],
  [[-6.8,-5],[-4.3,-4.4],[-.85,-4.85],[2.1,-4.45],[4.8,-4.2],[7.2,-3.4]],
  [[-7.4,-2],[-5,-1.6],[-1.1,-1.1],[1.9,-1.55],[4.65,-.8],[6.9,-.6]],
  [[-7.6,1.3],[-4.9,1.45],[-1.7,1.7]],
  [[-6.7,4.2],[-3.8,4.3]]
];
export const fishingHomes=rows.flat().map(([sx,sz],i)=>{
  const x=sx+Math.cos(i*1.8)*.22,z=sz+Math.sin(i*2.4)*.29;
  return {x,z,w:[1.22,1.48,2.02,1.42,1.8,2.05,1.32,1.72][i%8],d:[1.32,1.62,1.48,1.77][i%4],h:[1.45,2.42,1.87,2.82,1.63,1.76,2.12][i%7],
    a:[-.38,.23,1.3,.39,-.19,-1.18,.12,-.55][i%8],kind:i%6,age:i%4,
    roof:[0x78858a,0x6c7b80,0x89928e,0x73817f,0x81898a][i%5],y:islandRawHeight(x,z)};
});
export function homeLocal(p,x,z){const c=Math.cos(p.a),s=Math.sin(p.a);return [p.x+x*c+z*s,p.z-x*s+z*c];}
export function homeDistance(p,x,z,pad=0){const c=Math.cos(p.a),s=Math.sin(p.a),dx=x-p.x,dz=z-p.z;return Math.max(Math.abs(dx*c-dz*s)-p.w/2-pad,Math.abs(dx*s+dz*c)-p.d/2-pad);}
export function siteDistance(p,x,z,pad=0){const c=Math.cos(p.a),s=Math.sin(p.a),dx=x-p.x,dz=z-p.z,xx=dx*c-dz*s,zz=dx*s+dz*c,b=p.bounds||[-p.w/2,p.w/2,-p.d/2,p.d/2],qx=Math.abs(xx-(b[0]+b[1])/2)-(b[1]-b[0])/2-pad,qz=Math.abs(zz-(b[2]+b[3])/2)-(b[3]-b[2])/2-pad;return Math.hypot(Math.max(0,qx),Math.max(0,qz))+Math.min(Math.max(qx,qz),0);}
export function sitePolygon(p,pad=0){const b=p.bounds||[-p.w/2,p.w/2,-p.d/2,p.d/2];return [[b[0]-pad,b[2]-pad],[b[1]+pad,b[2]-pad],[b[1]+pad,b[3]+pad],[b[0]-pad,b[3]+pad]].map(([x,z])=>homeLocal(p,x,z));}
export function sitesOverlap(a,b,pad=0){
  const A=sitePolygon(a,pad),B=sitePolygon(b,pad);
  for(const P of [A,B])for(let i=0;i<4;i++){const p=P[i],q=P[(i+1)%4],nx=q[1]-p[1],nz=p[0]-q[0],aa=A.map(v=>v[0]*nx+v[1]*nz),bb=B.map(v=>v[0]*nx+v[1]*nz);if(Math.max(...aa)<Math.min(...bb)||Math.max(...bb)<Math.min(...aa))return false;}
  return true;
}
// Reserve the complete roof / porch / annex, rather than just the wall box.
for(const p of fishingHomes){p.bounds=[-p.w/2-(p.kind===5?.43:.22),p.w/2+(p.kind===1?.42:.22),-p.d/2-.22,p.d/2+(p.kind===4?.68:.4)];if(p.kind===4)p.h=Math.max(2.4,p.h);}
fishingHomes[19].bounds[3]=fishingHomes[19].d/2+.95;
const placed=[];
// A real unloading / turning area at the head of the harbour stair. Reserve
// it before placing roofs, annexes and drying fixtures, not just wall centres.
export const fishingCargoLanding={x:fishingStair.x0-.68,z:fishingStair.z,w:1.36,d:fishingStair.width+.22,a:0,y:islandRawHeight(fishingStair.x0,fishingStair.z)};
export function fishingAccessContains(x,z,padding=.16){
  return (x>=fishingStair.x0-padding&&x<=fishingStair.x1+padding&&Math.abs(z-fishingStair.z)<=fishingStair.width/2+padding)||siteDistance(fishingCargoLanding,x,z,padding)<=0;
}
function stairRelief(x,z,y){
  const st=fishingStair;
  if(x<=st.x0||x>st.x1+.22||Math.abs(z-st.z)>st.width/2+.22)return y;
  const run=(st.x1-st.x0)/st.steps,index=Math.max(0,Math.min(st.steps-1,Math.floor((x-st.x0)/run)));
  const top=fishingCargoLanding.y+.045-index*(fishingCargoLanding.y+.045-st.bottom)/st.steps;
  // Carve the hillside below the solid stair core, including a mesh-cell
  // margin so terrain triangles cannot reappear through the tread edges.
  return Math.min(y,top-.22);
}
Object.assign(fishingHomes[15],{w:1.25,d:1.35,h:1.75,kind:0,bounds:[-.845,.845,-.895,1.075]});
// The former stair-side cottage moves to the upper hamlet. Squeezing it a few
// centimetres away merely displaced the repair shelter into the freight route.
Object.assign(fishingHomes[20],{x:6.5,z:-5.9});
for(const p of fishingHomes){
  const original={x:p.x,z:p.z,a:p.a};let best=null,bestCost=Infinity;
  for(let ring=0;ring<17;ring++)for(let j=0;j<(ring?24:1);j++){
    const a=j*Math.PI/12,q={...p,x:original.x+Math.cos(a)*ring*.18,z:original.z+Math.sin(a)*ring*.18};
    if(sitePolygon(q).some(([x,z])=>islandDistance(x,z)>-.18)||placed.some(other=>sitesOverlap(q,other,.055))||sitesOverlap(q,fishingCargoLanding,.10))continue;
    const cost=(q.x-original.x)**2+(q.z-original.z)**2;if(cost<bestCost){best=q;bestCost=cost;}
  }
  if(!best)throw new Error(`No safe fishing-house parcel ${placed.length+1}`);Object.assign(p,{x:best.x,z:best.z,y:islandRawHeight(best.x,best.z)});placed.push(p);
}
const fixtureSpecs=[
  ['shed',-5.1,6.2,1.85,1.45,-.12],
  ['net',-6.9,6.05,2.25,.62,-.22],['net',-8.5,.15,1.95,.62,-.5],['net',-.9,2.95,1.9,.62,.25],
  ['laundry',-3.0,-9.3,1.65,.8,.1],['laundry',5.7,-6.1,1.65,.8,-.18],
  ['garden',6.3,-5.85,1.2,.95,.2],['garden',-5.75,-6.6,1.2,.95,-.1],['garden',-7.8,4.95,1.2,.95,.3],
  ['tree',-.1,-.05,.95,.95,0],['tree',-7.9,-6.5,.95,.95,0],['tree',5.9,-6.2,.95,.95,0],['tree',-8.1,3.6,.95,.95,0],['tree',7.95,-2,.95,.95,0],
  ['bench',.75,.1,1,.55,.1],['bench',-1.1,.5,1,.55,1.8],['bench',-4.1,5.8,1,.55,0],
  ['lamp',-5.4,5.9,.4,.4,0],['lamp',-2.7,-3.1,.4,.4,0],['lamp',2.1,-5.8,.4,.4,0]
];
export const fishingFixtures=[];
for(const [kind,px,pz,w,d,a]of fixtureSpecs){
  let best=null,cost=Infinity;
  for(let ring=0;ring<=25;ring++)for(let j=0;j<(ring?24:1);j++){
    const angle=j*Math.PI/12,p={kind,x:px+Math.cos(angle)*ring*.22,z:pz+Math.sin(angle)*ring*.22,w,d,a};
    const corners=sitePolygon(p,.12);
    if(corners.some(([x,z])=>islandDistance(x,z)>-.3)||placed.some(q=>sitesOverlap(p,q,.12))||fishingFixtures.some(q=>sitesOverlap(p,q,.15))||sitesOverlap(p,fishingCargoLanding,.15))continue;
    // A drying yard belongs inland on a shallow contour, not on the cliff lip.
    // Checking the unmodified relief avoids manufacturing a floating plateau.
    if(kind==='net'){
      const heights=corners.map(([x,z])=>islandRawHeight(x,z));
      if(corners.some(([x,z])=>islandDistance(x,z)>-1.05)||Math.max(...heights)-Math.min(...heights)>.38)continue;
    }
    const c=(p.x-px)**2+(p.z-pz)**2;if(c<cost){best=p;cost=c;}
  }
  if(best){best.y=islandRawHeight(best.x,best.z);fishingFixtures.push(best);}
}
export function islandHeight(x,z){
  let closest=null,distance=.38;
  for(const p of groundPads){const d=siteDistance(p,x,z);if(d<=.02)return stairRelief(x,z,p.y);if(d<distance){closest=p;distance=d;}}
  const y=islandRawHeight(x,z),relief=closest?y+(closest.y-y)*(1-smooth(.02,.38,distance))*smooth(0,.25,-islandDistance(x,z)):y;
  return stairRelief(x,z,relief);
}
const groundPads=[fishingCargoLanding,...fishingHomes,...fishingFixtures];
export function homeBuiltDistance(p,x,z){
  let d=siteDistance({...p,bounds:[-p.w/2-.065,p.w/2+.065,-p.d/2-.065,p.d/2+.08]},x,z);
  if(p.kind===1)d=Math.min(d,siteDistance({...p,bounds:[p.w/2-.4,p.w/2+.26,-.7,.2]},x,z));
  if(p.kind===5)d=Math.min(d,siteDistance({...p,bounds:[-p.w/2-.27,-p.w/2+.37,-.2-p.d*.36,-.2+p.d*.36]},x,z));
  return d;
}
export const fishingDocks=[{x:-.45,z:5.3,w:1.28,d:3.8},{x:2.5,z:7.7,w:7.2,d:1},{x:3.75,z:5.9,w:.95,d:2.6}];
export const fishingMoorings=[
  {x:1.15,z:5.8,a:.03,k:.85,c:0x739c9a,cabin:true},
  {x:2.4,z:5.65,a:.08,k:.69,c:0xb77e68,cabin:false},
  {x:5.2,z:5.8,a:-.17,k:.83,c:0x7895ac,cabin:true},
  {x:.1,z:9.0,a:1.5,k:.7,c:0xc4ae78,cabin:false},
  {x:3.0,z:9.1,a:1.58,k:.86,c:0x8da88b,cabin:true},
  {x:-8.4,z:8.8,a:.55,k:.62,c:0xb88472,cabin:false}
];
export function fishingBoatPose(time){const a=time*.024;return {x:Math.cos(a)*10.35,z:10.85+Math.sin(a)*.6,a:Math.atan2(-Math.sin(a)*10.35,Math.cos(a)*.6),k:.87};}
export const fishingRoutes=[
  {width:.86,points:[[-4.4,6.6],[-2.4,5.8],[-2.35,3.2],[-3.0,2.9],[-3.0,.2],[-3.0,-.15],[-2.5,-3.05],[-2.6,-5.5],[-2.8,-6.2],[-1.6,-6.2]]},
  {width:.7,points:[[-8.2,-.05],[-5.8,-.15],[-3,-.1],[0,-.05],[3.0,.1],[5.65,.4],[7.5,1.0]]},
  {width:.68,points:[[-7.8,-3.25],[-5.4,-3.15],[-2.5,-3.05],[.3,-3.1],[3.3,-2.85],[6.4,-2.05],[8,-1.7]]},
  {width:.65,points:[[-5.0,-5.95],[-2.75,-6.0],[-.3,-6],[2.2,-5.8],[4.9,-5.45]]},
  {width:.72,points:[[-8.0,3.15],[-5.9,3.2],[-3.0,2.9],[-.9,3.0]]},
  {width:.64,points:[[-7.3,5.7],[-5.1,5.8],[-2.4,5.8]]}
  ,{width:.58,points:[[-2.4,4.45],[-1.9,4.0],[-1.8,3.4]]}
];
