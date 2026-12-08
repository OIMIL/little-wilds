import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CEL_BANDS,celRamp,INK,styleIllustration,setIllustrationNight,setIllustrationPalette,setIllustrationSettings} from '../src/art-direction.js';
import {sceneDaylight,collectionLightBalance} from '../src/daylight-profile.js';
import {readFileSync} from 'node:fs';

const shader=()=>({uniforms:{},vertexShader:'original vertex',fragmentShader:'#include <opaque_fragment>'});
test('all scenes share one four-step cel ramp and bounded daylight compensation',()=>{
  assert.deepEqual([...celRamp.image.data],CEL_BANDS);
  assert.equal(celRamp.minFilter,THREE.NearestFilter);
  assert.equal(Object.keys(sceneDaylight).length,12);
  for(const id of Object.keys(sceneDaylight)){
    const noon=collectionLightBalance(id,0);
    assert.ok(noon.ambient>=.6&&noon.ambient<=.8);
    assert.ok(noon.direct>=1&&noon.direct<=1.2);
    assert.deepEqual(collectionLightBalance(id,1),{ambient:1,direct:1});
    const dusk=collectionLightBalance(id,.5);
    assert.ok(dusk.ambient>noon.ambient&&dusk.ambient<1);
  }
});
test('shared finish composes with wind and water shaders, without changing their animation code',()=>{
  const material=new THREE.MeshToonMaterial(),root=new THREE.Group();
  material.onBeforeCompile=s=>{s.uniforms.wind={value:.38};s.vertexShader+=' wind animation';};
  material.customProgramCacheKey=()=> 'wind-test';
  root.add(new THREE.Mesh(new THREE.BoxGeometry(),material));
  assert.equal(styleIllustration(root).toon,1);
  const s=shader();material.onBeforeCompile(s);
  assert.equal(material.gradientMap,celRamp);
  assert.equal(s.vertexShader,'original vertex wind animation');
  assert.equal(s.uniforms.wind.value,.38);
  assert.match(s.fragmentShader,/wildsGrain/);
  setIllustrationNight(1);assert.equal(s.uniforms.uWildsDay.value,0);
  setIllustrationNight(0);assert.equal(s.uniforms.uWildsDay.value,1);
  assert.equal(styleIllustration(root).toon,0);
  assert.match(material.customProgramCacheKey(),/^wind-test\|wilds-paper/);
  // Scene switches update the shared uniforms, not cached material colors;
  // returning to the reference meadow must restore the exact identity grade.
  const original=material.color.clone();
  for(const id of ['forest','village','snow','coast','harbor','whitehills','fishing','bridge','railway']){
    setIllustrationPalette(id);
    assert.ok(s.uniforms.uWildsPaletteGain.value.y>1&&s.uniforms.uWildsPaletteGain.value.y<1.1);
    assert.ok(s.uniforms.uWildsSaturation.value>1&&s.uniforms.uWildsSaturation.value<1.1);
    assert.ok(material.color.equals(original));
  }
  setIllustrationPalette('meadow');assert.deepEqual(s.uniforms.uWildsPaletteGain.value.toArray(),[1,1,1]);assert.equal(s.uniforms.uWildsSaturation.value,1);
});
test('cloned wind hooks receive only one paper uniform and ink stays consistent',()=>{
  const root=new THREE.Group(),original=new THREE.MeshToonMaterial();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(),original));styleIllustration(root);
  const clone=original.clone();clone.onBeforeCompile=original.onBeforeCompile;
  const shell=new THREE.MeshBasicMaterial({color:0xff0000,side:THREE.BackSide});
  const other=new THREE.Group();other.add(new THREE.Mesh(new THREE.BoxGeometry(),[clone,shell]));
  styleIllustration(other);
  const s=shader();clone.onBeforeCompile(s);
  assert.equal(s.fragmentShader.match(/uniform float uWildsDay/g).length,1);
  assert.equal(shell.color.getHex(),INK);
});
test('all navigation names contain exactly four Chinese characters',()=>{
  const html=readFileSync(new URL('../collection.html',import.meta.url),'utf8');
  const names=[...html.matchAll(/<span>([\u4e00-\u9fff]+)<small>THE /g)].map(m=>m[1]);
  assert.equal(names.length,12);for(const name of names)assert.equal([...name].length,4,name);
  const source=readFileSync(new URL('../src/collection.js',import.meta.url),'utf8');
  assert.deepEqual([...source.matchAll(/title:'([^']+)'/g)].map(m=>m[1]),names);
});
test('global settings affect cached and newly created outlines and can restore the default finish',()=>{
  const root=new THREE.Group(),ink=new THREE.MeshBasicMaterial({side:THREE.BackSide}),surface=new THREE.MeshToonMaterial();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(),ink),new THREE.Mesh(new THREE.BoxGeometry(),surface));styleIllustration(root);
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};ink.onBeforeCompile(shader);
  setIllustrationSettings({inkWidth:2.3,saturation:.8,contrast:1.2,grain:0});assert.equal(shader.uniforms.uStyleInk.value,2.3);
  const color= {uniforms:{},vertexShader:'',fragmentShader:'#include <opaque_fragment>'};surface.onBeforeCompile(color);
  assert.equal(color.uniforms.uStyleColor.value,.8);assert.equal(color.uniforms.uStyleGrain.value,0);
  setIllustrationSettings({inkWidth:0});assert.equal(ink.visible,false);
  const next=new THREE.Group(),nextInk=new THREE.MeshBasicMaterial({side:THREE.BackSide});next.add(new THREE.Mesh(new THREE.BoxGeometry(),nextInk));styleIllustration(next);assert.equal(nextInk.visible,false);
  setIllustrationSettings();assert.equal(ink.visible,true);assert.equal(nextInk.visible,true);assert.equal(shader.uniforms.uStyleInk.value,1);assert.equal(color.uniforms.uStyleColor.value,1);
});
