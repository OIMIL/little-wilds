import test from 'node:test';
import assert from 'node:assert/strict';
import {sunPosition,coastSunPosition,lightBalance} from '../src/daylight-profile.js';
test('midday keeps a high sun with visible lateral illumination',()=>{
  const [x,y,z]=sunPosition(12,true),altitude=Math.atan2(y,Math.hypot(x,z))*180/Math.PI;
  assert.ok(x<-10&&z>10);assert.ok(altitude>45&&altitude<65);
  const b=lightBalance(0,true);assert.ok(b.direct/b.ambient>2.3);
});
test('night and existing scenes retain their previous light balance',()=>{
  assert.deepEqual(lightBalance(1,true),{ambient:1,direct:1});
  assert.deepEqual(lightBalance(0,false),{ambient:1,direct:1});
  assert.deepEqual(sunPosition(22,true),[16,25,-12]);
});
test('coast sunlight follows the reference compass from east through south to west',()=>{
  const dawn=coastSunPosition(6.5),noon=coastSunPosition(12),dusk=coastSunPosition(17.5);
  assert.ok(dawn[2]<-25&&dusk[2]>25);
  assert.ok(noon[0]>20&&Math.abs(noon[2])<1e-8&&noon[1]>30);
  for(let hour=6;hour<=18;hour+=.25)assert.ok(coastSunPosition(hour)[0]>=-1e-8);
  assert.deepEqual(coastSunPosition(22),sunPosition(22));
});
