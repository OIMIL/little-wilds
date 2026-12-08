// The town grows around three contour lanes, not a rectangular building grid.
// Dimensions are local architectural units; scale is baked before instancing.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export const townLanes=[
  {width:1.25,points:[[-.4,12.45],[-1.25,9.5],[-.7,7.2],[.1,5.5],[1.2,3.4],[1.6,1],[.5,-1.8],[-.8,-4],[.1,-6.3],[.5,-8.5]]},
  {width:.95,points:[[-11.7,-5.7],[-8,-5.45],[-4.5,-5.7],[-.3,-5.4],[4,-5.6],[7.5,-5.15],[11,-5.65]]},
  {width:1.05,points:[[-11.6,.3],[-8.7,.1],[-5,.5],[-1,0],[2,1],[5.6,.7],[9.7,1.25]]},
  {width:1.2,points:[[-11.5,6.3],[-8,5.8],[-4.5,5.35],[-1.4,5.1],[1.5,5.6],[5.5,6.4],[9.3,7]]}
];
export const towerSite={x:.5,z:-8.8,scale:.78};
export const squareSite={x:-.4,z:5.2,radius:2.05};
export function createVillageSites(){
  return [
    ['织布人家',-9.3,-8.7,3.4,3.1,3.2,.17,.61,'cottage','hip'],
    ['蓝顶邮局',-5.8,-8.9,3.8,3.2,3.7,.3,.61,'post','gable'],
    ['钟匠的窄屋',-2.65,-9.8,2.65,3.1,5.1,-.16,.59,'clockmaker','steep'],
    ['钟楼旅馆',4.1,-9.45,4.3,3.5,4.2,-.2,.63,'hall','mansard'],
    ['山顶石舍',8.55,-7.9,3.8,3.6,2.7,.38,.64,'cottage','hip'],
    ['铁匠铺',-9.2,-3.1,4.1,3.35,2.9,-.23,.61,'smith','gable'],
    ['蔷薇旅店',-5.1,-2.3,4.65,3.65,4.3,.26,.62,'inn','cross'],
    ['画家的家',4.75,-2.7,3.35,3.2,4.2,-.31,.62,'artist','steep'],
    ['山坡双拼屋',8.8,-2.55,3.45,3.5,3.6,-.32,.6,'duplex','cross'],
    ['炉边面包坊',-8.8,3.2,4.1,3.3,2.85,.19,.63,'bakery','gable'],
    ['转角杂货铺',-4.6,2.6,3.65,3.1,4.1,-.48,.62,'merchant','hip'],
    ['酿酒师的家',4.7,3.6,3.5,3.2,3.2,.2,.63,'vintner','cross'],
    ['菜园石屋',8.7,4.1,3.3,3,2.8,-.2,.58,'garden','hip'],
    ['果园石舍',-8.3,9.25,3.6,3.2,2.8,Math.PI-.43,.62,'cottage','hip'],
    ['小巷连排屋',-3.8,9.5,3,3.1,4.3,Math.PI-.18,.6,'rowhouse','steep'],
    ['花匠的小楼',1.75,9.2,3.2,3,3.4,Math.PI+.24,.59,'florist','cross'],
    ['洗衣人的家',6.6,9.8,3.7,3.4,2.65,Math.PI-.12,.6,'wash','hip']
  ].map(([name,x,z,w,d,h,angle,scale,kind,roof])=>({name,x,z,w,d,h,angle,scale,kind,roof}));
}
export function localPoint(site,x,z){
  const c=Math.cos(site.angle),s=Math.sin(site.angle);
  return {x:site.x+site.scale*(x*c+z*s),z:site.z+site.scale*(-x*s+z*c)};
}
export function footprintDistance(site,x,z,padding=0){
  const dx=x-site.x,dz=z-site.z,c=Math.cos(site.angle),s=Math.sin(site.angle);
  return Math.max(Math.abs(dx*c-dz*s)-site.w*site.scale/2-padding,Math.abs(dx*s+dz*c)-site.d*site.scale/2-padding);
}
export function townRelief(x,z){
  // Three broad shelves separated by sloped scarps; a side ravine gives the
  // parcel a second, lateral relief instead of one uniformly tilted surface.
  return Math.max(.18,.48+1.05*(1-smooth(6.5,8.5,z))+1.7*(1-smooth(-.8,1.4,z))+1.8*(1-smooth(-6.1,-4.1,z))
    +.21*Math.sin(x*.38+z*.22)+.17*Math.cos(z*.47)-.45*smooth(8.7,11.4,x));
}
export function createTownLand(sites=createVillageSites()){
  for(const p of sites)p.y=townRelief(p.x,p.z)+.07;
  return (x,z)=>{
    let y=townRelief(x,z);
    for(const p of sites){const blend=1-smooth(0,.9,footprintDistance(p,x,z,.22));y=y*(1-blend)+(p.y-.07)*blend;}
    const plaza=1-smooth(squareSite.radius,squareSite.radius+.8,Math.hypot(x-squareSite.x,z-squareSite.z));
    y=y*(1-plaza)+townRelief(squareSite.x,squareSite.z)*plaza;
    const tower=1-smooth(1.3,2.0,Math.hypot(x-towerSite.x,z-towerSite.z));
    return y*(1-tower)+townRelief(towerSite.x,towerSite.z)*tower;
  };
}
