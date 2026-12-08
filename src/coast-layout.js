import {CatmullRomCurve3,Vector3} from 'three';
import {coastEdge} from './coast-shape.js';

export const coastTower={x:-3.1,z:-6.9,scaleY:.8*2/3};
export const coastCottages=[
  {x:-8.5,z:-7.7,angle:-.18},
  {x:-10,z:2.8,angle:.3},
  {x:-9.6,z:6.4,angle:.65}
];
export const coastCurve=points=>new CatmullRomCurve3(points.map(([x,z])=>new Vector3(x,0,z)));
export function cottagePoint(p,x,z){
  return [p.x+x*Math.cos(p.angle)+z*Math.sin(p.angle),p.z-x*Math.sin(p.angle)+z*Math.cos(p.angle)];
}
export function cottageClearance(p,x,z){
  const dx=x-p.x,dz=z-p.z,c=Math.cos(p.angle),s=Math.sin(p.angle);
  return Math.max(Math.abs(dx*c-dz*s)-.95,Math.abs(dx*s+dz*c)-.8);
}
export function createCoastPaths(){
  // The main trail follows the natural contour, easing around cottages and
  // dipping toward the lookout instead of cutting a near-straight diagonal.
  const main=[[-11.15,12.4],[-10.35,10.9],[-8.45,9.65],[-7.15,7.75],[-6.48,5.82],[-7.18,3.92],[-7.52,2.15],[-6.48,.58],[-5.72,-1.08],[-6.22,-2.72],[-5.55,-4.18],[-5.25,-6.35],[-5.92,-8.05],[-5.72,-9.45]];
  const paths=[
    {points:main,width:.52},
    {points:[[-5.3,-6.4],[-4.8,-5.65],[-3.7,-5.55],[coastTower.x,coastTower.z+1.3]],width:.38},
    {points:[[-6.8,2.7],[-4.9,2.6],[-2.6,2.9],[coastEdge(3)-.75,3]],width:.43}
  ];
  const samples=coastCurve(main).getPoints(350);
  for(const p of coastCottages){
    // First travel out of the actual rotated front door, then curve toward
    // the main trail. A fixed global-z spur can cut across the house itself.
    const door=cottagePoint(p,-.39,.93),porch=cottagePoint(p,-.39,1.3);
    const choices=samples.filter(q=>q.z>porch[1]+.15);
    const target=choices.reduce((a,b)=>(a.x-porch[0])**2+(a.z-porch[1])**2<(b.x-porch[0])**2+(b.z-porch[1])**2?a:b);
    paths.push({points:[door,porch,[(porch[0]+target.x)/2,(porch[1]+target.z)/2+.07],[target.x,target.z]],width:.37});
  }
  return paths;
}
