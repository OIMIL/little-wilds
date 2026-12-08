import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createValleyRailway} from '../src/valley-railway.js';
import {valleyRail as R,valleyTunnel as T,valleyTunnelShade,valleyRidge,valleyCrags,railZ,riverX,riverWidth,riverDistance,riverWave,valleyHeight as h,valleyPlots,valleyLocal,valleyPlotDistance,valleyTrainState,valleyCrossingAngle,valleySheepClear} from '../src/valley-layout.js';
import {styleIllustration,celRamp} from '../src/art-direction.js';

const kit={entry:()=>({root:new THREE.Group(),updates:[],glow:[],lamps:[],clock:0,tick(dt,w,n){this.clock+=dt;for(const f of this.updates)f(this.clock,dt,w,n);}}),terrain(){},grass(){},batchStatic(){},lamp(){}};
const terrainKit={...kit,terrain(scene,height){
  const g=new THREE.PlaneGeometry(25,25,156,156);g.rotateX(-Math.PI/2);const p=g.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,height(p.getX(i),p.getZ(i)));
  g.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(p.count*3).fill(.5),3));g.computeVertexNormals();scene.root.add(new THREE.Mesh(g.toNonIndexed(),new THREE.MeshToonMaterial({side:THREE.DoubleSide,vertexColors:true})));
}};

test('reference composition keeps broad rock ridges on the left and the station behind the railway',()=>{
  assert.ok(valleyRidge.every(p=>p[0]<-3&&p[2]<6.5));
  assert.ok(valleyRidge.some(p=>p[1]>-3),'massif expands toward the left foreground, not a distant central cone');
  assert.equal(valleyCrags.length,6);
  assert.ok(h(-8.5,-3.3)>6&&h(-8.5,-3.3)<7.8);
  assert.ok(h(6,7)<1.5&&h(7,-10)<1.5);
  assert.ok(Math.abs(R.slope)<.1,'the railway reads as a horizontal middle-ground connection');
  const station=valleyPlots.find(p=>p.id==='station');
  assert.ok(station.z+station.d/2<railZ(station.x)-1,'station sits on the far bank of the rails');
  assert.ok(valleyPlots.filter(p=>p.z>railZ(p.x)+1).length>=4&&valleyPlots.filter(p=>p.z<-4).length>=4,'homes occupy both sides of the railway, not one front row');
  assert.ok(riverX(5)<0&&riverX(-7.2)>0,'the river bends between the mountain and village');
});

test('all house plots are level, dry, separated and inside the diorama',()=>{
  for(const p of valleyPlots){
    for(const dx of [-p.w/2,p.w/2])for(const dz of [-p.d/2,p.d/2]){
      const [x,z]=valleyLocal(p,dx,dz);
      assert.ok(Math.max(Math.abs(x),Math.abs(z))<12.15);
      assert.ok(Math.abs(h(x,z)-p.y)<.001,'complete foundation is grounded');
      assert.ok(riverDistance(x,z)>riverWidth(z)*1.45,'houses do not cover the stream');
      assert.ok(Math.abs(z-railZ(x))>1.0,'house corners leave the railway clear');
      assert.ok(valleyPlots.every(q=>q===p||valleyPlotDistance(q,x,z,.25)>0),'neighbouring roofs and foundations are apart');
    }
  }
  for(let x=R.maskX;x<=R.endX;x+=.05){
    if(x<R.backPortalX-.25||x>R.portalX+.25)assert.ok(h(x,railZ(x))<R.y-.2,'both outdoor approaches have clear, level rail beds');
    if(x>R.backPortalX+.3&&x<R.portalX-.3)assert.ok(h(x,railZ(x))>T.spring+T.radius,'the through tunnel retains its real mountain roof');
  }
});

