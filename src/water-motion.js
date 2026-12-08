const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const clampWind=w=>Math.max(0,Math.min(1,w));
export function sampleFishingWater(x,z,t,wind=.38){
  const amplitude=.075+clampWind(wind)*.09,a=x*1.15+z*.42+t*1.25,b=z*1.9-t*.9;
  return {height:Math.sin(a)*amplitude+Math.sin(b)*.045,dx:Math.cos(a)*1.15*amplitude,dz:Math.cos(a)*.42*amplitude+Math.cos(b)*.0855};
}
// The same formula is used for the ocean, foam, boats and cutaway edges.
export const fishingWaterGLSL=`vec3 fishingWave(vec2 p,float t,float w){
  float amp=.075+clamp(w,0.,1.)*.09,a=p.x*1.15+p.y*.42+t*1.25,b=p.y*1.9-t*.9;
  return vec3(sin(a)*amp+sin(b)*.045,cos(a)*1.15*amp,cos(a)*.42*amp+cos(b)*.0855);
}`;
export function sampleAlpineWater(x,z,t,wind=.38){
  const w=clampWind(wind),a=x*.95+z*.36+t*.94,b=-x*.48+z*1.42-t*.72,A=.034+w*.026,B=.013+w*.007;
  return {height:.72+Math.sin(a)*A+Math.sin(b)*B,dx:Math.cos(a)*.95*A-Math.cos(b)*.48*B,dz:Math.cos(a)*.36*A+Math.cos(b)*1.42*B};
}
export function fishingSurfCycle(x,z,t,wind=.38,layer=0){
  const w=clampWind(wind),phase=((t*(.17+w*.045)+x*.033+z*.025+layer*.5)%1+1)%1;
  const impact=Math.sin(Math.PI*smooth(.53,.98,phase));
  const exposure=1-.63*Math.exp(-((x-2.3)**2/28+(z-3.1)**2/14));
  const broken=.18+.82*smooth(-.65,.12,Math.sin(x*3.3+z*2.1)+.45*Math.sin(x*6.9-z*3.8));
  return {phase,impact,exposure,broken,offset:.055+(1-smooth(0,.69,phase))*(1.55+w*.4),width:.045+.25*smooth(.25,.72,phase),
    crestAlpha:smooth(.02,.18,phase)*(1-smooth(.72,1,phase))*(.38+.55*smooth(.25,.7,phase))*exposure*broken};
}
