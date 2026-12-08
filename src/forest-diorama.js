import * as THREE from 'three';
import {mesh,toon,box,sphere,ico,gradient} from './main.js';
import {createForestLayout,forestHeight,creekX,creekWidth,creekLevel,cabinSite,cabinY,forestPathX,inCabinClearing} from './forest-layout.js';

const TAU=Math.PI*2,Y=new THREE.Vector3(0,1,0),clamp=THREE.MathUtils.clamp;
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const mix=THREE.MathUtils.lerp;
let seed=488313;
const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const R=(a,b)=>a+(b-a)*rand(),pick=a=>a[Math.floor(rand()*a.length)];

function needleSpray(){
  // One flattened, ragged spruce twig: overlapping pairs of tapering needles.
  // Instanced around real boughs, these reveal sky between branches at close range.
  const a=[];
  for(let i=0;i<6;i++){
    const y=i*.135,width=.39*(1-i*.11);
    for(const sign of [-1,1]){
      a.push(0,y,0,sign*width,y+.17,.008,sign*width*.75,y+.27,.012);
      a.push(0,y,0,sign*width*.75,y+.27,.012,0,y+.26,0);
    }
  }
  a.push(-.018,.62,0,.018,.62,0,0,1.03,.005);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(a,3));g.computeVertexNormals();return g;
}
function roughRock(){
  const g=new THREE.IcosahedronGeometry(1,1),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=1+.12*Math.sin(x*6+y*5-z*7)+.065*Math.cos(y*9+x*4);
    p.setXYZ(i,x*n,y*n,z*n);
  }
  g.computeVertexNormals();return g;
}
function stoneBlock(){
  const shape=new THREE.Shape();shape.moveTo(-.43,-.5);shape.lineTo(.42,-.5);shape.lineTo(.5,-.4);shape.lineTo(.5,.41);shape.lineTo(.41,.5);shape.lineTo(-.42,.5);shape.lineTo(-.5,.39);shape.lineTo(-.5,-.42);shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{depth:.86,bevelEnabled:true,bevelThickness:.05,bevelSize:.035,bevelSegments:1});g.translate(0,0,-.43);return g;
}

