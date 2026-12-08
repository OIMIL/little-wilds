const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;

export const valleyRail=Object.freeze({slope:-.06,intercept:-2.48,y:1.8,gauge:.46,portalX:-6.35,backPortalX:-10.45,maskX:-12.5,endX:12.5,bridgeStart:-3.8,bridgeEnd:3.0,cycle:38,speed:1.45});
export const railZ=x=>valleyRail.intercept+valleyRail.slope*x;
export const valleyTunnel=Object.freeze({radius:.76,spring:valleyRail.y+.64,floor:valleyRail.y-.32,segments:20,outerRadius:1.12,portalProjection:.32,portalDepth:.50});
export function valleyTunnelShade(x){return smooth(valleyRail.backPortalX,valleyRail.backPortalX+.65,x)*(1-smooth(valleyRail.portalX-.65,valleyRail.portalX,x));}
// A finite bore, not an open-bottomed cutter through the approach hillside.
// Its ends sit behind the projecting masonry and its floor keeps the bank toe.
export function valleyTunnelPlanes(){
  const k=Math.sqrt(1+valleyRail.slope**2),r=valleyTunnel.radius,c=valleyRail.intercept/k;
  const planes=[[1,0,0,-valleyRail.backPortalX+.12],[-1,0,0,valleyRail.portalX+.12],[0,1,0,-valleyTunnel.floor+.02],[-valleyRail.slope/k,0,1/k,r-c],[valleyRail.slope/k,0,-1/k,r+c]];
  for(let i=0;i<valleyTunnel.segments;i++){
    const a=(i+.5)*Math.PI/valleyTunnel.segments,co=Math.cos(a),sn=Math.sin(a);
    planes.push([co*valleyRail.slope/k,-sn,-co/k,r*Math.cos(Math.PI/valleyTunnel.segments/2)+co*c+sn*valleyTunnel.spring]);
  }
  return planes;
}
const riverKnots=[[-12.5,-.2],[-9,1.0],[-6,1.4],[-3,.7],[0,-.45],[3,-1.3],[5.5,-.9],[8,0],[12.5,.8]];
export function riverX(z){
  let i=0;while(i<riverKnots.length-2&&z>riverKnots[i+1][0])i++;
  const a=riverKnots[i],b=riverKnots[i+1],before=riverKnots[Math.max(0,i-1)],after=riverKnots[Math.min(riverKnots.length-1,i+2)];
  const span=b[0]-a[0],t=clamp((z-a[0])/span,0,1),m0=(b[1]-before[1])/(b[0]-before[0]),m1=(after[1]-a[1])/(after[0]-a[0]);
  return (2*t**3-3*t*t+1)*a[1]+(t**3-2*t*t+t)*span*m0+(-2*t**3+3*t*t)*b[1]+(t**3-t*t)*span*m1;
}
export const riverWidth=z=>.68+.10*Math.sin(z*.37+1)+.07*Math.cos(z*.61);
export const riverDistance=(x,z)=>Math.abs(x-riverX(z))/Math.sqrt(1+((riverX(z+.02)-riverX(z-.02))/.04)**2);
export const riverWave=(x,z,t,w=.38)=>.055+Math.sin(z*2.7-x*.9-t*1.8)*(.009+w*.009)+Math.sin(z*5.2+t*1.1)*.005;