test('every roof seats on its wall tops, including the offset clock tower and hip roofs',()=>{
  const s=createValleyRailway(kit);s.root.updateMatrixWorld(true);const roofs=[];
  s.root.traverse(o=>{if(o.userData.valleyRoof)roofs.push(o);});assert.equal(roofs.length,11);
  const ray=new THREE.Raycaster();
  for(const roof of roofs){
    const {w,d,y,rise,hip}=roof.userData.valleyRoof,slopes=roof.children.filter(o=>o.name==='valley-roof-slope');
    const samples=[[-w/2,0],[w/2,0],...(hip?[[0,-d/2],[0,d/2]]:[])];
    for(const [x,z]of samples){
      const start=roof.localToWorld(new THREE.Vector3(x,y+rise+.5,z));ray.set(start,new THREE.Vector3(0,-1,0));
      const hits=ray.intersectObjects(slopes,false);assert.ok(hits.length,'wall top must lie below a real roof face');
      const contact=roof.worldToLocal(hits[0].point.clone());assert.ok(Math.abs(contact.y-y)<1e-5,`${roof.name}: no air gap above the wall`);
    }
    if(!hip)for(const side of [-1,1]){
      const gables=roof.children.filter(o=>o.name==='valley-roof-gable');
      const start=roof.localToWorld(new THREE.Vector3(0,y+rise*.5,side*(d/2+.5)));
      const direction=new THREE.Vector3(0,0,-side).transformDirection(roof.matrixWorld);ray.set(start,direction);
      const hits=ray.intersectObjects(gables,false);assert.ok(hits.length,'loft ends are filled by gable walls');
      assert.ok(Math.abs(roof.worldToLocal(hits[0].point.clone()).z-side*d/2)<1e-5,'gable is flush with the facade, not suspended at the overhang');
    }
  }
  const tower=s.root.getObjectByName('valley-clock-tower'),wall=tower.getObjectByName('valley-clock-tower-wall'),roof=tower.getObjectByName('valley-clock-tower-roof');
  const centre=new THREE.Box3().setFromObject(wall).getCenter(new THREE.Vector3()),ridge=roof.localToWorld(new THREE.Vector3(0,roof.userData.valleyRoof.y+roof.userData.valleyRoof.rise,0));
  assert.ok(Math.hypot(centre.x-ridge.x,centre.z-ridge.z)<1e-8,'tower roof shares the offset wall frame');
});

test('periodic train has a long quiet interval and connected but non-overlapping carriages',()=>{
  let quiet=0,longest=0,transitions=0,lastVisible=valleyTrainState(0).visible;
  for(let t=0;t<2*R.cycle;t+=.02){
    const state=valleyTrainState(t),previous=valleyTrainState(t-.02);
    if(state.visible!==lastVisible){transitions++;lastVisible=state.visible;}
    quiet=state.visible?0:quiet+.02;longest=Math.max(longest,quiet);
    for(const [i,p]of state.cars.entries()){
      assert.ok([p.x,p.y,p.z,p.a].every(Number.isFinite));assert.equal(p.y,R.y);assert.ok(Math.abs(p.z-railZ(p.x))<1e-10);
      if(p.visible&&previous.cars[i].visible)assert.ok(Math.hypot(p.x-previous.cars[i].x,p.z-previous.cars[i].z)<.031,'no visible reset or drift');
      if(i){const a=state.cars[i-1],distance=Math.hypot(p.x-a.x,p.z-a.z);assert.ok(distance>(p.length+a.length)/2+.1);assert.ok(distance<(p.length+a.length)/2+.2);}
    }
    const again=valleyTrainState(t+R.cycle);assert.ok(Math.abs(again.nose-state.nose)<1e-8);
  }
  assert.ok(longest>12&&transitions>=3,'a train passes, disappears fully, then returns after silence');
});

test('gate opens for the arriving train and lowers only after the last coach leaves',()=>{
  let last=valleyCrossingAngle(0);
  for(let t=0;t<R.cycle;t+=.02){
    const state=valleyTrainState(t),tail=state.cars.at(-1),tailEnd=tail.x-tail.length/(2*Math.sqrt(1+R.slope**2)),angle=valleyCrossingAngle(t);
    assert.ok(Math.abs(angle-last)<.07,'barriers lift and lower continuously');last=angle;
    if(state.nose>8.4&&tailEnd<=R.endX+.15)assert.ok(Math.abs(angle-Math.PI*.48)<1e-8,'gate stays raised until the whole train leaves');
    if(state.nose<=6.6||tailEnd>=R.endX+1.6)assert.ok(Math.abs(angle)<1e-8,'gate stays lowered outside the train passage');
  }
});

