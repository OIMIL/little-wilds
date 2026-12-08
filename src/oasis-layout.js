import {CatmullRomCurve3,Vector3,BufferGeometry,Float32BufferAttribute,Color} from 'three';

const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
export const oasisWaterLevel=.42;
export const oasisRocks=[
  {x:-3.2,z:-10.2,w:6,d:3.4,h:5.6},{x:.8,z:-10.4,w:3.2,d:2.7,h:3.4},
  {x:-7.4,z:-10,w:2.8,d:3.2,h:3.6},{x:-11,z:-5.9,w:2.45,d:4.4,h:3.2},
  {x:-11,z:-2.6,w:2.4,d:2.8,h:2.6},{x:11,z:1.2,w:2.5,d:5.2,h:3.6},
  {x:11.0,z:6.0,w:2.3,d:2.5,h:2.0},{x:-10,z:7,w:3.2,d:2.1,h:1.8},
  {x:-8.8,z:6.2,w:1.6,d:1.5,h:1.1}
];
const river=points=>new CatmullRomCurve3(points.map(([x,z])=>new Vector3(x,0,z)),false,'centripetal').getPoints(90);
export const oasisRivers=[
  {width:.69,points:river([[12.65,-5.5],[10.2,-4.6],[8,-3.1],[6.18,-1.67],[4.3,-.6]])},
  {width:.77,points:river([[-3.7,2],[-4.72,3.68],[-5.9,6.4],[-5.4,8.9],[-6.2,12.65]])}
];
const segments=oasisRivers.flatMap(r=>r.points.slice(1).map((p,i)=>{const a=r.points[i],dx=p.x-a.x,dz=p.z-a.z;return {x:a.x,z:a.z,dx,dz,length2:dx*dx+dz*dz,width:r.width};}));
export function oasisWaterDistance(x,z){
  const lake=(Math.hypot(x/5.15,(z-.2)/3.25)-1)*3.25+.12*Math.sin(x*1.1+z*.6)+.07*Math.sin(z*2-x*.8);
  let channel=Infinity;
  for(const s of segments){const t=clamp(((x-s.x)*s.dx+(z-s.z)*s.dz)/s.length2);channel=Math.min(channel,Math.hypot(x-s.x-s.dx*t,z-s.z-s.dz*t)-s.width);}
  const k=Math.max(0,.6-Math.abs(lake-channel))/.6;
  return Math.min(lake,channel)-k*k*.15;
}
export function oasisRawHeight(x,z){
  const d=oasisWaterDistance(x,z);
  if(d<0)return oasisWaterLevel-.14-.43*smooth(0,2.3,-d);
  const dune=(cx,cz,wx,wz,h)=>h*Math.exp(-((x-cx)**2/wx+(z-cz)**2/wz));
  const relief=.12*Math.sin(x*.5+z*.29)+.08*Math.cos(z*.7)+dune(-8,-1,14,24,1.05)+dune(5,-9,35,12,.55)+dune(7,10,18,12,.4);
  return oasisWaterLevel-.14+smooth(0,1.8,d)+Math.max(-.08,relief)*smooth(0,2.5,d);
}
export function oasisRing(u){const a=u*Math.PI*2;return {x:Math.cos(a)*6.72,z:.2+Math.sin(a)*4.92,dx:-Math.sin(a)*6.72,dz:Math.cos(a)*4.92};}
export function oasisRingDistance(x,z){return Math.abs(Math.hypot(x/6.72,(z-.2)/4.92)-1)*4.92;}
export const oasisBridges=[-.385,2.35].map(a=>{const p=oasisRing(a/(Math.PI*2));return {x:p.x,z:p.z,a:Math.atan2(p.dx,p.dz),length:3.3,width:1.08};});
export function oasisLocal(p,x,z){const c=Math.cos(p.a||0),s=Math.sin(p.a||0);return [p.x+x*c+z*s,p.z-x*s+z*c];}
export function oasisSiteDistance(p,x,z,pad=0){
  const c=Math.cos(p.a||0),s=Math.sin(p.a||0),dx=x-p.x,dz=z-p.z,b=p.bounds||[-p.w/2,p.w/2,-p.d/2,p.d/2],xx=dx*c-dz*s,zz=dx*s+dz*c;
  const qx=Math.abs(xx-(b[0]+b[1])/2)-(b[1]-b[0])/2-pad,qz=Math.abs(zz-(b[2]+b[3])/2)-(b[3]-b[2])/2-pad;
  return Math.hypot(Math.max(0,qx),Math.max(0,qz))+Math.min(Math.max(qx,qz),0);
}
export function oasisSitePolygon(p,pad=0){const b=p.bounds||[-p.w/2,p.w/2,-p.d/2,p.d/2];return [[b[0]-pad,b[2]-pad],[b[1]+pad,b[2]-pad],[b[1]+pad,b[3]+pad],[b[0]-pad,b[3]+pad]].map(([x,z])=>oasisLocal(p,x,z));}
export function oasisSitesOverlap(a,b,pad=0){
  const A=oasisSitePolygon(a,pad),B=oasisSitePolygon(b,pad);
  for(const P of [A,B])for(let i=0;i<4;i++){const p=P[i],q=P[(i+1)%4],nx=q[1]-p[1],nz=p[0]-q[0],aa=A.map(v=>v[0]*nx+v[1]*nz),bb=B.map(v=>v[0]*nx+v[1]*nz);if(Math.max(...aa)<Math.min(...bb)||Math.max(...bb)<Math.min(...aa))return false;}
  return true;
}
export function oasisWallDistance(p,x,z){return oasisSiteDistance({...p,bounds:[-p.w/2-.08,p.w/2+.08,-p.d/2-.08,p.d/2+.10]},x,z);}
function parcelFits(p,placed){
  if(oasisSitePolygon(p,.12).some(([x,z])=>Math.max(Math.abs(x),Math.abs(z))>12.15||oasisWaterDistance(x,z)<.9))return false;
  if([...placed,...oasisRocks].some(q=>oasisSitesOverlap(p,q,.18)))return false;
  const b=p.bounds||[-p.w/2,p.w/2,-p.d/2,p.d/2];
  for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){const [x,z]=oasisLocal(p,mix(b[0],b[1],i/4),mix(b[2],b[3],j/4));if(oasisRingDistance(x,z)<.53)return false;}
  return true;
}
function place(specs,prior=[]){
  const placed=[];
  for(const p of specs){let best=null,cost=Infinity;
    for(let ring=0;ring<28;ring++)for(let j=0;j<(ring?24:1);j++){
      const a=j*Math.PI/12,q={...p,x:p.x+Math.cos(a)*ring*.16,z:p.z+Math.sin(a)*ring*.16};
      if(!parcelFits(q,[...prior,...placed]))continue;
      const d=(q.x-p.x)**2+(q.z-p.z)**2;if(d<cost){best=q;cost=d;}
    }
    if(!best)throw new Error(`No dry oasis parcel: ${p.kind||p.id} at ${p.x},${p.z}`);
    best.y=oasisRawHeight(best.x,best.z);placed.push(best);
  }
  return placed;
}
const homeSpecs=[
  [-8.4,-7.5,1.65,1.5,2.0,.12],[-5.5,-6.7,1.9,1.55,2.35,-.08],[-2.3,-6.9,1.7,1.65,1.85,.16],
  [.7,-7.0,1.55,1.55,2.1,-.13],[5.2,-7.3,1.9,1.6,2.0,.1],[8.2,-7.5,1.75,1.7,2.2,-.1],
  [-8.1,-2.9,1.7,1.65,1.75,1.1],[-8.4,.7,1.85,1.6,2.15,.92],[-7.9,3.7,1.55,1.45,1.6,.3],
  [8.5,.3,1.30,1.20,2.0,0],[8.5,4.3,1.45,1.4,1.65,-.2],
  [-3.3,9.0,1.85,1.55,1.9,.15],[-.6,8.6,1.75,1.6,1.65,-.14],[2.1,6.8,1.7,1.45,2.15,.05],[5.0,6.8,1.8,1.6,1.7,-.1]
].map(([x,z,w,d,h,a],id)=>({id,x,z,w,d,h,a,kind:'home',tower:[1,5,9].includes(id),awning:id%3!==0,bounds:[-w/2-.15,w/2+.15,-d/2-.15,d/2+(id%3!==0?.85:.4)]}));
export const oasisHomes=place(homeSpecs);
export const oasisFixtures=place([
  {kind:'tent',x:1.3,z:10.5,w:2.35,d:1.65,a:.12},
  {kind:'tent',x:4.3,z:10.6,w:2.0,d:1.7,a:-.12},
  {kind:'tent',x:3.2,z:-9.6,w:1.8,d:1.55,a:.22},
  {kind:'cart',x:6.8,z:-10.3,w:1.2,d:1.9,a:.25},
  {kind:'cart',x:-9.2,z:10.4,w:1.2,d:1.85,a:-.3},
  {kind:'stall',x:7.9,z:7.8,w:1.8,d:1.4,a:.1},
  {kind:'resting-camel',x:8.5,z:6.1,w:.75,d:1.4,a:-1},
  {kind:'resting-camel',x:9.3,z:8.3,w:.75,d:1.4,a:-.8},
  {kind:'fire',x:2,z:8.7,w:.75,d:.75,a:0}
],oasisHomes);
const pads=[...oasisHomes,...oasisFixtures];
export function oasisHeight(x,z){
  let nearest=null,distance=.4;for(const p of pads){const d=oasisSiteDistance(p,x,z,.06);if(d<=0)return p.y;if(d<distance){nearest=p;distance=d;}}
  const y=oasisRawHeight(x,z);return nearest?mix(y,nearest.y,1-smooth(0,.4,distance)):y;
}
export function oasisBridgeDeck(p,t){
  const a=oasisLocal(p,0,-p.length/2),b=oasisLocal(p,0,p.length/2),start=oasisHeight(...a)+.022,end=oasisHeight(...b)+.022;
  return mix(start,end,t)+Math.sin(t*Math.PI)*.30;
}
export function oasisTravelHeight(x,z){
  let y=oasisHeight(x,z)+.035;
  for(const p of oasisBridges){const c=Math.cos(p.a),s=Math.sin(p.a),dx=x-p.x,dz=z-p.z,along=dx*s+dz*c,across=dx*c-dz*s;
    if(Math.abs(along)<=p.length/2&&Math.abs(across)<p.width*.5)y=Math.max(y,oasisBridgeDeck(p,(along+p.length/2)/p.length)+.035);}
  return y;
}
export function oasisCaravanPose(time,index=0){const p=oasisRing(time*.0105-index*.055);return {...p,y:oasisTravelHeight(p.x,p.z),a:Math.atan2(p.dx,p.dz)};}
export function oasisWave(x,z,time,wind=.38){return Math.sin(x*2.1-z*4.7+time*.85)*(.008+wind*.012)+Math.sin(z*2+x*.7-time*.48)*.006;}
// March the same shoreline field used by the relief. A small submerged overlap
// keeps the natural bank watertight even at the lowest ripple trough.
export function oasisWaterGeometry(segments=150){
  const field=new Float32Array((segments+1)**2),positions=[],colors=[],step=25/segments;
  for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++)field[j*(segments+1)+i]=oasisWaterDistance(-12.5+i*step,-12.5+j*step)-.62;
  const deep=new Color(0x69a99f),shallow=new Color(0xb4dac0),color=new Color();
  const vertex=p=>{positions.push(p.x,oasisWaterLevel,p.z);color.copy(deep).lerp(shallow,smooth(-2,.7,oasisWaterDistance(p.x,p.z)));colors.push(color.r,color.g,color.b);};
  function triangle(points){const polygon=[];
    for(let i=0;i<3;i++){const a=points[i],b=points[(i+1)%3];if(a.d<=0)polygon.push(a);if((a.d<=0)!==(b.d<=0)){const t=a.d/(a.d-b.d);polygon.push({x:mix(a.x,b.x,t),z:mix(a.z,b.z,t)});}}
    for(let i=1;i<polygon.length-1;i++)for(const p of [polygon[0],polygon[i],polygon[i+1]])vertex(p);
  }
  for(let j=0;j<segments;j++)for(let i=0;i<segments;i++){const p=(dx,dz)=>({x:-12.5+(i+dx)*step,z:-12.5+(j+dz)*step,d:field[(j+dz)*(segments+1)+i+dx]});const a=p(0,0),b=p(1,0),c=p(0,1),d=p(1,1);triangle([a,c,b]);triangle([b,c,d]);}
  const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(positions,3));g.setAttribute('color',new Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}
