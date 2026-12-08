import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {celRamp,INK,OUTLINE_SCALE} from './art-direction.js';
import {createTrailNetwork} from './trail-network.js';
import {oasisWaterLevel as WATER,oasisWaterDistance,oasisHeight as h,oasisHomes,oasisFixtures,oasisRocks,oasisBridges,oasisBridgeDeck,oasisLocal,oasisSiteDistance,oasisWallDistance,oasisRingDistance,oasisCaravanPose,oasisWave,oasisRoutes,oasisWaterGeometry} from './oasis-layout.js';

// One small lived-in oasis: an open central water source, a ring of adobe
// courtyards and a sandstone rim, not a city of boxes over a blue rectangle.
export function createDesertOasis(kit){
  const s=kit.entry(),V=(...p)=>new THREE.Vector3(...p),TAU=Math.PI*2,clock={value:0},wind={value:.38};
  let seed=201026;const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296),R=(a,b)=>a+(b-a)*random(),pick=a=>a[Math.floor(random()*a.length)];
  const materials=new Map(),lineMaterials=new Map(),windDepth=new WeakMap(),cube=new THREE.BoxGeometry(),ball=new THREE.IcosahedronGeometry(1,1),ink=new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide});
  function mat(color,options={}){const key=color+JSON.stringify(options);if(!materials.has(key))materials.set(key,new THREE.MeshToonMaterial({color,gradientMap:celRamp,...options}));return materials.get(key);}
  function group(parent,pos=[0,0,0],angle=0,dynamic=false){const g=new THREE.Group();g.position.set(...pos);g.rotation.y=angle;g.userData.dynamic=dynamic;parent.add(g);return g;}
  function draw(parent,geo,color,pos=[0,0,0],scale=[1,1,1],outline=false){const m=new THREE.Mesh(geo,typeof color==='number'?mat(color):color);m.position.set(...pos);m.scale.set(...scale);m.castShadow=m.receiveShadow=true;parent.add(m);if(m.material.userData.oasisWind){if(!windDepth.has(m.material)){const depth=new THREE.MeshDepthMaterial({side:m.material.side,depthPacking:THREE.RGBADepthPacking});depth.onBeforeCompile=m.material.onBeforeCompile;const key=m.material.customProgramCacheKey();depth.customProgramCacheKey=()=>key+'|matching-shadow';windDepth.set(m.material,depth);}m.customDepthMaterial=windDepth.get(m.material);}if(outline){const shell=new THREE.Mesh(geo,ink);shell.scale.setScalar(OUTLINE_SCALE);m.add(shell);}return m;}
  const box=(p,pos,size,c,outline=false)=>draw(p,cube,c,pos,size,outline),orb=(p,pos,size,c)=>draw(p,ball,c,pos,size);
  function rod(parent,a,b,width,c){const A=V(...a),B=V(...b),m=draw(parent,new THREE.CylinderGeometry(width*.8,width,1,6),c,A.clone().add(B).multiplyScalar(.5).toArray(),[1,A.distanceTo(B),1]);m.quaternion.setFromUnitVectors(V(0,1,0),B.sub(A).normalize());return m;}
  function line(parent,points,c=0x776f5a,opacity=.5){const key=c+':'+opacity;if(!lineMaterials.has(key))lineMaterials.set(key,new THREE.LineBasicMaterial({color:c,transparent:opacity<1,opacity}));const a=[];for(let i=1;i<points.length;i++)a.push(...points[i-1],...points[i]);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(a,3));const m=new THREE.LineSegments(g,lineMaterials.get(key));parent.add(m);return m;}
  function panel(parent,points,c){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));g.computeVertexNormals();return draw(parent,g,typeof c==='number'?mat(c,{side:THREE.DoubleSide}):c);}
  function bake(){s.root.updateMatrixWorld(true);const buckets=new Map();s.root.traverse(o=>{if(!o.isLineSegments)return;for(let p=o;p&&p!==s.root;p=p.parent)if(p.userData.dynamic)return;if(!buckets.has(o.material))buckets.set(o.material,[]);buckets.get(o.material).push(o);});for(const [m,objects]of buckets){const geos=objects.map(o=>o.geometry.clone().applyMatrix4(o.matrixWorld)),g=mergeGeometries(geos,false);if(g)s.root.add(new THREE.LineSegments(g,m));objects.forEach(o=>o.removeFromParent());geos.forEach(g=>g.dispose());}kit.batchStatic(s);}

  kit.terrain(s,h,[0xc6aa72,0xe2ca94],[0xd6bd88,0xc6a47b,0xb38b67,0x926f55],{segments:158,layersFollowRelief:true,cutawayShadow:false,paint:(x,y,z,c)=>{
    const d=oasisWaterDistance(x,z);if(d<1.1)c.lerp(new THREE.Color(d<.2?0x9bb8a0:0xe4d29e),.4);
  }});
  const paths=createTrailNetwork(oasisRoutes,{blend:.48,clip:(x,z)=>-Math.min(...oasisHomes.map(p=>oasisWallDistance(p,x,z)),...[...oasisFixtures,...oasisRocks].map(p=>oasisSiteDistance(p,x,z,.08)))});
  draw(s.root,paths.surface(h,{segments:155,offset:.022}).geometry,mat(0xe7d4a3,{side:THREE.DoubleSide})).castShadow=false;

  // Each mesa is a closed stack of eroded polygonal beds. Broad cap ledges,
  // bevelled corners and changing insets give actual silhouette and depth.
  const outline=[[-.72,-1],[.63,-1],[1,-.58],[1,.62],[.65,1],[-.72,1],[-1,.53],[-1,-.55]];
  for(const [index,p]of oasisRocks.entries()){
    const g=group(s.root,[p.x,h(p.x,p.z)-.12,p.z]);g.name='oasis-layered-sandstone';g.userData.parcel=p;
    const layers=Math.max(3,Math.round(p.h/ .65)),ring=(level)=>{const t=level/layers,k=1-t*.45+.045*Math.sin(level*3+index),shift=.11*Math.sin(level*1.7+index);return outline.map(([x,z],i)=>{const xx=x*p.w*.5*k+shift,zz=z*p.d*.5*k+.06*Math.cos(level+i),yy=level?t*p.h:Math.min(0,h(p.x+xx,p.z+zz)-g.position.y-.09);return [xx,yy,zz];});};
    for(let k=0;k<layers;k++){
      const a=ring(k),b=ring(k+1),points=[];
      for(let j=0;j<8;j++){const n=(j+1)%8;points.push(a[j],b[j],a[n],a[n],b[j],b[n]);}
      for(let j=1;j<7;j++)points.push(b[0],b[j+1],b[j]);
      panel(g,points,[0xb68b62,0xc39a6c,0xcba778,0xb99165][(k+index)%4]);
      const seam=b.map(([x,y,z])=>[x*1.002,y+.007,z*1.002]);line(g,[...seam,seam[0]],0x856e55,.63);
      for(let j=0;j<3;j++){const side=(index+k*3+j)%8,A=V(...a[side]),B=V(...b[side]);line(g,[A.clone().lerp(B,.2).toArray(),A.clone().lerp(B,.6).add(V(.035,0,.005)).toArray()],0x8a7059,.35);}
    }
  }
  // Subtle wind-written sand marks stay on the relief, away from the water.
  for(let i=0;i<230;i++){const x=R(-12,12),z=R(-12,12),length=R(.15,.65);if(oasisWaterDistance(x,z)<1.1||oasisHomes.some(p=>oasisSiteDistance(p,x,z,.25)<0))continue;line(s.root,Array.from({length:5},(_,j)=>{const xx=x+length*(j/4-.5),zz=z+Math.sin(j*.7)*.04;return [xx,h(xx,zz)+.012,zz];}),0x9d8a68,.19);}

  const waterMat=mat(0xffffff,{vertexColors:true,side:THREE.DoubleSide});
  waterMat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uOasisTime:clock,uOasisWind:wind});
    shader.vertexShader='uniform float uOasisTime;uniform float uOasisWind;varying vec2 vOasisXZ;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vOasisXZ=position.xz;transformed.y+=sin(position.x*2.1-position.z*4.7+uOasisTime*.85)*(.008+uOasisWind*.012)+sin(position.z*2.+position.x*.7-uOasisTime*.48)*.006;`);
    shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      float a=position.x*2.1-position.z*4.7+uOasisTime*.85,b=position.z*2.+position.x*.7-uOasisTime*.48,amp=.008+uOasisWind*.012;
      objectNormal=normalize(vec3(-cos(a)*2.1*amp-cos(b)*.0042,1.,cos(a)*4.7*amp-cos(b)*.012));`);
    shader.fragmentShader='uniform float uOasisTime;varying vec2 vOasisXZ;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat drift=sin(vOasisXZ.x*2.1-vOasisXZ.y*4.7+uOasisTime*.85);diffuseColor.rgb*=.985+.015*drift;');
  };waterMat.customProgramCacheKey=()=> 'oasis-calm-current-v1';
  const water=draw(s.root,oasisWaterGeometry(),waterMat);water.name='oasis-flowing-water';water.userData.dynamic=true;water.castShadow=false;
  // Closed water cross-sections at the two tile cuts, not a floating sheet.
  for(const edge of [t=>[12.5,-12.5+t*25],t=>[-12.5+t*25,12.5]]){
    const points=[];for(let i=0;i<320;i++){const a=edge(i/320),b=edge((i+1)/320);if(oasisWaterDistance((a[0]+b[0])/2,(a[1]+b[1])/2)>.3)continue;points.push([a[0],WATER,a[1]],[b[0],WATER,b[1]],[a[0],h(...a)-.04,a[1]],[a[0],h(...a)-.04,a[1]],[b[0],WATER,b[1]],[b[0],h(...b)-.04,b[1]]);}const cut=panel(s.root,points,0x87bbae);cut.castShadow=false;}
  const currentSeeds=[];for(let i=0;i<650&&currentSeeds.length<100;i++){const x=R(-12,12),z=R(-12,12);if(oasisWaterDistance(x,z)<-.3)currentSeeds.push({x,z,phase:random(),length:R(.18,.42)});}
  const currentGeo=new THREE.BufferGeometry();currentGeo.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(currentSeeds.length*6),3));
  currentGeo.setAttribute('aCurrentPhase',new THREE.Float32BufferAttribute(currentSeeds.flatMap(p=>[p.phase,p.phase]),1));
  const currentMat=new THREE.LineBasicMaterial({color:0xe0f0d3,transparent:true,opacity:.33});
  currentMat.onBeforeCompile=shader=>{shader.uniforms.uOasisTime=clock;shader.vertexShader='uniform float uOasisTime;attribute float aCurrentPhase;varying float vCurrentFade;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCurrentFade=sin(fract(uOasisTime*.11+aCurrentPhase)*3.14159265);');shader.fragmentShader='varying float vCurrentFade;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vCurrentFade;');};currentMat.customProgramCacheKey=()=> 'oasis-current-fade-v1';
  const currents=new THREE.LineSegments(currentGeo,currentMat);currents.userData.dynamic=true;currents.name='oasis-advecting-current';s.root.add(currents);
  s.updates.push((t,dt,w)=>{clock.value=t;wind.value=w;const a=currentGeo.attributes.position;currentSeeds.forEach((p,i)=>{const phase=(t*.11+p.phase)%1,x=p.x-phase*.55,z=p.z+phase*.5,endX=x+p.length*.55,endZ=z-p.length*.7,valid=oasisWaterDistance(x,z)<-.22&&oasisWaterDistance(endX,endZ)<-.22;a.setXYZ(i*2,x,WATER+oasisWave(x,z,t,w)+.023,z);a.setXYZ(i*2+1,valid?endX:x,WATER+oasisWave(valid?endX:x,valid?endZ:z,t,w)+.023,valid?endZ:z);});a.needsUpdate=true;});

  // Two low masonry bridges cross the actual channels, following the same
  // deck curve used by the caravan's feet. Solid toes reach the river bed.
  for(const p of oasisBridges){
    const bridge=group(s.root,[p.x,0,p.z],p.a);bridge.name='oasis-stone-footbridge';bridge.userData.structure=p;
    for(let i=0;i<22;i++){
      const t=i/22,u=(i+1)/22,z0=-p.length/2+p.length*t,z1=-p.length/2+p.length*u,y0=oasisBridgeDeck(p,t),y1=oasisBridgeDeck(p,u),lower=v=>WATER+.19+Math.sin(v*Math.PI)*.27;
      const top=[];for(const side of [-1,1]){
        const x=side*p.width/2;top.push([x,y0,z0],[x,y1,z1],[x,lower(t),z0],[x,lower(t),z0],[x,y1,z1],[x,lower(u),z1]);
      }
      top.push([-p.width/2,y0,z0],[-p.width/2,y1,z1],[p.width/2,y0,z0],[p.width/2,y0,z0],[-p.width/2,y1,z1],[p.width/2,y1,z1]);panel(bridge,top,i%3?0xc0b58e:0xd1c29a);
      panel(bridge,[[-p.width/2,lower(t),z0],[p.width/2,lower(t),z0],[-p.width/2,lower(u),z1],[-p.width/2,lower(u),z1],[p.width/2,lower(t),z0],[p.width/2,lower(u),z1]],0xa69e7d);
      if(i%2===0)line(bridge,[[-p.width/2,y0+.006,z0],[p.width/2,y0+.006,z0]],0x91876b,.5);
      for(const side of [-1,1]){const x=side*(p.width/2-.06);rod(bridge,[x,y0+.12,z0],[x,y1+.12,z1],.065,0xb6aa83);}
    }
    for(const end of [-1,1]){const z=end*(p.length/2-.15),world=oasisLocal(p,0,z),top=oasisBridgeDeck(p,end>0?1:0)-.07,bottom=h(...world)-.22;box(bridge,[0,(top+bottom)/2,z],[p.width,Math.max(.2,top-bottom),.5],0xb2a17f);}
  }

  function jar(parent,x,y,z,size=.22,c=0xb58862){const g=group(parent,[x,y,z]);draw(g,new THREE.LatheGeometry([new THREE.Vector2(.12,0),new THREE.Vector2(.40,.1),new THREE.Vector2(.47,.48),new THREE.Vector2(.34,.72),new THREE.Vector2(.22,.77),new THREE.Vector2(.22,.9)],10),c,[0,0,0],[size,size,size]);draw(g,new THREE.TorusGeometry(.22,.045,4,10),0xd4b385,[0,size*.9,0],[size,size,size]).rotation.x=Math.PI/2;return g;}
  function crate(parent,x,y,z,size=.33){const g=group(parent,[x,y,z]);box(g,[0,size/2,0],[size,size,size],0xa98b62);for(const side of [-1,1])for(const xx of [-.39,.39])box(g,[xx*size,size/2,side*size*.51],[size*.075,size,size*.055],0x7e7358);line(g,[[-size*.4,size*.1,size*.54],[size*.4,size*.9,size*.54]],0x6f6c52,.8);return g;}
  function rug(parent,w,d){box(parent,[0,.015,0],[w,.025,d],0xb18069);for(let i=0;i<7;i++)box(parent,[-w*.43+i*w*.14,.031,0],[w*.045,.006,d*.9],i%2?0xd3bd8d:0x798d80);for(const end of [-1,1])for(let j=0;j<8;j++)line(parent,[[-w/2+j*w/7,.03,end*d/2],[-w/2+j*w/7,.03,end*(d/2+.07)]],0xd6c397,.8);}
  const windowMat=mat(0x5a706a,{emissive:0xffc98a,emissiveIntensity:0});s.glow.push(windowMat);
  function opening(parent,x,y,z,w=.29,hh=.38){box(parent,[x,y,z],[w+.1,hh+.1,.06],0x9e805e);box(parent,[x,y,z+.037],[w,hh,.025],windowMat);box(parent,[x,y-hh/2-.065,z+.045],[w+.19,.075,.16],0xc5a879);for(const xx of [-.25,.25])box(parent,[x+xx*w,y,z+.058],[.025,hh,.023],0xc7b18b);}
  function archDoor(parent,x,z){const shape=new THREE.Shape();shape.moveTo(-.23,0);shape.lineTo(.23,0);shape.lineTo(.23,.64);shape.absarc(0,.64,.23,0,Math.PI,false);shape.lineTo(-.23,0);const geo=new THREE.ExtrudeGeometry(shape,{depth:.035,bevelEnabled:false,curveSegments:9});draw(parent,geo,0x76644d,[x,.12,z]);for(const dx of [-.15,-.05,.05,.15])line(parent,[[x+dx,.15,z+.04],[x+dx,.75,z+.04]],0xa48c65,.7);orb(parent,[x+.13,.53,z+.07],[.022,.022,.022],0xc1ad71);}
  const cloth=mat(0xb4b799,{side:THREE.DoubleSide}).clone();
  cloth.userData.oasisWind=true;
  cloth.onBeforeCompile=shader=>{Object.assign(shader.uniforms,{uOasisTime:clock,uOasisWind:wind});shader.vertexShader='uniform float uOasisTime;uniform float uOasisWind;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.y+=sin(position.x*5.+uOasisTime*1.6)*uOasisWind*.022*abs(position.z);');};cloth.customProgramCacheKey=()=> 'oasis-tied-canvas-v1';
  for(const p of oasisHomes){
    const home=group(s.root,[p.x,p.y+.01,p.z],p.a);home.name='oasis-adobe-home';home.userData.parcel=p;
    const color=pick([0xd0b184,0xd6b98a,0xc9a67a,0xdcc296]);
    box(home,[0,.09,0],[p.w+.08,.22,p.d+.08],0xb29c76);
    const shape=new THREE.Shape();shape.moveTo(-p.w/2,.13);shape.lineTo(p.w/2,.13);shape.lineTo(p.w/2,p.h);shape.lineTo(-p.w/2,p.h);shape.closePath();
    const body=new THREE.ExtrudeGeometry(shape,{depth:p.d,steps:1,bevelEnabled:true,bevelSegments:1,bevelSize:.035,bevelThickness:.035});body.translate(0,0,-p.d/2);draw(home,body,color,[0,0,0],[1,1,1],true);
    box(home,[0,p.h+.01,0],[p.w+.1,.1,p.d+.1],0xb49b73);
    for(const side of [-1,1]){box(home,[side*p.w/2,p.h+.15,0],[.105,.22,p.d+.15],color);box(home,[0,p.h+.15,side*p.d/2],[p.w+.15,.22,.105],color);}
    // Parapets enclose a visibly recessed flat roof; no disconnected cap.
    box(home,[0,p.h+.074,0],[p.w-.12,.035,p.d-.12],0xc4aa7d);
    archDoor(home,-p.w*.23,p.d/2+.045);opening(home,p.w*.25,.95,p.d/2+.05,.27,.37);
    if(p.h>2.05)opening(home,-p.w*.06,p.h-.46,p.d/2+.05,.29,.34);
    for(const side of [-1,1]){const wall=group(home,[side*(p.w/2+.04),0,0],side*Math.PI/2);opening(wall,0,1.05,0,.28,.38);if(p.h>2.05)opening(wall,.08,p.h-.45,0,.25,.28);}
    const rear=group(home,[0,0,-p.d/2-.045],Math.PI);opening(rear,p.w*.18,1.0,0,.28,.37);
    for(let k=0;k<5;k++)box(home,[-p.w*.36+k*p.w*.18,p.h-.18,p.d/2+.075],[.07,.075,.2],0x7d7258);
    for(let k=0;k<5;k++){const xx=R(-p.w*.42,p.w*.4),yy=R(.2,p.h-.15);line(home,[[xx,yy,p.d/2+.041],[xx+.13,yy+.035,p.d/2+.041]],0x9e8663,.35);}
    if(p.awning){const shade=group(home,[p.w*.12,1.24,p.d/2+.4],0,true);panel(shade,[[-.50,0,-.36],[.50,0,-.36],[-.50,-.16,.38],[-.50,-.16,.38],[.50,0,-.36],[.50,-.16,.38]],cloth);for(const xx of [p.w*.12-.47,p.w*.12+.47])rod(home,[xx,.05,p.d/2+.76],[xx,1.08,p.d/2+.76],.033,0x8c7d5d);for(let j=0;j<5;j++)line(shade,[[-.43+j*.2,.007,-.35],[-.43+j*.2,-.15,.36]],0x7c8e80,.45);}
    jar(home,p.w/2-.12,.12,p.d/2+.24,.33,p.id%2?0xb28260:0xa98c6c);crate(home,-p.w/2+.04,.12,p.d/2+.24,.27);
    if(p.tower){const tower=group(home,[-p.w*.24,p.h-.1,-p.d*.2]);tower.name='oasis-windcatcher';box(tower,[0,1.1,0],[.57,2.2,.58],color,true);box(tower,[0,2.24,0],[.75,.13,.76],0xdcc494);for(let side=0;side<4;side++){const wall=group(tower,[0,0,0],side*Math.PI/2);box(wall,[0,1.75,.3],[.35,.7,.025],0x77755c);for(const xx of [-.12,0,.12])box(wall,[xx,1.75,.33],[.04,.74,.045],0xb89e74);}box(tower,[0,2.35,0],[.52,.035,.52],0xb29a72);}
  }

  // Palm leaflets follow curved, drooping rachises. The crown is a single
  // vertex-coloured mesh per palm; fixed scarred trunks stay anchored below.
  const palmMaterial=mat(0xffffff,{vertexColors:true,side:THREE.DoubleSide}).clone();
  palmMaterial.userData.oasisWind=true;
  palmMaterial.onBeforeCompile=shader=>{Object.assign(shader.uniforms,{uOasisTime:clock,uOasisWind:wind});shader.vertexShader='uniform float uOasisTime;uniform float uOasisWind;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloat flex=length(position.xz);transformed.y+=sin(uOasisTime*1.4+position.x*2.+modelMatrix[3].z)*uOasisWind*.035*flex;');};palmMaterial.customProgramCacheKey=()=> 'oasis-palm-feather-wind-v1';
  const palms=[],palmHints=[[-6,-3],[-6.2,-2.1],[-.5,4.1],[.5,4.35],[.1,4.9],[-9.1,-8.3],[3.2,-8.2],[9.5,-9.6],[8,-1.0],[-7.3,10.7],[-7.8,9.9],[-9.5,4.8],[9.2,5.7],[10.5,9.9],[2.6,-4.7],[-2.8,-4.8],[6,-6],[-11,9.4]];
  for(const [hx,hz]of palmHints){let found=null;
    for(let ring=0;ring<9&&!found;ring++)for(let j=0;j<(ring?12:1);j++){const a=j*TAU/12,x=hx+Math.cos(a)*ring*.21,z=hz+Math.sin(a)*ring*.21;if(Math.max(Math.abs(x),Math.abs(z))>10.85||oasisWaterDistance(x,z)<.7||oasisRingDistance(x,z)<.48||[...oasisHomes,...oasisFixtures].some(p=>oasisSiteDistance(p,x,z,.32)<0)||oasisRocks.some(p=>oasisSiteDistance(p,x,z,.15)<0)||palms.some(p=>Math.hypot(p.x-x,p.z-z)<.64))continue;found={x,z};break;}
    if(!found)continue;const {x,z}=found,H=R(2.4,4.0),lean=R(-.17,.17),g=group(s.root,[x,h(x,z)-.04,z]);g.name='oasis-date-palm';g.userData.height=H;palms.push({x,z,H});
    for(let k=0;k<12;k++){const a=k/12,b=(k+1)/12,A=[lean*a*a,H*a,0],B=[lean*b*b,H*b,0];rod(g,A,B,.10*(1-a*.4),k%3?0x9f8e65:0xb3a477);draw(g,new THREE.TorusGeometry(.092*(1-a*.4),.012,3,7),0x7e7d59,A).rotation.x=Math.PI/2;}
    const crown=group(g,[lean,H,0],0,true),positions=[],colors=[],baseColor=new THREE.Color();crown.name='oasis-feather-palm-crown';
    const push=(points,tone)=>{baseColor.setHex(tone);for(const p of points){positions.push(...p);colors.push(baseColor.r,baseColor.g,baseColor.b);}};
    for(let k=0;k<11;k++){
      const a=k*2.39996,length=R(1.15,1.6),rise=R(.18,.42),tipDrop=R(.28,.65),centre=t=>[Math.sin(a)*length*t,rise*Math.sin(t*Math.PI)-tipDrop*t*t,Math.cos(a)*length*t];
      line(crown,Array.from({length:13},(_,j)=>centre(j/12)),0x7c8559,.7);
      for(let j=1;j<14;j++)for(const side of [-1,1]){const t=j/14,A=centre(t),B=centre(t+.075),span=.26*Math.sin(t*Math.PI)*length,tip=[A[0]+Math.cos(a)*span*side+Math.sin(a)*.12,A[1]-.05-Math.abs(span)*.12,A[2]-Math.sin(a)*span*side+Math.cos(a)*.12];push([A,B,tip],(j+k)%3?0x879967:0xa4ae77);}
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();draw(crown,geo,palmMaterial);
    for(let k=0;k<3;k++){const a=k*TAU/3;for(let j=0;j<7;j++)orb(g,[lean+Math.sin(a)*.13+R(-.055,.055),H-.22-j*.037,Math.cos(a)*.13+R(-.05,.05)],[.045,.06,.045],j%2?0xa68a45:0x9a7750);}
  }
  // Low bank vegetation / cacti is sparse; no lawn texture across the desert.
  for(let i=0;i<135;i++){const x=R(-11.8,11.8),z=R(-11.8,11.8),d=oasisWaterDistance(x,z);if(d<.75||oasisRingDistance(x,z)<.63||[...oasisHomes,...oasisFixtures,...oasisRocks].some(p=>oasisSiteDistance(p,x,z,.25)<0))continue;
    const yy=h(x,z),g=group(s.root,[x,yy-.03,z]);if(i%5===0){const H=R(.35,.8);draw(g,new THREE.CapsuleGeometry(.09,H,2,5),0x8a9d70,[0,H/2,0]);for(const side of [-1,1]){rod(g,[0,H*.43,0],[side*.16,H*.43,0],.06,0x91a475);rod(g,[side*.16,H*.43,0],[side*.16,H*.75,0],.06,0x91a475);}}else for(let j=0;j<4;j++)orb(g,[R(-.15,.15),R(.06,.13),R(-.15,.15)],[R(.12,.23),R(.10,.19),R(.12,.20)],i%3?0x8e9c72:0xa3ad7d);
  }

  function person(parent,clothColor=0x7e928d){const g=group(parent,[0,0,0],0,true);draw(g,new THREE.ConeGeometry(.105,.32,7),clothColor,[0,.25,0]);orb(g,[0,.48,0],[.074,.085,.07],0xb99c77);draw(g,new THREE.TorusGeometry(.073,.028,4,9),0xe1d2ae,[0,.52,0]).rotation.x=Math.PI/2;const legs=[];for(const side of [-1,1])legs.push(rod(g,[side*.043,.19,0],[side*.043,.03,.012],.025,0x7e7760));rod(g,[-.09,.35,0],[-.14,.21,.07],.026,clothColor);rod(g,[.09,.35,0],[.13,.24,.10],.026,clothColor);return {root:g,legs};}
  function camel(parent,scale=1){const g=group(parent,[0,0,0],0,true);g.scale.setScalar(scale);g.name='oasis-pack-camel';orb(g,[0,.73,0],[.22,.27,.43],0xb79b70);orb(g,[0,.98,-.06],[.16,.22,.20],0xc4aa7a);rod(g,[0,.79,.29],[0,1.26,.52],.085,0xc0a478);orb(g,[0,1.28,.60],[.1,.11,.18],0xc6ad82);orb(g,[0,1.25,.76],[.085,.065,.10],0xc7ae82);for(const side of [-1,1]){orb(g,[side*.1,1.39,.54],[.04,.07,.05],0xab956e);orb(g,[side*.09,1.32,.66],[.014,.014,.014],0x50574d);}const legs=[];for(const x of [-.14,.14])for(const z of [-.25,.27]){const leg=group(g,[x,.64,z],0,true);rod(leg,[0,0,0],[0,-.31,.025],.029,0xae956c);rod(leg,[0,-.31,.025],[0,-.59,.01],.025,0xbca176);box(leg,[0,-.61,.055],[.08,.055,.13],0x8c8060);legs.push(leg);}rod(g,[0,.77,-.34],[0,.35,-.55],.02,0xa98e66);box(g,[0,.95,-.02],[.48,.07,.47],0x8a9080);for(const side of [-1,1]){box(g,[side*.28,.77,-.04],[.17,.26,.36],0xb78c6c);for(const z of [-.17,.08])box(g,[side*.28,.79,z],[.19,.29,.025],0x796e54);}return {root:g,legs};}
  for(const [i,p]of oasisFixtures.entries()){
    const g=group(s.root,[p.x,p.y+.005,p.z],p.a);g.name='oasis-'+p.kind;g.userData.parcel=p;
    if(p.kind==='tent'){
      const H=1.35,w=p.w*.46,d=p.d*.5;
      const fabric=group(g,[0,0,0],0,true);panel(fabric,[[-w,.05,-d],[0,H,-d],[-w,.05,d],[-w,.05,d],[0,H,-d],[0,H,d],[w,.05,d],[0,H,d],[w,.05,-d],[w,.05,-d],[0,H,d],[0,H,-d]],cloth);
      panel(fabric,[[-w,.05,-d],[w,.05,-d],[0,H,-d]],cloth);for(const end of [-1,1])rod(g,[0,.01,end*d],[0,H+.03,end*d],.034,0x887e5e);
      for(const side of [-1,1])for(const end of [-1,1]){line(g,[[side*w,.52,end*d],[side*(w+.1),.06,end*(d+.06)]],0x746e56,.8);rod(g,[side*(w+.1),-.03,end*(d+.06)],[side*(w+.1),.14,end*(d+.06)],.018,0x8b7a59);}
      const floor=group(g,[0,.01,d*.12]);rug(floor,w*1.4,d*1.5);crate(g,-w*.6,.03,d*.7,.29);jar(g,w*.62,.03,d*.72,.32);
    }else if(p.kind==='cart'){
      box(g,[0,.39,0],[.85,.14,1.2],0xa98b60);for(const side of [-1,1]){const wheel=draw(g,new THREE.TorusGeometry(.25,.045,4,12),0x7c7256,[side*.51,.26,0]);wheel.rotation.y=Math.PI/2;for(let j=0;j<6;j++){const a=j*TAU/6;rod(g,[side*.51,.26,0],[side*.51,.26+Math.sin(a)*.22,Math.cos(a)*.22],.015,0x9b8a62);}rod(g,[side*.30,.4,.5],[side*.3,.2,.9],.026,0x8d7e60);box(g,[side*.4,.6,0],[.065,.34,1.2],0xb59a6d);}
      const cover=group(g,[0,.68,-.05],0,true);const points=[];for(let j=0;j<12;j++){const a=j*Math.PI/12,b=(j+1)*Math.PI/12;for(const tri of [[[Math.cos(a)*.41,Math.sin(a)*.45,-.5],[Math.cos(b)*.41,Math.sin(b)*.45,-.5],[Math.cos(a)*.41,Math.sin(a)*.45,.5]],[[Math.cos(a)*.41,Math.sin(a)*.45,.5],[Math.cos(b)*.41,Math.sin(b)*.45,-.5],[Math.cos(b)*.41,Math.sin(b)*.45,.5]]])points.push(...tri);}panel(cover,points,cloth);crate(g,0,.49,0,.35);
    }else if(p.kind==='stall'){
      for(const x of [-.7,.7])for(const z of [-.45,.45])rod(g,[x,0,z],[x,1.35,z],.033,0x897d5d);const canopy=group(g,[0,1.3,0],0,true);panel(canopy,[[-.8,0,-.55],[.8,0,-.55],[-.8,.13,.55],[-.8,.13,.55],[.8,0,-.55],[.8,.13,.55]],cloth);box(g,[0,.64,0],[1.4,.12,.75],0xb39a70);for(let j=0;j<6;j++)jar(g,-.5+j*.2,.71,0,.17,j%2?0xa87b5e:0x9a9e76);for(const side of [-1,1])crate(g,side*.55,.01,.38,.32);const merchant=person(g);merchant.root.position.set(0,0,-.3);
    }else if(p.kind==='resting-camel'){const animal=camel(g,.87);s.updates.push(t=>{animal.root.children[4].rotation.y=Math.sin(t*.65+i)*.05;});
    }else if(p.kind==='fire'){
      for(let j=0;j<8;j++){const a=j*TAU/8;orb(g,[Math.sin(a)*.22,.05,Math.cos(a)*.22],[.08,.06,.07],0xb3ac8a);}for(const a of [0,1.4,2.6]){const log=rod(g,[-.15,.08,0],[.15,.08,0],.038,0x887051);log.rotation.y=a;}
      const flame=draw(g,new THREE.ConeGeometry(.11,.32,6),mat(0xe9b96a,{emissive:0xdfa84c,emissiveIntensity:.4}),[0,.2,0]);kit.lamp(s,g,[0,.45,0],.65);s.updates.push(t=>{flame.scale.set(.85+Math.sin(t*7)*.1,1+Math.sin(t*8)*.17,1);});
    }
  }
  for(let i=0;i<3;i++){
    const animal=camel(s.root,.84);s.updates.push(t=>{const p=oasisCaravanPose(t,i);animal.root.position.set(p.x,p.y,p.z);animal.root.rotation.y=p.a;animal.legs.forEach((leg,j)=>leg.rotation.x=Math.sin(t*3.6+i*.8+(j===0||j===3?0:Math.PI))*.24);});
  }
  for(let i=0;i<3;i++){const walker=person(s.root,[0x7c938d,0xa78c75,0x8e9380][i]);s.updates.push(t=>{const p=oasisCaravanPose(t+28+i*15);walker.root.position.set(p.x,p.y,p.z);walker.root.rotation.y=p.a;walker.legs.forEach((leg,j)=>leg.rotation.x=Math.sin(t*4+j*Math.PI)*.20);});}

  // Short, supported landing and small boats give the lake a human scale.
  const dock=group(s.root,[-5.8,.65,-.65],Math.PI/2);dock.name='oasis-water-landing';
  for(let k=0;k<7;k++)box(dock,[0,0,k*.15],[.72,.07,.14],k%2?0xad9872:0xbca680);
  for(const x of [-.29,.29])for(const z of [.0,.75]){const world=oasisLocal({x:-5.8,z:-.65,a:Math.PI/2},x,z);rod(dock,[x,h(...world)-.85,z],[x,.18,z],.045,0x958c67);}
  for(const [index,pose]of [[0,[-4.3,-.6,.8]],[1,[1.7,-1.4,-.8]]]){
    const boat=group(s.root,[pose[0],WATER+.04,pose[1]],pose[2],true);boat.name='oasis-lake-canoe';const ring=[[-.18,-.28],[0,-.62],[.18,-.28],[.18,.3],[0,.62],[-.18,.3]],points=[];
    for(let j=0;j<6;j++){const a=ring[j],b=ring[(j+1)%6];points.push([a[0],.1,a[1]],[b[0],.1,b[1]],[a[0]*.6,-.1,a[1]*.85],[a[0]*.6,-.1,a[1]*.85],[b[0],.1,b[1]],[b[0]*.6,-.1,b[1]*.85]);}panel(boat,points,0x8e8667);box(boat,[0,-.02,0],[.19,.04,.75],0x988b69);for(const z of [-.24,.22])box(boat,[0,.09,z],[.34,.04,.11],0xb29f79);rod(boat,[.12,.12,-.28],[.42,.13,.35],.017,0xa99970);
    if(index){const fisher=person(boat,0x9a9c7b);fisher.root.scale.setScalar(.8);fisher.root.position.set(0,.11,-.2);}
    s.updates.push((t,dt,w)=>{boat.position.y=WATER+.04+oasisWave(pose[0],pose[1],t,w);boat.rotation.z=Math.sin(t*1.05+index)*.015;});
  }
  for(const p of oasisHomes.filter(p=>p.id%3===0)){const [x,z]=oasisLocal(p,-p.w*.22,p.d/2+.37),yy=h(x,z);const post=group(s.root,[x,yy,z]);rod(post,[0,0,0],[0,.82,0],.025,0x8d8164);box(post,[0,.79,0],[.13,.19,.13],windowMat);kit.lamp(s,post,[0,.87,0],.8);}
  bake();s.root.name='desert-oasis';s.root.userData.details={homes:oasisHomes.length,windcatchers:oasisHomes.filter(p=>p.tower).length,palms:palms.length,bridges:2,tents:3,carts:2,camels:5,boats:2};
  return s;
}
