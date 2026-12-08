import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {celRamp,INK,OUTLINE_SCALE} from './art-direction.js';
import {createTrailNetwork} from './trail-network.js';
import {createValleyVegetation} from './valley-vegetation.js';
import {straitBridge as B,insideStraitTile,clipStraitRoadSegment,clipStraitRoadPolygon,leftShore,rightShore,straitLandDistance,straitHeight as h,straitWave,straitHomes,straitLookout,homeDistance,roadNearest,bridgePoint,bridgeDeckY,bridgeCableY,bridgeRoadPoints,bridgeRoadLength,bridgeRoadPose,straitBoatPose} from './strait-layout.js';

export function createStraitBridge(kit){
  const s=kit.entry(),V=(...p)=>new THREE.Vector3(...p),TAU=Math.PI*2;
  let seed=191026;const rnd=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296),R=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
  const mats=new Map(),lineMats=new Map(),cube=new THREE.BoxGeometry(1,1,1),ico=new THREE.IcosahedronGeometry(1,1),ink=new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide}),clock={value:0},wind={value:.38};
  function mat(color,options={}){const key=color+JSON.stringify(options);if(!mats.has(key))mats.set(key,new THREE.MeshToonMaterial({color,gradientMap:celRamp,...options}));return mats.get(key);}
  function group(parent,pos=[0,0,0],angle=0,dynamic=false){const g=new THREE.Group();g.position.set(...pos);g.rotation.y=angle;g.userData.dynamic=dynamic;parent.add(g);return g;}
  function draw(parent,geo,color,pos=[0,0,0],scale=[1,1,1],outline=false){const m=new THREE.Mesh(geo,typeof color==='number'?mat(color):color);m.position.set(...pos);m.scale.set(...scale);m.castShadow=m.receiveShadow=true;parent.add(m);if(outline){const shell=new THREE.Mesh(geo,ink);shell.scale.setScalar(OUTLINE_SCALE);m.add(shell);}return m;}
  const box=(p,pos,size,c,outline=false)=>draw(p,cube,c,pos,size,outline);
  const orb=(p,pos,size,c)=>draw(p,ico,c,pos,size);
  function rod(p,a,b,r=.025,c=0xad6650){const A=V(...a),C=V(...b),m=box(p,A.clone().add(C).multiplyScalar(.5).toArray(),[r,A.distanceTo(C),r],c);m.quaternion.setFromUnitVectors(V(0,1,0),C.sub(A).normalize());return m;}
  function stroke(parent,points,color=0x536866,opacity=.65,clip=false){const positions=[];for(let i=1;i<points.length;i++){const segment=clip?clipStraitRoadSegment(points[i-1],points[i]):[points[i-1],points[i]];if(segment)positions.push(...segment[0],...segment[1]);}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));const key=color+':'+opacity;if(!lineMats.has(key))lineMats.set(key,new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity}));const o=new THREE.LineSegments(geo,lineMats.get(key));parent.add(o);return o;}
  function panel(parent,points,color){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));geo.computeVertexNormals();return draw(parent,geo,typeof color==='number'?mat(color,{side:THREE.DoubleSide}):color);}
  function bake(root){
    const parent=root.parent,position=root.position.clone(),rotation=root.quaternion.clone(),scale=root.scale.clone();root.removeFromParent();root.position.set(0,0,0);root.quaternion.identity();root.scale.setScalar(1);root.updateMatrixWorld(true);
    const buckets=new Map();root.traverse(o=>{if(!o.isLineSegments)return;for(let p=o;p&&p!==root;p=p.parent)if(p.userData.dynamic)return;if(!buckets.has(o.material))buckets.set(o.material,[]);buckets.get(o.material).push(o);});
    for(const [material,objects]of buckets){const geos=objects.map(o=>o.geometry.clone().applyMatrix4(o.matrixWorld)),geo=mergeGeometries(geos,false);if(geo)root.add(new THREE.LineSegments(geo,material));objects.forEach(o=>o.removeFromParent());geos.forEach(g=>g.dispose());}
    kit.batchStatic({root});root.position.copy(position);root.quaternion.copy(rotation);root.scale.copy(scale);if(parent)parent.add(root);
  }
  const windows=mat(0x74979b,{emissive:0xffcd8a,emissiveIntensity:0}),lamps=mat(0xe1d5ac,{emissive:0xffc47c,emissiveIntensity:0}),redLight=mat(0xd58a69,{emissive:0xff795c,emissiveIntensity:0});s.glow.push(windows,lamps,redLight);
  kit.terrain(s,h,[0x8aa478,0xb6bf8b],[0x8b9981,0xb1a283,0xcabd9a,0x8b8b7b],{segments:140,flat:true,layersFollowRelief:true,cutawayShadow:false,paint:(x,y,z,c)=>{
    const d=straitLandDistance(x,z),slope=Math.hypot(h(x+.08,z)-h(x-.08,z),h(x,z+.08)-h(x,z-.08))/.16;
    if(d<.6)c.set(0xd3c49e);else if(slope>1.55)c.lerp(new THREE.Color(0x9d9780),.65);else if(x>0&&z< -5)c.lerp(new THREE.Color(0xb6b384),.3);
  }});
  // Diffuse, gently displaced water; no large specular reflection stripes.
  const waterGeo=new THREE.PlaneGeometry(25,25,112,112);waterGeo.rotateX(-Math.PI/2);const wp=waterGeo.attributes.position,waterColors=[];
  for(let i=0;i<wp.count;i++){const d=Math.max(0,-straitLandDistance(wp.getX(i),wp.getZ(i))),c=new THREE.Color(0x537f94).lerp(new THREE.Color(0xa7cbbd),1-THREE.MathUtils.smoothstep(d,.1,2.4));waterColors.push(c.r,c.g,c.b);}
  waterGeo.setAttribute('color',new THREE.Float32BufferAttribute(waterColors,3));const wm=mat(0xffffff,{vertexColors:true,side:THREE.DoubleSide});
  wm.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,{uStraitTime:clock,uStraitWind:wind});sh.vertexShader='uniform float uStraitTime;uniform float uStraitWind;\n'+sh.vertexShader;
    sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.y+=sin(position.x*1.15+position.z*.6+uStraitTime*.9)*(.035+uStraitWind*.045)+sin(position.z*2.05-position.x*.35-uStraitTime*.8)*.025;');
    sh.vertexShader=sh.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nfloat a=position.x*1.15+position.z*.6+uStraitTime*.9;float b=position.z*2.05-position.x*.35-uStraitTime*.8;float amp=.035+uStraitWind*.045;objectNormal=normalize(vec3(-cos(a)*1.15*amp+cos(b)*.00875,1.,-cos(a)*.6*amp-cos(b)*.05125));');
  };wm.customProgramCacheKey=()=> 'strait-diffuse-wave-v1';
  const sea=draw(s.root,waterGeo,wm);sea.castShadow=false;sea.userData.dynamic=true;
  // Cut water volume follows the same wave equation, closing all four edges.
  for(const edge of [t=>[-12.51+t*25.02,12.51],t=>[12.51,-12.51+t*25.02],t=>[-12.51+t*25.02,-12.51],t=>[-12.51,-12.51+t*25.02]]){
    const points=[];for(let i=0;i<90;i++){const a=edge(i/90),b=edge((i+1)/90);points.push([a[0],0,a[1]],[b[0],0,b[1]],[a[0],-1.01,a[1]],[b[0],0,b[1]],[b[0],-1.01,b[1]],[a[0],-1.01,a[1]]);}
    const wall=panel(s.root,points,0x648d99);wall.castShadow=wall.receiveShadow=false;wall.userData.dynamic=true;
    s.updates.push((t,dt,w)=>{const p=wall.geometry.attributes.position;for(let i=0;i<p.count;i++)if(i%6===0||i%6===1||i%6===3)p.setY(i,straitWave(p.getX(i),p.getZ(i),t,w));p.needsUpdate=true;});
  }
  for(let i=0;i<115;i++){const x=R(-7.8,7.8),z=R(-12.2,12.2);if(straitLandDistance(x,z)>-.22)continue;const points=[];for(let j=0;j<4;j++)points.push([x+j*.12,.09,z+Math.sin(j*.7+i)*.026]);const l=stroke(s.root,points,0xc4ded2,.23);l.userData.dynamic=true;s.updates.push((t,dt,w)=>l.position.y=straitWave(x,z,t,w)*.65);}
  const foam=[];
  for(const shore of [leftShore,rightShore])for(let z=-12.3;z<12.3;z+=.18){const side=shore===leftShore?1:-1,x=shore(z);if(rnd()<.2)continue;const g=group(s.root,[x,.07,z],0,true);stroke(g,[[0,0,-.075],[side*.02,0,0],[0,0,.075]],0xe1e9d7,.5);foam.push({g,x,z,side});}
  s.updates.push((t,dt,w)=>{clock.value=t;wind.value=w;foam.forEach(({g,x,z,side},i)=>{g.position.x=x+side*(.045+.05*Math.sin(t*.9+i*.23));g.position.y=straitWave(x,z,t,w)+.028;});});
  // Continuous tarmac shoulders and lane markings, including both approaches.
  const road=[],leftEdge=[],rightEdge=[],leftRail=[],rightRail=[];
  for(let i=0;i<bridgeRoadPoints.length;i++){
    const p=bridgeRoadPoints[i],q=bridgeRoadPoints[Math.min(i+1,bridgeRoadPoints.length-1)],a=bridgeRoadPoints[Math.max(0,i-1)],dx=q.x-a.x,dz=q.z-a.z,d=Math.hypot(dx,dz),nx=-dz/d,nz=dx/d;
    leftEdge.push([p.x+nx*B.roadWidth/2,p.y,p.z+nz*B.roadWidth/2]);rightEdge.push([p.x-nx*B.roadWidth/2,p.y,p.z-nz*B.roadWidth/2]);
    leftRail.push([p.x+nx*.67,p.y,p.z+nz*.67]);rightRail.push([p.x-nx*.67,p.y,p.z-nz*.67]);
    if(i)road.push(leftEdge[i-1],rightEdge[i-1],leftEdge[i],leftEdge[i],rightEdge[i-1],rightEdge[i]);
  }
  const clippedRoad=[];
  for(let i=0;i<road.length;i+=3){const polygon=clipStraitRoadPolygon(road.slice(i,i+3));for(let j=1;j<polygon.length-1;j++)clippedRoad.push(polygon[0],polygon[j],polygon[j+1]);}
  const roadMesh=panel(s.root,clippedRoad,0x88938b);roadMesh.name='strait-road-surface';roadMesh.castShadow=false;stroke(s.root,leftEdge,0xe7ddc1,.85,true);stroke(s.root,rightEdge,0xe7ddc1,.85,true);
  for(let d=0;d<bridgeRoadLength;d+=.68){const points=[];for(let k=0;k<=3;k++){const p=bridgeRoadPose(d+k*.065,1,0);points.push([p.x,p.y+.009,p.z]);}stroke(s.root,points,0xe3ca8c,.9,true);}
  // The two deep girders are supported by actual abutments and portal towers.
  const steel=0xb6684e,edgeSteel=0xc88463,darkSteel=0x785b50;
  for(let i=0;i<90;i++){
    const x=-9+i*.2,nx=x+.2;
    for(const side of [-1,1]){
      const A=bridgePoint(x,bridgeDeckY(x)-.15,side*.66),C=bridgePoint(nx,bridgeDeckY(nx)-.15,side*.66);rod(s.root,A,C,.125,steel);
      rod(s.root,bridgePoint(x,bridgeDeckY(x)-.23,side*.67),bridgePoint(nx,bridgeDeckY(nx)-.075,side*.67),.023,edgeSteel);
      rod(s.root,bridgePoint(x,bridgeDeckY(x)+.02,side*.67),bridgePoint(x,bridgeDeckY(x)+.24,side*.67),.025,edgeSteel);
    }
  }
  for(const side of [-1,1]){
    const rail=[],bottom=[],cable=[];
    for(let i=0;i<=180;i++){const x=-9+i*.1;rail.push(bridgePoint(x,bridgeDeckY(x)+.26,side*.67));bottom.push(bridgePoint(x,bridgeDeckY(x)+.105,side*.67));cable.push(bridgePoint(x,bridgeCableY(x),side*B.cableOffset));}
    stroke(s.root,rail,darkSteel,.95);stroke(s.root,bottom,steel,.85);
    const cableMesh=draw(s.root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cable.map(p=>V(...p))),180,.026,5,false),edgeSteel);cableMesh.name='suspension-main-cable';
    stroke(s.root,cable,0x6f5147,.55);
    for(let x=-8.78;x<8.9;x+=.34){if(Math.abs(Math.abs(x)-B.tower)<.19)continue;const hanger=rod(s.root,bridgePoint(x,bridgeDeckY(x)-.12,side*B.cableOffset),bridgePoint(x,bridgeCableY(x)-.01,side*B.cableOffset),.016,steel);hanger.name='suspension-hanger';}
  }
  for(let x=-8.78;x<8.9;x+=.34){if(Math.abs(Math.abs(x)-B.tower)<.19)continue;rod(s.root,bridgePoint(x,bridgeDeckY(x)-.12,-.85),bridgePoint(x,bridgeDeckY(x)-.12,.85),.058,steel).name='suspension-floorbeam';}
  for(const x of [-B.tower,B.tower]){
    const tower=group(s.root);tower.name='strait-portal-tower';
    for(const side of [-1,1]){
      const foot=bridgePoint(x,.13,side*B.cableOffset);box(tower,[foot[0],-.28,foot[2]],[.68,1.3,.77],0x9ca99d,true);
      box(tower,[foot[0],.39,foot[2]],[.78,.12,.87],0xc5c9b5);
      const leg=rod(tower,bridgePoint(x,.43,side*B.cableOffset),bridgePoint(x,B.top+.09,side*B.cableOffset),.25,steel);leg.name='bridge-tower-leg';
      for(let y=.7;y<B.top;y+=.47){const p=bridgePoint(x,y,side*B.cableOffset);box(tower,p,[.3,.055,.31],edgeSteel);}
      for(let y=2.9;y<B.top-.2;y+=.42){const p=bridgePoint(x+.143,y,side*B.cableOffset);orb(tower,p,[.015,.016,.025],0xd9a17a);}
      const p=bridgePoint(x,B.top+.15,side*B.cableOffset);orb(tower,p,[.055,.055,.055],redLight);
    }
    for(const y of [1.85,4.68,6.3,7.5]){
      rod(tower,bridgePoint(x,y,-B.cableOffset),bridgePoint(x,y,B.cableOffset),.19,steel);
      if(y>4)for(const side of [-1,1])rod(tower,bridgePoint(x,y-.38,side*B.cableOffset),bridgePoint(x,y,side*.35),.075,edgeSteel);
    }
  }
  for(const x of [-8.85,-7.5,7.5,8.85]){
    const p=bridgePoint(x),ground=h(p[0],p[2]);
    if(ground<bridgeDeckY(x)-.3){const height=bridgeDeckY(x)-.22-Math.max(-.83,ground-.1);const pier=box(s.root,[p[0],bridgeDeckY(x)-.22-height/2,p[2]],[.35,height,1.2],0xaeb6a4);pier.rotation.y=Math.atan(.25);}
  }
  for(const x of [-9,9])for(const side of [-1,1]){const p=bridgePoint(x,bridgeDeckY(x)+.05,side*.83);const anchor=box(s.root,p,[.7,.5,.4],0xb2b39b,true);anchor.rotation.y=Math.atan(.25);}
  // Approach guardrails and grounded parapet posts use the same road samples.
  for(let i=0;i<bridgeRoadPoints.length;i+=4){const p=bridgeRoadPoints[i];if(Math.abs(p.x)<9.15&&Math.abs(p.z+p.x*.25)<.1)continue;
    const a=bridgeRoadPoints[Math.max(0,i-1)],b=bridgeRoadPoints[Math.min(bridgeRoadPoints.length-1,i+1)],length=Math.hypot(b.x-a.x,b.z-a.z),nx=-(b.z-a.z)/length,nz=(b.x-a.x)/length;
    for(const side of [-1,1]){const x=p.x+nx*side*.67,z=p.z+nz*side*.67;if(insideStraitTile(x,z,.025))rod(s.root,[x,p.y,z],[x,p.y+.19,z],.033,0x9ca89b).name='strait-road-guard-post';}
  }
  for(const edge of [leftRail,rightRail]){const parts=[];for(const p of edge){if(Math.abs(p[0])>9.2||Math.abs(p[2]+p[0]*.25)>.3)parts.push([p[0],p[1]+.19,p[2]]);else if(parts.length){if(parts.length>1)stroke(s.root,parts,0xa2afa1,.9,true);parts.length=0;}}if(parts.length>1)stroke(s.root,parts,0xa2afa1,.9,true);}

  // Small coastal homes occupy their own level plots, well away from traffic.
  function window(parent,x,y,z,w=.2,hh=.25){box(parent,[x,y,z],[w+.06,hh+.06,.035],0xe2e0cb);box(parent,[x,y,z+.025],[w,hh,.02],windows);box(parent,[x,y,z+.04],[.018,hh,.018],0xdce2d0);box(parent,[x,y,z+.04],[w,.016,.018],0xdce2d0);box(parent,[x,y-hh/2-.04,z],[w+.09,.055,.1],0xb9c3b1);}
  for(const [i,p]of straitHomes.entries()){
    const g=group(s.root,[p.x,p.y+.02,p.z]);g.name='strait-coastal-home';box(g,[0,.07,0],[p.w+.13,.2,p.d+.13],0xacb9a6);
    box(g,[0,p.h/2+.15,0],[p.w,p.h,p.d],[0xe2dfc8,0xe9e5cd,0xd9e0ca][i%3],true);
    const y=p.h+.15,rise=.34+(i%3)*.07,ex=p.w/2+.11,ez=p.d/2+.12;
    panel(g,[[-ex,y,-ez],[-ex,y,ez],[0,y+rise,-ez],[-ex,y,ez],[0,y+rise,ez],[0,y+rise,-ez]],p.roof);
    panel(g,[[ex,y,ez],[ex,y,-ez],[0,y+rise,ez],[ex,y,-ez],[0,y+rise,-ez],[0,y+rise,ez]],p.roof);
    for(const side of [-1,1])panel(g,[[-p.w/2,y,side*p.d/2],[p.w/2,y,side*p.d/2],[0,y+rise,side*p.d/2]],0xe6e3cd);
    for(const side of [-1,1])for(let row=0;row<4;row++){const xx=side*ex*(1-row/4),yy=y+rise*row/4;stroke(g,[[xx,yy+.015,-ez],[xx,yy+.015,ez]],0x716d60,.35);}
    box(g,[-p.w*.23,.48,p.d/2+.022],[.23,.66,.04],0x809990);window(g,p.w*.23,.72,p.d/2+.025,.2,.25);
    if(p.h>1.1)window(g,0,p.h-.03,p.d/2+.025,.18,.23);
    for(const side of [-1,1]){const wall=group(g,[side*(p.w/2+.02),0,0],side*Math.PI/2);window(wall,0,.75,0,.2,.27);}
    box(g,[-.2,p.h+.44,-.2],[.14,.45,.17],0xc9c9b5);box(g,[-.2,p.h+.69,-.2],[.2,.05,.21],0x8c9080);
    for(let row=0;row<3;row++)stroke(g,[[-p.w/2,.19+row*.16,p.d/2+.026],[p.w/2,.19+row*.16,p.d/2+.026]],0xc0c4ae,.45);
    for(const xx of [-.28,.25]){box(g,[xx,.14,p.d/2+.11],[.19,.15,.14],0xad9376);orb(g,[xx,.27,p.d/2+.11],[.15,.13,.13],0x849d71);}
  }
  const paths=createTrailNetwork([
    {width:.37,points:[[-11.7,1.2],[-10.4,3.5],[-8.85,5.7],[-8.1,8.35],[-10.2,10.4],[-12.3,9.2]]},
    {width:.32,points:[[-8.85,5.7],[-7.45,5.8],[leftShore(5.8)-.45,5.8]]},
    {width:.36,points:[[-12.1,-6.7],[-11.35,-8.1],[-11.15,-9.4],[-9.7,-9.5],[-8.25,-9.45]]},
    {width:.34,points:[[10.7,-5],[11.7,-7.5],[11.55,-9.2]]}
  ],{blend:.5,clip:(x,z)=>Math.max(.22-straitLandDistance(x,z),-Math.min(...straitHomes.map(p=>homeDistance(p,x,z,.05))))});
  const footpath=paths.surface(h,{segments:140,offset:.035});draw(s.root,footpath.geometry,mat(0xd2c29b,{side:THREE.DoubleSide})).castShadow=false;
  kit.grass(s,h,(x,z)=>straitLandDistance(x,z)>.8&&roadNearest(x,z).distance>1&&!paths.contains(x,z,.05)&&straitHomes.every(p=>homeDistance(p,x,z,.25)>0),23000,0xa6b584,.22);

  // Species-specific boughs, porous needles, leaf clusters and bark marks.
  // Shared instanced botanical geometry keeps the richer canopy to five draws.
  const trees=[];
  for(let attempt=0;attempt<2400&&trees.length<235;attempt++){
    const x=R(-11.75,11.75),z=R(-11.75,11.75),d=straitLandDistance(x,z);
    if(d<.85||roadNearest(x,z).distance<1.08||paths.contains(x,z,.25)||[...straitHomes,straitLookout].some(p=>homeDistance(p,x,z,.55)<0)||x>0&&z< -6&&h(x,z)>5.5||Math.abs(x)<9.65&&Math.abs(z+x*.25)<1.45||trees.some(p=>(p.x-x)**2+(p.z-z)**2<.17))continue;
    const size=R(.48,.82),kind=['pine','oak','birch','pine','oak','spruce','poplar'][attempt%7];trees.push({x,y:h(x,z)-.035,z,size,kind});
  }
  createValleyVegetation(s.root,trees,clock,wind,rnd);
  for(let i=0;i<75;i++){const z=R(-12,12),side=i%2?1:-1,x=(side<0?leftShore(z):rightShore(z))-side*R(.03,.22),size=R(.12,.42);const rock=draw(s.root,new THREE.DodecahedronGeometry(1,0),i%3?0xa2a68f:0xb7b59a,[x,h(x,z)-.03,z],[size,size*R(.4,.85),size*.65]);rock.rotation.y=R(0,TAU);}
  // Two piers have piles reaching the seabed, never floating over the shore.
  for(const z of [-6.3,5.8]){
    const x=leftShore(z)-.2,y=.46,pier=group(s.root,[x,y,z]);
    for(let i=0;i<8;i++)box(pier,[i*.18,0,0],[.17,.085,.55],i%3?0xb8a789:0xc7b99c);
    for(const xx of [.1,.8,1.25])for(const zz of [-.21,.21])rod(pier,[xx,-1.4,zz],[xx,.18,zz],.075,0x88957f);
    stroke(pier,[[0,.17,-.27],[1.35,.17,-.27]],0x7b8e80,.85);
  }
  const lookout=[straitLookout.x,straitLookout.z],viewY=straitLookout.y,view=group(s.root,[lookout[0],viewY+.035,lookout[1]]);
  box(view,[0,-.035,0],[1.2,.07,.95],0xc2bca2);for(const xx of [-.51,0,.51])rod(view,[xx,0,.43],[xx,.35,.43],.035,0x899880);rod(view,[-.58,.35,.43],[.58,.35,.43],.045,0x899880);
  for(const xx of [-.35,.32])box(view,[xx,.23,-.15],[.36,.07,.2],0x9b9d81);
  for(const xx of [-.45,-.25,.22,.42])rod(view,[xx,0,-.15],[xx,.21,-.15],.035,0x839480);
  rod(view,[0,0,.2],[0,.49,.2],.05,0x81958c);const scope=rod(view,[0,.48,.17],[0,.53,.41],.085,0x6e8785);
  // Warm bridge marker lamps, small shore lanterns and house windows at night.
  for(let x=-8.2;x<9;x+=1.35)for(const side of [-1,1]){const p=bridgePoint(x,bridgeDeckY(x)+.28,side*.67);orb(s.root,p,[.032,.035,.032],lamps);}
  for(const [x,z]of [[-11.2,-9.4],[-8.9,5.8],[10.3,-2.9]]){const y=h(x,z);rod(s.root,[x,y,z],[x,y+.83,z],.04,0x809388);box(s.root,[x,y+.86,z],[.12,.17,.12],lamps);box(s.root,[x,y+.96,z],[.18,.045,.18],0x7b9185);kit.lamp(s,s.root,[x,y+.78,z],2.1);}
  for(const x of [-B.tower,B.tower]){const p=bridgePoint(x,3.2,.85);kit.lamp(s,s.root,p,2.4,0xffbb87);}

  // Cars move forward along both lanes; bodies never touch pylons or railings.
  for(let i=0;i<10;i++){
    const direction=i%2?1:-1,g=group(s.root,[0,0,0],0,true),color=[0xd6d8c1,0xbe846d,0x7e9a9c,0xb7b78b,0x8eaaa0][Math.floor(i/2)%5];g.name='strait-moving-car';
    box(g,[0,.095,0],[.165,.105,.36],color);box(g,[0,.175,-.025],[.145,.085,.18],color);box(g,[0,.181,.073],[.13,.045,.015],0x668b93);box(g,[0,.181,-.119],[.13,.045,.015],0x668b93);
    for(const side of [-1,1])box(g,[side*.076,.181,-.025],[.012,.05,.12],0x668b93);
    for(const side of [-1,1])for(const zz of [-.11,.11]){const wheel=draw(g,new THREE.CylinderGeometry(.042,.042,.025,8),0x536268,[side*.086,.055,zz]);wheel.rotation.z=Math.PI/2;}
    for(const xx of [-.05,.05]){box(g,[xx,.1,.185],[.035,.026,.009],lamps);box(g,[xx,.1,-.185],[.035,.026,.009],redLight);}
    bake(g);s.updates.push(t=>{const distance=(i>>1)*bridgeRoadLength/5+(direction>0?t*.55:-t*.55),p=bridgeRoadPose(distance,direction);g.position.set(p.x,p.y+.015,p.z);g.rotation.set(-Math.atan2(p.fy,Math.hypot(p.fx,p.fz)),Math.atan2(p.fx,p.fz),0,'YXZ');g.visible=insideStraitTile(p.x,p.z,.27);});
  }
  function boat(size,sail=false){const g=group(s.root,[0,0,0],0,true);g.scale.setScalar(size);
    panel(g,[[-.13,.09,-.3],[.13,.09,-.3],[0,-.08,.35],[.13,.09,-.3],[.15,.1,.1],[0,-.08,.35],[.15,.1,.1],[0,.14,.4],[0,-.08,.35],[0,.14,.4],[-.15,.1,.1],[0,-.08,.35],[-.15,.1,.1],[-.13,.09,-.3],[0,-.08,.35]],0xd5d9c8);
    box(g,[0,.08,0],[.23,.035,.49],0xb4ad91);stroke(g,[[-.13,.1,-.29],[-.15,.12,.1],[0,.16,.39],[.15,.12,.1],[.13,.1,-.29]],0x5f7e82,.8);
    if(sail){rod(g,[0,.1,0],[0,.88,0],.018,0xa7ab96);panel(g,[[0,.83,0],[0,.18,.31],[0,.2,.015]],0xe4e5d2);panel(g,[[0,.77,-.03],[0,.19,-.26],[0,.19,-.03]],0xd0d9c6);}
    else{box(g,[0,.22,-.11],[.18,.23,.23],0xdadbc6);box(g,[0,.255,.012],[.14,.08,.016],windows);box(g,[0,.35,-.11],[.23,.04,.29],0x92a99d);}
    bake(g);return g;
  }
  for(let i=0;i<3;i++){const b=boat(i===2?1.05:.82,i!==0);b.name='strait-passing-boat';s.updates.push((t,dt,w)=>{const p=straitBoatPose(t,i);b.position.set(p.x,straitWave(p.x,p.z,t,w)+.015,p.z);b.rotation.set(Math.sin(t*.8+i)*.035,p.a,Math.sin(t*.7+i)*.025);b.visible=Math.abs(p.z)<12.1;});}
  for(const [z,offset]of [[-6.3,.7],[5.8,.85]]){const x=leftShore(z)+offset,b=boat(.7,true);b.position.set(x,.02,z+.55);b.rotation.y=.4;s.updates.push((t,dt,w)=>{b.position.y=straitWave(x,z,t,w);b.rotation.z=Math.sin(t*.75)*.025;});}
  for(let i=0;i<4;i++){const g=group(s.root,[0,0,0],0,true);orb(g,[0,0,0],[.035,.04,.1],0xe9ead8);for(const side of [-1,1])panel(g,[[0,0,.04],[side*.19,.025,-.01],[side*.32,0,-.1],[side*.19,.025,-.01],[side*.15,0,-.09],[side*.32,0,-.1]],0xe7e8d6);g.traverse(o=>{if(o.isMesh)o.castShadow=false;});s.updates.push(t=>{const a=t*.09+i*1.8;g.position.set(Math.cos(a)*3,4.2+i*.35,4.5+Math.sin(a)*3);g.rotation.y=Math.atan2(-Math.sin(a),Math.cos(a));});}
  bake(s.root);s.root.name='strait-bridge';s.root.userData.details={towers:2,homes:straitHomes.length,trees:trees.length,cars:10,boats:5};
  return s;
}
