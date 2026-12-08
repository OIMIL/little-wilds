import * as THREE from 'three';
import {baseAnchoredFrustum} from './collection-layout.js';

const planes=['left','right','top','bottom'];
const ease=t=>t*t*t*(t*(t*6-15)+10);
export const shortestAngle=(a,b)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a));

export function installBaseNavigation({camera,controls,center,isReturning=()=>false,panRadius=3.2}){
  controls.enablePan=true;
  controls.screenSpacePanning=true;
  controls.panSpeed=.65;
  controls.zoomToCursor=false;
  controls.touches.ONE=THREE.TOUCH.ROTATE;
  controls.touches.TWO=THREE.TOUCH.DOLLY_PAN;
  controls.cursor.copy(center);
  controls.minTargetRadius=0;
  controls.maxTargetRadius=panRadius;
  let lastZoom=camera.zoom;
  function syncZoom(){lastZoom=camera.zoom;}
  function change(){
    if(camera.zoom!==lastZoom&&!isReturning()){
      Object.assign(camera,baseAnchoredFrustum(camera,camera,lastZoom));
      camera.updateProjectionMatrix();
    }
    syncZoom();
  }
  controls.addEventListener('change',change);
  return {syncZoom,dispose(){controls.removeEventListener('change',change);}};
}

// OrbitControls retains a private inertial delta. Consume it, then restore the
// visible pose so returning home never begins with a last-moment rotation.
export function clearOrbitInertia(camera,controls){
  const position=camera.position.clone(),target=controls.target.clone(),zoom=camera.zoom,damping=controls.enableDamping;
  controls.enableDamping=false;controls.update();camera.position.copy(position);controls.target.copy(target);camera.zoom=zoom;camera.updateProjectionMatrix();controls.update();controls.enableDamping=damping;
}
export function createCameraReturn({camera,controls,home,reducedMotion=()=>false,duration=.85}){
  let motion=null;
  function apply(view){camera.position.copy(view.position);controls.target.copy(view.target);camera.zoom=view.zoom;for(const key of planes)camera[key]=view[key];camera.updateProjectionMatrix();controls.update();}
  function snap(view=home()){motion=null;clearOrbitInertia(camera,controls);apply(view);}
  function start(){
    clearOrbitInertia(camera,controls);
    const end=home();
    if(reducedMotion()){snap(end);return;}
    const from=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)),to=new THREE.Spherical().setFromVector3(end.position.clone().sub(end.target));
    to.theta=shortestAngle(from.theta,to.theta);
    motion={time:0,from,to,target:controls.target.clone(),zoom:camera.zoom,planes:Object.fromEntries(planes.map(key=>[key,camera[key]])),end};
  }
  function update(dt){
    if(!motion)return false;
    const m=motion;m.time=Math.min(duration,m.time+Math.max(0,dt));const k=ease(m.time/duration);
    const orbit=new THREE.Spherical(THREE.MathUtils.lerp(m.from.radius,m.to.radius,k),THREE.MathUtils.lerp(m.from.phi,m.to.phi,k),THREE.MathUtils.lerp(m.from.theta,m.to.theta,k));
    controls.target.copy(m.target).lerp(m.end.target,k);camera.position.setFromSpherical(orbit).add(controls.target);
    camera.zoom=Math.exp(THREE.MathUtils.lerp(Math.log(m.zoom),Math.log(m.end.zoom),k));
    for(const key of planes)camera[key]=THREE.MathUtils.lerp(m.planes[key],m.end[key],k);
    camera.updateProjectionMatrix();controls.update();
    if(m.time===duration){apply(m.end);motion=null;}
    return true;
  }
  return {start,update,snap,cancel(){motion=null;},get active(){return Boolean(motion);}};
}
