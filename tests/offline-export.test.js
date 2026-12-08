import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {buildOffline} from '../scripts/export-offline.mjs';

test('scene address updates are skipped for local file URLs, but retained on HTTP',async()=>{
  const source=await readFile(new URL('../src/collection.js',import.meta.url),'utf8');
  const statement=source.split('\n').find(line=>line.includes("if(location.protocol!=='file:')"));assert.ok(statement);
  let calls=0;
  vm.runInNewContext(statement,{id:'forest',location:{protocol:'file:',href:'file:///tmp/little-wilds/index.html'},history:{replaceState(){calls++;throw new Error('file history blocked');}},URL});assert.equal(calls,0);
  let address='';vm.runInNewContext(statement,{id:'forest',location:{protocol:'http:',href:'http://127.0.0.1:4173/collection.html'},history:{replaceState(a,b,url){address=String(url);}},URL});assert.ok(address.endsWith('?scene=forest'));
});

test('offline snapshot is one classic script with no module loading, and contains all twelve scenes',async()=>{
  const temp=await mkdtemp(path.join(tmpdir(),'little-wilds-offline-test-'));
  try{
    const build=await buildOffline(temp),html=await readFile(build.entry,'utf8'),manifest=JSON.parse(await readFile(path.join(temp,'版本清单.json'),'utf8'));
    assert.equal(manifest.scenes.length,12);assert.equal(build.moduleCount,53);assert.ok(manifest.scenes.includes('山谷慢车')&&manifest.scenes.includes('沙漠绿洲')&&manifest.scenes.includes('雪岭藏居'));
    assert.equal(manifest.format,'classic-inline-iife');
    assert.equal(createHash('sha256').update(html).digest('hex'),manifest.sha256);
    assert.ok(!/<(?:link|script)[^>]+(?:src|href)=/i.test(html),'no fetched stylesheets or scripts');
    assert.ok(!/<script[^>]+type=["'](?:module|importmap)/i.test(html));assert.ok(!html.includes('data:text/javascript;base64,'));
    assert.match(html,/href="\.\/index\.html" class="wordmark"/,'brand link remains under the project Pages path');
    assert.ok(manifest.modules.every(m=>!m.file.startsWith('/')&&!m.file.includes('..')),'no local absolute paths in public source manifest');
    assert.match(await readFile(path.join(temp,'LICENSE'),'utf8'),/MIT License/);
    assert.match(await readFile(path.join(temp,'Three.js-LICENSE.txt'),'utf8'),/three\.js authors/);
    assert.match(await readFile(path.join(temp,'THIRD_PARTY_NOTICES.md'),'utf8'),/\(Three\.js-LICENSE\.txt\)/);
    const runtime=html.match(/<script id="offline-runtime">([\s\S]*?)<\/script>/)[1];
    assert.doesNotThrow(()=>new vm.Script(runtime),'classic script parses without module semantics');
    for(const source of ['fishing-architecture.js','fishing-island.js','quality-settings.js','ink-detail.js','wood-siding.js','valley-layout.js','valley-railway.js','valley-vegetation.js','oasis-layout.js','oasis-diorama.js','tibetan-layout.js','tibetan-diorama.js'])assert.ok(manifest.modules.some(m=>m.file==='src/'+source));
    assert.ok(html.includes('<noscript>')&&html.includes('offline-error'),'guidance for disabled scripts and startup failures');
    const attributes={},elements={};
    const context={window:{addEventListener(){}},document:{documentElement:{setAttribute:(k,v)=>attributes[k]=v},getElementById:id=>elements[id],createElement:()=>({setAttribute(){}}),body:{appendChild:el=>{elements[el.id]=el;}},querySelector(){return null;}}};
    vm.runInNewContext(runtime,context);
    await context.window.__wildsReady?.catch(()=>{});
    assert.equal(attributes['data-offline-ready'],'false');assert.ok(elements['offline-error'].textContent.includes('3D 场景未能启动'),'startup errors give visible guidance');
    await assert.rejects(buildOffline(temp),{code:'EEXIST'},'never overwrite an older offline snapshot');
    assert.equal(await readFile(build.entry,'utf8'),html);
  }finally{await rm(temp,{recursive:true,force:true});}
});
