import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {oasisWaterLevel as W,oasisWaterDistance,oasisHeight,oasisRawHeight,oasisHomes,oasisFixtures,oasisRocks,oasisBridges,oasisBridgeDeck,oasisLocal,oasisSitePolygon,oasisSitesOverlap,oasisSiteDistance,oasisCaravanPose,oasisWave,oasisWaterGeometry,oasisTravelHeight,oasisWalkClearance,oasisRoutes} from '../src/oasis-layout.js';
import {createDesertOasis} from '../src/oasis-diorama.js';
import {styleIllustration} from '../src/art-direction.js';
import {createDetailNormalMaterial} from '../src/ink-detail.js';
const kit={entry:()=>({root:new THREE.Group(),updates:[],glow:[],lamps:[]}),terrain(){},batchStatic(){},lamp(){}};

test('open central lake connects both channels while banks rise gently from a submerged shoreline',()=>{
  assert.ok(oasisWaterDistance(0,.2)<-2.5);assert.ok(oasisWaterDistance(12.5,-5.5)<-.5);assert.ok(oasisWaterDistance(-6.2,12.5)<-.5);
  assert.ok(oasisWaterDistance(-11,10)>2&&oasisWaterDistance(11,11)>2,'water is not a rectangular sheet across the base');
  const heights=[];for(let z=3.0;z<4.7;z+=.02)heights.push(oasisRawHeight(0,z));
  assert.ok(heights[0]<W&&heights.at(-1)>W+.5);
  for(let i=1;i<heights.length;i++)assert.ok(Math.abs(heights[i]-heights[i-1])/.02<1,'a walkable beach, not a cliff cut around the pond');
  const water=oasisWaterGeometry(95),p=water.attributes.position;assert.ok(p.count>10000);
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);assert.ok(Math.max(Math.abs(x),Math.abs(z))<=12.50001);assert.ok(oasisWaterDistance(x,z)<.68);assert.ok(Math.abs(p.getY(i)-W)<1e-6);}
});

test('complete adobe house and caravan parcels are dry, level, separate and inside the cut base',()=>{
  assert.equal(oasisHomes.length,15);assert.equal(oasisHomes.filter(p=>p.tower).length,3);
  const sites=[...oasisHomes,...oasisFixtures];
  for(let i=0;i<sites.length;i++){
    const p=sites[i];assert.ok(p.y>W+.35);
    for(const [x,z]of oasisSitePolygon(p)){assert.ok(Math.max(Math.abs(x),Math.abs(z))<12.2);assert.ok(oasisWaterDistance(x,z)>.85);assert.ok(Math.abs(oasisHeight(x,z)-p.y)<1e-8);}
    for(const q of [...sites.slice(0,i),...oasisRocks])assert.ok(!oasisSitesOverlap(p,q,.08),'roofs, shade posts, tents and rock walls retain a real gap');
  }
});

test('caravan loops continuously, remains clear of buildings and uses both bridge decks over water',()=>{
  let bridgeVisits=0;
  for(let t=0;t<=1/.0105;t+=.1){
    const animals=[0,1,2].map(i=>oasisCaravanPose(t,i));
    for(const p of animals){assert.ok([p.x,p.y,p.z,p.a].every(Number.isFinite));assert.ok([...oasisHomes,...oasisFixtures,...oasisRocks].every(q=>oasisSiteDistance(q,p.x,p.z)>.38));
      if(oasisWaterDistance(p.x,p.z)<.3){bridgeVisits++;assert.ok(p.y>W+.5,'feet use an actual bridge, not the submerged road');}
    }
    for(let i=1;i<animals.length;i++)assert.ok(Math.hypot(animals[i].x-animals[i-1].x,animals[i].z-animals[i-1].z)>1.55,'loaded camels do not overlap');
  }
  assert.ok(bridgeVisits>40);const a=oasisCaravanPose(0),b=oasisCaravanPose(1/.0105);assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1e-8);
  for(const p of oasisBridges){assert.ok(oasisWaterDistance(p.x,p.z)<-.5);for(const t of [0,1]){const pos=oasisLocal(p,0,(t-.5)*p.length);assert.ok(Math.abs(oasisBridgeDeck(p,t)-oasisHeight(...pos)-.022)<1e-8);}const pos=oasisLocal(p,0,0);assert.ok(oasisTravelHeight(...pos)>oasisHeight(...pos)+.4);}
});

