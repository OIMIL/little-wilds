import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {fishingHomes,fishingFixtures,fishingDocks,fishingMoorings,fishingBoatPose,homeLocal,islandDistance,islandHeight,sitePolygon,sitesOverlap,siteDistance,homeBuiltDistance,fishingCargoLanding} from '../src/fishing-layout.js';
import {createFishingIsland} from '../src/fishing-island.js';
import {createFishingNavigation} from '../src/fishing-navigation.js';
import {fishingFacade,fishingStair} from '../src/fishing-architecture.js';

test('doors, sash windows and shutters fit their wall without overlapping each other or the eaves',()=>{
  for(const p of fishingHomes){
    const f=fishingFacade(p),openings=[f.door,...f.windows,...(f.balcony?[f.balcony]:[])];
    const rect=o=>[o.x-o.w/2-(o.shutters?.18:.08),o.x+o.w/2+(o.shutters?.18:.08),o.y-o.h/2-.08,o.y+o.h/2+.08];
    for(let i=0;i<openings.length;i++){
      const a=rect(openings[i]);assert.ok(a[0]>=-p.w/2&&a[1]<=p.w/2,'surrounds remain inside the wall');assert.ok(a[2]>.12&&a[3]<p.h+.22,'no sill on ground or frame in eave');
      for(let j=0;j<i;j++){const b=rect(openings[j]);assert.ok(a[0]>=b[1]||a[1]<=b[0]||a[2]>=b[3]||a[3]<=b[2],'door, shutter and window have separate wall space');}
    }
  }
});

test('harbour stair has wide horizontal treads, practical risers and no house intersection',()=>{
  const s=fishingStair,top=islandHeight(s.x0,s.z)+.045,riser=(top-s.bottom)/s.steps;
  assert.ok(s.width>=1.35);assert.ok(riser>.08&&riser<.18);assert.ok((s.x1-s.x0)/s.steps>=.25);
  for(let x=s.x0;x<=s.x1;x+=.05)for(let z=s.z-s.width/2;z<=s.z+s.width/2;z+=.05)assert.ok(fishingHomes.every(p=>homeBuiltDistance(p,x,z)>0));
});

test('stair head has a level cargo turning platform clear of complete houses and yard fixtures',()=>{
  const p=fishingCargoLanding;assert.ok(p.w>=1.3&&p.d>=1.5);
  for(const home of fishingHomes)assert.ok(!sitesOverlap(home,p,.08),'roofs and porches cannot claim the landing');
  for(const fixture of fishingFixtures)assert.ok(!sitesOverlap(fixture,p,.1),'clear landing cannot become a drying yard or storage area');
  for(let x=p.x-p.w/2;x<=p.x+p.w/2;x+=.08)for(let z=p.z-p.d/2;z<=p.z+p.d/2;z+=.08){
    assert.ok(Math.abs(islandHeight(x,z)-p.y)<1e-8);assert.ok(fishingHomes.every(home=>homeBuiltDistance(home,x,z)>.15));
  }
});

test('net posts are embedded in a rendered solid foundation which intersects the actual terrain triangles',()=>{
  const kit={entry:()=>({root:new THREE.Group(),updates:[],glow:[],lamps:[]}),grass(){},batchStatic(){},lamp(){},smoke(){},
    terrain(s,h,a,b,{segments}){
      const g=new THREE.PlaneGeometry(25,25,segments,segments);g.rotateX(-Math.PI/2);
      const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,h(p.getX(i),p.getZ(i)));g.computeVertexNormals();
      const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));m.name='rendered-test-relief';s.root.add(m);
    }};
  const s=createFishingIsland(kit);s.root.updateMatrixWorld(true);let count=0,stones=0;
  s.root.traverse(o=>{
    if(o.name==='whitewashed-rubble-stone'){stones++;const p=o.geometry.attributes.position;let low=Infinity,high=-Infinity;for(let i=0;i<p.count;i++){low=Math.min(low,p.getZ(i));high=Math.max(high,p.getZ(i));}assert.ok(high-low>.6,'stone has a real bevelled face, not a painted plane');}
    if(o.name!=='fishing-drying-net')return;count++;
    const foundation=o.getObjectByName('drying-yard-solid-foundation'),bounds=new THREE.Box3().setFromObject(foundation),terrain=s.root.getObjectByName('rendered-test-relief');
    const posts=o.children.filter(c=>c.name==='net-grounded-post');assert.equal(posts.length,2);
    for(const post of posts){
      const foot=post.localToWorld(new THREE.Vector3(0,-.5,0)),ray=new THREE.Raycaster(new THREE.Vector3(foot.x,20,foot.z),new THREE.Vector3(0,-1,0));
      const supports=ray.intersectObject(foundation,true),ground=ray.intersectObject(terrain,true);assert.ok(supports.length&&ground.length);
      assert.ok(bounds.min.y<ground[0].point.y,'solid plinth extends into triangulated terrain');assert.ok(foot.y<supports[0].point.y+.01&&foot.y>bounds.min.y,'post foot embeds into paved cap');
    }
  });
  assert.ok(count>=1);assert.ok(stones>1000);
});

