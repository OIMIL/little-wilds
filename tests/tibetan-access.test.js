import test from 'node:test';
import assert from 'node:assert/strict';
import {tibetanBridge,tibetanBridgeDeckY,tibetanCrossingPoint,tibetanCrossingLocal,tibetanCrossingDistance,tibetanRiverX,tibetanWaterY,tibetanWaterDistance,tibetanHeight,tibetanRawHeight,tibetanMountainHeight,tibetanRoadSamples,tibetanRoadClip,tibetanGroundTopology,tibetanFlagRows,tibetanSnowRemnants,tibetanRemnantSnow,tibetanCourtyard,tibetanPolygonDistance,tibetanAlpineCover,tibetanHomes,tibetanShrine} from '../src/tibetan-layout.js';

test('wood bridge crosses the local water flow at a right angle, with ends on opposite banks',()=>{
  const p=tibetanBridge,slope=(tibetanRiverX(p.z+.04)-tibetanRiverX(p.z-.04))/.08;
  assert.ok(Math.abs(Math.cos(p.a)*slope-Math.sin(p.a))<1e-10);
  const ends=[-1,1].map(side=>tibetanCrossingPoint(p,side*p.half));
  assert.ok((ends[0].x-tibetanRiverX(ends[0].z))*(ends[1].x-tibetanRiverX(ends[1].z))<0);
  for(const q of ends)assert.ok(tibetanWaterDistance(q.x,q.z)>.7);
});

test('crossing placement, supports and route endpoints share the same orthonormal local frame',()=>{
  for(const p of [tibetanBridge])for(const u of [-p.half,0,p.half])for(const v of [-.3,0,.3]){
    const q=tibetanCrossingPoint(p,u,v),local=tibetanCrossingLocal(p,q.x,q.z);
    assert.ok(Math.abs(local.u-u)<1e-10);assert.ok(Math.abs(local.v-v)<1e-10);
  }
});

test('both wood bridge aprons meet their deck with only the specified small paving step',()=>{
  for(const [p,deck,step]of [[tibetanBridge,tibetanBridgeDeckY,.04]]){
    const heights=[-1,1].map(side=>{const q=tibetanCrossingPoint(p,side*p.half);return tibetanHeight(q.x,q.z);});
    assert.ok(Math.abs(heights[0]-heights[1])<1e-8);
    assert.ok(Math.abs(deck-heights[0]-step)<1e-8);
  }
  assert.ok(tibetanBridgeDeckY-tibetanWaterY(tibetanBridge.z)>.35);
});

test('roads stay out of the water and off the wood crossing deck',()=>{
  for(const p of [tibetanBridge]){
    assert.ok(tibetanRoadClip(p.x,p.z)>0);
    assert.ok(tibetanCrossingDistance(p,p.x,p.z)<0);
  }
  for(const z of [-5,0,3,9])assert.ok(tibetanRoadClip(tibetanRiverX(z),z)>0);
});

test('graded main roads follow their elevation profiles instead of plunging into gullies',()=>{
  let maxError=0;
  for(const p of tibetanRoadSamples){
    assert.ok(Number.isFinite(tibetanHeight(p.x,p.z)));
    if(tibetanCrossingDistance(tibetanBridge,p.x,p.z)<.4)continue;
    const error=Math.abs(tibetanHeight(p.x,p.z)-p.y);maxError=Math.max(maxError,error);
  }
  assert.ok(maxError<.18,`Road/ground mismatch: ${maxError}`);
});

test('former branching gullies no longer incise the continuous foothill terrain',()=>{
  const sections=[[-4.15,-4.55],[-3.2,.4],[-3.3,3.7],[-1.6,5.3],[-8.1,-.2],[-6.6,.9],[-4.7,1.8],[-3.27,2.65]];
  for(const [x,z]of sections)for(const dx of [-.4,0,.4]){
    assert.ok(tibetanWaterDistance(x+dx,z)>2.4);
    assert.ok(tibetanRawHeight(x+dx,z)>=tibetanMountainHeight(x+dx,z)-1e-8);
  }
  const heights=[...sections,[-10.1,-2],[-5.6,-2]].map(([x,z])=>tibetanRawHeight(x,z));
  assert.ok(Math.max(...heights)-Math.min(...heights)>1,'Foothills retain broad relief');
  assert.ok(tibetanRoadClip(-2.2375,4.7)<0,'Former culvert no longer clips a hole in the path');
});

test('continuous terrain topology retains crossing aprons and finite road/river heights',()=>{
  const mesh=tibetanGroundTopology(true);assert.ok(mesh.vertices.length>1000);assert.ok(mesh.faces.length>1000);
  for(const [x,z]of mesh.vertices){assert.ok(Math.abs(x)<=12.5&&Math.abs(z)<=12.5);assert.ok(Number.isFinite(tibetanHeight(x,z)));}
  for(const face of mesh.faces)assert.ok(face.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.vertices.length));
});

test('flag spans stay short and behind the principal courtyard, never across the pasture',()=>{
  for(const {a,b}of tibetanFlagRows){
    assert.ok(Math.hypot(...a.map((v,i)=>v-b[i]))<3.4);
    for(let i=0;i<=20;i++){
      const t=i/20,x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t;
      assert.ok(x>0&&z< -2.6);
      assert.ok(tibetanPolygonDistance(tibetanCourtyard.polygon,x,z)>0);
    }
  }
});

test('snow remnants leave most lowland ground open and remain away from the main entry',()=>{
  assert.ok(tibetanSnowRemnants.length<=12);
  let snowArea=0,foregroundSnow=0,foregroundCount=0;
  for(let x=-12;x<12;x+=.2)for(let z=-3;z<12;z+=.2){
    const cover=tibetanRemnantSnow(x,z);snowArea+=cover*.04;
    if(z>5){foregroundSnow+=cover;foregroundCount++;}
  }
  assert.ok(snowArea<15,`Lowland snow area ${snowArea}`);
  assert.ok(foregroundSnow/foregroundCount<.04);
  assert.equal(tibetanRemnantSnow(3,4.3),0);
});

test('stone courtyard has no overpainted dirt loops',()=>{
  for(const [x,z]of [[3,1.4],[2.55,.3],[3.8,-.1]])assert.ok(tibetanRoadClip(x,z)>0);
});

test('alpine habitat extends across the lowlands and excludes snow, steep slopes and structures',()=>{
  const counts=[0,0,0,0];
  for(let x=-12;x<12;x+=.5)for(let z=-10;z<12;z+=.5){
    const cover=tibetanAlpineCover(x,z);assert.ok(cover>=0&&cover<=1);
    if(cover>.15)counts[(x>0?1:0)+(z>0?2:0)]++;
  }
  assert.ok(counts.every(n=>n>15),`Habitat is not confined to old left meadow: ${counts}`);
  for(const p of [...tibetanHomes,tibetanShrine])assert.equal(tibetanAlpineCover(p.x,p.z),0);
  assert.equal(tibetanAlpineCover(3,1),0);
  assert.equal(tibetanAlpineCover(-8,-9.2),0);
  assert.equal(tibetanAlpineCover(-8,3,1.5,1.5),0);
  assert.equal(tibetanAlpineCover(tibetanRiverX(2),2),0);
});
