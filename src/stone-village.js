import * as THREE from 'three';
import { mesh, toon, beam, box, sphere, ico, gradient } from './main.js';
import {createVillageSites,createTownLand,footprintDistance,localPoint,townLanes,towerSite,squareSite} from './village-layout.js';

// The village is built at architectural scale: hand-laid masonry, curved
// roof tiles, recessed joinery, irregular plants and a walkable sequence of terraces.
const TAU=Math.PI*2,clamp=THREE.MathUtils.clamp;
let seed=76931;
function rnd(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
const R=(a,b)=>a+(b-a)*rnd();
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
const palette={stone:[0xb9b5a4,0xc1bcaa,0xb1b1a2,0xc6c0ab,0xb7b8a6,0xbcb49f,0xafb3a6],roof:[0xad644d,0xb67053,0xbc795a,0xaa634e,0xba7152,0xb06c53],slate:[0x6c817d,0x778b84,0x7d8e84,0x6a8181],wood:0x76604a,iron:0x4b5c58};
const pick=a=>a[Math.floor(rnd()*a.length)];

function bevelGeometry(){
  const shape=new THREE.Shape();shape.moveTo(-.43,-.5);shape.lineTo(.43,-.5);shape.lineTo(.5,-.42);shape.lineTo(.5,.42);shape.lineTo(.42,.5);shape.lineTo(-.42,.5);shape.lineTo(-.5,.42);shape.lineTo(-.5,-.42);shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{depth:.84,bevelEnabled:true,bevelThickness:.07,bevelSize:.035,bevelSegments:1,steps:1});g.translate(0,0,-.42);return g;
}
function tileGeometry(){
  const positions=[],index=[];
  for(let j=0;j<2;j++)for(let k=0;k<=7;k++){const a=k/7*Math.PI;positions.push(Math.cos(a)*.5,Math.sin(a)*.17,j-.5);}
  for(let k=0;k<7;k++)index.push(k,k+8,k+1,k+1,k+8,k+9);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(index);g.computeVertexNormals();return g;
}

