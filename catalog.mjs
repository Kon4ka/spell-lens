import {bounds,dice,norm,types,normalizeTime} from "./model.mjs";

// Index data is raw. Never instantiate every compendium Item or evaluate its rolls.
const fields=["system.level","system.school","system.identifier","system.properties","system.duration",
  "system.activation","system.source","system.activities","system.range","system.damage","system.actionType","system.ritual"];
const valuesOf=x=>!x?[]:typeof x==="string"?[x]:Array.from(x.values?.() ?? Object.values(x));
const timeNames={action:"Действие",bonus:"Бонусное действие",free:"Свободное действие",reaction:"Реакция",special:"Особое"};
function timeText(key,n) {
  const units={minute:"мин",hour:"ч",day:"дн",round:"рд"};
  if(Object.hasOwn(units,key))return `${n||1} ${units[key]}`;
  return timeNames[key] || globalThis.CONFIG?.DND5E?.activityActivationTypes?.[key]?.label || key || "—";
}

function catalogPart(part,healing=false){
  const keys=valuesOf(part.damageType || part.types);
  if(!keys.length && healing)keys.push("healing");
  const base=part.denomination?`${part.number ?? 1}d${part.denomination}`:"";
  let raw=part.custom?.enabled?part.custom.formula:part.formula ||
    [base,part.bonus].filter(v=>v!=null && v!=="").join(" + ").replace(/\+\s*-/g,"-");
  raw=String(raw ?? "").replaceAll("к","d").replaceAll("К","D");
  const range=bounds(raw), limits=range?.split("–").map(Number);
  const mean=limits?(limits[0]+limits.at(-1))/2:null;
  const type=keys.map(k=>types[k] ?? globalThis.CONFIG?.DND5E?.damageTypes?.[k]?.label ?? k).join(" / ");
  return {keys,type:type||"Без типа",formula:dice(raw)||"—",range,mean,max:limits?.at(-1) ?? null,heal:healing||keys.some(k=>k==="healing"||k==="temphp")};
}

export function catalogSpell(item,{uuid,pack,classes=[]}){
  const sys=item.system ?? {}, src=sys.source ?? {};
  const activities=valuesOf(sys.activities).filter(a=>!a.isRider);
  const props=new Set(valuesOf(sys.properties));
  const conc=props.has("concentration") || !!sys.duration?.concentration;
  const ritual=props.has("ritual") || !!sys.ritual;
  const activation=sys.activation ?? activities[0]?.activation ?? {};
  const time=normalizeTime(activation.type), activationText=timeText(time,activation.value ?? activation.cost);
  const school=globalThis.CONFIG?.DND5E?.spellSchools?.[sys.school]?.label || item.labels?.school || sys.school || "";
  const book=String(src.custom || src.book || src.value || (typeof src==="string"?src:""));
  const rules=String(src.rules || "");
  const source=[book||pack,rules&&!String(book||pack).includes(rules)&&rules].filter(Boolean).join(" · ");
  const parts=[],averages=[],maxima=[];
  function append(group){
    parts.push(...group);
    const damage=group.filter(d=>!d.heal);
    if(damage.length && damage.every(d=>d.range!==null)){
      averages.push(damage.reduce((total,d)=>total+d.mean,0));
      maxima.push(damage.reduce((total,d)=>total+d.max,0));
    }
  }
  for(const a of activities){
    const heal=a.type==="heal";
    const raw=heal&&a.healing?[a.healing]:valuesOf(a.damage?.parts);
    append((raw.length?raw:valuesOf(a.labels?.damage)).map(p=>catalogPart(p,heal)));
  }
  if(!parts.length && Array.isArray(sys.damage?.parts)){
    append(sys.damage.parts.map(p=>catalogPart(Array.isArray(p)?{formula:p[0],damageType:p[1]}:p,sys.actionType==="heal")));
  }
  const mean=averages.length?Math.max(...averages):null;
  const max=maxima.length?Math.max(...maxima):null;
  const tags=[ritual&&"ritual",parts.some(d=>d.heal)&&"heal",parts.some(d=>!d.heal)&&"damage",
    activities.some(a=>a.save||a.type==="save")&&"save",activities.some(a=>a.type==="attack")&&"attack"].filter(Boolean);
  const range=sys.range ?? {};
  const distance=({self:"На себя",touch:"Касание",spec:"Особая",any:"Любая"})[range.units] ||
    (range.value?`${range.value} ${({ft:"фт",mi:"миль",m:"м",km:"км"})[range.units]??range.units??""}`:item.labels?.range||"");
  const name=String(item.name||"Без названия"),level=Number(sys.level||0);
  const search=norm([name,school,source,pack,...classes,activationText,ritual&&"ритуал",...parts.flatMap(d=>[d.formula,d.type,...d.keys])].filter(Boolean).join(" "));
  return {uuid,name,img:item.img,level,time,activation:activationText,conc,ritual,school,source,book,rules,pack,classes,parts,mean,max,tags,search,distance};
}

// The system browser matches list identifiers as well as direct spell UUIDs.
function classLookup(){
  const registry=(globalThis.dnd5e ?? game.dnd5e)?.registry?.spellLists;
  const byId=new Map();
  for(const entry of registry?.options ?? []){
    if(!entry.value.startsWith("class:"))continue;
    for(const id of registry.forType(entry.value)?.identifiers ?? []){
      if(!byId.has(id))byId.set(id,new Set());
      byId.get(id).add(entry.label);
    }
  }
  return (item,uuid)=>{
    const names=new Set(byId.get(item.system?.identifier));
    for(const list of registry?.forSpell?.(uuid) ?? [])if(list.metadata?.type==="class")names.add(list.name);
    return [...names].sort();
  };
}

