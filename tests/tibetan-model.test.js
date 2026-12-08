import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createTibetanHamlet} from '../src/tibetan-diorama.js';
import {tibetanBridge,tibetanHeight,tibetanRemnantSnow,tibetanWaterDistance} from '../src/tibetan-layout.js';

test('complete model constructs with continuous pasture, alpine vegetation and moving grounded yaks',async()=>{
  // Canvas drawing is irrelevant to these geometry assertions. This fixture
  // does not create a browser, render an image or claim a visual acceptance.
  const previousDocument=globalThis.document;
  globalThis.document={createElement(name){
    assert.equal(name,'canvas');
    return {width:0,height:0,getContext(){return {fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}};}};
  }};
  let model;const grassLayers=[];
  try{
    model=await createTibetanHamlet({
      entry:()=>({root:new THREE.Group(),updates:[],glow:[],lamps:[]}),
      batchStatic(){},grass(scene,height,filter,count,tint,size){grassLayers.push({filter,count,size});},lamp(){}
    });
  }finally{if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;}
  const wood=model.root.getObjectByName('tibetan-supported-stream-bridge');
  const stone=model.root.getObjectByName('tibetan-open-stone-pasture-culvert');
  assert.ok(wood);assert.equal(stone,undefined);assert.equal(model.root.userData.details.culverts,0);
  assert.ok(Math.abs(wood.rotation.y-tibetanBridge.a)<1e-12);
  const cushions=[],shrubs=[];model.root.traverse(o=>{if(o.name==='tibetan-alpine-cushion-plant')cushions.push(o);if(o.name==='tibetan-wind-clipped-alpine-scrub')shrubs.push(o);});
  assert.ok(cushions.length>25,`Only ${cushions.length} cushion groups`);
  assert.ok(shrubs.length>35,`Only ${shrubs.length} scrub groups`);
  for(const p of cushions){
    assert.ok(Math.abs(p.position.y-tibetanHeight(p.position.x,p.position.z)+.018)<1e-8);
    assert.ok(tibetanRemnantSnow(p.position.x,p.position.z)<.09);
    assert.ok(tibetanWaterDistance(p.position.x,p.position.z)>.7);
  }
  assert.equal(grassLayers.length,2);assert.ok(grassLayers.every(layer=>layer.size<=.13));
  const grassRegions=[0,0,0,0];
  for(let x=-12;x<12;x+=.6)for(let z=-10;z<12;z+=.6)if(grassLayers[0].filter(x,z))grassRegions[(x>0?1:0)+(z>0?2:0)]++;
  assert.ok(grassRegions.every(n=>n>10),`Grass not distributed around the scene: ${grassRegions}`);
  const terrain=model.root.getObjectByName('tibetan-connected-snow-massif-and-rock-shelves');
  assert.equal(terrain.geometry.getAttribute('snowCoverage').count,terrain.geometry.getAttribute('position').count);
  model.root.traverse(object=>{
    const p=object.geometry?.getAttribute('position');if(!p)return;
    for(let i=0;i<p.array.length;i++)assert.ok(Number.isFinite(p.array[i]),`Non-finite vertex in ${object.name}`);
  });
  const animals=[];model.root.traverse(o=>{if(o.name==='tibetan-shaggy-yak')animals.push(o);});
  assert.equal(animals.length,7);
  const before=animals.map(a=>a.position.clone());
  for(let frame=1;frame<=240;frame++)for(const update of model.updates)update(frame*.1,.1,.38,0);
  const moving=animals.filter((a,i)=>Math.hypot(a.position.x-before[i].x,a.position.z-before[i].z)>.15);
  assert.ok(moving.length>=4,`Only ${moving.length} yaks moved beyond 15 cm`);
  for(const a of animals)assert.ok(Math.abs(a.position.y-tibetanHeight(a.position.x,a.position.z)-.025)<1e-8);
});
