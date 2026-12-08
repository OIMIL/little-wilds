import {setIllustrationSettings} from './art-direction.js';
import {adaptivePixelRatio} from './ink-profile.js';
import {getLoadingFeedback} from './loading-feedback.js';

export const qualityDefaults=Object.freeze({inkWidth:1,inkDetail:2,saturation:1,contrast:1,grain:1,resolution:0,shadows:2048});
const defaults=qualityDefaults;
const limits={inkWidth:[0,5],inkDetail:[1,3],saturation:[.65,1.4],contrast:[.8,1.3],grain:[0,2]};
const storageKey='little-wilds-quality-v4';
export function normalizeQualitySettings(saved={},legacy=false){
  const settings={...defaults};
  for(const key of Object.keys(defaults))if(Number.isFinite(saved?.[key]))settings[key]=saved[key];
  if(legacy&&Number.isFinite(saved?.inkDetail))settings.inkDetail=saved.inkDetail+1;
  for(const [key,[lo,hi]]of Object.entries(limits))settings[key]=Math.max(lo,Math.min(hi,settings[key]));
  settings.inkDetail=Math.round(settings.inkDetail);
  if(![0,1,1.5,2].includes(settings.resolution))settings.resolution=0;
  if(![0,1024,2048,4096].includes(settings.shadows))settings.shadows=2048;
  return settings;
}
export function migrateQualitySettings(saved,version=4){
  const settings=normalizeQualitySettings(saved,version===1);
  // Move the previous default to the requested level once. A deliberate level
  // 1 selection in the new version still persists, as do other custom settings.
  if(version<3&&settings.inkDetail===1)settings.inkDetail=2;
  if(version<4&&settings.resolution===2)settings.resolution=0;
  return settings;
}
export function installQualitySettings({renderer,scene,sun,host}){
  const trigger=document.querySelector('#quality-toggle'),panel=document.querySelector('#quality-panel');
  const loadingFeedback=getLoadingFeedback();
  let settings={...defaults};
  try{for(const version of [4,3,2,1]){const saved=localStorage.getItem(`little-wilds-quality-v${version}`);if(saved){settings=migrateQualitySettings(JSON.parse(saved),version);break;}}}catch{}
  function syncResolution(){
    const ratio=adaptivePixelRatio(host.clientWidth,host.clientHeight,window.devicePixelRatio||1,settings.resolution);
    if(Math.abs(renderer.getPixelRatio()-ratio)>.001){renderer.setPixelRatio(ratio);renderer.setSize(host.clientWidth,host.clientHeight);}
  }
  function apply(){
    settings=normalizeQualitySettings(settings);setIllustrationSettings(settings);
    syncResolution();
    const enabled=settings.shadows>0;
    if(renderer.shadowMap.enabled!==enabled){renderer.shadowMap.enabled=enabled;scene.traverse(o=>{if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])m.needsUpdate=true;});}
    if(enabled&&sun.shadow.mapSize.x!==settings.shadows){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.setScalar(settings.shadows);sun.shadow.needsUpdate=true;}
    for(const input of panel.querySelectorAll('[data-quality]')){
      const key=input.dataset.quality;input.value=String(settings[key]);const output=panel.querySelector(`[data-quality-value="${key}"]`);
      if(output)output.textContent=key==='grain'&&settings[key]===0?'关闭':`${settings[key].toFixed(2)}×`;
    }
    for(const button of panel.querySelectorAll('[data-ink-detail]'))button.setAttribute('aria-pressed',String(Number(button.dataset.inkDetail)===settings.inkDetail));
    try{localStorage.setItem(storageKey,JSON.stringify(settings));}catch{}
  }
  function open(value){panel.hidden=!value;trigger.setAttribute('aria-expanded',String(value));}
  trigger.addEventListener('click',()=>open(panel.hidden));
  document.addEventListener('pointerdown',event=>{if(!panel.hidden&&!panel.contains(event.target)&&!trigger.contains(event.target))open(false);});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){open(false);trigger.focus();}});
  for(const input of panel.querySelectorAll('[data-quality]'))input.addEventListener('input',()=>{settings[input.dataset.quality]=Number(input.value);apply();});
  function changeInk(level,reset=false){
    if(!reset&&settings.inkDetail===level)return;
    loadingFeedback.run({kind:'quality',minDuration:260,label:reset?'正在恢复默认画质…':'正在调整描边…'},()=>{
      settings=reset?{...defaults}:{...settings,inkDetail:level};apply();
    }).then(()=>{document.querySelector('#quality-feedback').textContent=reset?'已恢复全部默认画质':`描边已切换至 ${level} 档`;})
      .catch(error=>{console.error('Quality update failed',error);loadingFeedback.fail('画面调整未能完成，请重试。',()=>changeInk(level,reset));});
  }
  for(const button of panel.querySelectorAll('[data-ink-detail]'))button.addEventListener('click',()=>changeInk(Number(button.dataset.inkDetail)));
  document.querySelector('#quality-reset').addEventListener('click',()=>changeInk(defaults.inkDetail,true));
  new ResizeObserver(syncResolution).observe(host);
  window.addEventListener('resize',syncResolution);
  // Moving a browser between displays may change DPR without changing CSS size.
  function watchDensity(){
    const query=window.matchMedia(`(resolution: ${window.devicePixelRatio||1}dppx)`);
    query.addEventListener('change',()=>{syncResolution();watchDensity();},{once:true});
  }
  watchDensity();apply();return {apply};
}
