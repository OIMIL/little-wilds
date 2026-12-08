import * as THREE from 'three';
import {illustrationInkColor,illustrationInkSettings,illustrationInkViewport,setIllustrationViewport} from './art-direction.js';

// Increasing detail lowers the crease threshold, revealing secondary shapes
// and then small facets. Width is independent: it never substitutes for detail.
export function inkThresholds(detail){
  const t=THREE.MathUtils.clamp(detail,2,3)-2;
  return {normal:THREE.MathUtils.lerp(.85,.485,t),depth:THREE.MathUtils.lerp(.15,.0925,t)};
}
const isInk=m=>m.isMeshBasicMaterial&&m.side===THREE.BackSide;
export function createDetailNormalMaterial(source){
  const material=new THREE.MeshNormalMaterial({side:source.side,flatShading:source.flatShading??false,
    displacementMap:source.displacementMap??null,displacementScale:source.displacementScale??1,displacementBias:source.displacementBias??0,
    depthTest:source.depthTest,clippingPlanes:source.clippingPlanes,clipIntersection:source.clipIntersection});
  // Keep the original vertex deformation and fragment discard hooks. This is
  // essential for wind, moving water and trains clipped at the tile boundary.
  material.onBeforeCompile=(shader,renderer)=>{
    // MeshNormalMaterial omits this chunk; train clipping / canopy wind hooks
    // need the same insertion point as the beauty and shadow shader passes.
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n#include <worldpos_vertex>');
    source.onBeforeCompile.call(source,shader,renderer);
    const viewport=illustrationInkViewport();shader.uniforms.uDetailViewport=viewport.size;shader.uniforms.uDetailRatio=viewport.ratio;shader.uniforms.uDetailAdaptive=viewport.adaptive;
    shader.vertexShader='attribute float inkSpan;uniform vec2 uDetailViewport;uniform float uDetailRatio;uniform vec4 uDetailAdaptive;varying float vDetailWeight;\n'+shader.vertexShader;
    // Append after deformation: botanical wind shaders replace project_vertex
    // entirely, so relying on that chunk would leave the varying unassigned.
    shader.vertexShader=shader.vertexShader.replace(/\n}\s*$/,`
      float detailSpan=inkSpan;
      #ifdef USE_INSTANCING
        detailSpan*=min(length(instanceMatrix[0].xyz),min(length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)));
      #endif
      float detailPixels=detailSpan*abs(projectionMatrix[1][1])*uDetailViewport.y*.5/(uDetailRatio*max(.001,gl_Position.w));
      vDetailWeight=smoothstep(uDetailAdaptive.z,uDetailAdaptive.w,detailPixels);
      }
    `);
    shader.fragmentShader='varying float vDetailWeight;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace(/\n}\s*$/,'\n gl_FragColor.a=vDetailWeight;\n}');
  };
  material.defaultAttributeValues={...material.defaultAttributeValues,inkSpan:[100]};
  material.customProgramCacheKey=()=>`${source.customProgramCacheKey()}|wilds-detail-normal-v2`;
  material.visible=source.visible&&!isInk(source);
  return material;
}

