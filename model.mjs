// Read the system's derived values. No roll evaluation or Item updates.
const abilities = {str:"Сил", dex:"Лов", con:"Тел", int:"Инт", wis:"Мдр", cha:"Хар"};
export const types = {acid:"Кислота", bludgeoning:"Дробящий", cold:"Холод", fire:"Огонь", force:"Силовое поле",
  lightning:"Электричество", necrotic:"Некротический", piercing:"Колющий", poison:"Яд",
  psychic:"Психический", radiant:"Излучение", slashing:"Рубящий", thunder:"Звук", healing:"Лечение", temphp:"Врем. хиты"};
export const actions = {action:"Действие", bonus:"Бонусное", reaction:"Реакция", minute:"Минуты", hour:"Часы",day:"Дни",free:"Свободное действие"};
const list = x => !x ? [] : typeof x === "string" ? [x] : Array.from(x.values?.() ?? Object.values(x));
export const norm = s => String(s ?? "").toLowerCase().replaceAll("ё","е").trim();
export const dice = s => String(s ?? "").replace(/(?<![\w@.])(\d*)d(?=\d)/gi, "$1к").replace(/\s*([+-])\s*/g," $1 ").trim();

// Only additive integer terms and ordinary dice have a reliable range here.
export function bounds(formula) {
  const expr = String(formula).replace(/\s*([+-])\s*/g,"$1").trim().toLowerCase();
  if (!/^[+-]?(?:\d*d\d+|\d+)(?:[+-](?:\d*d\d+|\d+))*$/.test(expr)) return null;
  let min = 0, max = 0;
  for (const [, sign, n, faces] of expr.matchAll(/([+-]?)(\d*)(?:d(\d+))?(?=[+-]|$)/g)) {
    if (!n && !faces) continue;
    if (faces && Number(faces) < 1) return null;
    const lo = Number(n || 1), hi = lo * Number(faces || 1);
    min += sign === "-" ? -hi : lo;
    max += sign === "-" ? -lo : hi;
    if (![min,max].every(Number.isSafeInteger)) return null;
  }
  return min === max ? String(min) : `${min}–${max}`;
}

export const manualOrder = (a,b) => (a.sort ?? 0)-(b.sort ?? 0);

export function normalizeTime(time) {
  return ["","none","free","freeaction"].includes(time) ? "free" : time ?? "";
}

function activationLabel(label,time) {
  const match = String(label ?? "").trim().match(/^(?:1\s+)?(action|bonus action|reaction)$/i);
  if (!match) return label || actions[time];
  return {action:"Действие","bonus action":"Бонусное действие",reaction:"Реакция"}[match[1].toLowerCase()];
}

function readActivity(a,item) {
  const ability = list(a.save?.ability).map(k=>abilities[k] ?? k).join("/");
  const dc = a.save?.dc?.value;
  const hit = a.labels?.toHit;
  const checks = [hit && `Атака ${hit}`, a.save && `${ability} Сл ${dc ?? "?"}`.trim()].filter(Boolean);
  const parts = a.type === "heal" ? [a.healing] : a.damage?.parts ?? [];
  const labels = a.labels?.damage ?? [];
  const damage = (labels.length ? labels : parts).map((part,i) => {
    const formula = part?.formula ?? "";
    const keys = part?.damageType ? [part.damageType] : list((parts.length === labels.length ? parts[i] : part)?.types);
    if (!keys.length && a.type === "heal") keys.push("healing");
    const type = keys.map(k=>types[k] ?? globalThis.CONFIG?.DND5E?.damageTypes?.[k]?.label ?? k).join(" / ") || part?.label?.replace(formula,"").trim() || "—";
    return {formula:dice(formula), range:bounds(formula), type, keys, heal:a.type === "heal" || keys.some(k=>["healing","temphp"].includes(k))};
  });
  const statusSave = !!a.save && list(a.effects).some(ref=>{
    const effect = ref.effect ?? item.effects?.get?.(ref._id ?? ref.id) ?? ref;
    return list(effect.statuses).length>0;
  });
  return {name:a.name, checks, damage, save:a.damage?.onSave, ability, hit, statusSave};
}

