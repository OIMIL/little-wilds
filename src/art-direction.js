import * as THREE from 'three';
import {inkDeviceProfile} from './ink-profile.js';
import {applyContactShadows} from './contact-shadows.js';

// One material language for the whole collection. Environment palettes stay
// local, but value steps, ink and the subtle paper finish no longer drift.
export const CEL_BANDS=Object.freeze([90,162,230,255]);
export const INK=0x394258;
export const NIGHT_INK=0x0d141f;
export const OUTLINE_SCALE=1.02;
export const celRamp=new THREE.DataTexture(new Uint8Array(CEL_BANDS),4,1,THREE.RedFormat);
celRamp.minFilter=celRamp.magFilter=THREE.NearestFilter;
celRamp.needsUpdate=true;
const paperDay={value:1},paletteGain={value:new THREE.Vector3(1,1,1)},paletteSaturation={value:1},styled=new WeakSet();
const styleInk={value:1},styleDetail={value:2},styleColor={value:1},styleContrast={value:1},styleGrain={value:1},inkMaterials=new Set(),drawnLines=new Map();
const inkColor=new THREE.Color(INK),nightInkColor=new THREE.Color(NIGHT_INK);
const inkViewport={value:new THREE.Vector2(1,1)},inkPixelRatio={value:1};
const inkAdaptive={value:new THREE.Vector4(1,1,1.5,9)},lineAdaptiveOpacity={value:1};
let deviceInk=inkDeviceProfile(1280,720,2);
export function setIllustrationViewport(width,height,ratio=1){
  inkViewport.value.set(width,height);inkPixelRatio.value=ratio;
  deviceInk=inkDeviceProfile(width/ratio,height/ratio,ratio);
  inkAdaptive.value.set(deviceInk.widthScale,deviceInk.opacity,deviceInk.featureMin,deviceInk.featureMax);
  lineAdaptiveOpacity.value=deviceInk.opacity;
  return deviceInk;
}
export function illustrationInkViewport(){return {size:inkViewport,ratio:inkPixelRatio,adaptive:inkAdaptive};}
// Preserve the thickness of each component through static batching. A fence
// rail must not inherit the bounding size of the entire merged village.
export function prepareInkShell(shell){
  prepareInkSurface(shell,true);
}
export function prepareInkSurface(shell,isShell=false){
  if(shell.geometry.hasAttribute('inkSpan'))return;
  if(isShell&&shell.parent?.isMesh)shell.scale.setScalar(1);
  shell.updateWorldMatrix(true,false);
  const source=shell.geometry,geometry=new THREE.BufferGeometry();
  // Isolate the per-object inkSpan attribute, not the live animation buffers.
  // Water / foam update attributes and drawRange captured before styling.
  for(const [name,attribute]of Object.entries(source.attributes))geometry.setAttribute(name,attribute);
  geometry.index=source.index;geometry.drawRange=source.drawRange;
  geometry.groups=source.groups.map(group=>({...group}));
  geometry.morphAttributes={...source.morphAttributes};geometry.morphTargetsRelative=source.morphTargetsRelative;
  if(!source.boundingBox)source.computeBoundingBox();
  geometry.boundingBox=source.boundingBox.clone();geometry.boundingSphere=source.boundingSphere?.clone()||null;
  geometry.name=source.name;geometry.userData={...source.userData};
  const size=geometry.boundingBox.getSize(new THREE.Vector3()),scale=new THREE.Vector3().setFromMatrixScale(shell.matrixWorld);
  const spans=[size.x*Math.abs(scale.x),size.y*Math.abs(scale.y),size.z*Math.abs(scale.z)].filter(v=>v>1e-5);
  const span=spans.length?Math.min(...spans):0;
  geometry.setAttribute('inkSpan',new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(span),1));
  shell.geometry=geometry;
}
export function illustrationInkColor(){return inkColor;}
export function illustrationInkSettings(){return {width:styleInk.value,detail:styleDetail.value};}
export function setIllustrationSettings({inkWidth=1,inkDetail=2,saturation=1,contrast=1,grain=1}={}){
  styleInk.value=THREE.MathUtils.clamp(inkWidth,0,5);styleDetail.value=Math.round(THREE.MathUtils.clamp(inkDetail,1,3));styleColor.value=saturation;styleContrast.value=contrast;styleGrain.value=grain;
  for(const m of inkMaterials)m.visible=styleInk.value>.01;
}
// Small albedo corrections rather than an exposure wash. Pale plaster/snow
// taper out of the correction, and moonlight/emissive windows remain intact.
const palettes={
  meadow:[1,1,1,1],forest:[1.015,1.075,1.060,1.08],
  village:[1.035,1.055,1.070,1.06],snow:[1.030,1.045,1.055,1.025],
  coast:[1.020,1.060,1.065,1.045],harbor:[1.025,1.060,1.075,1.07],
  whitehills:[1.020,1.065,1.065,1.06],fishing:[1.020,1.055,1.055,1.055],
  bridge:[1.025,1.055,1.060,1.055],railway:[1.025,1.060,1.055,1.055],oasis:[1.015,1.030,1.045,1.025],tibet:[1.015,1.035,1.045,1.025]
};
export function setIllustrationPalette(id){
  const p=palettes[id]||palettes.meadow;paletteGain.value.set(p[0],p[1],p[2]);paletteSaturation.value=p[3];
}

