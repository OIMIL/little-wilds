// Paint seams and grain into the existing wall surface, never coplanar strips.
// This avoids z-fighting and lets doors, shutters and sills occlude the boards.
export function applyWoodSiding(material,{boardHeight=.17,originY=0}={}){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.userData.woodSiding={boardHeight,originY};
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.uniforms.uBoardHeight={value:boardHeight};shader.uniforms.uBoardOrigin={value:originY};
    shader.vertexShader='varying vec3 vBoardPosition;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvBoardPosition=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='varying vec3 vBoardPosition;uniform float uBoardHeight;uniform float uBoardOrigin;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float boardY=(vBoardPosition.y-uBoardOrigin)/uBoardHeight;
      float boardEdge=min(fract(boardY),1.-fract(boardY));
      float boardAA=max(fwidth(boardY),.008);
      float boardSeam=1.-smoothstep(.018,.018+boardAA,boardEdge);
      float boardIndex=floor(boardY);
      float boardTone=fract(sin(boardIndex*73.13)*43758.5453);
      float boardAlong=vBoardPosition.x+vBoardPosition.z;
      float boardGrain=sin(boardAlong*42.+sin(boardAlong*4.+boardIndex)*2.+boardY*34.);
      diffuseColor.rgb*=.97+boardTone*.055-boardSeam*.22+boardGrain*.009;
    `);
  };
  material.customProgramCacheKey=()=>`${key}|horizontal-painted-siding-v1`;
  return material;
}
