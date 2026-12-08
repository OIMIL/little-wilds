import {afterPaint} from './loading-feedback.js';

function idleTurn(callback){
  if(typeof requestIdleCallback==='function'){
    const id=requestIdleCallback(callback,{timeout:1800});return ()=>cancelIdleCallback(id);
  }
  const id=setTimeout(callback,60);return ()=>clearTimeout(id);
}

// A single cooperative pipeline: build → style → shader warmup. Background
// phases yield to input/paint, and an explicit selection jumps ahead at the
// next phase boundary. Every consumer shares the same in-flight promise.
export function createScenePreloader({cache,build,style,attach,warm=async()=>{},onState=()=>{},paint=afterPaint,idle=idleTurn}){
  const jobs=new Map();let running=false,wake=null;
  function turn(priority){
    if(priority)return paint();
    return new Promise(resolve=>{
      let cancel=()=>{};
      const resume=()=>{cancel();wake=null;resolve();};wake=resume;cancel=idle(resume);
    });
  }
  async function drain(){
    if(running)return;running=true;
    try{
      while(jobs.size){
        await turn([...jobs.values()].some(job=>job.priority));
        const job=[...jobs.values()].sort((a,b)=>Number(b.priority)-Number(a.priority))[0];
        if(!job)continue;
        try{
          if(job.phase===0){onState(job.id,'loading');job.result=await build(job.id);job.result.root.visible=false;job.phase=1;}
          else if(job.phase===1){await style(job.result.root);job.phase=2;}
          else{
            await warm(job.result.root,job.id);job.result.light?.(0);attach(job.result.root);
            cache.set(job.id,job.result);jobs.delete(job.id);onState(job.id,'ready');job.resolve(job.result);
          }
        }catch(error){jobs.delete(job.id);onState(job.id,'error',error);job.reject(error);}
      }
    }finally{running=false;}
  }
  function ensure(id,{priority=false}={}){
    if(cache.has(id))return Promise.resolve(cache.get(id));
    let job=jobs.get(id);
    if(!job){
      let resolve,reject;const promise=new Promise((ok,fail)=>{resolve=ok;reject=fail;});
      job={id,priority,phase:0,promise,resolve,reject};jobs.set(id,job);onState(id,'queued');
    }
    if(priority){job.priority=true;wake?.();}
    void drain();return job.promise;
  }
  return {ensure,preload(ids){return Promise.allSettled(ids.map(id=>ensure(id)));}};
}

export function createSceneSelection({cache,ensure,activate,loading,onFailure=()=>{},label=id=>`正在加载${id}…`,paint=afterPaint}){
  let version=0,requested=null,task=null;
  function select(id){
    if(id===requested)return task;
    const ticket=++version;loading.cancelScenes();
    // Ready really means GPU-ready: no spinner, paint barrier or loading queue.
    if(cache.has(id)){
      requested=null;
      try{activate(id);task=Promise.resolve(true);}catch(error){onFailure(id,error);task=Promise.resolve(false);}
      return task;
    }
    requested=id;const finish=loading.begin({kind:'scene',id,label:label(id)});
    task=(async()=>{
      await paint();if(ticket!==version)return false;
      await ensure(id,{priority:true});if(ticket!==version)return false;
      activate(id);await paint();return true;
    })().catch(error=>{if(ticket===version)onFailure(id,error);return false;})
      .finally(()=>{finish();if(ticket===version)requested=null;});
    return task;
  }
  return {select,get requested(){return requested;},get task(){return task;}};
}
