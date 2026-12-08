import {meadowFold,pointSegmentDistance} from './meadow-flock.js';

const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
// A worn oval and its gate approach, not the rectangular fence footprint.
// One continuous field drives soil tint, blade probability and blade height.
export function meadowFoldWear(x,z){
  const f=meadowFold,cx=(f.minX+f.maxX)/2,cz=(f.minZ+f.maxZ)/2;
  const dx=(x-cx)/((f.maxX-f.minX)*.53),dz=(z-cz)/((f.maxZ-f.minZ)*.54);
  const irregular=.035*Math.sin(x*2.1+z*.8)+.022*Math.sin(z*2.6-x*.6);
  const oval=1-smooth(.55,1.23,Math.hypot(dx,dz)+irregular);
  const gate=pointSegmentDistance(x,z,[f.minX-.85,f.gateZ],[cx,cz]);
  const approach=1-smooth(.34,.88,gate);
  return Math.max(oval,approach);
}
export function meadowFoldGrass(x,z){
  const wear=meadowFoldWear(x,z),growth=1-wear;
  return {density:growth**1.55,height:.4+.6*growth,wear};
}
