import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {readFileSync} from 'node:fs';
import {inkThresholds,createDetailNormalMaterial,createInkDetailPass} from '../src/ink-detail.js';
import {setIllustrationSettings,illustrationInkSettings,styleIllustration,prepareInkShell,prepareInkSurface,setIllustrationNight,NIGHT_INK} from '../src/art-direction.js';
import {qualityDefaults,normalizeQualitySettings,migrateQualitySettings} from '../src/quality-settings.js';
import {collectionFrustum,measureSceneFrame} from '../src/collection-layout.js';
import {applyWoodSiding} from '../src/wood-siding.js';

test('ink detail progressively reveals smaller creases independently of the wider width range',()=>{
  const steps=[2,3].map(inkThresholds);
  for(let i=1;i<steps.length;i++){assert.ok(steps[i].normal<steps[i-1].normal);assert.ok(steps[i].depth<steps[i-1].depth);}
  setIllustrationSettings({inkWidth:5,inkDetail:3});assert.deepEqual(illustrationInkSettings(),{width:5,detail:3});
  setIllustrationSettings({inkWidth:99,inkDetail:99});assert.deepEqual(illustrationInkSettings(),{width:5,detail:3});
  setIllustrationSettings();assert.deepEqual(illustrationInkSettings(),{width:1,detail:2});
});

test('normal detail pass preserves wind and train discard hooks including world-position insertion',()=>{
  const source=new THREE.MeshToonMaterial();
  source.onBeforeCompile=s=>{
    s.uniforms.clock={value:3};
    s.vertexShader=s.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n// world clip and wind');
    s.fragmentShader=s.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(positionOutsideTile)discard;');
  };
  source.customProgramCacheKey=()=> 'wind-and-stock';
  const root=new THREE.Group();root.add(new THREE.Mesh(new THREE.BoxGeometry(),source));styleIllustration(root);
  const normal=createDetailNormalMaterial(source),s={uniforms:{},vertexShader:THREE.ShaderLib.normal.vertexShader,fragmentShader:THREE.ShaderLib.normal.fragmentShader};normal.onBeforeCompile(s);
  assert.equal(s.uniforms.clock.value,3);assert.match(s.vertexShader,/world clip and wind/);assert.match(s.fragmentShader,/if\(positionOutsideTile\)discard/);
  assert.match(normal.customProgramCacheKey(),/^wind-and-stock\|wilds-paper.*\|wilds-detail-normal/);
  assert.match(s.vertexShader,/smoothstep\(uDetailAdaptive.z,uDetailAdaptive.w,detailPixels\)/);assert.match(s.fragmentShader,/gl_FragColor.a=vDetailWeight/);
});

