import test from 'node:test';
import assert from 'node:assert/strict';
import { meadowHomes, meadowFold, meadowFence, meadowBerths, meadowClear, meadowSegmentClear, insideMeadowFold, createMeadowFlock, sheepRadius, meadowSheepScale, meadowSheepGap } from '../src/meadow-flock.js';

function setup(){
  let seed=43;
  const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  const sheep=meadowHomes.map(([x,z],index)=>({x,z,homeX:x,homeZ:z,index,scale:.78*meadowSheepScale,angle:0,mode:'graze',nextChange:3+index*.3,alertUntil:0}));
  return {sheep,flock:createMeadowFlock(sheep,random)};
}
function advance(flock,sheep,seconds,night,metrics={}){
  let crossings=0;
  for(let frame=0;frame<seconds*30;frame++){
    const before=sheep.map(s=>({x:s.x,z:s.z}));flock.tick(1/30,night);
    metrics.peakMoving=Math.max(metrics.peakMoving||0,sheep.filter(s=>s.moving).length);
    metrics.peakOutsideMoving=Math.max(metrics.peakOutsideMoving||0,sheep.filter(s=>s.moving&&!insideMeadowFold(s.x,s.z)).length);
    if(frame<120)metrics.earlyMoving=Math.max(metrics.earlyMoving||0,sheep.filter(s=>s.moving).length);
    for(let i=0;i<sheep.length;i++){
      const s=sheep[i];
      assert.ok(meadowClear(s.x,s.z,s.radius),`sheep ${i} touched fence or scenery at ${s.x},${s.z}`);
      assert.ok(meadowSegmentClear(before[i],s,s.radius),`sheep ${i} crossed a fence`);
      for(let j=0;j<i;j++)assert.ok(Math.hypot(s.x-sheep[j].x,s.z-sheep[j].z)>=s.radius+sheep[j].radius-.00001,`sheep ${i}/${j} overlap`);
      if(insideMeadowFold(before[i].x,before[i].z)!==insideMeadowFold(s.x,s.z)){
        assert.ok(Math.abs(s.x-meadowFold.minX)<.1&&Math.abs(s.z-meadowFold.gateZ)<meadowFold.gateWidth/2-s.radius,'entry must be through gate');crossings++;
      }
    }
  }
  return crossings;
}
test('every reduced-size berth fits inside the proportionally smaller fold without body overlap',()=>{
  const r=sheepRadius(.78*meadowSheepScale);
  for(let i=0;i<meadowBerths.length;i++){
    const a=meadowBerths[i];assert.ok(insideMeadowFold(a.x,a.z)&&meadowClear(a.x,a.z,r));
    for(let j=0;j<i;j++)assert.ok(Math.hypot(a.x-meadowBerths[j].x,a.z-meadowBerths[j].z)>2*r+meadowSheepGap);
  }
  assert.equal(meadowFence.length,6);
  assert.ok(new Set(meadowBerths.map(b=>b.angle)).size===meadowBerths.length,'resting directions should vary');
});
test('eighteen sheep graze, enter through the gate, rest apart and leave through the gate',()=>{
  const {flock,sheep}=setup();advance(flock,sheep,12,false);
  const arrivals={};assert.equal(advance(flock,sheep,90,true,arrivals),18);
  assert.ok(arrivals.earlyMoving>=8,'the flock starts approaching together within four seconds');
  assert.ok(arrivals.peakOutsideMoving>=8,'sheep should approach as a crowd rather than be globally released one at a time');
  assert.ok(sheep.every(s=>s.mode==='settle'),JSON.stringify(sheep.map(s=>({i:s.index,x:s.x,z:s.z,mode:s.mode,goal:s.goal}))));
  const before=sheep.map(s=>[s.x,s.z]);flock.tick(0,false);assert.deepEqual(sheep.map(s=>[s.x,s.z]),before);
  const departures={};assert.equal(advance(flock,sheep,100,false,departures),18);
  assert.ok(departures.peakMoving>=2,'one sheep leaving the gate must not stop others walking inside or back to pasture');
  assert.ok(sheep.every(s=>!insideMeadowFold(s.x,s.z)));
});
test('reversing time during entry keeps mixed-size sheep on the ground and apart',()=>{
  const {sheep}=setup();sheep.forEach((s,i)=>{s.scale=(i%5===0?.56:.64+(i%4)*.045)*meadowSheepScale;});
  const flock=createMeadowFlock(sheep,()=>.45);
  for(const [seconds,night]of [[18,true],[8,false],[30,true],[40,false]])advance(flock,sheep,seconds,night);
});
