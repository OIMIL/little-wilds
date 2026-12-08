import * as THREE from 'three';

// Every 25 × 25 tile uses one world-space envelope, not an individual
// silhouette fit. Tall mountains must not shrink their base relative to a meadow.
const lowestPolarAngle=1.32;
export const collectionDefaults=Object.freeze({hour:12,zoom:1.4,targetY:4,cameraX:36,cameraY:Math.hypot(36,36)/Math.tan(lowestPolarAngle),cameraZ:36,maxPolarAngle:lowestPolarAngle});

export function collectionHomePose(){
  const d=collectionDefaults;
  return {position:new THREE.Vector3(d.cameraX,d.targetY+d.cameraY,d.cameraZ),target:new THREE.Vector3(0,d.targetY,0),zoom:d.zoom};
}

export function collectionDefaultFrame(){
  const {position,target}=collectionHomePose(),view=new THREE.PerspectiveCamera();
  view.position.copy(position);view.lookAt(target);view.updateMatrixWorld();
  const bounds={left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity},point=new THREE.Vector3();
  // Include the deepest base and highest snowy summit, with a little room for
  // wind, surf and ink. The envelope is intentionally identical for every tab.
  for(const x of [-12.7,12.7])for(const y of [-3.6,16])for(const z of [-12.7,12.7]){
    point.set(x,y,z).applyMatrix4(view.matrixWorldInverse);
    bounds.left=Math.min(bounds.left,point.x);bounds.right=Math.max(bounds.right,point.x);
    bounds.bottom=Math.min(bounds.bottom,point.y);bounds.top=Math.max(bounds.top,point.y);
  }
  return bounds;
}

// An asymmetric orthographic frustum normally zooms around the whole canvas,
// not the tile. Move its centre by the zoom ratio so the base keeps its pixel
// position, including after rotation or a deliberate two-finger pan.
export function baseAnchoredFrustum(camera,frame,previousZoom=1){
  camera.updateMatrixWorld();
  const base=new THREE.Vector3(0,0,0).applyMatrix4(camera.matrixWorldInverse),ratio=previousZoom/camera.zoom;
  const halfWidth=(frame.right-frame.left)/2,halfHeight=(frame.top-frame.bottom)/2;
  const x=base.x+((frame.left+frame.right)/2-base.x)*ratio;
  const y=base.y+((frame.top+frame.bottom)/2-base.y)*ratio;
  return {left:x-halfWidth,right:x+halfWidth,top:y+halfHeight,bottom:y-halfHeight};
}

// Measure the actual silhouette, not an oversized box over the entire tile.
export function measureSceneFrame(root,camera){
  root.updateWorldMatrix(true,true);camera.updateMatrixWorld();
  const matrix=new THREE.Matrix4(),point=new THREE.Vector3();
  const bounds={left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity};
  const include=p=>{bounds.left=Math.min(bounds.left,p.x);bounds.right=Math.max(bounds.right,p.x);bounds.bottom=Math.min(bounds.bottom,p.y);bounds.top=Math.max(bounds.top,p.y);};
  root.traverseVisible(object=>{
    if(!object.isMesh||object.material.side===THREE.BackSide||object.material.transparent&&object.material.opacity<.5)return;
    if(object.isInstancedMesh){
      if(object.count>5000)return; // Grass does not define the tile silhouette.
      object.computeBoundingBox();matrix.multiplyMatrices(camera.matrixWorldInverse,object.matrixWorld);
      const {min,max}=object.boundingBox;
      for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z])include(point.set(x,y,z).applyMatrix4(matrix));
    }else{
      const positions=object.geometry.attributes.position;if(!positions)return;
      matrix.multiplyMatrices(camera.matrixWorldInverse,object.matrixWorld);
      for(let i=0;i<positions.count;i++)include(point.fromBufferAttribute(positions,i).applyMatrix4(matrix));
    }
  });
  return Number.isFinite(bounds.left)?bounds:{left:-18,right:18,bottom:-12,top:14};
}

export function collectionFrustum(width,height,stage,bounds){
  const widthFit=(bounds.right-bounds.left)*height/stage.width,heightFit=(bounds.top-bounds.bottom)*height/stage.height;
  // Bring every scene closer, but never trade away the tile's left/right
  // corners on a narrow phone. Desktop keeps the full closer-camera effect.
  const viewHeight=Math.max(Math.max(widthFit,heightFit)*1.055,widthFit*collectionDefaults.zoom*1.035);
  const units=viewHeight/height,viewWidth=width*units;
  const x=(bounds.left+bounds.right)/2-(stage.left+stage.width/2-width/2)*units;
  const y=(bounds.top+bounds.bottom)/2+(stage.top+stage.height/2-height/2)*units;
  return {left:x-viewWidth/2,right:x+viewWidth/2,top:y+viewHeight/2,bottom:y-viewHeight/2};
}
