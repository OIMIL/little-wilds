import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {contactPenumbra,updateContactShadowCamera,applyContactShadows} from '../src/contact-shadows.js';
import {styleIllustration} from '../src/art-direction.js';
import {createSceneWarmup} from '../src/scene-warmup.js';

test('contact penumbra grows with blocker separation, not object identity or a constant blur',()=>{
  assert.equal(contactPenumbra(0),.022);assert.ok(contactPenumbra(.1)<contactPenumbra(2));assert.ok(contactPenumbra(2)<contactPenumbra(7));assert.equal(contactPenumbra(100),.85);
});
test('toon and glass shaders retain valid shadow entry points and receiver-plane correction in the shipped Three build',()=>{
  updateContactShadowCamera(new THREE.OrthographicCamera(-28,28,27,-27,.5,120));
  for(const material of [new THREE.MeshToonMaterial(),new THREE.MeshPhongMaterial()]){
    const root=new THREE.Group();root.add(new THREE.Mesh(new THREE.BoxGeometry(),material));styleIllustration(root);
    const shader={uniforms:{},vertexShader:THREE.ShaderLib.toon.vertexShader,fragmentShader:THREE.ShaderLib.toon.fragmentShader};material.onBeforeCompile(shader);
    assert.match(shader.fragmentShader,/float getShadow\(sampler2D/);assert.match(shader.fragmentShader,/float wildsOriginalShadow\(/);
    assert.match(shader.fragmentShader,/receiver-blockerSum\/blockerCount/);assert.match(shader.fragmentShader,/dot\(gradient,delta\)/);
    assert.equal(shader.uniforms.uWildsShadowDepth.value,119.5);assert.deepEqual(shader.uniforms.uWildsShadowWorld.value.toArray(),[56,54]);
    const before=shader.fragmentShader;applyContactShadows(shader);assert.equal(shader.fragmentShader,before);
    assert.ok(shader.fragmentShader.indexOf('float getShadow(')<shader.fragmentShader.indexOf('vec2 cubeToUV('));
  }
});
test('GPU warmup draws beauty and normals offscreen, and restores parent, visibility and target',async()=>{
  const events=[],scene=new THREE.Scene(),root=new THREE.Group(),sun=new THREE.DirectionalLight(),hemi=new THREE.HemisphereLight();scene.add(root);root.visible=false;
  let target=null;const renderer={compileAsync:async staging=>{assert.notEqual(staging,scene);assert.equal(root.parent,staging);assert.equal(root.visible,true);events.push('compile');},getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},render(staging){assert.equal(root.parent,staging);assert.equal(target.width,64);events.push('draw');}};
  const inkDetailPass={prepare:async(staging,camera,destination,options)=>{assert.equal(staging,destination);assert.equal(options.drawTarget.width,64);events.push('normal');}};
  const warm=createSceneWarmup({renderer,sun,hemi,inkDetailPass,measure:()=>({left:-10,right:10,top:10,bottom:-10})});
  await warm(root,'coast');assert.deepEqual(events,['compile','draw','normal']);assert.equal(root.parent,scene);assert.equal(root.visible,false);assert.equal(target,null);assert.equal(root.userData.homeFrameBounds.left,-10);
  renderer.render=()=>{throw new Error('upload failure');};await assert.rejects(warm(root,'coast'),/upload failure/);assert.equal(root.parent,scene);assert.equal(root.visible,false);assert.equal(target,null);
});
