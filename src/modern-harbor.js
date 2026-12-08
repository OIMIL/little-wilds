import * as THREE from 'three';
import {celRamp,INK,OUTLINE_SCALE} from './art-direction.js';
import {harbor,containerManifest,portRoadWidth,roadLength,truckPose,createHarborTraffic} from './harbor-layout.js';

export function createModernHarbor(kit){
  const s=kit.entry(),TAU=Math.PI*2,V=(...p)=>new THREE.Vector3(...p),qY=harbor.quayY;
  const mats=new Map(),cube=new THREE.BoxGeometry(1,1,1),ball=new THREE.SphereGeometry(1,10,7);
  const ink=new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide});
  const colors=[0xba7764,0x7199ae,0x83a28a,0xd1bf91,0x7c969d,0xd4d9c8];
  let seed=60091;const rnd=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296),R=(a,b)=>a+(b-a)*rnd();
  function mat(c,options={}){const key=c+JSON.stringify(options);if(!mats.has(key))mats.set(key,new THREE.MeshToonMaterial({color:c,gradientMap:celRamp,...options}));return mats.get(key);}
  function group(parent,pos=[0,0,0],angle=0,dynamic=false){const g=new THREE.Group();g.position.set(...pos);g.rotation.y=angle;g.userData.dynamic=dynamic;parent.add(g);return g;}
  function draw(p,g,c,pos=[0,0,0],size=[1,1,1],outline=false){const o=new THREE.Mesh(g,typeof c==='number'?mat(c):c);o.position.set(...pos);o.scale.set(...size);o.castShadow=o.receiveShadow=true;p.add(o);if(outline){const shell=new THREE.Mesh(g,ink);shell.scale.setScalar(OUTLINE_SCALE);o.add(shell);}return o;}
  const box=(p,pos,size,c,outline=false)=>draw(p,cube,c,pos,size,outline);
  const orb=(p,pos,size,c)=>draw(p,ball,c,pos,size);
  function rod(p,a,b,width,c=0x64747a){const aa=V(...a),bb=V(...b),o=box(p,aa.clone().add(bb).multiplyScalar(.5).toArray(),[width,aa.distanceTo(bb),width],c);o.quaternion.setFromUnitVectors(V(0,1,0),bb.sub(aa).normalize());return o;}
  function stroke(p,points,c=0xc8c6ad,opacity=1){const g=new THREE.BufferGeometry().setFromPoints(points.map(a=>V(...a))),m=new THREE.LineBasicMaterial({color:c,transparent:opacity<1,opacity});const o=new THREE.Line(g,m);p.add(o);return o;}
  function cylinder(p,pos,radius,height,c,segments=12){return draw(p,new THREE.CylinderGeometry(radius,radius,height,segments),c,pos);}
  function glow(c=0xffd399){const m=mat(0xd4d1ad,{emissive:c,emissiveIntensity:0});s.glow.push(m);return m;}
  const windows=mat(0x52717c,{emissive:0xffd6a0,emissiveIntensity:0});s.glow.push(windows);
  // All fixed pieces of a moving vessel are merged in its local coordinates
  // before it is placed in the world; only the whole vessel then rocks.
  const bake=g=>kit.batchStatic({root:g});
  const land=(x,z)=>z<2.78?qY:-1.35;
  kit.terrain(s,land,[0x9cafa5,0xc1c8b3],[0x9caaa1,0xb3b59e,0xc7bda3,0x899b95],{segments:100,layersFollowRelief:true,sideInset:.035,cutawayShadow:false});
  box(s.root,[0,.02,2.68],[25,2.46,.34],0x7f9292);
  box(s.root,[0,qY+.035,2.57],[25,.09,.49],0xc1bca3);
  for(let i=0;i<24;i++){
    stroke(s.root,[[-12.45+i*1.06,-.9,2.86],[-12.45+i*1.06,1.19,2.86]],0x5a7276,.48);
    box(s.root,[-12+i*1.04,qY+.095,2.59],[.62,.018,.15],i%2?0xd6bd72:0x59656a);
  }
  // A deep-water parcel: diffuse cel water and subtle wind-driven wavelets.
  const waterGeo=new THREE.PlaneGeometry(25,9.72,90,52);waterGeo.rotateX(-Math.PI/2);waterGeo.translate(0,harbor.seaY,7.64);
  const waterTime={value:0},waterWind={value:.38},waterMat=mat(0x66969d,{side:THREE.DoubleSide});
  waterMat.onBeforeCompile=shader=>{Object.assign(shader.uniforms,{uPortTime:waterTime,uPortWind:waterWind});shader.vertexShader='uniform float uPortTime;uniform float uPortWind;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.y+=sin(position.x*1.5+position.z*.7+uPortTime)*(.025+uPortWind*.035)+sin(position.z*2.2-uPortTime*.8)*.025;');};
  waterMat.customProgramCacheKey=()=> 'port-diffuse-water-v1';
  const water=draw(s.root,waterGeo,waterMat);water.castShadow=false;water.userData.dynamic=true;
  for(const [p,size]of [[[0,-.72,12.512],[25,1.2,.025]],[[12.512,-.72,7.64],[.025,1.2,9.72]],[[-12.512,-.72,7.64],[.025,1.2,9.72]]])box(s.root,p,size,0x577f8b).castShadow=false;
  const ripples=[];for(let i=0;i<115;i++){const x=R(-12.2,12),z=R(3,12.2),len=R(.14,.7);const l=stroke(s.root,[[x,.005,z],[x+len,.005,z+.025]],0xbbd2ce,.22);ripples.push(l);}
  s.updates.push((t,dt,w)=>{waterTime.value=t;waterWind.value=w;for(let i=0;i<ripples.length;i++)ripples[i].position.z=Math.sin(t*.5+i)*.025;});
  // Continuous round-ended asphalt loop, with an open turning apron at each
  // end. Paint follows the same analytic curve as the vehicles.
  const roadVertices=[],outer=[],inner=[];
  for(let i=0;i<=240;i++){
    const distance=i/240*roadLength,p=truckPose(distance),nx=-p.fz,nz=p.fx,width=portRoadWidth(distance);
    outer.push([p.x+nx*width/2,qY+.035,p.z+nz*width/2]);
    inner.push([p.x-nx*width/2,qY+.035,p.z-nz*width/2]);
    if(i)roadVertices.push(...outer[i-1],...inner[i-1],...outer[i],...outer[i],...inner[i-1],...inner[i]);
  }
  const roadGeo=new THREE.BufferGeometry();roadGeo.setAttribute('position',new THREE.Float32BufferAttribute(roadVertices,3));roadGeo.computeVertexNormals();
  draw(s.root,roadGeo,mat(0x8b9d98,{side:THREE.DoubleSide})).castShadow=false;
  for(const line of [outer,inner])stroke(s.root,line,0xe6dcc0,.6);
  for(let d=0;d<roadLength;d+=1.6){const points=[];for(let j=0;j<5;j++){const p=truckPose(d+j*.13);points.push([p.x,qY+.045,p.z]);}stroke(s.root,points,0xe7dbb8,.75);}
  for(const x of [-4.8,3.8]){
    // Painted circulation arrows, safely flush with the pavement.
    stroke(s.root,[[x-.28,qY+.05,-.38],[x,qY+.05,-.15],[x-.28,qY+.05,.08]],0xe9dfbd,.8);
    stroke(s.root,[[x+.28,qY+.05,-4.18],[x,qY+.05,-3.95],[x+.28,qY+.05,-3.72]],0xe9dfbd,.8);
  }
  for(const z of [-2.2,1.9]){
    // Flush crane rails may be crossed at the turning aprons without a tyre
    // sinking through a raised rail or sleeper.
    box(s.root,[0,qY+.012,z],[24.7,.024,.08],0x54656b);
    for(let x=-12;x<12;x+=.56)box(s.root,[x,qY+.006,z],[.17,.012,.40],0x8a9287);
    for(const x of [-12.1,12.1])box(s.root,[x,qY+.24,z],[.19,.35,.32],0xc4a76c);
  }
  function container(parent,pos,color,{length=1.78,height=.62,depth=.83,reefer=false}={}){
    const g=group(parent,pos),metal=new THREE.Color(color),dark=metal.clone().multiplyScalar(.72).getHex(),light=metal.clone().lerp(new THREE.Color(0xd8d7bf),.22).getHex();
    box(g,[0,0,0],[length,height,depth],color);
    for(const z of [-depth/2-.01,depth/2+.01]){
      for(let i=0;i<12;i++)box(g,[-length/2+.1+i*(length-.2)/11,0,z],[.025,height-.09,.024],i%4?light:dark);
      for(const y of [-height/2+.03,height/2-.03])box(g,[0,y,z],[length,.04,.027],dark);
    }
    for(const x of [-length/2-.012,length/2+.012]){
      box(g,[x,0,0],[.025,height-.06,depth-.06],dark);
      for(const side of [-1,1]){
        box(g,[x+Math.sign(x)*.017,0,side*depth*.235],[.025,height-.1,depth*.43],color);
        box(g,[x+Math.sign(x)*.04,0,side*depth*.18],[.018,height-.08,.018],0xb4b9ac);
      }
    }
    for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])box(g,[x*(length/2-.035),y*(height/2-.025),z*(depth/2-.025)],[.07,.06,.06],0xc5c5ad);
    if(reefer){box(g,[-length/2-.07,0,0],[.13,height*.85,depth*.86],0xc1c8b9);for(let k=0;k<6;k++)box(g,[-length/2-.145,-height*.3+k*.07,0],[.015,.018,depth*.62],0x819594);}
    return g;
  }
  const manifest=containerManifest();
  for(const p of manifest.yard)container(s.root,[p.x,qY+.32+p.level*.65,p.z],colors[p.color],{reefer:p.reefer});
  // Rubber-tyred yard gantry spans a box row, leaving the lane below open.
  const rtg=group(s.root,[-5.5,qY,-8.5]);
  for(const x of [-1.15,1.15])for(const z of [-2.65,2.65]){
    box(rtg,[x,2.8,z],[.20,5.35,.27],0xc2b995);box(rtg,[x,.27,z],[.56,.24,.62],0x6b7a79);
    for(const side of [-1,1]){const wh=cylinder(rtg,[x+side*.25,.25,z],.22,.14,0x3f5059);wh.rotation.z=Math.PI/2;}
  }
  for(const x of [-1.15,1.15])box(rtg,[x,5.5,0],[.32,.38,5.8],0xc2b995);
  box(rtg,[0,5.5,0],[2.8,.27,.48],0x8fa49b);box(rtg,[0,4.5,.7],[1.6,.13,.65],0xc6a76e);
  for(const x of [-.65,.65])rod(rtg,[x,5.4,.7],[x,4.55,.7],.022,0x526772);
  // Port office with flat roof, glazing, roof equipment and outside stair.
  const office=group(s.root,[8.1,qY,-8.4]);
  box(office,[0,.92,0],[4.1,1.84,2.05],0xc4c5b4,true);box(office,[0,1.88,0],[4.32,.13,2.24],0x7f928d,true);
  for(const y of [.57,1.35])for(let i=0;i<7;i++)box(office,[-1.7+i*.55,y,1.035],[.43,.4,.035],windows);
  box(office,[1.95,.66,1.07],[.37,1.26,.055],0x607a7c);box(office,[0,.07,0],[4.28,.14,2.23],0x8d9a95);
  for(const x of [-1.2,.65]){box(office,[x,2.12,-.18],[.7,.36,.6],0xa7b2a6);for(let i=0;i<5;i++)box(office,[x-.26+i*.13,2.31,-.18],[.025,.012,.5],0x667e80);}
  rod(office,[1.5,1.95,-.7],[1.5,3.1,-.7],.035);rod(office,[1.15,2.8,-.7],[1.85,2.8,-.7],.025);
  // Keep both turning aprons clear: the former kiosk and barrier occupied
  // the swept body of a lorry making a U-turn.
  // Tall quay cranes: four legs, rail bogies, bracing, access ladder,
  // twin lattice boom and cables. The third crane is raised out of service.
  const craneData=[];
  for(let index=0;index<3;index++){
    const frame=group(s.root,[harbor.cranes[index],qY,0]),color=[0x839c9c,0xb1b7a3,0x929eab][index];
    for(const side of [-1,1])for(const z of [-2.2,1.9]){
      rod(frame,[side*1.45,.25,z],[side*.95,7.75,z*.75],.27,color);
      box(frame,[side*1.45,.22,z],[.85,.26,.49],0x536870);
      for(const x of [-.25,.25])for(const zz of [-.2,.2]){const wh=cylinder(frame,[side*1.45+x,.15,z+zz],.13,.11,0x3e515c,10);wh.rotation.z=Math.PI/2;}
    }
    for(const z of [-1.75,1.5]){
      box(frame,[0,7.7,z],[2.65,.45,.38],color);
      rod(frame,[-1.4,.8,z*1.18],[1,7.48,z],.075,0x748e93);rod(frame,[1.4,.8,z*1.18],[-1,7.48,z],.075,0x748e93);
    }
    for(const x of [-.96,.96])box(frame,[x,7.8,0],[.30,.43,4.5],color);
    box(frame,[0,7.95,-2.85],[2,.7,1.2],0x637d84);box(frame,[0,8.42,-2.85],[2.15,.16,1.35],color);
    rod(frame,[-.48,7.8,-2.0],[0,10.6,-1.2],.14,color);rod(frame,[.48,7.8,-2.0],[0,10.6,-1.2],.14,color);
    const boom=group(frame,[0,7.9,1.0]);boom.rotation.x=index===2?-.82:0;
    for(const x of [-.4,.4]){
      box(boom,[x,0,2.25],[.13,.18,10.4],color);box(boom,[x,.67,2.25],[.09,.13,10.4],color);
      for(let k=0;k<13;k++)rod(boom,[x,k%2?.67:0,-2.95+k*.8],[x,k%2?0:.67,-2.15+k*.8],.045,0x718991);
    }
    for(let k=0;k<11;k++)box(boom,[0,0,-2.7+k*.95],[.93,.1,.055],0x718991);
    if(index<2){rod(frame,[0,10.6,-1.2],[0,8.55,7.7],.035,0x546b78);rod(frame,[0,10.6,-1.2],[0,8.5,-3.75],.035,0x546b78);}
    const cab=group(frame,[.92,7.05,1.85]);box(cab,[0,0,0],[.73,.8,.77],color,true);box(cab,[0,.08,.4],[.56,.41,.025],windows);box(cab,[.38,.08,0],[.025,.41,.58],windows);
    for(let k=0;k<25;k++)rod(frame,[-1.53,.42+k*.27,-2.1],[-1.22,.42+k*.27,-2.1],.025,0xc0c8b3);
    for(const x of [-1.56,-1.19])rod(frame,[x,.4,-2.1],[x,7.3,-2.1],.032,0x879e99);
    for(const x of [-.65,.65]){rod(frame,[x,8.03,-3.4],[x,8.47,-3.4],.027);rod(frame,[x,8.47,-3.4],[x,8.47,-1.8],.027);}
    const trolley=group(s.root,[harbor.cranes[index],9.3,index?1.5:5.2],0,true);
    box(trolley,[0,0,0],[1.48,.32,.7],0x596f7a);
    const hook=group(trolley,[0,-2.8,0]);box(hook,[0,0,0],[1.88,.13,.89],0xc1a36a,true);
    const ropes=[];for(const x of [-.65,.65])for(const z of [-.29,.29]){const rope=rod(trolley,[x,0,z],[x,-2.8,z],.018,0x526774);rope.userData.hoistCable=true;ropes.push(rope);}
    hook.userData.spreader=true;
    craneData.push({trolley,hook,ropes});
    if(index!==1){trolley.position.z=index===0?6.2:1.4;hook.position.y=index===0?-3.3:-2.5;for(const rope of ropes){rope.scale.y=index===0?3.3:2.5;rope.position.y=(index===0?-3.3:-2.5)/2;}trolley.visible=index!==2;}
  }
  // A layered, tapered 21-unit cargo hull, not a box pretending to be a boat.
  const ship=group(s.root,[0,0,0],0,true);
  const hullPoints=[[-10.15,-1.55],[-9.6,-1.85],[7.8,-1.85],[9.7,-1.2],[10.55,-.4],[10.72,0],[10.55,.4],[9.7,1.2],[7.8,1.85],[-9.6,1.85],[-10.15,1.55]];
  function hullLayer(parent,y,depth,c,scale=1){const shape=new THREE.Shape(hullPoints.map(([x,z])=>new THREE.Vector2(x*scale,z*scale)));const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.08,bevelThickness:.05,bevelSegments:1,steps:1});g.rotateX(-Math.PI/2);draw(parent,g,c,[0,y,0],[1,1,1],true);}
  hullLayer(ship,-.65,.44,0x93645c,.95);hullLayer(ship,-.25,1.07,0x4d6777);hullLayer(ship,.8,.12,0xa7a99a,.995);
  for(const sign of [-1,1]){
    stroke(ship,[[-9.5,.48,sign*1.87],[7.75,.48,sign*1.87],[9.62,.48,sign*1.22]],0xd0c9a5,.75);
    for(let i=0;i<36;i++){const x=-9.4+i*.47;if(x>7.4)break;rod(ship,[x,.91,sign*1.76],[x,1.29,sign*1.76],.018,0xc7c9b4);}
    rod(ship,[-9.5,1.29,sign*1.76],[7.5,1.29,sign*1.76],.018,0xc7c9b4);
  }
  for(const p of manifest.ship)container(ship,[p.x,1.25+p.level*.65,p.z],colors[p.color]);
  const bridge=group(ship,[-8.1,.92,0]);
  box(bridge,[0,1.07,0],[2.6,2.14,2.8],0xc9cbbd,true);box(bridge,[0,2.4,0],[3.1,.72,3.02],0xd5d4c1,true);box(bridge,[0,2.82,0],[3.3,.14,3.18],0x8d9e9b);
  for(const z of [-1.52,1.52])for(let i=0;i<8;i++)box(bridge,[-1.35+i*.38,2.45,z],[.28,.31,.025],windows);
  for(const x of [-1.56,1.56])for(let i=0;i<5;i++)box(bridge,[x,2.45,-1.15+i*.56],[.025,.31,.41],windows);
  for(const z of [-1.42,1.42])for(let i=0;i<4;i++)for(const y of [.5,1.35])box(bridge,[-.9+i*.57,y,z],[.22,.24,.026],windows);
  box(bridge,[-.7,3.35,-.35],[.7,1.05,.8],0x8d6860);box(bridge,[-.7,3.91,-.35],[.83,.12,.9],0x556c77);
  for(const z of [-1.63,1.63]){orb(bridge,[.1,.95,z],[.84,.24,.27],0xc78b64);rod(bridge,[-.65,1.43,z],[.7,1.43,z],.04);}
  rod(bridge,[.7,2.9,.5],[.7,4.4,.5],.04);rod(bridge,[.15,4,.5],[1.25,4,.5],.035);
  const radar=group(bridge,[.7,4.25,.5],0,true);box(radar,[0,.12,0],[.85,.09,.16],0xc8cbbb);
  for(const x of [-9.5,8.8]){cylinder(ship,[x,1.09,0],.15,.25,0x647c85);rod(ship,[x-.28,1.23,0],[x+.28,1.23,0],.065);}
  const navRed=glow(0xe7a092),navGreen=glow(0xa2d0ba);orb(ship,[8.7,1.35,-1.2],[.06,.06,.06],navRed);orb(ship,[8.7,1.35,1.2],[.06,.06,.06],navGreen);
  bake(ship);ship.position.z=harbor.shipZ;
  kit.lamp(s,ship,[-8.1,3.6,0],3.2,0xffd5a2);kit.smoke(s,bridge,[-.7,4.02,-.35],3);
  s.updates.push((t,dt,w)=>{ship.position.y=Math.sin(t*.55)*(.008+w*.015);ship.rotation.x=Math.sin(t*.48)*.0025*w;radar.rotation.y=t*.7;});
  // Shore furniture gives the large vessel a believable berth and scale.
  for(const x of [-10.5,-8,-4,0,4,8,10.5]){
    const bollard=group(s.root,[x,qY,2.37]);cylinder(bollard,[0,.17,0],.10,.35,0x626d6b);rod(bollard,[-.2,.30,0],[.2,.30,0],.08,0xb3a473);
    box(s.root,[x,.2,2.94],[.65,.88,.23],0x435864);for(let j=0;j<3;j++)box(s.root,[x-.21+j*.21,.2,3.065],[.055,.8,.035],0x637578);
  }
  for(const [x,to]of [[-9.7,-9],[-6.3,-7.2],[6.5,8.3],[10.5,9.1]])stroke(s.root,[[x,qY+.27,2.42],[(x+to)/2,.73,2.92],[to,1.12,3.48]],0xb5af8e,.9);
  for(const x of [-11.5,10.8]){
    for(let j=0;j<8;j++)rod(s.root,[x-.16,-.7+j*.22,2.91],[x+.16,-.7+j*.22,2.91],.024,0xc2bca2);
    for(const side of [-1,1])rod(s.root,[x+side*.19,-.75,2.91],[x+side*.19,qY+.1,2.91],.025,0xc2bca2);
  }
  function truck(){
    const g=new THREE.Group();g.userData.dynamic=true;
    box(g,[0,.47,0],[2.7,.15,.68],0x526773);box(g,[.98,.86,0],[.68,.77,.72],0xc3bdaa,true);box(g,[1.34,1,0],[.025,.31,.6],0x536f7c);
    for(const z of [-.37,.37]){box(g,[1.05,1,z],[.36,.31,.023],0x536f7c);rod(g,[1.1,1.12,z],[1.32,1.12,z*1.22],.022);}
    box(g,[1.36,.54,0],[.11,.12,.8],0x82938c);for(const z of [-.24,.24])box(g,[1.42,.65,z],[.03,.09,.11],0xd1d1aa);
    box(g,[-.36,.55,0],[1.98,.13,.81],0xa5a893);
    const wheels=[];
    for(const x of [-.98,-.47,1])for(const z of [-.39,.39]){
      const axle=group(g,[x,.28,z],0,true),wheel=cylinder(axle,[0,0,0],.25,.14,0x3f505a);wheel.rotation.x=Math.PI/2;
      const hub=cylinder(axle,[0,0,Math.sign(z)*.078],.105,.025,0x98a59b);hub.rotation.x=Math.PI/2;
      wheels.push({axle,steer:x>0});
    }
    g.userData.wheels=wheels;
    bake(g);return g;
  }
  const traffic=createHarborTraffic(),trucks=[truck(),truck(),truck()];
  for(const [id,g]of trucks.entries()){g.name=`port-truck-${id}`;g.scale.setScalar(id?.82:1);s.root.add(g);}
  const carrier=trucks[0];
  const cargo=container(s.root,[0,0,0],colors[0]);bake(cargo);cargo.userData.dynamic=true;
  const loader=craneData[1];
  s.updates.push((t,dt)=>{
    const flow=traffic.step(dt),state=flow.loading;
    for(const v of flow.vehicles){
      const g=trucks[v.id];g.position.set(v.x,qY,v.z);g.rotation.y=-Math.atan2(v.fz,v.fx);
      for(const w of g.userData.wheels)w.axle.rotation.y=w.steer?-Math.atan(1.6*v.curvature):0;
    }
    loader.trolley.position.set(harbor.loaderX,9.3,state.trolleyZ);loader.hook.position.y=state.hookY-9.3;
    const length=9.3-state.hookY;for(const rope of loader.ropes){rope.scale.y=length;rope.position.y=-length/2;}
    if(state.onTruck){const local=V(-.36,.925,0).applyEuler(carrier.rotation).add(carrier.position);cargo.position.copy(local);cargo.rotation.y=carrier.rotation.y;}
    else{cargo.position.set(harbor.loaderX,state.attached?state.hookY-.4:2.57,state.attached?state.trolleyZ:harbor.shipZ);cargo.rotation.y=0;}
    cargo.visible=flow.cargoVisible;
  });
  // Tug: lower and far smaller than the cargo ship, with fenders and wake.
  const tug=group(s.root,[0,0,0],0,true);const tugShape=new THREE.Shape([[-1.15,-.43],[.7,-.43],[1.2,-.2],[1.3,0],[1.2,.2],[.7,.43],[-1.15,.43]].map(p=>new THREE.Vector2(...p)));
  const tg=new THREE.ExtrudeGeometry(tugShape,{depth:.45,bevelEnabled:true,bevelSize:.07,bevelThickness:.04,bevelSegments:1});tg.rotateX(-Math.PI/2);draw(tug,tg,0x536b76,[0,-.24,0]);
  box(tug,[-.3,.6,0],[.87,.8,.67],0xc5c5ae,true);box(tug,[-.3,1.05,0],[1.03,.13,.85],0xb38565);box(tug,[.15,.72,0],[.025,.3,.56],windows);
  for(const z of [-.36,.36])box(tug,[-.3,.72,z],[.55,.3,.022],windows);
  for(let i=0;i<8;i++){const x=-.95+i*.27;for(const z of [-.46,.46]){const tire=draw(tug,new THREE.TorusGeometry(.095,.04,5,10),0x394f5c,[x,.12,z]);tire.rotation.y=Math.PI/2;}}
  rod(tug,[-.5,1.12,0],[-.5,1.7,0],.025);bake(tug);
  const wake=group(s.root,[0,0,0],0,true);
  for(const side of [-1,1])stroke(wake,[[-1.0,0,side*.20],[-1.5,0,side*.31],[-2.1,0,side*.42]],0xc4d9d3,.30);
  s.updates.push(t=>{const a=t*.06,x=1.5+Math.cos(a)*5,z=10.5+Math.sin(a)*.55;tug.position.set(x,-.07+Math.sin(t*1.1)*.027,z);tug.rotation.y=-Math.atan2(Math.cos(a)*.55,-Math.sin(a)*5);wake.position.set(x,-.025,z);wake.rotation.y=tug.rotation.y;});
  // Tiny port workers, service items and safety furniture, not oversized props.
  for(const [x,z]of [[-10.6,1.15],[-4.2,1.1],[3.7,1.0],[9.2,-5.35]]){
    const p=group(s.root,[x,qY,z]);box(p,[0,.27,0],[.13,.25,.09],0xc7a36a);orb(p,[0,.46,0],[.065,.075,.062],0xc0ad8d);draw(p,new THREE.SphereGeometry(.076,8,5,0,TAU,0,Math.PI/2),0xe0ce94,[0,.5,0]);for(const side of [-1,1])rod(p,[side*.04,.16,0],[side*.045,.02,.025],.035,0x526b78);
  }
  for(const [x,z]of [[-11.5,-5.6],[4.2,-5.4],[11.8,-8.1]]){
    box(s.root,[x,qY+.2,z],[.38,.4,.32],0xb27664);box(s.root,[x,qY+.43,z],[.42,.06,.35],0x83958b);
    for(let i=0;i<3;i++)box(s.root,[x+.48,qY+.045+i*.065,z],[.65,.045,.53],0xaa9a78);
  }
  // Selective light pools, emissive fixtures and cabin lights support all hours.
  const lens=glow();
  for(const [x,z]of [[-11.2,-5.0],[2.7,-5.1],[11.5,1.35],[-10.6,1.5]]){
    const pole=group(s.root,[x,qY,z]);rod(pole,[0,0,0],[0,5.1,0],.065,0x758b8d);rod(pole,[-.55,5.03,0],[.55,5.03,0],.065);
    for(const side of [-1,1])box(pole,[side*.48,5.02,0],[.46,.09,.25],lens);
    const light=new THREE.SpotLight(0xffd5a1,0,16,.85,.95,1.5);light.position.set(0,4.9,0);light.target.position.set(0,0,1.4);light.userData.power=13;pole.add(light,light.target);s.lamps.push(light);
  }
  // Use a restrained harbour mist only around dawn.
  let hour=17.5;s.setTime=v=>hour=v;
  const fogPixels=new Uint8Array(32*32*4);
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){const i=(y*32+x)*4,r=((x-15.5)/15.5)**2+((y-15.5)/15.5)**2;fogPixels.set([255,255,255,Math.round(Math.max(0,Math.exp(-r*4)-.018)*255)],i);}
  const fogTexture=new THREE.DataTexture(fogPixels,32,32,THREE.RGBAFormat);fogTexture.needsUpdate=true;
  for(let i=0;i<3;i++){
    const fogMat=new THREE.SpriteMaterial({map:fogTexture,color:0xc2d2ce,transparent:true,opacity:0,depthWrite:false}),fog=new THREE.Sprite(fogMat);s.root.add(fog);fog.scale.set(9,.7,1);
    s.updates.push(t=>{fog.position.set(-8+i*8+Math.sin(t*.05+i)*.6,.3,9.3+i*.45);fogMat.opacity=Math.max(0,1-Math.abs(hour-6.5)/2.1)*.15;});
  }
  kit.batchStatic(s);
  s.root.userData.modernHarbor={yardContainers:manifest.yard.length,shipContainers:manifest.ship.length+1,shoreCranes:3,yardCranes:1,cargoShips:1,tugs:1,trucks:3,loadingCycle:72};
  s.tick(0,.38,.24);
  return s;
}
