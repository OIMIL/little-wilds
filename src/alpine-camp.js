import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {celRamp,INK,OUTLINE_SCALE} from './art-direction.js';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';
import {alpineRidgeAt,alpineRawHeight,alpineSurfaceColor,alpineGroundGeometry} from './alpine-relief.js';
import {sampleAlpineWater} from './water-motion.js';

// One continuous terrain: a serrated alpine ridge descends to a sheltered lake
// and a small, level campsite. All props use this same ground function.
export function createAlpineCamp(kit){
  const s=kit.entry(),TAU=Math.PI*2,V=(...p)=>new THREE.Vector3(...p);
  let seed=21743;const rnd=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296),R=(a,b)=>a+(b-a)*rnd();
  const ramp=celRamp;
  const mats=new Map(),ink=new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide});
  const clock={value:0},breeze={value:.38};
  function mat(c,opts={}){const key=c+JSON.stringify(opts);if(!mats.has(key))mats.set(key,new THREE.MeshToonMaterial({color:c,gradientMap:ramp,...opts}));return mats.get(key);}
  function group(p,pos=[0,0,0],angle=0,dynamic=false){const g=new THREE.Group();g.position.set(...pos);g.rotation.y=angle;g.userData.dynamic=dynamic;p.add(g);return g;}
  function draw(p,g,c,pos=[0,0,0],sc=[1,1,1],outline=false){const m=new THREE.Mesh(g,typeof c==='number'?mat(c):c);m.position.set(...pos);m.scale.set(...sc);m.castShadow=m.receiveShadow=true;p.add(m);if(outline){const shell=new THREE.Mesh(g,ink);shell.scale.setScalar(OUTLINE_SCALE);m.add(shell);}return m;}
  const cube=new THREE.BoxGeometry(1,1,1),ball=new THREE.SphereGeometry(1,12,8);
  const box=(p,pos,sc,c,outline=false)=>draw(p,cube,c,pos,sc,outline);
  const orb=(p,pos,sc,c,outline=false)=>draw(p,ball,c,pos,sc,outline);
  function rod(p,a,b,w,c=0x6c716c){const aa=V(...a),bb=V(...b),m=box(p,aa.clone().add(bb).multiplyScalar(.5).toArray(),[w,aa.distanceTo(bb),w],c);m.quaternion.setFromUnitVectors(V(0,1,0),bb.sub(aa).normalize());return m;}
  function line(p,pts,c=0x45546a,opacity=.55){const m=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(q=>V(...q))),new THREE.LineBasicMaterial({color:c,transparent:true,opacity}));p.add(m);return m;}
  const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b),lakeY=.72;
  // This parcel contains a bend of a much larger lake. Water continues through
  // the front and right cut edges; only the north and west shores are visible.
  const westShore=z=>-1.05+.55*Math.sin(z*.43)+.6*Math.exp(-((z-4.1)**2)/7);
  const northShore=x=>4.75+.65*Math.sin(x*.32)-.45*Math.exp(-((x-8)**2)/7);
  const shoreDistance=(x,z)=>{
    const a=x-westShore(z),b=z-northShore(x),rounding=4.4;
    const corner=Math.max(0,rounding-Math.abs(a-b))/rounding;
    return Math.min(a,b)-corner*corner*rounding*.25;
  };
  const lakeR=(x,z)=>1-shoreDistance(x,z)/6;
  const ridgeAt=alpineRidgeAt,raw=alpineRawHeight;
  const pads=[[-6.4,7.3,1.35,4.55,3.55]];
  function h(x,z){
    const d=shoreDistance(x,z);
    // The waterline is exactly d=0. A wide, shallow gravel shelf slopes gently
    // through it; only farther inland does this profile join the forested hill.
    // This also prevents a vertical cut where the two banks meet.
    const shelf=Math.max(lakeY-1.15,lakeY-d*.20);
    let y=THREE.MathUtils.lerp(shelf,raw(x,z),smooth(1.5,5.5,-d));
    for(const [px,pz,py,rx,rz]of pads){const d=Math.hypot((x-px)/rx,(z-pz)/rz);y=THREE.MathUtils.lerp(y,py,1-smooth(.72,1.35,d));}return y;}
  const terrainChildren=new Set(s.root.children);
  kit.terrain(s,h,[0x78877e,0xc8c6a8],[0x858b82,0xb3b7a6,0x9b9f94,0x6d7d81],{segments:160,layersFollowRelief:true,cutawayShadow:false,paint:(x,y,z,c)=>{
    const slope=Math.hypot(h(x+.06,z)-h(x-.06,z),h(x,z+.06)-h(x,z-.06))/.12;
    alpineSurfaceColor(x,y,z,slope,shoreDistance(x,z),c);
  }});
  const surface=s.root.children.find(o=>!terrainChildren.has(o)&&o.isMesh&&o.geometry.attributes.color);
  if(surface){surface.geometry.dispose();surface.geometry=alpineGroundGeometry(h,shoreDistance);surface.name='alpine-fractured-ground';}
  s.root.traverse(o=>{if(o.isMesh&&o.material.isMeshToonMaterial)o.material=mat(o.material.color.getHex(),{vertexColors:o.material.vertexColors,side:o.material.side});});
  // Fractured buttresses grow out of the slope, with foundations sampled at
  // each corner. Broad plane changes and projecting edges give the mountains
  // thickness even when viewed from the side, rather than painted-on lines.
  const cragColor=new THREE.Color();
  for(let j=0;j<27;j++){
    const x=-11.4+(j*1.713)%23,[rz]=ridgeAt(x),z=rz+.45+(j%4)*1.08;
    const width=.32+(j%5)*.13,length=1.0+(j%4)*.27,height=.6+(j%3)*.38,points=[];
    for(const [dx,dz,lift]of [[-1,-.45,-.45],[.7,-.65,-.45],[-.8,.7,-.5],[.75,1,-.5],[-.6,-.35,.3],[.55,-.15,.65],[-.25,.15,1],[.65,.55,.2],[-.55,.8,.1]]){
      const xx=x+dx*width,zz=z+dz*length;points.push(V(xx,h(xx,zz)+lift*height,zz));
    }
    const geometry=new ConvexGeometry(points),pos=geometry.attributes.position,norm=geometry.attributes.normal,colors=[];
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i),slope=Math.hypot(norm.getX(i),norm.getZ(i))/Math.max(.1,Math.abs(norm.getY(i)));
      alpineSurfaceColor(pos.getX(i),y,pos.getZ(i),slope,-10,cragColor);cragColor.multiplyScalar(.96+(j%3)*.025);colors.push(cragColor.r,cragColor.g,cragColor.b);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const crag=draw(s.root,geometry,mat(0xffffff,{vertexColors:true}));crag.name='alpine-rock-buttress';crag.castShadow=false;
    // Only the strongest exposed fracture edges receive a light ink stroke.
    if(j%2===0){const a=points[6],b=points[j%4===0?4:7];line(s.root,[a.toArray(),a.clone().lerp(b,.65).toArray()],0x596361,.24);}
  }
  const waterPositions=[],waterColors=[];
  const n=120,step=25/n,deep=new THREE.Color(0x346b9c),shallow=new THREE.Color(0x80b0b5);
  const add=(x,z)=>{const r=lakeR(x,z),c=deep.clone().lerp(shallow,smooth(.55,1,r)*.8);waterPositions.push(x,lakeY,z);waterColors.push(c.r,c.g,c.b);};
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=-12.5+i*step,z=-12.5+j*step;if(shoreDistance(x+step/2,z+step/2)<-.65)continue;for(const p of [[x,z],[x,z+step],[x+step,z],[x+step,z],[x,z+step],[x+step,z+step]])add(...p);}
  const wg=new THREE.BufferGeometry();wg.setAttribute('position',new THREE.Float32BufferAttribute(waterPositions,3));wg.setAttribute('color',new THREE.Float32BufferAttribute(waterColors,3));wg.computeVertexNormals();
  const waterMat=new THREE.MeshToonMaterial({color:0xffffff,vertexColors:true,gradientMap:ramp,side:THREE.DoubleSide});
  waterMat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,{uLakeTime:clock,uLakeWind:breeze});sh.vertexShader='uniform float uLakeTime; uniform float uLakeWind; varying vec2 vLakeXZ;\n'+sh.vertexShader;
    sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLakeXZ=position.xz;');
    sh.fragmentShader='uniform float uLakeTime; varying vec2 vLakeXZ;\n'+sh.fragmentShader;
    sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat ripple=sin(vLakeXZ.y*13.0+sin(vLakeXZ.x*1.3+uLakeTime*.7)*1.2-uLakeTime*1.1);diffuseColor.rgb*=.98+.02*ripple;');};
  const lake=draw(s.root,wg,waterMat);lake.name='alpine-live-lake';lake.castShadow=false;lake.userData.dynamic=true;lake.frustumCulled=false;
  const lakePositions=wg.attributes.position,lakeNormals=wg.attributes.normal,lakeColors=wg.attributes.color,baseWaterColors=lakeColors.array.slice();
  function updateLake(t,dt,w){
    for(let i=0;i<lakePositions.count;i++){
      const wave=sampleAlpineWater(lakePositions.getX(i),lakePositions.getZ(i),t,w),len=Math.hypot(wave.dx,1,wave.dz),lift=(wave.height-lakeY)*.24;
      lakePositions.setY(i,wave.height);lakeNormals.setXYZ(i,-wave.dx/len,1/len,-wave.dz/len);
      lakeColors.setXYZ(i,baseWaterColors[i*3]+lift,baseWaterColors[i*3+1]+lift,baseWaterColors[i*3+2]+lift);
    }
    lakePositions.needsUpdate=lakeNormals.needsUpdate=lakeColors.needsUpdate=true;
  }
  updateLake(0,0,.38);s.updates.push(updateLake);
  // Keep the water cutaway just outside the terrain's coplanar side walls;
  // otherwise the gently shelving lakebed causes visible z-fighting stripes.
  for(const edge of [t=>[12.512,-12.5+t*25],t=>[-12.5+t*25,12.512]]){
    const pts=[];for(let i=0;i<180;i++){const a=edge(i/180),b=edge((i+1)/180);if(shoreDistance((a[0]+b[0])/2,(a[1]+b[1])/2)<0)continue;pts.push(a[0],lakeY,a[1],b[0],lakeY,b[1],a[0],lakeY-1.15,a[1],b[0],lakeY,b[1],b[0],lakeY-1.15,b[1],a[0],lakeY-1.15,a[1]);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.computeVertexNormals();
    const edgeMesh=draw(s.root,g,mat(0x528997,{side:THREE.DoubleSide}));edgeMesh.name='alpine-live-water-edge';edgeMesh.castShadow=false;edgeMesh.userData.dynamic=true;
    const p=g.attributes.position,update=(t,dt,w)=>{for(let i=0;i<p.count;i++)if(i%6===0||i%6===1||i%6===3)p.setY(i,sampleAlpineWater(p.getX(i),p.getZ(i),t,w).height);p.needsUpdate=true;};
    update(0,0,.38);s.updates.push(update);
  }
  for(let i=0;i<88;i++){const x=R(-.5,12.1),z=R(5,12.1),r=lakeR(x,z);if(r>.93||r<.18)continue;const len=R(.12,.6),m=line(s.root,[[x,lakeY+.035,z],[x+len,lakeY+.035,z+.015]],0xb0ced1,R(.1,.28)),p=m.geometry.attributes.position;
    s.updates.push((t,dt,w)=>{m.position.z=Math.sin(t*.7+i)*.035;for(let k=0;k<p.count;k++)p.setY(k,sampleAlpineWater(p.getX(k),p.getZ(k)+m.position.z,t,w).height+.025);p.needsUpdate=true;});}
  // Restrained warm reflection at dusk, broken into short moving strokes.
  const reflectionMat=new THREE.LineBasicMaterial({color:0xf3c887,transparent:true,opacity:0}),reflection=[];
  for(let i=0;i<65;i++){const z=5.9+i*.095,x=5.4+Math.sin(i*2.7)*(.12+i*.014),len=.07+i*.008;if(shoreDistance(x,z)>.2)reflection.push(x-len,lakeY+.075,z,x+len,lakeY+.075,z);}
  const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.Float32BufferAttribute(reflection,3));const glint=new THREE.LineSegments(rg,reflectionMat);s.root.add(glint);
  let hour=12;s.setTime=v=>hour=v;
  s.updates.push((t,dt,w)=>{clock.value=t;breeze.value=w;reflectionMat.opacity=Math.max(0,1-Math.abs(hour-17.6)/1.6)*.32;glint.position.x=Math.sin(t*.6)*.08;const p=rg.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,sampleAlpineWater(p.getX(i)+glint.position.x,p.getZ(i),t,w).height+.028);p.needsUpdate=true;});
  // Two worn tyre tracks ease around the shore and end under the parked Jeep.
  for(const side of [-1,1])kit.path(s,h,[[-12.4+side*.45,5.5],[-10.7+side*.45,5.1],[-9.55+side*.45,5.72],[-9.16+side*.45,6.63]],.14,0x9c967e);
  kit.path(s,h,[[-7.8,7.7],[-7.1,7.2],[-6.25,6.6]],.28,0xb7ac8d);
  kit.path(s,h,[[-5.15,6.4],[-4.75,7],[-4.2,7.5]],.25,0xafa48b);
  const clearCamp=(x,z)=>pads.some(([px,pz,,rx,rz])=>Math.hypot((x-px)/rx,(z-pz)/rz)<1.1);
  kit.grass(s,h,(x,z)=>h(x,z)<4.7&&shoreDistance(x,z)<-1.45&&!clearCamp(x,z),28000,0x89987d,.23);
  function stone(x,z,size,c=0x8c999a){const m=draw(s.root,new THREE.IcosahedronGeometry(1,0),c,[x,h(x,z)+size*.19,z],[size,size*.45,size*.65]);m.rotation.set(R(-.2,.2),R(0,TAU),R(-.15,.15));return m;}
  for(let i=0;i<320;i++){const x=R(-12.2,12.2),z=R(-11.8,12.2),r=lakeR(x,z);if(r<1.01||clearCamp(x,z)||h(x,z)>3.5)continue;const size=r<1.16?R(.06,.2):R(.09,.35);stone(x,z,size,i%3?0x929d9c:0xb4b6a7);}
  // Each fir has exposed trunk, asymmetric twig clusters and broken boughs.
  function fir(x,z,size,index){const tree=group(s.root,[x,h(x,z),z],R(0,TAU));tree.scale.setScalar(size);rod(tree,[0,0,0],[.045,3.5,0],.13,0x6c6c61);
    const crown=group(tree,[0,.12,0],0,true),phase=R(0,TAU);
    for(let k=0;k<9;k++){const y=.65+k*.32,r=(1-k/9)*.9+.09;for(let j=0;j<5;j++){if(rnd()<.1)continue;const a=j*TAU/5+k*.83,rr=r*R(.72,1.1),xx=Math.sin(a)*rr,zz=Math.cos(a)*rr;rod(crown,[0,y+.18,0],[xx,y-.15,zz],.035,0x677368);
      const twig=draw(crown,new THREE.IcosahedronGeometry(1,0),[0x3e625e,0x53766a,0x6e8b78][(j+k+index)%3],[xx*.66,y,zz*.66],[rr*.42,.16,rr*.63]);twig.rotation.y=-a;twig.rotation.x=.1;
      }}
    // Merge each tree's branches by colour, keeping the whole crown animated.
    const batches=new Map();for(const m of [...crown.children]){m.updateMatrix();const g=m.geometry.clone().applyMatrix4(m.matrix);if(!batches.has(m.material))batches.set(m.material,[]);batches.get(m.material).push(g);m.removeFromParent();}
    for(const [material,geos]of batches){const m=new THREE.Mesh(mergeGeometries(geos.map(g=>{let q=g.index?g.toNonIndexed():g;for(const k of Object.keys(q.attributes))if(!['position','normal'].includes(k))q.deleteAttribute(k);return q;}),false),material);m.castShadow=m.receiveShadow=true;crown.add(m);geos.forEach(g=>g.dispose());}
    s.updates.push((t,dt,w)=>{crown.rotation.z=Math.sin(t*.85+phase)*w*.018;crown.rotation.x=Math.sin(t*.64+phase)*w*.01;});}
  const treeSites=[[-11.1,3.6,1.35],[-11.6,1.3,1.16],[-9.7,.3,1.12],[-10.6,-1.3,1.02],[-8.3,-1.7,.9],[-6.7,-3.5,.72],[-10.1,-3.4,.9],[-11.8,-4.5,.82],[-10.9,6.6,1.1],[-4.7,-3.4,.82],[-2.8,-4.1,.78]];
  for(let i=0;i<6000&&treeSites.length<155;i++){
    const x=R(-12,11.8),z=R(-6.5,11.6),size=R(.48,1.18),y=h(x,z);
    const slope=Math.hypot(h(x+.12,z)-h(x-.12,z),h(x,z+.12)-h(x,z-.12))/.24;
    if(y>6.8||slope>1.65||y<lakeY+.15||shoreDistance(x,z)>-1.65||clearCamp(x,z))continue;
    // Leave the entire foreground approach and views between the three camp
    // stations open, including space for the trees' overhanging branches.
    if(z>3.5&&x>-11&&x<-1.8)continue;
    if(x<-8&&z>8)continue;
    if(treeSites.some(p=>Math.hypot(p[0]-x,p[1]-z)<.62+size*.32))continue;
    treeSites.push([x,z,size]);
  }
  treeSites.forEach((q,i)=>fir(...q,i));
  // A pitched canvas tent with an open, warm inner door and taut guy ropes.
  const tent=group(s.root,[-5.9,h(-5.9,5.4)+.025,5.4],.65,true);tent.scale.setScalar(.82);
  const canvas=mat(0xc68959,{side:THREE.DoubleSide}),canvasInner=mat(0x9f6955,{side:THREE.DoubleSide});
  box(tent,[0,.035,0],[2.35,.07,2.85],0x576777,true);
  function triangle(p,pts,c){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts.flat(),3));g.computeVertexNormals();return draw(p,g,c);}
  const tentPanels=[];
  for(const sign of [-1,1]){const pts=[[sign*1.2,.08,-1.4],[sign*1.2,.08,1.4],[0,1.65,-1.4],[sign*1.2,.08,1.4],[0,1.65,1.4],[0,1.65,-1.4]];tentPanels.push(triangle(tent,pts,canvas));}
  triangle(tent,[[-1.2,.08,-1.4],[0,1.65,-1.4],[1.2,.08,-1.4]],canvasInner);
  triangle(tent,[[-1.2,.08,1.41],[-.33,.08,1.41],[0,1.65,1.41]],canvas);
  triangle(tent,[[.33,.08,1.41],[1.2,.08,1.41],[0,1.65,1.41]],canvas);
  const tentGlow=mat(0xb5a17c,{emissive:0xffae55,emissiveIntensity:0,side:THREE.DoubleSide});s.glow.push(tentGlow);
  triangle(tent,[[-.5,.08,.95],[0,1.35,.95],[.5,.08,.95]],tentGlow);
  box(tent,[0,.14,.25],[.55,.12,1.1],0x8e9b83);orb(tent,[.05,.26,-.5],[.26,.12,.23],0xd3c8a4);
  for(const z of [-1.42,1.42]){rod(tent,[-1.2,.08,z],[0,1.67,z],.035,0xe0ccab);rod(tent,[0,1.67,z],[1.2,.08,z],.035,0xe0ccab);for(const sign of [-1,1]){line(tent,[[sign*.95,.42,z],[sign*1.65,.02,z*1.17]],0x696c6f,.8);rod(tent,[sign*1.65,-.01,z*1.17],[sign*1.65,.14,z*1.17],.025,0x70767a);}}
  kit.lamp(s,tent,[0,.65,.7],1.4,0xffbc6f);
  s.updates.push((t,dt,w)=>{for(let i=0;i<tentPanels.length;i++)tentPanels[i].scale.y=1+Math.sin(t*2+i)*.006*w;});
  // Detailed short-wheelbase expedition Jeep, obliquely parked on the flat pad.
  const jeep=group(s.root,[-8.8,h(-8.8,7.5)+.02,7.5],.4);jeep.scale.setScalar(.9);
  const olive=0x879382,dark=0x354556,trim=0x69756d;
  box(jeep,[0,.72,0],[1.54,.48,2.8],olive,true);box(jeep,[0,.36,0],[1.2,.18,2.75],dark);
  box(jeep,[0,1.01,1],[1.43,.32,.86],0x97a08a,true);box(jeep,[0,1.06,-.88],[1.43,.5,.74],olive,true);
  box(jeep,[0,.56,1.57],[1.8,.15,.18],0x697780,true);box(jeep,[0,.58,-1.53],[1.75,.14,.16],0x697780);
  box(jeep,[0,.86,1.445],[1.15,.38,.045],dark);
  for(let i=0;i<7;i++)box(jeep,[-.31+i*.105,.87,1.475],[.047,.26,.03],0xaeb09a);
  for(const side of [-1,1]){
    draw(jeep,new THREE.CylinderGeometry(.15,.15,.045,16),0xd8d4b4,[side*.56,.91,1.48]).rotation.x=Math.PI/2;
    box(jeep,[side*.77,1.08,-.05],[.045,.55,.8],olive,true);box(jeep,[side*.8,1.2,-.08],[.025,.035,.18],dark);
    box(jeep,[side*.86,.91,.95],[.36,.13,.94],olive);box(jeep,[side*.86,.91,-.94],[.36,.13,.94],olive);
    for(const z of [-.94,.94]){const tire=draw(jeep,new THREE.CylinderGeometry(.43,.43,.27,18),0x36404b,[side*.8,.44,z],[1,1,1],true);tire.rotation.z=Math.PI/2;
      const hub=draw(jeep,new THREE.CylinderGeometry(.23,.23,.285,12),0x8e9995,[side*.82,.44,z]);hub.rotation.z=Math.PI/2;
      for(let k=0;k<14;k++){const a=k*TAU/14,m=box(jeep,[side*.8,.44+Math.sin(a)*.425,z+Math.cos(a)*.425],[.29,.065,.13],0x45505a);m.rotation.x=-a;}}
    rod(jeep,[side*.66,1.25,.57],[side*.66,1.98,.39],.055,trim);rod(jeep,[side*.66,1.25,-1.22],[side*.66,1.98,-1.22],.055,trim);
    box(jeep,[side*.71,1.62,.3],[.22,.16,.09],dark);rod(jeep,[side*.71,1.5,.38],[side*.88,1.59,.3],.028,trim);
  }
  const glass=mat(0x89aeb9);box(jeep,[0,1.62,.52],[1.27,.6,.035],glass);rod(jeep,[0,1.32,.55],[0,1.95,.42],.035,trim);
  box(jeep,[0,2,-.39],[1.52,.12,1.96],0x687879,true);
  for(const side of [-1,1])rod(jeep,[side*.68,2.09,-1.25],[side*.68,2.09,.45],.045,0xadb1a1);
  for(const z of [-1.2,-.45,.35])rod(jeep,[-.68,2.09,z],[.68,2.09,z],.045,0xadb1a1);
  box(jeep,[-.25,2.25,-.65],[.62,.26,.82],0xb8a27c,true);box(jeep,[.37,2.26,-.48],[.43,.31,.67],0x7d8870,true);
  for(const x of [-.45,.12])rod(jeep,[x,2.1,-1.2],[x,2.43,-.17],.025,0x4b5560);
  const spare=draw(jeep,new THREE.CylinderGeometry(.4,.4,.22,18),0x35404b,[.1,1.03,-1.58],[1,1,1],true);spare.rotation.x=Math.PI/2;
  draw(jeep,new THREE.CylinderGeometry(.21,.21,.24,12),0x8a9691,[.1,1.03,-1.59]).rotation.x=Math.PI/2;
  box(jeep,[-.56,.95,-1.59],[.27,.57,.21],0xaaa17d,true);box(jeep,[.56,.75,-1.58],[.17,.11,.04],0xa96156);
  // Fire ring, real three-dimensional flames and a hanging kettle.
  const fire=group(s.root,[-4,h(-4,8)+.03,8],0,true);
  for(let i=0;i<11;i++){const a=i*TAU/11;draw(fire,new THREE.IcosahedronGeometry(1,0),i%2?0x879193:0xa7aca2,[Math.cos(a)*.55,.1,Math.sin(a)*.55],[.17,.15,.13]);}
  draw(fire,new THREE.CylinderGeometry(.45,.48,.04,16),0x5c625f,[0,.025,0]);
  for(let i=0;i<4;i++){const a=i*Math.PI/2+.2;rod(fire,[Math.sin(a)*.4,.1,Math.cos(a)*.4],[-Math.sin(a)*.32,.18,-Math.cos(a)*.32],.14,0x725d51);}
  const flameMats=[new THREE.MeshBasicMaterial({color:0xe68649}),new THREE.MeshBasicMaterial({color:0xf7b557}),new THREE.MeshBasicMaterial({color:0xffdda1})];
  const flames=[];for(let i=0;i<7;i++){const flame=draw(fire,new THREE.SphereGeometry(1,8,7),flameMats[i%3],[Math.sin(i*2.4)*.17,.37,Math.cos(i*2.4)*.17],[.12,.35,.11]);flame.castShadow=flame.receiveShadow=false;flames.push(flame);}
  const fireLight=new THREE.PointLight(0xffa34e,1,5.3,2);fireLight.position.set(0,.65,0);fire.add(fireLight);
  for(const side of [-1,1]){rod(fire,[side*.8,0,-.28],[side*.56,1.42,0],.045,0x525e67);rod(fire,[side*.78,0,.34],[side*.56,1.42,0],.045,0x525e67);}
  rod(fire,[-.62,1.43,0],[.62,1.43,0],.04,0x64727b);rod(fire,[0,1.43,0],[0,1.1,0],.025,0x58636c);
  const kettle=group(fire,[0,.92,0],0,true);orb(kettle,[0,0,0],[.25,.21,.22],0x859998,true);draw(kettle,new THREE.CylinderGeometry(.18,.21,.05,16),0xafb9a7,[0,.19,0]);orb(kettle,[0,.24,0],[.045,.045,.045],0x465568);
  rod(kettle,[.17,.01,0],[.35,.16,0],.085,0x9eafa6);rod(kettle,[.35,.16,0],[.39,.23,0],.068,0x9eafa6);
  const handle=draw(kettle,new THREE.TorusGeometry(.23,.022,5,20,Math.PI),0x485868,[0,.12,0]);handle.rotation.z=.08;
  // Steam sprites are soft, low-opacity billows issued from the kettle spout.
  const steamCanvas=document.createElement('canvas');steamCanvas.width=steamCanvas.height=64;const cx=steamCanvas.getContext('2d'),fade=cx.createRadialGradient(32,32,0,32,32,31);fade.addColorStop(0,'rgba(255,255,255,.7)');fade.addColorStop(1,'rgba(255,255,255,0)');cx.fillStyle=fade;cx.fillRect(0,0,64,64);const steamTex=new THREE.CanvasTexture(steamCanvas);
  for(let i=0;i<10;i++){const sm=new THREE.SpriteMaterial({map:steamTex,color:0xe9eee4,transparent:true,opacity:.25,depthWrite:false}),p=new THREE.Sprite(sm);kettle.add(p);s.updates.push((t,dt,w)=>{const a=(t*.28+i/10)%1;p.position.set(.38+a*(.25+w),.25+a*1.4,Math.sin(a*5+i)*.06);p.scale.setScalar(.09+a*.48);sm.opacity=(1-a)*.32;});}
  const embers=new THREE.BufferGeometry(),ep=new Float32Array(32*3);embers.setAttribute('position',new THREE.BufferAttribute(ep,3));const sparks=new THREE.Points(embers,new THREE.PointsMaterial({color:0xffd18a,size:.035,transparent:true,opacity:.85,depthWrite:false}));fire.add(sparks);
  s.updates.push((t,dt,w,n)=>{flames.forEach((fl,i)=>{fl.scale.y=.27+(.5+.5*Math.sin(t*8+i*2.3))*.25;fl.position.x=Math.sin(i*2.4)*.17+Math.sin(t*5+i)*.028;});fireLight.intensity=(.55+n*1.5)*(1+Math.sin(t*11)*.09);kettle.rotation.z=Math.sin(t*.9)*(.01+w*.025);for(let i=0;i<32;i++){const a=(t*.37+i/32)%1;ep[i*3]=Math.sin(i*5)*.2+a*a*w*.7;ep[i*3+1]=.3+a*1.9;ep[i*3+2]=Math.cos(i*3)*.17;}embers.attributes.position.needsUpdate=true;});
  // A few personal objects tell the story while leaving room around the fire.
  function chair(x,z,angle){const c=group(s.root,[x,h(x,z),z],angle);for(const side of [-1,1]){rod(c,[side*.27,.04,-.25],[side*.27,.5,.26],.035);rod(c,[side*.27,.04,.25],[side*.27,.96,-.22],.035);}box(c,[0,.47,0],[.58,.045,.52],0x939c83);const back=box(c,[0,.76,-.22],[.58,.43,.035],0x939c83);back.rotation.x=-.1;}
  chair(-5.35,8.4,1.8);chair(-3.8,9.5,Math.PI);
  const crate=group(s.root,[-6.4,h(-6.4,8.8),8.8],.15);box(crate,[0,.24,0],[.7,.48,.56],0xa99b7a,true);for(const y of [.09,.25,.41])box(crate,[0,y,.29],[.68,.025,.03],0x7b7b69);
  draw(crate,new THREE.CylinderGeometry(.07,.055,.13,12),0xd7dbc8,[.13,.55,0]);draw(crate,new THREE.TorusGeometry(.042,.014,5,12),0xd7dbc8,[.215,.55,0]).rotation.y=Math.PI/2;
  for(let i=0;i<7;i++){const x=-6.9+(i%4)*.18,z=9.3+Math.floor(i/4)*.18,m=draw(s.root,new THREE.CylinderGeometry(.08,.095,.68,7),0x92816b,[x,h(x,z)+.12+Math.floor(i/4)*.15,z]);m.rotation.z=Math.PI/2;}
  // Mist skims only the cold far shore; it is subtle in daylight and strongest at dawn.
  const mist=[];for(let i=0;i<5;i++){const sm=new THREE.SpriteMaterial({map:steamTex,color:0xc2d6db,transparent:true,opacity:0,depthWrite:false}),p=new THREE.Sprite(sm);s.root.add(p);p.position.set(1+i*2,lakeY+.35,6.2);p.scale.set(3.5,.5,1);mist.push(p);s.updates.push(t=>{p.position.x=1+i*2+Math.sin(t*.08+i)*.35;sm.opacity=Math.max(0,1-Math.abs(hour-6.5)/2.5)*.16;});}
  const starGeo=new THREE.BufferGeometry(),stars=[];for(let i=0;i<80;i++)stars.push(R(-16,16),R(17,25),R(-20,-9));starGeo.setAttribute('position',new THREE.Float32BufferAttribute(stars,3));const starMat=new THREE.PointsMaterial({color:0xc8d9e7,size:.035,transparent:true,opacity:0,depthWrite:false});s.root.add(new THREE.Points(starGeo,starMat));
  const entryLight=s.light.bind(s);s.light=n=>{entryLight(n);starMat.opacity=n*.6;};
  kit.batchStatic(s);s.root.userData.alpineCamp={ridge:'fractured rock faces, knife-edge ridges and embedded buttresses',snow:'only summits above 12.5; bare lower peaks and forest',trees:treeSites.length,lake:'small foreground bay below a forested mountain shoulder',tents:1,jeeps:1,kettle:true,style:'four-band cel and blue-violet ink'};
  return s;
}