test('both crossing arms are perpendicular to the railway and lift upward outside train clearance',()=>{
  const s=createValleyRailway(kit),arms=[];s.root.traverse(o=>{if(o.name==='valley-crossing-arm')arms.push(o);});assert.equal(arms.length,2);
  for(const [t,open]of [[0,false],[10,true],[18,false],[38,false],[48,true],[56,false]]){
    for(const f of s.updates)f(t,0,.38,0);s.root.updateMatrixWorld(true);
    for(const arm of arms){
      const hinge=arm.localToWorld(new THREE.Vector3()),tip=arm.localToWorld(new THREE.Vector3(.8,0,0));
      if(!open){assert.ok(Math.abs(tip.y-hinge.y)<1e-8);assert.ok(Math.abs((tip.x-hinge.x)+(tip.z-hinge.z)*R.slope)<1e-8,'arm is perpendicular to the railway tangent');assert.ok(Math.abs(tip.z-railZ(tip.x))<Math.abs(hinge.z-railZ(hinge.x)),'arm lowers toward the railway on both sides');}
      else {assert.ok(tip.y>hinge.y+.79,'arm rises above its hinge on both sides');assert.ok(Math.abs(tip.x-hinge.x)<.06);}
      assert.ok(Math.abs(hinge.z-railZ(hinge.x))>.8,'hinge remains outside all car bodies');
    }
  }
});

test('train colour, ink and post-batch shadow passes share the exact tile cut mask',()=>{
  const s=createValleyRailway({...kit,batchStatic({root}){
    // The real batcher creates replacement meshes without customDepthMaterial.
    if(root.name.startsWith('valley-train-'))root.traverse(o=>{if(o.isMesh)o.customDepthMaterial=undefined;});
  }});styleIllustration(s.root);
  const inkKeys=new Set();let meshes=0;
  s.root.traverse(o=>{if(!o.isMesh)return;let car=false;for(let p=o;p;p=p.parent)if(p.name.startsWith('valley-train-'))car=true;if(!car)return;
    for(const material of [o.material,o.customDepthMaterial]){
      assert.ok(material,'replacement stock meshes need the depth material too');
      const shader={uniforms:{},vertexShader:'#include <begin_vertex>\n#include <worldpos_vertex>',fragmentShader:'#include <clipping_planes_fragment>\n#include <opaque_fragment>'};material.onBeforeCompile(shader);
      assert.match(shader.vertexShader,/modelMatrix\*valleyStockPosition/);
      assert.match(shader.fragmentShader,/vValleyTrainWorld.x<-12.5\|\|vValleyTrainWorld.x>12.5/);
      if(material.side===THREE.BackSide)inkKeys.add(material.customProgramCacheKey());
    }meshes++;
  });
  assert.ok(meshes>100);assert.ok([...inkKeys].every(k=>k.includes('valley-stock-mask-v3')),'shared art styling must not reuse an unclipped ink program');
});

test('a real perforated mountain, two open mouths and a continuous bore leave the whole train envelope clear',()=>{
  const s=createValleyRailway(terrainKit);s.root.updateMatrixWorld(true);
  assert.ok(s.root.getObjectByName('valley-tunnel-front'));assert.ok(s.root.getObjectByName('valley-tunnel-rear'));
  const solids=[s.root.getObjectByName('valley-perforated-terrain'),s.root.getObjectByName('valley-tunnel')];s.root.traverse(o=>{if(o.name==='valley-rock-formation')solids.push(o);});
  const ray=new THREE.Raycaster(),direction=new THREE.Vector3(1,0,R.slope).normalize(),k=Math.sqrt(1+R.slope**2);
  for(const side of [-.4,0,.4])for(const above of [.35,.8,1.18]){
    const x=R.maskX+.03;ray.set(new THREE.Vector3(x-side*R.slope/k,R.y+above,railZ(x)+side/k),direction);ray.far=(R.portalX+.5-x)*k;
    const hits=ray.intersectObjects(solids,true);assert.equal(hits.length,0,`no terrain, false back wall or arch blocks the train at side ${side}, height ${above}; first=${hits[0]?.object.name} x=${hits[0]?.point.x}`);
  }
  const centre=(R.backPortalX+R.portalX)/2,lining=s.root.getObjectByName('valley-tunnel-lining');
  ray.set(new THREE.Vector3(centre,R.y+.7,railZ(centre)),new THREE.Vector3(0,1,0));ray.far=5;
  assert.ok(ray.intersectObject(lining).length,'a real arched roof encloses the interior');
  for(const x of [R.backPortalX+.2,centre,R.portalX-.2]){
    ray.set(new THREE.Vector3(x,R.y,railZ(x)),new THREE.Vector3(0,-1,0));ray.far=1;
    const hit=ray.intersectObject(s.root.getObjectByName('valley-tunnel-floor'))[0];assert.ok(hit&&Math.abs(hit.point.y-T.floor)<1e-5,'solid floor continues through both mouths');
  }
  assert.ok(lining.material.isMeshBasicMaterial&&lining.geometry.attributes.color,'interior remains dark independently of midday ambient fill');
});

