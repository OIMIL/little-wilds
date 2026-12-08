import * as THREE from 'three';
import {sampleFishingWater,fishingSurfCycle} from './water-motion.js';

// March the signed shore field rather than projecting radial spokes: the
// fishing harbour is concave, so radial foam missed part of its real waterline.
export function shoreSegments(distance,limit=12.34,step=.24){
  const count=Math.ceil(limit*2/step),stride=limit*2/count,segments=[];
  const normal=(x,z)=>{const dx=distance(x+.02,z)-distance(x-.02,z),dz=distance(x,z+.02)-distance(x,z-.02),len=Math.hypot(dx,dz)||1;return {x,z,nx:dx/len,nz:dz/len};};
  for(let j=0;j<count;j++)for(let i=0;i<count;i++){
    const x=-limit+i*stride,z=-limit+j*stride,corners=[[x,z],[x+stride,z],[x+stride,z+stride],[x,z+stride]],values=corners.map(p=>distance(...p)),crossings=[];
    for(let edge=0;edge<4;edge++){
      const next=(edge+1)%4;if((values[edge]<0)===(values[next]<0))continue;
      let a=corners[edge],b=corners[next],va=values[edge];
      for(let k=0;k<9;k++){const m=[(a[0]+b[0])/2,(a[1]+b[1])/2],v=distance(...m);if((v<0)===(va<0)){a=m;va=v;}else b=m;}
      crossings.push(normal((a[0]+b[0])/2,(a[1]+b[1])/2));
    }
    for(let k=1;k<crossings.length;k+=2)segments.push([crossings[k-1],crossings[k]]);
  }
  return segments;
}

function foamFade(material,round=false){
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float foamAlpha;varying float vFoamAlpha;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFoamAlpha=foamAlpha;');
    shader.fragmentShader='varying float vFoamAlpha;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>\ndiffuseColor.a*=vFoamAlpha;${round?'if(length(gl_PointCoord-vec2(.5))>.5)discard;':''}\nif(diffuseColor.a<.025)discard;`);
  };
  material.customProgramCacheKey=()=>`shore-foam-fade-${round?'droplet':'ribbon'}-v1`;
  return material;
}

