import {MathUtils,CatmullRomCurve3,Vector3} from 'three';

const smooth=(a,b,x)=>MathUtils.smoothstep(x,a,b),mix=MathUtils.lerp;
// Non-periodic value noise is only used for weathering and low rolling ground,
// never to stamp repeated peaks, corrugations or contour bands on the massif.
const hash=(x,z)=>{const n=Math.sin(x*127.1+z*311.7)*43758.5453;return n-Math.floor(n);};
export function tibetanWeathering(x,z){
  const ix=Math.floor(x),iz=Math.floor(z),u=smooth(0,1,x-ix),v=smooth(0,1,z-iz);
  return mix(mix(hash(ix,iz),hash(ix+1,iz),u),mix(hash(ix,iz+1),hash(ix+1,iz+1),u),v);
}
// Individually sculpted XYZ controls, stored as [x,z,height]. A single horn at
// west, a long broken shoulder, a low saddle and a blunt eastern block have
// different widths and drainage directions. The central basin is deliberately
// broad and low; there is no shared peak profile or equal-spacing rule. The
// same control network continues into the piedmont and opposite valley bank.
const mountainLandmarks=[
  [-12.5,-12.5,2.5],[-10.5,-12.5,4.1],[-8.1,-12.5,5.4],[-5.8,-12.5,4.7],[-3.2,-12.5,5.1],[-.4,-12.5,3.1],[2.2,-12.5,1.8],
  [-12.5,-10.0,2.9],[-11.4,-10.9,4.3],[-9.7,-10.2,7.35],[-8,-9.2,11.1],[-7.5,-9.5,10.25],[-6.2,-10.2,8.65],[-5,-9.7,6.9],[-3.5,-10.7,7.35],[-2.4,-10.25,8.8],[-.95,-10,7.35],[.8,-10.7,4.05],[2.2,-9.6,2.7],
  [-12.5,-7.4,2.2],[-10.95,-8.1,3.8],[-9.55,-8.4,5.8],[-8.3,-8.2,9.25],[-7.2,-8,8.1],[-6.65,-8.65,7.15],[-5.6,-8.6,5.8],[-4.7,-8.8,5.0],[-3.6,-9.2,6.15],[-2.9,-8.95,7.05],[-1.25,-8.6,5.4],[.45,-8.7,2.75],[2.2,-7.2,2.5],
  [-12.5,-5.2,1.8],[-11.5,-6.15,2.5],[-10.1,-5.8,5.0],[-9.4,-5.8,5.55],[-8.6,-7.4,8.05],[-7.6,-6.6,5.5],[-6.6,-6.9,6.05],[-5.2,-7.8,3.35],[-4.65,-6.7,2.3],[-3.3,-7.3,2.75],[-2.3,-7.6,4.55],[-1.2,-6.6,3.25],[.7,-6.2,2.2],[2.2,-5.3,2.3],
  [-12.5,-2.9,1.65],[-10.8,-4.6,3.05],[-9.25,-4.3,2.75],[-7.9,-4.7,3.15],[-6.9,-5.3,2.5],[-5.9,-5.3,3.85],[-5.25,-4.4,2.2],[-4.15,-4.55,1.55],[-2.75,-5.2,1.8],[-1.1,-5.5,2.25],[.65,-4.5,2.0],
  // Descending interlocking spurs and open swales continue past the old
  // z=-2 cutoff. These large landforms, not tiny surface noise, shape pasture.
  [-12.5,-2,1.5],[-10.1,-2,2.9],[-8,-2,2.1],[-5.6,-2,3.0],[-3.1,-2,1.65],[-.5,-2,1.95],[2.2,-2,1.75],
  [-12.5,.5,1.5],[-11.4,.6,2.2],[-9.7,.9,1.85],[-8,.3,1.2],[-6.5,.6,2.05],[-4.8,1.5,2.1],[-3.2,.4,1.0],[-1.5,1.6,1.55],[.8,1.8,1.4],[2.2,1.6,1.45],
  [-12.5,4.3,1.05],[-10.6,3.4,1.65],[-8.7,4.4,1.45],[-7.1,3.6,1.1],[-5.5,4.7,1.7],[-3.7,3.8,.95],[-1.3,4.8,1.15],[1.2,4.4,1.15],[2.2,4.6,1.15],
  [-12.5,7.9,.9],[-10,7.1,1.25],[-7.8,7.8,1.0],[-5.7,7.6,.85],[-3.6,7.2,1.15],[-1.2,8.1,.85],[1.1,7.8,.85],[2.2,8,.85],
  [-12.5,12.5,.75],[-9.5,12.5,1],[-6.8,12.5,.65],[-3.6,12.5,.9],[-.5,12.5,1.1],
  // The opposite bank also has low oblique shoulders. No featureless margin
  // surrounds the river or the inhabited slope.
  [6,-12.5,1.4],[9.3,-12.5,1.05],[12.5,-12.5,1.2],
  [5.5,-9.1,2.05],[8.2,-10,1.8],[11.2,-9.8,1.5],[12.5,-8.1,1.2],
  [5.1,-6.4,2.7],[8,-6.8,1.8],[10.4,-6,1.25],[12.5,-4.6,1.4],
  [5.4,-3.2,2.2],[7.6,-3.1,2],[10,-2.7,1.55],[11.8,-1.3,1.9],[12.5,.5,1.15],
  [5.2,0,1.8],[7.2,1.2,1.45],[10.1,1.8,1.15],[11.4,3.4,1.65],[12.5,5.5,1.2],
  [4.7,3.8,1.5],[6.5,5.5,1.05],[8.6,5.2,1.4],[10.7,6.2,1.8],[12.5,9,1.25],
  [4.7,8.1,.95],[7.1,8.6,1.4],[9.3,9.7,1.2],[11.6,10.7,1.5],
  [3.1,12.5,1],[6.4,12.5,1.25],[9.5,12.5,1.05],[12.5,12.5,1.1]
];

