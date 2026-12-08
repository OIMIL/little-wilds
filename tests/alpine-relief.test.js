import test from 'node:test';
import assert from 'node:assert/strict';
import {alpineRidge,alpineRidgeAt,alpineRawHeight,alpineSnowCoverage,alpineGroundGeometry} from '../src/alpine-relief.js';

test('snow crowns high summits substantially while the forest and lower slopes stay bare',()=>{
  for(let y=0;y<9.2;y+=.11)for(const x of [-12,-6.8,-5.45,0,9])assert.equal(alpineSnowCoverage(x,y,-8,.8),0);
  const peaks=alpineRidge.filter((p,i)=>i>0&&i<alpineRidge.length-1&&p[2]>alpineRidge[i-1][2]&&p[2]>alpineRidge[i+1][2]);
  const capped=peaks.filter(([x,z])=>alpineSnowCoverage(x,alpineRawHeight(x,z),z,.8)>.5);
  assert.ok(capped.length>=4);assert.ok(capped.every(p=>p[2]>9));
  assert.ok(alpineSnowCoverage(-6.8,14.5,-8.8,.8)>.9);
  assert.ok(alpineSnowCoverage(-6.8,14.5,-8.8,6)<.4,'sheer cliffs expose rock even near a snowy summit');
  let snow=0,land=0;
  for(let x=-12.5;x<=12.5;x+=.18)for(let z=-12.5;z<2;z+=.18){const y=alpineRawHeight(x,z);assert.ok(Number.isFinite(y)&&y<16);land++;if(alpineSnowCoverage(x,y,z,1)>.1)snow++;}
  assert.ok(snow/land>.06&&snow/land<.25,'visible snow crowns leave most of the mountains as bare rock');
});

test('major summits have genuine angular crests and deep irregular saddles',()=>{
  const summit=alpineRawHeight(-6.8,alpineRidgeAt(-6.8)[0]),saddle=alpineRawHeight(-6.25,alpineRidgeAt(-6.25)[0]);
  assert.ok(summit-saddle>1.9);
  const epsilon=.005,center=alpineRidgeAt(-6.8)[1];
  const left=(center-alpineRidgeAt(-6.8-epsilon)[1])/epsilon,right=(alpineRidgeAt(-6.8+epsilon)[1]-center)/epsilon;
  assert.ok(left>2&&right< -3,'sharp crest must not be rounded by spline interpolation');
});

test('fractured ground mesh is finite, upward facing, and includes exact summit vertices',()=>{
  const geometry=alpineGroundGeometry(alpineRawHeight,()=>-10),p=geometry.attributes.position,n=geometry.attributes.normal,c=geometry.attributes.color;
  assert.equal(p.count,n.count);assert.equal(c.count,p.count);
  let highest=-Infinity,hasCrest=false;
  for(let i=0;i<p.count;i++){
    assert.ok(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)+n.getX(i)+n.getY(i)+n.getZ(i)));
    assert.ok(n.getY(i)>0);
    highest=Math.max(highest,p.getY(i));
    if(Math.abs(p.getX(i)+6.8)<1e-5&&Math.abs(p.getZ(i)+8.8)<1e-5)hasCrest=true;
  }
  assert.ok(highest>14.8&&highest<15.2&&hasCrest);geometry.dispose();
});
