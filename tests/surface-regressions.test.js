import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {readFileSync} from 'node:fs';
import {cutawayBandHeight,cutawayFloor} from '../src/terrain-cutaway.js';
import {prepareInkSurface,styleIllustration} from '../src/art-direction.js';
import {createChalkCoast} from '../src/chalk-coast.js';
import {sampleWave} from '../src/coast-shape.js';
import {createFishingIsland} from '../src/fishing-island.js';
import {islandHeight,fishingCargoLanding,fishingAccessContains} from '../src/fishing-layout.js';
import {fishingStair} from '../src/fishing-architecture.js';
import {meadowFold,insideMeadowFold} from '../src/meadow-flock.js';

test('ink metadata preserves live position, normal, color and draw-range updates',()=>{
  const source=new THREE.PlaneGeometry(2,2,4,4),mesh=new THREE.Mesh(source,new THREE.MeshToonMaterial());mesh.userData.dynamic=true;
  const positions=source.attributes.position,normals=source.attributes.normal;
  prepareInkSurface(mesh);
  assert.notEqual(mesh.geometry,source);assert.equal(mesh.geometry.attributes.position,positions);assert.equal(mesh.geometry.attributes.normal,normals);
  positions.setZ(0,.7);positions.needsUpdate=true;source.setDrawRange(0,6);
  assert.ok(Math.abs(mesh.geometry.attributes.position.getZ(0)-.7)<1e-6);assert.equal(mesh.geometry.drawRange.count,6);
  assert.ok(!source.hasAttribute('inkSpan'),'the shared source retains no object-specific ink metadata');
});

test('cutaway strata stay ordered even below the sea, with a shared seam at every band',()=>{
  for(const height of [-1.35,-1.24,0,1.25,7.5])for(let x=-12.5;x<=12.5;x+=.25)for(const z of [-12.5,12.5]){
    const band=Array.from({length:5},(_,i)=>cutawayBandHeight(height,x,z,i));
    assert.equal(band[0],height);assert.ok(Math.abs(band[4]-cutawayFloor)<1e-10);
    for(let i=1;i<5;i++)assert.ok(band[i]<band[i-1]-.001,'no inverted thin surface strip');
  }
  for(const file of ['chalk-coast.js','modern-harbor.js'])assert.match(readFileSync(new URL('../src/'+file,import.meta.url),'utf8'),/sideInset:\.035/);
});

function sceneKit(){
  const box=new THREE.BoxGeometry(),sphere=new THREE.SphereGeometry(1,8,6),sun=new THREE.DirectionalLight();sun.position.set(-10,30,10);
  const kit={box,sphere,sun,entry:()=>({root:new THREE.Group(),updates:[],glow:[],lamps:[],light(){}}),terrain(){},grass(){},batchStatic(){},lamp(){},smoke(){}};
  kit.mesh=(geometry,material,parent,position=[0,0,0],scale=[1,1,1])=>{const m=new THREE.Mesh(geometry,material);m.position.set(...position);m.scale.set(...scale);parent.add(m);return m;};
  kit.beam=(parent,a,b,width,color)=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b);return kit.mesh(box,new THREE.MeshToonMaterial({color}),parent,A.clone().add(B).multiplyScalar(.5).toArray(),[width,A.distanceTo(B),width]);};
  return kit;
}

test('actual chalk sea and crest ribbons still move after styling, and end caps stay inside the parcel',()=>{
  const previous=globalThis.document,ctx={beginPath(){},arc(){},fill(){},fillRect(){},createRadialGradient(){return {addColorStop(){}};}};
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
  try{
    const s=createChalkCoast(sceneKit());styleIllustration(s.root);
    const sea=s.root.getObjectByName('chalk-live-sea'),p=sea.geometry.attributes.position;
    for(const update of s.updates)update(0,1/30,.7,0);
    const before=p.array.slice();
    for(const update of s.updates)update(2.4,1/30,.7,0);
    assert.ok(p.array.some((v,i)=>Math.abs(v-before[i])>.01));
    for(const i of [0,225,800])assert.ok(Math.abs(p.getY(i)-sampleWave(p.getX(i),p.getZ(i),2.4,.7).height)<1e-6);
    const crests=s.root.children.filter(o=>o.name==='chalk-live-crest');assert.equal(crests.length,4);
    for(const crest of crests){assert.ok(crest.geometry.drawRange.count>0&&crest.geometry.drawRange.count<=900);assert.ok(crest.geometry.attributes.position.array.some(v=>Math.abs(v)>.1));}
    s.root.updateMatrixWorld(true);let caps=0;
    s.root.traverse(o=>{if(o.name==='chalk-side-endcap'){caps++;const b=new THREE.Box3().setFromObject(o);assert.ok(b.min.z>=-12.500001&&b.max.z<=12.500001);}});
    assert.equal(caps,20);
  }finally{globalThis.document=previous;}
});

test('fishing stairs reserve bare ground and separate each visible tread from its core',()=>{
  const kit=sceneKit();let grassTest;kit.grass=(s,h,predicate)=>{grassTest=predicate;};
  const s=createFishingIsland(kit),st=fishingStair,top=fishingCargoLanding.y+.045,riser=(top-st.bottom)/st.steps;
  s.root.updateMatrixWorld(true);const stair=s.root.getObjectByName('harbour-stone-stair'),cores=stair.children.filter(o=>o.name==='stair-solid-core'),treads=stair.children.filter(o=>o.name==='stair-level-tread');
  assert.equal(cores.length,5);assert.equal(treads.length,5);
  for(let i=0;i<5;i++){
    const core=new THREE.Box3().setFromObject(cores[i]),tread=new THREE.Box3().setFromObject(treads[i]);
    assert.ok(core.max.y<tread.max.y-.06);assert.ok(Math.abs(tread.max.y-(top-i*riser))<1e-6);
    for(let z=st.z-st.width/2;z<=st.z+st.width/2;z+=.12){assert.equal(grassTest(treads[i].position.x,z),false);assert.ok(islandHeight(treads[i].position.x,z)<tread.max.y-.12);}
  }
  assert.equal(fishingAccessContains(fishingCargoLanding.x,fishingCargoLanding.z),true);
  assert.equal(grassTest(fishingCargoLanding.x,fishingCargoLanding.z),false);
  assert.ok(Math.abs(new THREE.Box3().setFromObject(treads[0]).min.x-st.x0)<1e-6,'first tread cannot overlap the upper landing');
});

test('meadow worn soil matches the path, with one continuous mask for color, grass and flowers',()=>{
  const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  assert.match(source,/meadowPathColor=0xc8b787,foldSoil=new THREE.Color\(meadowPathColor\)/);
  assert.match(source,/color.lerp\(foldSoil,meadowFoldWear\(x,z\)\)/);
  assert.match(source,/rand\(\)>foldGrowth.density/);assert.match(source,/foldGrowth.height/);
  assert.match(source,/meadowFoldGrass\(x,z\).density\*\*2/);
  assert.doesNotMatch(source,/insideMeadowFold\(x,z,\.22\)/);
});
