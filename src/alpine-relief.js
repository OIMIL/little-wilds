import * as THREE from 'three';

const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b);
const mix=THREE.MathUtils.lerp;
// Connected knife edges, broken summits and asymmetrical saddles. Each node
// is a real change of rock plane, rather than a smoothed cone control point.
export const alpineRidge=[
  [-14,-9.8,7.5,9.0],[-12,-9.3,8.8,9.1],[-10.7,-8.6,10.2,8.8],
  [-9.8,-8.9,8.7,9.0],[-8.7,-9.1,11.0,9.4],[-8,-8.5,10.2,9.0],
  [-6.8,-8.8,13.9,9.8],[-6.25,-8.55,11.8,9.6],[-5.45,-9.1,13.4,10.0],
  [-4.5,-9.7,10.6,10.0],[-3.1,-9.4,9.5,9.8],[-1.8,-8.8,8.7,9.6],
  [-.5,-8.0,10.7,9.2],[.25,-8.35,11.3,9.4],[1.1,-8.6,9.8,9.2],
  [2.7,-9.1,8.0,9.5],[4.3,-9.6,7.3,9.5],[5.8,-9.1,8.8,9.3],
  [7.0,-8.5,8.0,9.1],[8.5,-8.8,9.6,9.3],[9.3,-9.2,10.0,9.5],
  [10.1,-9.8,8.5,9.6],[11.5,-10.1,9.1,9.8],[14,-10.5,6.8,9.2]
];
export function alpineRidgeAt(x){
  let i=0;while(i<alpineRidge.length-2&&x>alpineRidge[i+1][0])i++;
  const a=alpineRidge[i],b=alpineRidge[i+1],t=THREE.MathUtils.clamp((x-a[0])/(b[0]-a[0]),0,1);
  return a.slice(1).map((v,k)=>mix(v,b[k+1],t));
}
function profile(t){
  const stops=[[0,1],[.13,.92],[.24,.68],[.33,.64],[.5,.40],[.69,.29],[.88,.075],[1,0]];
  if(t<=0)return 1;if(t>=1)return 0;
  let i=0;while(t>stops[i+1][0])i++;
  return mix(stops[i][1],stops[i+1][1],(t-stops[i][0])/(stops[i+1][0]-stops[i][0]));
}
const triangle=x=>1-4*Math.abs(((x%1)+1)%1-.5);
export function alpineRawHeight(x,z){
  const [rz,height,width]=alpineRidgeAt(x),d=z-rz;
  const front=d>=0;
  const q=front?d/width:-d/6.4;
  const shoulderShift=.026*Math.sin(x*.82)+.015*triangle(x*.41);
  const p=front?profile(q+shoulderShift*Math.sin(Math.PI*Math.min(1,q))):Math.max(0,1-q*.76);
  // Intersecting angular drainage ribs and fault steps break up each flank.
  // They fade at the crest, keeping the deliberate serrated silhouette intact.
  const flank=smooth(.025,.15,q)*(1-smooth(.65,1,q));
  const folded=x+.22*Math.sin(z*.57+x*.18);
  const ribs=(.96*triangle(folded*.48+z*.058)+.27*triangle(folded*1.13-z*.12))*flank;
  const fault=.16*triangle(z*.72+x*.17)*flank;
  let y=Math.max(1.04+.21*Math.sin(x*.55+z*.3)+.13*Math.cos(z*.8),1+height*p+ribs+fault);
  const ravine=2.25*Math.exp(-((x+1.65+.19*(z+5))**2)/.8)*smooth(-10,-6,z)*(1-smooth(-4,-.8,z));
  y-=ravine;
  y=Math.max(y,1.1+4.3*Math.exp(-((x-6.1)**2/48+(z+.15)**2/19))+.8*Math.exp(-((x-.8)**2/8+(z-.9)**2/11)));
  return y;
}
export function alpineSnowCoverage(x,y,z,slope=0){
  // A substantial upper snow crown on the high summits, with wind-cut edges
  // and snow tongues in gullies. The small foothills remain entirely bare.
  if(y<9.2)return 0;
  const edge=.34*Math.sin(x*2.1+z*.83)+.22*triangle(z*.85-x*.9);
  const gully=.55*Math.max(0,triangle(x*1.05+z*.17));
  const cap=smooth(9.65,10.65,y+edge+gully);
  const cliff=1-.64*smooth(2.5,6,slope);
  return cap*cliff;
}
export function alpineSurfaceColor(x,y,z,slope,shoreDistance,target=new THREE.Color()){
  if(y>3.8){
    const band=.5+.22*triangle(z*.43+x*.16)+.12*Math.sin(x*1.3-z*.7);
    target.set(0x555e60).lerp(new THREE.Color(0x858579),THREE.MathUtils.clamp(band,0,1));
    target.lerp(new THREE.Color(0xf0f2e9),alpineSnowCoverage(x,y,z,slope));
  }else if(shoreDistance> -1.5)target.set(0xb9b7a1).lerp(new THREE.Color(0x759b9e),smooth(-.05,1.7,shoreDistance));
  else target.set(0x89947d).lerp(new THREE.Color(0xc2b99b),.3+.15*Math.sin(x*.6+z));
  return target;
}

