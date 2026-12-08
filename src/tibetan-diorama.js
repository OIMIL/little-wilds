import * as THREE from 'three';
import {celRamp,INK,OUTLINE_SCALE} from './art-direction.js';
import {createTrailNetwork} from './trail-network.js';
import {tibetanRemnantSnow,tibetanFlagRows,tibetanAlpineCover} from './tibetan-layout.js';
import {tibetanCrossingPoint,tibetanCrossingDistance,tibetanBridgeDeckY,tibetanRawHeight,tibetanRoadClip} from './tibetan-layout.js';
import {tibetanHeight as h,tibetanGroundTopology,tibetanMountainHeight,tibetanSnowCover,tibetanWeathering,tibetanRockSeams,tibetanCourtyard,tibetanPolygonDistance,tibetanBridge,tibetanHomes,tibetanShrine,tibetanHomeDistance,tibetanPlotDistance,tibetanLocal,tibetanStairs,tibetanStairPoint,tibetanStairDistance,tibetanRoutes,tibetanRiverX,tibetanWaterY,tibetanRiverWidth,tibetanWaterDistance,tibetanYakPastures} from './tibetan-layout.js';

// One inhabited mountain foot, not a display of isolated platforms: an open
// pasture leads across the river to a shared court, then up a low shrine ridge.
export async function createTibetanHamlet(kit){
  const s=kit.entry(),V=(...p)=>new THREE.Vector3(...p),TAU=Math.PI*2;
  let buildDeadline=performance.now()+12;
  async function yieldBuild(force=false){
    if(!force&&performance.now()<buildDeadline)return;
    if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
    else await new Promise(resolve=>setTimeout(resolve,0));
    buildDeadline=performance.now()+12;
  }
  let seed=311026;const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296),R=(a,b)=>a+(b-a)*random();
  const mats=new Map(),cube=new THREE.BoxGeometry(),sphere=new THREE.IcosahedronGeometry(1,2),rockGeo=new THREE.IcosahedronGeometry(1,1);
  const ink=new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide});
  function mat(color,options={}){const key=color+JSON.stringify(options);if(!mats.has(key))mats.set(key,new THREE.MeshToonMaterial({color,gradientMap:celRamp,...options}));return mats.get(key);}
  const snowSurfaceMaterial=new THREE.MeshToonMaterial({color:0xffffff,gradientMap:celRamp,vertexColors:true});
  snowSurfaceMaterial.userData.snowSurface=true;
  function group(parent,pos=[0,0,0],angle=0,dynamic=false){const g=new THREE.Group();g.position.set(...pos);g.rotation.y=angle;g.userData.dynamic=dynamic;parent.add(g);return g;}
  function draw(parent,geometry,color,pos=[0,0,0],scale=[1,1,1],outline=false){
    const mesh=new THREE.Mesh(geometry,typeof color==='number'?mat(color):color);mesh.position.set(...pos);mesh.scale.set(...scale);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
    if(outline){const shell=new THREE.Mesh(geometry,ink);shell.scale.setScalar(OUTLINE_SCALE);mesh.add(shell);}return mesh;
  }
  const box=(parent,pos,size,c,outline=false)=>draw(parent,cube,c,pos,size,outline);
  const orb=(parent,pos,size,c,outline=false)=>draw(parent,sphere,c,pos,size,outline);
  function beam(parent,a,b,width=.05,c=0x78685a){const A=V(...a),B=V(...b),mesh=box(parent,A.clone().add(B).multiplyScalar(.5).toArray(),[width,A.distanceTo(B),width],c);mesh.quaternion.setFromUnitVectors(V(0,1,0),B.sub(A).normalize());return mesh;}
  function line(parent,points,color=0x525c62,opacity=.7){const geometry=new THREE.BufferGeometry().setFromPoints(points.map(p=>V(...p))),mesh=new THREE.Line(geometry,new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity}));parent.add(mesh);return mesh;}
  function panel(parent,points,color){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));geo.computeVertexNormals();return draw(parent,geo,typeof color==='number'?mat(color,{side:THREE.DoubleSide}):color);}
  function groundNormal(x,z){return V(h(x-.15,z)-h(x+.15,z),.3,h(x,z-.15)-h(x,z+.15)).normalize();}
  function restOnSlope(mesh,x,z,twist=0){mesh.quaternion.setFromUnitVectors(V(0,1,0),groundNormal(x,z));mesh.rotateY(twist);return mesh;}
  function bakeLocal(root){
    const parent=root.parent,position=root.position.clone(),quaternion=root.quaternion.clone(),scale=root.scale.clone();
    root.removeFromParent();root.position.set(0,0,0);root.quaternion.identity();root.scale.setScalar(1);kit.batchStatic({root});
    root.position.copy(position);root.quaternion.copy(quaternion);root.scale.copy(scale);parent?.add(root);
  }

  const paths=createTrailNetwork(tibetanRoutes,{blend:.32,clip:tibetanRoadClip});
  const groundSnow=(x,z)=>{
    const cover=tibetanRemnantSnow(x,z);
    if(!cover)return 0;
    const fade=(distance,a,b)=>THREE.MathUtils.smoothstep(distance,a,b);
    // Melt away softly at a path/house/stream, rather than cutting a sharply
    // outlined hole in the snow at an arbitrary collision boundary.
    return cover*fade(paths.distance(x,z),.035,.52)*fade(tibetanWaterDistance(x,z),.15,.85)
      *fade(tibetanStairDistance(x,z),.035,.4)*fade(tibetanPolygonDistance(tibetanCourtyard.polygon,x,z),.03,.5)
      *Math.min(...[...tibetanHomes,tibetanShrine].map(p=>fade(tibetanPlotDistance(p,x,z),.03,.5)));
  };
  const alpineCover=(x,z,y=h(x,z),slope=0)=>tibetanAlpineCover(x,z,y,slope)*THREE.MathUtils.smoothstep(paths.distance(x,z),.025,.3);
  await buildRockLandscape();await yieldBuild(true);
  const trail=paths.surface(h,{segments:176,offset:.025});draw(s.root,trail.geometry,mat(0xad9d78,{side:THREE.DoubleSide})).castShadow=false;

  const windowMat=mat(0x253032,{emissive:0xb68a51,emissiveIntensity:0});s.glow.push(windowMat);
  const plaster=[0xfff1d6,0xf9ecd5,0xfff5df],red=0x842c43,burgundy=0x681d34,ochre=0x9d8050,teal=0x50665e,wood=0x504a3c;
  function snowyRoof(parent,y,w,d,index){
    // Snow and cream plaster live on one solid roof slab. No coplanar white
    // patches, extra outlines or raised sheets that can intersect the logs.
    const geometry=new THREE.BoxGeometry(w,.055,d,20,1,18),positions=geometry.attributes.position,colors=[],snowCoverages=[];
    const cream=new THREE.Color(plaster[index%plaster.length]),snow=new THREE.Color(0xffffff),color=new THREE.Color();
    for(let i=0;i<positions.count;i++){
      const u=positions.getX(i)/w,v=positions.getZ(i)/d;
      const drift=(cx,cz,rx,rz)=>{
        const warp=(tibetanWeathering(u*14+index*7,v*15-3)-.5)*.17;
        return 1-THREE.MathUtils.smoothstep(Math.hypot((u-cx+warp*.35)/rx,(v-cz-warp*.22)/rz),.4,1.35);
      };
      const cover=Math.max(drift(-.3,.24,.26,.18),drift(.29,.12,.22,.28))*THREE.MathUtils.smoothstep(positions.getY(i),-.027,.018);
      color.copy(cream).lerp(snow,cover);colors.push(color.r,color.g,color.b);snowCoverages.push(cover);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.setAttribute('snowCoverage',new THREE.Float32BufferAttribute(snowCoverages,1));
    const roof=draw(parent,geometry,snowSurfaceMaterial,[0,y,0]);roof.name='tibetan-cream-roof-with-melting-snow';return roof;
  }
  function taperedWall(w,hh,d){
    const geo=new THREE.BoxGeometry(w,hh,d),a=geo.attributes.position;
    for(let i=0;i<a.count;i++){const t=a.getY(i)/hh+.5,k=1-.07*t;a.setX(i,a.getX(i)*k);a.setZ(i,a.getZ(i)*k);}geo.computeVertexNormals();return geo;
  }
  function decoratedWindow(parent,x,y,w=.38,hh=.39,painted=false){
    const g=group(parent,[x,y,0]),outerW=w+.15,outerH=hh+.16;
    // Burgundy painted timber surrounds a genuinely dark glazed recess.
    panel(g,[[-outerW/2,-outerH/2,.025],[outerW/2,-outerH/2,.025],[-outerW*.44,outerH/2,.025],[-outerW*.44,outerH/2,.025],[outerW/2,-outerH/2,.025],[outerW*.44,outerH/2,.025]],burgundy);
    box(g,[0,0,.039],[w,hh,.018],windowMat);
    for(const dx of [-w/2,w/2])box(g,[dx,0,.057],[.024,hh+.025,.025],red);
    box(g,[0,hh/2,.057],[w+.04,.034,.055],red);
    box(g,[0,-hh/2-.035,.06],[w+.16,.055,.12],0x777668);
    box(g,[0,0,.058],[.018,hh,.024],0xa49a7b);
    if(painted){
      box(g,[0,hh/2+.083,.057],[w+.24,.055,.105],red);
      for(let k=0;k<6;k++)box(g,[-w*.48+k*w*.192,hh/2+.084,.113],[.033,.018,.009],k%2?ochre:teal);
      box(g,[0,hh/2+.124,.045],[w+.28,.025,.14],burgundy);
    }
  }
  function masonry(parent,a,b,height=.5){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),rows=Math.max(2,Math.ceil(height/.11)),angle=Math.atan2(b[0]-a[0],b[1]-a[1]);
    for(let row=0;row<rows;row++){
      const n=Math.max(1,Math.ceil(length/(row%2?.27:.33)));
      for(let i=0;i<n;i++){
      const t=(i+.5)/n,stone=box(parent,[THREE.MathUtils.lerp(a[0],b[0],t),height*(row+.5)/rows,THREE.MathUtils.lerp(a[1],b[1],t)],[.18+R(-.012,.012),height/rows-.012,length/n-.015],[0x7b7e71,0x929181,0x686f68,0xa09a85][(i+row)%4]);stone.rotation.y=angle+R(-.025,.025);
      }
    }
  }
  function entrance(parent,p){
    const height=Math.min(.86,p.h*.67),gate=group(parent,[p.door,height/2+.105,p.d/2*(1-.07*height*.5/p.h)+.026]);gate.rotation.x=-Math.atan(p.d*.035/p.h);
    box(gate,[0,0,0],[.57,height+.13,.06],burgundy);
    box(gate,[0,-.015,.035],[.41,height-.02,.025],red);
    for(const dx of [-.14,-.046,.046,.14])box(gate,[dx,-.015,.054],[.013,height-.05,.015],0xa24959);
    box(gate,[0,height/2+.095,.055],[.69,.075,.15],red);box(gate,[0,height/2+.14,.043],[.73,.024,.17],0x928268);
    for(let k=0;k<7;k++)box(gate,[-.26+k*.087,height/2+.095,.135],[.028,.026,.009],k%2?ochre:teal);
    orb(gate,[.12,-.03,.079],[.019,.025,.014],0xa99467);
    box(parent,[p.door,.055,p.d/2+.14],[.62,.1,.38],0x989583);return gate;
  }
  // Brushy limewash, hairline mortar and small exposed-stone patches are a
  // single facade texture. No coplanar decal planes that flicker on mobile.
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff2dc';ctx.fillRect(0,0,512,512);
  for(let i=0;i<1600;i++){
    ctx.fillStyle=i%3?'rgba(156,117,78,0.022)':'rgba(255,255,250,0.17)';
    ctx.fillRect(R(0,512),R(0,512),R(1,24),R(1,5));
  }
  for(let row=0;row<13;row++)for(let col=0;col<11;col++){
    const x=col*52-(row%2)*22,y=row*42+R(-3,3);
    ctx.strokeStyle='rgba(82,79,65,0.09)';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(x,y+39);ctx.lineTo(x+R(38,50),y+38);ctx.moveTo(x+3,y+4);ctx.lineTo(x+2,y+27);ctx.stroke();
    if(row>9&&random()>.4){ctx.fillStyle=['#a8a38e','#b8b09b','#9a9b8b'][col%3];ctx.fillRect(x+3,y+4,43,29);}
  }
  const plasterMap=new THREE.CanvasTexture(canvas);plasterMap.colorSpace=THREE.SRGBColorSpace;plasterMap.anisotropy=4;
  for(const [index,p]of tibetanHomes.entries()){
    await yieldBuild();
    const g=group(s.root,[p.x,p.y+.015,p.z],p.a);g.name='tibetan-'+p.id;g.userData.parcel=p;
    const footing=box(g,[0,-.035,0],[p.w+.06,.13,p.d+.06],0x858778);footing.name='tibetan-embedded-house-footing';
    // White multiplier preserves the exposed stones' exact texture colours;
    // the cream is painted into limewash only, not multiplied over the stones.
    draw(g,taperedWall(p.w,p.h,p.d),new THREE.MeshToonMaterial({color:0xffffff,gradientMap:celRamp,map:plasterMap}),[0,p.h/2+.08,0],[1,1,1],true).name='tibetan-weathered-limewash';
    const top=p.h+.08,roofW=p.w*.93,roofD=p.d*.93;
    box(g,[0,top-.1,0],[roofW+.08,.17,roofD+.08],red);
    box(g,[0,top+.01,0],[roofW+.21,.08,roofD+.21],burgundy);
    snowyRoof(g,top+.065,roofW-.08,roofD-.08,index);
    for(const side of [-1,1]){
      box(g,[0,top+.17,side*roofD/2],[roofW+.1,.24,.12],plaster[index%3]);
      box(g,[side*roofW/2,top+.17,0],[.12,.24,roofD],plaster[index%3]);
      box(g,[0,top+.31,side*roofD/2],[roofW+.15,.05,.16],plaster[index%3]);
      box(g,[side*roofW/2,top+.31,0],[.16,.05,roofD+.15],plaster[index%3]);
    }
    for(let k=0;k<11;k++)box(g,[-roofW*.45+k*roofW*.09,top-.035,roofD/2+.075],[.038,.055,.1],k%3?0xc3aa7d:burgundy);
    for(const side of [-1,1]){
      const levels=p.storeys===2?[p.h*.3,p.h*.77]:[p.h*.56];
      for(const yy of levels){
        const row=group(g,[0,yy,side*(p.d/2*(1-.07*(yy-.08)/p.h)+.012)],side<0?Math.PI:0);row.rotation.x=-Math.atan(p.d*.035/p.h);
        const xs=p.w<1.6?[.28]:[-p.w*.245,p.w*.245];
        for(const xx of xs){
          const ww=p.w<1.6?.25:.35,hh=p.storeys===2?.35:.32,doorTop=Math.min(.86,p.h*.67)+.25;
          if(side>0&&yy-(hh+.16)/2<doorTop&&Math.abs(xx-p.door)<.285+ww/2+.11)continue;
          decoratedWindow(row,xx,0,ww,hh,index<2&&yy>p.h*.5);
        }
      }
    }
    for(const side of [-1,1]){
      const yy=p.h*.65,wall=group(g,[side*(p.w/2*(1-.07*(yy-.08)/p.h)+.012),yy,0],side*Math.PI/2);wall.rotation.x=-Math.atan(p.w*.035/p.h);
      decoratedWindow(wall,index%2?.12:-.12,0,.28,.32,index===0);
    }
    entrance(g,p);
    // Quoins and exposed lower courses lie against the battered wall plane.
    for(const side of [-1,1])for(let row=0;row<Math.ceil(p.h/.16);row++){
      const yy=.17+row*.15,k=1-.07*(yy-.08)/p.h;
      box(g,[side*(p.w*k/2-.085),yy,p.d*k/2+.012],[row%2?.22:.15,.11,.045],[0xa6a18b,0xb6ae98,0x8b9081][row%3]);
    }
    if(index===0||index===1){
      const hatch=group(g,[roofW*.23,top+.08,-roofD*.19]);box(hatch,[0,.15,0],[.51,.3,.44],plaster[index%3]);snowyRoof(hatch,.32,.62,.54,index+1);
      box(hatch,[0,.15,.23],[.24,.2,.018],0x3d4036);
      for(let k=0;k<3;k++)box(hatch,[-.08+k*.08,.15,.245],[.018,.18,.018],red);
    }
    for(let k=0;k<5+index;k++){
      const bundle=draw(g,new THREE.CylinderGeometry(.035,.045,.38,5),k%2?wood:0x70614a,[-roofW*.32+(k%5)*.08,top+.12+Math.floor(k/5)*.065,-roofD*.28]);bundle.rotation.x=Math.PI/2;
    }
    if(p.role!=='rear')for(let k=0;k<2;k++)orb(g,[p.w/2-.18-k*.18,.13,p.d/2+.12],[.075,.12,.075],k?0x947251:0x72765f);
    if(index===0||index===3){
      const ladderX=p.w/2+.12,ladderZ=-p.d*.2;
      for(const side of [-1,1])beam(g,[ladderX+side*.09,.06,ladderZ+.32],[ladderX+side*.09,top+.27,ladderZ],.027,wood);
      for(let k=0;k<9;k++){const y=.18+k*(top+.02)/9;beam(g,[ladderX-.09,y,ladderZ+.32*(1-y/(top+.27))],[ladderX+.09,y,ladderZ+.32*(1-y/(top+.27))],.024,wood);}
    }
    if(p.role==='main'){
      const awning=box(g,[p.door,1.24,p.d/2+.24],[.86,.045,.46],red);awning.rotation.x=.12;
      for(const side of [-1,1])beam(g,[p.door+side*.35,.07,p.d/2+.43],[p.door+side*.35,1.19,p.d/2+.43],.035,wood);
    }
    kit.lamp(s,g,[p.door,.95,p.d/2+.25],.8,0xffcf88);
  }

  buildSharedCourt();await yieldBuild();

  for(const p of tibetanStairs){
    const stairs=group(s.root);stairs.name='tibetan-'+p.id;
    const length=Math.hypot(p.b[0]-p.a[0],p.b[1]-p.a[1]),count=Math.max(5,Math.ceil(Math.abs(p.y1-p.y0)/.135)),angle=Math.atan2(p.b[0]-p.a[0],p.b[1]-p.a[1]);
    for(let i=0;i<count;i++){
      const q=tibetanStairPoint(p,(i+.5)/count),surface=tibetanStairPoint(p,(i+1)/count).y,bottom=Math.min(h(q.x,q.z)-.18,surface-.2);
      const step=box(stairs,[q.x,(surface+bottom)/2,q.z],[p.w,surface-bottom,length/count+.018],i%2?0x979782:0xaba58e);step.rotation.y=angle;
    }
    const dx=Math.cos(angle)*p.w*.55,dz=-Math.sin(angle)*p.w*.55;
    for(const side of [-1,1]){
      for(let i=0;i<count;i++){
        const q=tibetanStairPoint(p,(i+.5)/count),x=q.x+side*dx,z=q.z+side*dz,bottom=Math.min(h(x,z)-.2,q.y-.27),top=q.y+.16;
        const stone=box(stairs,[x,(bottom+top)/2,z],[.17,top-bottom,length/count+.01],i%2?0x72786d:0x878a78);stone.rotation.y=angle;
      }
    }
    for(const t of [0,1]){
      const q=tibetanStairPoint(p,t),bottom=Math.min(h(q.x,q.z)-.12,q.y-.25),landing=box(stairs,[q.x,(q.y+bottom)/2,q.z],[p.w+.1,q.y-bottom,.32],0x9c9a84);landing.rotation.y=angle;
    }
  }

  // The following living details share the existing pause, wind and daylight.
  buildShrineAndFlags();await yieldBuild();buildRiverAndBridge();await yieldBuild();await buildPastureAndYaks();await yieldBuild();
  kit.batchStatic(s);s.root.name='tibetan-hamlet';
  s.root.userData.details={homes:tibetanHomes.length,yaks:tibetanYakPastures.length,courtyards:1,bridges:1,culverts:0,composition:'continuous alpine pasture / shared court / transverse river bridge',style:'hand-drawn cel / European graphic novel'};
  return s;

  function buildSharedCourt(){
    const p=tibetanCourtyard,court=group(s.root,[0,p.y+.018,0]);court.name='tibetan-single-shared-courtyard';
    const shape=new THREE.Shape();p.polygon.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
    const geo=new THREE.ShapeGeometry(shape);geo.rotateX(-Math.PI/2);
    draw(court,geo,0x9b9581).castShadow=false;
    // Incomplete shared enclosure: a broad front gate and two side passages
    // are kept open. There is no rectangular perimeter around each house.
    const walls=[
      [[1.35,2.3],[2.45,2.55]],[[3.55,2.55],[4.5,2.4]],[[4.5,2.4],[5.05,1.85]],
      [[5.05,1.85],[5.05,1.55]],[[5.05,.65],[5.05,-.15]],
      [[1.35,2.3],[.9,1.3]],[[.9,1.3],[.9,1.12]],[[.9,.45],[.9,.1]]
    ];
    for(const [a,b]of walls){
      masonry(court,a,b,.33);
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.ceil(length/.26),angle=Math.atan2(b[0]-a[0],b[1]-a[1]);
      for(let i=0;i<count;i++){
        const x=THREE.MathUtils.lerp(a[0],b[0],(i+.5)/count),z=THREE.MathUtils.lerp(a[1],b[1],(i+.5)/count);
        // Retaining stone is solid down to the shoulder below the paved edge.
        const bottom=Math.min(h(x+.38*Math.cos(angle),z-.38*Math.sin(angle)),h(x-.38*Math.cos(angle),z+.38*Math.sin(angle)))-p.y-.12;
        if(bottom<-.12){const stone=box(court,[x,bottom/2,z],[.19,-bottom,length/count+.01],i%2?0x777c70:0x878977);stone.rotation.y=angle;}
      }
    }
    box(court,[p.gate[0],.025,p.gate[1]],[1.08,.05,.32],0xaaa08a);
    // Interrupted paving stones and work objects leave the central route free.
    for(let i=0;i<62;i++){
      const x=R(1.1,4.88),z=R(-1.05,2.35);
      if(tibetanPolygonDistance(p.polygon,x,z)>-.12||tibetanHomes.some(home=>tibetanHomeDistance(home,x,z,.12)<0))continue;
      const stone=box(court,[x,.012,z],[R(.1,.25),.023,R(.09,.2)],[0xa39b84,0x8e8d7b,0xb0a58b][i%3]);stone.rotation.y=R(-.22,.22);
    }
    const bench=group(court,[4.55,.001,1.78],-.2);box(bench,[0,.17,0],[.6,.055,.21],wood);
    for(const x of [-.22,.22])box(bench,[x,.075,0],[.045,.15,.16],wood);
    for(let i=0;i<4;i++)draw(court,new THREE.CylinderGeometry(.038,.045,.42,5),i%2?wood:0x76664c,[1.23,.045+i*.045,.28]).rotation.z=Math.PI/2;
    const basket=group(court,[4.55,.001,.45]);draw(basket,new THREE.CylinderGeometry(.12,.09,.22,10),0x9c8661,[0,.11,0]);
    for(const y of [.07,.14,.21])draw(basket,new THREE.TorusGeometry(.1+y*.075,.008,4,10),0x6f644c,[0,y,0]).rotation.x=Math.PI/2;
  }

  async function buildRockLandscape(){
    // Locally detailed snow geometry and a coarser valley share one conforming
    // topology. Mobile keeps every authored crest but samples small fractures
    // less densely, without multiplying every new X by every new Z coordinate.
    const compact=typeof window!=='undefined'&&window.matchMedia('(pointer: coarse) and (max-width: 1024px)').matches;
    const topology=tibetanGroundTopology(compact),points=[],positions=[],normals=[],colors=[],snowCoverages=[],faceBins=new Map(),binStep=.6;
    await yieldBuild();
    const rock=new THREE.Color(0x555f63),lightRock=new THREE.Color(0x93918a),snow=new THREE.Color(0xffffff),earth=new THREE.Color(0xb6ab8d),dryEarth=new THREE.Color(0xc6b991),meadow=new THREE.Color(0x92966a),color=new THREE.Color(),rockTint=new THREE.Color(),bankTint=rock.clone().lerp(lightRock,.38);
    function surfaceColor(x,y,z,slope,summitSnow,remnant,sample){
      color.copy(earth).lerp(dryEarth,.18+.5*tibetanWeathering(x*.38-6,z*.4+7));
      color.multiplyScalar(.95+.08*tibetanWeathering(x*2.7,z*2.5));
      // Soil and plant cover share this one terrain surface: a restrained
      // olive/ochre mosaic, not a second flat green decal over rolling slopes.
      color.lerp(meadow,alpineCover(x,z,y,slope)*.55);
      rockTint.copy(rock).lerp(lightRock,.2+.35*tibetanWeathering(x*1.8,y*2.9+z*.4));
      color.lerp(rockTint,THREE.MathUtils.smoothstep(slope,.4,1.35)*.92);
      if(tibetanWaterDistance(x,z)<.7)color.lerp(bankTint,.65);
      // Soil gradually yields to bedrock; no rectangular mountain/flatland
      // colour boundary remains at the old end of the snow-massif mesh.
      const mountain=THREE.MathUtils.smoothstep(y,2,4.4)*(1-THREE.MathUtils.smoothstep(x,.2,3))*(1-THREE.MathUtils.smoothstep(z,-3.8,-.4));
      // Covered snow is white, not an even grey mixture of rock and snow.
      // Keep exposed rock and the broad melting margin, with real shadows.
      const snowWhite=THREE.MathUtils.smoothstep(summitSnow,.1,.63);
      rockTint.copy(rock).lerp(lightRock,.18+.34*tibetanWeathering(x*.8+3,z*.7)).lerp(snow,snowWhite);
      color.lerp(rockTint,mountain);
      color.lerp(snow,remnant*.98);
      sample.snowCoverage=1-(1-mountain*snowWhite)*(1-remnant*.98);
      return color;
    }
    for(const [x,z]of topology.vertices){
      if((points.length&127)===0)await yieldBuild();
      const point=V(x,h(x,z),z),nx=h(x-.055,z)-h(x+.055,z),nz=h(x,z-.055)-h(x,z+.055),slope=Math.hypot(nx,nz)/.11;
      const summitSnow=tibetanSnowCover(x,point.y,z,slope),remnant=groundSnow(x,z);
      point.reliefNormal=V(nx,.11,nz).normalize();point.snow=Math.max(summitSnow,remnant);
      point.reliefColor=surfaceColor(x,point.y,z,slope,summitSnow,remnant,point).clone();points.push(point);
    }
    const ab=V(),ac=V(),normal=V(),shadeNormal=V();
    function face(a,b,c){
      normal.copy(ab.subVectors(b,a).cross(ac.subVectors(c,a))).normalize();
      if(normal.y<0){const swap=b;b=c;c=swap;normal.negate();}
      const centre=a.clone().add(b).add(c).multiplyScalar(1/3),mountain=centre.x<2.2&&centre.z< -2&&tibetanMountainHeight(centre.x,centre.z)>centre.y-.15;
      const faceted=!mountain&&Math.abs(normal.y)<.65;
      const ravine=!mountain&&normal.y<.94&&tibetanWaterDistance(centre.x,centre.z)<2.4;
      for(const p of [a,b,c]){
        positions.push(...p);
        const weight=ravine ? .74*(1-p.snowCoverage*.8) : faceted ? 1 : mountain ? .68*(1-p.snow) : 0;
        normals.push(...shadeNormal.copy(p.reliefNormal).lerp(normal,weight).normalize());
        colors.push(p.reliefColor.r,p.reliefColor.g,p.reliefColor.b);
        snowCoverages.push(p.snowCoverage);
      }
      const data={a,b,c,den:(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)};
      for(let x=Math.floor(Math.min(a.x,b.x,c.x)/binStep);x<=Math.floor(Math.max(a.x,b.x,c.x)/binStep);x++)for(let z=Math.floor(Math.min(a.z,b.z,c.z)/binStep);z<=Math.floor(Math.max(a.z,b.z,c.z)/binStep);z++){
        const key=x+':'+z;if(!faceBins.has(key))faceBins.set(key,[]);faceBins.get(key).push(data);
      }
    }
    let faceIndex=0;
    for(const [a,b,c]of topology.faces){face(points[a],points[b],points[c]);if((++faceIndex&255)===0)await yieldBuild();}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setAttribute('snowCoverage',new THREE.Float32BufferAttribute(snowCoverages,1));
    const ground=draw(s.root,geo,snowSurfaceMaterial);ground.name='tibetan-connected-snow-massif-and-rock-shelves';
    // Project ink onto the rendered triangles, not merely the analytic height
    // field. This keeps fine seams attached even on steep broken rock faces.
    function meshY(x,z){
      const triangles=faceBins.get(Math.floor(x/binStep)+':'+Math.floor(z/binStep))||[];
      for(const {a,b,c,den}of triangles){
        const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/den,v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/den;
        if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001)return a.y*u+b.y*v+c.y*(1-u-v);
      }
      return h(x,z);
    }

    // Thin dark sedimentary section. Each band shares its exact boundary
    // with its neighbour; there are no overlaid cuboids or coplanar sides.
    const base=-1.45,sideColors=[0x414c50,0x66716e,0x4f5c5e,0x7a7f70,0x606b66];
    const edges=[
      points.filter(p=>p.z===12.5).sort((a,b)=>a.x-b.x),points.filter(p=>p.x===12.5).sort((a,b)=>b.z-a.z),
      points.filter(p=>p.z===-12.5).sort((a,b)=>b.x-a.x),points.filter(p=>p.x===-12.5).sort((a,b)=>a.z-b.z)
    ];
    const boundary=(x,z,level)=>{
      if(level===0)return base;if(level===5)return h(x,z);
      const roof=Math.min(.55,h(x,z)-.04),fraction=[0,.2,.4,.6,.8,1][level];
      return THREE.MathUtils.lerp(base,roof,fraction)+.045*Math.sin(x*.73+z*.61+level*.8)*Math.sin(fraction*Math.PI);
    };
    for(let edge=0;edge<4;edge++)for(let layer=0;layer<5;layer++){
      const vertices=[],seam=[];
      for(let i=0;i<edges[edge].length-1;i++){
        const {x,z}=edges[edge][i],{x:xx,z:zz}=edges[edge][i+1],a=[x,boundary(x,z,layer),z],b=[xx,boundary(xx,zz,layer),zz],c=[x,boundary(x,z,layer+1),z],d=[xx,boundary(xx,zz,layer+1),zz];
        vertices.push(a,b,c,c,b,d);seam.push([x,boundary(x,z,layer)+.004,z]);
      }
      const last=edges[edge][edges[edge].length-1];seam.push([last.x,boundary(last.x,last.z,layer)+.004,last.z]);
      const side=panel(s.root,vertices,sideColors[layer]);side.name='tibetan-slate-cutaway';side.castShadow=false;
      // Lines are displaced outward, never painted onto a coincident face.
      if(layer>0)line(s.root,seam.map(([x,y,z])=>[x+(edge===1?.012:edge===3?-.012:0),y,z+(edge===0?.012:edge===2?-.012:0)]),0x364448,.55);
    }
    box(s.root,[0,base-.045,0],[25,.09,25],0x3e4b50);

    // Unequal, branching aretes replace the seven horizontal snow stripes
    // and twenty-seven evenly spaced vertical fissures of the previous pass.
    for(const [index,seam]of tibetanRockSeams.entries()){
      let run=[];
      for(let k=0;k<seam.length-1;k++){
        const a=seam[k],b=seam[k+1],count=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.09);
        for(let i=0;i<=count;i++){
          const x=THREE.MathUtils.lerp(a[0],b[0],i/count),z=THREE.MathUtils.lerp(a[1],b[1],i/count),y=h(x,z);
          if(y>2.4&&tibetanMountainHeight(x,z)>y-.12)run.push([x,meshY(x,z)+.023,z]);
          else if(run.length){if(run.length>2)line(s.root,run,0x3c4b52,.2);run=[];}
        }
      }
      if(run.length>2)line(s.root,run,0x3c4b52,index<4 ? .26 : .16);
    }
  }

  function buildShrineAndFlags(){
    const p=tibetanShrine,g=group(s.root,[p.x,p.y+.025,p.z]);g.name='tibetan-hilltop-stupa';
    g.scale.setScalar(.72);
    for(let k=0;k<3;k++)box(g,[0,.1+k*.16,0],[1.95-k*.24,.18,1.85-k*.24],k%2?0xaaa998:0xc8c4af,true);
    const profile=[[.46,.36],[.48,.46],[.43,.62],[.33,.84],[.24,1.02],[.21,1.14]].map(a=>new THREE.Vector2(...a));
    draw(g,new THREE.LatheGeometry(profile,18),0xe3e2ce,[0,0,0],[1,1,1],true);
    box(g,[0,1.17,0],[.57,.15,.55],0xc4b58b);box(g,[0,1.3,0],[.48,.11,.46],red);
    for(let k=0;k<8;k++)draw(g,new THREE.CylinderGeometry(.17-k*.014,.18-k*.014,.075,12),0xb8a164,[0,1.4+k*.075,0]);
    draw(g,new THREE.ConeGeometry(.085,.3,10),0xceb77b,[0,2.12,0]);orb(g,[0,2.3,0],[.055,.065,.055],0xd5bc7d);
    for(let i=0;i<12;i++){
      const a=i*2.4,r=.75+(i%3)*.14;draw(g,rockGeo,i%2?0x889491:0x9ba39a,[Math.cos(a)*r,.11,Math.sin(a)*r],[.16,.13,.15]);
    }
    for(const [x,z]of [[8.05,-7.25],[5.3,-7.15],[4.0,-6.8]]){
      const pile=group(s.root,[x,h(x,z),z]);pile.name='tibetan-stone-cairn';
      for(let layer=0;layer<4;layer++)orb(pile,[Math.sin(layer*3)*.025,.08+layer*.1,Math.cos(layer)*.02],[.26-layer*.048,.075,.22-layer*.035],layer%2?0x697573:0x8c9487);
    }
    const stand=group(s.root,[1.35,tibetanCourtyard.y+.05,1.4],Math.PI/2);
    for(const x of [-.48,.48])beam(stand,[x,0,0],[x,.68,0],.065,wood);beam(stand,[-.52,.65,0],[.52,.65,0],.07,wood);
    box(stand,[0,.73,0],[1.16,.1,.37],red);
    for(let i=0;i<4;i++){
      const wheel=group(stand,[-.34+i*.225,.43,0],0,true);wheel.name='tibetan-prayer-wheel';
      draw(wheel,new THREE.CylinderGeometry(.082,.082,.24,12),0xb49a59);
      for(const y of [-.1,.1])draw(wheel,new THREE.TorusGeometry(.084,.008,4,12),0xd2ba75,[0,y,0]).rotation.x=Math.PI/2;
      beam(wheel,[0,-.17,0],[0,.18,0],.018,0x71664c);s.updates.push(t=>{wheel.rotation.y=t*.3+i;});
    }

    const colors=[0x526c7a,0xc6c0a8,0x905e4b,0x647c63,0xa88e54],buffers=colors.map(()=>({positions:[],meta:[],colors:[]}));
    const posts=new Set();
    for(const [rowIndex,row]of tibetanFlagRows.entries()){
      for(const end of [row.a,row.b]){
        const key=end.join(':');if(posts.has(key))continue;posts.add(key);
        // Roof poles start at the roof, not through the full white facade.
        const home=tibetanHomes.find(home=>tibetanHomeDistance(home,end[0],end[2])<0);
        const ground=home?home.y+home.h+.27:h(end[0],end[2]);beam(s.root,[end[0],ground-.04,end[2]],end,.035,0x776b53);
        orb(s.root,[end[0],end[1]+.055,end[2]],[.055,.065,.055],ochre);
        for(let k=0;k<5;k++)box(s.root,[end[0],end[1]-.18-k*.11,end[2]],[.065,.075,.065],colors[k]);
      }
      const A=V(...row.a),B=V(...row.b),length=A.distanceTo(B),n=Math.floor(length/.235);
      const rope=t=>A.clone().lerp(B,t).add(V(0,-Math.sin(t*Math.PI)*.13,0));
      line(s.root,Array.from({length:49},(_,i)=>rope(i/48).toArray()),0x665f4f,.9);
      const axis=B.clone().sub(A);axis.y=0;axis.normalize();const normal=V(-axis.z,0,axis.x);
      for(let i=0;i<n;i++){
        const buffer=buffers[(i+rowIndex)%5],width=Math.min(.17,length/n*.8),height=R(.17,.22),phase=i*.87+rowIndex*2;
        const vertex=(u,v)=>{
          const pos=rope((i+.5)/n+(u-.5)*width/length);pos.y-=v*height;
          buffer.positions.push(...pos);buffer.meta.push(v,phase,normal.x,normal.z);
          const c=new THREE.Color(colors[(i+rowIndex)%5]);if(u>.32&&u<.68&&v>.2&&v<.8)c.lerp(new THREE.Color(0xc7bd95),.35);buffer.colors.push(c.r,c.g,c.b);
        };
        for(let y=0;y<5;y++)for(let x=0;x<3;x++){
          const u=x/3,v=y/5,uu=(x+1)/3,vv=(y+1)/5;
          vertex(u,v);vertex(u,vv);vertex(uu,v);vertex(uu,v);vertex(u,vv);vertex(uu,vv);
        }
      }
    }
    for(const [index,b]of buffers.entries()){
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(b.positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(b.colors,3));geo.computeVertexNormals();
      const flags=draw(s.root,geo,mat(0xffffff,{vertexColors:true,side:THREE.DoubleSide}));flags.name='tibetan-wind-flags-'+index;flags.userData.dynamic=true;flags.castShadow=false;
      const rest=Float32Array.from(b.positions),positions=geo.attributes.position;
      s.updates.push((t,dt,w)=>{
        for(let i=0;i<positions.count;i++){
          const v=b.meta[i*4],phase=b.meta[i*4+1],flutter=(Math.sin(t*2.2+phase+v*4.4)*.075+Math.sin(t*3.3-phase+v*7)*.027)*w*v*v;
          positions.setXYZ(i,rest[i*3]+b.meta[i*4+2]*flutter,rest[i*3+1]+Math.sin(t*2+phase+v*3)*w*v*.021,rest[i*3+2]+b.meta[i*4+3]*flutter);
        }
        positions.needsUpdate=true;geo.computeVertexNormals();
      });
    }
  }

  function buildRiverAndBridge(){
    const positions=[],segments=200;
    for(let i=0;i<segments;i++){
      const z=-12.5+i*25/segments,zz=z+25/segments,x=tibetanRiverX(z),xx=tibetanRiverX(zz),w=tibetanRiverWidth(z),ww=tibetanRiverWidth(zz);
      positions.push([x-w,tibetanWaterY(z),z],[xx-ww,tibetanWaterY(zz),zz],[x+w,tibetanWaterY(z),z],[x+w,tibetanWaterY(z),z],[xx-ww,tibetanWaterY(zz),zz],[xx+ww,tibetanWaterY(zz),zz]);
    }
    const water=panel(s.root,positions,0x73b6b3);water.name='tibetan-meltwater-stream';water.userData.dynamic=true;water.castShadow=false;
    const a=water.geometry.attributes.position;
    s.updates.push(t=>{for(let i=0;i<a.count;i++)a.setY(i,tibetanWaterY(a.getZ(i))+Math.sin(t*1.8+a.getZ(i)*3+a.getX(i))*.009);a.needsUpdate=true;water.geometry.computeVertexNormals();});
    for(const z of [-12.5,12.5]){
      const x=tibetanRiverX(z),w=tibetanRiverWidth(z),y=tibetanWaterY(z),bed=y-.23;
      panel(s.root,[[x-w,y,z],[x+w,y,z],[x-w,bed,z],[x+w,y,z],[x+w,bed,z],[x-w,bed,z]],0x71989e).castShadow=false;
    }
    const currentPositions=new Float32Array(48*6),geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(currentPositions,3));
    const strokes=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xd7e8dc,transparent:true,opacity:.63}));strokes.userData.dynamic=true;strokes.name='tibetan-stream-current';s.root.add(strokes);
    s.updates.push(t=>{
      for(let i=0;i<48;i++){
        const z=((t*.72+i*1.317)%24.6)-12.3,zz=Math.min(12.49,z+.14+(i%3)*.035),offset=Math.sin(i*2.7)*Math.min(tibetanRiverWidth(z),tibetanRiverWidth(zz))*.7;
        geo.attributes.position.setXYZ(i*2,tibetanRiverX(z)+offset,tibetanWaterY(z)+.022,z);
        geo.attributes.position.setXYZ(i*2+1,tibetanRiverX(zz)+offset,tibetanWaterY(zz)+.022,zz);
      }
      geo.attributes.position.needsUpdate=true;
    });
    for(let i=0;i<54;i++){
      const centre=[-8.2,-3.2,1.6,9.5][i%4],z=THREE.MathUtils.clamp(centre+R(-1.8,1.8),-11.9,11.9),x=tibetanRiverX(z)+(i%2?1:-1)*R(.48,.92),size=R(.065,.23);
      if(paths.contains(x,z,.18)||tibetanHomes.some(p=>tibetanPlotDistance(p,x,z,.15)<0)||tibetanCrossingDistance(tibetanBridge,x,z)<.35)continue;
      const rock=draw(s.root,rockGeo,i%3?0x778780:0xa0a38e,[x,h(x,z)-.03,z],[size*1.3,size*.7,size],i%6===0);restOnSlope(rock,x,z,R(0,TAU));
    }
    const {z:bz,x:bx,half,width,a:angle}=tibetanBridge;
    const bridge=group(s.root,[bx,0,bz],angle);bridge.name='tibetan-supported-stream-bridge';
    const deck=x=>tibetanBridgeDeckY+.025*Math.cos(x/half*Math.PI/2);
    for(let i=0;i<19;i++){
      const x=-half+(i+.5)*2*half/19,plank=box(bridge,[x,deck(x)-.04,0],[2*half/19-.008,.08,width],i%3?0x9b8c6c:0x817559);
      plank.rotation.z=Math.atan2(deck(x+.025)-deck(x-.025),.05);
      if(i%4===0)for(const side of [-1,1])orb(bridge,[x,deck(x)+.004,side*width*.37],[.009,.005,.009],0x55594e);
    }
    for(const side of [-1,1]){
      beam(bridge,[-half,deck(-half)-.12,side*.3],[half,deck(half)-.12,side*.3],.13,0x756d58);
      beam(bridge,[-half,deck(-half)+.36,side*(width/2+.01)],[half,deck(half)+.36,side*(width/2+.01)],.04,0x736b52);
      for(const x of [-half,-.4,.4,half]){
        const foot=tibetanCrossingPoint(tibetanBridge,x,side*.3);
        beam(bridge,[x,h(foot.x,foot.z)-.16,side*.3],[x,deck(x)+.39,side*(width/2+.01)],.055,0x766e55);
      }
    }
    for(const x of [-half+.12,half-.12]){
      const p=tibetanCrossingPoint(tibetanBridge,x,-.45),q=tibetanCrossingPoint(tibetanBridge,x,.45);
      const top=deck(x)-.08,bottom=Math.min(tibetanRawHeight(p.x,p.z),tibetanRawHeight(q.x,q.z),top)-.2;
      box(bridge,[x,(top+bottom)/2,0],[.34,top-bottom,.82],0x818777);
    }
    // Broken white ripples around the channel stones, moving with the water.
    const foamGeo=new THREE.BufferGeometry(),foamPositions=new Float32Array(36*6);foamGeo.setAttribute('position',new THREE.BufferAttribute(foamPositions,3));
    const foam=new THREE.LineSegments(foamGeo,new THREE.LineBasicMaterial({color:0xe3e9da,transparent:true,opacity:.7}));foam.userData.dynamic=true;foam.name='tibetan-rock-riffle-foam';s.root.add(foam);
    s.updates.push(t=>{
      for(let i=0;i<36;i++){
        const z=-11.8+i*.67+Math.sin(t*.8+i)*.055,x=tibetanRiverX(z),width=tibetanRiverWidth(z),side=i%2?1:-1,y=tibetanWaterY(z)+.026;
        foamGeo.attributes.position.setXYZ(i*2,x+side*width*.62,y,z);foamGeo.attributes.position.setXYZ(i*2+1,x+side*width*.86,y+.003,z+.08+.025*Math.sin(t+i));
      }
      foamGeo.attributes.position.needsUpdate=true;
    });
  }

  async function buildPastureAndYaks(){
    // Low alpine vegetation reaches pasture, village shoulders and opposite
    // bank. Cover varies continuously with snow, exposure and terrain slope.
    const grazingObstacles=[],herd=[];
    const clear=(x,z,pad=.18)=>tibetanPolygonDistance(tibetanCourtyard.polygon,x,z)>.22&&tibetanWaterDistance(x,z)>.7&&!paths.contains(x,z,pad)&&tibetanStairDistance(x,z)>.25&&[...tibetanHomes,tibetanShrine].every(p=>tibetanPlotDistance(p,x,z,.18)>0)&&tibetanYakPastures.every(([a,b,scale])=>Math.hypot(x-a,z-b)>.36+scale*.7);
    const leaves=[0x717b4f,0x87925d,0xa19764,0x63754f];
    function scrub(x,z,size,index){
      const g=group(s.root,[x,h(x,z)-.025,z]);g.name='tibetan-wind-clipped-alpine-scrub';
      for(let k=0;k<4;k++){
        const a=k*2.4+index*.37,xx=Math.cos(a)*size*.8,zz=Math.sin(a)*size*.5,yy=size*(.18+(k%3)*.045);
        beam(g,[0,.01,0],[xx,yy+.035,zz],.012,wood);
        const crown=draw(g,rockGeo,leaves[(k+index)%4],[xx,yy,zz],[size*.6,size*.23,size*.42]);crown.rotation.y=a;
      }
    }
    for(let i=0;i<125;i++){
      const x=R(-12.05,12.05),z=R(-11.8,12.05),y=h(x,z);
      if(y>5.25||!clear(x,z)||tibetanMountainHeight(x,z)>2.8&&z< -3.5)continue;
      const patch=tibetanWeathering(x*.47+13,z*.4-9);
      // Weathered groups leave clear pasture between them. Not every random
      // sample is an object: small detail must not compete with the village.
      if(i%4!==0&&patch>.63){
        const size=R(.055,.18),rock=draw(s.root,rockGeo,i%2?0x777c73:0xaaa18a,[x,y-.035,z],[size*1.2,size*.66,size*.8],i%23===0);restOnSlope(rock,x,z,R(0,TAU));
        if(size>.17)grazingObstacles.push({x,z,r:size*1.35});
      }else if(i%4===0&&patch>.68&&groundSnow(x,z)<.1)scrub(x,z,R(.12,.23),i);
    }
    for(const [cx,cz,radius]of [[-10.8,-1.8,.8],[-11.1,6.6,.65],[-4.4,9.5,.75],[8.9,4.4,.55],[10.8,-.7,.6]]){
      for(let i=0;i<7;i++){
        const a=R(0,TAU),r=Math.sqrt(random())*radius,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
        if(clear(x,z,.26)&&h(x,z)<4&&groundSnow(x,z)<.1)scrub(x,z,R(.13,.23),i);
      }
    }
    // Compact cushion plants sit within the ground plane. Wind-pruned shrubs
    // are the sparse taller layer; no forest trees are added to open slopes.
    for(let i=0;i<480;i++){
      if((i&63)===0)await yieldBuild();
      const x=R(-12.05,12.05),z=R(-11.8,12.05),y=h(x,z),normal=groundNormal(x,z);
      const slope=Math.sqrt(Math.max(0,1-normal.y*normal.y))/Math.max(.01,normal.y),cover=alpineCover(x,z,y,slope);
      if(!clear(x,z,.3)||groundSnow(x,z)>.08||random()>cover*.72)continue;
      if(i%4===0){scrub(x,z,R(.16,.28),i);continue;}
      const cushion=group(s.root,[x,y-.018,z]);cushion.name='tibetan-alpine-cushion-plant';
      const radius=R(.1,.23);
      for(let k=0;k<5;k++){
        const angle=k*2.4+i*.7,r=k===0?0:radius*.6,dx=Math.cos(angle)*r,dz=Math.sin(angle)*r;
        const crown=draw(cushion,rockGeo,leaves[(i+k)%4],[dx,h(x+dx,z+dz)-y+.027,dz],[radius*.65,R(.035,.055),radius*.5]);
        crown.rotation.y=angle;
      }
    }
    const grassTest=(x,z)=>{
      if(!clear(x,z,.16)||groundSnow(x,z)>.08)return false;
      const normal=groundNormal(x,z),slope=Math.sqrt(Math.max(0,1-normal.y*normal.y))/Math.max(.01,normal.y);
      const cover=alpineCover(x,z,h(x,z),slope);
      return cover>.12&&tibetanWeathering(x*11.8+34,z*12.7-19)<.2+cover*.9;
    };
    kit.grass(s,h,grassTest,3600,0x909a67,.13);
    await yieldBuild(true);
    kit.grass(s,h,grassTest,1800,0xb0a16e,.11);
    await yieldBuild(true);
    // A single low riparian willow, rather than four garden-like crown trees.
    for(const [x,z,size]of [[8.65,2.1,.46]]){
      const tree=group(s.root,[x,h(x,z)-.035,z]);tree.name='tibetan-low-riparian-willow';
      beam(tree,[0,0,0],[-size*.2,size*.55,size*.08],.12*size,wood);
      for(let k=0;k<8;k++){
        const a=k*2.4,xx=Math.sin(a)*size*.9,zz=Math.cos(a)*size*.65,yy=size*(.6+(k%3)*.12);
        beam(tree,[-size*.1,size*.35,0],[xx,yy,zz],.035*size,wood);
        const crown=draw(tree,rockGeo,leaves[k%4],[xx,yy,zz],[size*.42,size*.22,size*.35]);crown.rotation.y=a;
      }
    }
    // Two unequal scree fans descend from actual rock spurs; they do not sit
    // on roofs, stair treads, paths or animal grazing positions.
    for(const fan of [
      {a:[-9.4,-5.6],b:[-10.8,-2.3],c:[-8.1,-2.5],count:44},
      {a:[-5.8,-5.1],b:[-6.5,-2.9],c:[-4.6,-3.2],count:22}
    ])for(let i=0;i<fan.count;i++){
      const u=Math.sqrt(random()),v=random(),x=fan.a[0]*(1-u)+u*(fan.b[0]*(1-v)+fan.c[0]*v),z=fan.a[1]*(1-u)+u*(fan.b[1]*(1-v)+fan.c[1]*v);
      if(!clear(x,z,.2))continue;
      const size=R(.045,.17)*(1.2-u*.35),stone=draw(s.root,rockGeo,[0x7d8077,0x999685,0x666e6b][i%3],[x,h(x,z)-.022,z],[size*1.6,size*.42,size*.8]);restOnSlope(stone,x,z,R(-.5,.5)+Math.atan2(fan.b[0]-fan.a[0],fan.b[1]-fan.a[1]));
      if(size>.17)grazingObstacles.push({x,z,r:size*1.6});
    }
    function yak(scale,color){
      const root=group(s.root,[0,0,0],0,true);root.name='tibetan-shaggy-yak';root.scale.setScalar(scale);
      orb(root,[0,.77,0],[.42,.43,.7],color,true);orb(root,[0,1.02,.25],[.39,.34,.42],color);
      const fringeGeo=new THREE.ConeGeometry(.08,.36,5),fur=new THREE.Color(color).multiplyScalar(.83).getHex();
      for(let k=0;k<42;k++){
        const a=k*2.4,z=-.54+(k%11)*.105,x=Math.sin(a)*.35;
        const tuft=draw(root,fringeGeo,k%4?color:fur,[x,.4+(k%3)*.035,z],[1,1+(k%4)*.09,1]);tuft.rotation.z=Math.PI+Math.sin(a)*.12;
      }
      for(let k=0;k<7;k++)orb(root,[(k%2?1:-1)*.06,1.23-k*.025,.35-k*.12],[.15,.11,.16],k%2?color:fur);
      const head=group(root,[0,0,0],0,true);head.name='tibetan-yak-head';
      orb(head,[0,.84,.66],[.25,.3,.28],color);orb(head,[0,.7,.87],[.2,.16,.23],0x5c574b);
      orb(head,[0,.68,1.035],[.16,.105,.09],0x827562);
      for(const side of [-1,1]){
        orb(head,[side*.23,.98,.68],[.14,.065,.08],color);
        orb(head,[side*.17,.91,.85],[.022,.025,.02],0x252e30);
        const curve=new THREE.CatmullRomCurve3([V(side*.18,1.03,.67),V(side*.34,1.15,.64),V(side*.36,1.34,.62),V(side*.24,1.5,.68)]);
        draw(head,new THREE.TubeGeometry(curve,14,.035,6,false),0xd4c9aa);
        draw(head,new THREE.ConeGeometry(.035,.14,6),0x8c8776,[side*.235,1.51,.685]).rotation.z=side*.5;
      }
      for(let k=0;k<6;k++){const tuft=draw(head,fringeGeo,color,[(k-2.5)*.06,.68,.69],[.7,.72,.7]);tuft.rotation.z=Math.PI;}
      const legs=[];
      for(const x of [-.26,.26])for(const z of [-.43,.38]){
        const leg=group(root,[x,.58,z],0,true);beam(leg,[0,0,0],[0,-.48,.025],.105,color);box(leg,[0,-.52,.055],[.14,.09,.2],0x464640);legs.push(leg);bakeLocal(leg);
      }
      const tail=group(root,[0,.9,-.61],0,true);beam(tail,[0,0,0],[.04,-.42,-.17],.045,color);orb(tail,[.04,-.45,-.18],[.075,.14,.08],color);
      bakeLocal(head);bakeLocal(tail);bakeLocal(root);return {root,head,legs,tail,scale,phase:R(0,TAU),progress:R(0,TAU),gait:0};
    }
    const groundBasis=new THREE.Matrix4(),groundRotation=new THREE.Quaternion(),legAxis=V(1,0,0);
    function placeYak(animal,x,z,dt=null){
      const normal=groundNormal(x,z),forward=V(Math.sin(animal.heading),0,Math.cos(animal.heading));
      forward.addScaledVector(normal,-forward.dot(normal)).normalize();
      const right=V().crossVectors(normal,forward).normalize();forward.crossVectors(right,normal).normalize();
      groundBasis.makeBasis(right,normal,forward);groundRotation.setFromRotationMatrix(groundBasis);
      animal.root.quaternion.slerp(groundRotation,dt===null?1:1-Math.exp(-Math.max(0,Math.min(dt,.1))*7));
      animal.root.position.set(x,h(x,z)+.025,z);
      // The body follows the slope; each hoof gets a small local correction
      // for curved ground, rather than burying the uphill pair of legs.
      const up=V(0,1,0).applyQuaternion(animal.root.quaternion);
      for(const leg of animal.legs){
        leg.position.y=.58;
        const hoof=V(0,-.565,.055).applyAxisAngle(legAxis,leg.rotation.x).add(leg.position).multiplyScalar(animal.scale).applyQuaternion(animal.root.quaternion).add(animal.root.position);
        const lift=(h(hoof.x,hoof.z)+.012-hoof.y)*up.y/animal.scale;
        leg.position.y+=THREE.MathUtils.clamp(lift,-.16,.16);
      }
    }
    function walkable(animal,x,z,checkHerd=true){
      const radius=animal.scale*.64;
      if(Math.abs(x)>12-radius||Math.abs(z)>12-radius||Math.hypot(x-animal.homeX,z-animal.homeZ)>2.8)return false;
      if(tibetanWaterDistance(x,z)<radius+.65||tibetanStairDistance(x,z)<radius+.18||paths.contains(x,z,radius*.65+.08))return false;
      if(tibetanPolygonDistance(tibetanCourtyard.polygon,x,z)<radius+.2||[...tibetanHomes,tibetanShrine].some(p=>tibetanPlotDistance(p,x,z,radius)<.18))return false;
      if(groundNormal(x,z).y<animal.minNormal||grazingObstacles.some(p=>Math.hypot(x-p.x,z-p.z)<radius+p.r))return false;
      return !checkHerd||herd.every(other=>other===animal||Math.hypot(x-other.x,z-other.z)>(animal.scale+other.scale)*1.08+.08);
    }
    function chooseDestination(animal){
      for(let i=0;i<22;i++){
        const angle=R(0,TAU),distance=R(.9,2.1),x=animal.x+Math.sin(angle)*distance,z=animal.z+Math.cos(angle)*distance;
        if(!walkable(animal,x,z))continue;
        let clear=true;
        for(let j=1;j<=8;j++)if(!walkable(animal,THREE.MathUtils.lerp(animal.x,x,j/8),THREE.MathUtils.lerp(animal.z,z,j/8),false)){clear=false;break;}
        if(clear){animal.destination={x,z};return;}
      }
      animal.destination=null;animal.wait=R(.6,1.4);
    }
    for(const [i,[cx,cz,scale]]of tibetanYakPastures.entries()){
      await yieldBuild();
      const animal=yak(scale,[0x464640,0x595448,0x686151,0x4c4b45,0xaaa58d,0x58594e,0x676352][i]);
      Object.assign(animal,{x:cx,z:cz,homeX:cx,homeZ:cz,heading:animal.progress,destination:null,wait:(i%3)*.35,speed:.18+(i%3)*.025,minNormal:Math.max(.65,Math.min(.82,groundNormal(cx,cz).y-.04))});
      herd.push(animal);placeYak(animal,cx,cz);
    }
    s.updates.push((t,dt)=>{
      const stepTime=Math.min(dt??0,.1);
      let planned=false;
      for(const animal of herd){
        let distance=0;
        animal.wait=Math.max(0,animal.wait-stepTime);
        // Stagger destination searches so seven animals cannot all perform
        // terrain/obstacle lookahead in one frame on a phone.
        if(!animal.destination&&animal.wait===0&&!planned){chooseDestination(animal);planned=true;}
        if(animal.destination){
          const dx=animal.destination.x-animal.x,dz=animal.destination.z-animal.z,remaining=Math.hypot(dx,dz);
          if(remaining<.08){animal.destination=null;animal.wait=R(1.4,3.8);}
          else{
            const desired=Math.atan2(dx,dz),turn=Math.atan2(Math.sin(desired-animal.heading),Math.cos(desired-animal.heading));
            animal.heading+=turn*(1-Math.exp(-stepTime*3.5));
            // Turn before walking, rather than skating sideways toward a goal.
            const stride=Math.min(remaining,animal.speed*stepTime)*Math.max(0,Math.cos(turn));
            const x=animal.x+Math.sin(animal.heading)*stride,z=animal.z+Math.cos(animal.heading)*stride;
            if(stride>1e-6&&walkable(animal,x,z)){
              distance=Math.hypot(x-animal.x,z-animal.z);animal.x=x;animal.z=z;
            }else if(stride>1e-6){animal.destination=null;animal.wait=R(.4,.9);}
          }
        }
        const walking=distance>1e-6;animal.gait+=distance/animal.scale*7;
        animal.head.rotation.x=THREE.MathUtils.damp(animal.head.rotation.x,walking?.025*Math.sin(t*1.8+animal.phase):.18+.07*Math.sin(t*.8+animal.phase),5,stepTime);
        animal.legs.forEach((leg,j)=>{leg.rotation.x=walking?Math.sin(animal.gait+(j===0||j===3?0:Math.PI))*.22:THREE.MathUtils.damp(leg.rotation.x,0,9,stepTime);});
        placeYak(animal,animal.x,animal.z,stepTime);
        animal.tail.rotation.z=Math.sin(t*.75+animal.phase)*.1;
      }
    });
    // Two small residents and a pack basket make the courtyard scale readable.
    for(const [index,[x,z]]of [[3.7,.4],[1.8,1.65]].entries()){
      const person=group(s.root,[x,h(x,z)+.05,z],-.4);person.scale.setScalar(.78);
      draw(person,new THREE.ConeGeometry(.13,.4,8),index?0x88705a:0x82574b,[0,.29,0]);orb(person,[0,.56,0],[.085,.1,.08],0xbd9d79);
      box(person,[0,.6,-.015],[.18,.07,.15],0x645846);box(person,[0,.29,0],[.27,.045,.16],0xb29a60);
      for(const side of [-1,1])beam(person,[side*.04,.14,0],[side*.045,.025,.018],.04,0x666251);
      box(person,[.0,.36,-.15],[.2,.26,.14],0xa78f65);
    }
  }
}
