import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {readFileSync} from 'node:fs';
import {collectionDefaults,collectionHomePose,collectionDefaultFrame,collectionFrustum} from '../src/collection-layout.js';

test('all scenes share noon and the low, close home pose without mutable vectors',()=>{
  assert.equal(collectionDefaults.hour,12);
  const a=collectionHomePose(),b=collectionHomePose(),direction=a.position.clone().sub(a.target);
  assert.equal(a.zoom,1.4);assert.equal(Math.atan2(direction.x,direction.z),Math.PI/4);
  assert.ok(Math.abs(Math.atan2(direction.y,Math.hypot(direction.x,direction.z))-(Math.PI/2-1.32))<1e-12);
  assert.equal(collectionDefaults.maxPolarAngle,1.32);
  a.target.y=99;assert.equal(b.target.y,4);
});

test('one frame gives all twelve base tiles identical screen size on desktop and mobile',()=>{
  const frame=collectionDefaultFrame();
  for(const {width,height,stage} of [
    {width:1600,height:1000,stage:{left:32,top:100,width:1220,height:690}},
    {width:390,height:844,stage:{left:12,top:216,width:366,height:410}}
  ]){
    const pixelTiles=[];
    for(let scene=0;scene<12;scene++){
      const home=collectionHomePose(),camera=new THREE.OrthographicCamera();
      camera.position.copy(home.position);camera.lookAt(home.target);
      Object.assign(camera,collectionFrustum(width,height,stage,frame));camera.updateProjectionMatrix();camera.updateMatrixWorld();
      const pixels=[];
      for(const x of [-12.5,12.5])for(const z of [-12.5,12.5]){
        const p=new THREE.Vector3(x,-3.6,z).project(camera);
        pixels.push([(p.x+1)*width/2,(1-p.y)*height/2]);
      }
      const span=Math.max(...pixels.map(p=>p[0]))-Math.min(...pixels.map(p=>p[0]));
      pixelTiles.push(span);
      // Even the highest envelope corners stay inside the available stage.
      for(const x of [-12.7,12.7])for(const y of [-3.6,16])for(const z of [-12.7,12.7]){
        const p=new THREE.Vector3(x,y,z).project(camera),px=(p.x+1)*width/2,py=(1-p.y)*height/2;
        assert.ok(px>=stage.left&&px<=stage.left+stage.width);
        assert.ok(py>=stage.top&&py<=stage.top+stage.height);
      }
    }
    assert.ok(pixelTiles.every(n=>Math.abs(n-pixelTiles[0])<1e-9));
  }
});

test('initial entry, tab activation, warmup and animated reset use the shared defaults',()=>{
  const read=p=>readFileSync(new URL(p,import.meta.url),'utf8'),source=read('../src/collection.js');
  const descriptions=source.slice(source.indexOf('const descriptions='),source.indexOf('const keys='));
  assert.doesNotMatch(descriptions,/\b(target|elevation|cameraX|cameraZ|hour):/);
  assert.match(source,/applyDefaultView\(\);\s*function fitCollection/);
  assert.match(source,/applyDefaultView\(\);fitCollection\(\);controls.saveState\(\)/);
  assert.match(source,/if\(!sharedTime\)setHour\(collectionDefaults.hour,false\)/);
  assert.match(source,/const home=collectionHomePose\(\)/);
  assert.match(source,/return \{\.\.\.home,\.\.\.baseAnchoredFrustum\(view,collectionFrustum/);
  assert.match(read('../src/scene-warmup.js'),/const home=collectionHomePose\(\)/);
  assert.match(source,/title:'远帆货港'/);assert.match(read('../collection.html'),/>远帆货港<small>/);
  assert.doesNotMatch(source+read('../collection.html'),/暮色货港/);
});