// Each arête has its own branching direction, width and unequal flank drops.
// Crest/flank sections become real terrain constraints, not ink on a plane.
const summitAretes=[
  {drop:[1.25,2.15],points:[[-8,-9.2,11.1,.24],[-8.24,-8.73,10.55,.32],[-8.1,-8.30,10.1,.39],[-8.58,-7.66,8.6,.52],[-8.83,-7.13,7.8,.64],[-9.4,-5.8,5.55,.78]]},
  {drop:[2.05,1.05],points:[[-8,-9.2,11.1,.24],[-7.55,-8.82,10.55,.28],[-7.3,-8.33,9.55,.37],[-7.08,-7.73,8.35,.49],[-6.58,-6.92,6.35,.58],[-5.9,-5.3,3.85,.7]]},
  {drop:[.85,1.6],points:[[-8,-9.2,11.1,.24],[-8.47,-9.62,9.85,.35],[-8.9,-9.85,9.05,.48],[-9.7,-10.2,7.35,.58],[-10.6,-9.65,5.3,.72]]},
  {drop:[1.65,.9],points:[[-6.2,-10.2,8.65,.27],[-6.14,-9.68,8.25,.34],[-6.55,-9.19,7.65,.43],[-6.65,-8.65,7.15,.5],[-5.77,-8.27,5.85,.64],[-5.2,-7.8,3.35,.8]]},
  {drop:[.95,1.75],points:[[-2.4,-10.25,8.8,.35],[-2.7,-9.84,8.25,.38],[-2.68,-9.35,7.8,.46],[-2.9,-8.95,7.05,.58],[-2.64,-8.32,6.15,.63],[-2.3,-7.6,4.55,.82]]},
  {drop:[1.35,.65],points:[[-2.4,-10.25,8.8,.35],[-1.82,-10.05,8.15,.4],[-.95,-10,7.35,.52],[-.72,-9.28,6.35,.6],[-1.25,-8.6,5.4,.74],[-1.2,-6.6,3.25,.88]]},
  {drop:[.6,1.3],points:[[-9.55,-8.4,5.8,.34],[-10.02,-7.99,5.45,.42],[-10.34,-7.12,4.8,.55],[-10.1,-5.8,5,.64],[-10.8,-4.6,3.05,.82]]},
  {drop:[.8,1.25],points:[[-8.6,-7.4,8.05,.3],[-8.03,-7.07,7.05,.37],[-7.76,-6.52,5.8,.43],[-7.9,-5.68,4.4,.57],[-7.9,-4.7,3.15,.74]]}
];

function detailedMountainControls(){
  const points=mountainLandmarks.map(p=>p.slice()),keys=new Set(points.map(p=>p[0].toFixed(5)+':'+p[1].toFixed(5)));
  function add(x,z,y){
    if(x<=-12.5||x>=1.7||z<=-12.5||z>=-3.4)return;
    const key=x.toFixed(5)+':'+z.toFixed(5);if(keys.has(key))return;
    keys.add(key);points.push([x,z,y]);
  }
  for(const ridge of summitAretes)for(let i=0;i<ridge.points.length;i++){
    const p=ridge.points[i],a=ridge.points[Math.max(0,i-1)],b=ridge.points[Math.min(ridge.points.length-1,i+1)],length=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=-(b[1]-a[1])/length,nz=(b[0]-a[0])/length;
    add(p[0],p[1],p[2]);
    // Paired rock ribs produce a narrow crest and a genuinely steep flank.
    // Vary the drop down the branch so it cannot read as a repeated extrusion.
    for(const side of [-1,1]){
      const drop=ridge.drop[side<0?0:1]*(.78+.22*tibetanWeathering(p[0]+13,p[1]-7));
      add(p[0]+nx*p[3]*side,p[1]+nz*p[3]*side,Math.max(2.4,p[2]-drop));
      if(i>0&&i<ridge.points.length-1)add(p[0]+nx*p[3]*1.7*side,p[1]+nz*p[3]*1.7*side,Math.max(2.3,p[2]-drop*1.35));
    }
  }
  // Bowl floors, headwalls, broken wall shoulders and subsidiary rock teeth.
  // Their positions are authored separately, not spaced along a peak formula.
  for(const p of [
    [-9.04,-8.88,7.4],[-8.88,-8.51,6.85],[-9.22,-7.94,6.1],[-9.16,-7.35,5.9],
    [-7.56,-7.23,6.25],[-7.12,-6.91,5.35],[-7.31,-6.35,4.95],
    [-5.43,-9.57,6.5],[-5.18,-9.03,4.85],[-5.49,-8.54,4.2],[-4.98,-8.09,3.65],
    [-3.72,-8.61,4.5],[-3.39,-8.25,3.7],[-3.7,-7.73,3.15],
    [-4.18,-10.74,7.7],[-4.02,-10.28,7.05],[-4.44,-9.95,6.3],
    [-10.8,-9.15,4.6],[-11.26,-8.55,3.85],[-10.87,-7.15,3.2],
    [-1.76,-9.05,5.7],[-1.85,-8.58,5.05],[-1.61,-7.83,4.4],
    [-7.82,-10.15,9.55],[-7.34,-10.72,8.1],[-6.92,-10.93,7.55]
  ])add(...p);
  return points.map(Object.freeze);
}
export const tibetanMountainVertices=Object.freeze(detailedMountainControls());

