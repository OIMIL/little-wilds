import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mesh, toon, beam, box, sphere, ico, grassMaterial, sun } from './main.js';
import {prepareInkShell,prepareInkSurface} from './art-direction.js';
import {cutawayBandHeight} from './terrain-cutaway.js';

const HALF = 12.5;
const clamp = THREE.MathUtils.clamp;
let seed = 41;
const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const between = (a, b) => a + (b - a) * random();
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const brown = 0x846950;
const v = (x, y, z) => new THREE.Vector3(x, y, z);

function entry() {
  return { root: new THREE.Group(), updates: [], lamps: [], glow: [], clock: 0,
    tick(dt, wind, night) { this.clock += dt; for (const update of this.updates) update(this.clock, dt, wind, night); },
    light(night) { for (const mat of this.glow) mat.emissiveIntensity = .05 + night * 1.9; for (const lamp of this.lamps) lamp.intensity = night * lamp.userData.power; }
  };
}
function terrain(s, h, colors = [0x6b8b56, 0xa6b576], strata = [0x73804c, 0xb1956d, 0xc6ad84, 0x967c60], options={}) {
  const segments=options.segments||112;
  let g = new THREE.PlaneGeometry(25, 25, segments, segments); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, c = [], low = new THREE.Color(colors[0]), high = new THREE.Color(colors[1]);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = h(x, z); p.setY(i, y);
    const color = low.clone().lerp(high, clamp(.35 + .22 * Math.sin(x * .5 + z * .19) + y * .035, 0, 1)); options.paint?.(x,y,z,color);c.push(color.r, color.g, color.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
  if(options.flat){g=g.toNonIndexed();g.computeVertexNormals();}
  mesh(g, toon(0xffffff, { vertexColors: true }), s.root).castShadow = !!options.castShadow;
  const edges = [t => [-HALF + t * 25, -HALF], t => [HALF, -HALF + t * 25], t => [HALF - t * 25, HALF], t => [-HALF, HALF - t * 25]];
  for (let layer = 0; layer < 4; layer++) {
    const a = [];
    for (const edge of edges) for (let i = 0; i < 112; i++) {
      const [x, z] = edge(i / 112), [nx, nz] = edge((i + 1) / 112);
      const wiggle = (xx, zz) => Math.sin(xx * .32 + zz * .26) * .10;
      const band=(xx,zz,i)=>cutawayBandHeight(h(xx,zz),xx,zz,i);
      const top = (xx, zz) => options.layersFollowRelief?band(xx,zz,layer):layer < 2 ? h(xx, zz)-(layer===1?.25:0) : [0,0,-1.35,-2.35][layer] + wiggle(xx, zz);
      const bottom = (xx, zz) => options.layersFollowRelief?band(xx,zz,layer+1):layer===0 ? h(xx,zz)-.25 : [0,-1.35,-2.35,-3.45][layer] + (layer === 3 ? 0 : wiggle(xx, zz));
      const inset=options.sideInset||0,f=1-inset/HALF;
      a.push(x*f, top(x, z), z*f, nx*f, top(nx, nz), nz*f, x*f, bottom(x, z), z*f, nx*f, top(nx, nz), nz*f, nx*f, bottom(nx, nz), nz*f, x*f, bottom(x, z), z*f);
    }
    const strip = new THREE.BufferGeometry(); strip.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); strip.computeVertexNormals();
    const cutaway=mesh(strip, toon(strata[layer], { side: THREE.DoubleSide }), s.root);
    if(options.cutawayShadow===false){cutaway.castShadow=false;cutaway.receiveShadow=false;}
  }
  const baseWidth=25-2*(options.sideInset||0);
  mesh(box, toon(strata[3]), s.root, [0, -3.5, 0], [baseWidth, .1, baseWidth]);
  for (let i = 0; i < 65; i++) {
    const side = i % 4, a = between(-12, 12), y = between(-3.2, -.5), size = between(.04, .11);
    const face=12.51-(options.sideInset||0);
    mesh(ico, toon(i % 2 ? 0xd5c49d : 0x897960), s.root, side === 0 ? [a,y,face] : side === 1 ? [face,y,a] : side === 2 ? [a,y,-face] : [-face,y,a], [size * 1.5, size, size]);
  }
}
function path(s, h, points, width = 1, color = 0xc8b68b) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x,z]) => v(x,0,z))), a = [];
  for (let i = 0; i < 100; i++) {
    const p = curve.getPoint(i/100), q = curve.getPoint((i+1)/100), tangent = q.clone().sub(p).normalize(), dx = -tangent.z * width / 2, dz = tangent.x * width / 2;
    const point = (u, side) => [u.x + dx * side, h(u.x + dx * side, u.z + dz * side) + .045, u.z + dz * side];
    a.push(...point(p,-1), ...point(q,-1), ...point(p,1), ...point(p,1), ...point(q,-1), ...point(q,1));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(a,3)); g.computeVertexNormals();
  mesh(g,toon(color,{side:THREE.DoubleSide}),s.root).castShadow = false;
}
function grass(s, h, test = () => true, count = 24000, tint = 0x8eaa65, size = .6) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-.04,0,0,.04,0,0,-.024,.45,0,.024,.45,0,0,.83,-.04],3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,0,.54,1,.54,.5,1],2)); g.setIndex([0,1,2,1,3,2,2,3,4]); g.computeVertexNormals();
  const inst = new THREE.InstancedMesh(g,grassMaterial,count), dummy = new THREE.Object3D(), color = new THREE.Color(tint); let n=0;
  for(let i=0;i<count;i++) {
    const x=between(-12.4,12.4),z=between(-12.4,12.4); if(!test(x,z))continue;
    dummy.position.set(x,h(x,z)-.01,z);dummy.rotation.set(0,between(0,6.28),0);dummy.scale.set(between(.7,1.4),between(.5,1.2)*size,1);dummy.updateMatrix();inst.setMatrixAt(n,dummy.matrix);inst.setColorAt(n,color.clone().multiplyScalar(between(.8,1.18)));n++;
  }
  inst.count=n;inst.receiveShadow=true;inst.frustumCulled=false;s.root.add(inst);
}
function rock(s,x,z,h,scale=1,color=0x9ca18c) { const m=mesh(ico,toon(color),s.root,[x,h(x,z)+scale*.2,z],[scale,scale*.6,scale*.8],true);m.rotation.y=between(0,6.28);return m; }
function pine(s,x,z,h,scale=1,snow=false) {
  const tree=new THREE.Group();tree.position.set(x,h(x,z)-.05,z);tree.scale.setScalar(scale);s.root.add(tree);
  mesh(new THREE.CylinderGeometry(.13,.25,2,7),toon(0x79654f),tree,[0,1,0]);
  const crown=new THREE.Group();tree.add(crown);
  for(let k=0;k<4;k++) {
    const radius=1.6-k*.32,y=2+k*1.03;
    mesh(new THREE.ConeGeometry(radius,2.8-k*.23,9),toon([0x476c59,0x517b60,0x5a8265,0x739373][k]),crown,[0,y,0],[1,1,1],true);
    if(snow)mesh(new THREE.ConeGeometry(radius*.92,1.85-k*.17,9),toon(0xe7f1e8),crown,[0,y+.48,0]);
    if(!snow)for(let branch=0;branch<3;branch++){
      const a=branch*2.1+k*.9,twig=mesh(new THREE.ConeGeometry(radius*.32,1.1,5),toon(k%2?0x5f8060:0x52765c),crown,[Math.cos(a)*radius*.65,y-.28,Math.sin(a)*radius*.65],[1,.75,1]);twig.rotation.z=Math.cos(a)*.18;
    }
  }
  const phase=random()*6.28;s.updates.push((t,dt,w)=>{crown.rotation.z=Math.sin(t*1.1+phase)*w*.025;});
  return tree;
}
function glow(s,color=0xffd58b) { const mat=toon(0xf5cd87,{emissive:color,emissiveIntensity:.1});const unique=mat.clone();s.glow.push(unique);return unique; }
function lamp(s,parent,pos,power=8,color=0xffc47d) {
  const light=new THREE.PointLight(color,0,7,2);light.position.set(...pos);light.userData.power=power;parent.add(light);s.lamps.push(light);
}
function window(s,parent,x,y,z,w=.55,h=.75) {
  mesh(box,toon(0x5d665e),parent,[x,y,z],[w+.16,h+.16,.13],true);
  mesh(box,glow(s),parent,[x,y,z+.08],[w,h,.035]);
  for(const dx of [-w/2,0,w/2])mesh(box,toon(0x7b6f58),parent,[x+dx,y,z+.12],[.055,h+.1,.055]);
  mesh(box,toon(0x7b6f58),parent,[x,y,z+.12],[w+.1,.045,.055]);
  mesh(box,toon(0x9c8e70),parent,[x,y-h/2-.16,z+.02],[w+.36,.13,.36]);
}
function roof(parent,w,d,y,rise=1.6,color=0xb87258) {
  const length=Math.hypot(d/2+.34,rise),angle=Math.atan2(rise,d/2+.34);
  for(const sign of [-1,1]) {
    const plate=mesh(box,toon(color),parent,[0,y+rise/2,sign*(d/4+.17)],[w+.65,.18,length],true);plate.rotation.x=sign*angle;
    for(let i=1;i<7;i++) {
      const z=sign*(d/2+.34)*i/7,yy=y+rise*(1-i/7)+.11;
      beam(parent,[-w/2-.27,yy,z],[w/2+.27,yy,z],.033,0x975f4f,false);
    }
  }
  beam(parent,[-w/2-.4,y+rise+.06,0],[w/2+.4,y+rise+.06,0],.16,0x825d4b,true);
}
function house(s,x,z,y,{w=3.7,d=3.6,h=3.1,color=0xe3d2aa,roofColor=0xb87258,rotation=0,cabin=false}={}) {
  const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=rotation;s.root.add(g);
  mesh(box,toon(0x9c9983),g,[0,.22,0],[w+.18,.48,d+.18],true);
  mesh(box,toon(color),g,[0,h/2+.35,0],[w,h,d],true);
  const rise=d*.42,ends=[];
  for(const end of [-1,1])ends.push(-w/2,h+.35,end*d/2,w/2,h+.35,end*d/2,0,h+.35+rise,end*d/2);
  // Gables close the ends under the pitched roof.
  const endG = new THREE.BufferGeometry();endG.setAttribute('position',new THREE.Float32BufferAttribute([
    -w/2,h+.35,-d/2,-w/2,h+.35,d/2,-w/2,h+.35+rise,0,
    w/2,h+.35,d/2,w/2,h+.35,-d/2,w/2,h+.35+rise,0],3));endG.computeVertexNormals();mesh(endG,toon(color,{side:THREE.DoubleSide}),g);
  roof(g,w,d,h+.35,rise,roofColor);
  mesh(box,toon(0x6b7b70),g,[-.65,1.15,d/2+.07],[.85,1.65,.12],true);
  for(const xx of [-.94,-.72,-.5,-.3])mesh(box,toon(0x8d9a7d),g,[xx,1.1,d/2+.145],[.035,1.5,.025]);
  mesh(sphere,toon(0xd3b576),g,[-.4,1.1,d/2+.17],[.04,.04,.035]);
  window(s,g,w*.27,1.9,d/2+.06,.7,.8);
  const side=new THREE.Group();side.position.set(w/2+.03,0,-.15);side.rotation.y=Math.PI/2;g.add(side);window(s,side,0,1.9,0,.7,.85);
  for(const xx of [w*.27-.52,w*.27+.52])mesh(box,toon(0x7e9684),g,[xx,1.9,d/2+.11],[.2,.94,.09],true);
  if(h>3.6)for(const xx of [-w*.24,w*.24])window(s,g,xx,h-.55,d/2+.06,.65,.8);
  for(const xx of [-w/2+.12,w/2-.12])mesh(box,toon(brown),g,[xx,h/2+.35,d/2+.025],[.13,h,.12]);
  mesh(box,toon(brown),g,[0,.65,d/2+.07],[w,.15,.11]);
  if(cabin)for(let k=0;k<10;k++)mesh(box,toon(k%2?0x9b7d5b:0xa68a62),g,[0,.6+k*h/10,d/2+.03],[w,.065,.1]);
  mesh(box,toon(0x9b8171),g,[-w*.26,h+rise*.75+.9,-d*.22],[.52,1.75,.58],true);
  mesh(box,toon(0xc6b79e),g,[-w*.26,h+rise*.75+1.77,-d*.22],[.68,.2,.73],true);
  lamp(s,g,[.7,2.3,d/2+1],6);
  return {root:g,smoke:[-w*.26,h+rise*.75+1.9,-d*.22]};
}

