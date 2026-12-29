import test from "node:test";
import assert from "node:assert/strict";
import {catalogSpell,collectCatalog,findCatalog} from "../catalog.mjs";
const part=(number,denomination,type,bonus="")=>({number,denomination,types:[type],bonus});
const spell={_id:"a",name:"Уголь",type:"spell",system:{level:3,identifier:"ember",school:"evo",properties:["concentration"],
  activation:{type:"bonus"},source:{rules:"2024",custom:"Книга"},activities:{hit:{type:"attack",damage:{parts:[part(3,6,"fire"),part(1,4,"cold",2)]}}}}};
const read=(system={},uuid="Item.a")=>catalogSpell({...spell,system:{...spell.system,...system}},{uuid,pack:"Дом",classes:["Чародей"]});
test("Поиск по фразе равнозначен фильтрам круга, времени, концентрации и огня",()=>{
  const target=read();
  const rows=[target,read({properties:[]}),read({level:2}),read({activation:{type:"action"}}),read({activities:{}})];
  assert.deepEqual(findCatalog(rows,{query:"бонусное действие с концентрацией третьего круга дающее урон огнём?"}),[target]);
  assert.deepEqual(findCatalog(rows,{level:3,time:"bonus",focus:"yes",element:"fire",cls:"Чародей",book:"Книга",kind:"damage",rules:"2024"}),[target]);
  assert.deepEqual(findCatalog(rows,{query:"уголь без концентрации"}),[rows[1]]);
  assert.equal(findCatalog(rows,{cls:"Друид"}).length,0);
});
test("Среднее учитывает части одного действия, исключает лечение и не складывает разные действия",()=>{
  const first=read();
  assert.equal(first.mean,15);
  assert.equal(first.parts[1].formula,"1к4 + 2");
  const high=read({level:4,activities:{...spell.system.activities,burst:{damage:{parts:[part(8,6,"fire")]}}}},"Item.b");
  const unknown=read({activities:{fire:{damage:{parts:[{custom:{enabled:true,formula:"2d6 + @mod"},types:["fire"]}]}}}},"Item.c");
  const heal=read({activities:{heal:{type:"heal",healing:part(6,8,"healing")}}},"Item.d");
  assert.equal(heal.mean,null);
  assert.equal(unknown.mean,null);
  assert.equal(unknown.parts[0].formula,"2к6 + @mod");
  assert.equal(high.mean,28);
  assert.deepEqual(findCatalog([first,high,unknown,heal],{order:"high",group:true}),[first,unknown,heal,high]);
  assert.deepEqual(findCatalog([first,high,unknown,heal],{order:"high",group:false}),[high,first,unknown,heal]);
  assert.equal(read({activation:{type:"hour",value:2}}).activation,"2 ч");
  assert.equal(read({activation:{type:""}}).time,"free");
});
test("Индекс берёт видимые пакеты, различает UUID и учитывает классы и права мира",async t=>{
  let requests=0;
  const pack={visible:true,documentName:"Item",metadata:{label:"Книга"},collection:"a.b",
    async getIndex({fields}){
      requests++;
      assert(fields.includes("system.activities"));
      return new Map([["a",spell],["b",{type:"weapon"}]]);
    },getUuid:id=>"Compendium.a.b.Item."+id};
  const item={type:"spell",_source:spell,uuid:"Item.a",testUserPermission:()=>true};
  globalThis.game={packs:[pack,{...pack,visible:false},{...pack,documentName:"Actor"}],items:[item,{...item,testUserPermission:()=>false}],
    dnd5e:{registry:{spellLists:{options:[{label:"Маг",value:"class:mage"}],forType:()=>({identifiers:["ember"]})}}}};
  t.after(()=>delete globalThis.game);
  const {rows,failures}=await collectCatalog({signal:new AbortController().signal,progress(){}});
  assert.equal(requests,1);
  assert.deepEqual(failures,[]);
  assert.deepEqual(rows.map(s=>s.uuid),["Item.a","Compendium.a.b.Item.a"]);
  assert.deepEqual(rows[1].classes,["Маг"]);
});

test("Фильтры разрешают несколько значений в группе и исключают совпадения",()=>{
  const target=read();
  const pure=read({level:2,activities:{cast:{damage:{parts:[part(3,6,"fire")]}}}},"Item.b");
  const other=read({level:1,activation:{type:"action"}},"Item.c");
  const rows=[target,pure,other];
  const facets=new Map([
    ["level",new Map([["2","include"],["3","include"]])],
    ["element",new Map([["fire","include"],["cold","exclude"]])]
  ]);
  assert.deepEqual(findCatalog(rows,{facets}),[pure]);
  facets.get("level").clear();
  facets.set("focus",new Map([["yes","exclude"]]));
  assert.deepEqual(findCatalog(rows,{facets}),[]);
  const withoutFocus={...pure,conc:false};
  assert.deepEqual(findCatalog([...rows,withoutFocus],{facets}),[withoutFocus]);
});

test("Максимум и средний урон дают разный порядок, формулы без диапазона остаются в конце",()=>{
  const biggerMax=read({activities:{cast:{damage:{parts:[part(1,12,"fire")]}}}},"Item.max");
  const biggerMean=read({activities:{cast:{damage:{parts:[part(2,4,"fire",2)]}}}},"Item.mean");
  const unknown=read({activities:{cast:{damage:{parts:[part(1,6,"fire","@mod")]}}}},"Item.unknown");
  const rows=[unknown,biggerMax,biggerMean];
  assert.equal(biggerMax.parts[0].range,"1–12");
  assert.equal(biggerMax.max,12);
  assert.equal(biggerMean.max,10);
  assert.equal(unknown.max,null);
  assert.deepEqual(findCatalog(rows,{order:"max-high"}),[biggerMax,biggerMean,unknown]);
  assert.deepEqual(findCatalog(rows,{order:"max-low"}),[biggerMean,biggerMax,unknown]);
  assert.deepEqual(findCatalog(rows,{order:"high"}),[biggerMean,biggerMax,unknown]);
});
