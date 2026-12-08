import * as THREE from 'three';
import {celRamp} from './art-direction.js';

// Fine, porous boughs rather than stacked solid cones. All details are instanced
// by material, keeping five botanical silhouettes inexpensive to render.
export function createValleyVegetation(root,sites,clock,wind,random){
  const pools=new Map(),dummy=new THREE.Object3D(),Y=new THREE.Vector3(0,1,0),TAU=Math.PI*2;
  const between=(a,b)=>a+(b-a)*random(),v=p=>new THREE.Vector3(...p);
  const twig=[];
  for(let j=0;j<5;j++){const y=j*.16,w=.34*(1-j*.15);for(const side of [-1,1])twig.push(0,y,0,side*w,y+.18,.025,side*w*.65,y+.32,0);}
  twig.push(-.02,.67,0,.02,.67,0,0,1.0,.01);
  const needles=new THREE.BufferGeometry();needles.setAttribute('position',new THREE.Float32BufferAttribute(twig,3));needles.computeVertexNormals();
  const cluster=new THREE.IcosahedronGeometry(1,1),bark=new THREE.CylinderGeometry(.6,1,1,6);
  const leaf=new THREE.BufferGeometry();leaf.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,-.28,.22,.07,0,.55,0,0,0,0,0,.55,0,.28,.22,-.02],3));leaf.computeVertexNormals();
  const header=`uniform float uValleyClock;uniform float uValleyWind;attribute vec4 aValleyTree;
    vec3 valleyBend(vec3 p){float q=clamp((p.y-aValleyTree.y)/aValleyTree.w,0.,1.);
      float sway=sin(uValleyClock*.9+aValleyTree.x*.8+aValleyTree.z*.6)*uValleyWind*.075*q*q;
      p.x+=sway;p.z+=sway*.35;return p;}`;
  function bend(shader){
    Object.assign(shader.uniforms,{uValleyClock:clock,uValleyWind:wind});shader.vertexShader=header+'\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`vec4 mvPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        mvPosition=instanceMatrix*mvPosition;
      #endif
      mvPosition.xyz=valleyBend(mvPosition.xyz);mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;`);
    shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`vec4 worldPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        worldPosition=instanceMatrix*worldPosition;
      #endif
      worldPosition.xyz=valleyBend(worldPosition.xyz);worldPosition=modelMatrix*worldPosition;`);
  }
  const material=new THREE.MeshToonMaterial({color:0xffffff,gradientMap:celRamp,side:THREE.DoubleSide});material.onBeforeCompile=bend;material.customProgramCacheKey=()=> 'valley-botanical-wind-v1';
  const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});depth.onBeforeCompile=bend;depth.customProgramCacheKey=()=> 'valley-botanical-depth-v1';
  function stamp(key,geometry,tree,pos,scale,color,rotation=[0,0,0],quaternion=null){
    if(!pools.has(key))pools.set(key,{geometry,items:[]});
    dummy.position.set(tree.x+pos[0],tree.y+pos[1],tree.z+pos[2]);dummy.scale.set(...scale);dummy.rotation.set(...rotation);if(quaternion)dummy.quaternion.copy(quaternion);dummy.updateMatrix();
    pools.get(key).items.push({matrix:dummy.matrix.clone(),color:new THREE.Color(color),tree});
  }
  function branch(tree,a,b,r,color=0x7b8065){const A=v(a),B=v(b),q=new THREE.Quaternion().setFromUnitVectors(Y,B.clone().sub(A).normalize());stamp('bark',bark,tree,A.clone().add(B).multiplyScalar(.5).toArray(),[r,A.distanceTo(B),r],color,[0,0,0],q);}
  const counts={spruce:0,pine:0,birch:0,oak:0,poplar:0};
  for(const tree of sites){
    const k=tree.size,H=k*(tree.kind==='poplar'?2.1:tree.kind==='pine'?1.95:1.8),phase=between(0,TAU),lean=between(-.07,.07)*k;
    tree.height=H;counts[tree.kind]++;
    const centre=t=>[lean*t*t,H*t,Math.sin(t*4+phase)*.025*t];
    for(let j=0;j<5;j++)branch(tree,centre(j/5),centre((j+1)/5),k*.065*(1-j*.17),tree.kind==='birch'?0xd0d2b9:0x7b7c62);
    for(let j=0;j<3;j++){const a=phase+j*TAU/3;branch(tree,[Math.sin(a)*k*.16,-.03,Math.cos(a)*k*.16],[0,H*.16,0],k*.045);}
    if(tree.kind==='spruce'||tree.kind==='pine'){
      const pine=tree.kind==='pine',levels=pine?5:8,start=pine?.43:.24;
      for(let j=0;j<levels;j++){
        const t=start+(1-start-.07)*j/levels,width=k*(pine?.55:.48)*Math.pow(1-j/levels,.68),arms=pine?5:6;
        for(let a=0;a<arms;a++){
          const az=phase+a*TAU/arms+j*2.1+between(-.14,.14),length=width*between(.7,1.13),base=centre(t),end=[base[0]+Math.sin(az)*length,base[1]-(pine?.02:.13)*length,base[2]+Math.cos(az)*length];
          branch(tree,base,end,k*.018*(1-j/levels*.7));
          for(let n=0;n<3;n++){
            const q=.33+n*.3,p=base.map((value,i)=>THREE.MathUtils.lerp(value,end[i],q)),angle=az+(n%2?-.4:.4),tone=new THREE.Color(pine?0x879b70:0x6e8a6d).multiplyScalar(between(.9,1.18));
            stamp('needles',needles,tree,p,[k*(pine?.56:.43)*(1-j/levels*.55),k*.50*(1-j/levels*.65),k*.45],tone,[-.6,angle,.75]);
            stamp('needles',needles,tree,p,[k*.34,k*.38,k*.34],tone,[.55,angle+1.3,-.4]);
          }
        }
      }
      stamp('needles',needles,tree,centre(.84),[k*.3,H*.2,k*.3],0x91a67b,[0,phase,0]);
      for(let j=0;j<3;j++){const a=phase+j*2.4;branch(tree,centre(.2+j*.06),[Math.sin(a)*k*.22,H*(.15+j*.06),Math.cos(a)*k*.22],k*.012);}
    }else{
      const narrow=tree.kind==='poplar',birch=tree.kind==='birch',boughs=narrow?10:7;
      for(let j=0;j<boughs;j++){
        const az=phase+j*2.39996,t=.4+j/boughs*.45,r=k*(narrow?.18:birch?.40:.44)*between(.7,1.05),tip=[Math.sin(az)*r,H*t,Math.cos(az)*r];
        branch(tree,centre(t*.72),tip,k*(birch?.018:.026),birch?0xbec6ac:0x7c8065);
        for(let n=0;n<4;n++){
          const a=az+n*2.4,sz=k*(narrow?.16:birch?.19:.235)*between(.8,1.1),p=[tip[0]+Math.sin(a)*sz*.6,tip[1]+(n%2)*sz*.7,tip[2]+Math.cos(a)*sz*.6],tone=new THREE.Color(narrow?0x7f9869:birch?0x9dad78:0x8da279).multiplyScalar(between(.9,1.12));
          stamp('leaf-clusters',cluster,tree,p,[sz,sz*(narrow?1.4:.9),sz*.85],tone,[between(-.3,.3),a,.1]);
          // Individual leaves break up the crown edge at close range.
          for(let l=0;l<3;l++)stamp('leaves',leaf,tree,[p[0]+Math.sin(a+l*2)*sz*.8,p[1]+sz*.1,p[2]+Math.cos(a+l*2)*sz*.8],[sz*.6,sz*.8,sz*.6],tone,[between(-.8,.8),a+l*2,between(-1,1)]);
        }
      }
      if(birch)for(let j=0;j<9;j++)stamp('bark-marks',cluster,tree,[lean*.1,H*(.12+j*.07),k*.047],[k*.045,k*.009,k*.012],0x737f68,[0,j*.8,0]);
    }
  }
  for(const [key,{geometry,items}]of pools){
    const g=geometry.clone(),roots=new Float32Array(items.length*4);items.forEach((item,i)=>roots.set([item.tree.x,item.tree.y,item.tree.z,item.tree.height],i*4));g.setAttribute('aValleyTree',new THREE.InstancedBufferAttribute(roots,4));
    const inst=new THREE.InstancedMesh(g,material,items.length);inst.name='valley-vegetation-'+key;inst.userData.dynamic=true;
    items.forEach((item,i)=>{inst.setMatrixAt(i,item.matrix);inst.setColorAt(i,item.color);});inst.castShadow=inst.receiveShadow=true;inst.customDepthMaterial=depth;inst.computeBoundingSphere();root.add(inst);
  }
  root.userData.vegetation={species:counts,instances:[...pools.values()].reduce((n,p)=>n+p.items.length,0)};
}