export function createFishingSurf(root,distance,ground){
  const group=new THREE.Group();group.name='fishing-layered-surf';group.userData.dynamic=true;root.add(group);
  const segments=shoreSegments(distance),ribbons=[];
  for(const kind of ['crest','wash'])for(let layer=0;layer<2;layer++){
    const count=segments.length*4,p=new THREE.Float32BufferAttribute(new Float32Array(count*3),3),alpha=new THREE.Float32BufferAttribute(new Float32Array(count),1),normals=new Float32Array(count*3),indices=[];
    for(let i=0;i<count;i++)normals[i*3+1]=1;
    for(let i=0;i<segments.length;i++){const n=i*4;indices.push(n,n+1,n+2,n+2,n+1,n+3);}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',p);geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));geometry.setAttribute('foamAlpha',alpha);geometry.setIndex(indices);
    const material=foamFade(new THREE.MeshBasicMaterial({color:kind==='crest'?0xeef4e9:0xddebe1,side:THREE.DoubleSide,transparent:true,opacity:kind==='crest'?.95:.82,depthWrite:false}));
    const mesh=new THREE.Mesh(geometry,material);mesh.name=`fishing-surf-${kind}-${layer}`;mesh.userData.dynamic=true;mesh.userData.noInk=true;mesh.frustumCulled=false;mesh.renderOrder=kind==='crest'?3:2;group.add(mesh);
    ribbons.push({kind,layer,p,alpha,material});
  }
  const fringeGeometry=new THREE.CircleGeometry(1,7);fringeGeometry.rotateX(-Math.PI/2);
  const fringe=new THREE.InstancedMesh(fringeGeometry,new THREE.MeshBasicMaterial({color:0xe6efe4,transparent:true,opacity:.56,depthWrite:false,side:THREE.DoubleSide}),segments.length),dummy=new THREE.Object3D();
  fringe.name='fishing-foam-fringe';fringe.frustumCulled=false;fringe.userData.noInk=true;fringe.renderOrder=4;group.add(fringe);
  const count=180,positions=new THREE.Float32BufferAttribute(new Float32Array(count*3),3),alpha=new THREE.Float32BufferAttribute(new Float32Array(count),1),geometry=new THREE.BufferGeometry();geometry.setAttribute('position',positions);geometry.setAttribute('foamAlpha',alpha);
  const spray=new THREE.Points(geometry,foamFade(new THREE.PointsMaterial({color:0xe9f0e5,size:.06,transparent:true,opacity:.82,depthWrite:false}),true));spray.name='fishing-shore-spray';spray.frustumCulled=false;group.add(spray);
  function update(t,dt,wind=.38){
    for(const {kind,layer,p,alpha}of ribbons){
      for(let i=0;i<segments.length;i++)for(let end=0;end<2;end++){
        const b=segments[i][end],wave=fishingSurfCycle(b.x,b.z,t,wind,layer);
        for(let side=0;side<2;side++){
          const offset=kind==='crest'?wave.offset+(side?1:-1)*wave.width:(side?.12+wave.impact*.62:-.025-wave.impact*.09);
          const x=b.x+b.nx*offset,z=b.z+b.nz*offset,index=i*4+side*2+end,water=sampleFishingWater(x,z,t,wind).height;
          // A tiny real clearance prevents coplanar flicker without floating
          // foam. Wash can climb the shallow beach, then drain back off it.
          p.setXYZ(index,Math.max(-12.46,Math.min(12.46,x)),Math.max(water,ground(x,z))+.028+(kind==='crest'?.006:0),Math.max(-12.46,Math.min(12.46,z)));
          const fade=kind==='crest'?wave.crestAlpha*(side?.46:1):wave.impact*wave.exposure*wave.broken*(side?.08:.78);
          alpha.setX(index,Math.abs(x)>12.46||Math.abs(z)>12.46?0:fade);
        }
      }
      p.needsUpdate=alpha.needsUpdate=true;
    }
    for(let i=0;i<count;i++){
      const b=segments[(i*37)%segments.length][i%2],wave=fishingSurfCycle(b.x,b.z,t,wind,i%2),age=(wave.phase-.64)/.27,life=Math.max(0,Math.min(1,age));
      const x=b.x+b.nx*(.025+life*.28),z=b.z+b.nz*(.025+life*.28),lift=Math.sin(life*Math.PI)*(.13+wind*.18)*wave.exposure;
      positions.setXYZ(i,x,Math.max(sampleFishingWater(x,z,t,wind).height,ground(x,z))+.045+lift,z);
      alpha.setX(i,age>0&&age<1&&wave.exposure>.55&&Math.abs(x)<12.46&&Math.abs(z)<12.46?(1-life)*wave.exposure*wave.broken:0);
    }
    positions.needsUpdate=alpha.needsUpdate=true;
    for(let i=0;i<segments.length;i++){
      const b=segments[i][0],a=fishingSurfCycle(b.x,b.z,t,wind,0),c=fishingSurfCycle(b.x,b.z,t,wind,1),wave=a.impact>c.impact?a:c;
      const x=b.x+b.nx*(.06+wave.impact*.27),z=b.z+b.nz*(.06+wave.impact*.27),size=(.045+wave.impact*.15)*wave.exposure*wave.broken;
      dummy.position.set(x,Math.max(sampleFishingWater(x,z,t,wind).height,ground(x,z))+.048,z);
      dummy.rotation.y=i*2.39;dummy.scale.set(size,1,size*(.65+.25*Math.sin(i*1.7)));dummy.updateMatrix();fringe.setMatrixAt(i,dummy.matrix);
    }
    fringe.instanceMatrix.needsUpdate=true;
  }
  const day=new THREE.Color(),night=new THREE.Color(0x687e8b);
  function light(n){
    for(const {material,kind}of ribbons)material.color.copy(day.setHex(kind==='crest'?0xeef4e9:0xddebe1)).lerp(night,n*.86);
    fringe.material.color.copy(day.setHex(0xe6efe4)).lerp(night,n*.86);spray.material.color.copy(day.setHex(0xe9f0e5)).lerp(night,n*.86);
  }
  update(0,0,.38);return {group,segments,update,light};
}