// Unequal hanging snow ledges. Their upper edge joins the slope; the downhill
// edge drops over a short distance, giving the snow an actual lip and volume.
const snowLedges=[
  {x:-8.82,z:-8.2,angle:-.35,w:.72,d:.28,h:.22},
  {x:-7.48,z:-7.7,angle:.55,w:.61,d:.25,h:.17},
  {x:-6.02,z:-9.18,angle:-.18,w:.78,d:.27,h:.24},
  {x:-3.13,z:-9.55,angle:.38,w:.58,d:.24,h:.2},
  {x:-1.51,z:-9.22,angle:-.55,w:.52,d:.31,h:.16}
];
// A few sheltered drift groups, not an evenly dotted white foreground. Leave
// the main pasture and village approach visually quiet; retain lowland snow
// in lee pockets and two connected lobes on the opposite bank.
export const tibetanSnowRemnants=Object.freeze([
  {x:-11.15,z:-3.7,w:1.15,d:.43,a:.3},
  {x:-8.35,z:-3.45,w:.75,d:.36,a:-.55},
  {x:-6.35,z:-4.1,w:.86,d:.38,a:.5},
  {x:-.75,z:-5.9,w:.85,d:.4,a:.7},
  {x:2.9,z:-6.2,w:.75,d:.38,a:-.5},
  {x:7.5,z:-7.7,w:.85,d:.42,a:.2},
  {x:-10.25,z:.3,w:.42,d:.88,a:.22},
  {x:-9.5,z:8.55,w:.9,d:.4,a:-.35},
  {x:-.65,z:3.8,w:.68,d:.32,a:-.65},
  {x:10.55,z:2.3,w:.55,d:.95,a:-.23},
  {x:10.15,z:3.25,w:.56,d:.68,a:.15},
  {x:8.3,z:7.0,w:.9,d:.4,a:.2}
].map(Object.freeze));
export function tibetanRemnantSnow(x,z){
  let cover=0;
  for(const p of tibetanSnowRemnants){
    const dx=x-p.x,dz=z-p.z;if(Math.abs(dx)>(p.w+p.d)*1.55||Math.abs(dz)>(p.w+p.d)*1.55)continue;
    const u=(dx*Math.cos(p.a)-dz*Math.sin(p.a))/p.w,v=(dx*Math.sin(p.a)+dz*Math.cos(p.a))/p.d;
    const warp=(tibetanWeathering(x*2.7+11,z*2.5-7)-.5)*.42;
    const r=Math.hypot(u+warp,v-warp*.6),edge=1+.28*(tibetanWeathering(x*5.4-9,z*5.1+4)-.5);
    cover=Math.max(cover,1-smooth(edge-.16,edge+.18,r));
  }
  return cover;
}
function snowLedgeThickness(x,z){
  let height=0;
  for(const p of snowLedges){
    const dx=x-p.x,dz=z-p.z,u=(dx*Math.cos(p.angle)-dz*Math.sin(p.angle))/p.w,v=(dx*Math.sin(p.angle)+dz*Math.cos(p.angle))/p.d;
    const shape=(1-smooth(.6,1,Math.abs(u)))*smooth(-1,-.25,v)*(1-smooth(.25,.48,v));
    height=Math.max(height,p.h*shape);
  }
  return height;
}

// Sorted sweep closes circumcircles behind the current column, keeping the
// local high-resolution surface inexpensive without a global Cartesian grid.
function triangulateControls(input){
  const vertices=[...input].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),count=vertices.length,points=[...vertices,[-100,-100,0],[100,-100,0],[0,100,0]];
  function triangle(a,b,c){
    const A=points[a],B=points[b],C=points[c],d=2*(A[0]*(B[1]-C[1])+B[0]*(C[1]-A[1])+C[0]*(A[1]-B[1]));
    if(Math.abs(d)<1e-10)return null;
    const aa=A[0]**2+A[1]**2,bb=B[0]**2+B[1]**2,cc=C[0]**2+C[1]**2;
    const x=(aa*(B[1]-C[1])+bb*(C[1]-A[1])+cc*(A[1]-B[1]))/d,z=(aa*(C[0]-B[0])+bb*(A[0]-C[0])+cc*(B[0]-A[0]))/d;
    const r2=(x-A[0])**2+(z-A[1])**2;
    return {indices:[a,b,c],x,z,r2,r:Math.sqrt(r2)};
  }
  let faces=[triangle(count,count+1,count+2)];const complete=[];
  for(let i=0;i<count;i++){
    const p=points[i],edges=new Map(),keep=[];
    for(const f of faces){
      if(f.x+f.r<p[0]-1e-8){complete.push(f);continue;}
      if((p[0]-f.x)**2+(p[1]-f.z)**2>f.r2+1e-8){keep.push(f);continue;}
      for(let k=0;k<3;k++){
        const a=f.indices[k],b=f.indices[(k+1)%3],key=Math.min(a,b)+':'+Math.max(a,b);
        if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);
      }
    }
    for(const [a,b]of edges.values()){const f=triangle(a,b,i);if(f)keep.push(f);}
    faces=keep;
  }
  return {vertices,faces:[...complete,...faces].filter(f=>f.indices.every(i=>i<count)).map(f=>f.indices)};
}
function mountainTriangulation(){
  const {vertices,faces}=triangulateControls(tibetanMountainVertices);
  const bins=new Map(),cell=.8;
  for(const f of faces){
    const [a,b,c]=f.map(i=>vertices[i]),den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]),data={a,b,c,den};
    for(let x=Math.floor(Math.min(a[0],b[0],c[0])/cell);x<=Math.floor(Math.max(a[0],b[0],c[0])/cell);x++)for(let z=Math.floor(Math.min(a[1],b[1],c[1])/cell);z<=Math.floor(Math.max(a[1],b[1],c[1])/cell);z++){
      const key=x+':'+z;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(data);
    }
  }
  return {bins,cell};
}

