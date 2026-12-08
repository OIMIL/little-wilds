import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {celRamp,INK,OUTLINE_SCALE} from './art-direction.js';
import {createTrailNetwork} from './trail-network.js';
import {createValleyVegetation} from './valley-vegetation.js';
import {valleyRail as R,valleyTunnel as T,valleyTunnelPlanes,railZ,riverX,riverWidth,riverDistance,riverWave,valleyHeight as h,valleyPlots,valleyPlotDistance,valleyTrails,valleyFootbridges,valleyCrags,valleyTrainState,valleyCrossingAngle,valleyPens,valleySheepClear,createValleyFlock} from './valley-layout.js';

export function createValleyRailway(kit){
  const s=kit.entry(),V=(...p)=>new THREE.Vector3(...p),TAU=Math.PI*2;
  let seed=194810;const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296),between=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
  const materials=new Map(),lineMaterials=new Map(),cube=new THREE.BoxGeometry(1,1,1),ico=new THREE.IcosahedronGeometry(1,1),clock={value:0},wind={value:.38};
  const ink=new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide});
  function mat(color,extra={}){const key=color+JSON.stringify(extra);if(!materials.has(key))materials.set(key,new THREE.MeshToonMaterial({color,gradientMap:celRamp,...extra}));return materials.get(key);}
  function group(parent,pos=[0,0,0],angle=0,dynamic=false){const g=new THREE.Group();g.position.set(...pos);g.rotation.y=angle;g.userData.dynamic=dynamic;parent.add(g);return g;}
  function mesh(parent,geo,color,pos=[0,0,0],scale=[1,1,1],outline=false){const m=new THREE.Mesh(geo,typeof color==='number'?mat(color):color);m.position.set(...pos);m.scale.set(...scale);m.castShadow=m.receiveShadow=true;parent.add(m);if(outline){const shell=new THREE.Mesh(geo,ink);shell.scale.setScalar(OUTLINE_SCALE);m.add(shell);}return m;}
  const box=(p,pos,size,c,outline=false)=>mesh(p,cube,c,pos,size,outline);
  const orb=(p,pos,size,c,outline=true)=>mesh(p,ico,c,pos,size,outline);
  function beam(p,a,b,width=.04,c=0x7c8067){const A=V(...a),B=V(...b),m=box(p,A.clone().add(B).multiplyScalar(.5).toArray(),[width,A.distanceTo(B),width],c);m.quaternion.setFromUnitVectors(V(0,1,0),B.sub(A).normalize());return m;}
  function panel(parent,points,color){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));geo.computeVertexNormals();return mesh(parent,geo,typeof color==='number'?mat(color,{side:THREE.DoubleSide}):color);}
  function stroke(parent,points,color=0x626b58,opacity=.6){const positions=[];for(let i=1;i<points.length;i++)positions.push(...points[i-1],...points[i]);const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));const key=color+':'+opacity;if(!lineMaterials.has(key))lineMaterials.set(key,new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity}));const line=new THREE.LineSegments(geo,lineMaterials.get(key));parent.add(line);return line;}
  function bake(root){
    const parent=root.parent,pos=root.position.clone(),rotation=root.quaternion.clone(),scale=root.scale.clone();root.removeFromParent();root.position.set(0,0,0);root.quaternion.identity();root.scale.setScalar(1);root.updateMatrixWorld(true);
    const buckets=new Map();root.traverse(o=>{if(!o.isLineSegments)return;for(let p=o;p&&p!==root;p=p.parent)if(p.userData.dynamic)return;if(!buckets.has(o.material))buckets.set(o.material,[]);buckets.get(o.material).push(o);});
    for(const [material,objects]of buckets){const geos=objects.map(o=>o.geometry.clone().applyMatrix4(o.matrixWorld)),g=mergeGeometries(geos,false);if(g)root.add(new THREE.LineSegments(g,material));objects.forEach(o=>o.removeFromParent());geos.forEach(g=>g.dispose());}
    kit.batchStatic({root});root.position.copy(pos);root.quaternion.copy(rotation);root.scale.copy(scale);if(parent)parent.add(root);
  }
  function trimTrackCut(root){
    root.updateMatrixWorld(true);const cut=[];
    root.traverse(o=>{if(!o.isMesh)return;const b=new THREE.Box3().setFromObject(o);if(b.max.x>R.endX||b.min.x<R.maskX)cut.push(o);});
    for(const o of cut){
      const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone(),p=geo.attributes.position,points=[];
      for(let i=0;i<p.count;i+=3){let polygon=[0,1,2].map(j=>V(p.getX(i+j),p.getY(i+j),p.getZ(i+j)).applyMatrix4(o.matrixWorld));
        for(const [sign,edge]of [[1,R.endX],[-1,R.maskX]]){const input=polygon;polygon=[];for(let j=0;j<input.length;j++){const a=input[j],b=input[(j+1)%input.length],inside=sign*(a.x-edge)<=0,next=sign*(b.x-edge)<=0;if(inside)polygon.push(a);if(inside!==next)polygon.push(a.clone().lerp(b,(edge-a.x)/(b.x-a.x)));}}
        for(let j=1;j<polygon.length-1;j++)points.push(polygon[0].toArray(),polygon[j].toArray(),polygon[j+1].toArray());
      }
      panel(root,points,o.material).name=o.name;o.removeFromParent();geo.dispose();
    }
  }
  const glass=mat(0x718c87,{emissive:0xffd18c,emissiveIntensity:0}),lights=mat(0xe7dcad,{emissive:0xffc578,emissiveIntensity:0});s.glow.push(glass,lights);
  const slope=(x,z)=>Math.hypot(h(x+.1,z)-h(x-.1,z),h(x,z+.1)-h(x,z-.1))/.2;
  kit.terrain(s,h,[0x8d9d70,0xb0bc86],[0x8c826b,0xb1a28a,0x928973,0x6e7164],{segments:156,flat:true,layersFollowRelief:true,cutawayShadow:false,paint:(x,y,z,c)=>{
    if(riverDistance(x,z)<riverWidth(z)*1.8)c.lerp(new THREE.Color(0xc0ba92),.65);
    else if(y>2.5&&(slope(x,z)>.6||y>4.4)){
      const moss=Math.sin(x*1.7+z*.8)+.6*Math.sin(z*2.2-x*.6);
      c.set(0xa7a18b);c.lerp(new THREE.Color(0x8f9d74),moss>.25?.8:.10);
    }
  }});
  // Reference proportions: a shallow geological sample, not a tall plinth.
  // Only subsurface vertices change; river banks and all contact heights stay exact.
  s.root.updateMatrixWorld(true);s.root.traverse(o=>{
    if(!o.isMesh)return;const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld),positions=geometry.attributes.position;
    for(let i=0;i<positions.count;i++){const y=positions.getY(i);if(y<-.4)positions.setY(i,-.4+(y+.4)*.5);}
    geometry.computeVertexNormals();o.geometry=geometry;o.position.set(0,0,0);o.quaternion.identity();o.scale.setScalar(1);
  });
  // Subtract the tunnel volume from real heightfield triangles. Keeping every
  // outside fragment preserves the mountain roof and clean portal silhouettes.
  const tunnelPlanes=valleyTunnelPlanes();
  function carveTunnel(surface){
    const source=surface.geometry.index?surface.geometry.toNonIndexed():surface.geometry.clone(),p=source.attributes.position,col=source.attributes.color,positions=[],colors=[];
    const emit=polygon=>{for(let j=1;j<polygon.length-1;j++)for(const a of [polygon[0],polygon[j],polygon[j+1]]){positions.push(...a.p);colors.push(...a.c);}};
    for(let i=0;i<p.count;i+=3){
      let inside=[0,1,2].map(j=>({p:[p.getX(i+j),p.getY(i+j),p.getZ(i+j)],c:col?[col.getX(i+j),col.getY(i+j),col.getZ(i+j)]:[1,1,1]}));
      // Most triangles cannot intersect the bore at all.
      if(inside.every(a=>a.p[0]>R.portalX+.35)||inside.every(a=>a.p[1]>T.spring+T.radius+.01)||inside.every(a=>a.p[0]<R.maskX)){emit(inside);continue;}
      for(const plane of tunnelPlanes){
        const input=inside,outside=[];inside=[];
        const distance=a=>plane[0]*a.p[0]+plane[1]*a.p[1]+plane[2]*a.p[2]+plane[3];
        for(let j=0;j<input.length;j++){
          const a=input[j],b=input[(j+1)%input.length],da=distance(a),db=distance(b);
          (da>=0?inside:outside).push(a);
          if((da>=0)!==(db>=0)){const k=da/(da-db),q={p:a.p.map((v,n)=>THREE.MathUtils.lerp(v,b.p[n],k)),c:a.c.map((v,n)=>THREE.MathUtils.lerp(v,b.c[n],k))};inside.push(q);outside.push(q);}
        }
        emit(outside);if(!inside.length)break;
      }
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));if(col)geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();surface.geometry=geometry;source.dispose();
  }
  for(const surface of s.root.children.filter(o=>o.isMesh&&o.geometry.attributes.color)){carveTunnel(surface);surface.name='valley-perforated-terrain';}

  // Hand-inked formations follow the actual slope, rather than floating rocks.
  for(const [index,outline]of valleyCrags.entries()){
    const cx=outline.reduce((n,p)=>n+p[0],0)/outline.length,cz=outline.reduce((n,p)=>n+p[1],0)/outline.length;
    function distance(x,z){let inside=false,d=Infinity;for(let i=0,j=outline.length-1;i<outline.length;j=i++){
      const a=outline[j],b=outline[i],dx=b[0]-a[0],dz=b[1]-a[1],k=THREE.MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
      d=Math.min(d,Math.hypot(x-a[0]-dx*k,z-a[1]-dz*k));if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
    }return inside?-d:d;}
    const point=(x,z)=>[x,h(x,z)+.04+Math.min(.06,Math.max(0,-distance(x,z))*.2),z],points=[];
    const minX=Math.min(...outline.map(p=>p[0])),maxX=Math.max(...outline.map(p=>p[0])),minZ=Math.min(...outline.map(p=>p[1])),maxZ=Math.max(...outline.map(p=>p[1])),step=.16;
    for(let x=minX;x<maxX;x+=step)for(let z=minZ;z<maxZ;z+=step)for(const triangle of [[[x,z],[x,z+step],[x+step,z]],[[x+step,z],[x,z+step],[x+step,z+step]]]){
      const polygon=[];for(let i=0;i<3;i++){const a=triangle[i],b=triangle[(i+1)%3],da=distance(...a),db=distance(...b);if(da<=0)polygon.push(a);if((da<=0)!==(db<=0)){const t=da/(da-db);polygon.push([THREE.MathUtils.lerp(a[0],b[0],t),THREE.MathUtils.lerp(a[1],b[1],t)]);}}
      for(let i=1;i<polygon.length-1;i++)points.push(point(...polygon[0]),point(...polygon[i]),point(...polygon[i+1]));
    }
    const formation=panel(s.root,points,[0xaaa48f,0xb1aa92,0xa09e88][index%3]);formation.name='valley-rock-formation';carveTunnel(formation);
    const edge=[];for(let i=0;i<outline.length;i++){const a=outline[i],b=outline[(i+1)%outline.length],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.08);for(let j=0;j<n;j++){const x=THREE.MathUtils.lerp(a[0],b[0],j/n),z=THREE.MathUtils.lerp(a[1],b[1],j/n);edge.push([x,h(x,z)+.075,z]);}}
    stroke(s.root,[...edge,edge[0]],0x68745f,.85);
    for(const i of [0,Math.floor(outline.length/2)]){const e=outline[i],crease=[];for(let j=0;j<=12;j++){const x=THREE.MathUtils.lerp(e[0],cx,j/12),z=THREE.MathUtils.lerp(e[1],cz,j/12)+Math.sin(j*.6)*.04;crease.push([x,h(x,z)+.12,z]);}stroke(s.root,crease,0x727961,.55);}
  }

  // A narrow river ribbon continues through both cut faces, with buried banks.
  const water=[];
  for(let i=0;i<240;i++){
    const z=-12.5+i*25/240,nz=z+25/240;
    const point=(zz,side)=>[riverX(zz)+side*riverWidth(zz)*1.22,.055,zz];
    water.push(point(z,-1),point(nz,-1),point(z,1),point(z,1),point(nz,-1),point(nz,1));
  }
  const wm=mat(0x7caeaa,{side:THREE.DoubleSide});wm.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uValleyClock:clock,uValleyWind:wind});shader.vertexShader='uniform float uValleyClock;uniform float uValleyWind;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.y+=sin(position.z*2.7-position.x*.9-uValleyClock*1.8)*(.009+uValleyWind*.009)+sin(position.z*5.2+uValleyClock*1.1)*.005;');
  };wm.customProgramCacheKey=()=> 'valley-river-v1';
  const stream=panel(s.root,water,wm);stream.name='valley-river';stream.castShadow=false;stream.userData.dynamic=true;
  for(const z of [-12.5,12.5]){const x=riverX(z),w=riverWidth(z)*1.22,cap=panel(s.root,[[x-w,.055,z],[x+w,.055,z],[x-w,-.4,z],[x+w,.055,z],[x+w,-.4,z],[x-w,-.4,z]],0x72a19b);cap.castShadow=false;}
  for(let i=0;i<100;i++){
    const z=between(-12.3,12.1),x=riverX(z)+between(-.45,.45)*riverWidth(z);
    const line=stroke(s.root,[[x,.083,z],[x-.08,.083,z+.26],[x-.1,.083,z+.39]],0xd6e7cf,.35);line.userData.dynamic=true;
    s.updates.push(t=>{line.position.z=(t*.11+i*.021)% .3;line.position.y=Math.sin(t*1.4+i)*.008;});
  }

  const paths=createTrailNetwork(valleyTrails,{blend:.53,clip:(x,z)=>Math.max(
    riverWidth(z)*1.38-riverDistance(x,z),
    -Math.min(...valleyPlots.map(p=>valleyPlotDistance(p,x,z,.12))),
    x< -5.8&&Math.abs(z-railZ(x))<1.15?.3:-1,
    // One deliberate, protected level crossing; nowhere else crosses rails.
    Math.abs(x-11.1)>.8?.73-Math.abs(z-railZ(x)):-1
  )});
  const pathMesh=paths.surface(h,{segments:180,offset:.035});mesh(s.root,pathMesh.geometry,mat(0xc9bc96,{side:THREE.DoubleSide})).castShadow=false;
  kit.grass(s,h,(x,z)=>riverDistance(x,z)>riverWidth(z)*1.85&&Math.abs(z-railZ(x))>1.1&&!paths.contains(x,z,.06)&&valleyPlots.every(p=>valleyPlotDistance(p,x,z,.3)>0)&&h(x,z)<6.8&&slope(x,z)<1.3,21000,0xa4b27c,.23);

  // One railway alignment drives sleepers, rails, bridge and all train wheels.
  const railPoint=(x,y=R.y,side=0)=>[x-side*R.slope/Math.sqrt(1+R.slope**2),y,railZ(x)+side/Math.sqrt(1+R.slope**2)];
  const railway=group(s.root);railway.name='valley-track';
  for(let x=R.maskX;x<12.5;x+=.22){
    const end=Math.min(12.5,x+.22),mid=(x+end)/2,len=(end-x)*Math.sqrt(1+R.slope**2),g=group(railway,railPoint(mid,R.y-.32),-Math.atan(R.slope));
    const onBridge=mid>=R.bridgeStart&&mid<=R.bridgeEnd;
    if(!onBridge)box(g,[0,.10,0],[len,.18,.86],0x929181);
    box(g,[0,.17,0],[.1,.12,.8],0x887c64);
    for(const side of [-1,1]){box(g,[0,.275,side*R.gauge/2],[len,.09,.045],0x7b847d);box(g,[0,.22,side*R.gauge/2],[len,.035,.085],0x667365);}
  }
  trimTrackCut(railway);
  const bridge=group(s.root);bridge.name='valley-rail-bridge';
  for(const side of [-1,1]){
    beam(bridge,railPoint(R.bridgeStart,R.y-.42,side*.41),railPoint(R.bridgeEnd,R.y-.42,side*.41),.17,0x716f60);
    const top=[];for(let x=R.bridgeStart;x<=R.bridgeEnd;x+=.3){beam(bridge,railPoint(x,R.y-.25,side*.51),railPoint(x,R.y+.18,side*.51),.035,0x777e6a);top.push(railPoint(x,R.y+.18,side*.51));}
    stroke(bridge,top,0x707a69,.9);
  }
  for(const x of [-3.55,-1.65,2.75]){
    const [px,,pz]=railPoint(x),ground=h(px,pz),top=R.y-.36;
    const pier=box(bridge,[px,(ground+top)/2-.08,pz],[.45,Math.max(.2,top-ground+.16),.95],0xa6a08a,true);pier.rotation.y=-Math.atan(R.slope);pier.name='valley-bridge-pier';
    for(let yy=ground+.1;yy<top;yy+=.21)stroke(bridge,[[px-.23,yy,pz+.49],[px+.23,yy,pz+.49]],0x817f6b,.4);
  }

  // Two open mouths joined by a continuous arched lining; no end cap at all.
  const tunnel=group(s.root);tunnel.name='valley-tunnel';
  for(const [x,facing]of [[R.portalX,1],[R.backPortalX,-1]]){
  const portal=group(tunnel,[x,R.y-.1,railZ(x)],-Math.atan(R.slope)+(facing<0?Math.PI:0));portal.name=facing>0?'valley-tunnel-front':'valley-tunnel-rear';
  const radius=T.radius,spring=.74,outer=T.outerRadius,depth=T.portalDepth,front=T.portalProjection;
  portal.userData.portal={front,back:-depth,inner:radius,outer,spring,base:T.floor-.10-(R.y-.1)};
  for(const side of [-1,1]){
    const base=portal.userData.portal.base,hh=spring-base,middle=(radius+outer)/2;
    // Recess the structural core behind the facing stones. Their front faces
    // used to be coplanar, and the expanded ink shell crossed the inner wall.
    box(portal,[(front-depth-.10)/2,base+hh/2,side*middle],[front+depth-.10,hh,outer-radius],0xaaa58e).name='valley-portal-foot';
    for(let row=0;row<5;row++){
      const stone=box(portal,[front-.055,base+(row+.5)*hh/5,side*middle],[.11,hh/5-.012,outer-radius+.012],row%2?0xb6ae94:0xa49f89);
      stone.name='valley-portal-jamb-stone';
      stroke(portal,[[front+.003,base+(row+1)*hh/5,side*radius],[front+.003,base+(row+1)*hh/5,side*outer]],0x777e6c,.66);
    }
  }
  for(let i=0;i<T.segments;i++){
    const a=i*Math.PI/T.segments,b=(i+1)*Math.PI/T.segments,back=-depth;
    const p=(r,t,x)=>[x,spring+Math.sin(t)*r,Math.cos(t)*r];
    const points=[];
    const quad=(a,b,c,d)=>points.push(a,b,c,c,b,d);
    quad(p(radius,a,front),p(outer,a,front),p(radius,b,front),p(outer,b,front));
    quad(p(radius,b,back),p(outer,b,back),p(radius,a,back),p(outer,a,back));
    quad(p(radius,a,back),p(radius,a,front),p(radius,b,back),p(radius,b,front));
    quad(p(outer,a,front),p(outer,a,back),p(outer,b,front),p(outer,b,back));
    // Neighbouring stones share an edge, not two coincident internal faces.
    for(const t of [...(i===0?[a]:[]),...(i===T.segments-1?[b]:[])])quad(p(radius,t,back),p(outer,t,back),p(radius,t,front),p(outer,t,front));
    panel(portal,points,i%3?0xaaa48c:0xb7af95).name='valley-portal-arch-stone';stroke(portal,[p(radius,a,front+.008),p(outer,a,front+.008)],0x777e6c,.75);
  }
  box(portal,[(front-depth)/2,spring+outer+.07,0],[front+depth+.06,.16,outer*2+.12],0xaaa58e,true).name='valley-portal-cornice';
  box(portal,[front+.025,spring+outer-.20,0],[.08,.13,.4],0x737b68).name='valley-portal-nameplate';
  }
  const liningPoints=[],liningColors=[],rim=[];
  const railTangent=Math.sqrt(1+R.slope**2),liningStart=R.backPortalX+T.portalDepth/railTangent,liningEnd=R.portalX-T.portalDepth/railTangent;
  const crossSection=[[-T.radius,T.floor],[-T.radius,T.spring]];
  for(let j=T.segments-1;j>=0;j--){const a=j*Math.PI/T.segments;crossSection.push([Math.cos(a)*T.radius,T.spring+Math.sin(a)*T.radius]);}
  crossSection.push([T.radius,T.floor]);
  for(let i=0;i<36;i++){
    // The stone arch owns each mouth; the lining starts at its back edge.
    // Matching segment counts make this a shared seam with no duplicate skin.
    const xa=THREE.MathUtils.lerp(liningStart,liningEnd,i/36),xb=THREE.MathUtils.lerp(liningStart,liningEnd,(i+1)/36);
    const colour=x=>{const depth=Math.min(Math.abs(x-R.backPortalX),Math.abs(R.portalX-x)),k=1-THREE.MathUtils.smoothstep(depth,0,.85);return new THREE.Color(0x242e31).lerp(new THREE.Color(0x636e60),k*.75);};
    for(let j=1;j<crossSection.length;j++){
      const a=crossSection[j-1],b=crossSection[j],point=(x,p)=>railPoint(x,p[1],p[0]);
      for(const [x,p]of [[xa,a],[xb,a],[xa,b],[xa,b],[xb,a],[xb,b]]){liningPoints.push(point(x,p));liningColors.push(...colour(x).toArray());}
    }
    if(i%5===0)rim.push(crossSection.map(p=>railPoint(xa,p[1],p[0])));
  }
  const lining=panel(tunnel,liningPoints,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));lining.geometry.setAttribute('color',new THREE.Float32BufferAttribute(liningColors,3));lining.name='valley-tunnel-lining';lining.castShadow=false;
  for(const p of rim)stroke(tunnel,p,0x202b2d,.32);
  // Replace only the floor removed by the finite cutter. The approach terrain
  // keeps its own ground skin, rather than sharing a coplanar overlay with it.
  const floorPoint=(x,side)=>[x,T.floor,railZ(x)+side*T.radius*railTangent],floorStart=R.backPortalX-.12,floorEnd=R.portalX+.12;
  const floor=panel(tunnel,[floorPoint(floorStart,-1),floorPoint(floorEnd,-1),floorPoint(floorStart,1),floorPoint(floorStart,1),floorPoint(floorEnd,-1),floorPoint(floorEnd,1)],0x747c69);floor.name='valley-tunnel-floor';
  // The floor's oblique sides are clipped at the same tile edge as the track.
  trimTrackCut(tunnel);
  // Exposed outcrops stay embedded in the real hillside, with broken ink seams.
  for(let i=0;i<88;i++){
    const x=between(-11.7,-2),z=between(-10.5,1.2),y=h(x,z);
    if(y<3||Math.abs(z-railZ(x))<1.3||paths.contains(x,z,.35))continue;
    const k=between(.45,1.05),rock=mesh(s.root,new THREE.IcosahedronGeometry(1,0),pick([0xa09c86,0xaaa58c,0x9c9c83]),[x,y-.16,z],[k,k*between(.35,.7),k*.65],true);rock.rotation.set(between(-.3,.3),between(0,TAU),between(-.25,.25));
  }
  for(let i=0;i<44;i++){
    const x=between(-11,-3.3),z=between(-10.5,1.2),y=h(x,z);if(y<3.5||paths.contains(x,z,.22))continue;
    const points=[];for(let j=0;j<4;j++){const xx=x+j*.12,zz=z+Math.sin(j*.8+i)*.17;points.push([xx,h(xx,zz)+.014,zz]);}stroke(s.root,points,0x6d7967,.43);
  }
  for(let i=0;i<65;i++){
    const x=between(-11,-3.2),z=between(-10.1,1.1),y=h(x,z);
    if(y<3||Math.abs(z-railZ(x))<1.2||paths.contains(x,z,.25))continue;
    const size=between(.12,.28);for(let j=0;j<3;j++){const xx=x+(j-1)*size*.55,zz=z+Math.sin(j*2.1)*size*.25;orb(s.root,[xx,h(xx,zz)+.08,zz],[size,.12+size*.2,size*.78],pick([0x81976d,0x98a67a,0x8a9d71]));}
  }

  function roof(parent,w,d,y,rise,color,hip=false){
    const assembly=group(parent);assembly.name='valley-roof';assembly.userData.valleyRoof={w,d,y,rise,hip};
    // The roof slope passes through the actual wall top. Its eaves continue
    // down beyond the wall, rather than raising the roof above the cornice.
    const ex=w/2+.14,drop=rise*.14/(w/2),eaveY=y-drop;
    const hipTip=d*.23,ez=hip?d/2+drop/rise*(d/2-hipTip):d/2+.13,tip=hip?hipTip:ez;
    panel(assembly,[[-ex,eaveY,-ez],[-ex,eaveY,ez],[0,y+rise,-tip],[-ex,eaveY,ez],[0,y+rise,tip],[0,y+rise,-tip]],color).name='valley-roof-slope';
    panel(assembly,[[ex,eaveY,ez],[ex,eaveY,-ez],[0,y+rise,tip],[ex,eaveY,-ez],[0,y+rise,-tip],[0,y+rise,tip]],color).name='valley-roof-slope';
    for(const side of [-1,1]){
      if(hip)panel(assembly,[[-ex,eaveY,side*ez],[ex,eaveY,side*ez],[0,y+rise,side*tip]],color).name='valley-roof-slope';
      else panel(assembly,[[-w/2,y,side*d/2],[w/2,y,side*d/2],[0,y+rise,side*d/2]],0xd5d4b9).name='valley-roof-gable';
    }
    const edge=hip?[[-ex,eaveY,-ez],[ex,eaveY,-ez],[ex,eaveY,ez],[-ex,eaveY,ez]]:[[-ex,eaveY,-ez],[0,y+rise,-ez],[ex,eaveY,-ez],[ex,eaveY,ez],[0,y+rise,ez],[-ex,eaveY,ez]];
    for(let i=0;i<edge.length;i++){const a=edge[i],b=edge[(i+1)%edge.length],under=p=>[p[0],p[1]-.035,p[2]];panel(assembly,[a,b,under(a),b,under(b),under(a)],color).name='valley-roof-fascia';}
    for(const side of [-1,1])for(let row=1;row<5;row++){const k=row/5,xx=side*ex*(1-k),yy=eaveY+(rise+drop)*k;stroke(assembly,[[xx,yy+.012,-ez*(1-k)+tip*k],[xx,yy+.012,ez*(1-k)+tip*k]],0x5f7069,.5);}
    stroke(assembly,[[0,y+rise+.01,-tip],[0,y+rise+.01,tip]],0x596e64,.8);
    return assembly;
  }
  function window(parent,x,y,z,w=.3,hh=.4,shutters=true){
    box(parent,[x,y,z],[w+.09,hh+.09,.047],0xdedec6);box(parent,[x,y,z+.027],[w,hh,.023],glass);
    for(const xx of [x-w/2,x,x+w/2])box(parent,[xx,y,z+.045],[.026,hh,.025],0xd4d8bc);
    box(parent,[x,y,z+.05],[w,.024,.025],0xd4d8bc);box(parent,[x,y-hh/2-.045,z+.015],[w+.16,.07,.14],0x9da58b);
    if(shutters)for(const side of [-1,1]){box(parent,[x+side*(w/2+.12),y,z+.025],[.14,hh+.04,.04],0x7c9581);for(let j=0;j<4;j++)stroke(parent,[[x+side*(w/2+.12)-.05,y-hh*.35+j*hh*.22,z+.05],[x+side*(w/2+.12)+.05,y-hh*.35+j*hh*.22,z+.05]],0x587a69,.5);}
  }
  for(const [index,p]of valleyPlots.entries()){
    const g=group(s.root,[p.x,p.y,p.z],p.a);g.name='valley-home-'+p.id;
    box(g,[0,.08,0],[p.w+.16,.24,p.d+.16],0xa4a38a,true);
    box(g,[0,p.h/2+.13,0],[p.w,p.h,p.d],[0xe0dfc4,0xd6d4b9,0xdedac0,0xe2dfc7][index%4],true).name='valley-home-walls';
    const roofColors={station:0x687c69,inn:0x718173,cottage:0x7b8a7b,orchard:0x796e5d,farm:0x927957,'tall-house':0x94775e,'hill-house':0x6d7d6d,forester:0x9b7e5f,goods:0x7b8876};
    const y=p.h+.13,rise=p.kind==='station'?.55:p.w*.40,roofColor=roofColors[p.id];
    roof(g,p.w,p.d,y,rise,roofColor,p.kind==='farm');
    if(p.kind==='timber'||p.kind==='tower-house'){
      for(const side of [-1,1])beam(g,[side*p.w/2,y,p.d/2+.04],[0,y+rise,p.d/2+.04],.045,0x737d65);
      window(g,0,y+rise*.34,p.d/2+.035,.24,.28,false);
    }
    const doorX=p.kind==='station'?-.45:-p.w*.22;
    box(g,[doorX,.58,p.d/2+.03],[.34,.88,.065],0x7e8b70,true);box(g,[doorX+.1,.57,p.d/2+.075],[.035,.035,.028],0xccba81);
    box(g,[doorX,.08,p.d/2+.19],[.5,.13,.28],0xb6b59a);
    const shutters=p.w>=1.7&&p.w<2;
    window(g,p.w*.24,.86,p.d/2+.035,.29,.4,shutters);
    if(p.h>1.6){window(g,-p.w*.24,p.h-.25,p.d/2+.035,.29,.4,shutters);window(g,p.w*.24,p.h-.25,p.d/2+.035,.29,.4,shutters);}
    for(const side of [-1,1]){const wall=group(g,[side*(p.w/2+.022),0,0],side*Math.PI/2);window(wall,0,.92,0,.3,.43);if(p.h>1.8)window(wall,0,p.h-.24,0,.29,.39);}
    const rear=group(g,[0,0,-p.d/2-.025],Math.PI);
    window(rear,p.kind==='station'?-.65:0,.85,0,.31,.4,false);
    if(p.h>1.6)for(const side of [-1,1])window(rear,side*p.w*.24,p.h-.25,0,.29,.4,false);
    if(p.kind==='timber'||p.kind==='tower-house'){
      window(rear,0,y+rise*.34,0,.24,.28,false);
      for(const xx of [-p.w/2+.03,p.w/2-.03])box(rear,[xx,p.h/2+.13,.012],[.065,p.h,.05],0x7e846c);
      for(const yy of [.26,p.h*.54])box(rear,[0,yy,.02],[p.w,.055,.05],0x7e846c);
    }
    if(p.kind==='timber'||p.kind==='tower-house'){
      for(const xx of [-p.w/2+.02,0,p.w/2-.02])box(g,[xx,p.h*.57+.1,p.d/2+.03],[.065,p.h*.86,.05],0x777d64);
      for(const yy of [.24,p.h*.54,p.h+.08])box(g,[0,yy,p.d/2+.034],[p.w,.065,.055],0x777d64);
      for(const side of [-1,1])beam(g,[side*p.w*.45,p.h*.54,p.d/2+.07],[0,p.h-.65,p.d/2+.07],.047,0x7a8069);
    }else for(let row=0;row<3;row++){const yy=.23+row*.16;for(let j=0;j<5;j++){const xx=-p.w/2+(j+.5)*p.w/5;if(Math.abs(xx-doorX)<.22)continue;stroke(g,[[xx-.09,yy,p.d/2+.028],[xx+.06,yy+.015,p.d/2+.028]],0xb6b99e,.38);}}
    box(g,[-p.w*.26,y+.35,-p.d*.16],[.21,.7,.22],0xb6b49a,true);box(g,[-p.w*.26,y+.72,-p.d*.16],[.29,.07,.28],0x8c927e);
    for(const side of [-1,1]){box(g,[side*p.w*.28,.23,p.d/2+.18],[.28,.21,.22],0x9d8d6b);for(let j=0;j<3;j++){orb(g,[side*p.w*.28+(j-1)*.065,.4,p.d/2+.18],[.07,.09,.07],0x7c9a6a);orb(g,[side*p.w*.28+(j-1)*.06,.46,p.d/2+.18],[.033,.025,.03],index%2?0xc5ab77:0xc28d80);}}
    if(index===1||index===5)kit.smoke?.(s,g,[-p.w*.26,y+.79,-p.d*.16],4);
    if(p.kind==='tower-house'){
      const tower=group(g,[.55,0,-.2]);tower.name='valley-clock-tower';
      box(tower,[0,2.95,0],[.78,1.75,.86],0xc9ccb6,true).name='valley-clock-tower-wall';
      roof(tower,.78,.86,3.825,.46,0x697b6b).name='valley-clock-tower-roof';
      // The upper part is set above the main roof; no trim crosses the clock.
      const clockFace=mesh(g,new THREE.CylinderGeometry(.19,.19,.035,24),0xdfd8b7,[.55,3.48,.258]);clockFace.rotation.x=Math.PI/2;
      beam(g,[.55,3.48,.28],[.55,3.61,.28],.017,0x606c5c);beam(g,[.55,3.48,.285],[.66,3.43,.285],.017,0x606c5c);
      window(g,.55,2.93,.25,.22,.31,false);
    }
    if(p.kind==='station'){
      const clockFace=mesh(g,new THREE.CylinderGeometry(.2,.2,.035,24),0xe4d9ad,[.65,y-.12,p.d/2+.065]);clockFace.rotation.x=Math.PI/2;
      beam(g,[.65,y-.12,p.d/2+.09],[.65,y+.01,p.d/2+.09],.018,0x616e5d);beam(g,[.65,y-.12,p.d/2+.095],[.55,y-.16,p.d/2+.095],.018,0x616e5d);
      const awning=box(g,[0,1.27,p.d/2+.28],[p.w+.12,.06,.64],0x7b8e76);awning.rotation.x=.08;
      for(const xx of [-p.w/2,p.w/2])beam(g,[xx,.1,p.d/2+.48],[xx,1.25,p.d/2+.48],.045,0x838971);
      box(g,[0,1.5,p.d/2+.05],[.7,.21,.07],0x748570);
      if(typeof document!=='undefined'){
        const canvas=document.createElement('canvas');canvas.width=256;canvas.height=72;const ctx=canvas.getContext('2d');ctx.fillStyle='#748570';ctx.fillRect(0,0,256,72);ctx.fillStyle='#ece5c8';ctx.font='bold 42px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('山谷站',128,38);
        const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;mesh(g,new THREE.PlaneGeometry(.65,.18),new THREE.MeshBasicMaterial({map:texture}),[0,1.5,p.d/2+.09]);
      }
    }
  }

  // Platform, shelter and furniture are deliberately separate from track clearance.
  const platform=group(s.root,railPoint(6.8,R.y-.12,-1.0),-Math.atan(R.slope));platform.name='valley-platform';
  box(platform,[0,-.21,0],[5.2,.42,.82],0xb9b59a,true);box(platform,[0,.01,.35],[5.2,.04,.09],0xe0d1a4);
  for(let x=-2.45;x<2.6;x+=.31)stroke(platform,[[x,.025,-.3],[x,.025,.4]],0x8f967e,.32);
  for(const x of [-1.3,1.6]){box(platform,[x,.31,.18],[.65,.08,.2],0x8e886b);box(platform,[x,.48,.27],[.65,.22,.045],0x8e886b);for(const side of [-1,1])box(platform,[x+side*.25,.15,.18],[.06,.3,.13],0x777f68);}
  const shelter=group(platform,[1.8,0,0]);for(const x of [-.65,.65])for(const z of [-.23,.28])beam(shelter,[x,0,z],[x,1.12,z],.055,0x7c846d);roof(shelter,1.55,.85,1.1,.32,0x708478);
  for(const x of [-2.3,.15,2.4]){beam(platform,[x,0,.28],[x,1.38,.28],.035,0x7b8771);box(platform,[x,1.32,.16],[.13,.19,.16],lights);kit.lamp(s,platform,[x,1.25,.16],1.2);}
  for(const [x,z,k]of [[-1.75,.21,.2],[.5,.25,.25],[.8,.22,.17]]){box(platform,[x,k/2+.05,z],[k,k,k*.75],0xb1946c,true);stroke(platform,[[x-k*.3,k+.055,z-k*.2],[x+k*.3,k+.055,z-k*.2]],0x6f7b65,.8);}
  // Station doors meet platform level; stairs descend only on the village side.
  const station=valleyPlots[0];box(s.root,[station.x,station.y+.51,station.z-station.d/2-.025],[.32,.84,.05],0x7e8b70);
  for(let i=0;i<4;i++)box(s.root,[station.x,station.y-.02-i*.15,station.z-station.d/2-.14-i*.14],[.52,.14,.16],0xb9b59a);

  for(const p of valleyFootbridges){
    const y=Math.max(h(p.x-p.length/2,p.z),h(p.x+p.length/2,p.z))+.15,g=group(s.root,[p.x,y,p.z]);g.name='valley-footbridge';
    for(const side of [-1,1]){const x=p.x+side*p.length/2,ground=h(x,p.z),height=y-.03-ground+.12;box(s.root,[x,ground-.12+height/2,p.z],[.30,height,p.width+.12],0xa8a58b);}
    for(let x=-p.length/2;x<p.length/2;x+=.13)box(g,[x,.015,0],[.12,.09,p.width],0x9b9372);
    for(const side of [-1,1]){beam(g,[-p.length/2,-.08,side*p.width*.38],[p.length/2,-.08,side*p.width*.38],.1,0x7b8267);for(let x=-p.length/2;x<=p.length/2;x+=p.length/5)beam(g,[x,0,side*p.width*.48],[x,.47,side*p.width*.48],.05,0x8d9274);stroke(g,[[-p.length/2,.43,side*p.width*.48],[p.length/2,.43,side*p.width*.48]],0x7b886d,.9);}
  }

  // Tree sites retain the open rail corridor; each species grows its own boughs.
  const trees=[];
  for(let attempt=0;attempt<8000&&trees.length<235;attempt++){
    const x=between(-11.55,11.55),z=between(-11.55,11.55),y=h(x,z);
    if(x>0&&rnd()<.75||y>3.1&&rnd()<.94||slope(x,z)>2.1||riverDistance(x,z)<riverWidth(z)*1.9||Math.abs(z-railZ(x))<1.18||paths.contains(x,z,.35)||valleyPlots.some(p=>valleyPlotDistance(p,x,z,.65)<0)||x>3.0&&z>5.3||x>-8&&x<3.3&&z>railZ(x)-.3&&z<railZ(x)+2.1||trees.some(p=>(x-p.x)**2+(z-p.z)**2<.22))continue;
    trees.push({x,y:y-.025,z,size:between(.54,1.0),kind:['spruce','spruce','pine','birch','oak','oak','poplar'][attempt%7]});
  }
  createValleyVegetation(s.root,trees,clock,wind,rnd);
  for(let i=0;i<95;i++){
    const z=between(-12,12),side=i%2?1:-1,x=riverX(z)+side*riverWidth(z)*between(1.25,1.7),y=h(x,z);
    if(y>.7||Math.abs(z-railZ(x))<.7||Math.abs(x)>12.1)continue;
    const k=between(.09,.24);orb(s.root,[x,y+.03,z],[k,k*.55,k*.7],pick([0xa6aa8c,0xb4b69a,0x939e83]));
  }

  function fence(points){for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.ceil(length/.65);for(let j=0;j<=count;j++){const k=j/count,x=THREE.MathUtils.lerp(a[0],b[0],k),z=THREE.MathUtils.lerp(a[1],b[1],k);box(s.root,[x,h(x,z)+.24,z],[.055,.5,.055],0x8d9476);}for(const yy of [.15,.37]){const line=[];for(let j=0;j<=count;j++){const k=j/count,x=THREE.MathUtils.lerp(a[0],b[0],k),z=THREE.MathUtils.lerp(a[1],b[1],k);line.push([x,h(x,z)+yy,z]);}stroke(s.root,line,0x8a9474,.9);}}}
  fence([[4,5.8],[4,8.1],[8.0,8.1],[8.0,5.8],[7.0,5.8]]);fence([[4,5.8],[6.4,5.8]]);
  fence([[8.8,6.2],[8.8,11.7],[11.8,11.7],[11.8,6.2],[10.7,6.2]]);fence([[8.8,6.2],[10.1,6.2]]);
  // Two house gardens, with breaks in the fences lining up with the doors.
  for(const p of valleyPlots.filter(p=>p.id==='inn'||p.id==='cottage')){
    fence([[p.x-p.w/2-.4,p.z-.8],[p.x-p.w/2-.4,p.z+1.6],[p.x-.65,p.z+1.6]]);
    fence([[p.x+.1,p.z+1.6],[p.x+p.w/2+.4,p.z+1.6],[p.x+p.w/2+.4,p.z-.8]]);
  }
  const sheep=[];
  for(let i=0;i<13;i++){
    const pen=valleyPens[i<6?0:1],scale=between(.21,.245),radius=scale*1.04;let x,z,placed=false;
    for(let n=0;n<300;n++){x=between(pen.minX+.33,pen.maxX-.33);z=between(pen.minZ+.33,pen.maxZ-.33);if(valleySheepClear(x,z,radius,pen,sheep)){placed=true;break;}}
    if(!placed)throw new Error('No safe grazing position');
    const angle=between(0,TAU),g=group(s.root,[x,h(x,z)-scale*.09,z],angle,true);g.name='valley-sheep';g.scale.setScalar(scale);
    const body=group(g),bits=[];
    for(let j=0;j<19;j++){const az=j*2.39996,yy=1-2*(j+.5)/19,r=Math.sqrt(1-yy*yy),bit=ico.clone();bit.scale(.26+rnd()*.06,.27+rnd()*.06,.29+rnd()*.04);bit.translate(Math.cos(az)*r*.37,.94+yy*.27,Math.sin(az)*r*.53);bits.push(bit);}
    const core=ico.clone();core.scale(.48,.43,.67);core.translate(0,.94,0);bits.push(core);mesh(body,mergeGeometries(bits,false),0xf1ead3,[0,0,0],[1,1,1],true).name='valley-sheep-wool';bits.forEach(b=>b.dispose());
    const legs=[];
    for(const dx of [-.28,.28])for(const dz of [-.4,.4]){const leg=group(body,[dx,.65,dz],0,true);mesh(leg,new THREE.CylinderGeometry(.065,.055,.5,7),0x4d5154,[0,-.24,0]);box(leg,[0,-.49,.025],[.14,.13,.19],0x3f4350,true);legs.push(leg);}
    const head=group(body,[0,1.12,.55],0,true);orb(head,[0,-.05,.2],[.24,.31,.31],0x4d5154);orb(head,[0,.18,.04],[.29,.19,.23],0xf1ead3);
    for(const side of [-1,1]){const ear=orb(head,[side*.31,.03,.1],[.18,.075,.105],0x4d5154);ear.rotation.z=side*-.25;orb(head,[side*.199,.028,.366],[.047,.055,.029],0xeee9cc,false);orb(head,[side*.205,.028,.387],[.021,.03,.015],0x2f3842,false);}
    orb(body,[0,1.05,-.69],[.13,.14,.17],0xf1ead3);
    const data={root:g,body,head,legs,x,z,angle,pen,scale,radius,speed:between(.13,.21),phase:between(0,TAU)};g.userData.agent=data;sheep.push(data);
  }
  const flock=createValleyFlock(sheep,rnd);
  s.updates.push((t,dt)=>{flock.tick(dt);for(const a of sheep){
    a.root.position.set(a.x,h(a.x,a.z)-a.scale*.09,a.z);a.root.rotation.y=a.angle;
    a.body.position.y=a.moving?Math.abs(Math.sin(a.gait))*.025:Math.sin(t*1.4+a.phase)*.008;
    a.head.rotation.x=THREE.MathUtils.damp(a.head.rotation.x,a.moving?-.08:.95+Math.sin(t*2+a.phase)*.09,4,dt);
    for(const [i,leg]of a.legs.entries()){
      leg.rotation.x=a.moving?Math.sin(a.gait+(i===0||i===3?0:Math.PI))*.29:0;
      const xx=leg.position.x*a.scale,zz=leg.position.z*a.scale,c=Math.cos(a.angle),sn=Math.sin(a.angle);
      leg.position.y=.65+(h(a.x+c*xx+sn*zz,a.z-sn*xx+c*zz)-h(a.x,a.z))/a.scale;
    }
  }});
  for(const [x,z]of [[8.1,2.2],[2.9,10.9],[8.85,-9.8]]){
    const y=h(x,z);box(s.root,[x,y+.035,z],[1.0,.07,1.3],0x8b8c68);
    for(let row=0;row<4;row++)for(let col=0;col<3;col++){const xx=x-.32+col*.32,zz=z-.45+row*.3;orb(s.root,[xx,h(xx,zz)+.11,zz],[.1,.09,.1],row%2?0x8fa477:0x70956b);}
  }
  // The small parked vehicles and tractor belong to the farm yards, not rails.
  function tyre(parent,x,y,z,r){const wheel=mesh(parent,new THREE.CylinderGeometry(r,r,.12,10),0x596557,[x,y,z],[1,1,1],true);wheel.rotation.z=Math.PI/2;const hub=mesh(parent,new THREE.CylinderGeometry(r*.52,r*.52,.13,10),0xa3a387,[x,y,z]);hub.rotation.z=Math.PI/2;}
  const tractor=group(s.root,[6.6,h(6.6,6.7),6.7],-.7);tractor.name='valley-farm-tractor';
  for(const side of [-1,1]){tyre(tractor,side*.24,.22,-.22,.22);tyre(tractor,side*.19,.15,.34,.15);}
  box(tractor,[0,.3,.08],[.34,.26,.66],0x819174,true);box(tractor,[0,.49,.24],[.31,.13,.4],0x899978,true);box(tractor,[0,.43,-.23],[.22,.08,.19],0x64705e);beam(tractor,[.1,.48,.3],[.1,.88,.3],.035,0x66745e);
  const steering=mesh(tractor,new THREE.TorusGeometry(.08,.015,5,10),0x5d6b58,[0,.58,-.04]);steering.rotation.x=-.4;
  for(const [x,z,a,c]of [[8.6,5.4,1.1,0x819b97],[11.7,4.4,-.1,0xab7e69]]){
    const car=group(s.root,[x,h(x,z),z],a);box(car,[0,.18,0],[.43,.2,.84],c,true);box(car,[0,.35,-.07],[.36,.17,.4],c,true);box(car,[0,.36,.14],[.3,.1,.02],0x879d91);for(const side of [-1,1])for(const zz of [-.25,.25])tyre(car,side*.21,.1,zz,.1);
  }
  for(let i=0;i<3;i++){
    const z=7.8+i*.5,x=riverX(z),g=group(s.root,[x,.14,z],0,true);orb(g,[0,0,0],[.07,.055,.12],0xd6d9b8);orb(g,[0,.065,.09],[.045,.045,.04],0xdadbbd);orb(g,[0,.06,.14],[.025,.012,.04],0xbd9d6a);
    s.updates.push(t=>{g.position.x=x+Math.sin(t*.3+i)*.17;g.position.y=riverWave(g.position.x,z,t)+.05;g.rotation.y=Math.sin(t*.25+i)*.4;});
  }

  // Safely clipped moving stock: hidden parts remain inside the tunnel / cut.
  function trainMask(material){material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vValleyTrainWorld;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
      vec4 valleyStockPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        valleyStockPosition=instanceMatrix*valleyStockPosition;
      #endif
      vValleyTrainWorld=(modelMatrix*valleyStockPosition).xyz;`);
    shader.fragmentShader='varying vec3 vValleyTrainWorld;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>\nif(vValleyTrainWorld.x<${R.maskX}||vValleyTrainWorld.x>${R.endX})discard;`);
    // Apply after the shared cel/paper finish, so its daylight fill cannot
    // brighten stock inside the enclosed tunnel again.
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`#include <opaque_fragment>
      float valleyTunnelShade=smoothstep(${R.backPortalX.toFixed(4)},${(R.backPortalX+.65).toFixed(4)},vValleyTrainWorld.x)*(1.-smoothstep(${(R.portalX-.65).toFixed(4)},${R.portalX.toFixed(4)},vValleyTrainWorld.x));
      gl_FragColor.rgb*=mix(1.,.20,valleyTunnelShade);`);
  };material.customProgramCacheKey=()=> 'valley-stock-mask-v3';return material;}
  const trainMats=new Map();
  function stockMat(color,emissive=false){const key=color+':'+emissive;if(!trainMats.has(key)){const m=trainMask(new THREE.MeshToonMaterial({color,gradientMap:celRamp,emissive:emissive?0xffca82:0,emissiveIntensity:0}));if(emissive)s.glow.push(m);trainMats.set(key,m);}return trainMats.get(key);}
  const depthMaterial=trainMask(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}));
  const trainInk=trainMask(new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide}));
  const stock=[],wheelRoots=[];
  const state0=valleyTrainState(0);
  for(const [index,car]of state0.cars.entries()){
    const g=group(s.root,[car.x,car.y,car.z],car.a,true);g.name='valley-train-'+car.kind;const wheels=[];
    const bodyColor=car.kind==='coach'?0xc4bea0:0x536f61;
    box(g,[0,.32,0],[car.length-.08,.14,.57],stockMat(0x697462),true);
    for(const xx of [-car.length*.32,car.length*.32])for(const side of [-1,1]){
      const wheel=group(g,[xx,.13,side*R.gauge/2],0,true);const disk=mesh(wheel,new THREE.CylinderGeometry(.13,.13,.055,12),stockMat(0x525e53));disk.rotation.x=Math.PI/2;
      for(let j=0;j<6;j++){const a=j*TAU/6;beam(wheel,[0,0,side*.032],[Math.cos(a)*.105,Math.sin(a)*.105,side*.032],.016,stockMat(0x8d9580));}wheels.push(wheel);
    }
    if(car.kind==='engine'){
      const boiler=mesh(g,new THREE.CylinderGeometry(.245,.245,1.0,12),stockMat(0x4d6b5c),[.22,.62,0],[1,1,1],true);boiler.rotation.z=Math.PI/2;
      box(g,[-.58,.72,0],[.52,.72,.65],stockMat(0x607c67),true);box(g,[-.58,1.11,0],[.67,.09,.79],stockMat(0x4e6256),true);
      for(const side of [-1,1])box(g,[-.58,.87,side*.333],[.31,.27,.025],stockMat(0x82998b,true));
      mesh(g,new THREE.CylinderGeometry(.09,.12,.32,9),stockMat(0x5f7160),[.49,.98,0]);mesh(g,new THREE.CylinderGeometry(.13,.09,.09,9),stockMat(0x697763),[.49,1.17,0]);
      orb(g,[.08,.91,0],[.14,.13,.14],stockMat(0x6c8068));
      const headlight=mesh(g,new THREE.CylinderGeometry(.08,.08,.08,10),stockMat(0xdfd3a2,true),[.79,.69,0]);headlight.rotation.z=Math.PI/2;
      box(g,[.85,.34,0],[.12,.15,.68],stockMat(0xa18465));
      for(const side of [-1,1])beam(g,[-.7,.16,side*.29],[.62,.16,side*.29],.035,stockMat(0xa3a88e));
    }else if(car.kind==='tender'){
      box(g,[0,.6,0],[.93,.45,.64],stockMat(0x617962),true);box(g,[0,.84,0],[.82,.06,.52],stockMat(0x515b50));for(let j=0;j<10;j++)orb(g,[between(-.35,.35),between(.85,.93),between(-.2,.2)],[.09,.05,.07],stockMat(0x555d50));
    }else{
      box(g,[0,.7,0],[car.length-.12,.68,.65],stockMat(bodyColor),true);box(g,[0,.43,0],[car.length-.1,.18,.68],stockMat(0x7c8970));
      const roof=[];for(let j=0;j<10;j++){const a=j*Math.PI/10,b=(j+1)*Math.PI/10,p=(x,t)=>[x,1.02+Math.sin(t)*.17,Math.cos(t)*.38];roof.push(p(-car.length/2,a),p(car.length/2,a),p(-car.length/2,b),p(-car.length/2,b),p(car.length/2,a),p(car.length/2,b));for(const end of [-1,1])roof.push([end*car.length/2,1.02,0],p(end*car.length/2,a),p(end*car.length/2,b));}panel(g,roof,stockMat(0x627366));
      for(const side of [-1,1])for(let j=0;j<5;j++){const xx=-.67+j*.33;box(g,[xx,.79,side*.337],[.24,.29,.027],stockMat(0x82988a,true));for(const dx of [-.13,.13])box(g,[xx+dx,.79,side*.357],[.025,.32,.02],stockMat(0xe0d8b9));}
      for(const end of [-1,1])box(g,[end*(car.length/2-.047),.69,0],[.028,.54,.25],stockMat(0x829079));
    }
    for(const end of [-1,1])box(g,[end*car.length/2,.29,0],[.16,.065,.065],stockMat(0x555f52));
    g.traverse(o=>{if(o.isMesh){o.customDepthMaterial=depthMaterial;for(const child of o.children)if(child.isMesh)child.material=trainInk;}});
    bake(g);
    // Batching creates replacement meshes: attach the matching depth mask after
    // merging as well, or invisible off-tile stock still casts a solid shadow.
    g.traverse(o=>{if(o.isMesh)o.customDepthMaterial=depthMaterial;});
    stock.push(g);wheelRoots.push(wheels);
    s.updates.push(t=>{const p=valleyTrainState(t).cars[index];g.position.set(p.x,p.y,p.z);g.rotation.y=p.a;g.visible=p.visible;for(const wheel of wheels)wheel.rotation.z=-t*R.speed/.13;});
  }
  // Soft steam has a real moving chimney origin and dissipates before leaving the tile.
  const puffGeometry=new THREE.IcosahedronGeometry(1,1);
  for(let i=0;i<14;i++){
    const material=new THREE.MeshBasicMaterial({color:0xe2e2ca,transparent:true,opacity:.25,depthWrite:false}),puff=mesh(s.root,puffGeometry,material,[0,0,0],[1,1,1]);puff.userData.dynamic=true;puff.castShadow=puff.receiveShadow=false;
    s.updates.push((t,dt,w)=>{const age=(t*.7+i/14)%1,emitted=valleyTrainState(t-age*1.7).cars[0];puff.visible=(emitted.x<R.backPortalX-.7||emitted.x>R.portalX+.15)&&emitted.x>R.maskX+.5&&emitted.x<12&&valleyTrainState(t).visible;puff.position.set(emitted.x+.47-age*(.32+w*.5),R.y+1.2+age*.95,railZ(emitted.x)+age*w*.16);puff.scale.setScalar(.09+age*.24);material.opacity=(1-age)*.28;});
  }

  // The gate lifts for the approaching train, then lowers after the last coach leaves.
  for(const side of [-1,1]){
    // Local +X points toward the railway on BOTH sides. Rotating local Z
    // positive lifts either arm upward; lowering closes toward the track.
    const k=Math.hypot(1,R.slope),x=11.1-side*R.slope*.85/k,z=railZ(11.1)+side*.85/k,y=h(x,z),post=group(s.root,[x,y,z],-Math.atan(R.slope)+side*Math.PI/2);box(post,[0,.35,0],[.11,.7,.11],0x92977b);
    const arm=group(post,[0,.68,0],0,true);arm.name='valley-crossing-arm';box(arm,[.4,0,0],[.8,.055,.06],0xdfd8b3);for(let j=0;j<4;j++)box(arm,[.1+j*.19,.002,.002],[.09,.06,.067],0xb48b6a);
    mesh(post,new THREE.CylinderGeometry(.075,.075,.16,10),0x737f69,[0,.68,0]).rotation.x=Math.PI/2;
    s.updates.push(t=>{arm.rotation.z=valleyCrossingAngle(t);});
  }
  for(const [i,x]of [7.5,8.25].entries()){
    const g=group(platform,[x-6.8,.03,.05],0,true);orb(g,[0,.48,0],[.055,.07,.05],0xc4b79a);box(g,[0,.3,0],[.11,.23,.08],i?0x9d9d79:0x859785);const legs=[];for(const side of [-1,1])legs.push(box(g,[side*.035,.11,0],[.035,.2,.04],0x707e6a));
    s.updates.push(t=>{g.position.x=x-6.8+Math.sin(t*.25+i)*.14;for(const [j,leg]of legs.entries())leg.rotation.x=Math.sin(t*2.2+i+j*Math.PI)*.15;});
  }
  s.updates.push((t,dt,w)=>{clock.value=t;wind.value=w;});
  bake(s.root);s.root.name='valley-railway';s.root.userData.details={homes:valleyPlots.length-1,stations:1,trees:trees.length,trainCars:stock.length,footbridges:valleyFootbridges.length,cycleSeconds:R.cycle};
  return s;
}
