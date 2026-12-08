import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createStraitBridge} from '../src/strait-bridge.js';
import {straitBridge as B,insideStraitTile,clipStraitRoadSegment,clipStraitRoadPolygon,leftApproach,bridgePoint,bridgeCableY,bridgeDeckY,bridgeRoadPoints,bridgeRoadLength,bridgeRoadPose,straitLandDistance,straitHeight,straitHomes,straitLookout,homeDistance,roadNearest,straitBoatPose} from '../src/strait-layout.js';

test('both hillsides stay below the complete bridge deck and transverse steelwork',()=>{
  for(let x=-9;x<=9;x+=.035)for(let side=-.93;side<=.93;side+=.093){
    const p=bridgePoint(x,bridgeDeckY(x),side);
    assert.ok(straitHeight(p[0],p[2])<p[1]-.25,'hillside clears the bottom of the girders, not only the tarmac centreline');
  }
});

test('full road and guardrail footprints are contained at the tile boundary',()=>{
  const points=leftApproach.curves[1].getPoints(800);
  for(let i=0;i<points.length;i++){
    const p=points[i],t=leftApproach.curves[1].getTangent(i/800),d=Math.hypot(t.x,t.z);
    for(const side of [-1,1])assert.ok(insideStraitTile(p.x-t.z/d*side*.69,p.z+t.x/d*side*.69,.05),'broad bend leaves a strip of solid land outside both rails');
  }
  for(const axis of [0,2])for(const side of [-1,1]){
    const a=[0,2,0],b=[0,4,0];a[axis]=side*12;b[axis]=side*13;
    const clipped=clipStraitRoadSegment(a,b);
    assert.ok(clipped.every(p=>insideStraitTile(p[0],p[2])));assert.equal(clipped[1][axis],side*12.5);assert.equal(clipped[1][1],3,'boundary intersections interpolate height');
    const c=[...a];c[axis===0?2:0]=1;
    const polygon=clipStraitRoadPolygon([a,b,c]);assert.ok(polygon.length>=3);
    assert.ok(polygon.every(p=>p.every(Number.isFinite)&&insideStraitTile(p[0],p[2])));
  }
  assert.equal(clipStraitRoadSegment([13,0,0],[14,0,1]),null);
  assert.deepEqual(clipStraitRoadPolygon([[13,0,0],[14,0,1],[13,0,2]]),[]);
});

test('left bridgehead makes a broad inland turn with continuous approach and span tangents',()=>{
  const points=leftApproach.getSpacedPoints(1200);
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1];
    const ab=Math.hypot(b.x-a.x,b.z-a.z),bc=Math.hypot(c.x-b.x,c.z-b.z),ac=Math.hypot(c.x-a.x,c.z-a.z);
    const cross=Math.abs((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x));
    const radius=ab*bc*ac/(2*cross);
    assert.ok(radius>2.05,'no pinched hairpin: minimum radius exceeds 1.75 road widths');
    assert.ok(b.x>-12.5&&b.x< -9,'the bend stays on the inland approach');
  }
  for(let i=1;i<leftApproach.curves.length;i++){
    const previous=leftApproach.curves[i-1],next=leftApproach.curves[i];
    assert.ok(previous.getPoint(1).distanceTo(next.getPoint(0))<1e-8);
    assert.ok(previous.getTangent(1).dot(next.getTangent(0))>.99999,'cars do not snap their heading at curve joins');
  }
  const tangent=leftApproach.curves.at(-1).getTangent(1);
  assert.ok(tangent.dot(new THREE.Vector3(1,Math.PI*.01,-.25).normalize())>.99999,'approach aligns with bridge heading and grade');
});

test('suspension cables sit on both saddles and stay above the roadway with real hanger clearance',()=>{
  assert.equal(bridgeCableY(-B.tower),B.top);assert.equal(bridgeCableY(B.tower),B.top);assert.equal(bridgeCableY(0),B.cableLow);
  assert.ok(bridgeCableY(0)<bridgeCableY(2));
  for(let x=-9;x<=9;x+=.025)assert.ok(bridgeCableY(x)-bridgeDeckY(x)>.3,'main cable never cuts through road or cars');
  assert.equal(bridgeRoadPoints.filter(p=>Math.abs(p.x+9)<1e-8&&Math.abs(p.z-2.25)<1e-8).length,1,'left approach and span meet once');
  assert.equal(bridgeRoadPoints.filter(p=>Math.abs(p.x-9)<1e-8&&Math.abs(p.z+2.25)<1e-8).length,1,'right approach and span meet once');
});