// One conforming mesh: exact rock constraints plus dense alpine sampling and
// coarser valley sampling. All patches share triangles, so refinement cannot
// leave cracks, overlapping faces or a second surface under the snow.
export function tibetanGroundTopology(compact=false){
  const points=[],keys=new Set();
  function add(x,z){
    x=MathUtils.clamp(x,-12.5,12.5);z=MathUtils.clamp(z,-12.5,12.5);
    const key=x.toFixed(5)+':'+z.toFixed(5);if(keys.has(key))return;keys.add(key);points.push([x,z,0]);
  }
  for(const [x,z]of tibetanMountainVertices)add(x,z);
  const valleySteps=compact?52:64;
  for(let i=0;i<=valleySteps;i++)for(let j=0;j<=valleySteps;j++)add(-12.5+25*i/valleySteps,-12.5+25*j/valleySteps);
  const step=compact ? .24 : .17;
  for(let x=-12.35;x<=1.15;x+=step)for(let z=-12.35;z<=-3.65;z+=step)add(x,z);
  for(const p of snowLedges)for(const u of [-1,-.65,0,.65,1])for(const v of [-1,-.25,.22,.48,.65]){
    add(p.x+u*p.w*Math.cos(p.angle)+v*p.d*Math.sin(p.angle),p.z-u*p.w*Math.sin(p.angle)+v*p.d*Math.cos(p.angle));
  }
  // Only the small snow patches need extra valley samples; do not refine the
  // whole tile just to retain a handful of melting edges on mobile.
  for(const p of tibetanSnowRemnants){
    add(p.x,p.z);
    for(const r of [.45,.8,1.15,1.55])for(let k=0;k<12;k++){
      const u=Math.cos(k*Math.PI/6)*p.w*r,v=Math.sin(k*Math.PI/6)*p.d*r;
      add(p.x+u*Math.cos(p.a)+v*Math.sin(p.a),p.z-u*Math.sin(p.a)+v*Math.cos(p.a));
    }
  }
  // Preserve the smaller man-made edges while retaining the existing village.
  for(const [x,z]of tibetanCourtyard.polygon)add(x,z);
  for(const p of [...tibetanHomes,tibetanShrine])for(const pad of [0,.24])for(const sx of [-1,1])for(const sz of [-1,1]){
    const [x,z]=tibetanLocal(p,sx*(p.w/2+pad),sz*(p.d/2+pad));add(x,z);
  }
  for(const p of tibetanStairs){
    const dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1],length=Math.hypot(dx,dz),nx=dz/length,nz=-dx/length,count=Math.ceil(length/.16);
    for(let i=0;i<=count;i++)for(const side of [-1,0,1])add(mix(p.a[0],p.b[0],i/count)+side*nx*p.w*.6,mix(p.a[1],p.b[1],i/count)+side*nz*p.w*.6);
  }
  // Shared channel edges keep the narrow water strip contained by its bed.
  for(let i=0;i<=160;i++){
    const z=-12.5+i*25/160,x=tibetanRiverX(z),width=tibetanRiverWidth(z);
    for(const side of [-1,0,1])add(x+side*width,z);
    if(i%2===0)for(const side of [-1,1])for(const q of [.32,.4,.62,.8,1.05]){
      const bankWidth=side<0?2.4:1.65;
      add(x+side*(width+bankWidth*q),z);
    }
  }
  for(const p of bridgeLandings){
    add(p.x,p.z);
    for(let k=0;k<12;k++){
      const q=tibetanCrossingPoint(p.crossing,p.side*p.crossing.half+.48*Math.cos(k*Math.PI/6),.6*Math.sin(k*Math.PI/6));add(q.x,q.z);
    }
  }
  for(let i=0;i<tibetanRoadSamples.length;i+=2){
    const p=tibetanRoadSamples[i],a=tibetanRoadSamples[Math.max(0,i-1)],b=tibetanRoadSamples[Math.min(tibetanRoadSamples.length-1,i+1)],length=Math.hypot(b.x-a.x,b.z-a.z)||1,nx=-(b.z-a.z)/length,nz=(b.x-a.x)/length;
    add(p.x,p.z);for(const side of [-1,1])for(const shoulder of [.02,.52])add(p.x+side*nx*(p.width/2+shoulder),p.z+side*nz*(p.width/2+shoulder));
  }
  return triangulateControls(points);
}
const mountainSurface=mountainTriangulation();
export function tibetanMountainHeight(x,z){
  x=MathUtils.clamp(x,-12.5,12.5);z=MathUtils.clamp(z,-12.5,12.5);
  const faces=mountainSurface.bins.get(Math.floor(x/mountainSurface.cell)+':'+Math.floor(z/mountainSurface.cell))||[];
  for(const {a,b,c,den}of faces){
    const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(z-c[1]))/den,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(z-c[1]))/den;
    if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001){
      const base=a[2]*u+b[2]*v+c[2]*(1-u-v),mask=smooth(3.5,5.2,base)*(1-smooth(-4.3,-3.4,z))*(1-smooth(.3,1.6,x));
      if(mask<=0)return base;
      // Two restrained scales of fractured relief break large blank faces.
      // Large crests and basins remain controlled by the authored geometry.
      const warp=tibetanWeathering(x*.64+17,z*.57-9)-.5;
      const fracture=(tibetanWeathering(x*2.3+warp,z*1.9-warp)-.5)*.17;
      const rockRib=(1-Math.abs(tibetanWeathering(x*.96+warp,z*.67)*2-1))**3*.24;
      return base+mask*(fracture+rockRib+snowLedgeThickness(x,z));
    }
  }
  return .75;
}
// A few chosen branching seams; no regularly repeated contour/zipper marks.
export const tibetanRockSeams=Object.freeze(summitAretes.map(ridge=>Object.freeze(ridge.points.map(([x,z])=>[x,z]))));
export function tibetanSnowCover(x,y,z,slope){
  const lee=Math.exp(-((x+8.7)**2/.48+(z+7.2)**2/3.4))+.85*Math.exp(-((x+5.2)**2/1.1+(z+8.0)**2/1.9));
  const weather=tibetanWeathering(x*1.15,z*.93),cap=smooth(4.2,6.4,y+lee*1.3+(weather-.5)*1.1);
  const exposed=smooth(1.5,5,slope)*(.2+.55*tibetanWeathering(x*.7+23,z*.8-11));
  const ledge=smooth(.025,.14,snowLedgeThickness(x,z))*smooth(4.0,5.5,y);
  return MathUtils.clamp(Math.max(cap*(1-exposed),lee*.6*smooth(3.2,5.2,y),ledge*.95),0,1);
}

