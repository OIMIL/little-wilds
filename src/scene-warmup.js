import * as THREE from 'three';
import {collectionHomePose} from './collection-layout.js';

// Compile AND draw privately: compileAsync alone does not upload geometry,
// initialise depth/shadow programs, or exercise the normal/ink materials.
export function createSceneWarmup({renderer,sun,hemi,inkDetailPass,config=()=>({}),measure=null}){
  const target=new THREE.WebGLRenderTarget(64,64,{depthBuffer:true});
  return async function warm(root,id){
    const data=config(id),staging=new THREE.Scene(),light=sun.clone(),ambient=hemi.clone(),camera=new THREE.OrthographicCamera(-26,26,26,-26,.1,220);
    staging.fog=data.fog?.clone()||null;staging.add(light,ambient,light.target);
    light.position.copy(sun.position);light.target.position.copy(sun.target.position);
    const home=collectionHomePose();
    camera.position.copy(home.position);camera.lookAt(home.target);camera.updateMatrixWorld();
    const parent=root.parent,visible=root.visible;staging.add(root);root.visible=true;
    try{
      // Framing uses a shared tile envelope. Scanning every scene vertex here
      // only delayed readiness; retain opt-in measurement for diagnostics.
      if(measure)root.userData.homeFrameBounds=measure(root,camera);
      await renderer.compileAsync(staging,camera);
      const previous=renderer.getRenderTarget();
      try{renderer.setRenderTarget(target);renderer.render(staging,camera);}finally{renderer.setRenderTarget(previous);}
      await inkDetailPass.prepare(staging,camera,staging,{drawTarget:target});
    }finally{
      root.visible=visible;root.removeFromParent();if(parent)parent.add(root);
      light.shadow.dispose();
    }
  };
}