test('portal approaches retain solid bank toes and both complete masonry arches project in front of the slope',()=>{
  const s=createValleyRailway(terrainKit);s.root.updateMatrixWorld(true);const ground=s.root.getObjectByName('valley-perforated-terrain'),ray=new THREE.Raycaster(),k=Math.sqrt(1+R.slope**2);
  for(const [x,facing,name]of [[R.portalX,1,'valley-tunnel-front'],[R.backPortalX,-1,'valley-tunnel-rear']]){
    // These are the triangular tears from the screenshot: outside the lining,
    // beside the rails, where the old unbounded cutter removed the bank skin.
    for(const distance of [.48,.75,1.1,1.5])for(const side of [-1.10,-.82,-.6,0,.6,.82,1.10]){
      const xx=x+facing*distance-side*R.slope/k,zz=railZ(x+facing*distance)+side/k;
      ray.set(new THREE.Vector3(xx,8,zz),new THREE.Vector3(0,-1,0));ray.far=10;
      const hit=ray.intersectObject(ground)[0];assert.ok(hit,`${name} has an unbroken ground surface at ${distance}, ${side}`);
      assert.ok(Math.abs(hit.point.y-h(xx,zz))<.13,'the bank is terrain, not an exposed hole covered by a floating floor');
    }
    const portal=s.root.getObjectByName(name),p=portal.userData.portal,stones=[];portal.traverse(o=>{if(o.isMesh)stones.push(o);});
    assert.ok(p.front>=.3&&p.back<=-.5,'arch has projecting thickness and embedded back');
    for(let i=0;i<T.segments;i++){
      const a=(i+.5)*Math.PI/T.segments,r=(p.inner+p.outer)/2,start=portal.localToWorld(new THREE.Vector3(p.front+3,p.spring+Math.sin(a)*r,Math.cos(a)*r)),direction=new THREE.Vector3(-1,0,0).transformDirection(portal.matrixWorld);
      ray.set(start,direction);ray.far=3.1;const hits=ray.intersectObjects([ground,...stones],false);
      assert.ok(hits.length&&hits[0].object.name.startsWith('valley-portal-'),`${name} stone ${i} must be visible ahead of the hillside`);
    }
    for(const side of [-1,1]){
      const foot=portal.children.find(o=>o.name==='valley-portal-foot'&&Math.sign(o.position.z)===side),bottom=new THREE.Box3().setFromObject(foot).min.y;
      assert.ok(bottom<T.floor-.08,'jamb foundations are embedded below the approach, not suspended above it');
    }
  }
});

test('both mouths have one visible inner skin and floor, never coplanar lining, masonry or terrain overlays',()=>{
  const s=createValleyRailway(terrainKit);s.root.updateMatrixWorld(true);
  const lining=s.root.getObjectByName('valley-tunnel-lining'),floor=s.root.getObjectByName('valley-tunnel-floor'),ground=s.root.getObjectByName('valley-perforated-terrain'),k=Math.sqrt(1+R.slope**2),ray=new THREE.Raycaster();
  const p=lining.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const along=(p.getX(i)+R.slope*(p.getZ(i)-R.intercept))/k;
    assert.ok(along>=R.backPortalX*k+T.portalDepth-1e-5&&along<=R.portalX*k-T.portalDepth+1e-5,'lining must stop at, not overlap, each masonry back edge');
  }
  const assertSingleSkin=(targets,label)=>{
    const hits=ray.intersectObjects(targets,true);assert.ok(hits.length,label);
    const nearest=hits[0].distance,skins=new Set(hits.filter(h=>Math.abs(h.distance-nearest)<.008).map(h=>h.object.uuid));
    assert.equal(skins.size,1,label+': near-coplanar faces would flicker as the camera rotates');
  };
  for(const name of ['valley-tunnel-front','valley-tunnel-rear']){
    const portal=s.root.getObjectByName(name);
    for(const depth of [.12,-.12,-.48,-.52,-.8]){
      for(const side of [-1,1]){
        ray.set(portal.localToWorld(new THREE.Vector3(depth,.4,0)),new THREE.Vector3(0,0,side).transformDirection(portal.matrixWorld));ray.far=2;
        assertSingleSkin([portal,lining,ground],name+' jamb at '+depth);
      }
      for(let j=0;j<T.segments;j++){
        const a=(j+.5)*Math.PI/T.segments;
        ray.set(portal.localToWorld(new THREE.Vector3(depth,portal.userData.portal.spring,0)),new THREE.Vector3(0,Math.sin(a),Math.cos(a)).transformDirection(portal.matrixWorld));ray.far=2;
        assertSingleSkin([portal,lining,ground],name+' arch segment '+j+' at '+depth);
      }
    }
    for(const core of portal.children.filter(o=>o.name==='valley-portal-foot')){
      assert.ok(core.position.x+core.scale.x/2<=T.portalProjection-.099,'structural core is recessed behind facing stones');assert.equal(core.children.length,0,'no expanded shell crossing the inner jamb');
    }
  }
  for(const x of [R.backPortalX-.35,R.backPortalX-.07,(R.backPortalX+R.portalX)/2,R.portalX+.07,R.portalX+.35])for(const side of [-.5,0,.5]){
    ray.set(new THREE.Vector3(x,T.floor+.2,railZ(x)+side*k),new THREE.Vector3(0,-1,0));ray.far=.5;assertSingleSkin([floor,ground],'ground/floor seam at '+x);
  }
});

