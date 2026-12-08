import {createTrailNetwork} from './trail-network.js';
import {fishingHomes,fishingFixtures,fishingRoutes,siteDistance,homeLocal,islandDistance,islandHeight,homeBuiltDistance} from './fishing-layout.js';

export function createFishingNavigation(){
  const step=.22,nx=98,nz=91,x0=-10.7,z0=-11.2;
  const clearance=(x,z)=>Math.min(-islandDistance(x,z)-.25,...fishingHomes.map(p=>homeBuiltDistance(p,x,z)),...fishingFixtures.map(p=>siteDistance(p,x,z)));
  const grid=new Uint8Array(nx*nz),points=[];
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const p=[x0+i*step,z0+j*step];points.push(p);grid[j*nx+i]=clearance(...p)>.13?1:0;}
  function nearest(p){let best=-1,d=Infinity;for(let i=0;i<points.length;i++)if(grid[i]){const q=points[i],dd=(q[0]-p[0])**2+(q[1]-p[1])**2;if(dd<d){d=dd;best=i;}}return best;}
  function segmentClear(a,b){const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.08);for(let i=0;i<=n;i++){const t=i/(n||1);if(clearance(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)<.125)return false;}return true;}
  function route(from,to){
    const start=nearest(from),goal=nearest(to);if(start<0||goal<0)return [];
    const costs=new Float64Array(nx*nz).fill(Infinity),parent=new Int32Array(nx*nz).fill(-1),visited=new Uint8Array(nx*nz),open=[];
    const push=(id,f)=>{let i=open.length;open.push({id,f});while(i){const p=(i-1)>>1;if(open[p].f<=f)break;open[i]=open[p];i=p;}open[i]={id,f};};
    const pop=()=>{const head=open[0],last=open.pop();if(open.length){let i=0;while(i*2+1<open.length){let j=i*2+1;if(j+1<open.length&&open[j+1].f<open[j].f)j++;if(open[j].f>=last.f)break;open[i]=open[j];i=j;}open[i]=last;}return head.id;};
    const target=points[goal],heuristic=i=>Math.hypot(points[i][0]-target[0],points[i][1]-target[1]);costs[start]=0;push(start,heuristic(start));
    let found=false;
    while(open.length){const id=pop();if(visited[id])continue;visited[id]=1;if(id===goal){found=true;break;}const ix=id%nx,iz=Math.floor(id/nx);
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
        if(!dx&&!dz)continue;const x=ix+dx,z=iz+dz;if(x<0||x>=nx||z<0||z>=nz)continue;const next=z*nx+x;
        if(!grid[next]||visited[next]||dx&&dz&&(!grid[iz*nx+x]||!grid[z*nx+ix]))continue;
        const distance=Math.hypot(dx,dz)*step,dd=costs[id]+distance;if(dd>=costs[next])continue;costs[next]=dd;parent[next]=id;push(next,dd+heuristic(next));
      }
    }
    if(!found)return [];
    const raw=[];for(let i=goal;i>=0;i=parent[i])raw.push(points[i]);raw.reverse();const result=[raw[0]];
    for(let i=0;i<raw.length-1;){let j=raw.length-1;while(j>i+1&&!segmentClear(raw[i],raw[j]))j--;result.push(raw[j]);i=j;}
    return result;
  }
  const routes=[];
  for(const r of fishingRoutes){const p=[];for(let i=1;i<r.points.length;i++){const section=route(r.points[i-1],r.points[i]);if(section.length)p.push(...section.slice(p.length?1:0));}if(p.length>1)routes.push({width:Math.min(.65,r.width),points:p});}
  const main=routes.flatMap(r=>r.points),branches=[];
  for(const home of fishingHomes){
    const door=homeLocal(home,-home.w*.22,home.d/2+.22),porch=homeLocal(home,-home.w*.22,home.bounds[3]+.18);
    const connection=main.reduce((a,b)=>Math.hypot(a[0]-porch[0],a[1]-porch[1])<Math.hypot(b[0]-porch[0],b[1]-porch[1])?a:b);
    const p=route(porch,connection);if(p.length){p.unshift(door);const branch={width:.36,points:p};routes.push(branch);branches.push({home,route:branch});}
  }
  const paths=createTrailNetwork(routes,{blend:.3,clip:(x,z)=>Math.max(islandDistance(x,z)+.12,-Math.min(...fishingHomes.map(p=>homeBuiltDistance(p,x,z)),...fishingFixtures.map(p=>siteDistance(p,x,z,.08))))});
  // Use the actual collision-free polyline for the resident, not an unrelated
  // smooth curve that can cut through a cottage or a clothesline.
  const walkRoute=routes[2]?.points||routes[0].points;
  return {routes,paths,branches,walkRoute,clearance,height:islandHeight};
}
