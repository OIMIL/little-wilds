import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {baseAnchoredFrustum,collectionHomePose,collectionDefaultFrame,collectionFrustum} from '../src/collection-layout.js';
import {installBaseNavigation,createCameraReturn} from '../src/camera-return.js';

class Surface extends EventTarget{
  style={};clientWidth=390;clientHeight=844;root=new EventTarget();
  getRootNode(){return this.root;}
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight};}
  setPointerCapture(){}releasePointerCapture(){}
  send(type,values){this.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),values));}
  touch(type,id,x,y){this.send(type,{pointerId:id,pointerType:'touch',pageX:x,pageY:y,clientX:x,clientY:y,button:0});}
}
function fixture(width=390,height=844){
  const camera=new THREE.OrthographicCamera(-30,30,20,-20,.1,220),surface=new Surface(),home=collectionHomePose();
  surface.clientWidth=width;surface.clientHeight=height;camera.position.copy(home.position);
  const controls=new OrbitControls(camera,surface);controls.target.copy(home.target);controls.minZoom=.65;controls.maxZoom=4;controls.update();
  const stage={left:12,top:200,width:width-24,height:height-380};
  const frame=collectionFrustum(width,height,stage,collectionDefaultFrame());
  Object.assign(camera,frame);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  let returning=false;
  const navigation=installBaseNavigation({camera,controls,center:home.target,isReturning:()=>returning});
  const pixel=(point=new THREE.Vector3())=>{camera.updateMatrixWorld();const p=point.clone().project(camera);return new THREE.Vector2((p.x+1)*width/2,(1-p.y)*height/2);};
  return {camera,controls,surface,frame,home,navigation,pixel,setReturning:value=>{returning=value;},dispose(){navigation.dispose();controls.dispose();}};
}

test('wheel zoom keeps the base fixed inside an off-centre desktop or mobile stage',()=>{
  for(const [w,h]of [[390,844],[1600,1000]]){
    const f=fixture(w,h),before=f.pixel(),edge=f.pixel(new THREE.Vector3(10,0,0)),q=f.camera.quaternion.clone();
    for(let i=0;i<18;i++)f.surface.send('wheel',{deltaY:-90,deltaMode:0,clientX:40,clientY:280,ctrlKey:false});
    assert.ok(f.camera.zoom>2);
    assert.ok(f.pixel().distanceTo(before)<1e-9,'base stays fixed, not the canvas centre or mouse cursor');
    assert.ok(f.pixel(new THREE.Vector3(10,0,0)).distanceTo(before)>edge.distanceTo(before)*2);
    assert.ok(f.camera.quaternion.angleTo(q)<1e-7);
    for(let i=0;i<18;i++)f.surface.send('wheel',{deltaY:90,deltaMode:0,clientX:330,clientY:600,ctrlKey:false});
    assert.ok(Math.abs(f.camera.zoom-1)<1e-10);assert.ok(f.pixel().distanceTo(before)<1e-9);
    f.dispose();
  }
});

test('zoom also anchors the actual base after rotation and a deliberate pan',()=>{
  const f=fixture();f.controls.target.add(new THREE.Vector3(1.2,.5,-.8));f.camera.position.set(-33,25,39).add(new THREE.Vector3(1.2,.5,-.8));f.controls.update();
  const before=f.pixel();f.surface.send('wheel',{deltaY:-300,deltaMode:0,clientX:190,clientY:410,ctrlKey:false});
  assert.ok(f.pixel().distanceTo(before)<1e-9);assert.ok(f.camera.zoom>1);
  const resized=baseAnchoredFrustum(f.camera,f.frame);
  assert.ok(Object.values(resized).every(Number.isFinite));f.dispose();
});

test('two touch pointers pan without rotating, remain bounded, and still pinch to zoom',()=>{
  const f=fixture(),target=f.controls.target.clone(),q=f.camera.quaternion.clone();
  f.surface.touch('pointerdown',1,120,400);f.surface.touch('pointerdown',2,240,400);
  f.surface.touch('pointermove',1,145,415);f.surface.touch('pointermove',2,265,415);
  assert.ok(f.controls.target.distanceTo(target)>.1);
  assert.ok(f.camera.quaternion.angleTo(q)<1e-7);
  assert.ok(Math.abs(f.camera.zoom-1)<1e-10);
  f.surface.touch('pointermove',1,95,415);f.surface.touch('pointermove',2,315,415);
  assert.ok(f.camera.zoom>1.7,'two-finger spread still zooms');
  f.controls.enableDamping=true;
  f.surface.touch('pointermove',1,8000,5000);f.surface.touch('pointermove',2,8220,5000);
  for(let i=0;i<160;i++)f.controls.update();
  assert.ok(f.controls.target.distanceTo(target)<=3.2+1e-10);
  assert.ok(f.camera.zoom>=.65&&f.camera.zoom<=4);
  f.surface.touch('pointercancel',1,8000,5000);f.surface.touch('pointercancel',2,8220,5000);f.dispose();
});

test('single-finger rotation and smooth reset remain independent of zoom anchoring',()=>{
  const f=fixture(),q=f.camera.quaternion.clone();
  f.surface.touch('pointerdown',1,190,420);f.surface.touch('pointermove',1,245,440);f.surface.touch('pointerup',1,245,440);
  assert.ok(f.camera.quaternion.angleTo(q)>.05);
  f.surface.send('wheel',{deltaY:-200,deltaMode:0,clientX:190,clientY:410,ctrlKey:false});
  const end={...f.home,...f.frame},motion=createCameraReturn({camera:f.camera,controls:f.controls,home:()=>end});
  f.setReturning(true);motion.start();motion.update(.425);f.navigation.syncZoom();
  motion.update(.425);f.navigation.syncZoom();f.setReturning(false);
  assert.ok(f.camera.position.distanceTo(end.position)<1e-10);assert.ok(f.controls.target.distanceTo(end.target)<1e-10);
  for(const key of ['left','right','top','bottom'])assert.equal(f.camera[key],end[key]);
  const before=f.pixel();f.surface.send('wheel',{deltaY:-90,deltaMode:0,clientX:40,clientY:300,ctrlKey:false});
  assert.ok(f.pixel().distanceTo(before)<1e-9);f.dispose();
});