test('every cottage has a dry level foundation, with distinct sizes and roof directions',()=>{
  for(const p of fishingHomes){
    assert.ok(p.y>1);
    for(const [dx,dz]of [[0,0],[-p.w/2,-p.d/2],[p.w/2,p.d/2]]){
      const [x,z]=homeLocal(p,dx,dz);assert.ok(islandDistance(x,z)<0);assert.ok(Math.abs(islandHeight(x,z)-p.y)<.08);
    }
  }
  assert.ok(Math.max(...fishingHomes.map(p=>p.w))/Math.min(...fishingHomes.map(p=>p.w))>1.5);
  assert.ok(Math.max(...fishingHomes.map(p=>p.h))/Math.min(...fishingHomes.map(p=>p.h))>1.8);
  assert.ok(fishingHomes.some(p=>p.a>1)&&fishingHomes.some(p=>p.a< -1));
});
test('complete roof and annex parcels, all fixtures and their feet remain separated and grounded',()=>{
  const sites=[...fishingHomes,...fishingFixtures];
  for(let i=0;i<sites.length;i++){
    const p=sites[i];for(const [x,z]of [...sitePolygon(p),[p.x,p.z]]){
      assert.ok(islandDistance(x,z)<0,'dry footing');assert.ok(Math.abs(islandHeight(x,z)-p.y)<.001,'both ends of each prop share its level footing');
    }
    for(let j=0;j<i;j++)assert.ok(!sitesOverlap(p,sites[j]),`overlap ${i}/${j}`);
  }
  for(const p of fishingHomes){const color=new THREE.Color(p.roof),rgb=[color.r,color.g,color.b];assert.ok(Math.max(...rgb)-Math.min(...rgb)<.11,'all roofs are grey slate');}
});
test('all homes have connected footpaths and the walker follows a clear route',()=>{
  const n=createFishingNavigation();assert.equal(n.branches.length,fishingHomes.length);
  const p=n.walkRoute;
  for(let i=1;i<p.length;i++)for(let k=0;k<=30;k++){
    const x=THREE.MathUtils.lerp(p[i-1][0],p[i][0],k/30),z=THREE.MathUtils.lerp(p[i-1][1],p[i][1],k/30);
    assert.ok(n.clearance(x,z)>.11,'resident cannot walk through houses or fixtures');
  }
  const surface=n.paths.surface(islandHeight,{segments:130}),positions=surface.geometry.attributes.position;
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),z=positions.getZ(i);
    assert.ok(fishingHomes.every(p=>homeBuiltDistance(p,x,z)>-.06),'no path buried under a house or annex');
    assert.ok(fishingFixtures.every(p=>siteDistance(p,x,z)>-.08),'no path through a net, garden or bench');
  }
});
test('moored hulls and an entire patrol circuit clear the docks, other boats, island and cut edges',()=>{
  const body=p=>({x:p.x,z:p.z,a:p.a,w:1.16*p.k,d:3.1*p.k});
  const docks=fishingDocks.map(p=>({...p,a:0})),moored=fishingMoorings.map(body);
  for(let i=0;i<moored.length;i++){
    for(const dock of docks)assert.ok(!sitesOverlap(moored[i],dock),`mooring ${i} / dock`);
    for(let j=0;j<i;j++)assert.ok(!sitesOverlap(moored[i],moored[j]),`hulls ${i}/${j}`);
  }
  for(let t=0;t<Math.PI*2/.024;t+=.35){
    const p=body(fishingBoatPose(t));for(const other of [...docks,...moored])assert.ok(!sitesOverlap(p,other),'returning boat must stay in its own clear water');
    for(const [x,z]of sitePolygon(p)){assert.ok(Math.abs(x)<12.49&&Math.abs(z)<12.49);assert.ok(islandDistance(x,z)>.1);}
  }
});
test('fishing scene builds and keeps all geometry and animated transforms finite through a full boat circuit',()=>{
  const kit={entry:()=>({root:new THREE.Group(),updates:[],glow:[],lamps:[]}),terrain(){},grass(){},batchStatic(){},lamp(){},smoke(){}};
  const s=createFishingIsland(kit);
  for(const time of [0,.01,17,74,263,500]){
    for(const update of s.updates)update(time,1/30,.8,.5);
    s.root.traverse(o=>{
      assert.ok([...o.position,...o.rotation.toArray().slice(0,3),...o.scale].every(Number.isFinite),o.name);
      if(o.geometry?.attributes.position){const a=o.geometry.attributes.position.array;for(const n of a)assert.ok(Number.isFinite(n));}
    });
  }
  assert.equal(s.root.userData.details.homes,21);assert.equal(s.root.userData.details.boats,7);
});