export const valleyRidge=Object.freeze([[-10.0,-1.5,4.8,4.3],[-8.5,-3.3,6.0,4.6],[-7.0,-3.0,5.8,4.1],[-5.9,-5.9,5.2,3.8],[-4.4,-7.5,4.1,3.3],[-3.1,-9.2,2.8,2.6]].map(Object.freeze));
export const valleyCrags=Object.freeze([
  [[-11,-1.5],[-10.7,-2.7],[-9.8,-3.0],[-9,-2.5],[-8.8,-1.3],[-9.5,.1],[-10.4,.3]],
  [[-9.6,-3.6],[-9.1,-4.4],[-8.1,-4.5],[-7.3,-3.8],[-7.3,-2.8],[-8,-2],[-8.8,-2.6]],
  [[-7.7,-2.4],[-7.2,-2.5],[-6.6,-1.9],[-6.9,-.8],[-7.6,-.2],[-8,-1.2]],
  [[-7,-5.0],[-6.6,-6.2],[-5.8,-6.7],[-5,-6.1],[-4.9,-5.2],[-5.8,-4.3],[-6.4,-4.2]],
  [[-5.2,-7.8],[-4.6,-8.5],[-3.7,-8],[-3.3,-7.2],[-3.9,-6.5],[-4.8,-6.8]],
  [[-4.7,-5.6],[-3.9,-5.5],[-3.3,-4.8],[-3.6,-3.9],[-4.5,-4.0],[-5,-4.7]]
].map(p=>Object.freeze(p.map(Object.freeze))));
function mountain(x,z){
  let crest=0;
  for(let i=1;i<valleyRidge.length;i++){
    const a=valleyRidge[i-1],b=valleyRidge[i],dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
    const distance=Math.hypot(x-mix(a[0],b[0],t),z-mix(a[1],b[1],t)),width=mix(a[3],b[3],t);
    crest=Math.max(crest,mix(a[2],b[2],t)*Math.max(0,1-distance/width)**1.25);
  }
  const ribs=(.19*Math.sin(x*2.1+z*.8)+.16*Math.abs(Math.sin(z*1.8-x*.65)))*smooth(.5,3,crest);
  // The rock massif is fully inside the tile, with a low wooded skirt.
  return Math.max(0,crest+ribs)*smooth(0,.9,12.5-Math.max(Math.abs(x),Math.abs(z)));
}
function landscape(x,z){
  const land=.96+.12*Math.sin(x*.31+z*.22)+mountain(x,z);
  const water=riverDistance(x,z)/riverWidth(z);
  return mix(-.34,land,smooth(.63,1.95,water));
}
function railGround(x,z){
  let y=landscape(x,z);
  const lateral=Math.abs(z-railZ(x))/Math.sqrt(1+valleyRail.slope**2);
  // Two approach cuttings stop at the portal faces; the ridge above the bore
  // remains intact. The visible surface is physically cut open by the builder.
  const outside=1-smooth(valleyRail.backPortalX-.08,valleyRail.backPortalX+.08,x)+smooth(valleyRail.portalX-.08,valleyRail.portalX+.08,x);
  // The whole stone mouth has a level forecourt. Narrow cuttings used to
  // leave soil inside the arch, which became a torn triangular hole on carving.
  const cutting=(1-smooth(valleyTunnel.outerRadius+.08,valleyTunnel.outerRadius+.62,lateral))*clamp(outside,0,1);
  if(x<valleyRail.bridgeStart||x>valleyRail.bridgeEnd)y=mix(y,valleyRail.y-.32,cutting);
  else y=Math.min(y,mix(y,valleyRail.y-.52,cutting));
  return y;
}