test('train is visible behind the mountain, travels through both mouths, and darkens only within the bore',()=>{
  let rear=false,inside=false,front=false;
  for(let t=0;t<R.cycle;t+=.01){const engine=valleyTrainState(t).cars[0];if(!engine.visible)continue;
    if(engine.x>R.maskX+.1&&engine.x<R.backPortalX-.1)rear=true;
    if(engine.x>R.backPortalX+.8&&engine.x<R.portalX-.8)inside=true;
    if(engine.x>R.portalX+.1)front=true;
  }assert.ok(rear&&inside&&front);
  assert.equal(valleyTunnelShade(R.backPortalX-.1),0);assert.equal(valleyTunnelShade(R.portalX+.1),0);assert.equal(valleyTunnelShade((R.backPortalX+R.portalX)/2),1);
  const s=createValleyRailway(kit);styleIllustration(s.root);const m=s.root.getObjectByName('valley-train-engine').children.find(o=>o.isMesh).material;
  const shader={uniforms:{},vertexShader:'#include <worldpos_vertex>',fragmentShader:'#include <opaque_fragment>'};m.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.indexOf('gl_FragColor.rgb*=mix(1.,.20,valleyTunnelShade)')>shader.fragmentShader.indexOf('wildsGrain'),'darkening is applied after global daylight compensation');
  assert.match(shader.fragmentShader,/smoothstep\(-7\.0000,-6\.3500,/,'GLSL smoothstep thresholds must be floats, including whole-number positions');
});

test('five species have branching, porous detail and matching instanced wind shadows',()=>{
  const s=createValleyRailway(kit),vegetation=s.root.userData.vegetation;
  assert.deepEqual(Object.keys(vegetation.species),['spruce','pine','birch','oak','poplar']);assert.ok(Object.values(vegetation.species).every(n=>n>10));
  assert.equal(Object.values(vegetation.species).reduce((a,b)=>a+b),235);assert.ok(vegetation.instances>20000);
  let draws=0;
  const m=new THREE.Matrix4(),b=new THREE.Box3(),world=new THREE.Box3();
  s.root.traverse(o=>{if(!o.name.startsWith('valley-vegetation-'))return;draws++;
    assert.ok(o.isInstancedMesh&&o.customDepthMaterial);assert.equal(o.geometry.attributes.aValleyTree.count,o.count);
    o.geometry.computeBoundingBox();
    for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);b.copy(o.geometry.boundingBox).applyMatrix4(m);world.union(b);assert.ok(m.elements.every(Number.isFinite));}
    for(const material of [o.material,o.customDepthMaterial]){const shader={uniforms:{},vertexShader:'#include <project_vertex>\n#include <worldpos_vertex>',fragmentShader:''};material.onBeforeCompile(shader);assert.match(shader.vertexShader,/valleyBend\(mvPosition.xyz\)/);assert.match(shader.vertexShader,/valleyBend\(worldPosition.xyz\)/);}
  });assert.ok(draws<=5,'detail does not create a draw call per twig');assert.ok(world.min.x>-12.5&&world.max.x<12.5&&world.min.z>-12.5&&world.max.z<12.5);
});

