// Geometry shared by the visible fence and the flock's ground-plane navigation.
// Sheep and their complete fold are two thirds of the previous size, centred
// on the same patch of foreground hillside.
export const meadowSheepScale = 2 / 3;
export const meadowFoldScale = 2 / 3;
export const meadowFold = { minX: 3.083333, maxX: 9.416667, minZ: 3.675, maxZ: 9.375, gateZ: 5.975, gateWidth: 2 };
const f = meadowFold;
export const meadowGateLeaf = [[f.minX-.055,f.gateZ-f.gateWidth/2],[f.minX-.8,f.gateZ-f.gateWidth/2-.6]];
export const meadowFence = [
  [[f.minX, f.minZ], [f.maxX, f.minZ]],
  [[f.maxX, f.minZ], [f.maxX, f.maxZ]],
  [[f.maxX, f.maxZ], [f.minX, f.maxZ]],
  [[f.minX, f.minZ], [f.minX, f.gateZ - f.gateWidth / 2]],
  [[f.minX, f.gateZ + f.gateWidth / 2], [f.minX, f.maxZ]],
  [[-11, -11], [4, -11]]
];
export const meadowObstacles = [
  { x: -5.3, z: -5, radius: 1.3 },
  ...[[8.7,-8.9,.4],[10.5,-7.7,.32],[6.9,-9.9,.34],[-10.2,-7.8,.32],[-9,-9.6,.34],
    [11.3,1,.55],[-9.3,6.5,.55],[5.4,-3,.42],[-2.2,-9.7,.5],
    [-10.2,4.5,.8],[10.5,-.2,.6],[-8.9,-1.9,.65],[6.2,-10.8,.5],
    [-7.15,-4.15,.85],[4.183333,8.708333,.533333],[7.216667,2.941667,.24],[7.65,2.875,.24],[8.05,2.975,.24]].map(([x,z,radius])=>({x,z,radius}))
];
export const meadowHomes = [[-1,1.4],[1,-2.5],[5,-.5],[-1.8,7.6],[8.6,-2.8],[3.7,-4.9],[-1,4.3],[-2.4,-1.6],
  [9,-5.7],[5.2,-7],[-.7,-5.4],[-.2,10],[-8.7,8.1],[-7.45,4.9],[-2.8,9.8],[6.9,-.1],[-1.2,-7.7],[10.1,-4.3]];
// Irregular, staggered berths read as a resting flock rather than a grid. The
// angles are deliberately unrelated to the gate direction so the sheep do not
// finish the gathering animation in matching poses.
export const meadowBerths = [
  [3.82,4.49,.42],[5.05,4.59,5.54],[6.27,4.53,2.31],[7.49,4.62,4.88],[8.73,4.51,1.64],
  [3.82,5.72,3.92],[5.05,5.82,.08],[6.27,5.76,5.18],[7.49,5.85,2.72],[8.73,5.74,.91],
  [3.82,6.95,4.34],[5.05,7.05,3.38],[6.27,6.99,.27],[7.49,7.08,5.91],[8.73,6.97,1.19],
  [6.27,8.22,4.57],[7.49,8.31,2.08],[8.73,8.20,5.25]
].map(([x,z,angle])=>({x,z,angle})).sort((a,b)=>b.x-a.x||Math.abs(b.z-f.gateZ)-Math.abs(a.z-f.gateZ));
export function pointSegmentDistance(x,z,a,b) {
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}
export function insideMeadowFold(x,z,padding=0) {return x>f.minX-padding&&x<f.maxX+padding&&z>f.minZ-padding&&z<f.maxZ+padding;}
export const meadowSheepGap=.025*meadowSheepScale;
export function sheepRadius(scale) {return scale*1.08+.035*meadowSheepScale;}
export function meadowClear(x,z,radius,others=[],ignore=null) {
  if(Math.abs(x)>12.1-radius||Math.abs(z)>12.1-radius)return false;
  if(meadowFence.some(([a,b])=>pointSegmentDistance(x,z,a,b)<radius+.075*meadowFoldScale))return false;
  if(pointSegmentDistance(x,z,...meadowGateLeaf)<radius+.055*meadowFoldScale)return false;
  if(meadowObstacles.some(o=>Math.hypot(x-o.x,z-o.z)<radius+o.radius))return false;
  return !others.some(s=>s!==ignore&&Math.hypot(x-s.x,z-s.z)<radius+s.radius+meadowSheepGap);
}
export function meadowSegmentClear(a,b,radius,others=[],ignore=null) {
  const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.12));
  for(let i=0;i<=steps;i++){const t=i/steps;if(!meadowClear(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,radius,others,ignore))return false;}
  return true;
}