test('every front door has a routed alley around walls and cargo instead of cutting back through its house',()=>{
  assert.equal(oasisRoutes.length,oasisHomes.length+1);
  for(const route of oasisRoutes.slice(1)){
    assert.ok(route.points.length>=4);
    // The first two points intentionally lead out from under the door awning;
    // the remaining waypoints are the actual collision-free public alley.
    for(let i=3;i<route.points.length;i++)for(let j=0;j<=20;j++){
      const a=route.points[i-1],b=route.points[i],t=j/20,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
      assert.ok(oasisWalkClearance(x,z)>.12,'no short-cut through walls, tents, carts, cliffs or water');
    }
  }
});

test('flow stays calm, wind changes the ripples, and water shading composes with the global ink pass',()=>{
  let moving=false;for(let t=0;t<20;t+=.2){const a=oasisWave(1,1,t,0),b=oasisWave(1,1,t,1);assert.ok(Math.abs(a)<.016&&Math.abs(b)<.027);if(Math.abs(oasisWave(1,1,t)-oasisWave(1,1,t+.5))>.001)moving=true;}assert.ok(moving);
  const s=createDesertOasis(kit);styleIllustration(s.root);const m=s.root.getObjectByName('oasis-flowing-water').material;
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.toon.vertexShader,fragmentShader:THREE.ShaderLib.toon.fragmentShader};m.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/objectNormal=normalize/);assert.match(shader.fragmentShader,/drift/);assert.match(shader.fragmentShader,/wildsGrain/);
  const normal=createDetailNormalMaterial(m),n={uniforms:{},vertexShader:THREE.ShaderLib.normal.vertexShader,fragmentShader:THREE.ShaderLib.normal.fragmentShader};normal.onBeforeCompile(n);assert.match(n.vertexShader,/transformed.y\+=sin/);
  for(const update of s.updates)update(2,.03,.8);assert.equal(shader.uniforms.uOasisTime.value,2);assert.equal(shader.uniforms.uOasisWind.value,.8);
});

test('all detailed palms, stone beds, adobe walls and moving caravan geometry stay finite and contained',()=>{
  const s=createDesertOasis(kit);assert.deepEqual(s.root.userData.details,{homes:15,windcatchers:3,palms:18,bridges:2,tents:3,carts:2,camels:5,boats:2});
  let crowns=0;const currents=s.root.getObjectByName('oasis-advecting-current'),initial=currents.geometry.attributes.position.array.slice();
  for(const t of [0,1,12,51,96,192]){
    for(const update of s.updates)update(t,.03,.9);s.root.updateMatrixWorld(true);
    s.root.traverse(o=>{assert.ok([...o.position,...o.quaternion,...o.scale].every(Number.isFinite));if(o.geometry?.attributes.position)for(const n of o.geometry.attributes.position.array)assert.ok(Number.isFinite(n));});
  }
  assert.notDeepEqual(currents.geometry.attributes.position.array,initial);
  s.root.traverse(o=>{
    if(o.name==='oasis-feather-palm-crown'){crowns++;const mesh=o.children.find(p=>p.isMesh);assert.ok(mesh.geometry.attributes.position.count>800&&mesh.customDepthMaterial,'individual leaflets, with a matching wind shadow');}
    if(o.name==='oasis-layered-sandstone'){assert.ok(o.children.length>=3);const b=new THREE.Box3().setFromObject(o);assert.ok(b.min.x>-12.5&&b.max.x<12.5&&b.min.z>-12.5&&b.max.z<12.5);}
    if(o.name==='oasis-date-palm'){const world=new THREE.Box3().setFromObject(o);assert.ok(world.min.x>-12.5&&world.max.x<12.5&&world.min.z>-12.5&&world.max.z<12.5,'fronds cannot leave the block');}
  });assert.equal(crowns,18);
});