export async function collectCatalog({signal,progress}){
  const classesFor=classLookup(), rows=[], failures=[];
  const packs=game.packs.filter(p=>p.visible && (p.documentName ?? p.metadata.type)==="Item" &&
    (!p.index?.size || Array.from(p.index.values()).some(entry=>entry.type==="spell" || !entry.type)));
  function add(item,uuid,pack){
    if(item.type!=="spell" || !uuid)return;
    try{rows.push(catalogSpell(item,{uuid,pack,classes:classesFor(item,uuid)}));}
    catch(error){failures.push(item.name);console.warn("Spell Lens |",uuid,error);}
  }
  for(const item of game.items ?? [])if(item.type==="spell" && item.testUserPermission(game.user,"OBSERVER"))add(item._source ?? item,item.uuid,"Предметы мира");
  let next=0,done=0;
  async function worker(){
    while(!signal.aborted && next<packs.length){
      const p=packs[next++], label=p.metadata.label || p.collection;
      try{
        const index=await p.getIndex({fields:[...fields]});
        if(signal.aborted)return;
        if(!p.visible)continue;
        let n=0;
        for(const entry of index.values()){
          if(entry.type==="spell")add(entry,entry.uuid||p.getUuid(entry._id),label);
          if(++n%300===0){
            await new Promise(resolve=>setTimeout(resolve,0));
            if(signal.aborted)return;
          }
        }
      }catch(error){failures.push(label);console.warn("Spell Lens |",p.collection,error);}
      if(!signal.aborted)progress(++done,packs.length,rows.length);
    }
  }
  await Promise.all(Array.from({length:3},worker));
  return {rows,failures};
}

const collate=new Intl.Collator("ru",{numeric:true,sensitivity:"base"});
function queryTest(query){
  const checks=[];
  const ordinals=["нулевого","первого","второго","третьего","четвертого","пятого","шестого","седьмого","восьмого","девятого"];
  const text=norm(query).replace(/[?,!]/g," ")
    .replace(/(бонусное действие|бонусным действием|бд|свободное действие|реакция|действие)(?=\s|$)/gu,word=>{
      const time=word.startsWith("б")?"bonus":word.startsWith("с")?"free":word==="реакция"?"reaction":"action";
      checks.push(s=>s.time===time);return " ";
    }).replace(/(без концентрации|с концентрацией|концентрация)/g,m=>{
      checks.push(s=>s.conc===!m.startsWith("без"));return " ";
    }).replace(/([а-я]+|\d)(?:-?го)?\s+круга|круг\s*(\d)/g,(m,word,digit)=>{
      const level=Number(digit??word);
      const n=Number.isNaN(level)?ordinals.indexOf(word):level;
      if(n<0)return m;
      checks.push(s=>s.level===n);return " ";
    }).replace(/(?:дающее\s+)?урон(?:а)?(?=\s|$)/g,()=>{checks.push(s=>s.tags.includes("damage"));return " ";})
    .replace(/огнем(?=\s|$)/g,()=>{checks.push(s=>s.parts.some(d=>d.keys.includes("fire")));return " ";});
  const words=text.split(/\s+/).filter(Boolean);
  return s=>checks.every(test=>test(s))&&words.every(w=>s.search.includes(w));
}
const catalogFacets={
  level:(s,v)=>s.level===Number(v),
  time:(s,v)=>s.time===v,
  focus:s=>s.conc,
  element:(s,v)=>s.parts.some(d=>d.keys.includes(v)),
  kind:(s,v)=>s.tags.includes(v),
  cls:(s,v)=>s.classes.includes(v),
  school:(s,v)=>s.school===v,
  rules:(s,v)=>s.rules===v,
  book:(s,v)=>s.book===v,
  pack:(s,v)=>s.pack===v
};

function compileFacets(facets){
  return Array.from(facets ?? [],([key,states])=>{
    const matches=catalogFacets[key];
    const include=[],exclude=[];
    for(const [value,status] of states)(status==="include"?include:exclude).push(value);
    return s=>!exclude.some(value=>matches(s,value)) &&
      (!include.length || include.some(value=>matches(s,value)));
  });
}

export function findCatalog(rows,state){
  const match=queryTest(state.query);
  const facets=compileFacets(state.facets);
  const metric=state.order?.startsWith("max-")?"max":"mean";
  const byDamage=["high","low","max-high","max-low"].includes(state.order);
  const direction=state.order?.endsWith("high")?-1:1;
  return rows.filter(s=>(state.level==null||s.level===state.level) &&
    (!state.focus||s.conc===(state.focus==="yes")) &&
    (!state.time||s.time===state.time) && (!state.school||s.school===state.school) &&
    (!state.element||s.parts.some(d=>d.keys.includes(state.element))) &&
    (!state.kind||s.tags.includes(state.kind)) && (!state.cls||s.classes.includes(state.cls)) &&
    (!state.rules||s.rules===state.rules) && (!state.book||s.book===state.book) &&
    (!state.pack||s.pack===state.pack) && facets.every(test=>test(s)) && match(s))
    .sort((a,b)=>{
      if(state.group && a.level!==b.level)return a.level-b.level;
      if(byDamage){
        const left=a[metric] ?? null, right=b[metric] ?? null;
        if(left!==right){
          if(left===null)return 1;
          if(right===null)return -1;
          return (left-right)*direction;
        }
      }
      return collate.compare(a.name,b.name)||collate.compare(a.source,b.source)||collate.compare(a.uuid,b.uuid);
    });
}