// Small A* grid. Every edge is swept with the sheep's full body radius; diagonal
// movement cannot cut a fence corner. Other sheep are temporary obstacles.
const GRID=.43, LOW=-11.4, SIZE=54;
const gridPoint=id=>({x:LOW+(id%SIZE)*GRID,z:LOW+Math.floor(id/SIZE)*GRID});
function route(start,goal,radius,others,ignore) {
  if(meadowSegmentClear(start,goal,radius,others,ignore))return [{...goal}];
  const nearest=p=>Math.max(0,Math.min(SIZE-1,Math.round((p-LOW)/GRID)));
  const visited=new Uint8Array(SIZE*SIZE),cost=new Float64Array(SIZE*SIZE).fill(Infinity),parent=new Int32Array(SIZE*SIZE).fill(-1),open=[];
  const heuristic=p=>Math.hypot(p.x-goal.x,p.z-goal.z);
  const push=(id,score)=>{let i=open.length;open.push({id,score});while(i>0){const k=(i-1)>>1;if(open[k].score<=score)break;open[i]=open[k];i=k;}open[i]={id,score};};
  const pop=()=>{const top=open[0],last=open.pop();if(open.length){let i=0;while(i*2+1<open.length){let j=i*2+1;if(j+1<open.length&&open[j+1].score<open[j].score)j++;if(open[j].score>=last.score)break;open[i]=open[j];i=j;}open[i]=last;}return top.id;};
  // Start at a visible nearby free cell, even when the nearest cell would fall
  // into a fence's clearance margin.
  const ix=nearest(start.x),iz=nearest(start.z);
  for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
    const x=ix+dx,z=iz+dz;if(x<0||x>=SIZE||z<0||z>=SIZE)continue;
    const id=z*SIZE+x,p=gridPoint(id);if(!meadowSegmentClear(start,p,radius,others,ignore))continue;
    cost[id]=Math.hypot(p.x-start.x,p.z-start.z);push(id,cost[id]+heuristic(p));
  }
  let found=-1;
  while(open.length){
    const id=pop();if(visited[id])continue;visited[id]=1;const p=gridPoint(id);
    if(heuristic(p)<3.2&&meadowSegmentClear(p,goal,radius,others,ignore)){found=id;break;}
    const ix=id%SIZE,iz=Math.floor(id/SIZE);
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
      if(!dx&&!dz)continue;const x=ix+dx,z=iz+dz;if(x<0||x>=SIZE||z<0||z>=SIZE)continue;
      const next=z*SIZE+x;if(visited[next])continue;const q=gridPoint(next),c=cost[id]+Math.hypot(dx,dz)*GRID;
      if(c>=cost[next]||!meadowSegmentClear(p,q,radius,others,ignore))continue;
      cost[next]=c;parent[next]=id;push(next,c+heuristic(q));
    }
  }
  if(found<0)return [];
  const raw=[{...goal}];for(let id=found;id>=0;id=parent[id])raw.push(gridPoint(id));raw.reverse();
  const smooth=[];let p=start;
  for(let i=0;i<raw.length;){let j=raw.length-1;while(j>i&&!meadowSegmentClear(p,raw[j],radius,others,ignore))j--;smooth.push(raw[j]);p=raw[j];i=j+1;}
  return smooth;
}
export function createMeadowFlock(agents,random=Math.random) {
  let night=false,clock=0,doorOwner=null,doorRetry=0,queueRefresh=0;
  const gateZ=f.gateZ-.255,insideGate={x:f.minX+.74,z:gateZ},outsideGate={x:f.minX-1.2,z:gateZ};
  for(const s of agents){s.radius=sheepRadius(s.scale);s.path=[];s.goal=null;s.replan=0;s.moving=false;s.turning=false;s.gaitPhase=s.gaitPhase||0;s.trip='pasture';}
  function setGoal(s,p,mode){if(!s.goal||Math.hypot(s.goal.x-p.x,s.goal.z-p.z)>.03){s.goal={...p};s.path=[];s.replan=0;}s.mode=mode;}
  const distanceToGate=s=>Math.hypot(s.x-f.minX,s.z-gateZ);
  const throat=p=>p.x>f.minX-1.5&&p.x<f.minX+1.4&&Math.abs(p.z-gateZ)<1.12;
  // A loose, narrowing flock outside the gate. These are approach targets,
  // not permission to start moving: every sheep can walk here concurrently.
  const waitingSlots=[outsideGate];
  for(let row=0;row<5;row++)for(const col of [0,-1,1,-2,2]){
    const p={x:outsideGate.x-1.35-row*1.3+(Math.abs(col)%2)*.18,z:gateZ+col*1.35+(row%2)*.12};
    if(meadowClear(p.x,p.z,sheepRadius(.78*meadowSheepScale)))waitingSlots.push(p);
  }
  function refreshApproach(){
    const waiting=agents.filter(s=>s.trip==='approach').sort((a,b)=>a.queueOrder-b.queueOrder);
    waiting.forEach((s,i)=>{
      const p=waitingSlots[Math.min(i,waitingSlots.length-1)];s.waitSpot={x:p.x+s.queueJitter,z:p.z+s.queueJitter*.6};
      if(clock>=s.readyAt)setGoal(s,s.waitSpot,'queue');
    });
  }
  function changeNight(value){
    night=value;doorOwner=null;doorRetry=0;
    for(const s of agents){
      s.path=[];s.goal=null;s.replan=0;s.readyAt=clock+random()*1.15;s.waitSpot=null;s.queueRetry=0;s.insideStaged=false;s.queueJitter=(random()-.5)*.08;
      if(night){
        if(insideMeadowFold(s.x,s.z)){s.trip='rest';s.mode='settle';s.restAngle=random()*Math.PI*2;}
        else {s.berth=null;s.trip='approach';s.mode='graze';}
      }else{s.trip=insideMeadowFold(s.x,s.z)?'depart':'return';s.mode=s.trip==='depart'?'settle':'return';}
    }
    if(night){agents.filter(s=>s.trip==='approach').sort((a,b)=>distanceToGate(a)-distanceToGate(b)).forEach((s,i)=>s.queueOrder=i);refreshApproach();queueRefresh=.5;}
  }
  function chooseEntry(){
    const ready=agents.filter(s=>s.trip==='approach'&&clock>=s.readyAt&&distanceToGate(s)<3.1);
    ready.sort((a,b)=>distanceToGate(a)-distanceToGate(b));
    for(const s of ready){
      const path=route(s,outsideGate,s.radius,agents,s);if(!path.length)continue;
      const free=meadowBerths.filter(p=>!agents.some(q=>q!==s&&q.berth===p&&(q.trip==='enter'||q.trip==='rest')));
      const berth=free[0];if(!berth||!meadowClear(berth.x,berth.z,s.radius,agents,s))continue;
      s.berth=berth;s.restAngle=random()*Math.PI*2;s.trip='enter';s.insideStaged=false;s.entryStage=0;doorOwner=s;
      setGoal(s,outsideGate,'queue');s.path=path;queueRefresh=0;return;
    }
  }
  function chooseExit(){
    const ready=agents.filter(s=>s.trip==='depart'&&clock>=s.readyAt).sort((a,b)=>distanceToGate(a)-distanceToGate(b));
    for(const s of ready){
      const path=route(s,insideGate,s.radius,agents,s);if(!path.length)continue;
      doorOwner=s;s.trip='exit';s.insideStaged=false;setGoal(s,insideGate,'exit');s.path=path;return;
    }
  }
  function turnToward(s,a,dt,speed=7.5){const d=Math.atan2(Math.sin(a-s.angle),Math.cos(a-s.angle));if(Math.abs(d)>.07){s.angle+=Math.sign(d)*Math.min(Math.abs(d),dt*speed);s.turning=true;return false;}s.angle=a;return true;}
  function finish(s){
    s.x=s.goal.x;s.z=s.goal.z;s.goal=null;s.path=[];
    if(s.trip==='enter'){
      if(s.entryStage===0){s.entryStage=1;setGoal(s,insideGate,'gather');}
      else if(s.entryStage===1){s.entryStage=2;s.insideStaged=true;setGoal(s,s.berth,'gather');}
      else {s.trip='rest';s.mode='settle';if(doorOwner===s)doorOwner=null;}
    }else if(s.trip==='exit'){
      if(!s.insideStaged){s.insideStaged=true;setGoal(s,outsideGate,'exit');}
      else {s.trip='return';s.berth=null;setGoal(s,{x:s.homeX,z:s.homeZ},'return');}
    }else if(s.trip==='return'){s.trip='pasture';s.mode='graze';s.nextChange=clock+3+random()*6;}
    else {s.mode=s.trip==='depart'?'wait':s.trip==='approach'?'queue':'graze';s.nextChange=clock+3+random()*6;}
  }
  return {
    tick(dt,gathering){
      if(dt<=0)return;dt=Math.min(dt,.05);clock+=dt;if(night!==gathering)changeNight(gathering);
      let planningBudget=2;
      if(night){queueRefresh-=dt;if(queueRefresh<=0){refreshApproach();queueRefresh=.65;}}
      // Only this short doorway section is exclusive. Sheep elsewhere walk
      // concurrently, including animals already inside or heading home.
      if(doorOwner){
        if(night&&doorOwner.insideStaged&&doorOwner.x>f.minX+1.45)doorOwner=null;
        else if(!night&&!insideMeadowFold(doorOwner.x,doorOwner.z)&&distanceToGate(doorOwner)>1.65)doorOwner=null;
      }
      doorRetry-=dt;
      if(!doorOwner&&doorRetry<=0){if(night)chooseEntry();else chooseExit();doorRetry=.3;}
      for(const s of agents){
        s.moving=false;s.turning=false;
        if(s.trip==='rest'){turnToward(s,s.restAngle??s.angle,dt,2.4);s.mode='settle';continue;}
        if(s.trip==='approach'){
          if(clock<s.readyAt){s.mode='graze';continue;}
          if(!s.goal&&Math.hypot(s.x-s.waitSpot.x,s.z-s.waitSpot.z)>.12)setGoal(s,s.waitSpot,'queue');
        }else if(s.trip==='depart'){
          if(clock<s.readyAt){s.mode='settle';continue;}
          // Vacated spaces are used as loose waiting positions. There is no
          // straight queue across the paddock and no fixed departure order.
          s.queueRetry-=dt;
          if(!s.goal&&s.queueRetry<=0){
            s.queueRetry=.3+random()*.4;let best=null,bestDistance=distanceToGate(s)-.2;
            for(const p of meadowBerths){
              if(throat(p)||!meadowClear(p.x,p.z,s.radius,agents,s)||agents.some(q=>q!==s&&q.goal&&Math.hypot(q.goal.x-p.x,q.goal.z-p.z)<q.radius+s.radius+.1))continue;
              const d=distanceToGate(p);if(d<bestDistance){best=p;bestDistance=d;}
            }
            if(best)setGoal(s,best,'queue');else s.mode='wait';
          }
        }else if(s.trip==='return'&&!s.goal)setGoal(s,{x:s.homeX,z:s.homeZ},'return');
        else if(s.trip==='pasture'){
          if(s.mode==='look'&&clock<s.alertUntil)continue;
          if(!s.goal&&clock>s.nextChange){
            s.nextChange=clock+3+random()*7;
            if(random()<.58)for(let n=0;n<12;n++){
              const a=random()*Math.PI*2,d=.65+random()*1.5,p={x:s.homeX+Math.sin(a)*d,z:s.homeZ+Math.cos(a)*d};
              if(meadowClear(p.x,p.z,s.radius,agents,s)&&!insideMeadowFold(p.x,p.z)){setGoal(s,p,'walk');break;}
            }
          }
        }
        if(!s.goal)continue;
        if(Math.hypot(s.goal.x-s.x,s.goal.z-s.z)<.025&&meadowSegmentClear(s,s.goal,s.radius,agents,s)){finish(s);continue;}
        s.replan-=dt;
        if(!s.path.length&&s.replan<=0&&planningBudget){s.path=route(s,s.goal,s.radius,agents,s);s.replan=.6+(s.index%4)*.1;planningBudget--;}
        if(!s.path.length)continue;
        const p=s.path[0],dx=p.x-s.x,dz=p.z-s.z,d=Math.hypot(dx,dz),desired=Math.atan2(dx,dz);
        if(!turnToward(s,desired,dt))continue;
        const speed=s.trip==='pasture'?.28:(s.trip==='depart'?1.45:s.trip==='return'?1.65:2.05)*(1+(s.index%5)*.025);
        const step=Math.min(d,dt*speed),q={x:s.x+dx/(d||1)*step,z:s.z+dz/(d||1)*step};
        let yields=false;
        if(doorOwner&&doorOwner!==s){let prev=doorOwner;for(const waypoint of doorOwner.path){if(pointSegmentDistance(q.x,q.z,[prev.x,prev.z],[waypoint.x,waypoint.z])<s.radius+doorOwner.radius+.06){yields=true;break;}prev=waypoint;}}
        if(!yields&&(s.trip!=='depart'||!throat(q))&&meadowSegmentClear(s,q,s.radius,agents,s)){
          s.x=q.x;s.z=q.z;s.targetAngle=desired;s.moving=step>.00001;s.gaitPhase+=step/Math.max(.1,s.scale)*4.6;
          if(step>=d-.00001)s.path.shift();
        }else if(s.replan<=0)s.path=[];
      }
    },
    get clock(){return clock;},
    get gathering(){return night;}
  };
}

