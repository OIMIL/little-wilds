import test from 'node:test';
import assert from 'node:assert/strict';
import {CatmullRomCurve3,Vector3} from 'three';
import {createVillageSites,createTownLand,localPoint,footprintDistance,townLanes,towerSite} from '../src/village-layout.js';

test('seventeen smaller stone houses have reproducible, diverse silhouettes',()=>{
  const a=createVillageSites();assert.equal(a.length,17);assert.deepEqual(a,createVillageSites());
  assert.equal(new Set(a.map(p=>p.name)).size,17);
  assert.equal(new Set(a.map(p=>p.roof)).size,5);
  assert.ok(new Set(a.map(p=>p.kind)).size>=12);
  for(const p of a)assert.ok(p.scale>=.58&&p.scale<=.64);
  assert.ok(Math.max(...a.map(p=>p.angle))-Math.min(...a.map(p=>p.angle))>Math.PI);
});
test('rotated foundations are grounded, contained and separated',()=>{
  const sites=createVillageSites(),land=createTownLand(sites);
  for(const p of sites){
    assert.ok(Math.abs(land(p.x,p.z)-(p.y-.07))<.001);
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const corner=localPoint(p,sx*p.w/2,sz*p.d/2);
      assert.ok(Math.abs(corner.x)<12&&Math.abs(corner.z)<12);
      assert.ok(Math.abs(land(corner.x,corner.z)-(p.y-.07))<.035);
      for(const other of sites)if(other!==p)assert.ok(footprintDistance(other,corner.x,corner.z)>.15,`${p.name} overlaps ${other.name}`);
    }
    assert.ok(Math.hypot(p.x-towerSite.x,p.z-towerSite.z)>2.4);
  }
});
test('three contour lanes and the ascending spine provide real hill relief',()=>{
  const land=createTownLand();assert.equal(townLanes.length,4);
  assert.ok(land(0,-10)-land(0,11)>4);
  for(const lane of townLanes)for(const [x,z]of lane.points)assert.ok(Number.isFinite(land(x,z)));
  for(let x=-12;x<=12;x++)for(let z=-12;z<=12;z++)assert.ok(land(x,z)>.1);
});
test('the full curved streets clear every rotated house foundation',()=>{
  const sites=createVillageSites();
  for(const lane of townLanes){
    const curve=new CatmullRomCurve3(lane.points.map(([x,z])=>new Vector3(x,0,z)));
    for(const q of curve.getPoints(400))for(const p of sites)assert.ok(footprintDistance(p,q.x,q.z,lane.width/2)>0,`street crosses ${p.name}`);
  }
});
