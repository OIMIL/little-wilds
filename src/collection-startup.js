import {afterPaint,getLoadingFeedback} from './loading-feedback.js';

const feedback=getLoadingFeedback(),id=new URLSearchParams(location.search).get('scene')||'meadow';
const finish=feedback.begin({kind:'startup',id,label:'正在收集风景…'});
// Defer even the meadow module's initial construction until the HTML spinner
// has painted. Bundling still inlines this import for the offline version.
window.__wildsReady=(async()=>{
  try{
    await afterPaint();
    const {collectionReady}=await import('./collection.js');
    if(!await collectionReady)throw new Error('Initial scene did not finish loading');
    await afterPaint();
  }catch(error){
    feedback.fail('风景暂未加载成功，请重试。',()=>location.reload());
    throw error;
  }finally{finish();}
})();
window.__wildsReady.catch(error=>console.error('Scene startup failed',error));
