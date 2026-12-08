import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {harbor,containerManifest,harborCycle,truckPose,roadLength,createHarborTraffic} from '../src/harbor-layout.js';
import {createModernHarbor} from '../src/modern-harbor.js';
import {readFileSync} from 'node:fs';

test('modern port has dense, separated yard stacks and a single animated cargo slot',()=>{
  const {yard,ship}=containerManifest();
  assert.ok(yard.length>=60&&ship.length>=40);
  const keys=new Set();
  for(const p of yard){
    assert.ok(Math.abs(p.x)+.95<12.5&&p.z> -12&&p.z< -5.7);
    const key=[p.x,p.z,p.level].join('/');assert.ok(!keys.has(key));keys.add(key);
  }
  assert.ok(!ship.some(p=>p.x===harbor.loaderX&&p.z===0&&p.level===2));
  assert.ok(ship.some(p=>p.x===harbor.loaderX&&p.z===0&&p.level===1));
});
test('loader raises before traversing, lands on the trailer and releases before the truck departs',()=>{
  for(let t=0;t<harbor.cycleSeconds;t+=.05){
    const p=harborCycle(t);
    assert.ok(Number.isFinite(p.hookY+p.trolleyZ));
    if(p.trolleyZ>harbor.dockZ+.02&&p.trolleyZ<harbor.shipZ-.02)assert.ok(p.hookY>=7.39);
  }
  assert.ok(Math.abs(harborCycle(72*.60).hookY-.4-(harbor.quayY+.925))<1e-8);
  for(let d=0;d<roadLength;d+=.05){const p=truckPose(d);assert.ok(Math.abs(p.x)<=10.31&&p.z>=-3.96&&p.z<.01);}
});
test('modern port models and animation stay finite and pause without advancing',()=>{
  const entry=()=>({root:new THREE.Group(),updates:[],glow:[],lamps:[],clock:0,light(){},tick(dt,w,n){this.clock+=dt;for(const update of this.updates)update(this.clock,dt,w,n);}});
  const s=createModernHarbor({entry,terrain(){},batchStatic(){},lamp(){},smoke(){}});
  assert.equal(s.root.userData.modernHarbor.shoreCranes,3);
  assert.equal(s.root.userData.modernHarbor.trucks,3);
  for(let i=0;i<90;i++){s.tick(1,1,1);s.root.traverse(o=>{
    assert.ok(Number.isFinite(o.position.x+o.position.y+o.position.z+o.rotation.y));
    if(o.userData.hoistCable){const hook=o.parent.children.find(c=>c.userData.spreader);assert.ok(Math.abs(o.position.y+o.scale.y/2)<1e-8);assert.ok(Math.abs(o.position.y-o.scale.y/2-hook.position.y)<1e-8);}
  });}
  const before=s.clock;s.tick(0,.38,0);assert.equal(s.clock,before);
});
function separated(a,b){
  for(const polygon of [a,b])for(let i=0;i<polygon.length;i++){
    const p=polygon[i],q=polygon[(i+1)%polygon.length],axis=[q[1]-p[1],p[0]-q[0]];
    const aa=a.map(v=>v[0]*axis[0]+v[1]*axis[1]),bb=b.map(v=>v[0]*axis[0]+v[1]*axis[1]);
    if(Math.max(...aa)<Math.min(...bb)||Math.max(...bb)<Math.min(...aa))return true;
  }
  return false;
}
function footprint(p){return [[-1.40,-.51],[1.50,-.51],[1.50,.51],[-1.40,.51]].map(([x,z])=>[p.x+(x*p.fx-z*p.fz)*p.scale,p.z+(x*p.fz+z*p.fx)*p.scale]);}
test('drivers queue behind the loading lorry and keep swept bodies apart through many complete trips',()=>{
  const traffic=createHarborTraffic();let before=traffic.step(0),queued=false,independent=false;
  for(let i=0;i<36000;i++){
    const state=traffic.step(.05),shapes=state.vehicles.map(footprint);
    if(state.vehicles[0].speed>.01)assert.ok(state.loading.onTruck&&!state.loading.attached&&state.loading.hookY>=7.39,'carrier waits until the spreader is raised clear');
    for(let a=0;a<3;a++){
      assert.ok(Math.hypot(state.vehicles[a].x-before.vehicles[a].x,state.vehicles[a].z-before.vehicles[a].z)<.082,'no timed reset or position jump');
      for(let b=a+1;b<3;b++)assert.ok(separated(shapes[a],shapes[b]),`body collision at ${(i*.05).toFixed(2)}s`);
    }
    if(!state.driving&&state.vehicles.slice(1).some(v=>v.speed<.01))queued=true;
    if(state.vehicles.some(v=>v.speed>.5)&&state.vehicles.some(v=>v.speed<.01))independent=true;
    before=state;
  }
  assert.ok(before.lap>10,'loading lorry returns and loads again');assert.ok(queued&&independent);
});
test('turning lorry envelopes clear the actual low-level port geometry and ground boundaries',()=>{
  const entry=()=>({root:new THREE.Group(),updates:[],glow:[],lamps:[],tick(dt,w,n){for(const update of this.updates)update(0,dt,w,n);}});
  const s=createModernHarbor({entry,terrain(){},batchStatic(){},lamp(){},smoke(){}});
  s.root.updateMatrixWorld(true);
  const obstacles=[];
  function hull(points){
    const p=points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]),cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
    const lower=[],upper=[];
    for(const q of p){while(lower.length>=2&&cross(lower.at(-2),lower.at(-1),q)<=0)lower.pop();lower.push(q);}
    for(const q of [...p].reverse()){while(upper.length>=2&&cross(upper.at(-2),upper.at(-1),q)<=0)upper.pop();upper.push(q);}
    return lower.slice(0,-1).concat(upper.slice(0,-1));
  }
  s.root.traverse(o=>{
    if(!o.isMesh)return;
    for(let p=o;p&&p!==s.root;p=p.parent)if(p.userData.dynamic)return;
    o.geometry.computeBoundingBox();const b=o.geometry.boundingBox,vertices=[];
    for(let i=0;i<8;i++)vertices.push(new THREE.Vector3(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z).applyMatrix4(o.matrixWorld));
    const points=[],lo=harbor.quayY+.04,hi=harbor.quayY+1.3;
    for(let i=0;i<8;i++){
      const a=vertices[i];if(a.y>=lo&&a.y<=hi)points.push([a.x,a.z]);
      for(const bit of [1,2,4])if(!(i&bit)){
        const c=vertices[i|bit];for(const y of [lo,hi])if((a.y-y)*(c.y-y)<0){const v=a.clone().lerp(c,(y-a.y)/(c.y-a.y));points.push([v.x,v.z]);}
      }
    }
    if(points.length>=3){const poly=hull(points);if(poly.length>=3)obstacles.push(poly);}
  });
  for(let d=0;d<roadLength;d+=.025){
    const p={...truckPose(d),scale:1},body=footprint(p);
    for(const [x,z]of body)assert.ok(Math.abs(x)<12.35&&z<2.40&&z>-5.6,'body stays within the clear apron');
    for(const obstacle of obstacles)assert.ok(separated(body,obstacle),`fixed geometry collision at route ${d.toFixed(2)}: ${JSON.stringify(obstacle)}`);
  }
});
test('twelve unique scene icons are inline linear SVGs, never platform-dependent emoji',()=>{
  const html=readFileSync(new URL('../collection.html',import.meta.url),'utf8');
  const icons=[...html.matchAll(/<svg data-icon="([^"]+)"[^>]*>([\s\S]*?)<\/svg>/g)];
  assert.equal(icons.length,12);assert.equal(new Set(icons.map(m=>m[1])).size,12);
  for(const icon of icons){assert.match(icon[0],/aria-hidden="true"/);assert.match(icon[2],/<path/);assert.ok(!/fill="(?!none)/.test(icon[0]));}
  const css=readFileSync(new URL('../src/collection.css',import.meta.url),'utf8');
  assert.match(css,/\.scene-symbol svg\{[^}]*fill:none;stroke:currentColor;stroke-width:1\.55/);
});