export function createInkDetailPass(renderer){
  const color=new THREE.WebGLRenderTarget(1,1,{samples:4});
  color.texture.colorSpace=THREE.LinearSRGBColorSpace;
  const normals=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
  const coverage=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
  normals.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
  const cache=new WeakMap(),materials=new Set(),size=new THREE.Vector2(),clearColor=new THREE.Color();
  const uniforms={tColor:{value:color.texture},tInk:{value:coverage.texture},tNormal:{value:normals.texture},tDepth:{value:normals.depthTexture},
    uStep:{value:new THREE.Vector2()},uTexel:{value:new THREE.Vector2()},uNormalThreshold:{value:.85},uDepthThreshold:{value:.15},
    uDepthRange:{value:220},uDetailOpacity:{value:1},uInk:{value:illustrationInkColor()}};
  const material=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,transparent:false,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D tColor;uniform sampler2D tNormal;uniform sampler2D tDepth;
      uniform vec2 uStep;uniform vec2 uTexel;uniform float uNormalThreshold;uniform float uDepthThreshold;uniform float uDepthRange;uniform vec3 uInk;varying vec2 vUv;
      float inkAt(vec2 uv){
        vec4 centre=texture2D(tNormal,uv);
        float line=0.;
        if(centre.a>.05){
          vec3 n=centre.rgb*2.-1.;float d=texture2D(tDepth,uv).r;
          for(int axis=0;axis<2;axis++){
            vec2 stepUV=axis==0?vec2(uStep.x,0.):vec2(0.,uStep.y);
            vec4 a=texture2D(tNormal,uv-stepUV),b=texture2D(tNormal,uv+stepUV);
            // Do not add a second silhouette outside the existing ink shells.
            if(a.a>.05&&b.a>.05){
              float na=length(n-(a.rgb*2.-1.)),nb=length(n-(b.rgb*2.-1.));
              float crease=max(na,nb);
              float da=texture2D(tDepth,uv-stepUV).r,db=texture2D(tDepth,uv+stepUV).r;
              // Second difference ignores the ordinary slope of a flat surface.
              float ridge=abs(da+db-2.*d)*uDepthRange;
              // Changes on BOTH sides indicate a narrow feature, not a broad
              // structural edge. Keep leaves, window bars and rails in light ink.
              float dense=smoothstep(uNormalThreshold*.6,uNormalThreshold,min(na,nb));
              float thinDepth=step(0.,(da-d)*(db-d))*smoothstep(uDepthThreshold*.5,uDepthThreshold,min(abs(da-d),abs(db-d))*uDepthRange);
              float structure=smoothstep(uNormalThreshold,uNormalThreshold*1.5,crease)*mix(1.,.22,dense);
              float relief=smoothstep(uDepthThreshold,uDepthThreshold*2.,ridge)*mix(1.,.22,thinDepth);
              line=max(line,max(structure,relief));
            }
          }
        }
        return line*centre.a;
      }
      void main(){
        gl_FragColor=vec4(inkAt(vUv),0.,0.,1.);
      }`});
  const composite=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,transparent:false,
    vertexShader:material.vertexShader,
    fragmentShader:`uniform sampler2D tColor;uniform sampler2D tInk;uniform vec2 uTexel;uniform vec3 uInk;uniform float uDetailOpacity;varying vec2 vUv;
      void main(){
        vec4 base=texture2D(tColor,vUv);
        // Four cheap subpixel mask taps, rather than recomputing the full
        // normal/depth detector four times per output pixel. Colour stays sharp.
        float line=(texture2D(tInk,vUv+uTexel*vec2(-.5,-.5)).r+texture2D(tInk,vUv+uTexel*vec2(.5,-.5)).r+texture2D(tInk,vUv+uTexel*vec2(-.5,.5)).r+texture2D(tInk,vUv+uTexel*vec2(.5,.5)).r)*.25;
        // The offscreen beauty pass is premultiplied by its coverage. Convert
        // straight colour, then premultiply again for the transparent canvas;
        // otherwise smoke and antialiased tile edges acquire bright halos.
        vec3 surface=base.rgb/max(base.a,.0001);
        // Ink only darkens. A fixed blue mixed into an almost-black night
        // surface used to make creases look emissive instead of drawn.
        gl_FragColor=vec4(mix(surface,min(surface,uInk),line*.80*uDetailOpacity),base.a);
        #include <colorspace_fragment>
        gl_FragColor.rgb*=gl_FragColor.a;
      }`});
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material),postScene=new THREE.Scene(),postCamera=new THREE.Camera();postScene.add(quad);
  function normalMaterial(source){
    let m=cache.get(source);if(!m){m=createDetailNormalMaterial(source);cache.set(source,m);materials.add(m);}m.visible=source.visible&&!isInk(source);return m;
  }
  return {
    async prepare(root,camera,targetScene,{drawTarget}={}){
      const swaps=[];
      try{
        root.traverse(object=>{
          if(!object.isMesh)return;
          swaps.push([object,object.material]);object.material=Array.isArray(object.material)?object.material.map(normalMaterial):normalMaterial(object.material);
        });
        await renderer.compileAsync(root,camera,targetScene);
        if(drawTarget){
          const previous=renderer.getRenderTarget(),shadowUpdate=renderer.shadowMap.autoUpdate;
          try{renderer.shadowMap.autoUpdate=false;renderer.setRenderTarget(drawTarget);renderer.render(root,camera);}
          finally{renderer.setRenderTarget(previous);renderer.shadowMap.autoUpdate=shadowUpdate;}
        }
      }finally{for(const [object,original]of swaps)object.material=original;}
    },
    render(scene,camera){
      const {width,detail}=illustrationInkSettings();
      renderer.getDrawingBufferSize(size);const ratio=renderer.getPixelRatio(),profile=setIllustrationViewport(size.x,size.y,ratio);
      if(detail<=1||width<.01){renderer.render(scene,camera);return;}
      if(color.width!==size.x||color.height!==size.y)color.setSize(size.x,size.y);
      // Match the actual output resolution, including retina / quality settings.
      const w=Math.max(1,Math.round(size.x)),h=Math.max(1,Math.round(size.y));
      if(normals.width!==w||normals.height!==h)normals.setSize(w,h);
      if(coverage.width!==w||coverage.height!==h)coverage.setSize(w,h);
      const threshold=inkThresholds(detail);uniforms.uNormalThreshold.value=threshold.normal*profile.creaseScale;uniforms.uDepthThreshold.value=threshold.depth*profile.creaseScale;
      uniforms.uDetailOpacity.value=profile.detailOpacity;
      uniforms.uDepthRange.value=camera.far-camera.near;
      const radius=Math.max(.4,Math.min(1.65,Math.max(.65,width*.52))*profile.widthScale)*ratio;uniforms.uStep.value.set(radius/w,radius/h);uniforms.uTexel.value.set(1/w,1/h);
      const target=renderer.getRenderTarget(),autoClear=renderer.autoClear,shadowUpdate=renderer.shadowMap.autoUpdate;
      const background=scene.background,alpha=renderer.getClearAlpha();renderer.getClearColor(clearColor);
      const swaps=[],hidden=[];
      try{
        renderer.autoClear=true;renderer.setRenderTarget(color);renderer.render(scene,camera);
        scene.traverseVisible(object=>{
          if(object.isMesh){
            // Fine grass is already a drawn texture: outlining every blade
            // would obscure paths and turn a light meadow into a black carpet.
            const grass=object.isInstancedMesh&&object.geometry.attributes.position.count===5&&object.count>5000;
            const mist=!Array.isArray(object.material)&&object.material.transparent&&object.material.opacity<.5;
            if(grass||mist||object.userData.noInk){hidden.push(object);return;}
            swaps.push([object,object.material]);object.material=Array.isArray(object.material)?object.material.map(normalMaterial):normalMaterial(object.material);
          }
          else if(object.isLine||object.isPoints||object.isSprite){hidden.push(object);}
        });
        for(const object of hidden)object.visible=false;
        scene.background=null;renderer.setClearColor(0x000000,0);renderer.shadowMap.autoUpdate=false;
        renderer.setRenderTarget(normals);renderer.render(scene,camera);
        for(const [object,original]of swaps)object.material=original;swaps.length=0;
        for(const object of hidden)object.visible=true;hidden.length=0;
        quad.material=material;renderer.setRenderTarget(coverage);renderer.render(postScene,postCamera);
        quad.material=composite;renderer.setRenderTarget(target);renderer.render(postScene,postCamera);
      }finally{
        for(const [object,original]of swaps)object.material=original;
        for(const object of hidden)object.visible=true;
        scene.background=background;renderer.setClearColor(clearColor,alpha);renderer.autoClear=autoClear;renderer.shadowMap.autoUpdate=shadowUpdate;renderer.setRenderTarget(target);
      }
    },
    dispose(){color.dispose();normals.dispose();coverage.dispose();normals.depthTexture.dispose();quad.geometry.dispose();material.dispose();composite.dispose();for(const m of materials)m.dispose();}
  };
}