export function setIllustrationNight(night){
  const n=THREE.MathUtils.clamp(night,0,1);paperDay.value=1-n;
  inkColor.setHex(INK).lerp(nightInkColor,n);
  for(const m of inkMaterials)m.color.copy(inkColor);
  for(const [m,day]of drawnLines)m.color.copy(day).lerp(nightInkColor,n*.9);
}

export function styleIllustration(root){
  const report={toon:0,ink:0,glass:0};
  root.traverse(object=>{
    if(!object.isMesh&&!object.isLine)return;
    if(object.isMesh&&!Array.isArray(object.material)&&object.material.isMeshBasicMaterial&&object.material.side===THREE.BackSide)prepareInkShell(object);
    else if(object.isMesh)prepareInkSurface(object);
    for(const material of Array.isArray(object.material)?object.material:[object.material]){
      if(styled.has(material))continue;
      styled.add(material);
      if(object.isLine){
        // Ink / pencil marks darken at night; bright foam and flowing-water
        // highlights keep their own colour rather than becoming black lines.
        if(material.color&&(object.userData.comicEdges||material.color.getHex()===INK||material.color.r*.2126+material.color.g*.7152+material.color.b*.0722<.20)){
          const day=material.color.clone();drawnLines.set(material,day);material.color.copy(day).lerp(nightInkColor,(1-paperDay.value)*.9);
          const compile=material.onBeforeCompile,key=material.customProgramCacheKey();material.transparent=true;
          material.onBeforeCompile=function(shader,renderer){
            compile.call(this,shader,renderer);if(shader.uniforms.uLineAdaptiveOpacity)return;
            shader.uniforms.uLineAdaptiveOpacity=lineAdaptiveOpacity;
            shader.fragmentShader='uniform float uLineAdaptiveOpacity;\n'+shader.fragmentShader;
            shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=uLineAdaptiveOpacity;');
          };
          material.customProgramCacheKey=()=>`${key}|device-pencil-v1`;material.needsUpdate=true;
        }
        continue;
      }
      if(material.isMeshToonMaterial){
        material.gradientMap=celRamp;
        const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
        const fill=material.userData.chalkFill?'vec3(.42,.46,.50)':'vec3(.24,.28,.38)';
        const snowSurface=material.userData.snowSurface===true;
        material.onBeforeCompile=function(shader,renderer){
          compile.call(this,shader,renderer);
          applyContactShadows(shader);
          if(shader.uniforms.uWildsDay)return; // A cloned wind material can already carry this hook.
          shader.uniforms.uWildsDay=paperDay;
          shader.uniforms.uWildsPaletteGain=paletteGain;
          shader.uniforms.uWildsSaturation=paletteSaturation;
          shader.uniforms.uStyleColor=styleColor;shader.uniforms.uStyleContrast=styleContrast;shader.uniforms.uStyleGrain=styleGrain;
          if(snowSurface){
            shader.vertexShader='attribute float snowCoverage;varying float vSnowCoverage;\n'+shader.vertexShader;
            shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSnowCoverage=snowCoverage;');
            shader.fragmentShader='varying float vSnowCoverage;\n'+shader.fragmentShader;
          }
          shader.fragmentShader='uniform float uStyleColor;uniform float uStyleContrast;uniform float uStyleGrain;uniform float uWildsDay;uniform vec3 uWildsPaletteGain;uniform float uWildsSaturation;\n'+shader.fragmentShader;
          shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
            outgoingLight=max(outgoingLight,diffuseColor.rgb*${fill}*uWildsDay);
            ${snowSurface?'outgoingLight=max(outgoingLight,diffuseColor.rgb*vec3(.86,.88,.91)*uWildsDay*clamp(vSnowCoverage,0.,1.));':''}
            float wildsLuma=dot(outgoingLight,vec3(.2126,.7152,.0722));
            vec3 wildsFresh=mix(vec3(wildsLuma),outgoingLight,uWildsSaturation)*uWildsPaletteGain;
            outgoingLight=mix(outgoingLight,wildsFresh,uWildsDay*(1.-.65*smoothstep(.5,1.2,wildsLuma)));
            float styleLuma=dot(outgoingLight,vec3(.2126,.7152,.0722));
            outgoingLight=mix(vec3(styleLuma),outgoingLight,uStyleColor);
            outgoingLight=max(vec3(0.),(outgoingLight-vec3(.22))*uStyleContrast+vec3(.22));
            float wildsGrain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
            outgoingLight*=1.+uStyleGrain*(wildsGrain-.5)*.018;
            #include <opaque_fragment>
          `);
        };
        material.customProgramCacheKey=()=>`${key}|wilds-paper-v3|${fill}|contact-penumbra-v1|snow-fill-${snowSurface}`;
        material.needsUpdate=true;report.toon++;
      }else if(material.isMeshBasicMaterial&&material.side===THREE.BackSide){
        material.color.copy(inkColor);material.visible=styleInk.value>.01;inkMaterials.add(material);
        material.transparent=true;material.depthWrite=false;material.alphaToCoverage=true;
        const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
        material.onBeforeCompile=function(shader,renderer){compile.call(this,shader,renderer);if(shader.uniforms.uStyleInk)return;shader.uniforms.uStyleInk=styleInk;
          shader.uniforms.uInkViewport=inkViewport;shader.uniforms.uInkPixelRatio=inkPixelRatio;shader.uniforms.uInkAdaptive=inkAdaptive;
          shader.vertexShader='attribute float inkSpan;uniform float uStyleInk;uniform vec2 uInkViewport;uniform float uInkPixelRatio;uniform vec4 uInkAdaptive;varying float vInkStrength;\n'+shader.vertexShader;
          shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
            float inkPixels=inkSpan*abs(projectionMatrix[1][1])*uInkViewport.y*.5/(uInkPixelRatio*max(.001,gl_Position.w));
            float inkBody=smoothstep(uInkAdaptive.z*.4,uInkAdaptive.w*.56,inkPixels);
            vInkStrength=mix(.06,.95,inkBody)*uInkAdaptive.y;
            vec2 inkDirection=(projectionMatrix*vec4(normalize(normalMatrix*normal),0.)).xy;
            float inkRadius=uStyleInk*mix(.08,.72,inkBody)*uInkPixelRatio*uInkAdaptive.x;
            gl_Position.xy+=inkDirection/max(length(inkDirection),.0001)*inkRadius*2./uInkViewport*gl_Position.w;
          `);
          shader.fragmentShader='varying float vInkStrength;\n'+shader.fragmentShader;
          shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vInkStrength;');};
        material.customProgramCacheKey=()=> `${key}|wilds-adaptive-ink-v3`;material.needsUpdate=true;report.ink++;
      }else if(material.isMeshPhongMaterial){
        const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
        material.onBeforeCompile=function(shader,renderer){compile.call(this,shader,renderer);applyContactShadows(shader);};
        material.customProgramCacheKey=()=>`${key}|contact-penumbra-v1`;material.needsUpdate=true;
        // Glass can remain transparent, but must not look like polished plastic.
        material.shininess=Math.min(material.shininess,18);
        material.specular.setHex(0x596875);report.glass++;
      }
    }
  });
  root.userData.artDirection='four-band cel, blue-violet ink, matte paper';
  return report;
}
