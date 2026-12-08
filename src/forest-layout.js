// A roughly hundred-metre forest parcel, compressed onto the existing 25-unit
// square plinth. A small cabin and footpaths establish the landscape's scale.
export const FOREST_HALF=12.5;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export const creekX=z=>2.0+Math.sin((z+2.4)*.31)*1.75+Math.sin(z*.72)*.32;
export const creekWidth=z=>.49+.12*Math.sin(z*.44+.8)+.13*Math.exp(-((z-1.5)**2)/6);
export const creekLevel=z=>.36+.032*(12.5-z)+.53*(1-smooth(-4,-3.3,z))+.44*(1-smooth(5.9,6.55,z));
export const cabinSite={x:-2.65,z:6.1,w:1.55,d:1.6};
function relief(x,z){
  const left=3.1*Math.exp(-((x+7.2)**2/18+(z+5.8)**2/42));
  const right=4.8*Math.exp(-((x-8.7)**2/17+(z+5.2)**2/36));
  const ridge=1.1*Math.exp(-((x+5.0)**2/28+(z-8.7)**2/17));
  const rough=.26*Math.sin(x*1.05+z*.42)+.18*Math.sin(z*1.28-x*.51)+.09*Math.cos(x*2.6+z*2.1);
  const distance=Math.abs(x-creekX(z));
  return creekLevel(z)-.19+smooth(creekWidth(z)*.75,2.1,distance)*(1.0+left+right+ridge+rough);
}
export const cabinY=relief(cabinSite.x,cabinSite.z)+.06;
export function forestHeight(x,z){
  const d=Math.max(Math.abs(x-cabinSite.x)-cabinSite.w*.53,Math.abs(z-cabinSite.z)-cabinSite.d*.53);
  return relief(x,z)*(smooth(.06,.8,d))+(cabinY-.06)*(1-smooth(.06,.8,d));
}
export function forestPathX(z){return -3.3+.62*Math.sin((z-5.7)*.64);}
export function inCabinClearing(x,z,extra=0){return ((x-cabinSite.x)/(2.15+extra))**2+((z-cabinSite.z)/(2.2+extra))**2<1;}
export function createForestLayout(seed=882619){
  const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const r=(a,b)=>a+(b-a)*rnd(),trees=[];
  for(let attempt=0;attempt<16000&&trees.length<188;attempt++){
    const x=r(-11.95,11.95),z=r(-11.95,11.95),distance=Math.abs(x-creekX(z));
    if(distance<creekWidth(z)+.88||inCabinClearing(x,z,.3))continue;
    if(z>6&&Math.abs(x-forestPathX(z))<.45)continue;
    // A narrow opening toward the viewer lets the small cabin be discovered.
    if(z>cabinSite.z&&Math.abs(x-(cabinSite.x+(z-cabinSite.z)*.87))<1.48)continue;
    if(trees.some(t=>(t.x-x)**2+(t.z-z)**2<1.04**2))continue;
    const age=rnd(),young=age<.23,old=age>.88;
    const height=young?r(2.0,3.6):r(3.7,6.25),radius=young?r(.4,.66):r(.72,1.16);
    trees.push({x,z,y:forestHeight(x,z),height,radius,age:young?'young':old?'old':'mature',seed:Math.floor(rnd()*1e8),leanX:r(-.18,.18),leanZ:r(-.16,.16),crownStart:old?r(.29,.43):r(.14,.26),tone:r(-.08,.08),phase:r(0,Math.PI*2)});
  }
  return {trees,cabin:{...cabinSite,y:cabinY},seed};
}
