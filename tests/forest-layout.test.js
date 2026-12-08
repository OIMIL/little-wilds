import test from 'node:test';
import assert from 'node:assert/strict';
import {createForestLayout,forestHeight,creekX,creekWidth,creekLevel,cabinSite,cabinY,inCabinClearing} from '../src/forest-layout.js';

test('the dense parcel preserves the stream and cabin clearing',()=>{
  const {trees}=createForestLayout();assert.equal(trees.length,188);
  for(let i=0;i<trees.length;i++){
    const t=trees[i];assert.ok(Math.abs(t.x)<12.5&&Math.abs(t.z)<12.5);
    assert.ok(Math.abs(t.x-creekX(t.z))>creekWidth(t.z)+.87);
    assert.ok(!inCabinClearing(t.x,t.z,.3));
    for(let j=0;j<i;j++)assert.ok(Math.hypot(t.x-trees[j].x,t.z-trees[j].z)>=1.039);
  }
});
test('the terrain has real relief, a descending stream and a grounded cabin',()=>{
  const heights=[];
  for(let x=-12.5;x<=12.5;x+=.5)for(let z=-12.5;z<=12.5;z+=.5)heights.push(forestHeight(x,z));
  assert.ok(Math.max(...heights)-Math.min(...heights)>5);
  assert.ok(Math.min(...heights)>0);
  for(let z=-12.5;z<12.5;z+=.1){assert.ok(creekLevel(z)>=creekLevel(z+.1));assert.ok(forestHeight(creekX(z),z)<creekLevel(z));}
  for(const dx of [-.65,.65])for(const dz of [-.65,.65])assert.ok(Math.abs(forestHeight(cabinSite.x+dx,cabinSite.z+dz)-(cabinY-.06))<.02);
});
test('tree ages, heights and shapes vary reproducibly',()=>{
  const a=createForestLayout(),b=createForestLayout();assert.deepEqual(a,b);
  assert.equal(new Set(a.trees.map(t=>t.seed)).size,a.trees.length);
  assert.equal(new Set(a.trees.map(t=>t.age)).size,3);
  assert.ok(Math.max(...a.trees.map(t=>t.height))-Math.min(...a.trees.map(t=>t.height))>3.5);
});
