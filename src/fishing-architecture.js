// Facades use one consistent wall coordinate system. All measurements include
// the stone surround, so shutters, doors and eaves cannot claim the same space.
export function fishingFacade(p){
  const door={x:-p.w*.22,y:.755,w:.4,h:1.05};
  const windows=[{x:p.w*.25,y:1.02,w:p.w<1.5?.28:.34,h:.43,shutters:p.w>1.65}];
  if(p.h>2.05&&p.kind!==4)windows.push({x:0,y:p.h-.2,w:.34,h:.45,shutters:false});
  return {door,windows,balcony:p.kind===4?{x:0,y:2.035,w:.4,h:.84}:null};
}

export const fishingStair={x0:-2.42,x1:-1.045,z:4.4,width:1.38,bottom:.84,steps:5};
