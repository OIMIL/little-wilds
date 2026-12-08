// A double animation frame lets the browser paint the indicator before any
// synchronous model building, and keeps it until the first rendered result.
export const afterPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));

export function createLoadingQueue({paint=afterPaint,begin=()=>()=>{},now=()=>performance.now(),delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  let tail=Promise.resolve();
  return function run(details,work){
    const finish=begin(details),started=now();
    const task=tail.then(async()=>{
      try{await paint();const result=await work();await paint();return result;}
      finally{
        // Fast quality changes should read as feedback, not a one-frame flash.
        const remaining=(details.minDuration||0)-(now()-started);
        if(remaining>0)await delay(remaining);
        finish();
      }
    });
    tail=task.catch(()=>{}); // A failed scene must not block the next selection.
    return task;
  };
}

let shared;
export function getLoadingFeedback(){
  if(shared)return shared;
  const world=document.querySelector('#world'),stage=document.querySelector('#loading'),global=document.querySelector('#global-loading');
  const error=document.querySelector('#loading-error'),tasks=new Map();
  function sync(){
    const pending=[...tasks.values()],scene=[...pending].reverse().find(task=>task.kind==='scene')||pending.find(task=>task.kind==='startup'),quality=pending.find(task=>task.kind==='quality');
    world?.setAttribute('aria-busy',String(pending.length>0));
    document.querySelector('#canvas-host')?.setAttribute('aria-busy',String(Boolean(scene)));
    if(stage){stage.hidden=!scene;stage.querySelector('[data-loading-label]').textContent=scene?.label||'正在收集风景…';}
    if(global){global.hidden=!quality;global.querySelector('[data-loading-label]').textContent=quality?.label||'正在调整描边…';}
    for(const button of document.querySelectorAll('[data-scene]')){
      const busy=pending.some(task=>task.id===button.dataset.scene)||['queued','loading'].includes(button.dataset.sceneState);
      button.toggleAttribute('data-loading',busy);button.setAttribute('aria-busy',String(busy));
    }
    for(const button of document.querySelectorAll('[data-ink-detail]'))button.disabled=Boolean(quality);
  }
  function begin(details){
    const token=Symbol();tasks.set(token,details);if(error)error.hidden=true;sync();
    return ()=>{tasks.delete(token);sync();};
  }
  function setStage(bounds){
    for(const element of [stage,error])if(element)Object.assign(element.style,{left:`${bounds.left}px`,top:`${bounds.top}px`,width:`${bounds.width}px`,height:`${bounds.height}px`});
  }
  function layout(){
    const host=document.querySelector('#canvas-host'),sidebar=document.querySelector('.sidebar'),bottom=document.querySelector('.bottom-ui');
    if(!host||!sidebar||!bottom)return;
    const mobile=matchMedia('(max-width:700px), (max-width:900px) and (orientation:portrait)').matches;
    const inset=parseFloat(getComputedStyle(world).getPropertyValue('--side-left'))||32,left=mobile?12:inset;
    const right=mobile?host.clientWidth-12:sidebar.getBoundingClientRect().left-28,top=mobile?sidebar.getBoundingClientRect().bottom+12:100;
    setStage({left,top,width:Math.max(100,right-left),height:Math.max(90,bottom.getBoundingClientRect().top-18-top)});
  }
  function fail(message,retry){
    if(!error)return;
    error.hidden=false;error.querySelector('[data-error-label]').textContent=message;
    error.querySelector('button').onclick=()=>{error.hidden=true;retry();};
  }
  function cancelScenes(){for(const [token,task]of tasks)if(task.kind==='scene')tasks.delete(token);if(error)error.hidden=true;sync();}
  shared={begin,setStage,layout,fail,cancelScenes,refresh:sync,run:createLoadingQueue({begin})};
  layout();window.addEventListener('resize',layout);
  return shared;
}