test('small woolly sheep walk independently without sliding, crossing fences or overlapping',()=>{
  const s=createValleyRailway(kit),agents=[];s.root.traverse(o=>{if(o.name==='valley-sheep')agents.push(o.userData.agent);});assert.equal(agents.length,13);
  assert.ok(agents.every(a=>a.scale>=.21&&a.scale<=.245&&a.legs.length===4&&a.root.getObjectByName('valley-sheep-wool')));
  let concurrent=false,idle=false,walking=false;const dt=1/30;
  for(let frame=0;frame<3600;frame++){
    const before=agents.map(a=>({x:a.x,z:a.z,gait:a.gait}));
    for(const f of s.updates)f(frame*dt,dt,.38,0);
    let movers=0;
    for(const [i,a]of agents.entries()){
      assert.ok(valleySheepClear(a.x,a.z,a.radius,a.pen,agents,a),'whole bodies remain inside their own pen, clear of tractor and each other');
      const dx=a.x-before[i].x,dz=a.z-before[i].z,distance=Math.hypot(dx,dz);
      assert.ok(distance<=a.speed*dt+1e-8);
      if(distance>1e-6){movers++;walking=true;assert.ok((dx*Math.sin(a.angle)+dz*Math.cos(a.angle))/distance>.99,'travel follows the face, not a sideways tween');assert.ok(a.gait>before[i].gait);}
      else idle=true;
      assert.ok(Math.abs(a.root.position.y-(h(a.x,a.z)-a.scale*.09))<1e-8);
    }
    concurrent ||= movers>=2&&movers<agents.length;
  }
  assert.ok(concurrent&&idle&&walking);assert.ok(agents.every(a=>a.distance>.5),'every sheep eventually moves');
  const positions=agents.map(a=>[a.x,a.z,a.gait]);s.tick(0,.38,0);assert.deepEqual(agents.map(a=>[a.x,a.z,a.gait]),positions,'pause freezes actual locomotion');
});

test('stream remains bounded through wind changes and reaches both cut faces',()=>{
  for(let z=-12.5;z<=12.5;z+=.08){
    assert.ok(Number.isFinite(riverX(z))&&riverWidth(z)>.5);
    assert.ok(Math.abs(riverX(z))+riverWidth(z)*1.3<12.2);
    for(const wind of [0,.38,1])for(const t of [0,4,12,53])assert.ok(riverWave(riverX(z),z,t,wind)>.025&&riverWave(riverX(z),z,t,wind)<.09);
    assert.ok(h(riverX(z),z)<-.25,'water overlays a continuous solid riverbed');
  }
});

test('scene models, wheel motion, tunnel masks and pause remain valid across multiple train cycles',()=>{
  const s=createValleyRailway(kit);assert.deepEqual(s.root.userData.details,{homes:8,stations:1,trees:235,trainCars:5,footbridges:2,cycleSeconds:38});
  s.root.updateMatrixWorld(true);let checked=0;
  s.root.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(p.userData.dynamic)return;const b=new THREE.Box3().setFromObject(o);assert.ok(b.min.x>=-12.51&&b.max.x<=12.51&&b.min.z>=-12.51&&b.max.z<=12.51,'complete static models stay inside the tile');checked++;});assert.ok(checked>1000);
  const train=[];s.root.traverse(o=>{if(o.name.startsWith('valley-train-'))train.push(o);});assert.equal(train.length,5);
  styleIllustration(s.root);
  const material=train[0].children.find(o=>o.isMesh).material;
  assert.equal(material.gradientMap,celRamp);
  const shader={uniforms:{},vertexShader:'#include <worldpos_vertex>',fragmentShader:'#include <clipping_planes_fragment>\n#include <opaque_fragment>'};material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/vValleyTrainWorld.x<-12.5/);assert.match(shader.fragmentShader,/wildsGrain/);
  for(const t of [0,3,12,24,38,53,75,380]){
    for(const f of s.updates)f(t,.02,.38,.8);
    const expected=valleyTrainState(t);for(const [i,g]of train.entries()){assert.ok(Math.abs(g.position.x-expected.cars[i].x)<1e-10);assert.equal(g.visible,expected.cars[i].visible,'the visible train, not just the layout helper, keeps repeating');}
    s.root.traverse(o=>{assert.ok([...o.position,...o.quaternion,...o.scale].every(Number.isFinite),o.name);if(o.geometry?.attributes.position)for(const n of o.geometry.attributes.position.array)assert.ok(Number.isFinite(n));});
  }
  s.tick(0,.38,.8);const before=train.map(g=>g.position.toArray());s.tick(0,.38,.8);assert.deepEqual(train.map(g=>g.position.toArray()),before);
});
