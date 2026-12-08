import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';

const projectRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const digest=text=>createHash('sha256').update(text).digest('hex');

function runtimeScript(bundle){
  // A classic inline script needs no origin, import maps, data-URL modules,
  // fetch or local HTTP server. Make startup failures visible to the user.
  return `(function(){
    function offlineFailure(reason){
      var box=document.getElementById('offline-error');
      if(!box){box=document.createElement('section');box.id='offline-error';box.className='offline-error';box.setAttribute('role','alert');document.body.appendChild(box);}
      box.textContent='3D 场景未能启动。请将此文件下载到本机，再用 Safari、Chrome 或 Edge 浏览器打开，不要使用 iCloud 或“文件”的快速预览。错误：'+String(reason);
      document.documentElement.setAttribute('data-offline-ready','false');
    }
    window.addEventListener('error',function(e){offlineFailure(e.message||'脚本执行失败');},{once:true});
    window.addEventListener('unhandledrejection',function(e){offlineFailure(e.reason&&e.reason.message||e.reason||'启动失败');},{once:true});
    try{
      ${bundle}
      document.documentElement.setAttribute('data-offline-ready','false');
      Promise.resolve(window.__wildsReady).then(function(){
        document.documentElement.setAttribute('data-offline-ready','true');
        var canvas=document.querySelector('#canvas-host canvas');
        if(canvas)canvas.addEventListener('webglcontextlost',function(){offlineFailure('3D 图形上下文丢失，请关闭多余的 3D 页面后重新打开。');},{once:true});
      },offlineFailure);
    }catch(error){offlineFailure(error&&error.message||error);}
  })();`;
}

export async function buildOffline(destination){
  const output=path.resolve(destination);
  const result=await build({absWorkingDir:projectRoot,entryPoints:['src/collection-startup.js'],bundle:true,format:'iife',platform:'browser',target:'es2020',minify:true,charset:'utf8',write:false,metafile:true,legalComments:'inline',logLevel:'silent'});
  if(result.warnings.length)throw new Error(result.warnings.map(w=>w.text).join('\n'));
  const bundle=result.outputFiles[0].text,css=await readFile(path.join(projectRoot,'src/collection.css'),'utf8');
  if(/@import|url\(\s*['"]?https?:/i.test(css))throw new Error('Offline stylesheet has an external resource');
  let html=await readFile(path.join(projectRoot,'collection.html'),'utf8');
  const scenes=[...html.matchAll(/<span>([\u4e00-\u9fff]+)<small>THE /g)].map(m=>m[1]);
  html=html.replace('<link rel="stylesheet" href="/src/collection.css">',()=>'<style>\n'+css+'\n.offline-error{position:fixed;left:5%;right:5%;top:35%;z-index:100;background:#fff8e9;color:#493f35;border:1px solid #b79b75;border-radius:15px;padding:28px;line-height:1.9;font:16px system-ui;box-shadow:0 10px 60px #0003}\n</style>')
    .replace(/<script type="importmap">[\s\S]*?<\/script>/,'')
    .replace('href="/" class="wordmark"','href="./index.html" class="wordmark"')
    .replace('<script type="module" src="/src/collection-startup.js"></script>',()=>'<noscript><div class="offline-error">此预览未运行脚本。请将 index.html 下载到本机，用 Safari、Chrome 或 Edge 浏览器打开；iCloud／“文件”快速预览不能运行 3D 场景。</div></noscript>\n<script id="offline-runtime">'+runtimeScript(bundle).replace(/<\/script/gi,'<\\/script')+'</script>');
  if(/(?:src|href)=["'](?:https?:|\/)/i.test(html)||/<script[^>]+type=["'](?:module|importmap)/i.test(html))throw new Error('Offline page still requires external/module loading');
  await mkdir(output,{recursive:true});
  await writeFile(path.join(output,'index.html'),html,{flag:'wx'});
  const modules=[];
  for(const [file,meta]of Object.entries(result.metafile.inputs))modules.push({file,sha256:digest(await readFile(path.join(projectRoot,file))),dependencies:meta.imports.map(i=>i.path)});
  const manifest={name:'小小旷野 · 场景离线版',exportedAt:new Date().toISOString(),format:'classic-inline-iife',scenes,entry:'index.html',bytes:Buffer.byteLength(html),sha256:digest(html),modules};
  await writeFile(path.join(output,'版本清单.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  await copyFile(path.join(projectRoot,'node_modules/three/LICENSE'),path.join(output,'Three.js-LICENSE.txt'));
  await copyFile(path.join(projectRoot,'docs/TESTING.md'),path.join(output,'TESTING.md'));
  await copyFile(path.join(projectRoot,'LICENSE'),path.join(output,'LICENSE'));
  const notices=await readFile(path.join(projectRoot,'THIRD_PARTY_NOTICES.md'),'utf8');
  await writeFile(path.join(output,'THIRD_PARTY_NOTICES.md'),notices.replaceAll('licenses/three.txt','Three.js-LICENSE.txt'),{flag:'wx'});
  const instructions=[
    '小小旷野 · Little Wilds',
    '',
    'Open index.html in Safari, Chrome or Edge. The scenes, renderer and styles are embedded.',
    'No network connection, CDN, model download or server is needed for this exported file.',
    'Use a browser, not a system file preview. WebGL 2 support is required.',
    '',
    `Scenes: ${scenes.join('、')}`,
    'Drag to orbit; scroll or pinch to zoom; two-finger drag to pan.',
    'Use the bottom controls for time, wind, pause and camera reset.',
    'Lower outline detail, resolution or shadows if the device is slow.',
    '',
    'License: MIT. Keep LICENSE, THIRD_PARTY_NOTICES.md and Three.js-LICENSE.txt when redistributing.',
    `Built: ${manifest.exportedAt}`,
    `index.html SHA-256: ${manifest.sha256}`
  ].join('\n');
  await writeFile(path.join(output,'使用说明.txt'),instructions+'\n',{flag:'wx'});
  return {output,entry:path.join(output,'index.html'),bytes:manifest.bytes,sha256:manifest.sha256,moduleCount:modules.length,format:manifest.format};
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  if(!process.argv[2])throw new Error('Usage: node scripts/export-offline.mjs OUTPUT_DIRECTORY');
  console.log(JSON.stringify(await buildOffline(process.argv[2]),null,2));
}