// Relax the regular construction scaffold into safe, visibly irregular spots.
// The same conservative radius is checked before accepting every displacement.
let berthSeed=81729;
const berthRandom=()=>((berthSeed=(1664525*berthSeed+1013904223)>>>0)/4294967296);
const gateBerth=meadowBerths.reduce((a,b)=>Math.hypot(a.x-f.minX-.74,a.z-f.gateZ+.255)<Math.hypot(b.x-f.minX-.74,b.z-f.gateZ+.255)?a:b);
gateBerth.x=f.minX+.74;gateBerth.z=f.gateZ-.255;
for(let i=0;i<4200;i++){
  const index=Math.floor(berthRandom()*meadowBerths.length),p=meadowBerths[index],q={x:p.x+(berthRandom()-.5)*.36,z:p.z+(berthRandom()-.5)*.36},r=sheepRadius(.78*meadowSheepScale);
  if(p===gateBerth||Math.hypot(q.x-gateBerth.x,q.z-gateBerth.z)<r*2+meadowSheepGap+.025)continue;
  if(!meadowClear(q.x,q.z,r)||!insideMeadowFold(q.x,q.z))continue;
  if(meadowBerths.some((b,j)=>j!==index&&Math.hypot(q.x-b.x,q.z-b.z)<r*2+meadowSheepGap+.01))continue;
  p.x=q.x;p.z=q.z;
}
meadowBerths.sort((a,b)=>a===gateBerth?1:b===gateBerth?-1:Math.round((b.x-3.82)/1.23)-Math.round((a.x-3.82)/1.23)||Math.abs(b.z-f.gateZ)-Math.abs(a.z-f.gateZ));