export function createBorealForest(kit){
  seed=488313;const s=kit.entry(),layout=createForestLayout(),pools=new Map();
  const uniforms={uForestTime:{value:0},uForestWind:{value:.38}};
  const sprayG=needleSpray(),barkG=new THREE.CylinderGeometry(.65,1,1,5,1),rockG=roughRock(),stoneG=stoneBlock();
  const dummy=new THREE.Object3D(),matrix=new THREE.Matrix4();
  const leafMat=toon(0xffffff,{side:THREE.DoubleSide}).clone(),barkMat=toon(0xffffff).clone();
  const windHeader=`
    uniform float uForestTime;
    uniform float uForestWind;
    attribute vec4 aTree;
    attribute float aCavity;
    varying float vCavity;
    vec3 bendForest(vec3 p) {
      float q = aTree.w > 0.01 ? clamp((p.y-aTree.y)/aTree.w,0.0,1.0) : 0.0;
      float broad = sin(uForestTime*.83+aTree.x*.25+aTree.z*.32);
      float flutter = sin(uForestTime*2.8+p.x*4.1+p.z*2.3)*.009;
      float sway = (broad*.11+flutter)*uForestWind*q*q;
      p.x += sway; p.z += sway*.43;
      return p;
    }
  `;
  function windShader(shader){
    Object.assign(shader.uniforms,uniforms);shader.vertexShader=windHeader+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCavity=aCavity;');
    shader.fragmentShader='varying float vCavity;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=vCavity;');
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      vec4 mvPosition=vec4(transformed,1.0);
      #ifdef USE_INSTANCING
        mvPosition=instanceMatrix*mvPosition;
      #endif
      mvPosition.xyz=bendForest(mvPosition.xyz);
      mvPosition=modelViewMatrix*mvPosition;
      gl_Position=projectionMatrix*mvPosition;
    `);
    shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`
      #if defined(USE_ENVMAP) || defined(DISTANCE) || defined(USE_SHADOWMAP) || defined(USE_TRANSMISSION) || NUM_SPOT_LIGHT_COORDS > 0
        vec4 worldPosition=vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          worldPosition=instanceMatrix*worldPosition;
        #endif
        worldPosition.xyz=bendForest(worldPosition.xyz);
        worldPosition=modelMatrix*worldPosition;
      #endif
    `);
  }
  barkMat.onBeforeCompile=windShader;barkMat.customProgramCacheKey=()=> 'boreal-bark-volume-v2';
  leafMat.onBeforeCompile=shader=>{
    windShader(shader);
    // Macro normals read the canopy as one volume, while a small contribution
    // from each needle preserves detail without full-strength speckled lighting.
    shader.vertexShader='varying vec3 vCanopyNormal;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <defaultnormal_vertex>',`#include <defaultnormal_vertex>
      vec3 crownOffset=instanceMatrix[3].xyz-aTree.xyz;
      crownOffset.y=.38;
      vCanopyNormal=normalize(mat3(modelViewMatrix)*normalize(crownOffset));
    `);
    shader.fragmentShader='varying vec3 vCanopyNormal;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(mix(normal,normalize(vCanopyNormal),.84));');
  };
  leafMat.customProgramCacheKey=()=> 'boreal-canopy-volume-v2';
  const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});depth.onBeforeCompile=windShader;depth.customProgramCacheKey=()=> 'boreal-tree-depth-v1';
  function group(parent,pos=[0,0,0],angle=0){const g=new THREE.Group();g.position.set(...pos);g.rotation.y=angle;parent.add(g);return g;}
  function stamp(name,geometry,material,parent,pos,scale,color,rotation=[0,0,0],tree=null,quaternion=null,cavity=1){
    if(!pools.has(name))pools.set(name,{geometry,material,items:[],wind:!!tree});
    parent.updateWorldMatrix(true,false);dummy.position.set(...pos);dummy.scale.set(...scale);dummy.rotation.set(...rotation);if(quaternion)dummy.quaternion.copy(quaternion);dummy.updateMatrix();matrix.multiplyMatrices(parent.matrixWorld,dummy.matrix);
    pools.get(name).items.push({matrix:matrix.clone(),color:new THREE.Color(color),cavity,tree:tree?[tree.x,tree.y,tree.z,tree.height]:[0,0,0,0]});
  }
  const rock=(p,pos,scale,color=0x899485,rotation=[0,0,0])=>stamp('rock',rockG,toon(0xffffff),p,pos,scale,color,rotation);
  const moss=(p,pos,scale,color=0x829965,rotation=[0,0,0])=>stamp('moss',ico,toon(0xffffff),p,pos,scale,color,rotation);
  const stone=(p,pos,scale,color=0xb0b5a4)=>stamp('stone',stoneG,toon(0xffffff),p,pos,scale,color);
  const wood=(p,pos,scale,color=0x7c7056,rotation=[0,0,0])=>stamp('wood',box,toon(0xffffff),p,pos,scale,color,rotation);
  function branch(parent,a,b,r0,r1,color,tree=null){
    const aa=V(...a),bb=V(...b),q=new THREE.Quaternion().setFromUnitVectors(Y,bb.clone().sub(aa).normalize());
    stamp(tree?'branches':'logs',barkG,tree?barkMat:toon(0xffffff),parent,aa.clone().add(bb).multiplyScalar(.5).toArray(),[r0,aa.distanceTo(bb),r1],color,[0,0,0],tree,q);
  }
  // Relief includes two ridges, gullies, rock shelves and a wet, descending creek bed.
  const stoneColor=new THREE.Color(0x8b9691),needleColor=new THREE.Color(0x7e8764),mossColor=new THREE.Color(0x91a172);
  kit.terrain(s,forestHeight,[0x667956,0x9ba976],[0x616c4c,0x8e8c73,0xa4a190,0x777d70],{
    layersFollowRelief:true,segments:168,castShadow:true,cutawayShadow:false,
    paint:(x,y,z,c)=>{
      const slope=Math.hypot(forestHeight(x+.15,z)-forestHeight(x-.15,z),forestHeight(x,z+.15)-forestHeight(x,z-.15))/.3;
      const pattern=.5+.3*Math.sin(x*1.6+z*.7)*Math.cos(z*1.9-x*.3);
      c.copy(needleColor).lerp(mossColor,pattern);
      if(slope>1.1)c.lerp(stoneColor,clamp((slope-1.1)*.8,0,.9));
      if(Math.abs(x-creekX(z))<creekWidth(z)+.18)c.lerp(stoneColor,.65);
      let cover=0;for(const tree of layout.trees){const d2=(x-tree.x)**2+(z-tree.z)**2;if(d2<5)cover+=Math.exp(-d2/(tree.radius*tree.radius*1.3))*.21;}
      c.multiplyScalar(1-Math.min(.3,cover));
    }
  });
  kit.grass(s,forestHeight,(x,z)=>Math.abs(x-creekX(z))>creekWidth(z)+.12&&!inCabinClearing(x,z,.1),14000,0x879b69,.19);

  // All trees are spruce/fir forms. Each one grows its own irregular whorls,
  // crooked trunk, pendant boughs, lateral shoots and broken lower branches.
  let branchCount=0;
  for(const tree of layout.trees){
    seed=tree.seed;const g=group(s.root,[tree.x,tree.y,tree.z]),h=tree.height;
    const trunkRadius=h*(tree.age==='young'?.016:.021),start=tree.crownStart;
    const pos=t=>[tree.leanX*t*t+Math.sin(t*5+tree.phase)*.035*t,h*t,tree.leanZ*t*t];
    for(let i=0;i<6;i++)branch(g,pos(i/6),pos((i+1)/6),trunkRadius*(1-i/7),trunkRadius*(1-(i+1)/7),pick([0x766f58,0x827962,0x6b705a]),tree);
    for(let j=0;j<4;j++){
      const a=tree.phase+j*Math.PI/2,root=[Math.sin(a)*R(.18,.4),.03,Math.cos(a)*R(.18,.4)];branch(g,root,[0,.4,0],trunkRadius*.8,trunkRadius*.5,0x78765c,tree);
    }
    const levels=Math.round(h*1.35+7),azimuth=R(0,TAU),patch=Math.sin(tree.x*.33+tree.z*.16)*.015;
    const tone=new THREE.Color().setHSL(.39+R(-.018,.018),.29+R(0,.08),.51+tree.tone*.48+patch,THREE.SRGBColorSpace);
    for(let level=0;level<levels;level++){
      const q=(level+.15)/levels,t=start+(1-start)*q,whorl=3+Math.floor(R(0,3)),y=t*h;
      for(let j=0;j<whorl;j++){
        if(rand()<.11)continue;
        const a=azimuth+level*2.39996+j*TAU/whorl+R(-.27,.27);
        const length=tree.radius*Math.pow(1-q,.72)*R(.72,1.2),drop=(.08+R(.02,.15))*length;
        const base=pos(t);base[1]+=R(-.055,.055);
        const p1=[base[0]+Math.sin(a)*length*.53,y-drop*.28,base[2]+Math.cos(a)*length*.53];
        const end=[base[0]+Math.sin(a)*length,y-drop,base[2]+Math.cos(a)*length];
        branch(g,base,p1,Math.max(.007,trunkRadius*.33*(1-q)),.012,0x73745b,tree);
        branch(g,p1,end,.011,.006,0x788265,tree);branchCount++;
        for(let k=0;k<3;k++)for(const side of [-1,1]){
          if(rand()<.055)continue;
          const f=.23+k*.27,p=[mix(base[0],end[0],f),mix(base[1],end[1],f),mix(base[2],end[2],f)];
          const aa=a+side*R(.58,1.05),dir=V(Math.sin(aa),-.25-R(0,.22),Math.cos(aa)).normalize();
          const orient=new THREE.Quaternion().setFromUnitVectors(Y,dir);orient.multiply(new THREE.Quaternion().setFromAxisAngle(Y,R(-.28,.28)));
          const lengthScale=(.2+length*.34)*(1-k*.12),widthScale=(.22+length*.35)*(1-k*.1);
          const c=tone.clone().multiplyScalar(R(.99,1.015)+R(-.004,.004)+R(-.004,.004));
          stamp('needles',sprayG,leafMat,g,p,[widthScale,lengthScale,1],c,[0,0,0],tree,orient,.73+.19*f+.08*q);
        }
        const orient=new THREE.Quaternion().setFromUnitVectors(Y,V(Math.sin(a),-.07,Math.cos(a)).normalize());
        stamp('needles',sprayG,leafMat,g,[end[0],end[1],end[2]],[.21,.25,1],tone.clone().multiplyScalar(1.065),[0,0,0],tree,orient,.97);
      }
    }
    // Short vertical leaders and sparse, bare lower limbs interrupt the outline.
    stamp('needles',sprayG,leafMat,g,pos(.9),[.22,h*.12,1],tone.clone().multiplyScalar(1.1),[0,tree.phase,0],tree);
    for(let j=0;j<(tree.age==='old'?7:3);j++){
      const t=R(.12,start),a=R(0,TAU),len=R(.2,.5);branch(g,pos(t),[Math.sin(a)*len,h*t-.05,Math.cos(a)*len],.018,.01,0x77735d,tree);
    }
  }
  seed=75912;

  // Rock outcrops follow the steeper terrain; moss accumulates on upper faces.
  for(let i=0;i<170;i++){
    const x=R(-12.1,12.1),z=R(-12.1,12.1);if(inCabinClearing(x,z,.2))continue;
    const d=Math.abs(x-creekX(z)),size=d<1.2?R(.1,.28):R(.14,.52),y=forestHeight(x,z);
    rock(s.root,[x,y+size*.1,z],[size*R(.7,1.5),size*.75,size*R(.7,1.2)],pick([0x8e9990,0x768983,0xa2ac9d]),[R(-.4,.4),R(0,TAU),R(-.3,.3)]);
    if(i%3!==0)moss(s.root,[x-.04,y+size*.56,z],[size*.82,size*.2,size*.7],pick([0x748b57,0x8b9b66,0x9aa971]));
  }
  for(const [x,z,scale]of [[-7,-6,1.25],[8.8,-5,1.15],[8,-1.5,.8],[-8.8,0,.9]]){
    for(let k=0;k<5;k++){const xx=x+R(-.7,.7),zz=z+R(-.7,.7);rock(s.root,[xx,forestHeight(xx,zz)-.04,zz],[scale*R(.6,1.2),scale*R(.45,1),scale*R(.5,1)],pick([0x8b9690,0xa1aaa0,0x7f8d88]),[R(-.3,.3),R(0,TAU),R(-.2,.2)]);}
  }

  // The stream is a continuous sloped ribbon. Water and foam travel through
  // shallow pools and two cascades rather than sitting on a horizontal plane.
  const waterPositions=[],waterUV=[],waterIndices=[],rows=230,cols=6;
  for(let i=0;i<=rows;i++){
    const z=-12.5+i*25/rows;
    for(let j=0;j<=cols;j++){
      const f=j/cols*2-1,x=creekX(z)+f*creekWidth(z);waterPositions.push(x,creekLevel(z),z);waterUV.push(j/cols,i/rows);
      if(i<rows&&j<cols){const n=i*(cols+1)+j;waterIndices.push(n,n+cols+1,n+1,n+1,n+cols+1,n+cols+2);}
    }
  }
  const waterG=new THREE.BufferGeometry();waterG.setAttribute('position',new THREE.Float32BufferAttribute(waterPositions,3));waterG.setAttribute('uv',new THREE.Float32BufferAttribute(waterUV,2));waterG.setIndex(waterIndices);waterG.computeVertexNormals();
  const waterMat=new THREE.MeshToonMaterial({color:0x739d99,gradientMap:gradient,transparent:true,opacity:.86,side:THREE.DoubleSide});
  const flowTime={value:0};waterMat.onBeforeCompile=shader=>{shader.uniforms.uFlow=flowTime;shader.vertexShader='varying vec2 vRiver;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRiver=uv;');shader.fragmentShader='uniform float uFlow; varying vec2 vRiver;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float wave=sin(vRiver.y*380.0-uFlow*5.0+sin(vRiver.x*17.0)*.9);
    float edge=pow(abs(vRiver.x*2.0-1.0),7.0);
    diffuseColor.rgb*=.94+wave*.045;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.86,.74),edge*.23);
  `);};
  const waterMesh=mesh(waterG,waterMat,s.root);waterMesh.castShadow=false;
  const foamP=[],foam=[];
  for(let i=0;i<135;i++){
    const z=R(-12.5,12.5),side=R(-.85,.85),len=R(.025,.15);foam.push({z,side,len});
    foamP.push(0,0,0,0,0,0);
  }
  const foamG=new THREE.BufferGeometry();foamG.setAttribute('position',new THREE.Float32BufferAttribute(foamP,3));const foamLines=new THREE.LineSegments(foamG,new THREE.LineBasicMaterial({color:0xd5e1c6,transparent:true,opacity:.46}));s.root.add(foamLines);
  s.updates.push(t=>{flowTime.value=t;const p=foamG.attributes.position;for(let i=0;i<foam.length;i++){const f=foam[i],z=(f.z+12.5+t*.24)%25-12.5,x=creekX(z)+f.side*creekWidth(z);p.setXYZ(i*2,x,creekLevel(z)+.026,z);p.setXYZ(i*2+1,x+.018,creekLevel(z+f.len)+.027,z+f.len);}p.needsUpdate=true;});
  const dropG=new THREE.BufferGeometry(),dp=new Float32Array(90*3);dropG.setAttribute('position',new THREE.BufferAttribute(dp,3));s.root.add(new THREE.Points(dropG,new THREE.PointsMaterial({color:0xd3e4d1,size:.022,transparent:true,opacity:.7})));
  s.updates.push(t=>{for(let i=0;i<90;i++){const z=i%2?-3.65:6.22,k=(t*.8+i*.071)%1;dp[i*3]=creekX(z)+Math.sin(i*2.4)*creekWidth(z)*.7;dp[i*3+1]=creekLevel(z)+.2-k*.3;dp[i*3+2]=z+k*.35;}dropG.attributes.position.needsUpdate=true;});

  // A fine trail and a single narrow plank bridge establish a human scale.
  const pathP=[];
  for(let i=0;i<75;i++){
    const z=6.75+i*(12.5-6.75)/75,nz=z+(12.5-6.75)/75,x=forestPathX(z),nx=forestPathX(nz),w=.13;
    pathP.push(x-w,forestHeight(x-w,z)+.022,z,nx-w,forestHeight(nx-w,nz)+.022,nz,x+w,forestHeight(x+w,z)+.022,z,x+w,forestHeight(x+w,z)+.022,z,nx-w,forestHeight(nx-w,nz)+.022,nz,nx+w,forestHeight(nx+w,nz)+.022,nz);
  }
  const pathG=new THREE.BufferGeometry();pathG.setAttribute('position',new THREE.Float32BufferAttribute(pathP,3));pathG.computeVertexNormals();mesh(pathG,toon(0xa8a080,{side:THREE.DoubleSide}),s.root).castShadow=false;
  const bz=3.6,bx=creekX(bz),by=creekLevel(bz)+.36;
  for(let i=0;i<11;i++)wood(s.root,[bx-.85+i*.17,by,bz],[.155,.065,.44],i%3?0x97896b:0xa79b7a);
  for(const zz of [bz-.17,bz+.17])branch(s.root,[bx-.96,by-.1,zz],[bx+.96,by-.1,zz],.05,.05,0x756f54);

  // Split fallen trunks, exposed end grain, snapped branches and old stumps.
  for(const [x,z,angle,len]of [[-6,9,.6,2.2],[7,4,1.2,2.7],[-6.2,-3,.3,2.2],[.3,-7.8,2,2],[9.5,8,1.7,1.8],[-8,2.6,1.2,1.8]]){
    const a=V(x,forestHeight(x,z)+.11,z),ex=x+Math.sin(angle)*len,ez=z+Math.cos(angle)*len,b=V(ex,forestHeight(ex,ez)+.12,ez),dir=b.clone().sub(a).normalize(),q=new THREE.Quaternion().setFromUnitVectors(Y,dir);
    branch(s.root,a.toArray(),b.toArray(),.14,.13,0x74705a);
    for(const end of [a,b]){
      const disk=mesh(new THREE.CircleGeometry(.13,12),toon(0xb8a17b),s.root,end.toArray());disk.quaternion.setFromUnitVectors(V(0,0,1),dir);
      for(const radius of [.05,.09,.12]){const ring=mesh(new THREE.TorusGeometry(radius,.004,3,18),toon(0x8b8062),s.root,end.clone().addScaledVector(dir,.003).toArray());ring.quaternion.copy(disk.quaternion);}
    }
    for(let j=0;j<5;j++){const p=a.clone().lerp(b,(j+1)/6);moss(s.root,[p.x-.025,p.y+.11,p.z],[.15,.04,.13],0x81965f);if(j%2===0)branch(s.root,p.toArray(),[p.x+.12,p.y+.21,p.z-.08],.035,.02,0x78715a);}
  }
  for(let i=0;i<15;i++){
    const x=R(-11,11),z=R(-11,11);if(Math.abs(x-creekX(z))<1||inCabinClearing(x,z))continue;const y=forestHeight(x,z),g=group(s.root,[x,y,z]);
    mesh(new THREE.CylinderGeometry(.13,.18,.25,8),toon(0x7a7860),g,[0,.1,0]);mesh(new THREE.CircleGeometry(.135,9),toon(0xb0a07d),g,[0,.23,0]).rotation.x=-Math.PI/2;
    for(let j=0;j<3;j++){const a=j*TAU/3;branch(g,[0,.1,0],[Math.sin(a)*.3,.01,Math.cos(a)*.3],.055,.02,0x7a7860);}
  }

  // Moss cushions, low shrubs and dozens of articulated fern rosettes.
  for(let i=0;i<1900;i++){
    const x=R(-12.3,12.3),z=R(-12.3,12.3);if(Math.abs(x-creekX(z))<creekWidth(z)+.05||inCabinClearing(x,z,.03))continue;
    const y=forestHeight(x,z),k=R(.06,.22);moss(s.root,[x,y+.035,z],[k*1.7,k*.35,k],pick([0x778852,0x8c9b63,0x9ba871,0x6f8454]));
    if(i%3===0)wood(s.root,[x,y+.045,z],[.005,.006,R(.035,.085)],0x98916d,[0,R(0,TAU),0]);
  }
  for(let i=0;i<185;i++){
    const x=R(-11.8,11.8),z=R(-11.8,11.8);if(Math.abs(x-creekX(z))<creekWidth(z)+.14||inCabinClearing(x,z,.15))continue;
    const y=forestHeight(x,z),g=group(s.root,[x,y,z]),k=R(.13,.28);
    for(let j=0;j<7;j++){
      const a=j*TAU/7+R(-.3,.3),q=new THREE.Quaternion().setFromUnitVectors(Y,V(Math.sin(a),.45,Math.cos(a)).normalize());
      stamp('ferns',sprayG,toon(0xffffff,{side:THREE.DoubleSide}),g,[0,.04,0],[k*.9,k*1.8,1],pick([0x769554,0x91a961,0x7f9d5b]),[0,0,0],null,q);
    }
  }
  for(let i=0;i<56;i++){
    const x=R(-11,11),z=R(-11,11);if(Math.abs(x-creekX(z))<1||inCabinClearing(x,z))continue;const y=forestHeight(x,z),k=R(.035,.065);
    mesh(new THREE.CylinderGeometry(k*.28,k*.38,k*1.4,5),toon(0xc1b69a),s.root,[x,y+k*.7,z]);mesh(sphere,toon(i%4?0xb39b77:0x9d7767),s.root,[x,y+k*1.5,z],[k,k*.46,k]);
  }

  // Detailed stone forester's cottage, scaled down to a tiny inhabited clearing.
  const cabin=group(s.root,[cabinSite.x,cabinY,cabinSite.z],-.08);cabin.scale.setScalar(.42);
  const w=3.45,d=3.75,h=2.45;
  mesh(box,toon(0x858c7d),cabin,[0,h/2,0],[w,h,d]);
  for(let face=0;face<4;face++){
    const wall=group(cabin,[0,0,0],face*Math.PI/2),width=face%2?d:w,depth=face%2?w/2:d/2;
    for(let row=0;row<10;row++)for(let j=0;j<Math.ceil(width/.43);j++){
      const x=-width/2+.2+j*.43+(row%2)*.12;if(x>width/2-.07)continue;
      stone(wall,[x,.12+row*.245,depth],[R(.33,.4),R(.19,.22),R(.1,.17)],pick([0xaab1a0,0xb9bba9,0x9da796,0xc1bfaa,0xa1ab9c]));
    }
  }
  for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])for(let i=0;i<7;i++)stone(cabin,[x,.17+i*.34,z],[i%2?.33:.5,.3,i%2?.5:.33],0xbfc1ac);
  const rise=1.5;
  for(const sign of [-1,1]){
      const angle=Math.atan2(rise,d/2+.25),roof=mesh(box,toon(0x756a52),cabin,[0,h+rise/2,sign*(d/4+.125)],[w+.5,.14,Math.hypot(d/2+.25,rise)],true);roof.rotation.x=sign*angle;
    for(let row=0;row<10;row++)for(let j=0;j<13;j++){
      const q=(row+.5)/10,xx=-w/2-.1+j*.3,zz=sign*(d/2+.25)*(1-q),yy=h+rise*q;
      wood(cabin,[xx,yy+.08,zz],[.29,.065,.33],pick([0x8b785b,0xa08b68,0x928360,0x7d7659]),[sign*angle,0,R(-.025,.025)]);
      if(rand()<.13)moss(cabin,[xx,yy+.13,zz],[.16,.06,.17],0x899967);
    }
    wood(cabin,[0,h+rise+.06,0],[w+.6,.14,.17],0x728678);
    const triangle=new THREE.BufferGeometry();triangle.setAttribute('position',new THREE.Float32BufferAttribute([sign*w/2,h,-d/2,sign*w/2,h,d/2,sign*w/2,h+rise,0],3));triangle.computeVertexNormals();mesh(triangle,toon(0xa6ad9b,{side:THREE.DoubleSide}),cabin);
  }
  // Door and windows have actual frames, inset glass, sill stones and open shutters.
  wood(cabin,[-.72,.83,d/2+.09],[.82,1.65,.16],0x405d57);
  for(let i=0;i<5;i++)wood(cabin,[-1.04+i*.16,.82,d/2+.18],[.025,1.52,.035],0x708675);
  mesh(new THREE.TorusGeometry(.07,.015,4,10),toon(0xb1a46d),cabin,[-.47,.87,d/2+.2]);
  const glassMat=new THREE.MeshToonMaterial({color:0x456564,gradientMap:gradient,emissive:0xe3bb79,emissiveIntensity:.05});s.glow.push(glassMat);
  function cabinWindow(parent,x,y,z){
    wood(parent,[x,y,z],[.9,.95,.15],0x62715e);mesh(box,glassMat,parent,[x,y,z+.1],[.68,.74,.035]);
    wood(parent,[x,y,z+.14],[.045,.8,.04],0x8a8970);wood(parent,[x,y,z+.14],[.75,.045,.04],0x8a8970);
    for(const sign of [-1,1]){wood(parent,[x+sign*.6,y,z+.12],[.24,.91,.07],0x6d8b7d,[0,sign*.25,0]);for(let j=0;j<6;j++)wood(parent,[x+sign*.6,y-.35+j*.13,z+.17],[.22,.04,.04],0x8ca18a);}
    stone(parent,[x,y-.55,z+.03],[1.3,.16,.45],0xb8bca7);
  }
  cabinWindow(cabin,.8,1.45,d/2+.06);const side=group(cabin,[w/2+.05,0,0],Math.PI/2);cabinWindow(side,.2,1.5,0);
  for(let j=0;j<3;j++)stone(cabin,[-.7,-.05-j*.12,d/2+.23+j*.2],[1.1+j*.22,.13,.55],0xadb3a0);
  const chimney=group(cabin,[-.9,h+.85,-.5]);mesh(box,toon(0xa5ab97),chimney,[0,.65,0],[.53,1.3,.58]);
  for(let i=0;i<5;i++)for(let j=0;j<2;j++)stone(chimney,[-.13+j*.27,.12+i*.25,.32],[.23,.2,.12],pick([0xadb29b,0xbfc0a8,0x9ba58e]));
  stone(chimney,[0,1.37,0],[.75,.17,.8],0xb6b8a2);mesh(box,toon(0x4e5f53),chimney,[0,1.48,0],[.45,.07,.5]);
  for(let j=0;j<13;j++){const log=mesh(new THREE.CylinderGeometry(.09,.1,.8,6),toon(j%2?0x8e8060:0x776e53),cabin,[-1.9+(j%3)*.18,.1+Math.floor(j/3)*.16,1.25]);log.rotation.x=Math.PI/2;}
  const lampMat=new THREE.MeshToonMaterial({color:0xb5b899,emissive:0xedc57e,emissiveIntensity:.05});s.glow.push(lampMat);mesh(box,lampMat,cabin,[-1.45,1.82,d/2+.23],[.18,.3,.16]);
  kit.lamp(s,cabin,[-1,1.7,d/2+.7],1.7);

  const mistCanvas=document.createElement('canvas');mistCanvas.width=mistCanvas.height=128;const ctx=mistCanvas.getContext('2d'),radial=ctx.createRadialGradient(64,64,0,64,64,64);radial.addColorStop(0,'rgba(255,255,255,.42)');radial.addColorStop(.45,'rgba(255,255,255,.17)');radial.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=radial;ctx.fillRect(0,0,128,128);const mistTexture=new THREE.CanvasTexture(mistCanvas);
  for(let i=0;i<7;i++){
    const mat=new THREE.SpriteMaterial({map:mistTexture,color:0xd4e1d5,transparent:true,opacity:.18,depthWrite:false}),sprite=new THREE.Sprite(mat);sprite.scale.set(5.8,1.1,1);s.root.add(sprite);
    s.updates.push((t,dt,wind,night)=>{const z=-10+i*3.15;sprite.position.set(creekX(z)+Math.sin(t*.08+i)*.65,creekLevel(z)+.7,z);mat.opacity=.16+night*.06+Math.sin(t*.2+i)*.025;});
  }
  for(let i=0;i<7;i++){
    const mat=new THREE.SpriteMaterial({map:mistTexture,color:0xe0e0ca,transparent:true,opacity:.25,depthWrite:false}),p=new THREE.Sprite(mat);s.root.add(p);
    s.updates.push((t,dt,wind)=>{const k=(t*.13+i/7)%1;p.position.set(cabinSite.x-.36+k*wind*.9,cabinY+2.3+k*1.5,cabinSite.z-.21+k*.14);p.scale.setScalar(.13+k*.5);mat.opacity=(1-k)*.34;});
  }
  const fliesG=new THREE.BufferGeometry(),fliesP=new Float32Array(70*3);fliesG.setAttribute('position',new THREE.BufferAttribute(fliesP,3));const flies=new THREE.Points(fliesG,new THREE.PointsMaterial({color:0xe6dca4,size:.045,transparent:true,opacity:0,depthWrite:false}));s.root.add(flies);
  s.updates.push((t,dt,wind,night)=>{flies.material.opacity=night*.85;for(let i=0;i<70;i++){const z=Math.sin(i*2.71)*10,x=creekX(z)+Math.cos(i*1.87)*1.3;fliesP[i*3]=x+Math.sin(t*.4+i)*.23;fliesP[i*3+1]=forestHeight(x,z)+.3+(Math.sin(t*.7+i)+1)*.18;fliesP[i*3+2]=z+Math.cos(t*.35+i)*.23;}fliesG.attributes.position.needsUpdate=true;});
  s.updates.push((t,dt,wind)=>{uniforms.uForestTime.value=t;uniforms.uForestWind.value=wind;});
  for(const {geometry,material,items,wind} of pools.values()){
    const g=geometry.clone();if(wind){const roots=new Float32Array(items.length*4),cavity=new Float32Array(items.length);items.forEach((a,i)=>{roots.set(a.tree,i*4);cavity[i]=a.cavity;});g.setAttribute('aTree',new THREE.InstancedBufferAttribute(roots,4));g.setAttribute('aCavity',new THREE.InstancedBufferAttribute(cavity,1));}
    const im=new THREE.InstancedMesh(g,material,items.length);items.forEach((a,i)=>{im.setMatrixAt(i,a.matrix);im.setColorAt(i,a.color);});im.castShadow=im.receiveShadow=true;if(wind)im.customDepthMaterial=depth;im.computeBoundingSphere();s.root.add(im);
  }
  kit.batchStatic(s);
  s.root.userData.forest={trees:layout.trees.length,branches:branchCount,needleSprays:pools.get('needles').items.length,cabinWidth:cabinSite.w,creekFalls:2};
  return s;
}
