import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createScenePreloader,createSceneSelection} from '../src/scene-preloader.js';

function harness(){
  const cache=new Map(),events=[],idleCallbacks=[];
  const loader=createScenePreloader({cache,build:id=>{events.push('build '+id);return {root:{id,visible:true},light(n){events.push('light '+id+' '+n);}};},
    style:root=>events.push('style '+root.id),warm:async root=>events.push('warm '+root.id),attach:root=>events.push('attach '+root.id),onState:(id,state)=>events.push(id+' '+state),
    paint:async()=>{events.push('paint');},idle:callback=>{const item={callback,cancelled:false};idleCallbacks.push(item);return ()=>{item.cancelled=true;};}});
  const flush=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};
  const idle=async()=>{const item=idleCallbacks.find(v=>!v.cancelled);assert.ok(item,'idle phase scheduled');item.callback();await flush();};
  return {cache,events,loader,flush,idle};
}
test('all scenes begin preparing before any click, phase by phase, without activating a hidden root',async()=>{
  const h=harness(),ready=h.loader.preload(['coast','harbor']);
  assert.deepEqual(h.events,['coast queued','harbor queued']);assert.equal(h.cache.size,0);
  for(let i=0;i<6;i++)await h.idle();await ready;
  assert.deepEqual([...h.cache.keys()],['coast','harbor']);assert.ok([...h.cache.values()].every(s=>s.root.visible===false));
  for(const id of ['coast','harbor'])assert.deepEqual(h.events.filter(e=>e.endsWith(' '+id)),['build '+id,'style '+id,'warm '+id,'attach '+id]);
});
test('a click promotes an in-flight preload, reuses its promise and jumps ahead at the next phase boundary',async()=>{
  const h=harness(),first=h.loader.ensure('forest'),second=h.loader.ensure('coast');await h.idle();
  assert.ok(h.events.includes('build forest'));
  const clicked=h.loader.ensure('coast',{priority:true});assert.equal(clicked,second);await clicked;
  assert.equal(h.cache.has('coast'),true);assert.equal(h.cache.has('forest'),false);
  assert.equal(h.events.filter(e=>e==='build coast').length,1);
  for(let i=0;i<2;i++)await h.idle();await first;
  const count=h.events.length;assert.equal(await h.loader.ensure('coast',{priority:true}),h.cache.get('coast'));assert.equal(h.events.length,count);
});
test('a failed background job does not poison remaining preloads, and can be retried',async()=>{
  const cache=new Map();let attempts=0;
  const loader=createScenePreloader({cache,build:id=>{if(id==='coast'&&++attempts===1)throw new Error('retry');return {root:{}};},style(){},attach(){},paint:async()=>{},idle:callback=>{queueMicrotask(callback);return ()=>{};}});
  const result=await loader.preload(['coast','harbor']);assert.equal(result[0].status,'rejected');assert.equal(result[1].status,'fulfilled');
  await loader.ensure('coast',{priority:true});assert.equal(attempts,2);assert.ok(cache.has('coast'));
});
test('collection automatically starts preload after opening scene readiness, not inside the click handler',()=>{
  const source=readFileSync(new URL('../src/collection.js',import.meta.url),'utf8');
  const startup=source.slice(source.indexOf('export const collectionReady='));
  assert.match(startup,/ready=await task/);
  assert.match(startup,/if\(ready\)\{[\s\S]*void scenePreloader.preload\(nearby\)/);
  assert.match(startup,/keys.filter\(id=>id!==active\).sort/);
  assert.match(source,/ensure:scenePreloader.ensure/);
  const activateStart=source.indexOf('function activateScene');
  const activate=source.slice(activateStart,source.indexOf("for(const b of document.querySelectorAll('[data-scene]')){",activateStart));
  assert.doesNotMatch(activate,/builders\[id\]/);
});

test('a GPU-ready tab switches synchronously without a loader, paint barrier or second ensure',async()=>{
  const events=[],cache=new Map([['coast',{}]]),loading={cancelScenes:()=>events.push('cancel'),begin(){events.push('spinner');return ()=>{};}};
  const selection=createSceneSelection({cache,ensure:async()=>events.push('ensure'),activate:id=>events.push('activate '+id),loading,paint:async()=>events.push('paint')});
  const result=selection.select('coast');assert.deepEqual(events,['cancel','activate coast']);assert.equal(selection.task,result,'startup can follow a newer cached selection');assert.equal(await result,true);
});
test('selecting a ready scene cancels an older loading indicator and prevents stale activation',async()=>{
  let resolve;const pending=new Promise(ok=>{resolve=ok;}),active=[],events=[],cache=new Map([['meadow',{}]]);
  const selection=createSceneSelection({cache,ensure:()=>pending,activate:id=>active.push(id),paint:async()=>{},loading:{cancelScenes:()=>events.push('cancel'),begin:()=>{events.push('start');return ()=>events.push('finish');}}});
  const first=selection.select('coast');await Promise.resolve();await Promise.resolve();
  await selection.select('meadow');assert.deepEqual(active,['meadow']);assert.equal(selection.requested,null);
  resolve();assert.equal(await first,false);assert.deepEqual(active,['meadow']);assert.equal(events.filter(e=>e==='start').length,1);
});
test('a tab is not ready until offscreen upload and shader warmup have both completed',async()=>{
  const cache=new Map(),states=[];let complete;const warming=new Promise(ok=>{complete=ok;});
  const loader=createScenePreloader({cache,build:()=>({root:{}}),style(){},attach(){},warm:()=>warming,onState:(id,state)=>states.push(state),paint:async()=>{}});
  const ready=loader.ensure('coast',{priority:true});for(let i=0;i<20;i++)await Promise.resolve();
  assert.equal(cache.has('coast'),false);assert.deepEqual(states,['queued','loading']);complete();await ready;assert.equal(cache.has('coast'),true);assert.equal(states.at(-1),'ready');
});