const mistCanvas=document.createElement('canvas');mistCanvas.width=mistCanvas.height=128;
const ctx=mistCanvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,63);gradient.addColorStop(0,'rgba(255,255,255,.55)');gradient.addColorStop(.5,'rgba(255,255,255,.16)');gradient.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
const mistTexture=new THREE.CanvasTexture(mistCanvas);
function smoke(s,parent,origin,count=8) {
  for(let i=0;i<count;i++) {
    const mat=new THREE.SpriteMaterial({map:mistTexture,color:0xe6dfce,transparent:true,opacity:.23,depthWrite:false}),p=new THREE.Sprite(mat);parent.add(p);
    s.updates.push(t=>{const k=(t*.13+i/count)%1;p.position.set(origin[0]+k*1.9,origin[1]+k*3.8,origin[2]+Math.sin(k*3+i)*.2);p.scale.setScalar(.6+k*1.8);mat.opacity=(1-k)*.32;});
  }
}
function water(s,{y=.45,color=0x77aaa0,mask=()=>true}={}) {
  const g=new THREE.PlaneGeometry(25,25,100,100);g.rotateX(-Math.PI/2);
  const p=g.attributes.position,idx=[];
  for(let z=0;z<100;z++)for(let x=0;x<100;x++) {
    const i=z*101+x,cx=(p.getX(i)+p.getX(i+102))/2,cz=(p.getZ(i)+p.getZ(i+102))/2;
    if(mask(cx,cz))idx.push(i,i+101,i+1,i+1,i+101,i+102);
  }
  g.setIndex(idx);const mat=toon(color,{transparent:true,opacity:.91,side:THREE.DoubleSide});
  const surface=mesh(g,mat,s.root,[0,y,0]);surface.castShadow=false;
  const edgeVertices=[];
  for(const edge of [t=>[-HALF+t*25,HALF],t=>[HALF,-HALF+t*25],t=>[-HALF+t*25,-HALF],t=>[-HALF,-HALF+t*25]])for(let i=0;i<100;i++){
    const [x,z]=edge(i/100),[nx,nz]=edge((i+1)/100);if(!mask((x+nx)/2,(z+nz)/2))continue;
    edgeVertices.push(x,y,z,nx,y,nz,x,-.8,z,nx,y,nz,nx,-.8,nz,x,-.8,z);
  }
  const edgeG=new THREE.BufferGeometry();edgeG.setAttribute('position',new THREE.Float32BufferAttribute(edgeVertices,3));edgeG.computeVertexNormals();mesh(edgeG,toon(color,{transparent:true,opacity:.85,side:THREE.DoubleSide}),s.root).castShadow=false;
  s.updates.push(t=>{for(let i=0;i<p.count;i++)p.setY(i,Math.sin(p.getX(i)*1.1+t*1.1)*.048+Math.cos(p.getZ(i)*1.4-t*.8)*.035);p.needsUpdate=true;g.computeVertexNormals();});
  const lines=[];
  for(let i=0;i<100;i++) {const x=between(-12.2,12.2),z=between(-12.2,12.2);if(!mask(x,z))continue;lines.push(x,y+.1,z,x+between(.15,.65),y+.1,z);}
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(lines,3));
  const strokes=new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:0xd9e8cf,transparent:true,opacity:.3}));s.root.add(strokes);s.updates.push(t=>{strokes.position.x=Math.sin(t*.3)*.08;strokes.material.opacity=.2+Math.sin(t*.9)*.07;});
  return surface;
}
function birds(s,center=[0,9,0],count=5) {
  for(let i=0;i<count;i++) {
    const b=new THREE.Group();b.userData.dynamic=true;s.root.add(b);const wings=[];
    for(const sign of [-1,1]){const wing=mesh(new THREE.ConeGeometry(.12,.8,3),toon(0xf4f1d9),b,[sign*.25,0,0],[1,1,1]);wing.rotation.z=sign*1.3;wings.push(wing);}
    const r=between(3,5.5),phase=random()*6.28;
    s.updates.push(t=>{const a=t*.17+phase;b.position.set(center[0]+Math.cos(a)*r,center[1]+Math.sin(t*.8+phase)*.35+i*.32,center[2]+Math.sin(a)*r*.55);b.rotation.y=-a;wings.forEach((w,j)=>w.rotation.z=(j?1:-1)*(1.3+Math.sin(t*4+i)*.25));});
  }
}
function batchStatic(s) {
  // Merge only fixed opaque geometry. Animated crowns, lamps and water keep their own transforms.
  s.root.updateMatrixWorld(true);
  // Every animated parent/mesh is marked below by the constructors where batching would affect it.
  const groups=new Map();
  s.root.traverse(o=>{
    if(!o.isMesh || o.isInstancedMesh || o.material.transparent || o.material.emissive?.getHex() || o.userData.dynamic)return;
    for(let p=o.parent;p&&p!==s.root;p=p.parent)if(p.userData.dynamic)return;
    if(o.parent?.isMesh)return;
    const key=`${o.material.uuid}-${o.castShadow}-${o.receiveShadow}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o);
  });
  function batchGeometry(object,attributes){
    // toNonIndexed already copies its buffers; cloning before it doubled the
    // allocations for every repeated stone, branch, building and ink shell.
    const geometry=object.geometry.index?object.geometry.toNonIndexed():object.geometry.clone();
    for(const name of Object.keys(geometry.attributes))if(!attributes.includes(name))geometry.deleteAttribute(name);
    geometry.applyMatrix4(object.matrixWorld);if(!geometry.attributes.normal)geometry.computeVertexNormals();
    return geometry;
  }
  for(const objects of groups.values()) {
    if(objects.length<2)continue;const geometries=objects.map(o=>{prepareInkSurface(o);return batchGeometry(o,['position','normal','color','inkSpan','snowCoverage']);});
    const merged=mergeGeometries(geometries,false);geometries.forEach(g=>g.dispose());if(!merged)continue;
    const m=new THREE.Mesh(merged,objects[0].material);m.castShadow=objects[0].castShadow;m.receiveShadow=objects[0].receiveShadow;s.root.add(m);
    // Preserve ink silhouettes as one merged shell in world coordinates.
    const outlines=[];for(const o of objects)for(const c of o.children)if(c.isMesh){prepareInkShell(c);outlines.push(batchGeometry(c,['position','normal','inkSpan']));}
    if(outlines.length){const g=mergeGeometries(outlines,false);if(g)s.root.add(new THREE.Mesh(g,objects[0].children.find(c=>c.isMesh)?.material || new THREE.MeshBasicMaterial({color:0x394258,side:THREE.BackSide})));outlines.forEach(g=>g.dispose());}
    objects.forEach(o=>o.removeFromParent());
  }
}

export function createForest() {
  seed=632;const s=entry();
  const brook=z=>1.2+Math.sin(z*.27)*1.7;
  const h=(x,z)=> .45+2.7*Math.exp(-((x+7)**2/45+(z+5)**2/45))+1.5*Math.exp(-((x-8)**2/25+(z+6)**2/25))+.3*Math.sin(x*.3+z*.2)-.7*Math.exp(-((x-brook(z))**2)/1.8);
  terrain(s,h,[0x668956,0xa7b677]);
  water(s,{y:.26,color:0x6caaad,mask:(x,z)=>Math.abs(x-brook(z))<1.05&&h(x,z)<.31});
  path(s,h,[[-12,9],[-8,5],[-6,-1],[-6,-4]],1.15);
  grass(s,h,(x,z)=>Math.abs(x-brook(z))>1.2 && Math.hypot(x+6,z+4)>3.1,32000,0x8caa66,.7);
  const cabin=house(s,-6,-4,h(-6,-4),{w:4.5,d:3.9,h:2.9,color:0xb49b70,roofColor:0x8c6b56,cabin:true});smoke(s,cabin.root,cabin.smoke);
  for(const [x,z,k] of [[-10,-10,1.3],[-6,-10,1.1],[-1,-10,1.25],[4,-10,1.35],[9,-9,1.2],[10,-4,1.15],[8,1,.95],[-10,-3,.95],[-10,2,.8],[-10,8,.7],[6,6,.85],[10,9,.95],[3,-4,.8],[-2,5,.75]]) { const p=pine(s,x,z,h,k);p.userData.dynamic=true; }
  for(let i=0;i<34;i++){const x=between(-11.8,11.8),z=between(-11.5,11.5);if(Math.hypot(x+6,z+4)<3)continue;rock(s,x,z,h,between(.25,.8),0x84917b);}
  // Ground ferns have broad articulated fronds rather than spherical bushes.
  for(let i=0;i<55;i++){
    const x=between(-11.7,11.7),z=between(-11.7,11.7);if(Math.hypot(x+6,z+4)<3 || Math.abs(x-brook(z))<1.2)continue;
    const fern=new THREE.Group();fern.position.set(x,h(x,z),z);fern.userData.dynamic=true;s.root.add(fern);
    for(let j=0;j<6;j++){const a=j*1.047;const leaf=mesh(new THREE.ConeGeometry(.16,.95,4),toon(j%2?0x699653:0x789d5c),fern,[Math.sin(a)*.25,.25,Math.cos(a)*.25],[1,1,.3]);leaf.rotation.set(Math.cos(a)*.9,0,-Math.sin(a)*.9);}
    s.updates.push((t,dt,w)=>fern.rotation.z=Math.sin(t*1.4+x)*w*.08);
  }
  for(let i=0;i<22;i++){const x=between(-10,10),z=between(-10,10);if(Math.abs(x-brook(z))<1.2)continue;mesh(new THREE.CylinderGeometry(.04,.06,.24,6),toon(0xdbcba3),s.root,[x,h(x,z)+.1,z]);mesh(sphere,toon(0xc58b66),s.root,[x,h(x,z)+.25,z],[.18,.1,.18]);}
  // A log and plank bridge make the stream's scale legible.
  const bz=5,bx=brook(bz),by=Math.max(h(bx-1.3,bz),h(bx+1.3,bz))+.3;
  for(let i=0;i<10;i++)mesh(box,toon(0x9a8260),s.root,[bx-1.5+i*.33,by,bz],[.29,.14,1.35],true);
  for(const z of [bz-.55,bz+.55])beam(s.root,[bx-1.7,by-.15,z],[bx+1.7,by-.15,z],.15,brown);
  for(let i=0;i<7;i++){
    const mat=new THREE.SpriteMaterial({map:mistTexture,color:0xe1ebcf,opacity:.18,depthWrite:false}),sprite=new THREE.Sprite(mat);sprite.scale.set(10,1.8,1);s.root.add(sprite);
    s.updates.push(t=>{sprite.position.set(Math.sin(t*.08+i)*6,1.5+Math.sin(i)*.3,-7+i*2.6);mat.opacity=.14+Math.sin(t*.12+i)*.03;});
  }
  const fg=new THREE.BufferGeometry(),fp=new Float32Array(65*3);fg.setAttribute('position',new THREE.BufferAttribute(fp,3));
  const flies=new THREE.Points(fg,new THREE.PointsMaterial({color:0xf3e79b,size:.12,transparent:true,opacity:0,depthWrite:false}));s.root.add(flies);
  s.updates.push((t,dt,w,night)=>{flies.material.opacity=night*.95;for(let i=0;i<65;i++){const x=Math.sin(i*2.4)*9,z=Math.cos(i*1.7)*10;fp[i*3]=x+Math.sin(t*.4+i)*.5;fp[i*3+1]=h(x,z)+.5+Math.sin(t*.8+i)*.4;fp[i*3+2]=z+Math.cos(t*.4+i)*.5;}fg.attributes.position.needsUpdate=true;});
  batchStatic(s);return s;
}

export function createVillage() {
  seed=911;const s=entry();
  // Smooth terraced slope: high at the back, descending toward the front.
  const land=(x,z)=>.5+6.9*smooth(-11,10,-z)+.28*Math.sin(x*.35+z*.1);
  terrain(s,land,[0x8d9d60,0xb9bc7c]);
  path(s,land,[[0,12.5],[.6,7],[-.5,1],[.6,-5],[0,-12]],1.9,0xbeb397);
  grass(s,land,(x,z)=>Math.abs(x)>2.3,18000,0x99aa68,.4);
  const houses=[];
  for(const [x,z,w,d,hh,c,r] of [[-6,7,4.3,3.9,3.2,0xe8d4ad,-.12],[5.5,5.5,4.4,4.1,3.7,0xe9b98f,.1],[-6.5,-.4,4.6,3.7,4.1,0xd9d2af,.08],[6.7,-2,4.1,4,3.3,0xc9cdb0,-.15],[-5.7,-7.8,4.8,4,4.2,0xe8d7ae,0],[5.3,-8,4,3.5,3.4,0xe1c29c,.13]]) {
    // Stone foundations anchor every house into the hillside instead of leaving a floating rear edge.
    const y=land(x,z+d/2)+.05;mesh(box,toon(0x9f9a84),s.root,[x,y-.5,z],[w+.4,1.6,d+.4],true);
    const home=house(s,x,z,y,{w,d,h:hh,color:c,rotation:r,roofColor:[0xaf624b,0xbe7b57,0x9e6954,0xb7765b,0xaa604d,0xc18661][houses.length]});houses.push(home);smoke(s,home.root,home.smoke,5);
    for(let k=0;k<4;k++){const xx=x-w/2+k*.95;mesh(box,toon(0x87775b),home.root,[-w/2+k*w/3,2.25,d/2+.5],[.09,.85,.09]);}
    mesh(box,toon(0x977753),home.root,[0,1.85,d/2+.55],[w+.3,.14,1.0],true);
    for(let j=0;j<3;j++){mesh(box,toon(0xb88e6b),home.root,[-1+j*.85,1.93,d/2+.8],[.62,.3,.35],true);for(let k=0;k<3;k++)mesh(ico,toon(0x889a64),home.root,[-1+j*.85+(k-1)*.18,2.2,d/2+.8],[.17,.16,.18]);}
    path(s,land,[[x,z+d/2+.7],[x*.5,z+2],[0,z+2.7]],.85,0xc6b999);
  }
  // Different additions give the houses individual silhouettes: a dormer,
  // a lean-to bakery, half-timbering and a projecting inn sign.
  const inn=houses[4].root;
  mesh(box,toon(0xe3cfaa),inn,[.4,5.1,.8],[1.1,1.3,1.2],true);roof(inn,1.2,1.3,5.75,.58,0xa7614b);window(s,inn,.4,5.18,1.43,.55,.6);
  beam(inn,[2.1,3.3,2.1],[3.1,3.3,2.1],.1,brown);beam(inn,[3,3.3,2.1],[3,2.8,2.1],.035,brown,false);
  mesh(box,toon(0x748b79),inn,[3,2.45,2.1],[1.05,.7,.12],true);
  mesh(new THREE.TorusGeometry(.18,.035,6,12),toon(0xe9d5a5),inn,[3,2.45,2.18]);
  const bakery=houses[0].root;mesh(box,toon(0xd8c7a0),bakery,[-2.6,1.2,-.2],[1.7,2.2,2.7],true);const shed=mesh(box,toon(0xb77757),bakery,[-2.6,2.52,-.2],[2,.16,3.1],true);shed.rotation.z=.2;
  for(const i of [1,2]){const hh=houses[i].root;for(const xx of [-1.25,0,1.25])mesh(box,toon(0x8b745c),hh,[xx,3.1,2.08],[.12,2.1,.12]);beam(hh,[-1.8,2.2,2.13],[0,4,2.13],.09,0x8b745c,false);}
  // The inn's square clock tower rises above clustered handmade roofs.
  const tx=-1.9,tz=-8.5,ty=land(tx,tz),tower=new THREE.Group();tower.position.set(tx,ty,tz);s.root.add(tower);
  mesh(box,toon(0xe4d8b3),tower,[0,3.5,0],[2,7,2.2],true);
  roof(tower,2.1,2.3,7.1,1.4,0xa45f4b);
  const gable=new THREE.BufferGeometry();gable.setAttribute('position',new THREE.Float32BufferAttribute([-1,7.1,-1.15,-1,7.1,1.15,-1,8.4,0,1,7.1,1.15,1,7.1,-1.15,1,8.4,0],3));gable.computeVertexNormals();mesh(gable,toon(0xe4d8b3,{side:THREE.DoubleSide}),tower);
  const dialMat=new THREE.MeshBasicMaterial({color:0xf1e7c9});
  const dial=mesh(new THREE.CircleGeometry(.58,32),dialMat,tower,[0,5.65,1.13]);
  const clockRim=mesh(new THREE.TorusGeometry(.59,.045,6,32),toon(0x796b52),tower,[0,5.65,1.15]);
  for(let i=0;i<12;i++){const a=i*Math.PI/6;const tick=mesh(box,toon(0x73674f),tower,[Math.sin(a)*.45,5.65+Math.cos(a)*.45,1.18],[.035,.11,.035]);tick.rotation.z=-a;}
  beam(tower,[0,5.65,1.2],[.22,5.91,1.2],.045,0x68614f,false);beam(tower,[0,5.65,1.21],[0,6.07,1.21],.035,0x68614f,false);
  window(s,tower,0,3.5,1.12,.55,1);lamp(s,tower,[0,2,2],9);
  for(let i=0;i<27;i++) {const z=11.8-i*.86,y=land(.1,z);mesh(box,toon(i%2?0xc1baa1:0xb4ad94),s.root,[Math.sin(z*.5)*.25,y+.05,z],[1.9,.13,.36]);}
  // Clothesline suspended over a little garden.
  const ax=-10.3,az=1,bx=-3.5,bz=3,ay=land(ax,az)+3.1,by=land(bx,bz)+3.1;
  beam(s.root,[ax,ay-3,az],[ax,ay+.25,az],.1,brown);beam(s.root,[bx,by-3,bz],[bx,by+.25,bz],.1,brown);
  beam(s.root,[ax,ay,az],[bx,by,bz],.025,0x7e7a60,false);
  for(let i=0;i<6;i++){
    const k=(i+1)/7,pivot=new THREE.Group();pivot.userData.dynamic=true;pivot.position.set(THREE.MathUtils.lerp(ax,bx,k),THREE.MathUtils.lerp(ay,by,k),THREE.MathUtils.lerp(az,bz,k));s.root.add(pivot);
    mesh(box,toon([0xe5e2c2,0x8aabb0,0xd4997f][i%3]),pivot,[0,-.5,0],[.65,1,.035]);s.updates.push((t,dt,w)=>pivot.rotation.x=Math.sin(t*1.7+i)*w*.3);
  }
  for(const [x,z] of [[-10,9],[10,8],[10,-8],[-10,-8]]) { const tree=pine(s,x,z,land,.65);tree.userData.dynamic=true; }
  for(let i=0;i<18;i++){const x=between(-11,11),z=between(-11,11);if(Math.abs(x)<3)continue;rock(s,x,z,land,.3,0xa5a18c);}
  batchStatic(s);return s;
}

export function createSnow() {
  seed=713;const s=entry();
  const center=z=>Math.sin(z*.21)*1.5;
  const h=(x,z)=>.8+10.8*Math.max(0,1-Math.abs(x+8.5)/5.9-Math.abs(z+5.2)/16)+9.5*Math.max(0,1-Math.abs(x-8.7)/5.4-Math.abs(z+7.2)/14)+3.6*Math.max(0,1-Math.abs(x-8)/5.1-Math.abs(z-8)/9)+.35*Math.sin(x*1.2+z*.5)*smooth(3,6,Math.abs(x-center(z)));
  terrain(s,h,[0xbcd7e1,0xe8f1f0],[0xe4eeee,0x8fa8b5,0xa5b6bc,0x718391],{flat:true,paint:(x,y,z,c)=>{if(y>3&&Math.sin(x*1.2+z*.6)>.72)c.lerp(new THREE.Color(0x859caa),.5);}});
  // Blue glacial ribbon, its exposed facets follow the canyon floor.
  path(s,h,[[center(12.5),12.5],[center(6),6],[center(0),0],[center(-6),-6],[center(-12.5),-12.5]],3.4,0x82b7c7);
  for(let i=0;i<25;i++){
    const z=between(-12,12),x=center(z)+between(-1.4,1.4),y=h(x,z)+.08;
    beam(s.root,[x-.2,y,z],[x+.4,y+.01,z-.35],.025,0xc8e7e9,false);
  }
  for(let i=0;i<38;i++){const x=between(-12,12),z=between(-12,12);if(Math.abs(x-center(z))<2.4)continue;rock(s,x,z,h,between(.3,.95),i%3?0xc2d2d2:0x879da5);}
  const stationX=-6.5,stationZ=4.7,stationY=h(stationX,stationZ)+.1;
  house(s,stationX,stationZ,stationY,{w:4,d:3.3,h:2.4,color:0xb58e70,roofColor:0xe9ece0,cabin:true});
  // Two trestles carry paired suspended cables over the real height of the gorge.
  const a=v(-7,stationY+4.3,3.8),b=v(7,h(7,-6)+3.5,-6);
  for(const p of [a,b]) {const y=h(p.x,p.z);for(const offset of [-.75,.75])beam(s.root,[p.x+offset,y,p.z],[p.x+offset,p.y,p.z],.2,0x7f8d8d);beam(s.root,[p.x-1.4,p.y,p.z],[p.x+1.4,p.y,p.z],.17,0x647c80);}
  const cable=k=>{const p=a.clone().lerp(b,k);p.y-=Math.sin(k*Math.PI)*.85;return p;};
  for(const offset of [-.33,.33]) {const points=[];for(let i=0;i<=60;i++){const p=cable(i/60);p.z+=offset;points.push(p);}s.root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x586d78})));}
  for(let j=0;j<2;j++){
    const car=new THREE.Group();car.userData.dynamic=true;s.root.add(car);
    beam(car,[0,0,0],[0,-1.15,0],.07,0x596f77);mesh(box,toon(0xb65d4d),car,[0,-1.95,0],[1.3,1.5,1.15],true);
    mesh(box,toon(0x527d87),car,[0,-1.65,.585],[1.08,.62,.04]);mesh(box,toon(0xe7e6d5),car,[0,-1.12,0],[1.5,.18,1.35],true);
    for(const x of [-.5,0,.5])mesh(box,toon(0xc5d2ce),car,[x,-1.65,.63],[.04,.68,.04]);
    s.updates.push(t=>{const k=.04+.92*(.5+.5*Math.sin(t*.14+j*Math.PI));car.position.copy(cable(k));car.rotation.z=Math.sin(t*1.2+j)*.025;});
  }
  for(const [x,z,k] of [[-10,9,.6],[-7,10,.55],[8,10,.6],[10,8,.7],[-11,1,.5]]) {const p=pine(s,x,z,h,k,true);p.userData.dynamic=true;}
  const geometry=new THREE.BufferGeometry(),points=new Float32Array(380*3);geometry.setAttribute('position',new THREE.BufferAttribute(points,3));
  const flakes=new THREE.Points(geometry,new THREE.PointsMaterial({color:0xf7fbf5,size:.07,transparent:true,opacity:.65}));s.root.add(flakes);
  s.updates.push((t,dt,w)=>{for(let i=0;i<380;i++){const x=((i*7.237+t*w*.6)%25)-12.5,z=((i*3.971+t*w*.25)%25)-12.5;points[i*3]=x;points[i*3+1]=h(x,z)+((i*.17-t*.45)%9+9)%9;points[i*3+2]=z;}geometry.attributes.position.needsUpdate=true;});
  batchStatic(s);return s;
}

export function createCoast() {
  seed=124;const s=entry();
  const edge=z=>1.1+Math.sin(z*.3)*1.3;
  // Sharp but irregular chalk walls sit on a fully square geological base.
  const land=(x,z)=>{const e=edge(z);return -.7+(7+.4*Math.sin(z*.3))* (1-smooth(e-.45,e+.45,x));};
  terrain(s,land,[0x92ac68,0xb4c47e],[0x92a66c,0xd8d9cb,0xb9c4bc,0x9aaea7],{paint:(x,y,z,c)=>{if(Math.abs(x-edge(z))<.59)c.set(0xe7e5d6);else if(x>edge(z))c.set(0x9fb5ae);}});
  grass(s,land,(x,z)=>x<edge(z)-.85&&Math.hypot(x+5,z+4)>2.3,31000,0x9aaf68,.65);
  water(s,{y:.1,color:0x649eab,mask:(x,z)=>x>edge(z)+.4});
  // Chalk shelves and grooves break up the cliff face into visible strata.
  for(let i=0;i<28;i++){
    const z=between(-12.1,12.1),x=edge(z)+between(-.12,.32),y=between(1,4.6),sz=between(.5,1.1);
    mesh(ico,toon([0xd8ded5,0xeeeade,0xc8d2cf][i%3]),s.root,[x,y,z],[between(.13,.3),sz*1.6,between(.2,.45)],false);
  }
  for(const [x,z,k] of [[3,9,1.2],[5,10,.7],[4,-7,1],[8,4,.9],[2,-1,.9]])rock(s,x,z,()=>-.1,k,0xaab8b0);
  path(s,land,[[-12,10],[-8,5],[-7,-.5],[-5,-4]],1,0xd3c398);
  const tx=-5,tz=-4,ty=land(tx,tz),tower=new THREE.Group();tower.position.set(tx,ty,tz);s.root.add(tower);
  mesh(new THREE.CylinderGeometry(1.05,1.55,7,18),toon(0xf0e8cc),tower,[0,3.5,0],[1,1,1],true);
  mesh(new THREE.CylinderGeometry(1.15,1.25,.65,18),toon(0xb86d58),tower,[0,5.85,0]);
  mesh(new THREE.CylinderGeometry(1.48,1.48,.22,18),toon(0x6b7e7a),tower,[0,7.1,0],[1,1,1],true);
  mesh(new THREE.CylinderGeometry(.98,.98,1.25,12),toon(0x99b8b1),tower,[0,7.8,0]);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;beam(tower,[Math.sin(a),7.2,Math.cos(a)],[Math.sin(a),8.45,Math.cos(a)],.075,0x576e6b);}
  mesh(new THREE.ConeGeometry(1.45,1.05,16),toon(0xb96850),tower,[0,8.9,0],[1,1,1],true);
  mesh(sphere,glow(s),tower,[0,7.8,0],[.45,.45,.45]);
  for(const y of [2.8,4.6])window(s,tower,0,y,1.3,.35,.65);
  mesh(box,toon(0x617e79),tower,[0,.95,1.5],[.7,1.7,.1],true);
  house(s,-8,-5.5,land(-8,-5.5),{w:3,d:2.8,h:2.2,color:0xdedcc1,roofColor:0xbc6f53});
  const beacon=new THREE.Group();beacon.position.set(0,7.8,0);beacon.userData.dynamic=true;tower.add(beacon);
  const coneMat=new THREE.MeshBasicMaterial({color:0xf4df9b,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
  const cone=new THREE.Mesh(new THREE.ConeGeometry(2,15,24,1,true),coneMat);cone.rotation.z=Math.PI/2;cone.position.x=7.5;beacon.add(cone);
  const spot=new THREE.SpotLight(0xffdf9b,0,29,.23,.55,1);spot.position.set(0,0,0);spot.target.position.set(16,-3,0);beacon.add(spot,spot.target);
  s.updates.push((t,dt,w,n)=>{beacon.rotation.y=t*.25;coneMat.opacity=n*.05;spot.intensity=n*40;});
  // Repeating crescent foam bands travel toward the base of the chalk wall.
  for(let i=0;i<5;i++){
    const a=[];for(let j=0;j<90;j++){const z=-12+j*24/89,x=edge(z)+.8; a.push(x,.2,z,x+.24,.2,z+.15);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(a,3));const mat=new THREE.LineBasicMaterial({color:0xf0eee1,transparent:true,opacity:.5});
    const foam=new THREE.LineSegments(g,mat);s.root.add(foam);s.updates.push(t=>{const k=(t*.15+i/5)%1;foam.position.x=(1-k)*5;foam.position.y=Math.sin(k*3)*.045;mat.opacity=Math.sin(k*Math.PI)*.55;});
  }
  birds(s,[0,12,-3],6);batchStatic(s);return s;
}

export function createHarbor() {
  seed=456;const s=entry();
  // Back warehouses stand above an intermediate working quay and a lower wooden pier.
  const h=(x,z)=>-.8+2.0*(1-smooth(1.6,2.3,z))+2.0*(1-smooth(-4.2,-3.3,z));
  terrain(s,h,[0x9caa91,0xc4bea1],[0xa29d82,0xb6a88b,0xa99c85,0x817d70]);
  water(s,{y:.05,color:0x668d98,mask:(x,z)=>z>2.3});
  // Quay wall dressed in stone with offset masonry joints.
  for(let row=0;row<3;row++)for(let i=0;i<21;i++)mesh(box,toon(row%2?0x9c9e8c:0xadac94),s.root,[-12+i*1.2+(row%2)*.3,.25+row*.37,2.19],[1.16,.34,.17]);
  path(s,h,[[-12,-2.8],[-7,-2.8],[-2,-1.8],[3,.9],[11,1.2]],1.9,0xb9ac8f);
  for(const [x,z,w] of [[-7,-8,6],[1,-8.4,5.3],[8,-8,4.6]]) {
    const wh=house(s,x,z,h(x,z),{w,d:4.5,h:3.5,color:0xd4c1a0,roofColor:0x847966,cabin:true});
    mesh(box,toon(0x778b83),wh.root,[0,1.6,2.33],[2,2.6,.14],true);for(const xx of [-.8,-.4,0,.4,.8])mesh(box,toon(0x596f6d),wh.root,[xx,1.6,2.42],[.04,2.5,.04]);
    mesh(box,toon(0xd9c59b),wh.root,[0,3.2,2.46],[2.4,.38,.08],true);
  }
  // Plank deck projects across water, still contained by the square base.
  for(let i=0;i<30;i++)mesh(box,toon(i%3?0x9d8263:0xb09670),s.root,[-6,1.42,2.4+i*.29],[4.1,.2,.25],false);
  for(const x of [-7.8,-4.2])for(const z of [3,6.5,10.5]) {
    mesh(new THREE.CylinderGeometry(.15,.2,2.2,8),toon(0x6d6a56),s.root,[x,.35,z],[1,1,1],true);
    mesh(new THREE.CylinderGeometry(.27,.27,.18,8),toon(0xb39c73),s.root,[x,1.58,z]);
  }
  // Wooden cargo crane with hanging animated tackle.
  const crane=new THREE.Group();crane.position.set(-3,h(-3,0),.1);s.root.add(crane);
  mesh(new THREE.CylinderGeometry(.7,.95,.4,12),toon(0x777f70),crane,[0,.2,0]);
  beam(crane,[0,.3,0],[0,6.6,0],.35,0x7b6e52);beam(crane,[-1,1,0],[0,5.5,0],.22,0x8c7957);
  const arm=new THREE.Group();arm.position.y=5.7;arm.userData.dynamic=true;crane.add(arm);
  beam(arm,[-1,0,0],[4.8,1.3,0],.22,0x9b815c);beam(arm,[0,1.5,0],[4.8,1.3,0],.055,0x6c6b59);
  mesh(new THREE.CylinderGeometry(.35,.35,.45,12),toon(0x687a74),arm,[0,0,.2]).rotation.x=Math.PI/2;
  const rope=mesh(box,toon(0x737467),arm,[4.4,-.9,0],[.035,3.8,.035]);
  const cargo=new THREE.Group();cargo.position.set(4.4,-2.9,0);arm.add(cargo);crate(cargo,0,0,0,1.1);
  s.updates.push(t=>{arm.rotation.y=Math.sin(t*.23)*.55;const length=2.2+(.5+.5*Math.sin(t*.55))*1.5;rope.scale.y=length/3.8;rope.position.y=1.22-length/2;cargo.position.y=1.22-length-.57;});
  // Stacked freight and sacks are irregularly packed, leaving clear work routes.
  for(const [x,z,k] of [[-10,0,1.1],[-9,-1.3,1],[-10,-1.6,1.1],[5,-1.5,1.2],[6.4,-1.5,1.1],[7.8,-1.4,1.0],[9,0,1]])crate(s.root,x,h(x,z)+k/2,z,k);
  crate(s.root,5,h(5,-1.5)+1.8,-1.5,1);
  for(let i=0;i<13;i++){const x=7+(i%4)*.5,z=-3-Math.floor(i/4)*.45;mesh(sphere,toon(i%2?0xb6a079:0xc6b28d),s.root,[x,h(x,z)+.35,z],[.3,.4,.25],true);}
  const boat=new THREE.Group();boat.position.set(3.3,.2,7.5);boat.rotation.y=.08;boat.userData.dynamic=true;s.root.add(boat);
  // A bevelled hull from layered tapered polygons gives the barge a readable bow.
  const outline=[[-2.5,-1.2],[2.1,-1.2],[3,-.55],[3,.55],[2.1,1.2],[-2.5,1.2],[-2.85,.6],[-2.85,-.6]];
  const shape=new THREE.Shape(outline.map(([x,z])=>new THREE.Vector2(x,z)));
  const hull=new THREE.ExtrudeGeometry(shape,{depth:.85,bevelEnabled:true,bevelSize:.13,bevelThickness:.1,bevelSegments:1,steps:1});hull.rotateX(-Math.PI/2);
  mesh(hull,toon(0x536f72),boat,[0,-.1,0],[1,1,1],true);mesh(box,toon(0xae976e),boat,[0,.8,0],[4.7,.13,1.9]);
  mesh(box,toon(0xd0c5a5),boat,[-1.8,1.5,0],[1.25,1.5,1.55],true);window(s,boat,-1.8,1.65,.8,.6,.55);roof(boat,1.3,1.6,2.25,.5,0x7e8172);
  for(const [x,z] of [[0,-.5],[1,-.5],[0,.5],[1,.5]])crate(boat,x,1.25,z,.8);
  s.updates.push(t=>{boat.position.y=.2+Math.sin(t*1.2)*.08;boat.rotation.z=Math.sin(t*.9)*.016;boat.rotation.x=Math.sin(t*.7)*.018;});
  for(const [x,z] of [[-11,1],[7,1],[-3,-5],[11,-5]]) {
    const y=h(x,z),post=new THREE.Group();post.position.set(x,y,z);s.root.add(post);
    beam(post,[0,0,0],[0,3.3,0],.1,0x5d7069);beam(post,[0,3.3,0],[.5,3.3,0],.08,0x5d7069);
    mesh(box,glow(s),post,[.5,3.0,0],[.32,.45,.32],true);mesh(box,toon(0x566b68),post,[.5,3.28,0],[.45,.1,.45]);lamp(s,post,[.5,2.7,0],13);
  }
  birds(s,[3,7,-1],4);batchStatic(s);return s;
}
function crate(parent,x,y,z,k=1) {
  const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);mesh(box,toon(0xbb9767),g,[0,0,0],[k,k,k],true);
  for(const sign of [-1,1]){
    for(const dx of [-.42,.42])mesh(box,toon(0x8a7855),g,[dx*k,0,sign*k*.51],[.09*k,k,.06*k]);
    for(const dy of [-.42,.42])mesh(box,toon(0x8a7855),g,[0,dy*k,sign*k*.52],[k,.09*k,.06*k]);
    beam(g,[-k*.4,-k*.4,sign*k*.54],[k*.4,k*.4,sign*k*.54],k*.07,0x927b53,false);
  }
}

// Literal dynamic imports also bundle into the single-file offline export.
// Opening one scene no longer parses/evaluates eleven unrelated model modules.
const sceneModules={
  forest:()=>import('./forest-diorama.js').then(m=>m.createBorealForest),
  village:()=>import('./stone-village.js').then(m=>m.createStoneVillage),
  whitehills:()=>import('./white-hills.js').then(m=>m.createWhiteHills),
  snow:()=>import('./alpine-camp.js').then(m=>m.createAlpineCamp),
  coast:()=>import('./chalk-coast.js').then(m=>m.createChalkCoast),
  harbor:()=>import('./modern-harbor.js').then(m=>m.createModernHarbor),
  fishing:()=>import('./fishing-island.js').then(m=>m.createFishingIsland),
  bridge:()=>import('./strait-bridge.js').then(m=>m.createStraitBridge),
  railway:()=>import('./valley-railway.js').then(m=>m.createValleyRailway),
  oasis:()=>import('./oasis-diorama.js').then(m=>m.createDesertOasis),
  tibet:()=>import('./tibetan-diorama.js').then(m=>m.createTibetanHamlet)
};
const moduleJobs=new Map();
export function prefetchScene(id){
  if(!sceneModules[id])return Promise.resolve(null);
  if(!moduleJobs.has(id))moduleJobs.set(id,sceneModules[id]().catch(error=>{moduleJobs.delete(id);throw error;}));
  return moduleJobs.get(id);
}
const kit={entry,terrain,path,grass,grassMaterial,batchStatic,lamp,smoke,mesh,box,sphere,beam,sun};
export const builders=Object.fromEntries(Object.keys(sceneModules).map(id=>[id,async()=>{
  const create=await prefetchScene(id);return create(kit);
}]));
