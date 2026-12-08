import * as THREE from 'three';
import {celRamp,INK,OUTLINE_SCALE} from './art-direction.js';
import {createTrailNetwork} from './trail-network.js';
import {applyWoodSiding} from './wood-siding.js';

export const whiteHillsPens=Object.freeze([
  {minX:-11.4,maxX:-8.8,minZ:-1.45,maxZ:1.85,count:3},
  {minX:-5.15,maxX:-1.6,minZ:-11.45,maxZ:-5.6,count:6},
  {minX:-10.4,maxX:-6.7,minZ:9.4,maxZ:11.65,count:3}
].map(Object.freeze));

export function createWhiteHillsFlock(agents,random,clear){
  for(const a of agents)Object.assign(a,{goal:null,wait:random()*3,moving:false,gait:0});
  const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  return {agents,tick(dt){
    for(let remaining=Math.max(0,Math.min(dt,.5));remaining>1e-8;){
      const step=Math.min(remaining,1/60);remaining-=step;
      for(const a of agents){
        a.moving=false;
        if(!a.goal){
          a.wait-=step;if(a.wait>0)continue;
          for(let i=0;i<40;i++){
            const x=THREE.MathUtils.lerp(a.pen.minX+a.radius,a.pen.maxX-a.radius,random());
            const z=THREE.MathUtils.lerp(a.pen.minZ+a.radius,a.pen.maxZ-a.radius,random());
            if(Math.hypot(x-a.x,z-a.z)>.25&&clear(x,z,a.radius,a.pen,agents,a)){a.goal={x,z};break;}
          }
          if(!a.goal){a.wait=.5;continue;}
        }
        const dx=a.goal.x-a.x,dz=a.goal.z-a.z,d=Math.hypot(dx,dz),turn=delta(Math.atan2(-dz,dx),a.angle);
        a.angle+=THREE.MathUtils.clamp(turn,-step*1.8,step*1.8);
        if(Math.abs(turn)>.12)continue;
        const travel=Math.min(d,a.speed*step),x=a.x+Math.cos(a.angle)*travel,z=a.z-Math.sin(a.angle)*travel;
        if(!clear(x,z,a.radius,a.pen,agents,a)){a.goal=null;a.wait=.5+random();continue;}
        a.x=x;a.z=z;a.gait+=travel/a.scale*5;a.moving=travel>1e-6;
        if(d<.025){a.goal=null;a.wait=1+random()*4;}
      }
    }
  }};
}