// One inhabited shoulder grows out of the mountain foot. Its long spine
// carries the shrine, then subsides into the village; it is not four nested
// platforms with a separate plinth for every building.
const villageSpine=[[-3.4,-7.5,3.3,3.4],[.3,-6.6,3.05,3.3],[4.1,-6.3,3.35,2.8],[6.8,-6.8,3.35,1.7],[7.65,-3.7,1.9,1.8]];
export const tibetanCourtyard=Object.freeze({
  y:2.35,gate:[3,2.55],
  polygon:[[.9,-1.2],[4.9,-1.25],[5.05,-.2],[5.05,1.85],[4.5,2.4],[3.55,2.55],[2.45,2.55],[1.35,2.3],[.9,1.3]]
});
export function tibetanPolygonDistance(points,x,z){
  let inside=false,d=Infinity;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[j],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1];
    const t=MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
    d=Math.min(d,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));
    if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside?-d:d;
}
const riverKnots=[[-12.5,9.4],[-8,9],[-4,8.8],[0,8.2],[3,6.9],[5.2,4.3],[7.2,1],[9.5,-2.8],[12.5,-6.8]];
export function tibetanRiverX(z){
  let i=0;while(i<riverKnots.length-2&&z>riverKnots[i+1][0])i++;
  const a=riverKnots[i],b=riverKnots[i+1],t=MathUtils.clamp((z-a[0])/(b[0]-a[0]),0,1),span=b[0]-a[0];
  const prev=riverKnots[Math.max(0,i-1)],next=riverKnots[Math.min(riverKnots.length-1,i+2)];
  const m0=(b[1]-prev[1])/(b[0]-prev[0]),m1=(next[1]-a[1])/(next[0]-a[0]);
  return (2*t**3-3*t*t+1)*a[1]+(t**3-2*t*t+t)*span*m0+(-2*t**3+3*t*t)*b[1]+(t**3-t*t)*span*m1;
}
export const tibetanWaterY=z=>.15+.023*(12.5-z);
export const tibetanRiverWidth=z=>.36+.045*Math.sin(z*.8)+.025*Math.cos(z*1.7);
export const tibetanWaterDistance=(x,z)=>Math.abs(x-tibetanRiverX(z))-tibetanRiverWidth(z);
const bridgeZ=6.45,riverSlope=(tibetanRiverX(bridgeZ+.04)-tibetanRiverX(bridgeZ-.04))/.08;
const bridgeAngle=Math.atan(riverSlope);
export const tibetanBridge=Object.freeze({x:tibetanRiverX(bridgeZ),z:bridgeZ,half:1.14,width:.76,a:bridgeAngle});
export function tibetanCrossingPoint(p,u,v=0){
  return {x:p.x+u*Math.cos(p.a)+v*Math.sin(p.a),z:p.z-u*Math.sin(p.a)+v*Math.cos(p.a)};
}
export function tibetanCrossingLocal(p,x,z){
  const dx=x-p.x,dz=z-p.z;return {u:dx*Math.cos(p.a)-dz*Math.sin(p.a),v:dx*Math.sin(p.a)+dz*Math.cos(p.a)};
}
export function tibetanCrossingDistance(p,x,z){
  const {u,v}=tibetanCrossingLocal(p,x,z);return Math.max(Math.abs(u)-p.half,Math.abs(v)-p.width/2);
}
// Keep the river's natural rock bank, but no artificial incisions in pasture.
function bankRockProfile(q){
  if(q<=0)return 0;
  if(q<.32)return mix(0,.18,q/.32);
  if(q<.4)return mix(.18,.54,(q-.32)/.08);
  if(q<.62)return mix(.54,.62,(q-.4)/.22);
  if(q<.8)return mix(.62,.94,(q-.62)/.18);
  return Math.min(1,mix(.94,1,(q-.8)/.2));
}
export function tibetanRawHeight(x,z){
  // Broad dry upland with a shallow alluvial swale, not a level green lawn.
  let land=.7+.24*tibetanWeathering(x*.23+7,z*.2-4)+.055*tibetanWeathering(x*.83,z*.72);
  land+=.16*Math.exp(-((x+9.5)**2/18+(z-3.6)**2/24));
  land-=.07*Math.exp(-((x+7.3+z*.12)**2/.65))*smooth(-2,4,z);
  const shoulder=.8+1.7*Math.exp(-((x-3.1)**2/30+(z+1.5)**2/26))+.5*(1-smooth(-5,-1,z))*Math.exp(-((x-3)**2/45));
  land=Math.max(land,shoulder);
  for(let i=0;i<villageSpine.length-1;i++){
    const a=villageSpine[i],b=villageSpine[i+1],dx=b[0]-a[0],dz=b[1]-a[1],t=MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
    const distance=Math.hypot(x-mix(a[0],b[0],t),z-mix(a[1],b[1],t)),width=mix(a[3],b[3],t),crest=mix(a[2],b[2],t);
    land=Math.max(land,.8+(crest-.8)*(1-smooth(0,width,distance)));
  }
  land=Math.max(land,tibetanMountainHeight(x,z));
  // A broad, asymmetric valley flank meets the narrow channel. Without this
  // transition, stronger relief would create a vertical trench at the water.
  const distance=tibetanWaterDistance(x,z),bankWidth=x<tibetanRiverX(z)?2.4:1.65;
  land=mix(tibetanWaterY(z)+.31,land,bankRockProfile(Math.max(0,distance)/bankWidth));
  return mix(tibetanWaterY(z)-.2,land,smooth(-.035,.65,distance));
}
export const tibetanHomes=Object.freeze([
  {id:'upper-home',x:3,z:-1.9,y:2.35,w:2.55,d:2.1,h:2.45,a:.08,storeys:2,door:-.45,role:'main'},
  {id:'west-home',x:.25,z:-.85,y:2.35,w:1.65,d:1.55,h:1.35,a:Math.PI/2,storeys:1,door:-.4,role:'wing'},
  {id:'upper-store',x:5.7,z:-.7,y:2.35,w:1.8,d:1.65,h:1.5,a:-Math.PI/2,storeys:1,door:-.43,role:'wing'},
  {id:'terrace-home',x:4.9,z:-4.5,y:2.8,w:1.65,d:1.5,h:1.45,a:.18,storeys:1,door:-.3,role:'rear'},
  {id:'lower-home',x:1.35,z:-4.35,y:2.55,w:1.4,d:1.3,h:1.05,a:-.12,storeys:1,door:0,role:'rear'}
].map(Object.freeze));
export const tibetanShrine=Object.freeze({x:6.8,z:-6.8,w:1.55,d:1.55,a:.12,y:3.35});
// Flags belong to two small inhabited zones. No line crosses the pasture,
// ravine, main courtyard or the entry view of the principal facade.
export const tibetanFlagRows=Object.freeze([
  {a:[1.1,4.28,-4.65],b:[3.4,5.5,-2.7]},
  {a:[5.75,4.65,-7.7],b:[7.25,4.55,-7.7]},
  {a:[7.25,4.55,-7.7],b:[7.35,4.5,-6.0]}
].map(row=>Object.freeze({a:Object.freeze(row.a),b:Object.freeze(row.b)})));
// Level only a small landing at either abutment; the surrounding valley floor
// and grazing ground retain their relief. Both pads use the ungraded ground.
const crossingLevel=p=>Math.max(...[-1,1].map(side=>{const q=tibetanCrossingPoint(p,side*p.half);return tibetanRawHeight(q.x,q.z);}));
const bridgeLevel=crossingLevel(tibetanBridge);
export const tibetanBridgeDeckY=bridgeLevel+.04;
const bridgeLandings=[tibetanBridge].flatMap(p=>[-1,1].map(side=>{
  const q=tibetanCrossingPoint(p,side*p.half);
  return {...q,y:bridgeLevel,side,crossing:p};
}));
export function tibetanLocal(p,x,z){return [p.x+x*Math.cos(p.a)+z*Math.sin(p.a),p.z-x*Math.sin(p.a)+z*Math.cos(p.a)];}
export function tibetanHomeDistance(p,x,z,pad=0){
  const dx=x-p.x,dz=z-p.z,c=Math.cos(p.a),s=Math.sin(p.a);
  return Math.max(Math.abs(dx*c-dz*s)-p.w/2-pad,Math.abs(dx*s+dz*c)-p.d/2-pad);
}
export function tibetanPlotDistance(p,x,z,pad=0){
  // Only a narrow grounded apron belongs to each house. The three front
  // buildings open onto one shared polygonal court instead of five yards.
  const dx=x-p.x,dz=z-p.z,c=Math.cos(p.a),s=Math.sin(p.a);
  return Math.max(Math.abs(dx*c-dz*s)-p.w/2-.2-pad,Math.abs(dx*s+dz*c)-p.d/2-.28-pad);
}
function plotHeight(x,z){
  let y=tibetanRawHeight(x,z);
  y=tibetanRoadHeight(x,z,y);
  y=mix(y,tibetanCourtyard.y,1-smooth(0,.4,tibetanPolygonDistance(tibetanCourtyard.polygon,x,z)));
  for(const p of [...tibetanHomes,tibetanShrine])y=mix(y,p.y,1-smooth(0,.27,tibetanPlotDistance(p,x,z,.04)));
  for(const p of bridgeLandings){
    const local=tibetanCrossingLocal(p.crossing,x,z),d=Math.hypot((local.u-p.side*p.crossing.half)/.48,local.v/.6);
    y=mix(y,p.y,1-smooth(.68,1.45,d));
  }
  return y;
}
export const tibetanStairs=Object.freeze([
  {id:'court-approach',a:[3,4.3],b:[3,2.72],w:1.02,y0:1.3,y1:2.35},
  {id:'rear-lane',a:[6.65,-2.15],b:[6.15,-3.65],w:.72,y0:2.05,y1:2.8},
  {id:'shrine-stairs',a:[7.65,-3.7],b:[7.32,-6.05],w:.7,y0:1.9,y1:3.35}
].map(Object.freeze));
export function tibetanStairPoint(p,t){return {x:mix(p.a[0],p.b[0],t),z:mix(p.a[1],p.b[1],t),y:mix(p.y0,p.y1,t)};}
export function tibetanHeight(x,z){
  let y=plotHeight(x,z);
  for(const p of tibetanStairs){
    const dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1],t=((x-p.a[0])*dx+(z-p.a[1])*dz)/(dx*dx+dz*dz);
    if(t<0||t>1)continue;
    const q=tibetanStairPoint(p,MathUtils.clamp(t,0,1)),distance=Math.hypot(x-q.x,z-q.z);
    // Keep both walking landings at their true finished levels; excavate
    // only below the middle of the solid stair, not under the incoming road.
    const excavation=.2*smooth(0,.12,t)*(1-smooth(.88,1,t));
    y=mix(y,q.y-excavation,1-smooth(p.w/2+.04,p.w/2+.3,distance));
  }
  return y;
}
export function tibetanStairDistance(x,z){
  return Math.min(...tibetanStairs.map(p=>{
    const dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1],length=Math.hypot(dx,dz),along=((x-p.a[0])*dx+(z-p.a[1])*dz)/length,across=Math.abs((x-p.a[0])*dz-(z-p.a[1])*dx)/length;
    // A stair is rectangular. Capsule-shaped end caps used to erase half a
    // metre of its approach path before the first step even began.
    return Math.max(across-p.w/2,-along,along-length);
  }));
}
export function tibetanRoadClip(x,z){
  return Math.max(-Math.min(...tibetanHomes.map(p=>tibetanHomeDistance(p,x,z,.13))),-tibetanPolygonDistance(tibetanCourtyard.polygon,x,z),.13-tibetanWaterDistance(x,z),-.02-tibetanStairDistance(x,z),-tibetanCrossingDistance(tibetanBridge,x,z));
}
export const tibetanRoutes=[
  {width:.54,grade:true,points:[[.15,12.5],[1.15,10.85],[2.65,9.05],...crossingApproach(tibetanBridge,1)],endY:bridgeLevel},
  {width:.5,grade:true,points:[...crossingApproach(tibetanBridge,-1).reverse(),[2.35,4.85],[3,4.3]],startY:bridgeLevel,endY:1.3},
  {width:.35,grade:true,points:[[-12.5,7],[-10.2,7],[-7.8,6.6],[-5.5,6.2],[-4.3,5.7],[-2.5,5.1],[-.45,4.3],[1.2,4.15],[3,4.3]],endY:1.3},
  {width:.4,points:[[3,2.72],[3,2.55],[3,1.4],[2.55,.3],[2.6,-.8]]},
  {width:.3,points:[[2.55,.3],[1.8,-.25],[1.1,-.45]]},
  {width:.3,points:[[2.55,.3],[3.8,-.1],[4.85,-1.13]]},
  {width:.29,points:[[4.75,1.2],[5.55,1.2],[6.8,.9],[6.65,-2.15]]},
  {width:.3,points:[[6.15,-3.65],[5.7,-3.15],[4.76,-3.62]]},
  {width:.27,points:[[6.65,-2.15],[7.4,-2.8],[7.65,-3.7]]},
  {width:.24,points:[[7.32,-6.05],[7.15,-5.85],[6.95,-5.9]]},
  {width:.23,points:[[1.1,.8],[.2,.55],[-.55,-.3],[-.4,-2.7],[.3,-3.3],[1.3,-3.6]]}
];
function crossingApproach(p,side){return [p.half+.65,p.half+.1].map(u=>{const q=tibetanCrossingPoint(p,side*u);return [q.x,q.z];});}

