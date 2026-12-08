import * as THREE from 'three';
import {coastEdge,cliffTop,shoreX,strata,layerY,rockFront,coastGround,sampleWave} from './coast-shape.js';
import {coastCottages,coastTower,createCoastPaths} from './coast-layout.js';
import {celRamp} from './art-direction.js';
import {createTrailNetwork} from './trail-network.js';

export function createChalkCoast(kit){
  const {mesh,box,sphere,beam,sun}=kit;
  const s=kit.entry(),TAU=Math.PI*2,V=(x,y,z)=>new THREE.Vector3(x,y,z);
  let seed=773419;const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296),R=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
  const ramp=celRamp;
  const mats=new Map();function toon(color,opts={}){const k=color+JSON.stringify(opts);if(!mats.has(k))mats.set(k,new THREE.MeshToonMaterial({color,gradientMap:ramp,...opts}));return mats.get(k);}
  const dayUniform={value:1},entryLight=s.light.bind(s);s.light=night=>{entryLight(night);dayUniform.value=1-night;};
  const chalkMat=toon(0xffffff,{vertexColors:true,side:THREE.DoubleSide});
  chalkMat.userData.chalkFill=true;
  const ink=new THREE.LineBasicMaterial({color:0x687483,transparent:true,opacity:.46});
  function line(parent,points,color=ink){const g=new THREE.BufferGeometry().setFromPoints(points.map(p=>V(...p)));const l=new THREE.Line(g,typeof color==='number'?new THREE.LineBasicMaterial({color}):color);parent.add(l);return l;}
  function group(parent,pos=[0,0,0],angle=0){const g=new THREE.Group();g.position.set(...pos);g.rotation.y=angle;parent.add(g);return g;}
  const b=(p,pos,scale,c,outline=false)=>mesh(box,typeof c==='number'?toon(c):c,p,pos,scale,outline);
  function rod(p,a,b,w,c=0x7b847a){return beam(p,a,b,w,c,false);}
  const sites=coastCottages.map(p=>({...p})),tx=coastTower.x,tz=coastTower.z,towerScaleY=coastTower.scaleY,towerY=cliffTop(tx,tz);
  for(const p of sites)p.y=cliffTop(p.x,p.z);
  const ground=(x,z)=>{let y=coastGround(x,z);for(const p of sites){const k=1-THREE.MathUtils.smoothstep(Math.max(Math.abs(x-p.x)-1.05,Math.abs(z-p.z)-.85),0,.65);y=THREE.MathUtils.lerp(y,p.y,k);}return THREE.MathUtils.lerp(y,towerY,1-THREE.MathUtils.smoothstep(Math.hypot(x-tx,z-tz),1.0,1.6));};
  kit.terrain(s,ground,[0x8ca96c,0xb8c384],[0x899372,0xd3d2bf,0xc0c7bc,0x92a69d],{layersFollowRelief:true,sideInset:.035,cutawayShadow:false,segments:150});
  // The exposed wall is nine continuous chalk beds with real ledges between
  // them. Its z sampling is shared so strata meet without detached decorations.
  const rockColors=[0xaebdb6,0xc6d0c6,0xe1e2d4,0xbac8c2,0xeae9da,0xd7ded4,0xe9e9df,0xd5ded5,0xf0eee2];
  const steps=210;
  for(let layer=0;layer<strata.length-1;layer++){
    const vertices=[],colors=[],low=new THREE.Color(rockColors[layer]),high=low.clone().multiplyScalar(1.025);
    for(let j=0;j<steps;j++){
      const z=-12.5+j*25/steps,nz=-12.5+(j+1)*25/steps;
      const point=(zz,k)=>[rockFront(zz,layer,k),layerY(zz,layer+k),zz];
      const a=point(z,0),b=point(nz,0),c=point(z,1),d=point(nz,1);
      vertices.push(...a,...c,...b,...b,...c,...d);
      for(let k=0;k<6;k++){const shade=low.clone().lerp(high,.3+.3*Math.sin(z*.67+layer));colors.push(shade.r,shade.g,shade.b);}
      // Flat to sloping shelves connect differing offsets of adjacent beds.
      if(layer<strata.length-2){const e=[rockFront(z,layer+1,0),layerY(z,layer+1),z],f=[rockFront(nz,layer+1,0),layerY(nz,layer+1),nz];vertices.push(...c,...e,...d,...d,...e,...f);for(let k=0;k<6;k++)colors.push(low.r*.94,low.g*.96,low.b*.98);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
    const face=mesh(g,chalkMat,s.root);face.castShadow=true;face.receiveShadow=true;
    // Fine bedding marks stay horizontal and are selectively broken by erosion.
    if(layer>0)for(let part=0;part<4;part++){
      const start=-12.1+part*6.2+R(0,.5),length=R(3.3,5.6),a=[];
      for(let j=0;j<35;j++){const z=Math.min(12.45,start+length*j/34);a.push([rockFront(z,layer,0)+.015,layerY(z,layer)+.025,z]);}line(s.root,a);
    }
  }
  // Close both parcel-edge cross-sections with the same chalk beds. Without
  // these end caps the protruding ledges reveal a dark vertical slit when the
  // diorama is rotated toward either side.
  for(const z of [-12.5,12.5]){
    // A real, outward-facing solid cap. The old planes sat inside the parcel
    // wall and disappeared behind it from the side. Extend back into the land
    // and below sea level, closing the whole rock/terrain/water junction.
    const inner=coastEdge(z)-1.1,depth=.09;
    for(let layer=-1;layer<strata.length-1;layer++){
      const lo=layer<0?-1.25:layerY(z,layer),hi=layer<0?layerY(z,0):layerY(z,layer+1);
      const bx=layer<0?shoreX(z)+.05:rockFront(z,layer,0),tx=layer<0?rockFront(z,0,0):rockFront(z,layer,1);
      const outline=new THREE.Shape();outline.moveTo(inner,lo);outline.lineTo(bx,lo);outline.lineTo(tx,hi);outline.lineTo(inner,hi);outline.closePath();
      const g=new THREE.ExtrudeGeometry(outline,{depth,bevelEnabled:false,steps:1});
      const end=mesh(g,toon(rockColors[Math.max(0,layer)],{side:THREE.DoubleSide}),s.root,[0,0,z>0?z-depth:z]);end.name='chalk-side-endcap';end.castShadow=false;end.receiveShadow=false;
    }
  }
  const cap=[];for(let j=0;j<steps;j++){
    const z=-12.5+j*25/steps,nz=z+25/steps;
    const a=[coastEdge(z)-.32,ground(coastEdge(z)-.32,z)+.015,z],b=[coastEdge(nz)-.32,ground(coastEdge(nz)-.32,nz)+.015,nz];
    const c=[rockFront(z,8,1),layerY(z,9)+.015,z],d=[rockFront(nz,8,1),layerY(nz,9)+.015,nz];cap.push(...a,...b,...c,...c,...b,...d);
  }const capG=new THREE.BufferGeometry();capG.setAttribute('position',new THREE.Float32BufferAttribute(cap,3));capG.computeVertexNormals();mesh(capG,toon(0xa5b581,{side:THREE.DoubleSide}),s.root).castShadow=false;
  // Irregular vertical fissures are incised along the same rock surface.
  for(let i=0;i<26;i++){
    const zz=-12.2+i*.95+R(-.2,.2),top=Math.floor(R(3,9)),bottom=Math.max(0,top-Math.floor(R(2,5))),a=[];
    for(let k=bottom;k<=top;k++){const z=Math.min(12.45,zz+.05*Math.sin(k*2+i));a.push([rockFront(z,Math.min(8,k),.3)+.02,layerY(z,k)+.12,z]);}
    line(s.root,a,new THREE.LineBasicMaterial({color:0x7f9395,transparent:true,opacity:.42}));
  }
  // Thin grassy overhang and a few coastal paths establish the smaller scale.
  const paths=createCoastPaths();
  const trails=createTrailNetwork(paths,{blend:.9});
  mesh(trails.surface(ground).geometry,toon(0xd6c49d,{side:THREE.DoubleSide}),s.root).castShadow=false;
  kit.grass(s,ground,(x,z)=>x<coastEdge(z)-.35&&Math.hypot(x-tx,z-tz)>1.1&&!sites.some(p=>Math.abs(x-p.x)<1.35&&Math.abs(z-p.z)<1.15)&&!trails.contains(x,z,.08),48000,0x9eaf79,.34);
  // A shorter lighthouse stands on a level grassy pad beside the main trail;
  // a separate short approach ends at its doorstep, outside the tower footprint.
  const tower=group(s.root,[tx,ground(tx,tz),tz]);
  tower.scale.y=towerScaleY;
  mesh(new THREE.CylinderGeometry(.83,1.02,.3,28),toon(0xc7cbb8),tower,[0,.15,0],[1,1,1],true);
  mesh(new THREE.CylinderGeometry(.52,.83,9.7,32),toon(0xf0eee0),tower,[0,5.05,0],[1,1,1],true);
  for(const y of [3.05,6.55])mesh(new THREE.CylinderGeometry(.83-y*.032,.85-y*.032,.33,32),toon(0xbb745e),tower,[0,y,0]);
  for(let i=0;i<4;i++){
    const y=1.8+i*2.05,a=.22+i*.92,r=.81-y*.028,w=group(tower,[Math.sin(a)*r,y,Math.cos(a)*r],a);
    b(w,[0,0,0],[.26,.48,.07],0x89998f);b(w,[0,0,.045],[.16,.35,.04],0x476c7d);b(w,[0,-.29,.03],[.35,.07,.16],0xcccbb5);
  }
  b(tower,[0,.82,.82],[.41,1.24,.09],0x627e7a,true);b(tower,[0,.1,1.0],[.75,.16,.64],0xc1c4b1);
  mesh(new THREE.CylinderGeometry(.91,.84,.19,32),toon(0x788b86),tower,[0,9.97,0],[1,1,1],true);
  for(let i=0;i<20;i++){const a=i*TAU/20;rod(tower,[Math.sin(a)*.85,10,Math.cos(a)*.85],[Math.sin(a)*.85,10.59,Math.cos(a)*.85],.026,0x6b7e7c);}
  for(const y of [10.29,10.59])mesh(new THREE.TorusGeometry(.85,.023,4,44),toon(0x657b79),tower,[0,y,0]).rotation.x=Math.PI/2;
  const glass=new THREE.MeshPhongMaterial({color:0x91b8bc,transparent:true,opacity:.4,shininess:85,depthWrite:false});
  mesh(new THREE.CylinderGeometry(.56,.56,1.04,16),glass,tower,[0,10.63,0]).castShadow=false;
  for(let i=0;i<8;i++){const a=i*TAU/8;rod(tower,[Math.sin(a)*.58,10.12,Math.cos(a)*.58],[Math.sin(a)*.58,11.15,Math.cos(a)*.58],.035,0x647f7d);}
  mesh(new THREE.ConeGeometry(.85,.85,24),toon(0xb26e5a),tower,[0,11.51,0],[1,1,1],true);
  rod(tower,[0,11.92,0],[0,12.65,0],.025,0x647c78);rod(tower,[-.3,12.36,0],[.3,12.36,0],.02,0x647c78);
  const lensMat=toon(0xe8dbb1,{emissive:0xffd398,emissiveIntensity:0});s.glow.push(lensMat);
  mesh(new THREE.SphereGeometry(.3,16,10),lensMat,tower,[0,10.65,0],[1,1,1]);kit.lamp(s,tower,[0,10.65,0],9,0xffd292);
  const beacon=group(tower,[0,10.65,0]);beacon.userData.dynamic=true;
  const rayMat=new THREE.MeshBasicMaterial({color:0xffdda0,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
  const ray=mesh(new THREE.ConeGeometry(1.7,19,28,1,true),rayMat,beacon,[9.5,0,0]);ray.rotation.z=Math.PI/2;ray.castShadow=ray.receiveShadow=false;
  const spot=new THREE.SpotLight(0xffdea2,0,37,.17,.65,1);beacon.add(spot,spot.target);spot.target.position.set(18,-2,0);
  s.updates.push((t,dt,w,n)=>{beacon.rotation.y=t*.25;rayMat.opacity=n*.055;spot.intensity=n*32;});

  const warm=toon(0x67858b,{emissive:0xf6bf7b,emissiveIntensity:0});s.glow.push(warm);
  function cottage(p,index){
    const g=group(s.root,[p.x,p.y+.04,p.z],p.angle);g.scale.setScalar(.6);
    b(g,[0,1.02,0],[3.0,2,2.5],0xe2e5d7,true);b(g,[0,.16,0],[3.16,.32,2.64],0xaab7a6);
    for(const sign of [-1,1]){const plate=b(g,[0,2.42,sign*.69],[3.45,.11,1.69],index===1?0x718c8a:0xb27b63,true);plate.rotation.x=sign*.55;}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute([-1.5,2,-1.25,-1.5,2,1.25,-1.5,2.88,0,1.5,2,1.25,1.5,2,-1.25,1.5,2.88,0],3));geo.computeVertexNormals();mesh(geo,toon(0xe1e4d6,{side:THREE.DoubleSide}),g);
    b(g,[-.65,.7,1.31],[.65,1.35,.1],0x6f8983,true);
    b(g,[-.65,.05,1.5],[.86,.12,.5],0xc4c8b4);
    for(const [x,y,z,angle]of [[.65,1.15,1.31,0],[1.54,1.15,0,Math.PI/2],[-1.54,1.15,0,-Math.PI/2]]){const win=group(g,[x,y,z],angle);b(win,[0,0,0],[.67,.78,.07],0x9aa99a);b(win,[0,0,.055],[.51,.61,.04],warm);b(win,[0,0,.085],[.035,.61,.035],0xd0d2bb);b(win,[0,0,.085],[.51,.035,.035],0xd0d2bb);}
    b(g,[-.7,2.9,-.3],[.42,1.05,.48],0xccd0ba);b(g,[-.7,3.44,-.3],[.56,.12,.6],0xa1a89b);kit.smoke(s,g,[-.7,3.5,-.3],4);
    if(index===0)kit.lamp(s,g,[-.5,1.2,1.6],3.5);
    return g;
  }
  sites.forEach(cottage);
  // Small signal hut, garden plots, a weather mast and a sheltered picnic spot.
  const weather=group(s.root,[-10.5,ground(-10.5,-2.7),-2.7]);
  b(weather,[0,.55,0],[.8,1.1,.7],0xe3e5d8,true);b(weather,[0,1.15,0],[.98,.12,.87],0x7d918c);
  for(let i=0;i<5;i++)b(weather,[0,.3+i*.13,.38],[.7,.045,.06],0xb3bcb1);
  rod(weather,[1,0,0],[1,3.1,0],.04,0x7a8b83);const anemometer=group(weather,[1,2.9,0]);anemometer.userData.dynamic=true;
  for(let i=0;i<3;i++){const a=i*TAU/3;rod(anemometer,[0,0,0],[Math.cos(a)*.33,0,Math.sin(a)*.33],.018);mesh(new THREE.SphereGeometry(.075,8,6,0,Math.PI),toon(0x607d80),anemometer,[Math.cos(a)*.33,0,Math.sin(a)*.33]);}
  s.updates.push((t,dt,w)=>anemometer.rotation.y=t*(.3+w*3));
  for(const [x,z]of [[-10.8,9.2],[-10.8,10.4]]){
    const g=group(s.root,[x,ground(x,z),z],.12);b(g,[0,.025,0],[1.4,.06,.75],0x897b61);for(let j=0;j<10;j++)mesh(sphere,toon(j%2?0x9aaf7a:0x7e9e75),g,[-.57+(j%5)*.28,.12,(Math.floor(j/5)-.5)*.37],[.11,.11,.1]);
  }
  const lookoutZ=3,lookoutX=coastEdge(lookoutZ)-.9,deck=group(s.root,[lookoutX,ground(lookoutX,lookoutZ)+.07,lookoutZ]);
  for(let j=0;j<10;j++)b(deck,[-.65+j*.14,0,0],[.13,.1,1.35],0xb8aa8c);
  for(const z of [-.7,.7]){for(const x of [-.7,.7])rod(deck,[x,0,z],[x,.7,z],.045,0x87968b);rod(deck,[-.7,.68,z],[.7,.68,z],.04,0x87968b);}
  const bench=group(s.root,[-5.1,ground(-5.1,4.7),4.7],-.2);b(bench,[0,.35,0],[1.08,.09,.37],0x9c9275);for(const x of [-.4,.4])b(bench,[x,.17,0],[.07,.34,.32],0x7b877c);b(bench,[0,.63,-.16],[1.08,.29,.07],0x9c9275);
  for(const [x,z]of [[-11.6,-9.5],[-10.9,-10.4],[-11.4,5],[-6.2,9.8]]){
    const g=group(s.root,[x,ground(x,z),z]);g.userData.dynamic=true;rod(g,[0,0,0],[.08,1.4,0],.13,0x8e8b70);
    for(let i=0;i<6;i++)mesh(new THREE.IcosahedronGeometry(1,1),toon(pick([0x789879,0x8da57d,0xa2b28a])),g,[Math.sin(i*2.4)*.45,1.4+R(-.12,.4),Math.cos(i*2.4)*.35],[R(.5,.8),R(.35,.5),R(.4,.6)]);
    s.updates.push((t,dt,w)=>g.rotation.z=Math.sin(t*.8+x)*w*.02);
  }
  // Angular sea stacks are continuous polygonal columns with chalk bedding.
  const stacks=[];
  for(const [x,z,height,radius]of [[4.3,-8.4,2.8,.61],[5.15,-5.6,1.5,.49],[5.9,6.6,2.4,.6],[8.7,9.4,.7,.42]]){
    const sides=7,base=R(0,TAU),radii=Array.from({length:sides},()=>R(.8,1.15)),profile=[1.12,.9,1.02,.73,.64];
    for(let layer=0;layer<4;layer++){
      const a=[],lo=-.2+height*layer/4,hi=-.2+height*(layer+1)/4,bot=profile[layer],top=profile[layer+1];
      for(let i=0;i<sides;i++){const j=(i+1)%sides,point=(k,y,r)=>{const q=(y+.2)/height;return [x+q*.16+Math.cos(base+k*TAU/sides)*r*radius*radii[k],y+(layer===3&&y===hi?.11*Math.sin(k*2.1):0),z-q*.07+Math.sin(base+k*TAU/sides)*r*radius*radii[k]];};const p=point(i,lo,bot),q=point(j,lo,bot),r=point(i,hi,top),u=point(j,hi,top);a.push(...p,...r,...q,...q,...r,...u);if(layer===3)a.push(x+.16,hi+.1,z-.07,...u,...r);}
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(a,3));geo.computeVertexNormals();mesh(geo,toon([0x8daba7,0xc0d0c8,0xd9dfd4,0xe5e6d9][layer],{side:THREE.DoubleSide}),s.root);
    }
    stacks.push({x,z,radius});
  }
  // Wave geometry uses the same analytic height and normal as all foam.
  const nx=88,nz=160,positions=[],normals=[],colors=[],indices=[],baseColors=[];
  const near=new THREE.Color(0x87bcb7),deep=new THREE.Color(0x4b8d9f);
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const z=-12.5+j*25/nz,u=i/nx,x=THREE.MathUtils.lerp(shoreX(z),12.5,u),c=near.clone().lerp(deep,Math.min(1,u*1.3));positions.push(x,.08,z);normals.push(0,1,0);colors.push(c.r,c.g,c.b);baseColors.push(c.r,c.g,c.b);
    if(j<nz&&i<nx){const k=j*(nx+1)+i;indices.push(k,k+nx+1,k+1,k+1,k+nx+1,k+nx+2);}
  }
  const seaGeo=new THREE.BufferGeometry();seaGeo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));seaGeo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));seaGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));seaGeo.setIndex(indices);
  // Diffuse-only water keeps the wave normals readable at every camera angle
  // without a reflected sun stripe when viewed from above.
  const seaMat=toon(0xffffff,{vertexColors:true,side:THREE.DoubleSide});
  const sea=mesh(seaGeo,seaMat,s.root);sea.name='chalk-live-sea';sea.castShadow=false;sea.userData.dynamic=true;sea.frustumCulled=false;
  const pp=seaGeo.attributes.position,nn=seaGeo.attributes.normal,cc=seaGeo.attributes.color;
  s.updates.push((t,dt,w)=>{for(let i=0;i<pp.count;i++){const x=pp.getX(i),z=pp.getZ(i),wave=sampleWave(x,z,t,w),len=Math.hypot(wave.dx,1,wave.dz),crest=Math.max(0,wave.height-.22)*.22;pp.setY(i,wave.height);nn.setXYZ(i,-wave.dx/len,1/len,-wave.dz/len);cc.setXYZ(i,baseColors[i*3]+crest,baseColors[i*3+1]+crest,baseColors[i*3+2]+crest);}pp.needsUpdate=nn.needsUpdate=cc.needsUpdate=true;});
  // Water's cut faces continue to the sea bed at the square parcel's edges.
  for(const side of ['front','back','right']){
    const a=[];for(let i=0;i<100;i++){const k=i/100,q=(i+1)/100,z0=side==='front'?12.5:-12.5;
      const point=u=>side==='right'?[12.5,-12.5+u*25]:[THREE.MathUtils.lerp(shoreX(z0),12.5,u),z0];
      const [x,z]=point(k),[xx,zz]=point(q);a.push(x,.08,z,xx,.08,zz,x,-1.24,z,xx,.08,zz,xx,-1.24,zz,x,-1.24,z);
    }const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(a,3));g.computeVertexNormals();const wall=mesh(g,toon(0x5d97a1,{transparent:true,opacity:.8,side:THREE.DoubleSide}),s.root);wall.castShadow=false;wall.userData.dynamic=true;
    const pos=g.attributes.position;s.updates.push((t,dt,w)=>{for(let i=0;i<pos.count;i++)if(pos.getY(i)>-1)pos.setY(i,sampleWave(pos.getX(i),pos.getZ(i),t,w).height);pos.needsUpdate=true;});
  }
  // Broken, widening crest ribbons travel toward the cliff and dissolve into
  // backwash. They follow the deformed surface instead of sliding on a plane.
  for(let band=0;band<4;band++){
    const a=new Float32Array(150*6*3),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(a,3));
    const material=new THREE.MeshBasicMaterial({color:0xe7f0e7,transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide});
    const ribbon=mesh(g,material,s.root);ribbon.name='chalk-live-crest';ribbon.castShadow=ribbon.receiveShadow=false;ribbon.userData.dynamic=true;ribbon.frustumCulled=false;
    s.updates.push((t,dt,w)=>{const phase=(t*(.14+w*.07)+band/4)%1,d=(1-phase)*9+.06,width=.035+.19*Math.exp(-d*.65);let n=0;
      for(let j=0;j<150;j++){
        const z=-12.4+j*24.8/150,nz=z+24.8/150;if(Math.sin(z*1.7+band*2.2)+.4*Math.sin(z*4.1)<-.35)continue;
        const p=(zz,side)=>{const x=shoreX(zz)+d+.17*Math.sin(zz*.8+band)+side*width;return [x,sampleWave(x,zz,t,w).height+.027,zz];};
        const p0=p(z,-1),p1=p(nz,-1),p2=p(z,1),p3=p(nz,1);if(p0[0]>12.4||p1[0]>12.4)continue;
        for(const q of [p0,p1,p2,p2,p1,p3]){a[n++]=q[0];a[n++]=q[1];a[n++]=q[2];}
      }g.setDrawRange(0,n/3);g.attributes.position.needsUpdate=true;material.opacity=(.16+.5*Math.exp(-d*.5))*Math.sin(Math.PI*phase)**.4;
    });
  }
  // The shore fringe expands over the rock shelf, then drains away.
  const washCount=180,washGeo=new THREE.CircleGeometry(1,6);washGeo.rotateX(-Math.PI/2);
  const wash=new THREE.InstancedMesh(washGeo,new THREE.MeshBasicMaterial({color:0xe3ede4,transparent:true,opacity:.55,depthWrite:false,side:THREE.DoubleSide}),washCount),dummy=new THREE.Object3D();wash.frustumCulled=false;s.root.add(wash);
  s.updates.push((t,dt,w)=>{for(let i=0;i<washCount;i++){const z=-12.35+(i+.5)*24.7/washCount,phase=((t*(.21+w*.04)+z*.026)%1+1)%1,k=Math.sin(phase*Math.PI),x=shoreX(z)+.1+k*.5+.06*Math.sin(i*2.1);dummy.position.set(x,sampleWave(x,z,t,w).height+.04,z);dummy.scale.set(.07+k*.19,.9,.09+k*.15);dummy.rotation.y=i*2.4;dummy.updateMatrix();wash.setMatrixAt(i,dummy.matrix);}wash.instanceMatrix.needsUpdate=true;});
  // Shore impacts launch round spray droplets in short ballistic bursts.
  const sprayCanvas=document.createElement('canvas');sprayCanvas.width=sprayCanvas.height=32;const ctx=sprayCanvas.getContext('2d');ctx.fillStyle='white';ctx.beginPath();ctx.arc(16,16,13,0,TAU);ctx.fill();const sprayTexture=new THREE.CanvasTexture(sprayCanvas);
  const sprayPositions=new Float32Array(280*3),sprayGeo=new THREE.BufferGeometry();sprayGeo.setAttribute('position',new THREE.BufferAttribute(sprayPositions,3));
  const spray=new THREE.Points(sprayGeo,new THREE.PointsMaterial({map:sprayTexture,color:0xf4f5ec,size:.075,transparent:true,opacity:.88,depthWrite:false,alphaTest:.1}));spray.frustumCulled=false;s.root.add(spray);
  const particles=Array.from({length:280},(_,i)=>({z:[-9.5,-5.7,-1.3,3.9,8.1][i%5]+R(-.7,.7),phase:R(0,.22),out:R(.2,1.2),up:R(1.7,3.3),drift:R(-.8,.8)}));
  s.updates.push((t,dt,w)=>{for(let i=0;i<particles.length;i++){const p=particles[i],phase=(t*(.23+w*.025)+(i%5)*.18)%1,age=(phase-p.phase)*1.8,z=p.z+p.drift*Math.max(0,age),x=shoreX(p.z)-.12+p.out*Math.max(0,age);const y=age<0||age>1.1?-100:.18+p.up*age-2.65*age*age;sprayPositions[i*3]=x;sprayPositions[i*3+1]=y;sprayPositions[i*3+2]=z;}sprayGeo.attributes.position.needsUpdate=true;});
  // Stack foam halos use the same wave elevation and an irregular waterline.
  for(const stack of stacks){const points=Array.from({length:45},(_,i)=>{const a=i*TAU/44;return [stack.x+Math.cos(a)*stack.radius*1.3,.1,stack.z+Math.sin(a)*stack.radius*1.4];});const ring=line(s.root,points,new THREE.LineBasicMaterial({color:0xd3e7dd,transparent:true,opacity:.6}));const p=ring.geometry.attributes.position;s.updates.push((t,dt,w)=>{for(let i=0;i<p.count;i++)p.setY(i,sampleWave(p.getX(i),p.getZ(i),t,w).height+.035);p.needsUpdate=true;});}

  // Recognisable gull anatomy: tapered body, neck, beak, forked tail and
  // swept wings with a separate black primary-feather tip on each side.
  function gull(parent,scale=1){
    const bird=group(parent);bird.scale.setScalar(scale);bird.userData.dynamic=true;
    mesh(sphere,toon(0xeeeede),bird,[0,0,0],[.11,.1,.29]);mesh(sphere,toon(0xf4f1df),bird,[0,.075,.23],[.085,.09,.1]);
    const beak=mesh(new THREE.ConeGeometry(.029,.14,7),toon(0xd1ac6c),bird,[0,.065,.365]);beak.rotation.x=Math.PI/2;
    for(const side of [-1,1])mesh(sphere,toon(0x3e4b57),bird,[side*.074,.095,.26],[.015,.015,.018]);
    function panel(parent,points,color){const shape=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,z))),g=new THREE.ShapeGeometry(shape);g.rotateX(Math.PI/2);return mesh(g,toon(color,{side:THREE.DoubleSide}),parent);}
    panel(bird,[[-.07,-.21],[-.11,-.42],[0,-.35],[.11,-.42],[.07,-.21]],0xd9e0d6);
    const wings=[];
    for(const side of [-1,1]){
      const wing=group(bird,[side*.055,.025,.015]);
      panel(wing,[[0,.1],[side*.24,.13],[side*.54,.02],[side*.85,-.2],[side*.65,-.26],[side*.33,-.17],[0,-.12]],0xe5e9df);
      panel(wing,[[side*.56,-.01],[side*.85,-.2],[side*.65,-.26],[side*.53,-.2]],0x556574);
      for(let i=0;i<3;i++)line(wing,[[side*(.64+i*.06),0,-.09-i*.045],[side*(.58+i*.055),0,-.21-i*.013]],0x76868c);
      wings.push(wing);
    }
    bird.traverse(o=>{if(o.isMesh)o.castShadow=false;});
    return {bird,wings};
  }
  // High-flying gulls leave a faint, defocused patch, not a crisp bird-shaped
  // stamp on the water or chalk. Only sea projections inside the parcel draw.
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;
  const sh=shadowCanvas.getContext('2d'),fade=sh.createRadialGradient(32,32,2,32,32,31);
  fade.addColorStop(0,'rgba(255,255,255,.8)');fade.addColorStop(.45,'rgba(255,255,255,.35)');fade.addColorStop(1,'rgba(255,255,255,0)');sh.fillStyle=fade;sh.fillRect(0,0,64,64);
  const shadowTexture=new THREE.CanvasTexture(shadowCanvas),shadowGeo=new THREE.PlaneGeometry(1,1);shadowGeo.rotateX(-Math.PI/2);
  const shadowMat=new THREE.MeshBasicMaterial({color:0x345866,map:shadowTexture,transparent:true,opacity:.14,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  s.updates.push(()=>shadowMat.opacity=.14*dayUniform.value);
  for(let i=0;i<9;i++){
    const {bird,wings}=gull(s.root,R(.52,.77)),phase=R(0,TAU),rx=R(2,4.5),rz=R(2.8,5.5),cx=R(4.7,7.1),cz=R(-5,4),alt=R(7.8,12.2),speed=R(.12,.2);
    const shadow=new THREE.Mesh(shadowGeo,shadowMat);shadow.scale.set(1.25,1,.8);s.root.add(shadow);
    s.updates.push((t,dt,w)=>{const a=t*speed+phase;bird.position.set(cx+Math.cos(a)*rx,alt+Math.sin(t*.48+phase)*.25,cz+Math.sin(a)*rz);bird.rotation.set(.02,Math.atan2(-Math.sin(a)*rx,Math.cos(a)*rz),-.13+Math.sin(t*.3+phase)*.1);const beat=Math.sin(t*4.9+phase)*(.03+.24*Math.max(0,Math.sin(t*.37+phase))**8);wings.forEach((wing,j)=>wing.rotation.z=(j?1:-1)*(.08+beat));
      const k=(bird.position.y-.1)/Math.max(1,sun.position.y-sun.target.position.y),x=bird.position.x-(sun.position.x-sun.target.position.x)*k,z=bird.position.z-(sun.position.z-sun.target.position.z)*k;
      shadow.visible=x<12.3&&Math.abs(z)<12.3&&x>shoreX(z)+.3;
      if(shadow.visible){const q=sampleWave(x,z,t,w),normal=V(-q.dx,1,-q.dz).normalize();shadow.position.set(x,q.height+.045,z);shadow.quaternion.setFromUnitVectors(V(0,1,0),normal);}
    });
  }
  const perched=gull(tower,.42);perched.bird.position.set(.65,10.68,.5);perched.bird.rotation.y=1.5;
  perched.bird.scale.y/=towerScaleY;
  kit.batchStatic(s);s.root.userData.coast={layers:strata.length-1,lighthouseHeight:12.65*towerScaleY,cottages:sites.length,gulls:10,waveVertices:pp.count,spray:particles.length};
  return s;
}
