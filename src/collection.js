import * as THREE from 'three';
import { scene,renderer,camera,controls,sun,hemi,collection,windUniforms,createWarmup,buildMeadow } from './main.js';
import { builders,prefetchScene } from './scenery.js';
import { sunPosition,coastSunPosition,collectionLightBalance } from './daylight-profile.js';
import {styleIllustration,setIllustrationNight,setIllustrationPalette} from './art-direction.js';
import {installQualitySettings} from './quality-settings.js';
import {collectionDefaults,collectionHomePose,collectionDefaultFrame,collectionFrustum,baseAnchoredFrustum} from './collection-layout.js';
import {getLoadingFeedback} from './loading-feedback.js';
import {createScenePreloader,createSceneSelection} from './scene-preloader.js';
import {createCameraReturn,clearOrbitInertia,installBaseNavigation} from './camera-return.js';
import {updateContactShadowCamera} from './contact-shadows.js';

const $=selector=>document.querySelector(selector);
const descriptions={
  meadow:{title:'风栖草原',description:'风走过山坡，<br>羊群把日子过成云朵。',note:'十八只小羊，沿牧道归圈。<br>夜色亮起风车的窗灯。',animation:'风车与草浪 · 羊群归圈'},
  forest:{title:'雾杉木屋',description:'山脊把风藏进针叶，<br>林深处，有一间小小石屋。',note:'188 棵杉木，溪谷与苔藓山脊。<br>放大寻找石屋、倒木与林间细节。',animation:'杉枝轻拂 · 溪谷与游雾'},
  village:{title:'坡上钟声',description:'三层石阶，十七户灯火。<br>转过街角，又是一段日常。',note:'17 栋石屋，沿坡错落生长。<br>寻找集市、工坊、水渠和屋顶的小猫。',animation:'巷中行人 · 炊烟与流水'},
  snow:{title:'雪线来信',description:'雪峰倒映在湖里，<br>一壶热水，等山风停歇。',note:'雪山、冷杉与高山湖畔的小营地。<br>寻找吉普、帐篷与篝火上冒汽的水壶。',animation:'湖波与山风 · 篝火煮水'},
  coast:{title:'白崖听海',description:'层层白垩，接住涌来的海。<br>高处的灯，替归船守望。',note:'九层白崖，细高灯塔与守塔人小屋。<br>看涌浪撞岸，海鸥掠过海蚀柱。',animation:'涌浪与撞崖水花 · 海鸥滑翔'},
  harbor:{title:'远帆货港',description:'巨轮带来远方的风，<br>岸桥把日常，轻轻接上岸。',note:'三座岸桥、层叠箱区与远洋货轮。<br>看吊具装卸、集卡接货和拖轮巡航。',animation:'岸桥装卸 · 集卡与拖轮'},
  whitehills:{title:'白墙丘居',description:'白墙拾起阳光，<br>小路把八户人家连成故事。',note:'羊圈、果树与窗前的菜园。<br>沿着小溪，寻找两座小木桥。',animation:'草坡与羊群 · 溪水与晾衣'},
  fishing:{title:'渔火小岛',description:'小巷沿着山坡生长，<br>渔火把归航的海照亮。',note:'二十一户坡地人家，七艘小渔船。<br>寻找补网棚、鱼铺、晾衣和窗前花盆。',animation:'渔网随风 · 小船归航与港湾灯火'},
  bridge:{title:'海峡长虹',description:'一抹橙红跨过海峡，<br>山路把两岸的日常相连。',note:'双塔悬索桥、盘山公路与两岸林地。<br>看双向小车过桥，小帆船驶入海湾。',animation:'桥上车流 · 海峡帆影与山风'},
  railway:{title:'山谷慢车',description:'火车穿过山与林，<br>小站把日常，留给溪水听。',note:'山间隧道、跨溪铁路与八户人家。<br>每隔 38 秒，一列蒸汽慢车经过小站。',animation:'间歇列车 · 溪流、蒸汽与山风'},
  oasis:{title:'沙漠绿洲',description:'椰枣树把清凉留在水边，<br>商队沿着风与流水，慢慢归来。',animation:'绿洲流水 · 枣叶摇曳与环湖商队'},
  tibet:{title:'雪岭藏居',description:'雪山把融水送进村庄，<br>经幡与牦牛，慢慢等风来。',animation:'经幡随风 · 牦牛漫步与融雪溪流'}
};
const keys=Object.keys(descriptions),cache=new Map();
let active=null,selectedHour=collectionDefaults.hour,visualHour=collectionDefaults.hour,sharedTime=false,fieldTime=0,transition=0;
let lightTransition={from:collectionDefaults.hour,started:performance.now()};
const host=$('#canvas-host'),world=$('#world');
const loadingFeedback=getLoadingFeedback();
const compactLayout=()=>matchMedia('(max-width:700px), (max-width:900px) and (orientation:portrait)').matches;
installQualitySettings({renderer,scene,sun,host});
const depthHaze=new THREE.Fog(0xa3b7b8,58,245),hazeDay=new THREE.Color(0xa3b7b8),hazeNight=new THREE.Color(0x253449);
const coolSky=new THREE.Color(0xd4e4ed),coolGround=new THREE.Color(0x465b68);
const alpineSky=new THREE.Color(0xcbdff1),alpineGround=new THREE.Color(0x414d6d),alpineSun=new THREE.Color(0xf3f6fa),paperSun=new THREE.Color(0xf5f4e6);
const warmScene=createWarmup(id=>({fog:['forest','village'].includes(id)?depthHaze:null}));
const scenePreloader=createScenePreloader({cache,build:id=>id==='meadow'?buildMeadow():builders[id](),style:styleIllustration,attach:root=>scene.add(root),warm:warmScene,
  onState(id,state,error){
    const button=document.querySelector(`[data-scene="${id}"]`);if(button)button.dataset.sceneState=state;
    loadingFeedback.refresh();if(error)console.warn(`Scene preload failed: ${id}`,error);
  }});