// The visible road and its narrow graded shoulder share exactly the same
// spline. No tan ribbon is allowed to dive into a ravine or hover over a bank.
const roadBins=new Map(),roadCell=1.3;
export const tibetanRoadSamples=[];
for(const route of tibetanRoutes.filter(route=>route.grade)){
  const levels=route.points.map(([x,z])=>tibetanRawHeight(x,z));
  if(route.startY!==undefined)levels[0]=route.startY;
  if(route.endY!==undefined)levels[levels.length-1]=route.endY;
  for(let pass=0;pass<5;pass++){
    for(let i=1;i<levels.length;i++){
      if(i===levels.length-1&&route.endY!==undefined)continue;
      const a=route.points[i-1],b=route.points[i],rise=Math.hypot(a[0]-b[0],a[1]-b[1])*.24;
      levels[i]=MathUtils.clamp(levels[i],levels[i-1]-rise,levels[i-1]+rise);
    }
    for(let i=levels.length-2;i>=0;i--){
      if(i===0&&route.startY!==undefined)continue;
      const a=route.points[i],b=route.points[i+1],rise=Math.hypot(a[0]-b[0],a[1]-b[1])*.24;
      levels[i]=MathUtils.clamp(levels[i],levels[i+1]-rise,levels[i+1]+rise);
    }
  }
  // Both approach points lie on the abutment's level apron.
  if(route.endY!==undefined&&route.points.length>2)levels[levels.length-2]=mix(levels[levels.length-2],route.endY,.65);
  if(route.startY!==undefined&&route.points.length>2)levels[1]=mix(levels[1],route.startY,.65);
  const curve=new CatmullRomCurve3(route.points.map(([x,z],i)=>new Vector3(x,levels[i],z)),false,'catmullrom',.22);
  const samples=curve.getPoints(Math.ceil(curve.getLength()/.18));
  samples.forEach(p=>tibetanRoadSamples.push({x:p.x,z:p.z,y:p.y,width:route.width}));
  for(let i=1;i<samples.length;i++){
    const a=samples[i-1],b=samples[i],dx=b.x-a.x,dz=b.z-a.z,segment={a,b,dx,dz,length2:dx*dx+dz*dz,radius:route.width/2},pad=route.width/2+.7;
    if(segment.length2<1e-10)continue;
    for(let x=Math.floor((Math.min(a.x,b.x)-pad)/roadCell);x<=Math.floor((Math.max(a.x,b.x)+pad)/roadCell);x++)for(let z=Math.floor((Math.min(a.z,b.z)-pad)/roadCell);z<=Math.floor((Math.max(a.z,b.z)+pad)/roadCell);z++){
      const key=x+':'+z;if(!roadBins.has(key))roadBins.set(key,[]);roadBins.get(key).push(segment);
    }
  }
}
export function tibetanRoadHeight(x,z,natural){
  // Bridges span the unfilled channel; only their end aprons are graded.
  if(tibetanCrossingDistance(tibetanBridge,x,z)<-.04)return natural;
  let closest=null,distance=Infinity,t=0;
  for(const segment of roadBins.get(Math.floor(x/roadCell)+':'+Math.floor(z/roadCell))||[]){
    const u=MathUtils.clamp(((x-segment.a.x)*segment.dx+(z-segment.a.z)*segment.dz)/segment.length2,0,1);
    const d=Math.hypot(x-segment.a.x-segment.dx*u,z-segment.a.z-segment.dz*u)-segment.radius;
    if(d<distance){distance=d;closest=segment;t=u;}
  }
  if(!closest||distance>.55)return natural;
  return mix(natural,mix(closest.a.y,closest.b.y,t),1-smooth(.03,.55,distance));
}
export const tibetanYakPastures=Object.freeze([
  [-8.8,4.5,.6],[-7.2,5.7,.57],[-9.5,6.2,.52],
  [-10.1,-.4,.46],[-8.7,.2,.44],[-5.7,-.1,.38],[-5,1.1,.34]
].map(Object.freeze));

