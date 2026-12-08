import * as THREE from 'three';

const depthRange={value:119.5},worldSize={value:new THREE.Vector2(56,54)};
export function updateContactShadowCamera(camera){depthRange.value=camera.far-camera.near;worldSize.value.set(camera.right-camera.left,camera.top-camera.bottom);}
export const contactPenumbra=distance=>Math.min(.85,.022+Math.max(0,distance)*.07);
const disk=[[-.326,-.406],[-.840,-.074],[-.696,.457],[-.203,.621],[.962,-.195],[.473,-.480],[.519,.767],[.185,-.893],[.507,.064],[.896,.412],[-.322,-.933],[-.792,-.598]];
const offset=([x,y])=>`vec2(${x.toFixed(3)},${y.toFixed(3)})`;
const blockerSamples=disk.slice(0,8).map(p=>`wildsBlocker(shadowMap,uv,receiver,gradient,${offset(p)}*searchSize,blockerSum,blockerCount);`).join('\n');
const filterSamples=disk.map(p=>`visibility+=wildsCompare(shadowMap,uv,receiver,gradient,${offset(p)}*filterSize);`).join('\n');
const shadowFunction=`
uniform float uWildsShadowDepth;
uniform vec2 uWildsShadowWorld;
float wildsDepth(sampler2D map,vec2 uv){return unpackRGBAToDepth(texture2D(map,clamp(uv,vec2(.001),vec2(.999))));}
void wildsBlocker(sampler2D map,vec2 uv,float receiver,vec2 gradient,vec2 delta,inout float sum,inout float count){
  float depth=wildsDepth(map,uv+delta)-dot(gradient,delta);
  if(depth<receiver-.00008){sum+=depth;count+=1.;}
}
float wildsCompare(sampler2D map,vec2 uv,float receiver,vec2 gradient,vec2 delta){
  return step(receiver+dot(gradient,delta),wildsDepth(map,uv+delta));
}
float getShadow(sampler2D shadowMap,vec2 shadowMapSize,float shadowIntensity,float shadowBias,float shadowRadius,vec4 shadowCoord){
  #if defined(SHADOWMAP_TYPE_VSM) || defined(USE_REVERSED_DEPTH_BUFFER)
    return wildsOriginalShadow(shadowMap,shadowMapSize,shadowIntensity,shadowBias,shadowRadius,shadowCoord);
  #else
    vec3 coordinate=shadowCoord.xyz/shadowCoord.w;
    vec3 dx=dFdx(coordinate),dy=dFdy(coordinate);
    float determinant=dx.x*dy.y-dx.y*dy.x;
    vec2 gradient=abs(determinant)>.0000000001?vec2(dy.y*dx.z-dx.y*dy.z,dx.x*dy.z-dy.x*dx.z)/determinant:vec2(0.);
    gradient=clamp(gradient,vec2(-2.),vec2(2.));
    vec2 uv=coordinate.xy;
    if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))||coordinate.z>1.)return 1.;
    float receiver=coordinate.z+shadowBias,blockerSum=0.,blockerCount=0.;
    vec2 texel=1./shadowMapSize,searchSize=max(texel*1.2,vec2(.72)/uWildsShadowWorld);
    wildsBlocker(shadowMap,uv,receiver,gradient,vec2(0.),blockerSum,blockerCount);
    ${blockerSamples}
    if(blockerCount<.5)return 1.;
    // Orthographic light depth gives the actual blocker/receiver separation.
    // A receiver-plane correction keeps large kernels from self-shadowing hills.
    float distance=max(0.,receiver-blockerSum/blockerCount)*uWildsShadowDepth;
    float penumbra=min(.85,.022+distance*.07);
    vec2 filterSize=max(texel*.65,vec2(penumbra)/uWildsShadowWorld);
    float visibility=0.;
    ${filterSamples}
    return mix(1.,visibility/12.,shadowIntensity);
  #endif
}
`;
const chunk=THREE.ShaderChunk.shadowmap_pars_fragment.replace('float getShadow(','float wildsOriginalShadow(').replace('vec2 cubeToUV(',`${shadowFunction}\nvec2 cubeToUV(`);
export function applyContactShadows(shader){
  if(shader.uniforms.uWildsShadowDepth)return;
  shader.uniforms.uWildsShadowDepth=depthRange;shader.uniforms.uWildsShadowWorld=worldSize;
  shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',chunk);
}
