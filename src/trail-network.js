import {CatmullRomCurve3,Vector3,BufferGeometry,Float32BufferAttribute} from 'three';

// Render the union of the entire path network, not overlapping ribbons.
// Soft unions round the worn inside corners where walkers cut across a fork.
export function createTrailNetwork(routes,{blend=.9,clip=null}={}){
  const buckets=new Map(),cell=2;
  routes.forEach((route,id)=>{
    const curve=new CatmullRomCurve3(route.points.map(([x,z])=>new Vector3(x,0,z)),false,'catmullrom',.22);
    const length=curve.getLength(),points=curve.getPoints(Math.max(8,Math.ceil(length/.18)));
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],radius=route.width*.5*(1+.035*Math.sin(i*.18+id));
      const segment={id,ax:a.x,az:a.z,dx:b.x-a.x,dz:b.z-a.z,radius};
      segment.length2=segment.dx**2+segment.dz**2||1;
      const pad=radius+blend+1;
      for(let x=Math.floor((Math.min(a.x,b.x)-pad)/cell);x<=Math.floor((Math.max(a.x,b.x)+pad)/cell);x++)
        for(let z=Math.floor((Math.min(a.z,b.z)-pad)/cell);z<=Math.floor((Math.max(a.z,b.z)+pad)/cell);z++){
          const key=`${x},${z}`;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(segment);
        }
    }
  });
  function distance(x,z){
    const segments=buckets.get(`${Math.floor(x/cell)},${Math.floor(z/cell)}`);
    if(!segments)return 5;
    const distances=new Map();
    for(const s of segments){
      const t=Math.max(0,Math.min(1,((x-s.ax)*s.dx+(z-s.az)*s.dz)/s.length2));
      const d=Math.hypot(x-s.ax-s.dx*t,z-s.az-s.dz*t)-s.radius;
      if(d<(distances.get(s.id)??Infinity))distances.set(s.id,d);
    }
    let value=Infinity;
    for(const d of distances.values()){
      if(!Number.isFinite(value)){value=d;continue;}
      const k=Math.max(0,blend-Math.abs(value-d))/blend;
      value=Math.min(value,d)-k*k*blend*.25;
    }
    return clip?Math.max(value,clip(x,z)):value;
  }
  function surface(height,{segments=180,offset=.055}={}){
    const step=25/segments,field=new Float32Array((segments+1)**2),heights=new Float64Array(field.length).fill(NaN),positions=[],boundary=[];
    for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++)field[j*(segments+1)+i]=distance(-12.5+i*step,-12.5+j*step);
    const world=p=>{
      if(p.world)return p.world;
      let y;
      if(p.index!==undefined){
        y=heights[p.index];if(Number.isNaN(y))heights[p.index]=y=height(p.x,p.z);
      }else y=height(p.x,p.z);
      return p.world=[p.x,y+offset,p.z];
    };
    function triangle(points){
      const polygon=[],crossings=[];
      for(let i=0;i<3;i++){
        const a=points[i],b=points[(i+1)%3];
        if(a.d<=0)polygon.push(a);
        if((a.d<=0)!==(b.d<=0)){
          const t=a.d/(a.d-b.d),p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};polygon.push(p);crossings.push(p);
        }
      }
      for(let i=1;i<polygon.length-1;i++)positions.push(...world(polygon[0]),...world(polygon[i]),...world(polygon[i+1]));
      if(crossings.length===2)boundary.push(...world(crossings[0]),...world(crossings[1]));
    }
    for(let j=0;j<segments;j++)for(let i=0;i<segments;i++){
      const index=j*(segments+1)+i;
      // Most cells are nowhere near a path. Avoid allocating four points and
      // clipping two polygons there, especially in finely sampled landscapes.
      if(field[index]>0&&field[index+1]>0&&field[index+segments+1]>0&&field[index+segments+2]>0)continue;
      const point=(dx,dz)=>{const index=(j+dz)*(segments+1)+i+dx;return {index,x:-12.5+(i+dx)*step,z:-12.5+(j+dz)*step,d:field[index]};};
      const a=point(0,0),b=point(1,0),c=point(0,1),d=point(1,1);
      triangle([a,c,b]);triangle([b,c,d]);
    }
    const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(positions,3));geometry.computeVertexNormals();
    const edges=new BufferGeometry();edges.setAttribute('position',new Float32BufferAttribute(boundary,3));
    return {geometry,edges};
  }
  return {distance,surface,contains:(x,z,padding=0)=>distance(x,z)<padding};
}
