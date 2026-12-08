import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {readFileSync} from 'node:fs';
import {sampleFishingWater,sampleAlpineWater,fishingSurfCycle} from '../src/water-motion.js';
import {shoreSegments,createFishingSurf} from '../src/shore-surf.js';
import {islandDistance,islandRawHeight} from '../src/fishing-layout.js';
import {styleIllustration} from '../src/art-direction.js';
import {createAlpineCamp} from '../src/alpine-camp.js';

test('ocean and lake normals agree with their real displacement, including still-air ripples',()=>{
  for(const sample of [sampleFishingWater,sampleAlpineWater])for(const w of [0,.38,1])for(const [x,z,t]of [[-7.3,4.2,0],[2.1,8,1.8],[6.7,-5,4.1]]){
    const h=.00001,wave=sample(x,z,t,w),dx=(sample(x+h,z,t,w).height-sample(x-h,z,t,w).height)/(2*h),dz=(sample(x,z+h,t,w).height-sample(x,z-h,t,w).height)/(2*h);
    assert.ok(Math.abs(wave.dx-dx)<1e-8&&Math.abs(wave.dz-dz)<1e-8);
    assert.notEqual(wave.height,sample(x,z,t+1,w).height);
  }
});
test('alpine waves stay calm, with small physical relief even in strong wind',()=>{
  let lo=Infinity,hi=-Infinity,maxSlope=0;
  for(let t=0;t<8;t+=.3)for(let x=0;x<12;x+=.4)for(let z=5;z<12;z+=.7){const p=sampleAlpineWater(x,z,t,1);lo=Math.min(lo,p.height);hi=Math.max(hi,p.height);maxSlope=Math.max(maxSlope,Math.hypot(p.dx,p.dz));}
  assert.ok(lo>=.64&&hi<=.80&&hi-lo>.12);assert.ok(maxSlope<.1);
});
test('surf has moving crests, timed impact/backwash, breaks and a quieter harbour',()=>{
  const samples=Array.from({length:100},(_,i)=>fishingSurfCycle(-8,-5,i*.1,.38));
  assert.ok(samples.some(s=>s.offset>1.3&&s.crestAlpha>.1));assert.ok(samples.some(s=>s.offset<.1&&s.impact>.5));assert.ok(samples.some(s=>s.crestAlpha<.03));
  const bay=fishingSurfCycle(2.3,3.1,2,.38),open=fishingSurfCycle(-8,-5,2,.38);assert.ok(bay.exposure<open.exposure*.5);
  assert.notEqual(samples[20].offset,fishingSurfCycle(-8,-5,2,.38,1).offset);
});
test('contour foam hugs the actual concave shore rather than a radial approximation',()=>{
  const segments=shoreSegments(islandDistance);assert.ok(segments.length>240&&segments.length<1000);
  for(const pair of segments)for(const p of pair){
    assert.ok(Math.abs(islandDistance(p.x,p.z))<.001);
    assert.ok(Math.abs(Math.hypot(p.nx,p.nz)-1)<1e-8);
    assert.ok(islandDistance(p.x+p.nx*.04,p.z+p.nz*.04)>0);
    assert.ok(islandDistance(p.x-p.nx*.04,p.z-p.nz*.04)<0);
  }
  assert.ok(segments.some(pair=>pair.some(p=>p.x>0&&p.z>2)),'includes the recessed harbour bank');
});
test('all four surf layers animate after illustration styling, fade individually and remain inside the parcel',()=>{
  const root=new THREE.Group(),surf=createFishingSurf(root,islandDistance,islandRawHeight);styleIllustration(root);
  const meshes=surf.group.children.filter(o=>o.isMesh&&!o.isInstancedMesh);assert.equal(meshes.length,4);
  for(const mesh of meshes){
    const position=mesh.geometry.attributes.position,alpha=mesh.geometry.attributes.foamAlpha,before=position.array.slice();
    surf.update(1.6,1/30,.7);
    assert.ok(position.array.some((v,i)=>Math.abs(v-before[i])>.001));
    assert.ok(alpha.array.some(v=>v>.05));assert.ok(alpha.array.some(v=>v<.025));
    assert.equal(mesh.userData.noInk,true);assert.equal(mesh.material.depthWrite,false);
    for(let i=0;i<position.count;i++){assert.ok(Number.isFinite(position.getY(i)));assert.ok(Math.abs(position.getX(i))<=12.46001&&Math.abs(position.getZ(i))<=12.46001);}
    surf.update(0,0,.38);
  }
  assert.equal(surf.group.getObjectByName('fishing-foam-fringe').count,surf.segments.length);
  const day=meshes[0].material.color.getHex();surf.light(1);assert.notEqual(meshes[0].material.color.getHex(),day);surf.light(0);assert.equal(meshes[0].material.color.getHex(),day);
  const source=readFileSync(new URL('../src/ink-detail.js',import.meta.url),'utf8');assert.match(source,/grass\|\|mist\|\|object.userData.noInk/);
});

test('the real alpine surface and both water edges keep moving together after styling',()=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
  try{
    const kit={entry:()=>({root:new THREE.Group(),updates:[],glow:[],lamps:[],light(){}}),terrain(){},grass(){},batchStatic(){},path(){},lamp(){}};
    const s=createAlpineCamp(kit);styleIllustration(s.root);
    const lake=s.root.getObjectByName('alpine-live-lake'),p=lake.geometry.attributes.position,n=lake.geometry.attributes.normal,before=p.array.slice();
    for(const update of s.updates)update(1.9,1/30,.7,0);
    assert.ok(p.array.some((v,i)=>Math.abs(v-before[i])>.02));
    for(const i of [0,150,800]){
      const wave=sampleAlpineWater(p.getX(i),p.getZ(i),1.9,.7),len=Math.hypot(wave.dx,1,wave.dz);
      assert.ok(Math.abs(p.getY(i)-wave.height)<1e-6);assert.ok(Math.abs(n.getX(i)+wave.dx/len)<1e-6);
    }
    const edges=s.root.children.filter(o=>o.name==='alpine-live-water-edge');assert.equal(edges.length,2);
    for(const edge of edges){
      assert.equal(edge.userData.dynamic,true);const ep=edge.geometry.attributes.position;
      for(let i=0;i<ep.count;i++)assert.ok(Math.abs(ep.getY(i)-(i%6===0||i%6===1||i%6===3?sampleAlpineWater(ep.getX(i),ep.getZ(i),1.9,.7).height:-.43))<1e-6);
    }
  }finally{globalThis.document=previous;}
});