// A separate graphic treatment: broad cel values, warm plaster, violet ink,
// intentionally irregular silhouettes and selective drawn marks.
export function createWhiteHills(kit){
  const grassMaterial=kit.grassMaterial;
  const s=kit.entry(),V=(x,y,z)=>new THREE.Vector3(x,y,z),TAU=Math.PI*2;
  let seed=43091;
  const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296),R=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
  const ramp=celRamp;
  const ink=new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide}),inkLine=new THREE.LineBasicMaterial({color:INK,transparent:true,opacity:.58});
  const mats=new Map(),cube=new THREE.BoxGeometry(1,1,1),ball=new THREE.SphereGeometry(1,12,8);
  function mat(color,options={}){
    const key=color+JSON.stringify(options);if(mats.has(key))return mats.get(key);
    const m=new THREE.MeshToonMaterial({color,gradientMap:ramp,...options});
    mats.set(key,m);return m;
  }
  function group(parent,pos=[0,0,0],angle=0){const g=new THREE.Group();g.position.set(...pos);g.rotation.y=angle;parent.add(g);return g;}
  function draw(parent,g,color,pos=[0,0,0],scale=[1,1,1],outline=true){
    const o=new THREE.Mesh(g,typeof color==='number'?mat(color):color);o.position.set(...pos);o.scale.set(...scale);o.castShadow=o.receiveShadow=true;parent.add(o);
    if(outline){const shell=new THREE.Mesh(g,ink);shell.scale.setScalar(OUTLINE_SCALE);o.add(shell);
      const dims=g.type==='BoxGeometry'?[g.parameters.width*scale[0],g.parameters.height*scale[1],g.parameters.depth*scale[2]]:[];
      if(dims.filter(d=>d>.35).length>=2){const edges=new THREE.LineSegments(new THREE.EdgesGeometry(g,32),inkLine);edges.userData.comicEdges=true;o.add(edges);}
    }
    return o;
  }
  const box=(p,pos,scale,c,outline=true)=>draw(p,cube,c,pos,scale,outline);
  const orb=(p,pos,scale,c,outline=false)=>draw(p,ball,c,pos,scale,outline);
  function line(parent,points,color=0x494357,opacity=1){const g=new THREE.BufferGeometry().setFromPoints(points.map(p=>V(...p)));const l=new THREE.Line(g,color===0x494357&&opacity===1?inkLine:new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity}));parent.add(l);return l;}
  function beam(parent,a,b,width,color=0x7c6a57){const from=V(...a),to=V(...b),o=box(parent,from.clone().add(to).multiplyScalar(.5).toArray(),[width,from.distanceTo(to),width],color);o.quaternion.setFromUnitVectors(V(0,1,0),to.sub(from).normalize());return o;}
  const sites=[
    {x:-7.5,z:-7.1,w:2.65,d:2.5,h:2.85,a:.18,type:'bell',roof:0xb96e58},
    {x:.1,z:-8.8,w:2.05,d:2.35,h:3.1,a:-.27,type:'tall',roof:0x627e8e},
    {x:7.3,z:-6.2,w:3.25,d:2.5,h:1.8,a:.34,type:'orchard',roof:0xc88664},
    {x:-6.5,z:-.35,w:3.05,d:2.7,h:2.15,a:-.3,type:'shepherd',roof:0xac6256},
    {x:7.8,z:1.8,w:2.45,d:2.65,h:2.3,a:-.37,type:'garden',roof:0x667f89},
    {x:-8.2,z:7.6,w:2.6,d:2.35,h:1.85,a:.15,type:'baker',roof:0xbc7358},
    {x:-.9,z:5.9,w:2.35,d:2.4,h:2.55,a:.39,type:'balcony',roof:0xb97668},
    {x:6.1,z:9.2,w:2.9,d:2.4,h:1.8,a:Math.PI-.24,type:'river',roof:0x718c83}
  ];
  const creekX=z=>3.15+Math.sin(z*.33)*.92;
  const waterY=z=>.18+.021*(12.5-z);
  const raw=(x,z)=>.65+4.25*Math.exp(-((x+6.6)**2/32+(z+6.3)**2/43))+3.4*Math.exp(-((x-7.8)**2/25+(z+4.5)**2/40))+1.7*Math.exp(-((x+7)**2/26+(z-6.2)**2/29))+.14*Math.sin(x*.4+z*.3);
  const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b);
  const ground=(x,z)=>THREE.MathUtils.lerp(waterY(z)-.17,raw(x,z),smooth(.5,1.8,Math.abs(x-creekX(z))));
  for(const p of sites)p.y=ground(p.x,p.z);
  function local(p,x,z){const c=Math.cos(p.a),q=Math.sin(p.a);return [p.x+x*c+z*q,p.z-x*q+z*c];}
  const footprint=(p,x,z,pad=0)=>{const dx=x-p.x,dz=z-p.z,c=Math.cos(p.a),q=Math.sin(p.a);return Math.max(Math.abs(dx*c-dz*q)-p.w/2-pad,Math.abs(dx*q+dz*c)-p.d/2-pad);};
  const h=(x,z)=>{let y=ground(x,z);for(const p of sites){const k=1-smooth(0,.75,footprint(p,x,z,.16));y=THREE.MathUtils.lerp(y,p.y,k);}return y;};
  kit.terrain(s,h,[0x779568,0xb0bd79],[0x68794c,0xb7a47d,0xd2bc96,0x96816c],{layersFollowRelief:true,cutawayShadow:false,segments:128});
  s.root.traverse(o=>{if(o.isMesh&&o.material.isMeshToonMaterial)o.material=mat(o.material.color.getHex(),{vertexColors:o.material.vertexColors,side:o.material.side});});
  for(const edge of [t=>[-12.5+t*25,12.5],t=>[12.5,-12.5+t*25],t=>[-12.5+t*25,-12.5],t=>[-12.5,-12.5+t*25]])line(s.root,Array.from({length:101},(_,i)=>{const [x,z]=edge(i/100);return [x,h(x,z)+.025,z];}));

  const routes=[
    {w:1.05,p:[[-3.5,12.5],[-3.6,9.5],[-3,6.2],[-3.4,3.2],[-3.2,0],[-3.6,-3.4],[-5.3,-5.5],[-6.8,-6]]},
    {w:.8,p:[[-3.5,-3.4],[-.8,-3.6],[2.4,-2],[4.9,-2.1],[6.3,-4.8]]},
    {w:.72,p:[[-.8,-3.6],[-1.1,-6.1],[-.2,-7.4]]},
    {w:.8,p:[[-3,7.2],[.2,8],[3.5,7.2],[5.3,6.3],[7.7,5],[8.2,3.2]]}
  ];
  const mainSamples=routes.flatMap(r=>new THREE.CatmullRomCurve3(r.p.map(([x,z])=>V(x,0,z))).getPoints(160));
  const allRoutes=routes.map(r=>({points:r.p,width:r.w}));
  for(const p of sites){const [x,z]=local(p,-p.w*.2,p.d/2+.2),q=mainSamples.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b);allRoutes.push({points:[[x,z],[(x+q.x)/2,(z+q.z)/2],[q.x,q.z]],width:.58});}
  const trails=createTrailNetwork(allRoutes,{blend:1.05}),trailMesh=trails.surface(h);
  draw(s.root,trailMesh.geometry,mat(0xd5bd91,{side:THREE.DoubleSide}),[0,0,0],[1,1,1],false).castShadow=false;
  const trailEdges=new THREE.LineSegments(trailMesh.edges,new THREE.LineBasicMaterial({color:0x8a826e,transparent:true,opacity:.3}));s.root.add(trailEdges);
  const nearRoad=(x,z,pad=0)=>trails.contains(x,z,pad);
  const bridgeFootprint=(x,z)=>[-2,7.3].some(bz=>Math.abs(z-bz)<.66&&Math.abs(x-creekX(bz))<2.2);
  kit.grass(s,h,(x,z)=>!sites.some(p=>footprint(p,x,z,.25)<0)&&!nearRoad(x,z,.1)&&Math.abs(x-creekX(z))>1.0&&!bridgeFootprint(x,z),23000,0x9bac77,.34);
  if(grassMaterial){
    const localGrass=grassMaterial.clone();localGrass.gradientMap=ramp;
    localGrass.onBeforeCompile=grassMaterial.onBeforeCompile;
    localGrass.customProgramCacheKey=()=> 'white-hills-wind-v1';
    s.root.traverse(o=>{if(o.isInstancedMesh&&o.material===grassMaterial)o.material=localGrass;});
  }

  const windowMat=mat(0x526f79,{emissive:0xf2b66b,emissiveIntensity:0});s.glow.push(windowMat);
  function aperture(parent,x,y,z,w=.55,hh=.7,shutters=true){
    box(parent,[x,y,z],[w+.14,hh+.14,.065],0x686c70);box(parent,[x,y,z+.045],[w,hh,.045],windowMat,false);
    for(const xx of [-w/2,0,w/2])box(parent,[x+xx,y,z+.085],[.035,hh+.03,.04],0xd1d3bf,false);
    box(parent,[x,y-.02,z+.086],[w,.035,.045],0xd1d3bf,false);
    if(shutters)for(const side of [-1,1]){const shutter=group(parent,[x+side*(w/2+.16),y,z+.08],side*.18);box(shutter,[0,0,0],[.22,hh+.12,.055],0x7a9c9a);for(let k=0;k<4;k++)line(shutter,[[-.08,-hh*.35+k*hh*.22,.03],[.08,-hh*.35+k*hh*.22,.03]],0x526e78);}
    box(parent,[x,y-hh/2-.1,z+.04],[w+.31,.09,.23],0xe4dec9);
  }
  function irregularBox(w,hh,d){const g=new THREE.BoxGeometry(w,hh,d);const a=g.attributes.position;for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i);a.setXYZ(i,x+.035*Math.sin(y*1.8+z),y+.028*Math.sin(x*2+z),z+.035*Math.sin(y*2.3-x));}g.computeVertexNormals();return g;}
  function roof(parent,w,d,y,rise,color,hip=false,wallMaterial=null){
    const ex=w/2+.25,ez=d/2+.26,ridge=hip?Math.max(.25,ex-.9):ex;
    const surfaces=hip?[
      [[-ex,y,ez],[ex,y,ez],[-ridge,y+rise,0],[ridge,y+rise,0]],
      [[ex,y,-ez],[-ex,y,-ez],[ridge,y+rise,0],[-ridge,y+rise,0]],
      [[ex,y,ez],[ex,y,-ez],[ridge,y+rise,0],[ridge,y+rise,0]],
      [[-ex,y,-ez],[-ex,y,ez],[-ridge,y+rise,0],[-ridge,y+rise,0]]
    ]:[
      [[-ex,y,ez],[ex,y,ez],[-ex,y+rise+.05,0],[ex,y+rise-.04,0]],
      [[ex,y,-ez],[-ex,y,-ez],[ex,y+rise-.04,0],[-ex,y+rise+.05,0]]
    ];
    surfaces.forEach(([a,b,c,d],index)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([...a,...b,...c,...b,...d,...c],3));g.computeVertexNormals();draw(parent,g,mat(color,{side:THREE.DoubleSide}),[0,0,0],[1,1,1],false);line(parent,[a,b,d,c,a]);
      if(index<2){for(let row=1;row<5;row++){const k=row/5,left=V(...a).lerp(V(...c),k),right=V(...b).lerp(V(...d),k);left.y+=.015;right.y+=.015;const from=left.clone().lerp(right,.12+(row%2)*.15),to=left.clone().lerp(right,.56+(row%3)*.13);line(parent,[from.toArray(),to.toArray()],0x654d57,.55);}}
    });
    if(!hip)for(const sign of [-1,1]){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([sign*w/2,y,-d/2,sign*w/2,y,d/2,sign*w/2,y+rise,0],3));g.computeVertexNormals();draw(parent,g,wallMaterial||mat(0xf0eddf,{side:THREE.DoubleSide}),[0,0,0],[1,1,1],false);}
    return y+rise;
  }
  const homes=new Map();
  for(const p of sites){
    const home=group(s.root,[p.x,p.y+.05,p.z],p.a);homes.set(p.type,home);
    box(home,[0,.12,0],[p.w+.12,.3,p.d+.12],0xb1b2a1);
    const siding=applyWoodSiding(mat(pick([0xf1f0e7,0xe9ece2,0xf0e8db,0xe9eddf])).clone(),{boardHeight:.17,originY:p.y+.2});
    draw(home,irregularBox(p.w,p.h,p.d),siding,[0,p.h/2+.15,0]).name='white-hills-horizontal-siding';
    const rise=p.type==='tall'?1.6:p.type==='orchard'?.85:1.1;
    const gable=applyWoodSiding(new THREE.MeshToonMaterial({color:siding.color,gradientMap:ramp,side:THREE.DoubleSide}),{boardHeight:.17,originY:p.y+.2});
    roof(home,p.w,p.d,p.h+.15,rise,p.roof,['orchard','river'].includes(p.type),gable);
    const doorX=-p.w*.23;
    box(home,[doorX,.78,p.d/2+.04],[.61,1.38,.09],pick([0x638795,0x778e80,0x8d7866]));
    for(const dx of [-.2,.02,.22])line(home,[[doorX+dx,.13,p.d/2+.092],[doorX+dx,1.4,p.d/2+.092]],0x4f5963,.8);
    orb(home,[doorX+.2,.75,p.d/2+.12],[.035,.035,.025],0xd2b66f);
    box(home,[doorX,.07,p.d/2+.27],[.9,.14,.52],0xcec7b0);
    aperture(home,p.w*.23,1.33,p.d/2+.06,.57,.68);
    if(p.h>2.4)aperture(home,-.25,p.h-.36,p.d/2+.065,.58,.63,false);
    for(const sign of [-1,1]){const side=group(home,[sign*(p.w/2+.05),0,0],sign*Math.PI/2);aperture(side,.1,1.2,0,.48,.62,p.type!=='tall');}
    const rear=group(home,[0,0,-p.d/2-.06],Math.PI);aperture(rear,.25,1.25,0,.5,.65,false);
    // Seams live on the wall shader; no floating plaster patches or strips
    // can cross the glazing, door leaves or the hand-drawn irregular corners.
    const cy=p.h+.15+rise*.6;
    box(home,[-p.w*.28,cy+.4,-.34],[.37,.95,.44],0xe4e0cf);box(home,[-p.w*.28,cy+.9,-.34],[.5,.13,.55],0x8c7c78);
    kit.smoke(s,home,[-p.w*.28,cy+1,-.34],4);
    if(p.type==='bell'){
      const b=group(home,[-p.w*.18,p.h+rise-.1,0]);box(b,[0,.4,0],[.82,.8,.68],siding);
      box(b,[0,.4,.35],[.37,.55,.035],0x494c60,false);draw(b,new THREE.ConeGeometry(.26,.37,12),0xb3a06d,[0,.35,.39]);roof(b,1,.84,.86,.6,0xb56f59,false,gable);
      beam(b,[0,1.45,0],[0,2.2,0],.035,0x58556b);line(b,[[-.35,2,0],[.35,2,0]]);
    }
    if(['shepherd','garden'].includes(p.type)){
      const wing=group(home,[p.w/2-.15,0,-.65],Math.PI/2);box(wing,[0,.7,0],[2,1.4,1.15],siding);roof(wing,2,1.15,1.4,.65,p.roof,false,gable);aperture(wing,.3,.8,.62,.4,.5,false);
    }
    if(p.type==='balcony'){
      box(home,[0,1.85,p.d/2+.35],[1.9,.12,.85],0x9c8d72);
      for(let k=0;k<8;k++)beam(home,[-.85+k*.24,1.9,p.d/2+.7],[-.85+k*.24,2.44,p.d/2+.7],.035,0x737f80);
      beam(home,[-.92,2.45,p.d/2+.7],[.92,2.45,p.d/2+.7],.055,0x737f80);
    }
    if(p.type==='orchard'){
      const turret=group(home,[p.w/2-.15,0,-p.d*.27]);
      draw(turret,new THREE.CylinderGeometry(.57,.65,2.9,18),0xecebdc,[0,1.45,0]);draw(turret,new THREE.ConeGeometry(.8,1.02,18),0x718e88,[0,3.35,0]);aperture(turret,0,1.7,.62,.35,.57,false);
    }
    if(p.type==='baker'){
      const canopy=group(home,[.15,1.75,p.d/2+.42]);
      for(let k=0;k<6;k++){const o=box(canopy,[-.75+k*.3,0,0],[.3,.05,.85],k%2?0xe4dec6:0x7faaa2,false);o.rotation.x=.2;}
      box(home,[.15,.55,p.d/2+.38],[1.65,.7,.55],0x97856b);
      for(let k=0;k<7;k++)orb(home,[-.5+k*.2,.98,p.d/2+.4],[.14,.075,.08],0xc6a16e);
    }
    const lamp=box(home,[doorX-.47,1.5,p.d/2+.12],[.15,.26,.15],windowMat);box(home,[doorX-.47,1.66,p.d/2+.12],[.23,.07,.23],0x535f6c);
    if(['baker','bell','river','garden'].includes(p.type))kit.lamp(s,home,[doorX-.47,1.5,p.d/2+.4],3.8);
  }

  // Crooked trunks and asymmetrical crowns; their large shapes stay legible.
  function tree(x,z,size,type='oak'){
    const g=group(s.root,[x,h(x,z),z]);g.userData.dynamic=true;g.scale.setScalar(size);
    const crown=group(g,[0,2.3,0]),phase=R(0,TAU),wood=0x827969;
    beam(g,[0,0,0],[-.12,2.4,.1],.26,wood);
    const colors=type==='apple'?[0x668966,0x86a673,0xa1b67e]:type==='olive'?[0x6e8e84,0x8da89b,0xa3b5a0]:[0x6a8a75,0x81a083,0x9eb691];
    for(let i=0;i<8;i++){const a=i*2.4,rr=.5+R(0,.6),xx=Math.cos(a)*rr,zz=Math.sin(a)*rr,yy=R(-.15,.75);beam(g,[-.08,1.5,.04],[xx,2.5+yy,zz],.09,wood);
      const geo=new THREE.SphereGeometry(1,18,12),p=geo.attributes.position;
      for(let j=0;j<p.count;j++){const x=p.getX(j),y=p.getY(j),z=p.getZ(j),f=1+.065*Math.sin(x*7+y*3)*Math.sin(z*6-y*4);p.setXYZ(j,x*f,y*f,z*f);}geo.computeVertexNormals();
      const o=draw(crown,geo,pick(colors),[xx,yy,zz],[R(.85,1.25),R(.65,.98),R(.8,1.2)],i%3===0);o.rotation.set(R(-.4,.4),R(0,TAU),R(-.25,.25));}
    for(let k=0;k<6;k++){const x=R(-1.3,1.3),y=R(-.1,.75);line(crown,[[x-.1,y,.95],[x,y+.06,.99],[x+.12,y+.03,.97]],0x52696c,.55);}
    line(g,[[.1,.2,.14],[.04,1,.17],[.12,1.45,.15]],0x55586a);
    if(type==='apple')for(let i=0;i<16;i++){const a=R(0,TAU);orb(crown,[Math.cos(a)*R(.9,1.4),R(-.3,.5),Math.sin(a)*R(.9,1.3)],[.085,.09,.085],pick([0xc79065,0xc5af70]));}
    s.updates.push((t,dt,w)=>{crown.rotation.z=Math.sin(t*.9+phase)*w*.025;crown.rotation.x=Math.sin(t*.7+phase)*w*.014;});
  }
  const roundTrees=[[-10.3,-4.8,1.18,'oak'],[9.6,-8.8,.94,'apple'],[-9,3.1,1.08,'olive'],[10.3,5.4,1.07,'oak'],[-5.8,10.2,.78,'apple'],[-.9,1.8,.87,'olive'],[.4,-10.9,.66,'apple']];
  const cypressTrees=[[-10.9,-8.5,.86],[-4.4,-8.4,.72],[-1.6,-7.4,.6],[5.6,-9.2,.83],[10.8,-2.8,.75],[-10.8,9.5,.72]];
  roundTrees.forEach(args=>tree(...args));
  for(const [x,z,sz]of cypressTrees){
    const g=group(s.root,[x,h(x,z),z]);g.userData.dynamic=true;g.scale.setScalar(sz);beam(g,[0,0,0],[0,3,0],.12);
    const profile=[[0,0],[.22,.3],[.48,.9],[.5,1.8],[.34,2.8],[.1,3.7],[0,3.9]].map(p=>new THREE.Vector2(...p));
    const geo=new THREE.LatheGeometry(profile,11);const p=geo.attributes.position;for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)+.11*Math.sin(p.getY(i)*1.5));geo.computeVertexNormals();draw(g,geo,0x658573,[0,.2,0]);
    s.updates.push((t,dt,w)=>g.rotation.z=Math.sin(t*.85+x)*w*.012);
  }
  function fence(points){
    const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>V(x,0,z)),false,'centripetal',0),n=Math.ceil(curve.getLength()/.7);
    let prev;for(let i=0;i<=n;i++){const q=curve.getPoint(i/n);q.y=h(q.x,q.z);beam(s.root,q.toArray(),q.clone().add(V(0,.76,0)).toArray(),.085,0x9d9272);if(prev)for(const y of [.28,.58])beam(s.root,prev.clone().add(V(0,y,0)).toArray(),q.clone().add(V(0,y,0)).toArray(),.055,0xb3a07a);prev=q;}
  }
  // Straight, shared pen boundaries match the collision domain exactly.
  for(const p of whiteHillsPens){
    for(const [a,b]of [
      [[p.minX,p.minZ],[p.maxX,p.minZ]],[[p.maxX,p.minZ],[p.maxX,p.maxZ]],
      [[p.maxX,p.maxZ],[p.minX,p.maxZ]],[[p.minX,p.maxZ],[p.minX,p.minZ]]
    ])fence([a,b]);
  }
  const sheepClear=(x,z,radius,pen,others=[],ignore=null)=>
    x>pen.minX+radius&&x<pen.maxX-radius&&z>pen.minZ+radius&&z<pen.maxZ-radius
    &&sites.every(p=>footprint(p,x,z,radius+.22)>0)
    &&[...roundTrees,...cypressTrees].every(([tx,tz,scale])=>Math.hypot(x-tx,z-tz)>radius+.2*scale)
    &&others.every(a=>a===ignore||Math.hypot(x-a.x,z-a.z)>radius+a.radius+.035);
  const agents=[];
  // Wool is one calm volume plus a few large curls, keeping the silhouette soft.
  for(let i=0;i<12;i++){
    const pen=whiteHillsPens[i<3?0:i<9?1:2],scale=i%4===0?.63:.82,radius=scale*.7+.055;
    let x,z,placed=false,best=-Infinity;
    const penmates=agents.filter(a=>a.pen===pen);
    for(let attempt=0;attempt<900;attempt++){
      const xx=R(pen.minX+radius,pen.maxX-radius),zz=R(pen.minZ+radius,pen.maxZ-radius);
      if(!sheepClear(xx,zz,radius,pen,agents))continue;
      const score=penmates.length?Math.min(...penmates.map(a=>Math.hypot(xx-a.x,zz-a.z))):Math.hypot(xx-(pen.minX+pen.maxX)/2,zz-(pen.minZ+pen.maxZ)/2);
      if(score>best){x=xx;z=zz;best=score;placed=true;}
    }
    if(!placed)throw new Error(`White Hills sheep ${i} has no safe spawn`);
    const sheep=group(s.root);sheep.name='white-hills-sheep';sheep.userData.dynamic=true;sheep.scale.setScalar(scale);sheep.rotation.y=R(0,TAU);
    orb(sheep,[0,.53,0],[.47,.33,.31],0xf2ecd7,true);
    for(let j=0;j<5;j++)orb(sheep,[Math.cos(j*2.4)*.28,.6+Math.sin(j*1.8)*.1,Math.sin(j*2.4)*.18],[.23,.23,.22],j%2?0xe8e4d1:0xf2ecd9);
    const head=group(sheep,[.36,.43,0]);orb(head,[.09,0,0],[.19,.19,.14],0x535568,true);for(const sign of [-1,1])orb(head,[.06,.07,sign*.16],[.12,.055,.055],0x535568);
    orb(head,[.19,.07,.105],[.026,.026,.015],0xf2e7cb);
    const legs=[];for(const a of [-1,1])for(const b of [-1,1]){
      const leg=group(sheep,[a*.25,.38,b*.17]);beam(leg,[0,0,0],[a*.01,-.32,b*.01],.07,0x4c5062);legs.push(leg);
    }
    const agent={x,z,scale,radius,pen,angle:sheep.rotation.y,speed:R(.18,.3),root:sheep,head,legs};
    sheep.userData.agent=agent;agents.push(agent);
  }
  const flock=createWhiteHillsFlock(agents,rnd,sheepClear);
  s.updates.push((t,dt=1/60)=>{
    flock.tick(dt);
    for(const [i,a]of agents.entries()){
      a.root.position.set(a.x,h(a.x,a.z)+.04,a.z);a.root.rotation.y=a.angle;
      a.head.rotation.z=-.24+Math.sin(t*1.7+i)*.15;
      a.legs.forEach((leg,j)=>{leg.rotation.z=a.moving?Math.sin(a.gait+(j===0||j===3?0:Math.PI))*.25:0;});
    }
  });
  s.root.userData.whiteHillsFlock={agents,clear:sheepClear,height:h};
  function garden(x,z,a){
    const g=group(s.root,[x,h(x,z)+.04,z],a);
    box(g,[0,.025,0],[2,.09,1.6],0x95856a,false);
    for(const z of [-.82,.82])box(g,[0,.11,z],[2.12,.16,.07],0xb6a381);
    for(const x of [-1.04,1.04])box(g,[x,.11,0],[.07,.16,1.65],0xb6a381);
    for(let row=0;row<3;row++)for(let col=0;col<6;col++){
      const plant=group(g,[-.84+col*.33,.12,-.55+row*.54]);plant.userData.dynamic=true;
      for(let k=0;k<4;k++){const leaf=orb(plant,[Math.sin(k*1.57)*.055,.08,Math.cos(k*1.57)*.055],[.075,.14,.065],row===1?0x92a674:0x6f9483);leaf.rotation.z=Math.sin(k*1.57)*.5;}
      s.updates.push((t,dt,w)=>plant.rotation.z=Math.sin(t*1.4+col+row)*w*.07);
    }
  }
  garden(9.35,-.65,-.15);garden(4.8,10.8,.22);garden(-10.2,6,.12);
  // Hay, stacked firewood and a little covered handcart beside the sheep house.
  for(const [x,z]of [[-10.2,-2.4],[-9.25,-2.5]])draw(s.root,new THREE.CylinderGeometry(.42,.42,.72,12),0xc8b678,[x,h(x,z)+.42,z],[1,1,1],true).rotation.z=Math.PI/2;
  const cart=group(s.root,[-5.5,h(-5.5,2.3),2.3],-.25);box(cart,[0,.36,0],[.7,.14,1.1],0xa28a6e);for(const xx of [-.46,.46]){const wheel=draw(cart,new THREE.TorusGeometry(.28,.045,5,16),0x656575,[xx,.28,.12]);wheel.rotation.y=Math.PI/2;}for(const xx of [-.23,.23])beam(cart,[xx,.32,-.1],[xx,.55,-1.15],.05,0xa28a6e);
  for(let k=0;k<6;k++)orb(cart,[R(-.2,.2),.56,R(-.3,.4)],[.15,.13,.14],0xc9b980);

  // A continuous stream surface fits the excavated valley; moving strokes show flow.
  const waterPos=[];for(let i=0;i<160;i++){const z=-12.5+i*25/160,nz=z+25/160,x=creekX(z),nx=creekX(nz),y=waterY(z),ny=waterY(nz);waterPos.push(x-.51,y,z,x+.51,y,z,nx-.51,ny,nz,x+.51,y,z,nx+.51,ny,nz,nx-.51,ny,nz);}
  const waterGeo=new THREE.BufferGeometry();waterGeo.setAttribute('position',new THREE.Float32BufferAttribute(waterPos,3));waterGeo.computeVertexNormals();draw(s.root,waterGeo,mat(0x87b9b6,{side:THREE.DoubleSide}),[0,0,0],[1,1,1],false).castShadow=false;
  const flow=[];for(let i=0;i<35;i++){const l=line(s.root,[[0,0,0],[.05,0,.21]],0xd9e8df,.7);flow.push(l);}s.updates.push(t=>flow.forEach((l,i)=>{const z=((t*.6+i*.71)%24.8)-12.4;l.position.set(creekX(z)+Math.sin(i*4.1)*.31,waterY(z)+.025,z);}));
  for(const bz of [-2,7.3]){
    const bx=creekX(bz),half=2.05,start=h(bx-half,bz)+.04,end=h(bx+half,bz)+.04;
    const bridge=group(s.root,[bx,0,bz]);bridge.name='white-hills-footbridge';
    const deck=x=>{const t=(x+half)/(2*half);return THREE.MathUtils.lerp(start,end,t)+.1*Math.sin(t*Math.PI);};
    bridge.userData.deck={half,start,end};
    for(let k=0;k<27;k++){
      const x=-half+(k+.5)*2*half/27;
      const plank=box(bridge,[x,deck(x)-.06,0],[2*half/27-.008,.12,.9],k%3?0xb7a185:0xcbb89a);
      plank.name='white-hills-bridge-plank';plank.rotation.z=Math.atan2(deck(x+.01)-deck(x-.01),.02);
    }
    for(const side of [-1,1]){
      let previous;
      for(let i=0;i<=8;i++){
        const x=-half+i*2*half/8,y=deck(x);
        if(i%2===0)beam(bridge,[x,y,side*.51],[x,y+.76,side*.51],.065,0x8e8574);
        if(previous){
          beam(bridge,[previous.x,previous.y+.72,side*.51],[x,y+.72,side*.51],.06,0x8e8574);
          beam(bridge,[previous.x,previous.y-.16,side*.34],[x,y-.16,side*.34],.12,0x8b795f);
        }
        previous={x,y};
      }
    }
    // Both bank seats and four timber piles extend into the actual streambed.
    for(const x of [-half+.13,half-.13]){
      const top=deck(x)-.12,bottom=Math.min(h(bx+x,bz-.53),h(bx+x,bz+.53),top)-.22;
      const seat=box(bridge,[x,(top+bottom)/2,0],[.5,top-bottom,1.1],0xb5b19b);seat.name='white-hills-bridge-bank-seat';
    }
    for(const x of [-.85,.85])for(const z of [-.34,.34]){
      const bottom=h(bx+x,bz+z)-.18,top=deck(x)-.16;
      const pile=beam(bridge,[x,bottom,z],[x,top,z],.12,0x8b795f);pile.name='white-hills-bridge-pile';
    }
  }
  const wellX=-5.25,wellZ=4.25;
  const well=group(s.root,[wellX,h(wellX,wellZ),wellZ]);draw(well,new THREE.CylinderGeometry(.47,.53,.55,12,1,true),0xc6c6af,[0,.3,0]);draw(well,new THREE.TorusGeometry(.47,.09,6,20),0xd9d3bc,[0,.6,0]).rotation.x=Math.PI/2;
  for(const x of [-.62,.62])beam(well,[x,0,0],[x,1.75,0],.09,0x8c7f68);roof(well,1.4,1.1,1.7,.45,0x7d9090);beam(well,[0,1.4,0],[0,.4,0],.018,0x65636b);
  const laundry=group(s.root);laundry.userData.dynamic=true;
  const pa=V(4.9,h(4.9,-8.3)+1.45,-8.3),pb=V(7.5,h(7.5,-9.3)+1.45,-9.3);for(const p of [pa,pb])beam(laundry,[p.x,p.y-1.45,p.z],p.toArray(),.05,0x8a8272);line(laundry,[pa.toArray(),pb.toArray()]);
  for(let i=0;i<5;i++){const p=pa.clone().lerp(pb,(i+1)/6),cloth=group(laundry,p.toArray());box(cloth,[0,-.24,0],[.33,.48,.018],pick([0xdedfd3,0x9fbbc0,0xc8a59b]),false);s.updates.push((t,dt,w)=>cloth.rotation.x=Math.sin(t*1.5+i)*w*.22);}
  // Sparse graphic grasses, flowers and stones, instead of an even scatter.
  for(let i=0;i<190;i++){
    const x=R(-12,12),z=R(-12,12);if(nearRoad(x,z,.2)||sites.some(p=>footprint(p,x,z,.3)<0)||Math.abs(x-creekX(z))<.95||bridgeFootprint(x,z))continue;
    const y=h(x,z);if(i%4===0){const rock=draw(s.root,new THREE.IcosahedronGeometry(1,0),0xa5ae94,[x,y+.1,z],[.26,.18,.22]);rock.rotation.y=R(0,TAU);}
    else {line(s.root,[[x-.09,y+.08,z],[x-.12,y+.26,z],[x,y+.12,z],[x+.05,y+.31,z],[x+.09,y+.08,z]],0x687c63,.65);if(i%3===0)orb(s.root,[x,y+.29,z],[.045,.04,.045],pick([0xf0dfba,0xd3ad9e,0xe8d5a2]));}
  }
  // Retain drawn edges when the fixed opaque meshes are merged for rendering.
  s.root.updateMatrixWorld(true);const fixedEdges=[];
  s.root.traverse(o=>{if(!o.userData.comicEdges)return;for(let p=o.parent;p&&p!==s.root;p=p.parent)if(p.userData.dynamic)return;fixedEdges.push(o);});
  if(fixedEdges.length){const positions=[];for(const o of fixedEdges){const a=o.geometry.attributes.position;for(let i=0;i<a.count;i++){const q=V(a.getX(i),a.getY(i),a.getZ(i)).applyMatrix4(o.matrixWorld);positions.push(...q);}o.removeFromParent();}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));s.root.add(new THREE.LineSegments(g,inkLine));}
  kit.batchStatic(s);s.root.userData.whiteHills={houses:sites.length,sheep:12,style:'four-band cel with blue-violet ink',terrain:'rounded hills and stream valley'};
  return s;
}
