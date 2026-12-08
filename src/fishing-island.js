import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {celRamp,INK,OUTLINE_SCALE} from './art-direction.js';
import {createFishingNavigation} from './fishing-navigation.js';
import {fishingFacade,fishingStair} from './fishing-architecture.js';
import {sampleFishingWater,fishingWaterGLSL} from './water-motion.js';
import {createFishingSurf} from './shore-surf.js';
import {islandDistance,islandHeight,islandRawHeight,fishingHomes,fishingFixtures,fishingDocks,fishingMoorings,fishingBoatPose,homeLocal,siteDistance,fishingCargoLanding,fishingAccessContains} from './fishing-layout.js';

// A working fishing village: contour lanes, compact plaster homes, sheltered
// moorings and everyday objects, all using the collection's shared cel ramp.
export function createFishingIsland(kit){
  const s=kit.entry(),V=(...a)=>new THREE.Vector3(...a),TAU=Math.PI*2,h=islandHeight;
  let seed=92018;
  const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296),R=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
  const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b),clock={value:0},wind={value:.38};
  const mats=new Map(),lines=new Map(),cube=new THREE.BoxGeometry(1,1,1),ball=new THREE.SphereGeometry(1,10,7),ink=new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide});
  function mat(c,opts={}){const key=c+JSON.stringify(opts);if(!mats.has(key))mats.set(key,new THREE.MeshToonMaterial({color:c,gradientMap:celRamp,...opts}));return mats.get(key);}
  function group(parent,pos=[0,0,0],a=0,dynamic=false){const g=new THREE.Group();g.position.set(...pos);g.rotation.y=a;g.userData.dynamic=dynamic;parent.add(g);return g;}
  function draw(parent,geo,c,pos=[0,0,0],scale=[1,1,1],outline=false){const m=new THREE.Mesh(geo,typeof c==='number'?mat(c):c);m.position.set(...pos);m.scale.set(...scale);m.castShadow=m.receiveShadow=true;parent.add(m);if(outline){const shell=new THREE.Mesh(geo,ink);shell.scale.setScalar(OUTLINE_SCALE);m.add(shell);}return m;}
  const box=(p,pos,scale,c,outline=false)=>draw(p,cube,c,pos,scale,outline);
  const orb=(p,pos,scale,c,outline=false)=>draw(p,ball,c,pos,scale,outline);
  function rod(parent,a,b,width,c=0x8d7e69){const from=V(...a),to=V(...b),m=box(parent,from.clone().add(to).multiplyScalar(.5).toArray(),[width,from.distanceTo(to),width],c);m.quaternion.setFromUnitVectors(V(0,1,0),to.sub(from).normalize());return m;}
  function line(parent,points,c=0x59626b,opacity=.55){
    const key=c+':'+opacity;if(!lines.has(key))lines.set(key,new THREE.LineBasicMaterial({color:c,transparent:opacity<1,opacity}));
    const positions=[];for(let i=1;i<points.length;i++)positions.push(...points[i-1],...points[i]);
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    const m=new THREE.LineSegments(geo,lines.get(key));parent.add(m);return m;
  }
  function panel(parent,points,c){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));geo.computeVertexNormals();return draw(parent,geo,typeof c==='number'?mat(c,{side:THREE.DoubleSide}):c);}
  // Merge ink lines before fixed meshes are baked, otherwise removing their
  // original parents would also remove the hand-drawn marks attached to them.
  function bake(root){
    const parent=root.parent,position=root.position.clone(),rotation=root.quaternion.clone(),scale=root.scale.clone();
    root.removeFromParent();root.position.set(0,0,0);root.quaternion.identity();root.scale.setScalar(1);
    root.updateMatrixWorld(true);const buckets=new Map();
    root.traverse(o=>{
      if(!o.isLineSegments)return;for(let p=o;p&&p!==root;p=p.parent)if(p.userData.dynamic)return;
      if(!buckets.has(o.material))buckets.set(o.material,[]);buckets.get(o.material).push(o);
    });
    for(const [material,objects]of buckets){const geos=objects.map(o=>o.geometry.clone().applyMatrix4(o.matrixWorld));const g=mergeGeometries(geos,false);if(g)root.add(new THREE.LineSegments(g,material));objects.forEach(o=>o.removeFromParent());geos.forEach(g=>g.dispose());}
    kit.batchStatic({root});
    root.position.copy(position);root.quaternion.copy(rotation);root.scale.copy(scale);if(parent)parent.add(root);
  }
  const windowMat=mat(0x719596,{emissive:0xf3bc77,emissiveIntensity:0});s.glow.push(windowMat);
  kit.terrain(s,h,[0x859f75,0xb4bd88],[0x799585,0xb8b399,0xcac0a5,0x8a9d94],{segments:156,layersFollowRelief:true,cutawayShadow:false,paint:(x,y,z,c)=>{
    const d=islandDistance(x,z);if(d>-.85)c.set(0xb7b29b).lerp(new THREE.Color(0x8eaba4),smooth(0,1,d));
    else if(d> -1.5)c.lerp(new THREE.Color(0xc1b99c),.5);
  }});

  const seaGeo=new THREE.PlaneGeometry(25,25,120,120);seaGeo.rotateX(-Math.PI/2);
  const pos=seaGeo.attributes.position,colors=[],seaDeep=new THREE.Color(0x538f9c),seaShallow=new THREE.Color(0x95c5bb);
  for(let i=0;i<pos.count;i++){const d=Math.max(0,islandDistance(pos.getX(i),pos.getZ(i))),c=seaDeep.clone().lerp(seaShallow,1-smooth(.2,4,d));colors.push(c.r,c.g,c.b);}
  seaGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const seaMat=mat(0xffffff,{vertexColors:true,side:THREE.DoubleSide});
  seaMat.onBeforeCompile=sh=>{
    sh.uniforms.uIslandTime=clock;sh.uniforms.uIslandWind=wind;
    sh.vertexShader='uniform float uIslandTime;uniform float uIslandWind;varying vec2 vIslandXZ;\n'+fishingWaterGLSL+'\n'+sh.vertexShader;
    sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvIslandXZ=position.xz;transformed.y+=fishingWave(position.xz,uIslandTime,uIslandWind).x;');
    sh.vertexShader=sh.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nvec3 seaSample=fishingWave(position.xz,uIslandTime,uIslandWind);objectNormal=normalize(vec3(-seaSample.y,1.,-seaSample.z));');
    sh.fragmentShader='uniform float uIslandTime;varying vec2 vIslandXZ;\n'+sh.fragmentShader;
    sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat seaInk=sin(vIslandXZ.x*1.8+vIslandXZ.y*16.-uIslandTime*1.6);diffuseColor.rgb*=.97+.03*seaInk;');
  };
  const sea=draw(s.root,seaGeo,seaMat);sea.name='fishing-live-sea';sea.castShadow=false;sea.userData.dynamic=true;
  const seaHeight=(x,z,t,w)=>sampleFishingWater(x,z,t,w).height;
  // Solid, closed cutaway water faces, overlapping the seabed at the bottom.
  for(const edge of [t=>[-12.512+t*25.024,12.512],t=>[12.512,-12.512+t*25.024],t=>[-12.512+t*25.024,-12.512],t=>[-12.512,-12.512+t*25.024]]){
    const points=[];for(let i=0;i<120;i++){const a=edge(i/120),b=edge((i+1)/120);points.push([a[0],.01,a[1]],[b[0],.01,b[1]],[a[0],-1.13,a[1]],[b[0],.01,b[1]],[b[0],-1.13,b[1]],[a[0],-1.13,a[1]]);}
    const side=panel(s.root,points,0x61989e);side.castShadow=side.receiveShadow=false;side.userData.dynamic=true;
    s.updates.push((t,dt,w)=>{const p=side.geometry.attributes.position;for(let i=0;i<p.count;i++)if(i%6===0||i%6===1||i%6===3)p.setY(i,seaHeight(p.getX(i),p.getZ(i),t,w)+.005);p.needsUpdate=true;});
  }
  for(let i=0;i<160;i++){const x=R(-12.3,12.3),z=R(-12.3,12.3);if(islandDistance(x,z)<.25)continue;
    const l=line(s.root,[[x,.08,z],[x+R(.16,.55),.08,z+.025]],0xcde2d5,.22);l.userData.dynamic=true;s.updates.push((t,dt,w)=>{l.position.z=Math.sin(t*.7+i)*.06;l.position.y=seaHeight(x,z+l.position.z,t,w)-.045;});
  }
  // Layered, broken crests approach the real concave waterline; expanding
  // backwash and small impact droplets follow the very same ocean height.
  const surf=createFishingSurf(s.root,islandDistance,islandRawHeight);
  s.updates.push(surf.update);
  const baseLight=s.light?.bind(s);s.light=n=>{baseLight?.(n);surf.light(n);};

  const navigation=createFishingNavigation(),{paths}=navigation,pathGeo=paths.surface(h,{segments:190,offset:.035});
  draw(s.root,pathGeo.geometry,mat(0xd6c7a3,{side:THREE.DoubleSide})).castShadow=false;
  const pathEdges=new THREE.LineSegments(pathGeo.edges,new THREE.LineBasicMaterial({color:0x8a8e7c,transparent:true,opacity:.22}));s.root.add(pathEdges);
  kit.grass(s,h,(x,z)=>islandDistance(x,z)<-1.05&&!fishingAccessContains(x,z)&&!paths.contains(x,z,.09)&&![...fishingHomes,...fishingFixtures].some(p=>siteDistance(p,x,z,.1)<0),24000,0xa4b781,.25);

  function window(parent,x,y,z,w=.4,hh=.54,shutters=true){
    const g=group(parent,[x,y,z]);g.name='stone-window';g.userData.aperture={w,h:hh};
    // A shallow dark reveal, stone jambs and a recessed timber sash. Nothing
    // projects like a floating shelf; the sill is carried by both jambs.
    box(g,[0,0,.018],[w+.035,hh+.035,.03],0x536d72);
    box(g,[0,0,.04],[w-.025,hh-.025,.025],windowMat);
    for(const sign of [-1,1]){
      box(g,[sign*(w/2+.025),0,.035],[.055,hh+.13,.07],0xd4d8cc);
      box(g,[sign*(w/2-.015),0,.063],[.025,hh,.026],0xe1e5d6);
      box(g,[0,sign*(hh/2-.012),.063],[w,.025,.026],0xe1e5d6);
    }
    box(g,[0,hh/2+.04,.035],[w+.125,.075,.08],0xe7e7d9);
    box(g,[0,-hh/2-.04,.043],[w+.13,.07,.105],0xc6cdbf);
    box(g,[0,0,.064],[.022,hh,.026],0xdce2d4);
    box(g,[0,0,.065],[w,.022,.027],0xdce2d4);
    if(shutters)for(const sign of [-1,1]){box(g,[sign*(w/2+.12),0,.027],[.12,hh+.035,.045],0x799b91);for(let k=0;k<3;k++)line(g,[[sign*(w/2+.12)-.045,-hh*.25+k*hh*.25,.052],[sign*(w/2+.12)+.045,-hh*.25+k*hh*.25,.052]],0x526f73,.45);}
    return g;
  }
  function door(parent,p,z,glazed=false){
    const g=group(parent,[p.x,p.y,z]);g.name=glazed?'balcony-door':'stone-door';g.userData.aperture={w:p.w,h:p.h};
    box(g,[0,0,.018],[p.w+.035,p.h+.03,.03],0x536963);
    box(g,[0,0,.045],[p.w,p.h,.035],0x79938b);
    for(const sign of [-1,1])box(g,[sign*(p.w/2+.038),0,.03],[.075,p.h+.13,.085],0xd5dacb);
    box(g,[0,p.h/2+.04,.03],[p.w+.15,.08,.09],0xe3e5d6);
    box(g,[0,-p.h/2-.025,.043],[p.w+.16,.065,.125],0xb8c2b2);
    for(let k=1;k<4;k++)line(g,[[-p.w/2+k*p.w/4,-p.h/2+.045,.065],[-p.w/2+k*p.w/4,glazed?-.12:p.h/2-.045,.065]],0x536f6b,.45);
    if(glazed){box(g,[0,.15,.066],[p.w-.105,.34,.018],windowMat);box(g,[0,.15,.078],[.02,.34,.02],0xd6e0d2);}
    orb(g,[p.w*.32,-.025,.075],[.019,.019,.013],0xcdb784);return g;
  }
  function roof(parent,w,d,y,rise,c,kind=0){
    const ex=w/2+.18,ez=d/2+.19,rx=kind===2?-.22:kind===5?.16:0;
    // Roof ridge runs front-to-back; hipped roofs pull both ridge ends in.
    const fz=kind===3?d*.22:ez,bz=kind===3?-d*.22:-ez;
    const surfaces=[
      [[-ex,y,-ez],[-ex,y,ez],[rx,y+rise,bz],[rx,y+rise,fz]],
      [[ex,y,ez],[ex,y,-ez],[rx,y+rise,fz],[rx,y+rise,bz]]
    ];
    if(kind===3)surfaces.push([[-ex,y,ez],[ex,y,ez],[rx,y+rise,fz],[rx,y+rise,fz]],[[ex,y,-ez],[-ex,y,-ez],[rx,y+rise,bz],[rx,y+rise,bz]]);
    for(const [a,b,c0,d0]of surfaces){panel(parent,[a,b,c0,b,d0,c0],c);line(parent,[a,b,d0,c0,a],0x4d5761,.7);
      const normal=V(...b).sub(V(...a)).cross(V(...c0).sub(V(...a))).normalize();if(normal.y<0)normal.negate();
      const rows=Math.max(3,Math.ceil(V(...a).distanceTo(V(...c0))/.24)),cols=Math.max(2,Math.ceil(V(...a).distanceTo(V(...b))/.28));
      const point=(u,v)=>V(...a).lerp(V(...c0),v).lerp(V(...b).lerp(V(...d0),v),u).addScaledVector(normal,.019);
      for(let row=0;row<rows;row++)for(let col=-1;col<cols;col++){
        const u0=Math.max(0,(col+(row%2)*.5)/cols),u1=Math.min(1,(col+1+(row%2)*.5)/cols);if(u1-u0<.02)continue;
        const v0=row/rows+.005,v1=Math.min(1,(row+1.03)/rows),A=point(u0+.008,v0),B=point(u1-.008,v0),C=point(u0+.008,v1),D=point(u1-.008,v1);
        const color=new THREE.Color(c).lerp(new THREE.Color([0xa1aaa6,0x627378,0x899693][(row+col+7)%3]),.18);
        const m=panel(parent,[A.toArray(),B.toArray(),C.toArray(),B.toArray(),D.toArray(),C.toArray()],color.getHex());m.castShadow=false;
        // Stone slates have an exposed lower edge rather than painted lines.
        const belowA=A.clone().addScaledVector(normal,-.026),belowB=B.clone().addScaledVector(normal,-.026);
        panel(parent,[A.toArray(),belowA.toArray(),B.toArray(),B.toArray(),belowA.toArray(),belowB.toArray()],0x68787c).castShadow=false;
      }
    }
    if(kind!==3)for(const sign of [-1,1])panel(parent,[[-w/2,y,sign*d/2],[w/2,y,sign*d/2],[rx,y+rise,sign*d/2]],0xeceee5);
    line(parent,[[rx,y+rise+.02,bz],[rx,y+rise+.02,fz]],0x58616b,.7);
  }
  function planter(parent,x,z){box(parent,[x,.125,z],[.55,.25,.28],0xb48d70,true);for(let j=0;j<4;j++){orb(parent,[x-.2+j*.13,.4,z],[.13,.13,.12],0x7e9e7b);orb(parent,[x-.2+j*.13,.5,z],[.055,.055,.055],j%2?0xd9bc85:0xc18b84);}}
  const homes=[];
  // Eight shared, bevelled rubble-stone meshes: irregular outlines, a battered
  // shoulder and a slightly proud face catch light even through whitewash.
  const stoneGeos=Array.from({length:8},(_,k)=>{
    const rim=[[-.43,-.5],[.37,-.5],[.5,-.32],[.5,.34],[.34,.5],[-.37,.5],[-.5,.3],[-.5,-.31]];
    const outer=rim.map(([x,y],i)=>[x+(Math.sin(i*2.7+k)*.018),y+Math.cos(i*1.9+k)*.016,0]);
    const face=outer.map(([x,y],i)=>[x*.93,y*.87,.68+.12*Math.sin(i*2.3+k)]),pts=[];
    for(let i=0;i<8;i++){const j=(i+1)%8;pts.push(outer[i],outer[j],face[i],outer[j],face[j],face[i],face[i],face[j],[.015,-.012,.9]);}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pts.flat(),3));geo.computeVertexNormals();return geo;
  });
  function masonry(parent,width,height,openings,age){
    let bottom=.225,row=0;
    while(bottom<height+.215){
      const top=Math.min(height+.215,bottom+R(.225,.285));let x=-width/2-(row%2)*.18;
      while(x<width/2){const length=R(.29,.53),left=Math.max(-width/2+.008,x+.007),right=Math.min(width/2-.008,x+length-.007);
        if(right-left>.025){
          // Cut stones to each reveal instead of dropping an entire block and
          // leaving a large blank plaster patch around a small window.
          let pieces=[[left,right,bottom,top]];
          for(const [ox,oy,ow,oh]of openings){
            const L=ox-ow/2-.065,U=ox+ow/2+.065,B=oy-oh/2-.065,T=oy+oh/2+.065;
            pieces=pieces.flatMap(([l,r,b,t])=>{
              if(l>=U||r<=L||b>=T||t<=B)return [[l,r,b,t]];
              return [[l,Math.min(r,L),b,t],[Math.max(l,U),r,b,t],[Math.max(l,L),Math.min(r,U),b,Math.min(t,B)],[Math.max(l,L),Math.min(r,U),Math.max(b,T),t]].filter(([a,c,d,e])=>c-a>.035&&e-d>.035);
            });
          }
          const c=age>1&&row<2&&rnd()<.18?0xbcc5b7:pick([0xe8eadd,0xf0efe4,0xdce2d5,0xe5e8da,0xf3f0e5]);
          for(const [l,r,b,t]of pieces){const stone=draw(parent,stoneGeos[(row+Math.floor(x*17)+80)%8],c,[(l+r)/2,(t+b)/2,.002],[r-l,t-b-.012,R(.05,.085)]);stone.name='whitewashed-rubble-stone';}
        }
        x+=length;
      }
      bottom=top;row++;
    }
  }
  fishingHomes.forEach((p,i)=>{
    const g=group(s.root,[p.x,p.y+.025,p.z],p.a);g.name=`fishing-home-${i+1}`;homes.push(g);
    const wall=[0xcdd4c5,0xd1d6c8,0xcbd2c3,0xd4d8ca,0xcfd6c7][i%5],b=p.bounds,facade=fishingFacade(p);
    box(g,[(b[0]+b[1])/2,-.075,(b[2]+b[3])/2],[b[1]-b[0],.15,b[3]-b[2]],0xbac1b0);
    box(g,[0,.105,0],[p.w+.13,.27,p.d+.13],0xb0baad,true);
    box(g,[0,p.h/2+.22,0],[p.w,p.h,p.d],wall,true);
    const rise=p.kind===1?.56:p.kind===2?1.16:p.kind===5?.65:.72+(i%3)*.15;
    roof(g,p.w,p.d,p.h+.22,rise,p.roof,p.kind===3?3:p.kind===2?2:p.kind===5?5:0);
    const dx=facade.door.x,front=p.d/2+.045;
    door(g,facade.door,front);
    box(g,[dx,.065,front+.17],[.62,.13,.34],0xc6cbb9);
    box(g,[dx,.18,front+.075],[.56,.1,.22],0xd0d4c4);
    facade.windows.forEach(w=>window(g,w.x,w.y,front,w.w,w.h,w.shutters));
    const sideVisible=sign=>!(p.kind===1&&sign===1||p.kind===5&&sign===-1);
    for(const sign of [-1,1])if(sideVisible(sign)){const side=group(g,[sign*(p.w/2+.045),0,0],sign*Math.PI/2);window(side,0,1.02,0,.34,.45,i%3!==0);}
    const back=group(g,[0,0,-p.d/2-.045],Math.PI);window(back,.1,1.02,0,.32,.43,false);
    const frontStones=group(g,[0,0,p.d/2]);
    const opening=o=>[o.x,o.y,o.w,o.h],openings=[opening(facade.door),...facade.windows.map(opening)];
    if(facade.balcony)openings.push(opening(facade.balcony));
    masonry(frontStones,p.w,p.h,openings,p.age);
    for(const sign of [-1,1])masonry(group(g,[sign*p.w/2,0,0],sign*Math.PI/2),p.d,p.h,sideVisible(sign)?[[0,1.02,.34,.45]]:[],p.age);
    masonry(group(g,[0,0,-p.d/2],Math.PI),p.w,p.h,[[.1,1.02,.32,.43]],p.age);
    if(i%2===0){box(g,[-p.w*.24,p.h+.9,-p.d*.24],[.26,.85,.3],0xd6d5c3,true);box(g,[-p.w*.24,p.h+1.34,-p.d*.24],[.36,.1,.4],0x8f8b7a);}
    if(p.kind===1){const lean=group(g,[p.w/2-.08,0,-.25]);box(lean,[0,.48,0],[.64,.95,.9],wall);roof(lean,.64,.9,.96,.24,p.roof,3);masonry(group(lean,[0,0,.45]),.64,.73,[],p.age);masonry(group(lean,[.32,0,0],Math.PI/2),.9,.73,[],p.age);}
    if(p.kind===2){
      // A real aperture in the front gable, not a window box perched on slates.
      window(g,-.22,p.h+.22+.39,front,.24,.29,false);
    }
    if(p.kind===4){
      box(g,[0,1.55,front+.28],[1.2,.09,.65],0x9ba8a0);for(let k=0;k<6;k++)rod(g,[-.52+k*.21,1.6,front+.53],[-.52+k*.21,2,front+.53],.029,0x6a8583);rod(g,[-.62,2,front+.53],[.62,2,front+.53],.045,0x6a8583);
      for(const xx of [-.5,.5])rod(g,[xx,1.04,front],[xx,1.51,front+.52],.075,0x9da99f);
      door(g,facade.balcony,front,true);
    }
    if(p.kind===5){const annex=group(g,[-p.w/2+.05,0,-.2]);box(annex,[0,.58,0],[.62,.92,p.d*.72],wall);roof(annex,.62,p.d*.72,1.04,.24,p.roof,3);masonry(group(annex,[0,0,p.d*.36]),.62,.81,[],p.age);masonry(group(annex,[-.31,0,0],-Math.PI/2),p.d*.72,.81,[],p.age);}
    if(i%3===0)planter(g,p.w*.27,front+.11);
    if(i%4===1){box(g,[p.w*.31,.18,front+.27],[.3,.36,.3],0xa5a38b);orb(g,[p.w*.31,.43,front+.27],[.2,.21,.17],0x819c7b);}
    const lampX=dx;box(g,[lampX,1.43,front+.07],[.075,.105,.08],windowMat);box(g,[lampX,1.495,front+.07],[.12,.025,.12],0x626f70);
    if([1,7,12,17,20].includes(i))kit.lamp(s,g,[lampX,1.44,front+.3],2.8);
    if(i%4===0)kit.smoke(s,g,[-p.w*.24,p.h+1.4,-p.d*.24],3);
  });

  // Timber structures sit above the water. The access bridge begins in the
  // western shore, reaches the quay and opens onto a long mooring pier.
  const dockY=.77;
  function dock(x,z,w,d){const g=group(s.root,[x,dockY,z]);
    for(let i=0;i<Math.ceil(d/.19);i++)box(g,[0,0,-d/2+(i+.5)*d/Math.ceil(d/.19)],[w,.14,d/Math.ceil(d/.19)-.018],i%4?0xb4a184:0xc4b495);
    for(const xx of [-w*.43,w*.43])for(const zz of [-d*.43,0,d*.43]){rod(g,[xx,-1.6,zz],[xx,.31,zz],.13,0x7b8a7e);box(g,[xx,.3,zz],[.2,.075,.2],0xc1b599);}
    for(const xx of [-w*.38,w*.38])rod(g,[xx,-.18,-d/2],[xx,-.18,d/2],.13,0x8c8b74);
    return g;
  }
  fishingDocks.forEach(p=>dock(p.x,p.z,p.w,p.d));
  // Wide, horizontal treads rather than planks rotated along a steep ramp.
  // The full-depth stone core meets the relief and carries every step.
  const stair=group(s.root);stair.name='harbour-stone-stair';
  const st=fishingStair,stairTop=fishingCargoLanding.y+.045,run=(st.x1-st.x0)/st.steps,riser=(stairTop-st.bottom)/st.steps;
  const landing=fishingCargoLanding,landingBase=Math.min(.55,landing.y-.3);
  const upperLanding=box(stair,[landing.x,(landingBase+stairTop)/2,landing.z],[landing.w,stairTop-landingBase,landing.d],0xc2c9b7);
  upperLanding.name='harbour-cargo-landing';upperLanding.userData.clearance={width:landing.w,depth:landing.d};
  // Stone joints are sunk into the cap material language, with no posts or
  // storage boxes blocking the upper approach where a person carries crates.
  for(let k=1;k<4;k++)line(stair,[[landing.x-landing.w/2+k*landing.w/4,stairTop+.006,landing.z-landing.d/2+.06],[landing.x-landing.w/2+k*landing.w/4,stairTop+.006,landing.z+landing.d/2-.06]],0x9cae9f,.45);
  stair.userData.structure={width:st.width,tread:run,riser};
  for(let k=0;k<st.steps;k++){
    const x=st.x0+(k+.5)*run,top=stairTop-k*riser,bottom=Math.min(.55,h(x,st.z)-.14);
    const coreTop=top-.068;
    const core=box(stair,[x,(coreTop+bottom)/2,st.z],[run,coreTop-bottom,st.width-.045],0xb4bcab);core.name='stair-solid-core';
    const tread=box(stair,[x,top-.035,st.z],[run,.07,st.width],k%2?0xd1d2bf:0xc2c9b7);tread.name='stair-level-tread';
    for(const side of [-1,1]){const z=st.z+side*(st.width/2-.08);rod(stair,[x,top,z],[x,top+.5,z],.035,0x84948a);}
  }
  box(stair,[st.x1+.12,st.bottom-.04,st.z],[.28,.08,st.width],0xb6a68b).name='stair-lower-landing';
  for(const side of [-1,1])rod(stair,[st.x0-run*.2,stairTop+.5,st.z+side*(st.width/2-.08)],[st.x1,st.bottom+riser+.5,st.z+side*(st.width/2-.08)],.045,0x88998c);
  function basket(parent,x,y,z,fish=false){
    const g=group(parent,[x,y,z]);box(g,[0,.08,0],[.48,.16,.35],0xa18e73,true);for(const zz of [-.18,.18])for(let k=0;k<3;k++)box(g,[0,.1+k*.07,zz],[.5,.04,.035],0xb8a080);for(const xx of [-.25,.25])box(g,[xx,.18,0],[.035,.24,.36],0xb8a080);
    if(fish)for(let i=0;i<4;i++){const f=orb(g,[-.15+i*.1,.22,R(-.1,.1)],[.035,.025,.14],i%2?0xabc4bc:0x7f9eab);f.rotation.y=R(-.3,.3);}
    return g;
  }
  function coil(parent,x,y,z,r=.2){for(let i=0;i<4;i++){const m=draw(parent,new THREE.TorusGeometry(r-i*.034,.014,4,20),0xc9bb94,[x,y+i*.008,z]);m.rotation.x=Math.PI/2;}}
  function buoy(parent,x,y,z,c){orb(parent,[x,y,z],[.12,.17,.12],c);rod(parent,[x,y+.1,z],[x,y+.25,z],.025,0x77877a);}
  for(const [x,z]of [[.1,7.65],[2,7.65],[4.65,7.65],[-.45,5.15]]){basket(s.root,x,dockY+.08,z,true);coil(s.root,x+.45,dockY+.1,z-.15,.18);}
  for(const [x,z]of [[-.96,6],[2.1,8.28],[4.6,8.28],[5.4,7.06]]){
    const ring=draw(s.root,new THREE.TorusGeometry(.19,.055,6,18),0x53696d,[x,.46,z]);if(x<0)ring.rotation.y=Math.PI/2;
  }

  function net(site){
    const {x,z,a:angle}=site,width=site.w-.22;
    const g=group(s.root,[x,site.y+.075,z],angle);g.name='fishing-drying-net';
    // Closed retaining plinth and a paved cap physically support BOTH posts,
    // even where the sampled terrain triangles interpolate below the terrace.
    const floor=group(g);floor.name='drying-yard-solid-foundation';
    const samples=[];for(let ix=-1;ix<=1;ix++)for(let iz=-1;iz<=1;iz++){const q=homeLocal(site,ix*site.w/2,iz*site.d/2);samples.push(islandRawHeight(...q),h(...q));}
    const bottom=Math.min(...samples)-site.y-.2;
    box(floor,[0,bottom/2,0],[site.w-.02,-bottom,site.d-.02],0xaebba7);
    for(let i=0;i<Math.ceil(site.w/.3);i++)box(floor,[-site.w/2+(i+.5)*site.w/Math.ceil(site.w/.3),-.018,0],[site.w/Math.ceil(site.w/.3)-.01,.075,site.d],i%2?0xc8ceba:0xbcc6b1);
    for(const xx of [-width/2,width/2]){
      box(g,[xx,.025,0],[.15,.09,.18],0xa2b09e).name='net-post-footing';
      rod(g,[xx,-.025,0],[xx,1.65,0],.085,0x958b74).name='net-grounded-post';
      rod(g,[xx,.07,-.23],[xx,.5,0],.045,0x9a9078);
    }
    rod(g,[-width/2,1.62,0],[width/2,1.62,0],.055,0xa89c80);
    netCloth(g,width,x);
  }
  function netCloth(g,width,phase){
    const netRoot=group(g,[0,0,.02],0,true),positions=[],anchors=[];
    const point=(u,v)=>[u*width-width/2,1.53-v*1.24-.13*Math.sin(u*Math.PI),0];
    for(let i=0;i<=18;i++)for(let j=0;j<12;j++){const u=i/18,v=j/12;positions.push(...point(u,v),...point(u,(j+1)/12));anchors.push(v,(j+1)/12);}
    for(let j=0;j<=12;j++)for(let i=0;i<18;i++){const v=j/12;positions.push(...point(i/18,v),...point((i+1)/18,v));anchors.push(v,v);}
    const base=new Float32Array(positions),geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    const m=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0x647f77,transparent:true,opacity:.74}));netRoot.add(m);
    for(let i=0;i<7;i++)orb(g,[-width/2+i*width/6,1.57,.035],[.045,.045,.045],i%2?0xbbaa80:0xd8c7a0);
    s.updates.push((t,dt,w)=>{const p=geo.attributes.position;for(let i=0;i<p.count;i++){const f=anchors[i];p.setZ(i,base[i*3+2]+Math.sin(t*1.7+base[i*3]*2.6+f*2+phase)*w*.18*f);p.setY(i,base[i*3+1]+Math.sin(t*1.9+base[i*3]*2)*w*.035*f);}p.needsUpdate=true;});
  }
  fishingFixtures.filter(p=>p.kind==='net').forEach(net);
  // Repair shelter and a fish stall share a little working terrace.
  const shedSite=fishingFixtures.find(p=>p.kind==='shed'),shed=group(s.root,[shedSite.x,shedSite.y,shedSite.z],shedSite.a);shed.name='fishing-repair-shelter';
  for(const x of [-.65,.65])for(const z of [-.45,.45]){rod(shed,[x,-.12,z],[x,1.55,z],.075,0x99866b);box(shed,[x,0,z],[.15,.12,.15],0xadbba5);}
  // The second net is tied to the repair shelter's existing rear uprights,
  // staying inside its reserved yard rather than claiming another cliff edge.
  const repairNet=group(shed,[0,-.08,-.45]);repairNet.name='shelter-tied-net';netCloth(repairNet,1.3,2.1);
  const shedRoof=box(shed,[0,1.6,0],[1.6,.08,1.2],0x82918e,true);shedRoof.rotation.x=.035;
  box(shed,[0,.6,0],[1.1,.12,.65],0xb29d7c);basket(shed,-.34,.67,0,true);coil(shed,.3,.67,0,.21);
  const shop=homes[19],shopP=fishingHomes[19],front=shopP.d/2,stallX=.5;
  box(shop,[stallX,.48,front+.55],[.68,.7,.4],0x9d9479,true);
  const awning=group(shop,[stallX,1.56,front+.45],0,true);
  for(let j=0;j<4;j++){const a=box(awning,[-.3375+j*.225,0,0],[.225,.045,.86],j%2?0xe7ddbd:0x7a9f98);a.rotation.x=.1;}
  for(const xx of [stallX-.4,stallX+.4])rod(shop,[xx,0,front+.83],[xx,1.53,front+.83],.04,0x8d9b8e);
  s.updates.push((t,dt,w)=>awning.rotation.x=Math.sin(t*1.6)*w*.025);
  basket(shop,stallX,.84,front+.55,true);
  // A small enamel fish sign: recognisable silhouette without text textures.
  const sign=group(shop,[stallX,1.27,front+.91]);box(sign,[0,0,0],[.44,.26,.08],0xe7dfc6,true);orb(sign,[0,0,.052],[.14,.065,.015],0x688f96);panel(sign,[[-.1,0,.07],[-.2,.09,.07],[-.2,-.09,.07]],0x688f96);

  // Two laundry lines have pinned top edges and free lower hems.
  function laundry(x,z,a,width=2.0){const g=group(s.root,[x,h(x,z),z],a);for(const xx of [-width/2,width/2])rod(g,[xx,0,0],[xx,1.65,0],.055,0x9b8b72);line(g,[[-width/2,1.6,0],[0,1.51,0],[width/2,1.6,0]],0x8b8c7b,.7);
    for(let i=0;i<4;i++){const cloth=group(g,[-width*.34+i*width*.22,1.55,0],0,true);const geom=new THREE.PlaneGeometry(.31,.52,3,5);geom.translate(0,-.26,0);const base=geom.attributes.position.array.slice();const m=draw(cloth,geom,mat([0xe8d9bb,0xa0b7a1,0xca9a86,0x91abb4][i],{side:THREE.DoubleSide}));m.castShadow=false;box(cloth,[-.11,.01,0],[.035,.1,.05],0xb5a17c);box(cloth,[.11,.01,0],[.035,.1,.05],0xb5a17c);
      s.updates.push((t,dt,w)=>{const p=geom.attributes.position;for(let k=0;k<p.count;k++)p.setZ(k,Math.sin(t*2.1+i+base[k*3]*3)*w*(-base[k*3+1])*.35);p.needsUpdate=true;});
    }
  }
  fishingFixtures.filter(p=>p.kind==='laundry').forEach(p=>laundry(p.x,p.z,p.a,p.w-.1));

  function tree(x,z,size=1){const g=group(s.root,[x,h(x,z),z]);g.scale.setScalar(size);rod(g,[0,0,0],[.08,1.8,0],.16,0x858371);const crown=group(g,[0,1.8,0],0,true);
    for(let j=0;j<7;j++){const a=j*2.4;rod(g,[0,1,0],[Math.cos(a)*.5,1.9+Math.sin(a)*.2,Math.sin(a)*.5],.055,0x858371);const o=draw(crown,new THREE.IcosahedronGeometry(1,1),[0x759780,0x96af8a,0xadc096][j%3],[Math.cos(a)*.47,R(-.05,.4),Math.sin(a)*.4],[R(.54,.76),R(.43,.65),R(.54,.76)],j%3===0);o.rotation.y=a;}
    bake(crown);s.updates.push((t,dt,w)=>crown.rotation.z=Math.sin(t*.8+x)*w*.025);
  }
  // Tree crowns leave the dense roofs legible and shade the communal square.
  fishingFixtures.filter(p=>p.kind==='tree').forEach((p,i)=>tree(p.x,p.z,.48+(i%2)*.025));
  for(const {x,z,a}of fishingFixtures.filter(p=>p.kind==='bench')){const b=group(s.root,[x,h(x,z),z],a);box(b,[0,.4,0],[.85,.09,.34],0xa69779);for(const xx of [-.34,.34])rod(b,[xx,0,0],[xx,.41,0],.06,0x7e8a7c);box(b,[0,.68,-.16],[.85,.29,.055],0xb1a387);}
  // Terraced vegetable boxes and irregular low stone garden walls.
  for(const {x,z,a}of fishingFixtures.filter(p=>p.kind==='garden')){
    const g=group(s.root,[x,h(x,z),z],a);box(g,[0,.04,0],[1.05,.09,.78],0x928a70);for(const zz of [-.4,.4])box(g,[0,.13,zz],[1.12,.16,.045],0xb6aa8b);
    for(let i=0;i<12;i++){const xx=-.4+(i%4)*.26,zz=-.25+Math.floor(i/4)*.26;for(let j=0;j<3;j++){const leaf=orb(g,[xx+Math.cos(j*2.1)*.04,.23,zz+Math.sin(j*2.1)*.04],[.08,.11,.07],i%3?0x80a17c:0xabb57c);leaf.rotation.z=j*.6;}}
  }
  for(let i=0;i<100;i++){
    const x=R(-10,9),z=R(-10.8,7.7),d=islandDistance(x,z);if(d> .35||d<-.7)continue;
    const size=R(.12,.43);const rock=draw(s.root,new THREE.DodecahedronGeometry(1,0),i%3?0x8d9f91:0xb5b7a0,[x,h(x,z)+.03,z],[size,size*R(.35,.65),size*.74]);rock.rotation.set(R(-.3,.3),R(0,TAU),0);
  }
  // Shore lamps and bollards make the working waterfront read at night.
  for(const {x,z,y}of [...fishingFixtures.filter(p=>p.kind==='lamp'),...[[1.15,7.7],[5.6,7.7],[-.85,5.8]].map(([x,z])=>({x,z,y:dockY}))]){
    const g=group(s.root,[x,y,z]);rod(g,[0,0,0],[0,1.75,0],.065,0x6e827b);rod(g,[0,1.75,0],[.27,1.75,0],.055,0x6e827b);box(g,[.27,1.59,0],[.17,.25,.17],windowMat);box(g,[.27,1.75,0],[.27,.07,.27],0x6b807a);kit.lamp(s,g,[.27,1.5,0],3.5);
  }

  // Built hulls have a pointed bow, curved sheer and a narrow keel. Seven
  // moored / working boats vary in cabin, hull colour, gear and dimensions.
  function boat(index,size,c,cabin=true){
    const root=new THREE.Group(),hull=[],stations=[[-1.45,.02,.28],[-1.12,.4,.24],[-.35,.54,.22],[.55,.49,.27],[1.1,.28,.38],[1.45,0,.5]];
    for(let i=0;i<stations.length-1;i++){
      const [z,w,y]=stations[i],[nz,nw,ny]=stations[i+1];
      for(const sign of [-1,1])hull.push([sign*w,y,z],[sign*nw,ny,nz],[sign*w*.55,-.16,z],[sign*nw,ny,nz],[sign*nw*.55,-.16,nz],[sign*w*.55,-.16,z]);
      hull.push([-w*.55,-.16,z],[nw*.55,-.16,nz],[w*.55,-.16,z],[-w*.55,-.16,z],[-nw*.55,-.16,nz],[nw*.55,-.16,nz]);
      panel(root,[[-w,.18,z],[w,.18,z],[-nw,.18,nz],[w,.18,z],[nw,.18,nz],[-nw,.18,nz]],0xc2b392);
    }
    panel(root,hull,c);panel(root,[[-.4,.24,-1.12],[.4,.24,-1.12],[-.22,-.16,-1.12],[.4,.24,-1.12],[.22,-.16,-1.12],[-.22,-.16,-1.12]],c);
    for(const sign of [-1,1])line(root,stations.map(([z,w,y])=>[sign*w,y+.025,z]),0xead7ab,.95);
    if(cabin){box(root,[0,.53,-.45],[.73,.65,.75],0xe5e2cc,true);box(root,[0,.89,-.45],[.91,.09,.91],index%2?0x7f9e92:0xa77760,true);box(root,[0,.61,-.055],[.5,.27,.024],0x71999f);for(const xx of [-.38,.38])box(root,[xx,.63,-.4],[.025,.28,.45],0x7ea0a5);rod(root,[0,.88,-.42],[0,1.55,-.42],.035,0x8c8b78);rod(root,[-.3,1.4,-.42],[.3,1.4,-.42],.025,0x8c8b78);}
    else for(const zz of [-.65,.05,.65])box(root,[0,.28,zz],[.78,.07,.18],0xb6a07e);
    const deck=group(root,[0,.22,.65]);basket(deck,-.08,0,-.1,index%2===0);coil(deck,.04,.03,.35,.18);
    for(const xx of [-.53,.53]){const f=draw(root,new THREE.TorusGeometry(.115,.035,5,14),0x586f70,[xx,.15,.02]);f.rotation.y=Math.PI/2;}
    if(cabin){rod(root,[-.36,.4,.2],[-.36,1.5,.7],.035,0x8d9d8a);rod(root,[-.36,1.5,.7],[.38,1.5,.7],.035,0x8d9d8a);for(const xx of [-.3,.3])line(root,[[xx,1.5,.7],[xx,.48,.95]],0x9caa99,.7);}
    box(root,[0,.15,-1.27],[.21,.48,.2],0x71827d);bake(root);root.userData.dynamic=true;root.scale.setScalar(size);root.name=`fishing-boat-${index}`;s.root.add(root);return root;
  }
  fishingMoorings.forEach((p,i)=>{
    const b=boat(i,p.k,p.c,p.cabin);b.position.set(p.x,.12,p.z);b.rotation.y=p.a;
    const docked=i<5,anchor=V(docked?(i<3?p.x:p.x-.3):-8.1,docked?dockY+.12:.15,docked?(i<3?7.22:8.18):9.2);
    if(docked){rod(s.root,[anchor.x,dockY,anchor.z],[anchor.x,dockY+.22,anchor.z],.07,0x7d9188);box(s.root,[anchor.x,dockY+.22,anchor.z],[.19,.055,.1],0x7d9188);}
    const ropeGeo=new THREE.BufferGeometry().setFromPoints([anchor,anchor.clone(),V(p.x,.35,p.z)]),rope=new THREE.Line(ropeGeo,new THREE.LineBasicMaterial({color:0xa7a888}));s.root.add(rope);
    if(!docked)buoy(s.root,anchor.x,.02,anchor.z,0xc29c7a);
    s.updates.push((t,dt,w)=>{
      b.position.y=seaHeight(p.x,p.z,t,w)*.7+.015;b.rotation.z=Math.sin(t*.9+i)*(.01+w*.012);b.rotation.x=Math.sin(t*.7+i)*.013;b.rotation.y=p.a+Math.sin(t*.21+i)*.012;
      const bow=V(i<3?0:.48,.34,i<3?1.24:-.2).multiplyScalar(p.k).applyEuler(b.rotation).add(b.position),mid=anchor.clone().lerp(bow,.5);mid.y-=.1;const arr=ropeGeo.attributes.position;
      arr.setXYZ(0,anchor.x,anchor.y,anchor.z);arr.setXYZ(1,mid.x,mid.y,mid.z);arr.setXYZ(2,bow.x,bow.y,bow.z);arr.needsUpdate=true;
    });
  });
  const returning=boat(6,.87,0x9d8c70,true),wake=group(s.root,[0,.04,0],0,true);
  for(const sign of [-1,1])for(let i=0;i<3;i++)line(wake,[[sign*(.2+i*.18),0,-.6-i*.6],[sign*(.45+i*.25),0,-1.4-i*.6]],0xd6e6d8,.38-i*.07);
  s.updates.push((t,dt,w)=>{const p=fishingBoatPose(t);returning.position.set(p.x,seaHeight(p.x,p.z,t,w)*.7+.015,p.z);returning.rotation.set(Math.sin(t*.9)*.012,p.a,Math.sin(t)*.012);wake.position.set(p.x,seaHeight(p.x,p.z,t,w)+.025,p.z);wake.rotation.y=p.a;});

  function person(parent,pos,a,coat,seated=false){
    const g=group(parent,pos,a,true),scale=.65;g.scale.setScalar(scale);
    const body=box(g,[0,.72,0],[.31,.43,.22],coat,true);orb(g,[0,1.06,0],[.13,.15,.125],0xd8b895);draw(g,new THREE.CylinderGeometry(.16,.19,.1,10),0xc4b283,[0,1.19,0]);
    const legs=[];
    for(const sign of [-1,1]){const leg=group(g,[sign*.09,.56,0]);rod(leg,[0,0,0],[sign*.02,seated?-.06:-.5,seated?.25:0],.085,0x61777d);if(seated)rod(leg,[sign*.02,-.06,.25],[sign*.02,-.48,.25],.085,0x61777d);box(leg,[sign*.02,-.515,seated?.27:.07],[.13,.09,.23],0x596a71);legs.push(leg);}
    const arms=[];for(const sign of [-1,1]){const arm=group(g,[sign*.19,.85,0]);rod(arm,[0,0,0],[sign*.03,-.27,.1],.075,coat);orb(arm,[sign*.03,-.28,.1],[.05,.055,.05],0xd8b895);arms.push(arm);}
    return {root:g,arms,body,legs};
  }
  const repair=person(shed,[-.43,.02,.38],0,0x8b9d92,true);
  box(shed,[-.43,.31,.38],[.28,.06,.28],0x9e9e85);for(const xx of [-.52,-.34])for(const zz of [.29,.47])rod(shed,[xx,0,zz],[xx,.31,zz],.035,0x899180);
  const worker=person(s.root,[3.05,dockY+.08,7.75],-.6,0xb59072);
  const vendor=person(shop,[stallX,.02,front+.15],0,0x8eaba0);
  s.updates.push(t=>{repair.arms[0].rotation.x=Math.sin(t*1.8)*.17-.5;repair.arms[1].rotation.x=Math.sin(t*1.8+.7)*.17-.5;worker.arms[0].rotation.z=Math.sin(t*.9)*.12;vendor.root.rotation.y=Math.sin(t*.35)*.12;});
  // A strolling resident remains on the clear east-west contour lane.
  const walker=person(s.root,[0,0,0],0,0xb6977f),walkPoints=navigation.walkRoute.map(([x,z])=>V(x,0,z)),walkLengths=[0];
  for(let i=1;i<walkPoints.length;i++)walkLengths.push(walkLengths[i-1]+walkPoints[i].distanceTo(walkPoints[i-1]));
  const walkLength=walkLengths.at(-1);
  s.updates.push(t=>{const q=(t*.35)%(walkLength*2),distance=q<walkLength?q:walkLength*2-q,sign=q<walkLength?1:-1;let i=1;while(i<walkLengths.length-1&&walkLengths[i]<distance)i++;const A=walkPoints[i-1],B=walkPoints[i],p=A.clone().lerp(B,(distance-walkLengths[i-1])/(walkLengths[i]-walkLengths[i-1]||1)),d=B.clone().sub(A).multiplyScalar(sign);walker.root.position.set(p.x,h(p.x,p.z)+.035,p.z);walker.root.rotation.y=Math.atan2(d.x,d.z);walker.arms.forEach((a,i)=>a.rotation.x=Math.sin(t*4+i*Math.PI)*.3);walker.legs.forEach((a,i)=>a.rotation.x=Math.sin(t*4+i*Math.PI)*.2);});
  // Curled tails, pointed ears and an unhurried cat near the fish stall.
  const cat=group(shop,[-.63,.02,front+.48],.3,true);orb(cat,[0,.15,0],[.14,.14,.28],0xa59f86);orb(cat,[0,.34,.19],[.13,.13,.12],0xa59f86);for(const xx of [-.08,.08])draw(cat,new THREE.ConeGeometry(.06,.15,4),0x8c9585,[xx,.47,.2]);line(cat,[[0,.18,-.25],[.05,.34,-.4],[.12,.42,-.38],[.15,.36,-.33]],0x727f78,.9);
  s.updates.push(t=>cat.rotation.y=.3+Math.sin(t*.43)*.15);
  // Gull anatomy: narrow body, tapering articulated wings, head and beak.
  for(let i=0;i<4;i++){
    const g=group(s.root,[0,0,0],0,true);orb(g,[0,0,0],[.06,.065,.2],0xe9e8d7);orb(g,[0,.075,.18],[.06,.06,.07],0xf0ecdc);rod(g,[0,.07,.21],[0,.055,.33],.025,0xc5b383);
    const wings=[];for(const sign of [-1,1]){const wing=group(g);panel(wing,[[sign*.035,.02,.08],[sign*.34,.06,0],[sign*.62,-.01,-.18],[sign*.34,.06,0],[sign*.29,.025,-.15],[sign*.62,-.01,-.18]],0xe8e5d5);panel(wing,[[sign*.4,.035,-.05],[sign*.62,-.01,-.18],[sign*.49,-.01,-.19]],0x7b8e90);wings.push(wing);}
    g.traverse(o=>{if(o.isMesh)o.castShadow=false;});
    s.updates.push((t,dt,w)=>{const a=t*.13+i*1.7;g.position.set(2+Math.cos(a)*6.5,4.4+i*.35+Math.sin(t*.55+i)*.3,5.5+Math.sin(a)*3.1);g.rotation.y=Math.atan2(-Math.sin(a)*6.5,Math.cos(a)*3.1);wings.forEach((wing,j)=>wing.rotation.z=(j?1:-1)*Math.sin(t*2.4+i)*.13);});
  }
  s.updates.push((t,dt,w)=>{clock.value=t;wind.value=w;});
  bake(s.root);
  s.root.name='fishing-island';s.root.userData.details={homes:fishingHomes.length,boats:7,nets:fishingFixtures.filter(p=>p.kind==='net').length+1};
  return s;
}
