export const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));

const EDGE=9, GAP=12, NAV_HEIGHT=28, CARD_MIN_HEIGHT=130;
const ARC_WIDTH=56, ARC_HEIGHT=63;
const RINGS={
  outer:{x:174,y:212,angles:[-90,-64,-39,-13,13,39,64,90]},
  middle:{x:112,y:145,angles:[-90,-55,-19,19,55,90]},
  inner:{x:20,y:72,angles:[-90,0,90]}
};

// Each ring uses smaller horizontal radii than vertical radii to keep the
// artwork near the rail and leave room for the description beside it.
function arcRings(count){
  if(count>9)return [RINGS.outer,RINGS.middle,RINGS.inner];
  if(count>6)return [RINGS.middle,RINGS.inner];
  if(count===6)return [RINGS.middle];
  if(count===5)return [{x:94,y:116,angles:[-90,-45,0,45,90]}];
  if(count===4)return [{x:88,y:104,angles:[-90,-28,28,90]}];
  if(count===3)return [{x:68,y:74,angles:[-90,0,90]}];
  return [{x:38,y:36,angles:[-90,90].slice(0,count)}];
}

function arcLayout(rail,anchor,count,width,height,requested,right){
  if(count<2)return null;
  const room=right?width-rail.right:rail.left;
  for(let limit=Math.min(count,17);limit>=2;limit--){
    const rings=arcRings(limit);
    const outer=rings[0], w=ARC_WIDTH, h=ARC_HEIGHT;
    const fanWidth=outer.x+w;
    if(fanWidth+GAP+EDGE>room)continue;
    const sideCard=room>=fanWidth+2*GAP+EDGE+235;
    const pages=Math.ceil(count/limit), page=clamp(requested,0,pages-1);
    const belowFan=pages>1?NAV_HEIGHT+GAP:0;
    const fanHeight=2*outer.y+h;
    const reserve=sideCard?0:CARD_MIN_HEIGHT+GAP;
    if(fanHeight+2*EDGE+belowFan+reserve>height)continue;
    const above=anchor>=height/2;
    const top=clamp(anchor-fanHeight/2,EDGE+(above?reserve:0),
      height-EDGE-fanHeight-belowFan-(above?0:reserve));
    const bottom=top+fanHeight;
    const x0=right?rail.right+GAP:rail.left-GAP-w;
    const left=right?x0:x0-outer.x, rightEdge=left+fanWidth;
    const centerY=top+fanHeight/2;
    const sign=right?1:-1;
    const tiles=[], curves=[];
    const start=page*limit, n=Math.min(limit,count-start);
    for(const [index,ring] of rings.entries()){
      // Leave space for the innermost arc on the larger fan.
      const keepInner=rings.length===3 && index===1 && n>=12 ? Math.min(3,n-10):0;
      const size=Math.min(n-tiles.length-keepInner,ring.angles.length);
      if(!size)break;
      const offset=Math.floor((ring.angles.length-size)/2);
      const angles=ring.angles.slice(offset,offset+size);
      const points=angles.map(degrees=>{
        const angle=degrees*Math.PI/180;
        return {x:x0+w/2+sign*ring.x*Math.cos(angle),y:centerY+ring.y*Math.sin(angle)};
      });
      if(points.length>1){
        const first=points[0],last=points.at(-1);
        curves.push(`M${first.x-left} ${first.y-top} A${ring.x} ${ring.y} 0 0 ${right?1:0} ${last.x-left} ${last.y-top}`);
      }
      for(const point of points)tiles.push({x:Math.round(point.x-w/2),y:Math.round(point.y-h/2),i:start+tiles.length});
    }
    const cardEdge=above?top-GAP:bottom+belowFan+GAP;
    return {arc:true,above,right,tiles,pages,page,w,h,left,span:outer.x,y0:top,top,bottom,
      curves,navX:clamp(right?left:rightEdge-106,EDGE,width-106-EDGE),navY:bottom+6,
      cardEdge,maxHeight:(above?cardEdge:height-cardEdge)-EDGE,
      cardSide:sideCard?{min:right?rightEdge+GAP:EDGE,max:right?width-EDGE:left-GAP}:null};
  }
  return null;
}

export function positionFan(rail,anchor,count,mode,width,height,requested=0) {
  const right=width-rail.right>=rail.left;
  if(mode==="arc"){
    const layout=arcLayout(rail,anchor,count,width,height,requested,right);
    if(layout)return layout;
  }
  const w=66,h=87,step=73;
  const room=(right?width-rail.right:rail.left)-2*EDGE;
  const above=anchor>height/2;
  const limit=Math.max(1,Math.min(10,Math.floor((room-GAP)/step)));
  const pages=Math.max(1,Math.ceil(count/limit)),page=clamp(requested,0,pages-1);
  const start=page*limit,n=Math.min(count-start,limit);
  const span=(n-1)*step;
  const x0=right?rail.right+EDGE+6:rail.left-EDGE-6-w;
  const y0=clamp(anchor-h/2,EDGE+5,height-EDGE-h-5);
  const tiles=Array.from({length:n},(_,i)=>({x:Math.round(x0+(right?1:-1)*i*step),y:Math.round(y0),i:start+i}));
  const left=right?x0:x0-span;
  const navY=above?y0-34:y0+h+6;
  const navX=clamp(right?left:left+span+w-106,EDGE,width-106-EDGE);
  const cardEdge=above?y0-(pages>1?39:10):y0+h+(pages>1?39:10);
  return {arc:false,above,right,tiles,pages,page,w,h,left,span,y0,top:y0,bottom:y0+h,navX,navY,
    cardEdge,maxHeight:(above?cardEdge:height-cardEdge)-EDGE};
}