// Front doors do not always face the lake. Route their short alleys around
// walls and cargo instead of drawing a straight branch back through a house.
const step=.25,gridSize=97,origin=-12;
const points=Array.from({length:gridSize**2},(_,i)=>[origin+(i%gridSize)*step,origin+Math.floor(i/gridSize)*step]);
export const oasisWalkClearance=(x,z)=>Math.min(oasisWaterDistance(x,z)-.72,...oasisHomes.map(p=>oasisWallDistance(p,x,z)),...[...oasisFixtures,...oasisRocks].map(p=>oasisSiteDistance(p,x,z,.04)));
const grid=points.map(p=>oasisWalkClearance(...p)>.17);
function nearest(p){let best=-1,distance=Infinity;for(let i=0;i<points.length;i++)if(grid[i]){const q=points[i],d=(p[0]-q[0])**2+(p[1]-q[1])**2;if(d<distance){distance=d;best=i;}}return best;}
function segmentClear(a,b){const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.06);for(let i=0;i<=n;i++){const t=i/(n||1);if(oasisWalkClearance(mix(a[0],b[0],t),mix(a[1],b[1],t))<.14)return false;}return true;}
function route(from,to){
  const start=nearest(from),goal=nearest(to),costs=new Float64Array(points.length).fill(Infinity),previous=new Int32Array(points.length).fill(-1),closed=new Uint8Array(points.length),open=[start];
  if(start<0||goal<0)return [];costs[start]=0;const target=points[goal],score=i=>costs[i]+Math.hypot(points[i][0]-target[0],points[i][1]-target[1]);let reached=false;
  while(open.length){open.sort((a,b)=>score(b)-score(a));const id=open.pop();if(closed[id])continue;closed[id]=1;if(id===goal){reached=true;break;}const x=id%gridSize,z=Math.floor(id/gridSize);
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dz)continue;const xx=x+dx,zz=z+dz;if(xx<0||zz<0||xx>=gridSize||zz>=gridSize)continue;const next=zz*gridSize+xx;if(!grid[next]||closed[next]||dx&&dz&&(!grid[z*gridSize+xx]||!grid[zz*gridSize+x]))continue;const cost=costs[id]+Math.hypot(dx,dz)*step;if(cost>=costs[next])continue;costs[next]=cost;previous[next]=id;open.push(next);}
  }
  if(!reached)return [];const raw=[];for(let i=goal;i>=0;i=previous[i])raw.push(points[i]);raw.reverse();const result=[raw[0]];
  for(let i=0;i<raw.length-1;){let j=raw.length-1;while(j>i+1&&!segmentClear(raw[i],raw[j]))j--;result.push(raw[j]);i=j;}return result;
}
export const oasisRoutes=[{width:.76,points:Array.from({length:97},(_,i)=>{const p=oasisRing(i/96);return [p.x,p.z];})}];
for(const p of oasisHomes){const door=oasisLocal(p,-p.w*.22,p.d/2+.15),approach=oasisLocal(p,-p.w*.22,p.d/2+(p.awning?.95:.5)),targets=[];
  for(let i=0;i<160;i++){const q=oasisRing(i/160);if(oasisWalkClearance(q.x,q.z)>.18)targets.push({point:[q.x,q.z],d:Math.hypot(q.x-approach[0],q.z-approach[1])});}
  targets.sort((a,b)=>a.d-b.d);let branch=[];for(const target of targets.slice(0,12)){branch=route(approach,target.point);if(branch.length>1)break;}
  if(branch.length<2)throw new Error(`No oasis alley for home ${p.id}`);
  oasisRoutes.push({homeId:p.id,width:.42,points:[door,approach,...branch]});
}
