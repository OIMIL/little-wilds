import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {inkDeviceProfile,adaptivePixelRatio} from '../src/ink-profile.js';
import {setIllustrationViewport,illustrationInkViewport,styleIllustration,setIllustrationSettings,illustrationInkSettings} from '../src/art-direction.js';
import {migrateQualitySettings,normalizeQualitySettings,qualityDefaults} from '../src/quality-settings.js';

test('phones get thinner, lighter and more selective ink without device-name detection',()=>{
  const phone=inkDeviceProfile(390,844,3),tablet=inkDeviceProfile(768,1024,2),desktop=inkDeviceProfile(1280,720,2);
  assert.ok(phone.widthScale<.7&&phone.opacity<.8&&phone.detailOpacity<.7);
  assert.ok(phone.creaseScale>desktop.creaseScale&&phone.featureMin>desktop.featureMin&&phone.featureMax>desktop.featureMax);
  assert.ok(phone.widthScale<tablet.widthScale&&tablet.widthScale<=desktop.widthScale);
  assert.equal(desktop.widthScale,1);assert.equal(desktop.detailOpacity,1);
  assert.deepEqual(inkDeviceProfile(844,390,3),phone,'orientation alone does not change ink');
  const before=inkDeviceProfile(699,800,2),after=inkDeviceProfile(701,800,2);
  assert.ok(Math.abs(before.widthScale-after.widthScale)<.01,'no abrupt breakpoint');
});

test('automatic sampling uses high-DPI phone screens and caps large-screen cost; manual settings remain exact',()=>{
  assert.equal(adaptivePixelRatio(390,844,3),3);
  assert.equal(adaptivePixelRatio(390,844,1),2);
  assert.equal(adaptivePixelRatio(1280,720,2),2);
  for(const [w,h]of [[768,1024],[1280,720],[1920,1080]]){
    const ratio=adaptivePixelRatio(w,h,3);assert.ok(ratio>=1&&ratio<=3);assert.ok(w*h*ratio*ratio<3_740_000);
  }
  for(const manual of [1,1.5,2])assert.equal(adaptivePixelRatio(390,844,3,manual),manual);
  for(const value of Object.values(inkDeviceProfile(NaN,0,Infinity)))assert.ok(Number.isFinite(value));
  assert.ok(Number.isFinite(adaptivePixelRatio(NaN,0,Infinity)));
});

test('device uniforms update cached shells and drawn ink but never mutate the selected detail level',()=>{
  const root=new THREE.Group(),shellMaterial=new THREE.MeshBasicMaterial({side:THREE.BackSide});
  const pencil=new THREE.LineBasicMaterial({color:0x394258,opacity:.6,transparent:true});
  const foam=new THREE.LineBasicMaterial({color:0xf9fff0,opacity:.7,transparent:true});
  root.add(new THREE.Mesh(new THREE.BoxGeometry(),shellMaterial),new THREE.Line(new THREE.BufferGeometry(),pencil),new THREE.Line(new THREE.BufferGeometry(),foam));
  const originalFoamHook=foam.onBeforeCompile;styleIllustration(root);
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.basic.vertexShader,fragmentShader:THREE.ShaderLib.basic.fragmentShader};shellMaterial.onBeforeCompile(shader);
  const lineShader={uniforms:{},vertexShader:'',fragmentShader:'#include <color_fragment>'};pencil.onBeforeCompile(lineShader);
  setIllustrationSettings({inkWidth:2,inkDetail:3});
  try{
    setIllustrationViewport(1170,2532,3);const phone=shader.uniforms.uInkAdaptive.value.clone();
    assert.ok(phone.x<.7&&lineShader.uniforms.uLineAdaptiveOpacity.value<.8);
    assert.match(shader.vertexShader,/uInkAdaptive.x/);assert.match(shader.fragmentShader,/diffuseColor.a\*=vInkStrength/);
    assert.equal(foam.onBeforeCompile,originalFoamHook,'foam is not dimmed like pencil marks');
    setIllustrationViewport(2560,1440,2);assert.equal(shader.uniforms.uInkAdaptive.value.x,1);assert.equal(lineShader.uniforms.uLineAdaptiveOpacity.value,1);
    assert.deepEqual(illustrationInkSettings(),{width:2,detail:3});
    assert.equal(illustrationInkViewport().adaptive,shader.uniforms.uInkAdaptive);
  }finally{setIllustrationSettings();setIllustrationViewport(2560,1440,2);}
});

test('auto is the new default, migration preserves deliberate low-resolution choices and later manual overrides',()=>{
  assert.equal(qualityDefaults.resolution,0);assert.equal(qualityDefaults.inkDetail,2);
  assert.equal(migrateQualitySettings({resolution:2,inkDetail:3},3).resolution,0);
  assert.equal(migrateQualitySettings({resolution:1,inkDetail:1},3).resolution,1);
  assert.equal(migrateQualitySettings({resolution:2},4).resolution,2);
  assert.equal(normalizeQualitySettings({resolution:0}).resolution,0);
});