collection.lighting=true;
let stageBounds=null,navigation;
const defaultFrame=collectionDefaultFrame();
function applyDefaultView(){
  const home=collectionHomePose();
  controls.target.copy(home.target);camera.position.copy(home.position);camera.zoom=home.zoom;
  camera.updateProjectionMatrix();controls.update();
}
applyDefaultView();
function fitCollection(){
  // A phone rotation must not let an in-flight return restore an obsolete
  // desktop / portrait frustum after the new layout has already been applied.
  if(navigation&&cameraReturn.active){cameraReturn.cancel();$('#status').textContent='视角已适配屏幕';}
  const width=host.clientWidth,height=host.clientHeight,mobile=compactLayout();
  const sidebar=$('.sidebar').getBoundingClientRect(),bottom=$('.bottom-ui').getBoundingClientRect();
  const inset=parseFloat(getComputedStyle(world).getPropertyValue('--side-left'))||32;
  const left=mobile?12:inset,right=mobile?width-12:sidebar.left-28,top=mobile?sidebar.bottom+12:100;
  const stage={left,top,width:Math.max(100,right-left),height:Math.max(90,bottom.top-18-top)};
  stageBounds=stage;
  loadingFeedback.setStage(stage);
  Object.assign(camera,baseAnchoredFrustum(camera,collectionFrustum(width,height,stage,defaultFrame)));
  camera.updateProjectionMatrix();
  navigation?.syncZoom();
  revealSelectedScene();
}
function revealSelectedScene(){
  const nav=$('.scene-nav'),button=nav.querySelector('[aria-pressed="true"]');if(!button)return;
  const viewport=nav.getBoundingClientRect(),selected=button.getBoundingClientRect();
  if(!compactLayout()){
    if(selected.bottom>viewport.bottom)nav.scrollTop+=selected.bottom-viewport.bottom;
    else if(selected.top<viewport.top)nav.scrollTop+=selected.top-viewport.top;
  }else{
    if(selected.right>viewport.right)nav.scrollLeft+=selected.right-viewport.right;
    else if(selected.left<viewport.left)nav.scrollLeft+=selected.left-viewport.left;
  }
}
new ResizeObserver(fitCollection).observe(host);fitCollection();
controls.saveState();
controls.minPolarAngle=.58; // Preserve side walls and terrain volume even at the highest allowed angle.
controls.maxPolarAngle=collectionDefaults.maxPolarAngle;
sun.shadow.camera.far=120;sun.shadow.camera.top=27;sun.shadow.camera.bottom=-27;
sun.shadow.camera.left=-28;sun.shadow.camera.right=28;sun.shadow.camera.updateProjectionMatrix();
updateContactShadowCamera(sun.shadow.camera);