test('fine-detail strength is assigned even when botanical wind replaces the projection chunk',()=>{
  const source=new THREE.MeshToonMaterial();source.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <project_vertex>','gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);');};
  const normal=createDetailNormalMaterial(source),s={uniforms:{},vertexShader:THREE.ShaderLib.normal.vertexShader,fragmentShader:THREE.ShaderLib.normal.fragmentShader};normal.onBeforeCompile(s);
  assert.match(s.vertexShader,/vDetailWeight=smoothstep/);assert.match(s.vertexShader,/detailSpan\*=min\(length\(instanceMatrix/);
});

test('level one bypasses extra passes while shader warmup and level two restore state on failure',async()=>{
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(),original=new THREE.MeshToonMaterial(),mesh=new THREE.Mesh(new THREE.BoxGeometry(),original);scene.add(mesh);
  let target=null,calls=0,fail=false;
  const renderer={autoClear:false,shadowMap:{autoUpdate:true},getDrawingBufferSize:v=>v.set(800,600),getPixelRatio:()=>2,
    getRenderTarget:()=>target,setRenderTarget:v=>{target=v;},getClearAlpha:()=>0,getClearColor:v=>v.setHex(0x123456),setClearColor(){},
    render(s){calls++;if(s===scene&&mesh.material!==original&&fail)throw new Error('test normal render failure');}};
  const pass=createInkDetailPass(renderer);
  try{
    setIllustrationSettings({inkDetail:1});pass.render(scene,camera);assert.equal(calls,1);
    setIllustrationSettings({inkWidth:0,inkDetail:3});pass.render(scene,camera);assert.equal(calls,2);
    setIllustrationSettings();pass.render(scene,camera);assert.equal(calls,6);assert.equal(mesh.material,original);assert.equal(target,null);assert.equal(renderer.autoClear,false);assert.equal(renderer.shadowMap.autoUpdate,true);
    fail=true;assert.throws(()=>pass.render(scene,camera),/test normal render failure/);assert.equal(mesh.material,original);assert.equal(target,null);assert.equal(renderer.autoClear,false);assert.equal(renderer.shadowMap.autoUpdate,true);
    renderer.compileAsync=async root=>{assert.equal(root,scene);assert.equal(mesh.material.isMeshNormalMaterial,true);};
    await pass.prepare(scene,camera,scene);assert.equal(mesh.material,original);
    renderer.compileAsync=async()=>{throw new Error('warmup failure');};
    await assert.rejects(pass.prepare(scene,camera,scene),/warmup failure/);assert.equal(mesh.material,original);
  }finally{setIllustrationSettings();pass.dispose();}
});

test('painted horizontal boards are a surface shader, preserve earlier hooks and use the shared cel finish',()=>{
  const m=new THREE.MeshToonMaterial();m.onBeforeCompile=s=>{s.uniforms.earlier={value:1};};m.customProgramCacheKey=()=> 'original-wall';
  applyWoodSiding(m,{boardHeight:.17,originY:2});const root=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(),m);root.add(mesh);styleIllustration(root);
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <color_fragment>\n#include <opaque_fragment>'};m.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uBoardHeight.value,.17);assert.equal(shader.uniforms.uBoardOrigin.value,2);assert.equal(shader.uniforms.earlier.value,1);
  assert.match(shader.fragmentShader,/boardSeam/);assert.match(shader.fragmentShader,/wildsGrain/);assert.match(m.customProgramCacheKey(),/^original-wall\|horizontal-painted-siding-v1\|wilds-paper/);
  assert.equal(mesh.children.length,0,'texture does not add overlapping board planes');
});

test('sidebar removes the scene note without leaving a broken selector and reserves independent local scrolling',()=>{
  const read=p=>readFileSync(new URL(p,import.meta.url),'utf8'),html=read('../collection.html'),js=read('../src/collection.js'),css=read('../src/collection.css');
  assert.doesNotMatch(html,/id="scene-note"/);assert.doesNotMatch(js,/\$\('#scene-note'\)/);
  assert.match(css,/grid-auto-rows:max-content/);assert.match(css,/overscroll-behavior:contain/);assert.match(js,/nav.scrollTop\+=/);
  assert.deepEqual([...html.matchAll(/data-ink-detail="(\d)"/g)].map(m=>m[1]),['1','2','3']);assert.doesNotMatch(html,/data-quality="inkDetail"/);assert.match(html,/data-quality="inkWidth"[^>]*max="5"/);
});

test('three-level defaults migrate previous preferences and ignore corrupt values',()=>{
  assert.equal(qualityDefaults.inkDetail,2);assert.deepEqual(normalizeQualitySettings(),qualityDefaults);
  for(const old of [0,1,2,3])assert.equal(normalizeQualitySettings({inkDetail:old},true).inkDetail,Math.min(3,old+1));
  assert.equal(normalizeQualitySettings({inkDetail:NaN,inkWidth:Infinity,resolution:3,shadows:123}).inkWidth,1);
  assert.equal(normalizeQualitySettings({inkDetail:0,inkWidth:7}).inkDetail,1);
});

test('the new default migrates once without overriding a later explicit level-one choice',()=>{
  assert.equal(migrateQualitySettings({inkDetail:1,inkWidth:2.5},2).inkDetail,2);
  assert.equal(migrateQualitySettings({inkDetail:3,inkWidth:2.5},2).inkDetail,3);
  assert.equal(migrateQualitySettings({inkDetail:0},1).inkDetail,2);
  assert.equal(migrateQualitySettings({inkDetail:1},3).inkDetail,1);
  assert.equal(migrateQualitySettings({inkDetail:1,inkWidth:2.5},2).inkWidth,2.5);
});

