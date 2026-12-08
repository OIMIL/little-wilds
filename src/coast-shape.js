const smooth=(a,b,x)=>{const k=Math.max(0,Math.min(1,(x-a)/(b-a)));return k*k*(3-2*k);};
export const coastEdge=z=>-.8+1.15*Math.sin(z*.38)+2.35*Math.exp(-((z+5)**2)/9)-1.6*Math.exp(-((z-6.5)**2)/6);
export const cliffTop=(x,z)=>6.25+1.15*Math.exp(-((x+6)**2/28+(z+6)**2/40))+.32*Math.sin(z*.32)+.18*Math.sin(x*.46-z*.19)-.75*Math.exp(-((z-6.5)**2)/8);
// Start the sea beneath the rock toe, not in front of it. The overlap remains
// submerged even at the trough of the strongest swell.
export const shoreX=z=>rockFront(z,0,0)-.18;
export const strata=[0,.12,.25,.36,.43,.57,.72,.81,.92,1];
export const ledges=[.68,.38,.56,.3,.7,.48,.32,.4,.13];
export function layerY(z,k){if(k===0)return -.65;const t=strata[k];return .02+cliffTop(coastEdge(z),z)*t+(k===strata.length-1?0:.055*Math.sin(z*.9+k*.8));}
export function rockFront(z,layer,up=0){
  // Broad facets, small erosion channels and an undercut at the bottom are
  // shared across each whole stratum, never scattered as attached pebbles.
  const facet=.1*Math.abs(Math.sin(z*1.27+.2))+.055*Math.sin(z*4.1+layer*.13);
  return coastEdge(z)+ledges[layer]+facet-.045*up;
}
export function coastGround(x,z){
  return -1.24+(cliffTop(x,z)+1.24)*(1-smooth(coastEdge(z)-.19,coastEdge(z)+.07,x));
}
export function sampleWave(x,z,t,wind=.38){
  const strength=.45+.8*wind,a=x*.99+z*.19+t*1.6,b=x*1.73-z*.41+t*1.05;
  const height=.08+strength*(Math.sin(a)*.25+Math.sin(b)*.095);
  return {height,dx:strength*(.2475*Math.cos(a)+.16435*Math.cos(b)),dz:strength*(.0475*Math.cos(a)-.03895*Math.cos(b))};
}
