const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// The high midday sun retains a lateral component so opposite walls and
// canopy sides remain distinct. Night keeps the existing moonlit balance.
export function sunPosition(hour,sculpted=false){
  if(hour<5.5||hour>19)return [16,25,-12];
  const phase=clamp((hour-6)/12,0,1)*Math.PI,s=Math.sin(phase);
  return sculpted?[-Math.cos(phase)*29-s*18,Math.max(7,s*30),14+s*3]:[-Math.cos(phase)*29,Math.max(7,s*33),12-s*6];
}
export function lightBalance(night,sculpted=false){
  const day=sculpted?1-clamp(night,0,1):0;
  return {ambient:1-.56*day,direct:1+.35*day};
}

// The same illustrated daylight, with only density/albedo compensation per
// environment. Dense spruce and pale plaster should not require new shaders.
export const sceneDaylight=Object.freeze({
  meadow:Object.freeze({ambient:.80,direct:1.08}),
  forest:Object.freeze({ambient:.62,direct:1.18}),
  village:Object.freeze({ambient:.64,direct:1.16}),
  snow:Object.freeze({ambient:.66,direct:1.10}),
  coast:Object.freeze({ambient:.75,direct:1.04}),
  harbor:Object.freeze({ambient:.78,direct:1.10}),
  whitehills:Object.freeze({ambient:.69,direct:1.10}),
  fishing:Object.freeze({ambient:.70,direct:1.10}),
  bridge:Object.freeze({ambient:.74,direct:1.09}),
  railway:Object.freeze({ambient:.72,direct:1.10}),
  oasis:Object.freeze({ambient:.76,direct:1.07}),
  tibet:Object.freeze({ambient:.69,direct:1.10})
});
export function collectionLightBalance(id,night){
  const p=sceneDaylight[id]||sceneDaylight.meadow,day=1-clamp(night,0,1);
  return {ambient:1+(p.ambient-1)*day,direct:1+(p.direct-1)*day};
}

// Coast reference: landward is north (-X), seaward is south (+X),
// east is -Z and west is +Z. Facing the sea cliff, east is screen-right.
export function coastSunPosition(hour){
  if(hour<5.5||hour>19)return [16,25,-12];
  const phase=clamp((hour-6)/12,0,1)*Math.PI,s=Math.sin(phase);
  return [24*s,Math.max(6,38*s),-32*Math.cos(phase)];
}