// A continuous, non-periodic alpine habitat field across the whole hamlet.
// Low, dry slopes are mixed ochre/olive, sheltered pockets slightly greener;
// snowfields, steep bare rock and built surfaces never become a green lawn.
export function tibetanAlpineCover(x,z,y=tibetanHeight(x,z),slope=0){
  const altitude=1-smooth(3.1,4.7,y),incline=1-smooth(.5,1.05,slope);
  const patch=smooth(.2,.8,tibetanWeathering(x*.48+19,z*.45-12));
  const moisture=1-smooth(.85,3.2,tibetanWaterDistance(x,z));
  const snow=Math.max(tibetanRemnantSnow(x,z),tibetanSnowCover(x,y,z,slope));
  const ground=Math.min(smooth(.28,.65,tibetanWaterDistance(x,z)),smooth(.1,.45,tibetanStairDistance(x,z)),smooth(.1,.5,tibetanPolygonDistance(tibetanCourtyard.polygon,x,z)),...tibetanHomes.map(p=>smooth(.08,.4,tibetanPlotDistance(p,x,z))),smooth(.08,.4,tibetanPlotDistance(tibetanShrine,x,z)));
  return altitude*incline*(.2+.53*patch+.12*moisture)*(1-smooth(.08,.42,snow))*ground;
}