test('two traffic lanes are distinct and car bodies clear road edges, tower legs and houses',()=>{
  const distanceToRoad=(x,z)=>Math.sqrt(Math.min(...bridgeRoadPoints.map(p=>(p.x-x)**2+(p.z-z)**2)));
  for(let d=0;d<bridgeRoadLength;d+=.1){
    const a=bridgeRoadPose(d,1),b=bridgeRoadPose(d,-1);
    assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-2*B.lane)<1e-8);
    for(const p of [a,b]){
      assert.ok([p.x,p.y,p.z,p.fx,p.fy,p.fz].every(Number.isFinite));
      const len=Math.hypot(p.fx,p.fz),fx=p.fx/len,fz=p.fz/len;
      for(const end of [-1,1])for(const side of [-1,1]){
        const x=p.x+fx*end*.19-fz*side*.09,z=p.z+fz*end*.19+fx*side*.09;
        assert.ok(distanceToRoad(x,z)<B.roadWidth/2-.025,'complete body remains on the roadway');
        assert.ok(straitHomes.every(home=>homeDistance(home,x,z)>.1));
      }
      if(Math.abs(p.x)<8.8&&Math.abs(p.z+p.x*.25)<1)assert.ok(B.lane+.1<B.cableOffset-.125,'cars clear tower columns');
    }
  }
});

test('land plots are level and dry, and approach roads have continuous solid ground under them',()=>{
  for(const p of [...straitHomes,straitLookout])for(const dx of [-p.w/2,p.w/2])for(const dz of [-p.d/2,p.d/2]){
    assert.ok(straitLandDistance(p.x+dx,p.z+dz)>.1);assert.ok(Math.abs(straitHeight(p.x+dx,p.z+dz)-p.y)<.001);
  }
  for(const p of bridgeRoadPoints){
    assert.ok(Number.isFinite(straitHeight(p.x,p.z)));
    if((Math.abs(p.x)>9.15||Math.abs(p.z+p.x*.25)>.3)&&straitLandDistance(p.x,p.z)>.3){
      const dy=straitHeight(p.x,p.z)-p.y;assert.ok(dy>-.12&&dy<.04,`road grounded at ${p.x},${p.z}: ${dy}`);
    }
  }
});

test('boat routes leave banks and tower foundations clear over a full crossing',()=>{
  for(let t=0;t<195;t+=.5)for(let i=0;i<3;i++){
    const p=straitBoatPose(t,i);assert.ok(straitLandDistance(p.x,p.z)<-2.1);
    assert.ok(Math.abs(p.x)<B.tower-.6);assert.ok(bridgeDeckY(p.x)>.98,'small sailboats fit below the deck');
  }
});

test('bridge model and animations have no non-finite geometry, including guardrail transforms',()=>{
  const s=createStraitBridge({entry:()=>({root:new THREE.Group(),updates:[],glow:[],lamps:[]}),terrain(){},grass(){},batchStatic(){},lamp(){}});
  assert.deepEqual(s.root.userData.details,{towers:2,homes:5,trees:235,cars:10,boats:5});
  assert.equal(Object.keys(s.root.userData.vegetation.species).length,5);
  assert.ok(Object.values(s.root.userData.vegetation.species).every(n=>n>0));
  assert.ok(s.root.userData.vegetation.instances>20000,'foliage contains branches, needles and individual leaves, not a handful of spheres');
  s.root.traverse(o=>{if(o.name.startsWith('valley-vegetation-')){assert.ok(o.isInstancedMesh&&o.customDepthMaterial);o.computeBoundingBox();const b=o.boundingBox;assert.ok(b.min.x>=-12.5&&b.max.x<=12.5&&b.min.z>=-12.5&&b.max.z<=12.5,'whole crowns stay inside the diorama');}});
  s.root.updateMatrixWorld(true);const beams=[];s.root.traverse(o=>{if(o.name==='suspension-floorbeam')beams.push(new THREE.Box3().setFromObject(o));});
  s.root.traverse(o=>{if(o.name==='strait-road-surface'||o.name==='strait-road-guard-post'){
    const bounds=new THREE.Box3().setFromObject(o);
    assert.ok(bounds.min.x>=-12.50001&&bounds.max.x<=12.50001&&bounds.min.z>=-12.50001&&bounds.max.z<=12.50001,'rendered tarmac and complete posts stay on the block');
  }});
  s.root.traverse(o=>{if(o.name==='suspension-hanger'){const foot=o.localToWorld(new THREE.Vector3(0,-.5,0));assert.ok(beams.some(b=>b.clone().expandByScalar(.012).containsPoint(foot)),'each hanger meets a structural floorbeam, rather than ending in air');}});
  for(const time of [0,.01,12,87,300,1800]){
    for(const update of s.updates)update(time,1/30,.85,1);
    s.root.traverse(o=>{
      assert.ok([...o.position,...o.quaternion,...o.scale].every(Number.isFinite),o.name||o.type);
      if(o.geometry?.attributes.position)for(const n of o.geometry.attributes.position.array)assert.ok(Number.isFinite(n));
    });
  }
});
