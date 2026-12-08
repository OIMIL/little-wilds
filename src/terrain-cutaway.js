export const cutawayFloor=-3.45;
const fractions=[0,.035,.37,.68,1];
export function cutawayBandHeight(height,x,z,index){
  const t=fractions[index],depth=height-cutawayFloor;
  // Scale waviness to the available thickness. A fixed 0.1m perturbation
  // inverted the thin surface band below the sea and overlapped its neighbour.
  const wave=Math.sin(x*.32+z*.26)*.10*Math.sin(Math.PI*t)*Math.min(1,Math.max(0,depth)/8);
  return height-depth*t+wave;
}
