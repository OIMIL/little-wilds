import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrailNetwork} from '../src/trail-network.js';

const routes=[{points:[[0,-5],[0,0],[0,5]],width:1},{points:[[0,0],[2.5,0],[5,0]],width:1}];
test('a fork has a rounded shortcut shoulder rather than two sharp ribbon corners',()=>{
  const trails=createTrailNetwork(routes,{blend:1.2});
  assert.ok(trails.contains(.62,.62),'walkers can cut across the inside corner');
  assert.ok(!trails.contains(1.5,1.5),'the shoulder does not become a large paved square');
  for(let t=-4;t<4;t+=.1)assert.ok(trails.contains(0,t));
  for(let t=0;t<4;t+=.1)assert.ok(trails.contains(t,0));
});
test('single paths retain their width, and rounded surfaces follow the terrain without holes',()=>{
  const trails=createTrailNetwork([routes[0]]),h=(x,z)=>.3+x*.08+Math.sin(z*.3)*.2;
  assert.ok(trails.contains(.4,2));assert.ok(!trails.contains(.7,2));
  const {geometry,edges}=trails.surface(h,{segments:110});
  const a=geometry.attributes.position;
  assert.ok(a.count>0&&a.count%3===0&&edges.attributes.position.count>0);
  for(let i=0;i<a.count;i++){
    assert.ok(Number.isFinite(a.getX(i)+a.getY(i)+a.getZ(i)));
    assert.ok(Math.abs(a.getY(i)-h(a.getX(i),a.getZ(i))-.055)<1e-6);
    assert.ok(Math.abs(a.getX(i))<=12.5&&Math.abs(a.getZ(i))<=12.5);
  }
});