const plots=[
  {id:'station',x:5.8,z:-4.85,w:2.4,d:1.3,h:1.25,a:0,kind:'station'},
  {id:'inn',x:6.0,z:1.8,w:2.2,d:1.7,h:1.95,a:-.06,kind:'timber'},
  {id:'cottage',x:10.25,z:2.1,w:2.0,d:1.7,h:1.9,a:.05,kind:'timber'},
  {id:'orchard',x:10.3,z:-1.0,w:1.5,d:1.2,h:1.1,a:-.08,kind:'gable'},
  {id:'farm',x:5.0,z:9.15,w:1.65,d:1.25,h:.95,a:.06,kind:'farm'},
  {id:'tall-house',x:7.0,z:-8.4,w:2.2,d:1.6,h:1.95,a:0,kind:'tower-house'},
  {id:'hill-house',x:10.6,z:-8.1,w:1.65,d:1.45,h:2.0,a:-.06,kind:'gable'},
  {id:'forester',x:-1.8,z:-9.4,w:1.4,d:1.25,h:1.15,a:.1,kind:'farm'},
  {id:'goods',x:3.9,z:-9.3,w:1.5,d:1.2,h:1.2,a:.06,kind:'goods'}
];
export function valleyLocal(p,x,z){const c=Math.cos(p.a),s=Math.sin(p.a);return [p.x+c*x+s*z,p.z-s*x+c*z];}
export function valleyPlotDistance(p,x,z,pad=0){const dx=x-p.x,dz=z-p.z,c=Math.cos(p.a),s=Math.sin(p.a);return Math.max(Math.abs(c*dx-s*dz)-p.w/2-pad,Math.abs(s*dx+c*dz)-p.d/2-pad);}
export const valleyPlots=plots.map(p=>Object.freeze({...p,y:p.kind==='station'?valleyRail.y-.12:Math.max(.98,railGround(p.x,p.z))}));
export function valleyHeight(x,z){
  const ground=railGround(x,z);let y=ground;
  for(const p of valleyPlots){const d=valleyPlotDistance(p,x,z,.18);if(d<=0)return p.y;if(d<.45)y=mix(y,p.y,1-smooth(0,.45,d));}
  return y;
}
export const valleyTrails=[
  {width:.55,points:[[12.5,5.6],[10,5.2],[7.3,4.1],[4.5,4.8],[2.3,5.3],[0,5.1],[-2.8,5],[-4.3,3.1],[-6.7,3.6],[-8.7,5.4],[-11.6,4.6]]},
  {width:.53,points:[[12.5,-9.6],[10.8,-10.8],[8.4,-10.7],[6.1,-10],[4.8,-8.5],[5,-6.4],[7.3,-5.8],[9.4,-5.3],[11.4,-4.7],[12.5,-4.4]]},
  {width:.48,points:[[11.4,-4.7],[11.1,-2.6],[11.3,-.1],[12.5,.7]]},
  {width:.37,points:[[5.35,-4.12],[5.35,-3.65]]},
  {width:.4,points:[[5.8,-5.6],[5,-6.4]]},
  {width:.4,points:[[5.7,2.8],[5.7,3.6],[4.5,4.8]]},
  {width:.4,points:[[10.0,3.1],[10.0,5.2]]},
  {width:.38,points:[[10.05,-.3],[10,.4],[11.25,.55],[12.5,.7]]},
  {width:.4,points:[[4.7,9.9],[4,10.2],[3.3,8.6],[3.3,6.8],[3.7,5.1]]},
  {width:.42,points:[[6.5,-7.5],[7.4,-6.6],[7.3,-5.8]]},
  {width:.4,points:[[10.4,-7.3],[10.6,-6.8],[9.4,-5.3]]},
  {width:.38,points:[[-2,-8.6],[-2.4,-7.2],[0,-7.2],[2.9,-7.2],[4.4,-7.4],[4.8,-8.5]]},
  {width:.37,points:[[3.9,-8.65],[4.4,-7.4]]},
  {width:.32,points:[[-11.8,8.4],[-9.8,6.9],[-8.7,5.4],[-9,2.9],[-11.1,1.6],[-11.6,-1],[-10.7,-1.8],[-11.3,-4.6],[-9.5,-6.9],[-7.8,-7.8],[-6.3,-9.8],[-3.8,-10.9],[-2.4,-7.2]]}
];
export const valleyFootbridges=[{z:5,x:riverX(5),length:3.2,width:.72},{z:-7.2,x:riverX(-7.2),length:3.1,width:.62}];

