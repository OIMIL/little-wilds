const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const finite=(n,fallback)=>Number.isFinite(n)?n:fallback;
const smooth=(a,b,n)=>{const t=clamp((n-a)/(b-a),0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;

// Continuous screen-space policy, independent of user agent / phone model.
// Area is orientation-invariant: rotating a phone must not suddenly thicken ink.
export function inkDeviceProfile(width,height,pixelRatio=1){
  const area=Math.max(1,finite(width,1))*Math.max(1,finite(height,1));
  const space=smooth(480,900,Math.sqrt(area)),ratio=clamp(finite(pixelRatio,1),1,3);
  return {
    widthScale:Math.max(mix(.60,1,space),.65/ratio),
    opacity:mix(.70,1,space),detailOpacity:mix(.56,1,space),
    creaseScale:mix(1.35,1,space),
    featureMin:mix(2.8,1.5,space),featureMax:mix(14,9,space)
  };
}

// A small high-DPI phone can afford native 3x sampling; a large tablet / monitor
// receives a bounded pixel budget instead of blindly allocating 3x everywhere.
export function adaptivePixelRatio(width,height,deviceRatio=1,quality=0){
  if([1,1.5,2].includes(quality))return quality;
  const area=Math.max(1,finite(width,1))*Math.max(1,finite(height,1));
  // Keep at least 2x supersampling when the budget permits, including ordinary
  // 1x displays. Auto must not make the previous default look softer.
  const target=clamp(finite(deviceRatio,1),2,3);
  return Math.round(Math.max(1,Math.min(target,Math.sqrt(3_700_000/area)))*100)/100;
}
