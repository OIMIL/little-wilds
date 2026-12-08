import test from 'node:test';
import assert from 'node:assert/strict';
import {coastEdge,shoreX,strata,layerY,rockFront,coastGround,sampleWave} from '../src/coast-shape.js';

test('chalk beds remain finite and ordered along the whole curved shore',()=>{
  for(let z=-12.5;z<=12.5;z+=.125){
    assert.ok(shoreX(z)<12.4&&shoreX(z)>coastEdge(z));
    for(let k=0;k<strata.length-1;k++){
      assert.ok(layerY(z,k+1)>layerY(z,k));
      for(const up of [0,1])assert.ok(Number.isFinite(rockFront(z,k,up)));
    }
    assert.ok(coastGround(coastEdge(z)-.4,z)>4.5);
    assert.ok(coastGround(shoreX(z),z)<-.9);
  }
});
test('animated surface normals match the wave geometry derivatives',()=>{
  const e=.0001;
  for(const [x,z,t,wind]of [[4,-8,0,0],[7.3,3.5,4,.38],[11,11,17,1]]){
    const w=sampleWave(x,z,t,wind);
    const dx=(sampleWave(x+e,z,t,wind).height-sampleWave(x-e,z,t,wind).height)/(2*e);
    const dz=(sampleWave(x,z+e,t,wind).height-sampleWave(x,z-e,t,wind).height)/(2*e);
    assert.ok(Math.abs(w.dx-dx)<1e-6);assert.ok(Math.abs(w.dz-dz)<1e-6);
  }
});
test('wind strengthens the swell without losing a bounded waterline',()=>{
  let calm=0,strong=0;
  for(let t=0;t<30;t+=.1){
    const a=sampleWave(6,2,t,0),b=sampleWave(6,2,t,1);calm+=(a.height-.08)**2;strong+=(b.height-.08)**2;
    assert.ok(b.height>-.36&&b.height<.52);assert.ok(Number.isFinite(b.dx)&&Number.isFinite(b.dz));
  }
  assert.ok(strong>calm*5);
});
test('sea overlaps a submerged rock toe all along the coast, even at low wave troughs',()=>{
  for(let z=-12.5;z<=12.5;z+=.25){
    assert.ok(shoreX(z)<rockFront(z,0,0)-.1);
    for(let t=0;t<12;t+=.4)assert.ok(sampleWave(shoreX(z),z,t,1).height>layerY(z,0)+.1);
  }
});
