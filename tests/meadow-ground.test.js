import test from 'node:test';
import assert from 'node:assert/strict';
import {meadowFold as f} from '../src/meadow-flock.js';
import {meadowFoldWear,meadowFoldGrass} from '../src/meadow-ground.js';

const cx=(f.minX+f.maxX)/2,cz=(f.minZ+f.maxZ)/2;
test('center and entire gate-to-center route are bare, while all four corners retain outside grass',()=>{
  assert.equal(meadowFoldWear(cx,cz),1);
  for(let t=0;t<=1;t+=.025){
    const x=f.minX+(cx-f.minX)*t,z=f.gateZ+(cz-f.gateZ)*t;
    assert.equal(meadowFoldGrass(x,z).density,0);assert.equal(meadowFoldWear(x,z),1);
  }
  for(const x of [f.minX,f.maxX])for(const z of [f.minZ,f.maxZ]){
    assert.deepEqual(meadowFoldGrass(x,z),{density:1,height:1,wear:0});
    assert.deepEqual(meadowFoldGrass(x+(x<cx?-.2:.2),z+(z<cz?-.2:.2)),{density:1,height:1,wear:0});
  }
});
test('worn ground, grass density and height have no rectangular fence seam or abrupt threshold',()=>{
  const values=[];
  for(let x=cx;x<12;x+=.01){
    const g=meadowFoldGrass(x,cz);assert.ok(g.wear>=0&&g.wear<=1&&g.density>=0&&g.density<=1&&g.height>=.4&&g.height<=1);values.push(g);
  }
  assert.ok(values.some(g=>g.density>.05&&g.density<.9));
  for(let i=1;i<values.length;i++){
    assert.ok(Math.abs(values[i].wear-values[i-1].wear)<.025);
    assert.ok(Math.abs(values[i].density-values[i-1].density)<.025);
  }
  for(const x of [f.minX,f.maxX])for(let z=f.minZ;z<f.maxZ;z+=.1)assert.ok(Math.abs(meadowFoldWear(x-.001,z)-meadowFoldWear(x+.001,z))<.005);
  assert.equal(meadowFoldWear(-8,-8),0);
});
