import test from "node:test";
import assert from "node:assert/strict";
import {bounds,dice,filterSpells,readSpell,upcastSlots} from "../model.mjs";

test("Усиление предлагает только доступные совместимые ячейки выше базового круга",()=>{
  const activity={canUse:true,requiresSpellSlot:true,consumption:{spellSlot:true}};
  const item={system:{level:2,method:"spell",activities:[activity]}};
  const pools={
    spell2:{level:2,type:"spell",max:2,value:2},
    spell3:{level:3,type:"spell",max:2,value:0},
    spell4:{level:4,type:"spell",max:2,value:1},
    pact:{level:3,type:"pact",max:2,value:1}
  };
  assert.deepEqual(upcastSlots(item,pools).map(slot=>slot.key),["pact","spell4"]);
  assert.deepEqual(upcastSlots(item,pools,{pact:{exclusive:{slots:true}}}).map(slot=>slot.key),["spell4"]);
  item.system.activities.push({...activity,consumption:{spellSlot:false}});
  assert.deepEqual(upcastSlots(item,pools),[]);
  item.system.activities.pop();
  item.system.level=0;
  assert.deepEqual(upcastSlots(item,pools),[]);
});

const make = (system={},activities=[])=>readSpell({id:"A",name:"Звёздный лёд",system:{
  level:2,prepared:1,method:"spell",properties:new Set(),source:{rules:"2014",custom:"Книга Севера"},
  activities:new Map(activities.map((a,i)=>[i,a])),...system}});
const spell=make({activation:{type:"bonus"},properties:new Set(["concentration"])},[
  {name:"Луч",type:"attack",labels:{toHit:"+11",damage:[{formula:"2d8",damageType:"cold"}]}},
  {name:"Взрыв",type:"save",save:{dc:{value:19},ability:new Set(["con","dex"])},
    labels:{damage:[{formula:"2d6 + 5",damageType:"fire"},{formula:"3d4",damageType:"radiant"}]}},
  {canUse:false,labels:{toHit:"+99"}}
]);

test("Одно значение, суммы, вычитания, сокращения, непредсказуемые выражения",()=>{
  for(const [f,v] of Object.entries({"2d8":"2–16","70":"70","2d8 + 5":"7–21","d8 + 2D6 - 1":"2–19",
    "3d6 - d4":"-1–17","-1d8":"-8–-1","1d6 + @mod":null,"2d8kh1":null,"2d6*2":null,
    "d0":null,"1 1d4":null,"1d4 +":null,"":null,"2d6[fire]":null})) assert.equal(bounds(f),v,f);
  assert.equal(dice("2d8+1d4"),"2к8 + 1к4");
  assert.equal(dice("@custom.d8"),"@custom.d8");
});
test("Атака и спасбросок разных Activity не смешиваются",()=>{
  assert.equal(spell.acts.length,2);
  assert.deepEqual(spell.acts[0].checks,["Атака +11"]);
  assert.deepEqual(spell.acts[1].checks,["Тел/Лов Сл 19"]);
  assert.deepEqual(spell.acts[1].damage.map(d=>[d.type,d.range]),[["Огонь","7–17"],["Излучение","3–12"]]);
});
test("Методы подготовки 5.3.3, заговоры и постоянная подготовка",()=>{
  assert(!make({prepared:0,canPrepare:true}).prepared);
  assert(make({prepared:2}).prepared);
  assert(make({level:0,prepared:0}).prepared);
  assert(make({method:"innate",prepared:0}).prepared);
  assert(make({method:"atwill",prepared:0}).prepared);
});
test("Поддержка лечения и выбора типа урона",()=>{
  const s=make({},[{type:"heal",labels:{damage:[{formula:"2d4 + 5",damageType:"healing"}]}},
    {type:"damage",labels:{damage:[{formula:"3d8",damageType:null}]},damage:{parts:[{types:new Set(["acid","fire"])}]}}]);
  assert(s.tags.includes("heal") && s.tags.includes("damage"));
  assert.equal(s.acts[1].damage[0].type,"Кислота / Огонь");
});
test("Редакции, авторские источники, ё/е, составные фильтры",()=>{
  const other=make({source:{book:"PHB",rules:"2024"}});
  const get=state=>filterSpells([spell,other],state);
  assert.deepEqual(get({query:"звездный огонь",time:"bonus",kind:"save",focus:"conc",level:2}),[spell]);
  assert.deepEqual(get({origin:"b:Книга Севера"}),[spell]);
  assert.deepEqual(get({origin:"r:2024"}),[other]);
  assert.deepEqual(get({star:true,favorites:new Set()}),[]);
  assert.deepEqual(get({query:"2014 книга"}),[spell]);
});