function timeName(hour){return hour<5||hour>=20?'夜晚':hour<9?'清晨':hour<16?'正午':hour<19?'黄昏':'蓝调时刻';}
function clockText(hour){const minutes=Math.round(hour*60)%1440;return `${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;}
function setHour(hour,user=true){
  lightTransition={from:visualHour,started:performance.now()};
  selectedHour=Number(hour);if(user)sharedTime=true;
  $('#time').value=selectedHour;$('#clock').value=clockText(selectedHour);
  for(const b of document.querySelectorAll('[data-hour]'))b.setAttribute('aria-pressed',String(Math.abs(Number(b.dataset.hour)-selectedHour)<.3));
  $('#status').textContent=`${descriptions[active]?.title||'场景加载中'}，${timeName(selectedHour)} ${clockText(selectedHour)}`;
}
$('#time').addEventListener('input',e=>setHour(e.target.value));
for(const b of document.querySelectorAll('[data-hour]'))b.addEventListener('click',()=>setHour(b.dataset.hour));
const windSlider=$('#wind');
function syncWindPresets(){
  for(const button of document.querySelectorAll('[data-wind]'))button.setAttribute('aria-pressed',String(Math.abs(Number(button.dataset.wind)-Number(windSlider.value))<.5));
}
windSlider.addEventListener('input',syncWindPresets);
for(const button of document.querySelectorAll('[data-wind]'))button.addEventListener('click',()=>{
  windSlider.value=button.dataset.wind;
  // Reuse the same event as dragging, including animation uniforms and labels.
  windSlider.dispatchEvent(new Event('input',{bubbles:true}));
});
syncWindPresets();

const selection=createSceneSelection({cache,ensure:scenePreloader.ensure,activate:activateScene,loading:loadingFeedback,
  label:id=>`正在加载${descriptions[id].title}…`,
  onFailure(id,error){console.error('Scene load failed',error);loadingFeedback.fail(`${descriptions[id].title}暂未加载成功。`,()=>selectScene(id));}});
function selectScene(id){
  if(!descriptions[id])return Promise.resolve(false);
  if(id===active&&!selection.requested)return Promise.resolve(true);
  return selection.select(id);
}
function activateScene(id){
  cameraReturn.cancel();clearOrbitInertia(camera,controls);
  for(const [key,s]of cache){s.root.visible=key===id;if(key!==id)s.light(0);}
  active=id;setIllustrationPalette(id);const data=descriptions[id];
  // All cached scenes keep the same immutable cel ramp when switching.
  controls.maxZoom=id==='forest'?4.5:['village','whitehills','coast','snow','harbor','fishing','bridge','railway','oasis','tibet'].includes(id)?4:2.8;
  $('#scene-title').textContent=data.title;$('#scene-description').innerHTML=data.description;
  $('#scene-description').title=$('#scene-description').textContent;
  $('#animation-hint').textContent=data.animation;$('#scene-index').textContent=`${String(keys.indexOf(id)+1).padStart(2,'0')} / ${String(keys.length).padStart(2,'0')}`;
  $('#sheep-label').hidden=true;
  for(const b of document.querySelectorAll('[data-scene]'))b.setAttribute('aria-pressed',String(b.dataset.scene===id));
  // Reveal the selection inside the nav only; never scroll the whole scene.
  revealSelectedScene();
  if(!sharedTime)setHour(collectionDefaults.hour,false);
  applyDefaultView();fitCollection();controls.saveState();
  transition=.5;renderer.domElement.setAttribute('aria-label',`${data.title}，单指旋转，双指缩放与平移，滚轮缩放`);
  $('#status').textContent=`${data.title}，${timeName(selectedHour)} ${clockText(selectedHour)}`;
  // Local file URLs have browser-specific history restrictions. Updating the
  // address is optional and must never prevent an offline scene switch.
  if(location.protocol!=='file:'){const url=new URL(location.href);url.searchParams.set('scene',id);history.replaceState(null,'',url);}
}
for(const b of document.querySelectorAll('[data-scene]')){
  b.addEventListener('click',()=>selectScene(b.dataset.scene));
  // Fetch a likely next module without creating another job or loading twice.
  for(const event of ['pointerenter','focus','touchstart'])b.addEventListener(event,()=>{void prefetchScene(b.dataset.scene).catch(()=>{});},{passive:true});
}
document.addEventListener('keydown',e=>{
  if(e.target.matches('input,button,select')||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key.toLowerCase()==='o'){selectScene('oasis');return;}
  if(e.key.toLowerCase()==='t'){selectScene('tibet');return;}
  const index=e.key==='0'?9:Number(e.key)-1;
  if(/^[0-9]$/.test(e.key)&&index>=0&&index<keys.length)selectScene(keys[index]);
});
function homeView(){
  const home=collectionHomePose(),view=new THREE.OrthographicCamera();
  view.position.copy(home.position);view.lookAt(home.target);view.zoom=home.zoom;
  return {...home,...baseAnchoredFrustum(view,collectionFrustum(host.clientWidth,host.clientHeight,stageBounds,defaultFrame))};
}
const cameraReturn=createCameraReturn({camera,controls,home:homeView,reducedMotion:()=>matchMedia('(prefers-reduced-motion: reduce)').matches});
navigation=installBaseNavigation({camera,controls,center:collectionHomePose().target,isReturning:()=>cameraReturn.active});
renderer.domElement.setAttribute('aria-label','风栖草原，单指旋转，双指缩放与平移，滚轮缩放，点击小羊');
collection.resetView=()=>{cameraReturn.start();navigation.syncZoom();$('#status').textContent=cameraReturn.active?'视角正在平滑归位':'视角已归位';};
controls.addEventListener('start',()=>cameraReturn.cancel());

// Light is interpolated in linear color space. The sun travels east to west,
// becomes a cool moon overnight, and keeps real projected shadows throughout.
const stops=[
  {h:0,sky:0x7386aa,ground:0x2c374f,sun:0xb8cdef,power:.60,ambient:.66,bg:0x202d42,edge:0x121f31,night:1},
  {h:4.8,sky:0x8a95b0,ground:0x4e526b,sun:0xc1cdea,power:.55,ambient:.74,bg:0x3e4c65,edge:0x27384e,night:.9},
  {h:6.5,sky:0xffdec1,ground:0x858c9b,sun:0xffce9b,power:1.8,ambient:1.7,bg:0xf4e8d4,edge:0xd7e0d5,night:.08},
  {h:9,sky:0xf8f0d8,ground:0x858d9b,sun:0xffedc8,power:2.05,ambient:2,bg:0xf3f1db,edge:0xd7e4d9,night:0},
  {h:12,sky:0xf9f4d8,ground:0x777b9a,sun:0xfff0c7,power:2.15,ambient:2.05,bg:0xf4f2dc,edge:0xd6e3d9,night:0},
  {h:15,sky:0xf9efce,ground:0x7f8197,sun:0xffe2ae,power:2.05,ambient:1.95,bg:0xf2ecd5,edge:0xd5dfd1,night:0},
  {h:17.5,sky:0xffcea4,ground:0x77728e,sun:0xffb06a,power:1.95,ambient:1.4,bg:0xf2d6bc,edge:0xc4ccd0,night:.24},
  {h:19,sky:0xb7a9ca,ground:0x565771,sun:0xffb886,power:.9,ambient:.95,bg:0x8a8aab,edge:0x59677f,night:.75},
  {h:20.5,sky:0x8091b1,ground:0x353c59,sun:0xb8cdef,power:.62,ambient:.7,bg:0x293a53,edge:0x182b40,night:1},
  {h:24,sky:0x7386aa,ground:0x2c374f,sun:0xb8cdef,power:.6,ambient:.66,bg:0x202d42,edge:0x121f31,night:1}
];
for(const stop of stops)for(const name of ['sky','ground','sun','bg','edge'])stop[name]=new THREE.Color(stop[name]);
const mix=new THREE.Color(),bg=new THREE.Color(),edge=new THREE.Color();
function lightAt(hour){
  const index=Math.max(0,stops.findIndex((s,i)=>i<stops.length-1&&hour>=s.h&&hour<=stops[i+1].h));
  const a=stops[index],b=stops[index+1],k=THREE.MathUtils.smoothstep(hour,a.h,b.h),lerp=(u,v)=>THREE.MathUtils.lerp(u,v,k);
  hemi.color.copy(a.sky).lerp(b.sky,k);hemi.groundColor.copy(a.ground).lerp(b.ground,k);hemi.intensity=lerp(a.ambient,b.ambient);
  sun.color.copy(a.sun).lerp(b.sun,k);sun.intensity=lerp(a.power,b.power);
  const night=lerp(a.night,b.night),sculpted=active==='forest'||active==='village',balance=collectionLightBalance(active,night);
  hemi.intensity*=balance.ambient;sun.intensity*=balance.direct;
  const day=1-night,cold=active==='snow'||active==='tibet';
  hemi.color.lerp(cold?alpineSky:coolSky,day*.6);hemi.groundColor.lerp(cold?alpineGround:coolGround,day*.75);
  if(hour>8&&hour<16)sun.color.lerp(cold?alpineSun:paperSun,.7);
  setIllustrationNight(night);
  sun.shadow.normalBias=.025;sun.shadow.bias=-.0001;
  sun.position.set(...(active==='coast'?coastSunPosition(hour):sunPosition(hour,true)));
  scene.fog=sculpted?depthHaze:null;depthHaze.color.copy(hazeDay).lerp(hazeNight,night);
  sun.target.position.set(0,2,0);scene.add(sun.target);
  bg.copy(a.bg).lerp(b.bg,k);edge.copy(a.edge).lerp(b.edge,k);
  world.style.background=`radial-gradient(ellipse at 65% 38%,#${bg.getHexString()},#${edge.getHexString()})`;
  const dark=night>.6;
  world.style.setProperty('--ink',dark?'#d7e1d1':'#324a42');world.style.setProperty('--muted',dark?'#acb9b7':'#7c8c78');
  world.style.setProperty('--panel',dark?'#26394bea':'#fafbf0e8');world.style.setProperty('--line',dark?'#5c6f79':'#d5dfcc');
  return night;
}
collection.update=(dt,{paused,wind})=>{
  if(!active)return; // The first model is still in the shared build pipeline.
  const returning=cameraReturn.active;
  cameraReturn.update(dt);
  if(returning)navigation.syncZoom();
  if(returning&&!cameraReturn.active)$('#status').textContent='视角已归位';
  // Keep lighting transitions responsive even when a background preview is throttled.
  const lightBlend=1-Math.exp(-(performance.now()-lightTransition.started)*.004);
  visualHour=THREE.MathUtils.lerp(lightTransition.from,selectedHour,lightBlend);
  if(Math.abs(visualHour-selectedHour)<.002)visualHour=selectedHour;
  const night=lightAt(visualHour);
  const current=cache.get(active);current.light(night);current.setTime?.(visualHour);if(!paused)current.tick(dt,wind,night);
  if(!paused){fieldTime+=dt;if(active!=='meadow')windUniforms.uTime.value=fieldTime;}
  if(transition>0){transition=Math.max(0,transition-dt);const s=cache.get(active);s.root.scale.setScalar(1-Math.sin(transition/.5*Math.PI/2)*.035);s.root.position.y=-Math.sin(transition/.5*Math.PI/2)*.35;}else{const s=cache.get(active);s.root.scale.setScalar(1);s.root.position.y=0;}
  $('#weather-label').textContent=`${timeName(selectedHour)} · ${wind<.02?'无风':wind<.3?'轻风':wind<.62?'微风':wind<.86?'和风':'强风'}`;
};
window.__wilds={selectScene,setHour,get state(){return {scene:active,time:selectedHour,visualHour,cached:[...cache.keys()],camera:camera.position.toArray(),target:controls.target.toArray(),draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,paused:window.__meadow.state.paused};}};
const requestedScene=new URLSearchParams(location.search).get('scene');
const initialScene=keys.includes(requestedScene)?requestedScene:'meadow';
export const collectionReady=(async()=>{
  let task=selectScene(initialScene),ready=await task;
  // If the visitor switches tabs during startup, await their latest selection
  // rather than treating the deliberately cancelled first choice as a failure.
  while(selection.task&&selection.task!==task){task=selection.task;ready=await task;}
  // Start without a click, only after the opening scene is usable. Idle phases
  // prepare all remaining models, ink materials and GPU shader programs.
  if(ready){
    const index=keys.indexOf(active),nearby=keys.filter(id=>id!==active).sort((a,b)=>Math.abs(keys.indexOf(a)-index)-Math.abs(keys.indexOf(b)-index));
    void scenePreloader.preload(nearby);
  }
  return ready;
})();
