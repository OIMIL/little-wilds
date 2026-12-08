import test from 'node:test';
import assert from 'node:assert/strict';
import {coastCottages,coastTower,coastCurve,createCoastPaths,cottageClearance} from '../src/coast-layout.js';

test('all coast paths, including both edges, clear every rotated cottage foundation',()=>{
  for(const path of createCoastPaths()){
    const curve=coastCurve(path.points);
    for(let i=0;i<=350;i++){
      const q=curve.getPoint(i/350),tangent=curve.getTangent(i/350);
      for(const side of [-1,0,1]){
        const x=q.x-tangent.z*path.width*.5*side,z=q.z+tangent.x*path.width*.5*side;
        for(const cottage of coastCottages)assert.ok(cottageClearance(cottage,x,z)>.02,'road intersects a cottage');
        assert.ok(Math.hypot(x-coastTower.x,z-coastTower.z)>1.05,'road intersects lighthouse base');
      }
    }
  }
});
