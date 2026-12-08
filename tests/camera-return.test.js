import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {readFileSync} from 'node:fs';
import {createCameraReturn,shortestAngle} from '../src/camera-return.js';

function fixture(reduced=false){
  const camera=new THREE.OrthographicCamera(-20,20,18,-18,.1,220);camera.position.set(-20,12,4);camera.zoom=2;
  const controls={target:new THREE.Vector3(0,2,0),enableDamping:true,update(){camera.lookAt(this.target);}};
  const end={position:new THREE.Vector3(33,32,38),target:new THREE.Vector3(0,5,0),zoom:1,left:-25,right:25,top:22,bottom:-20};
  const motion=createCameraReturn({camera,controls,home:()=>end,reducedMotion:()=>reduced});return {camera,controls,end,motion};
}
test('home transition starts from the visible pose and eases angle, target, zoom and framing together',()=>{
  const {camera,controls,end,motion}=fixture(),before=camera.position.clone();motion.start();assert.ok(camera.position.distanceTo(before)<1e-10);
  motion.update(.425);assert.ok(camera.position.distanceTo(before)>1);assert.ok(camera.position.distanceTo(end.position)>1);assert.ok(Math.abs(camera.zoom-Math.sqrt(2))<1e-10);assert.equal(controls.target.y,3.5);
  motion.update(.425);assert.equal(motion.active,false);assert.ok(camera.position.distanceTo(end.position)<1e-10);assert.equal(camera.zoom,1);assert.equal(camera.left,-25);assert.ok(controls.target.equals(end.target));
});
test('a repeated reset restarts from the current pose, and direct input can cancel it',()=>{
  const {camera,motion}=fixture();motion.start();motion.update(.2);const before=camera.position.clone();motion.start();assert.ok(camera.position.distanceTo(before)<1e-10);
  motion.cancel();assert.equal(motion.update(.5),false);assert.ok(camera.position.distanceTo(before)<1e-10);
});
test('orbit interpolation uses the short arc and honours reduced-motion preferences',()=>{
  const from=179*Math.PI/180,to=-179*Math.PI/180;assert.ok(Math.abs(shortestAngle(from,to)-from-2*Math.PI/180)<1e-10);
  const {camera,end,motion}=fixture(true);motion.start();assert.equal(motion.active,false);assert.ok(camera.position.equals(end.position));
});
test('collection has a single reset dispatch rather than a competing instant controls.reset listener',()=>{
  const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),collection=readFileSync(new URL('../src/collection.js',import.meta.url),'utf8');
  assert.match(main,/if\(collection.resetView\)collection.resetView\(\);else controls.reset\(\)/);
  assert.doesNotMatch(collection,/\$\('#reset'\).addEventListener/);assert.match(collection,/collection.resetView=\(\)=>\{cameraReturn.start\(\)/);
});
