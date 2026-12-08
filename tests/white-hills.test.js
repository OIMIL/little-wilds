import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWhiteHills,whiteHillsPens} from '../src/white-hills.js';

function build(){return createWhiteHills({entry:()=>({root:new THREE.Group(),updates:[],glow:[],lamps:[]}),terrain(){},grass(){},batchStatic(){},smoke(){},lamp(){}});}

test('twelve sheep spawn safely and remain separated from walls, trees, fences and each other',()=>{
  const s=build(),{agents,clear,height}=s.root.userData.whiteHillsFlock;
  assert.equal(agents.length,12);assert.deepEqual(whiteHillsPens.map(p=>agents.filter(a=>a.pen===p).length),[3,6,3]);
  let moved=false,turned=false;
  for(let frame=0;frame<3600;frame++){
    const dt=frame===1800?.5:1/30,before=agents.map(a=>({x:a.x,z:a.z,angle:a.angle}));
    for(const update of s.updates)update(frame/30,dt,.38,0);
    for(const [i,a]of agents.entries()){
      assert.ok(clear(a.x,a.z,a.radius,a.pen,agents,a),'whole sheep bodies clear all obstacles');
      assert.ok(Math.abs(a.root.position.y-height(a.x,a.z)-.04)<1e-10);
      const dx=a.x-before[i].x,dz=a.z-before[i].z,d=Math.hypot(dx,dz);
      assert.ok(d<=a.speed*dt+1e-8);
      if(d>1e-6){moved=true;assert.ok((dx*Math.cos(a.angle)-dz*Math.sin(a.angle))/d>.99,'head faces travel direction');}
      if(Math.abs(a.angle-before[i].angle)>.01)turned=true;
    }
  }
  assert.ok(moved&&turned,'sheep walk and turn, rather than merely bobbing through one another');
});

test('both footbridges reach solid banks and have piles / seats joined to their decks',()=>{
  const s=build(),bridges=[];s.root.traverse(o=>{if(o.name==='white-hills-footbridge')bridges.push(o);});
  assert.equal(bridges.length,2);s.root.updateMatrixWorld(true);
  const height=s.root.userData.whiteHillsFlock.height;
  for(const bridge of bridges){
    const {half,start,end}=bridge.userData.deck;
    assert.ok(Math.abs(start-height(bridge.position.x-half,bridge.position.z)-.04)<1e-10);
    assert.ok(Math.abs(end-height(bridge.position.x+half,bridge.position.z)-.04)<1e-10);
    const seats=[],piles=[];bridge.traverse(o=>{if(o.name==='white-hills-bridge-bank-seat')seats.push(o);if(o.name==='white-hills-bridge-pile')piles.push(o);});
    assert.equal(seats.length,2);assert.equal(piles.length,4);
    for(const part of [...seats,...piles]){
      const bounds=new THREE.Box3().setFromObject(part),centre=bounds.getCenter(new THREE.Vector3());
      assert.ok(bounds.min.y<=height(centre.x,centre.z),'support extends into actual bank or streambed');
      assert.ok(bounds.max.y>bounds.min.y+.08);
    }
    for(const endpoint of [-half,half]){
      const plank=bridge.children.filter(o=>o.name==='white-hills-bridge-plank').sort((a,b)=>Math.abs(a.position.x-endpoint)-Math.abs(b.position.x-endpoint))[0];
      assert.ok(Math.abs(plank.position.x-endpoint)<.08,'deck extends all the way to each bank');
    }
  }
});
