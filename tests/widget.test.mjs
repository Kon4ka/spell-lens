import test from "node:test";
import assert from "node:assert/strict";
import {positionFan} from "../geometry.mjs";

test("Ряд и дуга остаются в пределах окна, кнопки и карточка не пересекаются",()=>{
  for(const [w,h] of [[640,480],[1024,640],[1280,720],[1920,1080]]){
    for(const x of [8,100,w/2-26,w-61]){
      const rail={left:x,right:x+53};
      for(const y of [42,135,h/2,h-120,h-42]){
        for(const count of [1,2,3,4,5,6,7,8,9,10,12,14,17,19,32]){
          for(const mode of ["row","arc"]){
            const seen=[];
            let j=0,layout;
            do {
              layout=positionFan(rail,y,count,mode,w,h,j);
              const {tiles,cardEdge,above,pages,navX,navY}=layout;
              if(pages>1){
                assert(navX>=0 && navX+106<=w && navY>=0 && navY+28<=h);
              }
              for(const [index,t] of tiles.entries()){
                seen.push(t.i);
                assert(t.x>=0 && t.x+layout.w<=w && t.y>=0 && t.y+layout.h<=h);
                assert(t.x>=rail.right || t.x+layout.w<=rail.left);
                if(layout.cardSide){
                  const {min,max}=layout.cardSide;
                  assert(t.x+layout.w<=min || t.x>=max);
                  assert(max-min>=235);
                }else assert(above?t.y>cardEdge:t.y+layout.h<cardEdge);
                for(const u of tiles.slice(index+1)){
                  assert(Math.abs(u.x-t.x)>=layout.w || Math.abs(u.y-t.y)>=layout.h);
                }
              }
              j++;
            }while(j<layout.pages);
            assert.deepEqual(seen,Array.from({length:count},(_,i)=>i));
          }
        }
      }
    }
  }
});
test("При смене стороны шкалы направление раскрытия меняется",()=>{
  const arc=positionFan({left:110,right:163},500,6,"arc",1360,800);
  const reverse=positionFan({left:1260,right:1313},300,6,"arc",1360,800);
  assert(arc.arc && arc.right && arc.above);
  assert(reverse.arc && !reverse.right && !reverse.above);
  assert(arc.tiles[2].y>arc.tiles[0].y);
  assert(reverse.tiles[2].y>reverse.tiles[0].y);
  assert(arc.tiles[2].x>arc.tiles[0].x);
  assert(reverse.tiles[2].x<reverse.tiles[0].x);
});

test("Длинный список заполняет внутренние дуги перед перелистыванием",()=>{
  const rail={left:90,right:143};
  const six=positionFan(rail,430,6,"arc",1080,760);
  const nine=positionFan(rail,430,9,"arc",1080,760);
  const many=positionFan(rail,430,14,"arc",1080,760);
  assert.equal(six.curves.length,1);
  assert.equal(nine.curves.length,2);
  assert.equal(nine.span,six.span);
  assert.equal(many.pages,1);
  assert.equal(many.curves.length,3);
  assert.equal(many.tiles.length,14);
});
