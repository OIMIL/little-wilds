import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {afterPaint,createLoadingQueue,getLoadingFeedback} from '../src/loading-feedback.js';

test('paint barrier yields two frames before continuing',async()=>{
  const original=globalThis.requestAnimationFrame,frames=[];let done=false;
  globalThis.requestAnimationFrame=callback=>frames.push(callback);
  try{
    const waiting=afterPaint().then(()=>{done=true;});assert.equal(frames.length,1);
    frames.shift()();await Promise.resolve();assert.equal(done,false);assert.equal(frames.length,1);
    frames.shift()();await waiting;assert.equal(done,true);
  }finally{globalThis.requestAnimationFrame=original;}
});

test('loading is shown immediately, work waits for paint, and completion waits for the rendered result',async()=>{
  const events=[],run=createLoadingQueue({begin:({id})=>{events.push('begin '+id);return ()=>events.push('end '+id);},paint:async()=>{events.push('paint');}});
  const a=run({id:'coast'},()=>events.push('build coast'));
  assert.deepEqual(events,['begin coast']);await a;
  assert.deepEqual(events,['begin coast','paint','build coast','paint','end coast']);
});

test('scene and quality jobs serialize, and a failed scene clears its loader without poisoning the queue',async()=>{
  const events=[],run=createLoadingQueue({begin:({id})=>{events.push('begin '+id);return ()=>events.push('end '+id);},paint:async()=>{}});
  const failed=run({id:'broken'},()=>{events.push('broken');throw new Error('model failure');});
  const next=run({id:'ink'},()=>events.push('ink'));
  await assert.rejects(failed,/model failure/);await next;
  assert.deepEqual(events,['begin broken','begin ink','broken','end broken','ink','end ink']);
});

test('quick quality changes retain a short readable indicator without delaying slow jobs further',async()=>{
  let clock=0;const delays=[],run=createLoadingQueue({paint:async()=>{},now:()=>clock,delay:async ms=>delays.push(ms)});
  await run({minDuration:260},()=>{clock=40;});assert.deepEqual(delays,[220]);
  await run({minDuration:260},()=>{clock=600;});assert.deepEqual(delays,[220]);
});

test('stage feedback is centered in the actual free area and overlapping operations retain independent icons',()=>{
  const previous={document:globalThis.document,window:globalThis.window,matchMedia:globalThis.matchMedia,getComputedStyle:globalThis.getComputedStyle};
  const node=()=>({hidden:true,style:{},attributes:{},setAttribute(k,v){this.attributes[k]=v;},toggleAttribute(k,value){if(value)this.attributes[k]='';else delete this.attributes[k];}});
  const world=node(),stage=node(),global=node(),host={...node(),clientWidth:1200,clientHeight:900};
  const labels={stage:{},global:{}},buttons=['coast','harbor'].map(id=>({...node(),dataset:{scene:id}})),ink=[node(),node(),node()];
  stage.querySelector=()=>labels.stage;global.querySelector=()=>labels.global;
  const nodes={'#world':world,'#loading':stage,'#global-loading':global,'#canvas-host':host,'.sidebar':{getBoundingClientRect:()=>({left:952,bottom:194})},'.bottom-ui':{getBoundingClientRect:()=>({top:720})}};
  globalThis.document={querySelector:key=>nodes[key]||null,querySelectorAll:key=>key==='[data-scene]'?buttons:ink};
  globalThis.window={addEventListener(){}};globalThis.matchMedia=()=>({matches:false});globalThis.getComputedStyle=()=>({getPropertyValue:()=>32});
  try{
    const feedback=getLoadingFeedback();
    assert.deepEqual(stage.style,{left:'32px',top:'100px',width:'892px',height:'602px'});
    const endScene=feedback.begin({kind:'scene',id:'coast',label:'正在加载白崖听海…'});
    assert.equal(stage.hidden,false);assert.equal(labels.stage.textContent,'正在加载白崖听海…');assert.ok('data-loading'in buttons[0].attributes);assert.equal(buttons[1].attributes['aria-busy'],'false');
    const endInk=feedback.begin({kind:'quality',label:'正在调整描边…'});assert.equal(global.hidden,false);assert.ok(ink.every(button=>button.disabled));
    endScene();assert.equal(stage.hidden,true);assert.equal(global.hidden,false);assert.equal(world.attributes['aria-busy'],'true');
    endInk();assert.equal(global.hidden,true);assert.equal(world.attributes['aria-busy'],'false');assert.equal(buttons[0].attributes['aria-busy'],'false');
    buttons[1].dataset.sceneState='queued';feedback.refresh();assert.equal(buttons[1].attributes['aria-busy'],'true');assert.equal(stage.hidden,true);assert.equal(world.attributes['aria-busy'],'false');
    buttons[1].dataset.sceneState='ready';feedback.refresh();assert.equal(buttons[1].attributes['aria-busy'],'false');
    globalThis.matchMedia=()=>({matches:true});feedback.layout();assert.equal(stage.style.left,'12px');assert.equal(stage.style.top,'206px');assert.equal(stage.style.width,'1176px');assert.equal(stage.style.height,'496px');
  }finally{Object.assign(globalThis,previous);}
});

test('startup defers the heavy module and scene and ink handlers share the painted loading workflow',()=>{
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8'),startup=read('src/collection-startup.js'),scenes=read('src/collection.js'),quality=read('src/quality-settings.js'),html=read('collection.html'),css=read('src/collection.css');
  assert.ok(startup.indexOf('await afterPaint()')<startup.indexOf("import('./collection.js')"));
  assert.match(startup,/await collectionReady/);assert.match(html,/src="\/src\/collection-startup.js"/);
  assert.match(scenes,/createSceneSelection/);assert.match(read('src/scene-preloader.js'),/ticket!==version/);
  assert.match(quality,/loadingFeedback\.run\(\{kind:'quality'/);assert.match(css,/\[data-loading\] \.scene-symbol svg\{visibility:hidden\}/);
  assert.match(css,/\.global-loading\{[^}]*z-index:30/);assert.match(html,/id="global-loading" role="status" aria-live="polite" hidden/);
});