export function isPrepared(item) {
  const s=item.system;
  return !Number(s.level) || !(s.canPrepare ?? ["spell","pact"].includes(s.method)) || !!s.prepared;
}

export function upcastSlots(item,pools,methods) {
  const {level,method,activities}=item.system;
  if(level<1 || item.getFlag?.("dnd5e","spellLevel"))return [];
  const usable=list(activities).filter(activity=>activity.canUse);
  if(!usable.length || !usable.every(activity=>activity.requiresSpellSlot && activity.consumption?.spellSlot))return [];
  return Object.entries(pools).filter(([,slot])=>{
    if(!slot.type || !(slot.level>level) || !slot.max || !(slot.value>0))return false;
    return slot.type===method || (!methods?.[method]?.exclusive?.spells && !methods?.[slot.type]?.exclusive?.slots);
  }).map(([key,{level,type,value}])=>({key,level,type,value})).sort((a,b)=>a.level-b.level);
}

export function readSpell(item) {
  const s = item.system, l = item.labels ?? {}, level = Number(s.level ?? 0);
  const properties = new Set(list(s.properties));
  const conc = properties.has("concentration") || !!s.duration?.concentration;
  const ritual = properties.has("ritual") || s.method === "ritual";
  const prepared = isPrepared(item);
  const acts = list(s.activities).filter(a=>!a.isRider && a.canUse!==false).map(a=>readActivity(a,item));
  const damage = acts.flatMap(a=>a.damage);
  const time = normalizeTime(s.activation?.type);
  const tags = [time, conc ? "conc" : "free", ritual && "ritual", damage.some(d=>!d.heal) && "damage",
    damage.some(d=>d.heal) && "heal", acts.some(a=>a.hit) && "attack", acts.some(a=>a.ability) && "save",
    s.target?.template?.type && "area"].filter(Boolean);
  const school = l.school ?? "";
  const rules = s.source?.rules || "";
  const book = s.source?.custom || s.source?.book || s.source?.value || "";
  const source = item.actor?.spellcastingClasses?.[s.classIdentifier]?.name ?? "";
  const activation = activationLabel(l.activation,time);
  const target = String(l.target ?? "").replace(/\bundefined\b/gi,"").replace(/\s+/g," ").trim();
  const citation = [book,rules && !String(book).includes(rules) && rules].filter(Boolean).join(" · ");
  const search = norm([item.name,school,rules,book,s.source?.book,source,activation,l.activation,actions[time],target,l.range,l.duration,l.materials,
    conc && "концентрация", ritual && "ритуал", ...acts.flatMap(a=>[a.name,...a.checks]),
    ...damage.flatMap(d=>[d.type,d.formula,...d.keys])].filter(Boolean).join(" "));
  return {id:item.id, sort:item.sort ?? 0, citation, name:item.name, img:item.img, level, prepared, conc, ritual, time, tags, school, search, acts,
    method:s.method, usable:acts.length>0, material:l.materials, schoolId:s.school,
    duration:l.duration, activation, range:l.range, target,
    components:l.components?.full ?? l.components?.vsm, condition:s.activation?.condition, source, book, rules,
    uses:s.uses?.max ? `${s.uses.value ?? Number(s.uses.max)-Number(s.uses.spent ?? 0)}/${s.uses.max}` : ""};
}

export function filterSpells(spells, state) {
  const words = norm(state.query).split(/\s+/);
  return spells.filter(s => (!state.ready || s.prepared) && (!state.star || state.favorites.has(s.id))
    && (!state.origin || state.origin==="r:"+s.rules || state.origin==="b:"+s.book)
    && (state.level == null || state.level === s.level) && (!state.time || state.time === s.time)
    && (!state.kind || s.tags.includes(state.kind)) && (!state.focus || s.conc===(state.focus==="conc"))
    && words.every(w=>s.search.includes(w)))
    .sort((a,b)=>state.alpha ? a.name.localeCompare(b.name,"ru") : a.level-b.level || manualOrder(a,b));
}