export function createStoneVillage(kit){
  seed=76931;
  const s=kit.entry(),pools=new Map(),matrix=new THREE.Matrix4(),dummy=new THREE.Object3D();
  const stoneG=bevelGeometry(),tileG=tileGeometry();
  const vertexMat=toon(0xffffff).clone(),tileMat=toon(0xffffff,{side:THREE.DoubleSide}).clone();
  for(const mat of [vertexMat,tileMat]){
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float aCavity; varying float vCavity;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCavity=aCavity;');
      shader.fragmentShader='varying float vCavity;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=vCavity;');
    };
    mat.customProgramCacheKey=()=> 'village-local-occlusion-v1';
  }
  function stamp(parent,name,g,mat,pos,scale=[1,1,1],rotation=[0,0,0],color=0xffffff,cavity=1){
    if(!pools.has(name))pools.set(name,{g,mat,items:[]});
    parent.updateWorldMatrix(true,false);dummy.position.set(...pos);dummy.scale.set(...scale);dummy.rotation.set(...rotation);dummy.updateMatrix();matrix.multiplyMatrices(parent.matrixWorld,dummy.matrix);
    pools.get(name).items.push({matrix:matrix.clone(),color:new THREE.Color(color),cavity});
  }
  const block=(p,pos,scale,color=pick(palette.stone),rotation=[0,0,0],cavity=1)=>stamp(p,'masonry',stoneG,vertexMat,pos,scale,rotation,color,cavity);
  const timber=(p,pos,scale,color=palette.wood,rotation=[0,0,0])=>stamp(p,'timber',box,vertexMat,pos,scale,rotation,color);
  const pebble=(p,pos,scale,color=0xb3b6a1,rotation=[0,0,0])=>stamp(p,'rocks',ico,vertexMat,pos,scale,rotation,color);
  const terracotta=(p,pos,scale,rotation,color)=>stamp(p,'tiles',tileG,tileMat,pos,scale,rotation,color);
  function line(parent,a,b,w,color=palette.wood){return beam(parent,a,b,w,color,false);}
  function group(parent,pos=[0,0,0],angle=0){const g=new THREE.Group();g.position.set(...pos);g.rotation.y=angle;parent.add(g);return g;}
  const glowMaterials=new Map();
  function luminous(color=0xf5c678){if(glowMaterials.has(color))return glowMaterials.get(color);const mat=new THREE.MeshToonMaterial({color:0x425e5d,gradientMap:gradient,emissive:color,emissiveIntensity:0});s.glow.push(mat);glowMaterials.set(color,mat);return mat;}
  let lanternCount=0;
  function lantern(parent,x,y,z){
    line(parent,[x,y+.65,z-.12],[x,y+.65,z+.27],.045,palette.iron);
    mesh(new THREE.CylinderGeometry(.19,.15,.46,6),luminous(),parent,[x,y+.25,z+.22]);
    mesh(new THREE.ConeGeometry(.27,.17,6),toon(palette.iron),parent,[x,y+.55,z+.22]);
    mesh(new THREE.CylinderGeometry(.2,.2,.07,6),toon(palette.iron),parent,[x,y,z+.22]);
    for(let i=0;i<4;i++){const a=i*Math.PI/2;line(parent,[x+Math.sin(a)*.16,y,z+.22+Math.cos(a)*.16],[x+Math.sin(a)*.16,y+.49,z+.22+Math.cos(a)*.16],.025,palette.iron);}
    // Most little wall lamps are emissive; only street lights and a few focal
    // lamps need actual point lights, keeping the larger town inexpensive.
    if(lanternCount++%5===0)kit.lamp(s,parent,[x,y+.2,z+.5],2.8);
  }
  function masonry(parent,w,h,d,{y=0,palette:colors=palette.stone,coarse=false,clockOpening=false}={}){
    mesh(box,toon(0x8c9383),parent,[0,y+h/2,0],[w-.035,h,d-.035]);
    const step=coarse?.37:.265;
    for(let face=0;face<4;face++){
      const length=face%2?d:w,wall=group(parent,[0,0,0],face*Math.PI/2);
      const front=face%2?w/2:d/2;
      for(let row=0;row<h/step;row++){
        let x=-length/2-(row%2)*.28;
        while(x<length/2-.03){
          const width=R(.36,.68),left=Math.max(x,-length/2+.015),right=Math.min(x+width,length/2-.015),high=Math.min(step-.028,h-row*step-.015);
          const yy=row*step+high/2,cavity=1-.18*Math.exp(-yy/.33)-.22*Math.exp(-(h-yy)/.38);
          const dialOverlap=clockOpening&&Math.hypot(Math.max(0,Math.abs((left+right)/2)-(right-left)/2),Math.max(0,Math.abs(y+yy-5.28)-high/2))<.82;
          if(right-left>.08&&high>.025&&!dialOverlap)block(wall,[(left+right)/2,y+yy,front-.025+R(-.012,.014)],[right-left-.025,high,R(.09,.14)],pick(colors),[0,0,R(-.018,.018)],cavity);
          x+=width;
        }
      }
    }
    // Larger staggered corner stones catch light around the building's silhouette.
    for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])for(let j=0;j<h/.37;j++)block(parent,[x,y+.18+j*.37,z],[j%2?.36:.55,.33,j%2?.55:.36],0xd0c7ae);
  }
  function roof(parent,w,d,y,rise,{slate=false,type='gable'}={}){
    if(type==='hip'||type==='mansard')return hippedRoof(parent,w,d,y,rise,{slate,mansard:type==='mansard'});
    const ew=w+.54,ed=d+.64,stepX=slate?.27:.29,stepZ=slate?.32:.36,colors=slate?palette.slate:palette.roof;
    const rows=Math.ceil(ed/2/stepZ),cols=Math.ceil(ew/stepX);
    for(const sign of [-1,1]){
      const angle=Math.atan2(rise,ed/2),base=mesh(box,toon(slate?0x546969:0x88533e),parent,[0,y+rise/2,sign*ed/4],[ew,.10,Math.hypot(ed/2,rise)],true);base.rotation.x=sign*angle;
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const xx=-ew/2+(i+.5)*ew/cols,zz=ed/2*(1-(j+.5)/rows),q=1-zz/(ed/2);
        let yy=y+q*rise-.065*Math.cos(xx/ew*Math.PI*2);
        terracotta(parent,[xx,yy+.07,sign*zz],[ew/cols*1.08,slate?.42:1,ed/2/rows*1.22],[sign*angle,0,R(-.02,.02)],pick(colors));
      }
      // Sculpted fascia, copper gutters and gently projecting rafter tails.
      line(parent,[-ew/2,y-.04,sign*ed/2],[ew/2,y-.04,sign*ed/2],.11,0x79664e);
      for(let i=0;i<cols;i+=2)timber(parent,[-ew/2+i*ew/cols,y-.1,sign*ed/2],[.075,.18,.28]);
      for(const end of [-1,1])line(parent,[end*ew/2,y,sign*ed/2],[end*ew/2,y+rise,0],.1,0x76624d);
    }
    for(let x=-ew/2;x<ew/2;x+=.32){const cap=mesh(new THREE.CylinderGeometry(.125,.125,.33,7,1,true,0,Math.PI),toon(slate?0x637a76:0xa65c42),parent,[x,y+rise+.09,0]);cap.rotation.z=Math.PI/2;}
    // Gables beneath the ridge close the roof from every camera angle.
    for(const sign of [-1,1]){
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([sign*w/2,y,-d/2,sign*w/2,y,d/2,sign*w/2,y+rise,0],3));g.computeVertexNormals();mesh(g,toon(0xbdb79f,{side:THREE.DoubleSide}),parent);
      for(let row=0;row<rise/.25;row++){
        const half=d/2*(1-row*.25/rise);for(let z=-half+.2;z<half;z+=.42)block(parent,[sign*(w/2+.018),y+row*.25+.1,z],[.09,.21,.38]);
      }
    }
  }
  function hippedRoof(parent,w,d,y,rise,{slate=false,mansard=false}={}){
    const ew=w+.62,ed=d+.64,ridge=Math.max(.2,(ew-ed*.72)/2),colors=slate?palette.slate:palette.roof;
    // Each slope is a true surface, including the triangular end hips. Tiles
    // are aligned to its normal instead of drawing another stacked cone.
    function slope(eaveA,eaveB,topA,topB){
      const a=vec(...eaveA),b=vec(...eaveB),c=vec(...topA),d=vec(...topB);
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute([...a,...b,...c,...b,...d,...c],3));geometry.computeVertexNormals();
      mesh(geometry,toon(slate?0x526763:0x8c5743,{side:THREE.DoubleSide}),parent);
      const downhill=a.clone().add(b).sub(c).sub(d).normalize(),across=b.clone().sub(a).normalize(),normal=downhill.clone().cross(across).normalize();
      if(normal.y<0)normal.negate();
      const axisZ=across.clone().cross(normal).normalize(),basis=new THREE.Matrix4().makeBasis(across,normal,axisZ),rotation=new THREE.Euler().setFromRotationMatrix(basis);
      const length=a.distanceTo(c),rows=Math.ceil(length/.31);
      for(let j=0;j<rows;j++){
        const k=(j+.5)/rows,left=a.clone().lerp(c,k),right=b.clone().lerp(d,k),width=left.distanceTo(right),cols=Math.max(1,Math.ceil(width/.29));
        for(let i=0;i<cols;i++){const p=left.clone().lerp(right,(i+.5)/cols).addScaledVector(normal,.055);terracotta(parent,p.toArray(),[width/cols*1.06,slate?.42:1,length/rows*1.18],[rotation.x,rotation.y,rotation.z],pick(colors));}
      }
      line(parent,a.toArray(),b.toArray(),.095,0x78634d);line(parent,a.toArray(),c.toArray(),.09,slate?0x7b8f83:0xb97855);
    }
    function tier(ex,ez,yy,rx,rz,ty){
      slope([-ex,yy,ez],[ex,yy,ez],[-rx,ty,rz],[rx,ty,rz]);
      slope([ex,yy,-ez],[-ex,yy,-ez],[rx,ty,-rz],[-rx,ty,-rz]);
      slope([ex,yy,ez],[ex,yy,-ez],[rx,ty,rz],[rx,ty,-rz]);
      slope([-ex,yy,-ez],[-ex,yy,ez],[-rx,ty,-rz],[-rx,ty,rz]);
    }
    if(mansard){tier(ew/2,ed/2,y,ew*.38,ed*.34,y+rise*.63);tier(ew*.38,ed*.34,y+rise*.63,ridge,0,y+rise);}
    else tier(ew/2,ed/2,y,ridge,0,y+rise);
    line(parent,[-ridge,y+rise+.07,0],[ridge,y+rise+.07,0],.16,slate?0x7b8d83:0xb67553);
  }
  function archedShape(w,h){const r=w/2,shape=new THREE.Shape();shape.moveTo(-r,0);shape.lineTo(r,0);shape.lineTo(r,h-r);shape.absarc(0,h-r,r,0,Math.PI,false);shape.lineTo(-r,0);return shape;}
  function opening(parent,x,y,z,{w=.85,h=1.15,door=false,shutters=true,paint=0x739180,flower=false}={}){
    const win=group(parent,[x,y,z]);
    const shape=archedShape(w,h);mesh(new THREE.ShapeGeometry(shape),toon(0x354b4a,{side:THREE.DoubleSide}),win,[0,0,.075]);
    // Recessed stone jambs and separate wedge-shaped voussoirs around the arch.
    for(const sign of [-1,1])for(let k=0;k<(h-w/2)/.25;k++)block(win,[sign*(w/2+.13),.12+k*.25,.09],[.22,.22,.25],0xcac1a9);
    for(let i=0;i<9;i++){const a=(i+.5)/9*Math.PI;block(win,[Math.cos(a)*(w/2+.12),h-w/2+Math.sin(a)*(w/2+.12),.1],[.25,.2,.25],i===4?0xd9cdb1:pick(palette.stone),[0,0,a-Math.PI/2]);}
    if(door){
      for(let i=0;i<6;i++){const xx=-w/2+(i+.5)*w/6,hh=h-w/2+Math.sqrt(Math.max(0,(w/2-.025)**2-xx**2));timber(win,[xx,hh/2,.105],[w/6-.018,hh,.045],i%2?0x7b7158:0x897c5c);}
      for(const yy of [.35,.98])timber(win,[0,yy,.15],[w*.88,.055,.035],palette.iron);
      mesh(new THREE.TorusGeometry(.062,.014,5,14),toon(0x534e3d),win,[w*.27,.8,.19]);
      block(win,[0,-.07,.23],[w+.42,.14,.63],0xbcb7a0);
    }else{
      const glass=new THREE.ShapeGeometry(archedShape(w-.12,h-.12));mesh(glass,luminous(),win,[0,.04,.115]);
      timber(win,[0,h*.46,.165],[.055,h-.15,.05],0x7a7259);timber(win,[0,h*.42,.17],[w-.07,.055,.05],0x7a7259);
      if(shutters)for(const sign of [-1,1]){
        const hinge=group(win,[sign*(w/2+.17),0,.16],sign*-.28);
        timber(hinge,[sign*w*.21,h*.44,.04],[w*.4,h*.83,.07],paint);
        for(let k=0;k<6;k++)timber(hinge,[sign*w*.21,.13+k*h*.115,.09],[w*.36,.05,.04],0x8ba18a);
        for(const yy of [.15,h*.73])timber(hinge,[sign*w*.21,yy,.1],[w*.44,.045,.035],0x5b7869);
      }
      block(win,[0,-.1,.16],[w+.65,.17,.48],0xc4c0a5);
      if(flower)flowerBox(win,0,-.3,.29,w+.23);
    }
    return win;
  }
  function flowerBox(parent,x,y,z,w=1){
    timber(parent,[x,y,z],[w,.28,.36],0x927453);timber(parent,[x,y+.08,z+.2],[w+.08,.08,.06],0xab8b62);
    for(let i=0;i<Math.ceil(w*12);i++){
      const xx=x+R(-w*.46,w*.46),yy=y+R(.2,.4),zz=z+R(-.13,.13);pebble(parent,[xx,yy,zz],[R(.07,.13),R(.07,.15),R(.06,.13)],pick([0x68835a,0x849962,0x78915c]));
      if(i%2===0)pebble(parent,[xx,yy+.1,zz+.03],[.055,.045,.055],pick([0xe6cf8f,0xc58e80,0xecdcc0,0xe4bcaa]));
    }
  }
  function chimney(parent,x,z,y){
    const g=group(parent,[x,y,z]);masonry(g,.56,1.65,.62,{coarse:true});block(g,[0,1.64,0],[.76,.16,.82],0xc0b6a0);
    mesh(box,toon(0x4b514c),g,[0,1.74,0],[.46,.05,.5]);
    for(const xx of [-.16,.16]){mesh(new THREE.CylinderGeometry(.11,.13,.45,9),toon(0x9c7253),g,[xx,1.94,0]);mesh(new THREE.TorusGeometry(.11,.025,5,10),toon(0xae8360),g,[xx,2.17,0]).rotation.x=Math.PI/2;}
    kit.smoke(s,g,[0,2.22,0],7);
  }
  function porch(parent,w,d,y){
    for(let i=0;i<Math.ceil(w/.19);i++)timber(parent,[-w/2+(i+.5)*.19,y,d/2+.57],[.175,.12,1.16],0xa28b64);
    for(const xx of [-w/2+.12,w/2-.12]){
      timber(parent,[xx,y-.55,d/2+.85],[.12,1.1,.12]);line(parent,[xx,y-.5,d/2+.8],[xx,y,d/2+.05],.09);
      timber(parent,[xx,y+.44,d/2+1.05],[.09,.8,.09]);
    }
    for(let x=-w/2+.2;x<w/2;x+=.28)timber(parent,[x,y+.4,d/2+1.05],[.045,.72,.045],0x867752);
    timber(parent,[0,y+.83,d/2+1.05],[w,.07,.11],0x8d7756);
  }
  const sites=createVillageSites(),land=createTownLand(sites);
  const laneSamples=townLanes.flatMap(lane=>{
    const c=new THREE.CatmullRomCurve3(lane.points.map(([x,z])=>vec(x,0,z)));
    return c.getPoints(Math.ceil(c.getLength()/.2)).map(p=>({x:p.x,z:p.z,width:lane.width}));
  });
  const inRoad=(x,z,pad=0)=>laneSamples.some(p=>Math.hypot(x-p.x,z-p.z)<p.width/2+pad)||Math.hypot(x-squareSite.x,z-squareSite.z)<squareSite.radius+pad;
  const occupied=(x,z,pad=0)=>sites.some(p=>footprintDistance(p,x,z,pad)<0);
  kit.terrain(s,land,[0x879959,0xacb778],[0x78824e,0xaa9674,0xc4ab83,0x977e61],{layersFollowRelief:true,cutawayShadow:false,paint:(x,y,z,c)=>{
    let contact=0;for(const p of sites){const d=footprintDistance(p,x,z);contact=Math.max(contact,(1-smooth(0,.5,d))*.24);}c.multiplyScalar(1-contact);
  }});
  const channelX=z=>10.8+.28*Math.sin(z*.5);
  kit.grass(s,land,(x,z)=>!inRoad(x,z,.12)&&!occupied(x,z,.32)&&Math.abs(x-channelX(z))>.45,36000,0x94a765,.31);
  // Worn, individually bevelled cobbles follow the slope, with branching lanes.
  function cobbledLane(points,width=1.5){
    const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>vec(x,0,z))),length=curve.getLength(),n=Math.ceil(length/.28);
    for(let i=0;i<n;i++){
      const q=curve.getPoint(i/n),t=curve.getTangent(i/n),perp=vec(-t.z,0,t.x);
      for(let j=0;j<Math.ceil(width/.3);j++){
        const off=(j+.5)*.3-width/2,x=q.x+perp.x*off+R(-.035,.035),z=q.z+perp.z*off+R(-.035,.035);
        block(s.root,[x,land(x,z)+.035,z],[R(.24,.29),.11,R(.21,.27)],pick([0xb8b69f,0xc8c1a8,0xa8ad9d,0xd1c7ad]),[R(-.03,.03),Math.atan2(t.x,t.z)+R(-.12,.12),R(-.03,.03)]);
      }
    }
  }
  for(const lane of townLanes)cobbledLane(lane.points,lane.width);
  for(const p of sites){
    const door=localPoint(p,-p.w*.22,p.d/2+.5);
    const nearest=laneSamples.reduce((a,b)=>Math.hypot(a.x-door.x,a.z-door.z)<Math.hypot(b.x-door.x,b.z-door.z)?a:b);
    cobbledLane([[door.x,door.z],[(door.x+nearest.x)/2,(door.z+nearest.z)/2],[nearest.x,nearest.z]],.64);
  }
  for(let z=-2;z<=2;z+=.25)for(let x=-2;x<=2;x+=.27)if(x*x+z*z<squareSite.radius**2){
    const xx=x+squareSite.x,zz=z+squareSite.z;block(s.root,[xx,land(xx,zz)+.04,zz],[.25,.09,.23],pick([0xbdbda6,0xcac4ad,0xa8b2a2]),[0,.1,0]);
  }
  for(const p of sites){
    const home=group(s.root,[p.x,p.y,p.z],p.angle),slate=['post','artist','clockmaker','hall'].includes(p.kind);
    home.scale.setScalar(p.scale); // Set before stamp(): all instance transforms include this scale.
    masonry(home,p.w,p.h,p.d,{palette:p.kind==='garden'?[0xc0bca5,0xc9c5ac,0xb6bda6,0xcfcab6]:palette.stone});
    // Foundation courses and doorstep settle the building into its terrace.
    for(let j=0;j<2;j++)block(home,[0,-.1-j*.15,p.d/2+.3+j*.18],[1.6+j*.27,.17,.64],0xbbb69f);
    roof(home,p.w,p.d,p.h,p.d*(p.roof==='steep'?.78:p.roof==='hip'?.41:.51),{slate,type:p.roof});
    opening(home,-p.w*.22,.1,p.d/2+.09,{w:.89,h:1.8,door:true});
    opening(home,p.w*.25,.95,p.d/2+.09,{flower:true,paint:p.kind==='garden'?0x7b9471:0x73958c});
    if(p.h>3.8){
      for(const x of [-p.w*.24,p.w*.24])opening(home,x,p.h-1.4,p.d/2+.09,{w:.8,h:1.06,flower:true,paint:p.kind==='merchant'?0x8095a2:0x789286});
      timber(home,[0,2.42,p.d/2+.11],[p.w,.12,.15],0x82785f);
    }
    for(const sign of [-1,1]){
      const side=group(home,[sign*(p.w/2+.1),0,0],sign*Math.PI/2);
      opening(side,.2,1.05,0,{w:.75,h:1.03,flower:true,paint:0x81977e});
      if(p.h>3.8)opening(side,-.15,p.h-1.35,0,{w:.65,h:.94,shutters:true});
    }
    // Rear windows matter when the model is rotated.
    const back=group(home,[0,0,-p.d/2-.11],Math.PI);opening(back,.65,1.05,0,{w:.72,h:1,flower:true});
    chimney(home,-p.w*.29,-p.d*.15,p.h+p.d*.18);
    lantern(home,-p.w*.46,1.45,p.d/2+.13);
    // Rainwater gutters, downpipes, brass brackets and moss at their feet.
    line(home,[p.w/2+.18,p.h,p.d/2+.26],[p.w/2+.18,.27,p.d/2+.26],.065,0x657b70);
    for(const yy of [.6,1.9,p.h-.25])timber(home,[p.w/2+.18,yy,p.d/2+.27],[.15,.035,.08],palette.iron);
    if(p.roof==='cross'){
      // A lower perpendicular stone wing intersects the main volume; it is not
      // a cosmetic dormer and changes the plan as well as the roof silhouette.
      const wing=group(home,[p.w*.18,0,-p.d*.24],Math.PI/2),ww=p.d+1.45,dd=p.w*.6,hh=p.h*.72;
      masonry(wing,ww,hh,dd);roof(wing,ww,dd,hh,dd*.56,{slate:p.kind==='duplex'});
      const end=group(wing,[ww/2+.09,0,0],Math.PI/2);opening(end,0,.75,0,{w:.7,h:1,flower:true});
    }
    if(['steep','mansard'].includes(p.roof)&&p.kind!=='merchant'){
      const dormer=group(home,[.1,p.h+.45,p.d*.24]);masonry(dormer,1.18,.95,.95);roof(dormer,1.3,1.05,.95,.65,{slate});opening(dormer,0,.12,.52,{w:.52,h:.65,shutters:false});
    }
    if(p.kind==='inn'){
      porch(home,p.w-.5,p.d,2.35);
      // Projecting slate-roofed stair turret, with stone masonry following its curve.
      const turret=group(home,[-p.w/2+.1,0,-p.d/2+.25]);
      mesh(new THREE.CylinderGeometry(.8,.92,5.3,18),toon(0xa6a795),turret,[0,2.65,0]);
      for(let j=0;j<20;j++)for(let k=0;k<12;k++){const a=(k+(j%2)*.5)/12*TAU;block(turret,[Math.sin(a)*.87,j*.26+.13,Math.cos(a)*.87],[.42,.23,.13],pick(palette.stone),[0,a,0]);}
      mesh(new THREE.ConeGeometry(1.24,2.1,18),toon(0x637c77),turret,[0,6.18,0],[1,1,1],true);
      for(let ring=0;ring<8;ring++){const radius=1.2*(1-ring/9),tube=new THREE.TorusGeometry(radius,.035,4,28);mesh(tube,toon(0x81958b),turret,[0,5.2+ring*.24,0]).rotation.x=Math.PI/2;}
      opening(turret,0,3.6,.91,{w:.42,h:.8,shutters:false});
      // Gabled dormer with its own miniature tiled roof.
      const dormer=group(home,[.5,p.h+.35,1]);masonry(dormer,1.25,1.1,1.1);roof(dormer,1.25,1.2,1.1,.55,{slate:false});opening(dormer,0,.15,.61,{w:.57,h:.72,shutters:false});
      line(home,[p.w/2-.1,3.1,p.d/2+.2],[p.w/2+1.05,3.1,p.d/2+.2],.08,palette.iron);
      const sign=group(home,[p.w/2+.75,2.6,p.d/2+.2]);sign.userData.dynamic=true;
      for(const xx of [-.32,.32])line(sign,[xx,.5,0],[xx,.22,0],.018,palette.iron);
      mesh(box,toon(0x718b7b),sign,[0,0,0],[1.05,.65,.09],true);
      mesh(new THREE.TorusGeometry(.16,.028,5,16),toon(0xe3cea0),sign,[0,0,.06]);
      s.updates.push((t,dt,w)=>sign.rotation.x=Math.sin(t*1.6)*w*.09);
    }
    if(p.kind==='bakery'){
      // Blue-striped retractable awning over a curved shop window.
      const awning=group(home,[.65,2.38,p.d/2+.12]);
      for(let i=0;i<9;i++){
        const xx=-1.1+(i+.5)*.25,g=mesh(box,toon(i%2?0xd7d2af:0x79938c),awning,[xx,-.1,.52],[.25,.07,1.12]);g.rotation.x=.19;
        mesh(new THREE.CylinderGeometry(.12,.12,.24,8,1,false,0,Math.PI),toon(i%2?0xd7d2af:0x79938c),awning,[xx,-.24,1.05]).rotation.z=Math.PI/2;
      }
      for(const xx of [-1.15,1.15])line(awning,[xx,0,0],[xx,-.27,1.05],.035,palette.iron);
      const counter=group(home,[.65,.65,p.d/2+.6]);timber(counter,[0,0,0],[2,.72,.63],0xa48b60);
      for(let k=0;k<9;k++)mesh(sphere,toon(pick([0xc5a46b,0xd7b77d,0xb38c59])),counter,[R(-.8,.8),.45,R(-.2,.2)],[.16,.085,.09]);
      // A round outdoor oven with a soot-dark mouth and stack of split logs.
      const oven=group(home,[-p.w/2-.8,0,-.25]);mesh(sphere,toon(0xb6b4a0),oven,[0,.7,0],[.95,.9,.83],true);opening(oven,0,.13,.72,{w:.55,h:.63,door:false,shutters:false});
      for(let j=0;j<12;j++){const log=mesh(new THREE.CylinderGeometry(.075,.09,.7,7),toon(0x8a7955),home,[-p.w/2-.8+(j%4)*.18,.1+Math.floor(j/4)*.17,p.d/2+.2]);log.rotation.x=Math.PI/2;}
    }
    if(p.kind==='merchant'){
      const bay=group(home,[.1,2.72,p.d/2+.3]);masonry(bay,1.65,1.4,.9);opening(bay,0,.12,.5,{w:.96,h:1.05,shutters:false});roof(bay,1.8,1.15,1.44,.48,{slate:true});
      const loft=group(home,[0,p.h+.35,.95]);masonry(loft,1.3,1.2,1);roof(loft,1.45,1.2,1.2,.7);opening(loft,0,.1,.56,{w:.61,h:.86,shutters:false});
    }
    if(p.kind==='garden'){
      const lean=group(home,[p.w/2+.7,0,-.2]);masonry(lean,1.5,1.8,2.5);const panel=mesh(box,toon(0x7e9286),lean,[0,2.02,0],[1.7,.12,2.85]);panel.rotation.z=-.17;
      for(let k=0;k<4;k++)flowerBox(home,-1.4+k*.7,-.02,p.d/2+.7,.55);
    }
    if(p.kind==='post'){
      const mail=group(home,[p.w/2+.45,.65,p.d/2+.3]);mesh(box,toon(0xb77059),mail,[0,0,0],[.48,.7,.36],true);timber(mail,[0,.1,.2],[.28,.04,.035],0x50584b);
    }
    if(p.kind==='rowhouse'||p.kind==='duplex'){
      const next=group(home,[-p.w*.42,0,-p.d*.32]);masonry(next,p.w*.66,p.h*.83,p.d*.78);roof(next,p.w*.66,p.d*.78,p.h*.83,p.d*.52,{slate:p.kind==='rowhouse'});
      const rear=group(next,[0,0,-p.d*.4],Math.PI);opening(rear,0,.18,0,{w:.66,h:1.55,door:true});
    }
    if(p.kind==='smith'){
      const shed=group(home,[0,0,p.d/2+.7]);
      for(const x of [-1.6,1.6])timber(shed,[x,1.2,.6],[.15,2.4,.15]);
      const canopy=mesh(box,toon(0x6b827b),shed,[0,2.5,.2],[3.8,.13,2.25]);canopy.rotation.x=.14;
      block(shed,[-.7,.4,.2],[1.3,.8,.85],0x8c8c7b);
      mesh(box,toon(0x393e3e),shed,[-.7,.82,.15],[.9,.1,.6]);
      mesh(sphere,luminous(0xff814b),shed,[-.7,.84,.2],[.28,.09,.16]);
      // Anvil, iron wheel stock and coal sacks make the workshop legible.
      mesh(box,toon(0x596262),shed,[.85,.67,.4],[.72,.3,.4]);mesh(box,toon(0x50595a),shed,[.85,.35,.4],[.25,.4,.27]);
      mesh(new THREE.ConeGeometry(.21,.52,4),toon(0x596262),shed,[1.35,.73,.4]).rotation.z=-Math.PI/2;
      for(let k=0;k<3;k++)mesh(new THREE.TorusGeometry(.36+k*.035,.04,5,18),toon(0x535e59),home,[-p.w/2-.18,.55,-.5+k*.16]).rotation.y=Math.PI/2;
      for(let k=0;k<5;k++)pebble(shed,[-1.25+k*.17,.11,.85],[.16,.16,.2],0x586051);
    }
    if(p.kind==='vintner')for(let i=0;i<3;i++){
      const barrel=group(home,[p.w/2+.38,.45,-.6+i*.65]);mesh(new THREE.CylinderGeometry(.29,.27,.83,12),toon(0x8c7551),barrel);
      for(const yy of [-.3,.3])mesh(new THREE.TorusGeometry(.29,.025,4,12),toon(0x56665f),barrel,[0,yy,0]).rotation.x=Math.PI/2;
    }
    if(p.kind==='artist'){
      const studio=group(home,[-.2,p.h*.43,p.d/2+.2]);
      timber(studio,[0,.1,0],[1.75,1.5,.24],0x6b847f);mesh(box,luminous(),studio,[0,.1,.14],[1.55,1.3,.04]);
      for(const xx of [-.48,0,.48])timber(studio,[xx,.1,.2],[.045,1.35,.05]);timber(studio,[0,.1,.2],[1.65,.045,.05]);
    }
    if(p.kind==='hall'){
      const arcade=group(home,[0,0,p.d/2+.28]);
      for(const xx of [-1.4,0,1.4]){const pier=group(arcade,[xx,0,.6]);masonry(pier,.28,2.2,.3,{coarse:true});}
      roof(arcade,p.w+.2,1.7,2.28,.45,{slate:true,type:'hip'});
    }
    if(p.kind==='florist')for(let i=0;i<4;i++)flowerBox(home,-1.1+i*.7,.1,p.d/2+.5,.55);
  }

  // A broad terrace belongs to the clock tower. Its corners are articulated
  // buttresses, while the bell chamber is actually open between four piers.
  const tower=group(s.root,[towerSite.x,land(towerSite.x,towerSite.z),towerSite.z]),tw=2.05;
  tower.scale.setScalar(towerSite.scale);
  masonry(tower,tw,6.3,tw,{coarse:true,clockOpening:true});
  for(const xx of [-1.14,1.14])for(const zz of [-1.14,1.14]){
    for(let j=0;j<16;j++)block(tower,[xx,.2+j*.34,zz],[j<7?.48:.36,.31,j<7?.48:.36],j%3?0xc5bea6:0xa7ac9c);
  }
  for(const yy of [1,4.35,6.25,7.85])block(tower,[0,yy,0],[2.38,.18,2.38],0xbdb8a1);
  for(const xx of [-.83,.83])for(const zz of [-.83,.83]){
    const pier=group(tower,[xx,6.3,zz]);masonry(pier,.39,1.55,.39,{coarse:true});
  }
  for(let side=0;side<4;side++){
    const face=group(tower,[0,0,0],side*Math.PI/2);
    for(let i=0;i<9;i++){const a=i/8*Math.PI;block(face,[Math.cos(a)*.67,7.08+Math.sin(a)*.6,1.0],[.24,.23,.32],0xcbbea2,[0,0,a-Math.PI/2]);}
  }
  const bellPivot=group(tower,[0,7.34,0]);bellPivot.userData.dynamic=true;
  const bellProfile=[[.07,0],[.18,-.02],[.21,-.15],[.24,-.35],[.37,-.56],[.43,-.6],[.43,-.65],[.34,-.68]].map(([r,y])=>new THREE.Vector2(r,y));
  mesh(new THREE.LatheGeometry(bellProfile,20),toon(0xaa9560),bellPivot,[0,0,0],[1,1,1],true);mesh(sphere,toon(0x746448),bellPivot,[0,-.69,0],[.06,.09,.06]);
  s.updates.push((t,dt,w)=>bellPivot.rotation.x=Math.sin(t*.7)*w*.055);
  const pyramid=new THREE.ConeGeometry(1.9,1.85,4);pyramid.rotateY(Math.PI/4);mesh(pyramid,toon(0x718880),tower,[0,8.9,0],[1,1,1],true);
  for(let k=0;k<7;k++){const radius=1.83*(1-k/8);const rim=mesh(new THREE.CylinderGeometry(radius,radius,.045,4),toon(k%2?0x84958a:0x667e79),tower,[0,8.05+k*.22,0]);rim.rotation.y=Math.PI/4;}
  mesh(new THREE.ConeGeometry(.16,1.1,8),toon(0x61736b),tower,[0,10.3,0]);
  line(tower,[0,10.5,0],[0,11.2,0],.035,palette.iron);line(tower,[-.55,10.95,0],[.55,10.95,0],.03,palette.iron);
  const vane=mesh(new THREE.ConeGeometry(.15,.35,3),toon(0xb1a36c),tower,[.53,10.95,0]);vane.rotation.z=-Math.PI/2;
  const clockHands=[];
  const clockCanvas=document.createElement('canvas');clockCanvas.width=clockCanvas.height=256;const cc=clockCanvas.getContext('2d');
  cc.fillStyle='#eee5c9';cc.fillRect(0,0,256,256);cc.strokeStyle='#6d735d';cc.lineWidth=3;cc.beginPath();cc.arc(128,128,116,0,TAU);cc.stroke();cc.font='24px Georgia';cc.textAlign='center';cc.textBaseline='middle';
  for(let i=1;i<=12;i++){const a=i*Math.PI/6;cc.fillStyle='#5b6554';cc.fillText(['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'][i%12],128+Math.sin(a)*88,128-Math.cos(a)*88);}
  for(let i=0;i<60;i++){const a=i*TAU/60;cc.beginPath();cc.moveTo(128+Math.sin(a)*104,128+Math.cos(a)*104);cc.lineTo(128+Math.sin(a)*(i%5?109:114),128+Math.cos(a)*(i%5?109:114));cc.stroke();}
  const clockTexture=new THREE.CanvasTexture(clockCanvas);clockTexture.colorSpace=THREE.SRGBColorSpace;
  const dialMaterial=new THREE.MeshToonMaterial({map:clockTexture,gradientMap:gradient,emissive:0xf4d49a,emissiveMap:clockTexture,emissiveIntensity:0});s.glow.push(dialMaterial);
  for(let side=0;side<4;side++){
    const face=group(tower,[0,5.28,0],side*Math.PI/2);
    mesh(new THREE.CircleGeometry(.75,40),dialMaterial,face,[0,0,1.26]);mesh(new THREE.TorusGeometry(.77,.055,6,40),toon(0x9b936b),face,[0,0,1.28]);
    const hour=group(face,[0,0,1.30]),minute=group(face,[0,0,1.315]);hour.userData.dynamic=minute.userData.dynamic=true;
    mesh(box,toon(0x4b594b),hour,[0,.19,0],[.065,.44,.025]);mesh(box,toon(0x4b594b),minute,[0,.28,0],[.04,.62,.025]);mesh(sphere,toon(0x9d8f60),face,[0,0,1.34],[.075,.075,.025]);clockHands.push({hour,minute});
    opening(face,0,-3.9,1.07,{w:.43,h:1.15,shutters:false});
  }
  s.setTime=hour=>{for(const hands of clockHands){hands.hour.rotation.z=-hour/12*TAU;hands.minute.rotation.z=-(hour%1)*TAU;}};
  lantern(tower,-1.1,1.8,1.08);

  // Organic trees: crooked limbs, separate leaf masses and thousands of small
  // outer leaves. Each species and seed has a distinct silhouette.
  const leafG=new THREE.SphereGeometry(1,5,3);leafG.scale(1,.32,.5);
  function tree(x,z,height,radius,species,index){
    const g=group(s.root,[x,land(x,z),z]);g.userData.dynamic=true;
    const trunkColor=species==='birch'?0xbac0a7:0x7d7958,lean=R(-.35,.35),trunkTop=height*.67;
    line(g,[0,0,0],[lean,trunkTop,0],radius*.15,trunkColor);
    const crown=group(g,[0,height*.35,0]);
    const colors=species==='olive'?[0x7d9276,0x95a17c,0xa4ae89]:species==='apple'?[0x6b8b51,0x88a15d,0x9cb36a]:species==='birch'?[0x91a65f,0xb2bd77,0xa0b16a]:[0x688251,0x82945b,0x9eab67];
    const clusters=[],leaves=[],phase=R(0,TAU);
    for(let i=0;i<18;i++){
      const a=i*2.39996,rr=radius*Math.sqrt((i+.5)/18)*R(.75,1.05),xx=Math.cos(a)*rr,zz=Math.sin(a)*rr,yy=height*.35+Math.sin(i*1.7)*height*.12;
      const br=[xx*.8,yy*.95-height*.35,zz*.8];line(g,[lean*.5,trunkTop*.55,0],[xx*.87,yy+height*.35,zz*.87],R(.045,.10),trunkColor);
      clusters.push({pos:[xx,yy,zz],scale:[R(.5,.85)*radius,R(.35,.62)*radius,R(.5,.8)*radius],color:pick(colors)});
      for(let j=0;j<115;j++){
        const a=R(0,TAU),u=R(-1,1),r=Math.sqrt(1-u*u),k=R(.85,1.16),c=clusters.at(-1),l=.07+R(0,.07);
        leaves.push({pos:[xx+Math.cos(a)*r*c.scale[0]*k,yy+u*c.scale[1]*k,zz+Math.sin(a)*r*c.scale[2]*k],scale:[l,l*.8,l*1.3],color:pick(colors),rot:[R(-1,1),R(0,TAU),R(-1,1)]});
      }
    }
    function instanced(g,records,geometry,material){const im=new THREE.InstancedMesh(geometry,material,records.length),d=new THREE.Object3D();records.forEach((r,i)=>{d.position.set(...r.pos);d.scale.set(...r.scale);d.rotation.set(...(r.rot||[0,0,0]));d.updateMatrix();im.setMatrixAt(i,d.matrix);im.setColorAt(i,new THREE.Color(r.color));});im.castShadow=im.receiveShadow=true;g.add(im);return im;}
    instanced(crown,clusters,new THREE.IcosahedronGeometry(1,2),toon(0xffffff));instanced(crown,leaves,leafG,toon(0xffffff,{side:THREE.DoubleSide}));
    if(species==='apple')for(let i=0;i<24;i++){const a=R(0,TAU);mesh(sphere,toon(i%3?0xb68b52:0xc79164),crown,[Math.cos(a)*radius*.85,height*.3+R(-.5,.5),Math.sin(a)*radius*.85],[.09,.1,.09]);}
    if(species==='birch')for(let i=0;i<12;i++)timber(g,[lean*i/12,height*.055+i*.22,.09],[.12,R(.02,.05),.02],0x737d68,[0,0,R(-.3,.3)]);
    s.updates.push((t,dt,w)=>{crown.rotation.z=Math.sin(t*1.05+phase)*w*.012;crown.rotation.x=Math.cos(t*.8+phase)*w*.007;});
  }
  const treeSites=[[-11,10.6,2.6,.73,'apple'],[10.1,10.9,2.9,.71,'olive'],[-11.1,-10.5,3.2,.85,'oak'],[11.3,-9.8,2.8,.8,'birch'],[-11.4,-1.4,3.1,.78,'olive'],[11.4,-3.1,2.9,.73,'oak'],[-6.4,6.8,2.15,.68,'apple'],[6.3,-.3,2.5,.72,'birch'],[-2.9,-2.6,2.75,.72,'olive']];
  treeSites.forEach(([x,z,h,r,kind],i)=>tree(x,z,h,r,kind,i));
  // Slender cypresses use overlapping tapered branches rather than a single cone.
  for(const [x,z,hh]of [[-11.6,3.1,3.2],[11.5,2.1,2.8],[2.2,-11,3.3],[-7.5,-6.3,2.7],[5.9,-6.2,2.8]]){
    const g=group(s.root,[x,land(x,z),z]);g.userData.dynamic=true;line(g,[0,0,0],[0,hh*.8,0],.13,0x7d7755);
      for(let k=0;k<18;k++){const a=k*2.4,y=.3+k/18*hh;mesh(ico,toon(pick([0x576f4e,0x687d50,0x7b8c58])),g,[Math.cos(a)*.1,y,Math.sin(a)*.1],[.28*(1-k/25),.48,.25*(1-k/25)]);}
    s.updates.push((t,dt,w)=>g.rotation.z=Math.sin(t*.9+x)*w*.009);
  }

  // A small fountain is the focus of the lower square.
  const fx=-.8,fz=4.8,fy=land(fx,fz),fountain=group(s.root,[fx,fy,fz]);fountain.scale.setScalar(.64);
  mesh(new THREE.CylinderGeometry(.95,1.08,.24,12),toon(0xb1b29b),fountain,[0,.12,0],[1,1,1],true);
  mesh(new THREE.TorusGeometry(.78,.16,6,20),toon(0xbdbca3),fountain,[0,.37,0]).rotation.x=Math.PI/2;
  const pool=mesh(new THREE.CircleGeometry(.75,32),new THREE.MeshPhongMaterial({color:0x8ba9a0,shininess:65}),fountain,[0,.32,0]);pool.rotation.x=-Math.PI/2;
  mesh(new THREE.CylinderGeometry(.15,.23,1.3,10),toon(0xa9af98),fountain,[0,.85,0]);mesh(new THREE.CylinderGeometry(.45,.24,.15,12),toon(0xc1bda4),fountain,[0,1.5,0]);
  const dropsG=new THREE.BufferGeometry(),dropPositions=new Float32Array(60*3);dropsG.setAttribute('position',new THREE.BufferAttribute(dropPositions,3));
  const drops=new THREE.Points(dropsG,new THREE.PointsMaterial({color:0xc4e2d3,size:.035,transparent:true,opacity:.75}));fountain.add(drops);
  s.updates.push(t=>{for(let i=0;i<60;i++){const k=(t*.55+i/60)%1,a=i*2.4;dropPositions[i*3]=Math.cos(a)*(.2+k*.37);dropPositions[i*3+1]=1.5-k*k*1.1;dropPositions[i*3+2]=Math.sin(a)*(.2+k*.37);}dropsG.attributes.position.needsUpdate=true;});
  // Low winding terrace walls leave deliberate openings at every lane.
  for(const zz of [-4.5,1.6,7.4])for(let x=-11.8;x<10;x+=.36){
    const z=zz+.19*Math.sin(x*.43);if(inRoad(x,z,.26)||occupied(x,z,.32))continue;
    for(let row=0;row<3;row++)block(s.root,[x,land(x,z)+.11+row*.18,z],[.34,.16,.24],pick(palette.stone),[0,-.08*Math.cos(x*.43),0]);
    block(s.root,[x,land(x,z)+.6,z],[.37,.09,.31],0xbcbba5);
  }
  for(const [ax,az,bx,bz]of [[-.85,8,-.6,6.7],[1.1,1.4,.65,-.7],[-.65,-4.3,.05,-6.1]]){
    const n=12;for(let i=0;i<n;i++){const k=(i+.5)/n,x=THREE.MathUtils.lerp(ax,bx,k),z=THREE.MathUtils.lerp(az,bz,k);block(s.root,[x,land(x,z)+.08,z],[1.25,.17,Math.hypot(bx-ax,bz-az)/n+.04],i%3?0xbab9a1:0xcac4ac,[0,Math.atan2(bx-ax,bz-az),0]);}
    for(const off of [-.8,.8])line(s.root,[ax+off,land(ax,az)+.5,az],[bx+off,land(bx,bz)+.5,bz],.045,0x778174);
  }
  // A little arched passage marks the final ascent to the clock terrace.
  const gate=group(s.root,[.4,land(.4,-7.1),-7.1]);
  for(const x of [-.94,.94]){const pier=group(gate,[x,0,0]);masonry(pier,.33,1.75,.46,{coarse:true});}
  for(let i=0;i<13;i++){const a=i/12*Math.PI;block(gate,[Math.cos(a)*.95,1.4+Math.sin(a)*.8,0],[.24,.26,.47],0xc9c0a8,[0,0,a-Math.PI/2]);}
  // Flowering borders and moss soften the interfaces between stone and grass.
  for(let i=0;i<850;i++){
    const x=R(-12,12),z=R(-12,12);if(inRoad(x,z,.12)||occupied(x,z,.23)||Math.abs(x-channelX(z))<.5)continue;
    const y=land(x,z),sz=R(.06,.16);pebble(s.root,[x,y+.06,z],[sz*1.6,sz*.6,sz],pick([0x829252,0x8b9d5c,0xa1ad65]));
    if(i%3===0)pebble(s.root,[x,y+.2,z],[.05,.04,.05],pick([0xe5d195,0xd9c1b7,0xeeebce,0xbd9d96]));
  }
  // Laundry, crates, watering cans, pots, benches and a vegetable garden.
  const a=vec(8.3,land(8.3,8)+1.35,8),b=vec(10.2,land(10.2,9.1)+1.35,9.1);
  for(const p of [a,b])line(s.root,[p.x,p.y-1.35,p.z],p.toArray(),.045,0x8e8362);
  line(s.root,a.toArray(),b.toArray(),.018,0x7c8069);
  for(let i=0;i<7;i++){
    const p=a.clone().lerp(b,(i+1)/8),cloth=group(s.root,p.toArray());cloth.scale.setScalar(.58);cloth.userData.dynamic=true;
    const shape=new THREE.Shape();shape.moveTo(-.25,0);shape.lineTo(.25,0);shape.lineTo(.27,-.65);shape.quadraticCurveTo(0,-.59,-.24,-.68);shape.closePath();
    mesh(new THREE.ShapeGeometry(shape),toon(pick([0xede7c9,0x9bafa7,0xc9a492,0xb9c0a1]),{side:THREE.DoubleSide}),cloth,[0,0,0]);
    s.updates.push((t,dt,w)=>{cloth.rotation.x=Math.sin(t*1.6+i*.5)*w*.3;cloth.rotation.z=Math.sin(t*.8+i)*w*.03;});
  }
  function pot(x,z,size=.35){const y=land(x,z);mesh(new THREE.CylinderGeometry(size*.8,size*.6,size*1.3,9),toon(0xad8461),s.root,[x,y+size*.65,z]);mesh(new THREE.TorusGeometry(size*.8,.04,5,12),toon(0xb8936e),s.root,[x,y+size*1.3,z]).rotation.x=Math.PI/2;for(let i=0;i<12;i++){const a=i*2.4;pebble(s.root,[x+Math.sin(a)*size*.5,y+size*1.6+R(0,.2),z+Math.cos(a)*size*.5],[.09,.2,.08],0x879a61);}}
  for(const [x,z,k]of [[-7,4.6,.22],[-3,3.3,.2],[3.1,3,.22],[8.9,6.1,.24],[-3.2,-1.1,.2],[6.1,-7,.21]])pot(x,z,k);
  for(const [x,z]of [[-2.15,4.7],[1.3,-9.7],[-6.7,-.7]]){
    const g=group(s.root,[x,land(x,z),z]);g.scale.setScalar(.62);for(const side of [-1,1]){timber(g,[side*.65,.3,0],[.1,.6,.46]);timber(g,[side*.65,.8,-.23],[.08,.8,.08]);}
    for(let k=0;k<3;k++)timber(g,[0,.6,-.16+k*.16],[1.65,.07,.13],0x99825b);for(let k=0;k<2;k++)timber(g,[0,.93+k*.16,-.25],[1.65,.1,.07],0x8a7856);
  }
  for(const [gx,gz]of [[8.8,10.9],[-10.5,8.2],[8.5,1.6]]){
    const garden=group(s.root,[gx,land(gx,gz)+.03,gz]);
    for(let j=0;j<3;j++){
      timber(garden,[0,.07,(j-1)*.45],[1.7,.16,.035],0x897959);mesh(box,toon(0x776b4d),garden,[0,.02,(j-1)*.45],[1.65,.04,.34]);
      for(let i=0;i<6;i++){const xx=(i-2.5)*.25,zz=(j-1)*.45;pebble(garden,[xx,.12,zz],[.1,.14,.12],pick([0x6e8d5a,0x8aa567,0x9cb375]));}
    }
    for(const side of [-1,1]){for(let k=0;k<9;k++)timber(garden,[-.9+k*.22,.25,side*.85],[.045,.5,.045],0x9a8d65);timber(garden,[0,.27,side*.85],[1.85,.045,.045],0x8c8161);}
  }
  // A glazed propagation house, built as a frame rather than an opaque box.
  const greenhouse=group(s.root,[-10.6,land(-10.6,10.8),10.8],.15),glass=new THREE.MeshPhongMaterial({color:0xb0d2c0,transparent:true,opacity:.35,shininess:80,depthWrite:false,side:THREE.DoubleSide});
  for(const x of [-.65,.65])for(const z of [-.55,.55])line(greenhouse,[x,0,z],[x,1,z],.035,0x637e71);
  for(const z of [-.55,0,.55]){line(greenhouse,[-.65,1,z],[0,1.45,z],.035,0x637e71);line(greenhouse,[0,1.45,z],[.65,1,z],.035,0x637e71);}
  for(const x of [-.65,0,.65])line(greenhouse,[x,x?1:1.45,-.58],[x,x?1:1.45,.58],.035,0x637e71);
  for(const sign of [-1,1]){mesh(box,glass,greenhouse,[sign*.65,.5,0],[.018,1,1.1]);const pane=mesh(box,glass,greenhouse,[sign*.325,1.225,0],[.79,.018,1.1]);pane.rotation.z=-sign*.606;}
  mesh(box,glass,greenhouse,[0,.5,.55],[1.3,1,.018]);
  for(let k=0;k<8;k++)pebble(greenhouse,[(k%4-.5)*.27-.27,.16,(Math.floor(k/4)-.5)*.55],[.13,.2,.13],0x7a9b62);

  // Small market stalls have produce, frames, cloth scallops and crates.
  function crate(parent,x,y,z,fruit=false){
    for(const side of [-1,1])for(let j=0;j<3;j++)timber(parent,[x+side*.27,y+.065+j*.08,z],[.035,.055,.44],0xa08b62);
    for(const side of [-1,1])for(let j=0;j<3;j++)timber(parent,[x,y+.065+j*.08,z+side*.22],[.56,.055,.035],0x9b835d);
    if(fruit)for(let i=0;i<9;i++)pebble(parent,[x+R(-.22,.22),y+.24,z+R(-.15,.15)],[.065,.065,.065],pick([0xc49d53,0xc28c60,0x98a161]));
  }
  for(const [x,z,angle,color]of [[1.5,6.5,-.2,0xb47e61],[2.4,4.4,-.5,0x7f9990],[-2.9,6.3,.2,0xb9a36a]]){
    const stall=group(s.root,[x,land(x,z),z],angle);
    for(const xx of [-.65,.65])for(const zz of [-.33,.33])timber(stall,[xx,.64,zz],[.045,1.28,.045]);
    timber(stall,[0,.6,0],[1.48,.12,.72],0xa48b63);
    const cloth=group(stall,[0,1.36,0]);cloth.userData.dynamic=true;
    for(let i=0;i<7;i++){const xx=-.72+(i+.5)*1.44/7;const strip=mesh(box,toon(i%2?0xded9b8:color),cloth,[xx,0,0],[1.44/7,.035,.98]);strip.rotation.x=.14;mesh(sphere,toon(i%2?0xded9b8:color),cloth,[xx,-.08,.48],[.103,.1,.025]);}
    crate(stall,-.36,.66,0,true);crate(stall,.3,.66,0,true);crate(stall,.87,0,-.12,true);
    s.updates.push((t,dt,w)=>cloth.rotation.z=Math.sin(t*1.4+x)*w*.013);
  }
  const notice=group(s.root,[-1.65,land(-1.65,-7.6),-7.6],-.25);
  for(const xx of [-.42,.42])timber(notice,[xx,.61,0],[.07,1.22,.07]);timber(notice,[0,.9,0],[1.02,.68,.09],0x816e50);
  for(let i=0;i<4;i++){const p=mesh(box,toon(i%2?0xd0c9a7:0xe1d5b0),notice,[-.32+i*.2,.9+R(-.1,.1),.055],[.16,.28,.015]);p.rotation.z=R(-.15,.15);}
  roof(notice,1.05,.45,1.28,.23,{slate:true});

  // Delivery cart outside the bakery, including spoked wheels and bread crates.
  const cart=group(s.root,[-7.15,land(-7.15,4.85),4.85],-.38);
  timber(cart,[0,.35,0],[.8,.1,1.05]);crate(cart,0,.4,.1,true);
  for(const x of [-.47,.47]){const wheel=group(cart,[x,.29,0],Math.PI/2);mesh(new THREE.TorusGeometry(.27,.035,5,18),toon(0x776947),wheel);for(let k=0;k<6;k++){const a=k*Math.PI/3;line(wheel,[0,0,0],[Math.sin(a)*.25,Math.cos(a)*.25,0],.018,0x8a7855);}}
  for(const x of [-.3,.3])line(cart,[x,.35,-.3],[x,.65,-1.2],.045,0x8e7853);

  // Stone-lined millrace descends the right-hand ravine to a washing court.
  const waterMat=new THREE.MeshToonMaterial({color:0x6a9d98,gradientMap:gradient,transparent:true,opacity:.87,side:THREE.DoubleSide}),waterPositions=[];
  for(let z=-11.9;z<12.4;z+=.24){
    const x=channelX(z),next=channelX(z+.24),y=land(x,z)+.055,ny=land(next,z+.24)+.055;
    waterPositions.push(x-.24,y,z,x+.24,y,z,next-.24,ny,z+.24,x+.24,y,z,next+.24,ny,z+.24,next-.24,ny,z+.24);
    for(const side of [-1,1])block(s.root,[x+side*.32,y+.06,z],[.14,.21,.25],pick(palette.stone));
    if(Math.abs(ny-y)>.075)block(s.root,[x,y+.04,z],[.49,.035,.06],0xb8d2c4);
  }
  const waterG=new THREE.BufferGeometry();waterG.setAttribute('position',new THREE.Float32BufferAttribute(waterPositions,3));waterG.computeVertexNormals();mesh(waterG,waterMat,s.root);
  const glints=[];for(let i=0;i<36;i++){const g=mesh(box,toon(0xc1ddd0),s.root,[0,0,0],[.035,.012,.12]);g.userData.dynamic=true;glints.push(g);}
  s.updates.push(t=>glints.forEach((g,i)=>{const z=((t*.6+i*.67)%24)-11.5,x=channelX(z)+Math.sin(i*5.1)*.16;g.position.set(x,land(x,z)+.08,z);}));
  const bx=channelX(7),bridge=group(s.root,[bx,land(bx,7)+.17,7]);
  for(let i=0;i<8;i++)block(bridge,[-.75+(i+.5)*.19,.08+.09*Math.sin(i/7*Math.PI),0],[.18,.14,.78],0xc4bda2);
  for(const side of [-1,1]){for(const x of [-.7,.7])block(bridge,[x,.35,side*.44],[.12,.5,.12],0xbcb59b);line(bridge,[-.7,.55,side*.44],[.7,.55,side*.44],.065,0xa9ae99);}
  cobbledLane([[9.3,7],[10,7],[11.7,7]],.65);
  const wash=group(s.root,[9.55,land(9.55,7.7),7.7],.16);
  mesh(box,toon(0x737e72),wash,[0,.18,0],[1.35,.32,.62]);mesh(box,waterMat,wash,[0,.35,0],[1.12,.015,.42]);
  for(const side of [-1,1])block(wash,[0,.4,side*.31],[1.48,.16,.18],0xb5b59e);
  for(const side of [-1,1])block(wash,[side*.68,.4,0],[.18,.16,.62],0xc3bda5);
  const board=mesh(box,toon(0x9b8e68),wash,[.22,.46,.38],[.45,.05,.45]);board.rotation.x=-.35;

  // A handful of walkers follow the actual contour lanes. They deliberately
  // remain tiny: everyday scale cues, not a competing gameplay layer.
  for(let i=0;i<5;i++){
    const resident=group(s.root);resident.userData.dynamic=true;
    const coat=pick([0xa06d57,0x6f8b84,0xa89764,0x7c8090,0x8d7764]);
    mesh(new THREE.CylinderGeometry(.1,.14,.29,7),toon(coat),resident,[0,.34,0]);mesh(sphere,toon(0xc9ae8c),resident,[0,.59,0],[.105,.12,.1]);
    mesh(new THREE.CylinderGeometry(.14,.14,.045,9),toon(i%2?0xa6956b:0x697968),resident,[0,.7,0]);
    const legs=[-1,1].map(side=>{const leg=group(resident,[side*.055,.19,0]);mesh(box,toon(0x515c58),leg,[0,-.08,0],[.065,.2,.065]);return leg;});
    const route=new THREE.CatmullRomCurve3(townLanes[i%townLanes.length].points.map(([x,z])=>vec(x,0,z)));
    s.updates.push(t=>{const phase=t*.012+i*.21,k=(Math.sin(phase)+1)/2,q=route.getPoint(k),dir=route.getTangent(k),side=i%2?.2:-.2;const x=q.x-dir.z*side,z=q.z+dir.x*side;resident.position.set(x,land(x,z)+.12,z);resident.rotation.y=Math.atan2(dir.x,dir.z)+(Math.cos(phase)<0?Math.PI:0);legs.forEach((leg,j)=>leg.rotation.x=Math.sin(t*5+i+j*Math.PI)*.36);});
  }
  const catSite=sites.find(p=>p.kind==='bakery'),catPoint=localPoint(catSite,.2,.65),catHeight=catSite.y+(catSite.h+catSite.d*.51*(1-.65/((catSite.d+.64)/2)))*catSite.scale+.13;
  const cat=group(s.root,[catPoint.x,catHeight,catPoint.z],catSite.angle);cat.userData.dynamic=true;
  mesh(sphere,toon(0x5a6259),cat,[0,0,0],[.22,.13,.12]);mesh(sphere,toon(0x5a6259),cat,[.19,.07,0],[.11,.11,.1]);
  for(const z of [-.055,.055])mesh(new THREE.ConeGeometry(.035,.1,4),toon(0x5a6259),cat,[.2,.18,z]);
  const tail=group(cat,[-.19,0,0]);mesh(new THREE.CapsuleGeometry(.028,.24,3,5),toon(0x5a6259),tail,[-.1,.08,0]).rotation.z=-.8;s.updates.push(t=>tail.rotation.y=Math.sin(t*1.4)*.3);
  // Street lamps are individual pools of light at night; no shadow-casting local lights.
  for(const [x,z]of [[-2,7.1],[2.4,1.8],[-1.8,-4.7],[2,-7.6]]){
    const y=land(x,z),g=group(s.root,[x,y,z]);g.scale.setScalar(.65);line(g,[0,0,0],[0,2.7,0],.07,palette.iron);lantern(g,0,2.13,0);kit.lamp(s,s.root,[x,y+1.6,z],3.6);
  }
  // Shared instanced geometry keeps the added craft detail affordable to render.
  for(const {g,mat,items}of pools.values()){
    const geometry=g.clone(),cavity=new Float32Array(items.length);items.forEach((r,i)=>cavity[i]=r.cavity);geometry.setAttribute('aCavity',new THREE.InstancedBufferAttribute(cavity,1));
    const im=new THREE.InstancedMesh(geometry,mat,items.length);items.forEach((r,i)=>{im.setMatrixAt(i,r.matrix);im.setColorAt(i,r.color);});im.castShadow=im.receiveShadow=true;im.computeBoundingSphere();s.root.add(im);
  }
  kit.batchStatic(s);
  s.root.userData.village={buildings:sites.map(p=>p.name),trees:treeSites.length+5,roofTypes:[...new Set(sites.map(p=>p.roof))],residents:5,stoneBlocks:pools.get('masonry').items.length,roofTiles:pools.get('tiles').items.length};
  return s;
}