test('time, wind and actions each have an independent rounded card',()=>{
  const html=readFileSync(new URL('../collection.html',import.meta.url),'utf8'),css=readFileSync(new URL('../src/collection.css',import.meta.url),'utf8');
  assert.deepEqual([...html.matchAll(/data-wind="(\d+)"/g)].map(m=>Number(m[1])),[0,18,72,100]);
  assert.match(html,/class="time-presets wind-presets"/);
  assert.deepEqual([...html.matchAll(/class="([\w-]+) control-card"/g)].map(m=>m[1]),['time-control','wind-control','scene-actions']);
  assert.match(html,/class="scene-actions control-card" role="group" aria-label="动画与视角"/);
  assert.match(css,/\.control-card\{[^}]*background:var\(--panel\)[^}]*border-radius:18px/);
  assert.doesNotMatch(css,/\.scene-actions\{[^}]*border-left:/);
  assert.match(html,/data-ink-detail="2" aria-pressed="true"/);
});

test('scene navigation is separate from the left introduction and lives on the right',()=>{
  const html=readFileSync(new URL('../collection.html',import.meta.url),'utf8'),css=readFileSync(new URL('../src/collection.css',import.meta.url),'utf8'),js=readFileSync(new URL('../src/collection.js',import.meta.url),'utf8');
  assert.doesNotMatch(html,/scene-nav-heading|id="scene-count"|>场景收藏</);
  assert.doesNotMatch(js,/\$\('#scene-count'\)/);
  assert.match(html,/<section class="scene-intro"[\s\S]*?<\/section>\s*<aside class="sidebar"/);
  assert.match(css,/\.sidebar\{position:absolute;right:var\(--side-left\)/);
  assert.match(css,/\.scene-stamp\{[^}]*right:calc\(var\(--side-left\) \+ var\(--side-width\) \+ 24px\)/);
  assert.match(js,/right=mobile\?width-12:sidebar.left-28/);
});

test('thin components retain their own thickness after batching and ink only darkens at night',()=>{
  const geometry=new THREE.BoxGeometry(),m=new THREE.MeshToonMaterial(),body=new THREE.Mesh(geometry,m),ink=new THREE.MeshBasicMaterial({side:THREE.BackSide}),shell=new THREE.Mesh(geometry,ink);
  body.scale.set(.08,2,.08);shell.scale.setScalar(1.02);body.add(shell);prepareInkSurface(body);prepareInkShell(shell);
  assert.ok(Math.abs(shell.geometry.attributes.inkSpan.getX(0)-.08)<1e-6);assert.equal(shell.scale.x,1);
  assert.ok(!geometry.hasAttribute('inkSpan'),'shared source geometry is never modified');
  assert.ok(Math.abs(body.geometry.attributes.inkSpan.getX(0)-.08)<1e-6);
  const root=new THREE.Group();root.add(body);styleIllustration(root);
  const s={uniforms:{},vertexShader:THREE.ShaderLib.basic.vertexShader,fragmentShader:THREE.ShaderLib.basic.fragmentShader};ink.onBeforeCompile(s);
  assert.match(s.vertexShader,/inkBody=smoothstep/);assert.doesNotMatch(s.vertexShader,/uStyleInk-1/);assert.match(s.fragmentShader,/diffuseColor.a\*=vInkStrength/);
  setIllustrationNight(1);assert.equal(ink.color.getHex(),NIGHT_INK);setIllustrationNight(0);
});

test('all responsive frame sizes center the entire silhouette inside the unobstructed stage',()=>{
  const bounds={left:-18,right:18,bottom:-13,top:15};
  for(const [width,height]of [[320,568],[390,844],[768,1024],[1280,720],[1440,900]]){
    const mobile=width<=700,stage={left:mobile?12:250,top:mobile?200:100,width:width-(mobile?24:282),height:height-(mobile?400:280)};
    const f=collectionFrustum(width,height,stage,bounds),sx=x=>(x-f.left)/(f.right-f.left)*width,sy=y=>(f.top-y)/(f.top-f.bottom)*height;
    assert.ok(sx(bounds.left)>=stage.left&&sx(bounds.right)<=stage.left+stage.width);
    assert.ok(sy(bounds.top)>=stage.top&&sy(bounds.bottom)<=stage.top+stage.height);
    assert.ok(Math.abs((sx(bounds.left)+sx(bounds.right))/2-(stage.left+stage.width/2))<1e-7);
  }
  const root=new THREE.Group(),camera=new THREE.OrthographicCamera();root.add(new THREE.Mesh(new THREE.BoxGeometry(4,2,6),new THREE.MeshBasicMaterial()));
  assert.deepEqual(measureSceneFrame(root,camera),{left:-2,right:2,bottom:-1,top:1});
});