// An irregular surface aligned to the ridge. Summit vertices land exactly on
// the knife edges. Individual rock faces keep their normals; the valley floor
// uses smooth terrain normals so the beach and campsite remain gentle.
export function alpineGroundGeometry(height,shoreDistance){
  const columns=new Set(Array.from({length:81},(_,i)=>-12.5+i*25/80));
  for(const p of alpineRidge)if(p[0]>-12.5&&p[0]<12.5)columns.add(p[0]);
  const xs=[...columns].sort((a,b)=>a-b),rows=72,points=[],positions=[],normals=[],colors=[];
  for(let i=0;i<xs.length;i++){
    const x=xs[i],[rz,,width]=alpineRidgeAt(x),foot=Math.min(2.0,rz+width);
    points[i]=[];
    for(let j=0;j<=rows;j++){
      let z=j<=12?mix(-12.5,rz,j/12):j<=44?mix(rz,foot,(j-12)/32):mix(foot,12.5,(j-44)/28);
      if(j!==0&&j!==12&&j!==44&&j!==rows)z+=Math.sin(i*17.3+j*5.1)*.075;
      points[i].push(new THREE.Vector3(x,height(x,z),z));
    }
  }
  const slopeAt=(x,z)=>Math.hypot(height(x+.06,z)-height(x-.06,z),height(x,z+.06)-height(x,z-.06))/.12;
  const color=new THREE.Color(),ab=new THREE.Vector3(),ac=new THREE.Vector3();
  function face(a,b,c){
    const normal=ab.subVectors(b,a).cross(ac.subVectors(c,a)).normalize();
    const center=a.clone().add(b).add(c).divideScalar(3),rock=center.y>3.8;
    // Keep the terrain's material colours continuous. Shading discontinuities
    // now describe real broken planes rather than long smooth slopes.
    for(const p of [a,b,c]){
      positions.push(...p);
      if(rock)normals.push(normal.x,normal.y,normal.z);
      else{const n=new THREE.Vector3(height(p.x-.06,p.z)-height(p.x+.06,p.z),.12,height(p.x,p.z-.06)-height(p.x,p.z+.06)).normalize();normals.push(...n);}
      alpineSurfaceColor(p.x,p.y,p.z,slopeAt(p.x,p.z),shoreDistance(p.x,p.z),color);colors.push(color.r,color.g,color.b);
    }
  }
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<rows;j++){
    const a=points[i][j],b=points[i][j+1],c=points[i+1][j],d=points[i+1][j+1];
    if((i+j)%2){face(a,b,d);face(a,d,c);}else{face(a,b,c);face(c,b,d);}
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return geometry;
}