export const valleyTrainCars=Object.freeze([
  {kind:'engine',length:1.8,offset:0},
  {kind:'tender',length:1.05,offset:1.96},
  {kind:'coach',length:1.9,offset:3.18},
  {kind:'coach',length:1.9,offset:5.25},
  {kind:'coach',length:1.9,offset:7.32}
].map(Object.freeze));
export function valleyTrainState(time){
  const phase=((time+8)%valleyRail.cycle+valleyRail.cycle)%valleyRail.cycle;
  const nose=-14.1+phase*valleyRail.speed;
  const tangent=Math.sqrt(1+valleyRail.slope**2);
  const cars=valleyTrainCars.map(car=>{
    const x=nose-(car.offset+car.length/2)/tangent;
    return {...car,x,z:railZ(x),y:valleyRail.y,a:-Math.atan(valleyRail.slope),visible:x+car.length/(2*tangent)>valleyRail.maskX&&x-car.length/(2*tangent)<valleyRail.endX};
  });
  return {phase,nose,cars,visible:cars.some(car=>car.visible)};
}
export function valleyCrossingAngle(time){
  const state=valleyTrainState(time),tail=state.cars.at(-1),tailEnd=tail.x-tail.length/(2*Math.sqrt(1+valleyRail.slope**2));
  // Raised means open for the train; lower only after the last coach exits.
  const open=smooth(6.6,8.4,state.nose)*(1-smooth(valleyRail.endX+.15,valleyRail.endX+1.6,tailEnd));
  return Math.PI*.48*open;
}

// Grazing stays within the two fenced paddocks, even at their open entrances.
export const valleyPens=Object.freeze([
  {minX:4,maxX:8,minZ:5.8,maxZ:8.1},
  {minX:8.8,maxX:11.8,minZ:6.2,maxZ:11.7}
].map(Object.freeze));
export function valleySheepClear(x,z,radius,pen,others=[],ignore=null){
  return x>pen.minX+radius&&x<pen.maxX-radius&&z>pen.minZ+radius&&z<pen.maxZ-radius
    &&Math.hypot(x-6.6,z-6.7)>.67+radius
    &&others.every(a=>a===ignore||Math.hypot(x-a.x,z-a.z)>radius+a.radius+.025);
}
export function createValleyFlock(agents,random){
  const angleDifference=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  for(const a of agents)Object.assign(a,{radius:a.scale*1.04,gait:0,moving:false,goal:null,wait:random()*4,distance:0});
  function tick(dt){
    // Bounded integration prevents tunnelling after a suspended browser frame.
    for(let remaining=clamp(dt,0,.5);remaining>1e-8;){const step=Math.min(remaining,1/60);remaining-=step;
      for(const a of agents){
        a.moving=false;
        if(!a.goal){a.wait-=step;if(a.wait>0)continue;
          for(let n=0;n<35;n++){
            const x=mix(a.pen.minX+.32,a.pen.maxX-.32,random()),z=mix(a.pen.minZ+.32,a.pen.maxZ-.32,random());
            if(Math.hypot(x-a.x,z-a.z)>.35&&valleySheepClear(x,z,a.radius,a.pen,agents,a)){a.goal={x,z};break;}
          }
          if(!a.goal){a.wait=.8;continue;}
        }
        const dx=a.goal.x-a.x,dz=a.goal.z-a.z,d=Math.hypot(dx,dz),desired=Math.atan2(dx,dz),delta=angleDifference(desired,a.angle);
        a.angle+=clamp(delta,-step*2,step*2);
        if(Math.abs(delta)>.12)continue; // Feet turn first; bodies never slide sideways.
        const travel=Math.min(d,a.speed*step),x=a.x+Math.sin(a.angle)*travel,z=a.z+Math.cos(a.angle)*travel;
        if(!valleySheepClear(x,z,a.radius,a.pen,agents,a)){a.goal=null;a.wait=.7+random()*1.4;continue;}
        a.x=x;a.z=z;a.distance+=travel;a.gait+=travel/a.scale*4.6;a.moving=travel>1e-6;
        if(d<.025){a.goal=null;a.wait=2+random()*6;}
      }
    }
  }
  return {tick,agents};
}
