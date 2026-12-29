import {collectCatalog,findCatalog} from "./catalog.mjs";
import {types} from "./model.mjs";
import {esc,icon,hue,kindIcons,castingIcon} from "./visual.mjs";

const pageSize=80;
const startState=()=>({query:"",facets:new Map(),order:"name",group:true});
const timeOptions={action:"Действие",bonus:"Бонусное",free:"Свободное",reaction:"Реакция"};
const timeUnits={minute:"Минуты",hour:"Часы",day:"Дни",special:"Особое"};
const damageHelp="Урон за одно применение без усиления. Из альтернативных действий берётся наибольшее значение. Лечение не учитывается.";
const orderOptions={"name":"Название А–Я","high":"Средний ↓","low":"Средний ↑","max-high":"Максимум ↓","max-low":"Максимум ↑"};
const facetStatus={neutral:"Включить",include:"Исключить",exclude:"Снять фильтр"};
function facetButton(facet,value,label,symbol=""){
  return `<button type="button" class="slc-facet" data-facet="${facet}" data-value="${esc(value)}"
    data-label="${esc(label)}" role="checkbox" aria-checked="false">${symbol}<span>${esc(label)}</span></button>`;
}
const option=(key,name)=>`<option value="${esc(key)}">${esc(name)}</option>`;
const modeIcon=table=>`<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${table?"M2 3h16v14H2zM2 8h16M2 12h16M8 3v14":"M2 4h2m2 0h12M2 10h2m2 0h12M2 16h2m2 0h12"}"/></svg>`;
function spellRow(s,index,{ranges,metric}){
  const marks=castingIcon(s.time,s.activation)+(s.conc?castingIcon("conc"):"")+(s.ritual?'<span class="sl-mark" title="Ритуал">Р</span>':"");
  const info=[s.school,s.distance,s.classes.join(", ")].filter(Boolean).join(" · ");
  const rolls=s.parts.map(d=>{
    const symbol=Object.hasOwn(kindIcons,d.keys[0])?icon(kindIcons[d.keys[0]]):"";
    const display=ranges?(d.range ?? d.formula):d.formula;
    return `<span class="slc-roll" style="--tint:${hue(d)}"><b title="${esc(d.formula)}">${esc(display)}</b><span>${symbol}${esc(d.type)}</span></span>`;
  }).join("");
  const score=s[metric];
  return `<button type="button" class="slc-row" draggable="true" data-entry="${index}" title="${esc([s.name,info,s.pack].filter(Boolean).join("\n"))}">
    <span class="slc-identity"><span class="slc-art">${s.img?`<img draggable="false" loading="lazy" src="${esc(s.img)}" alt="">`:icon(kindIcons[s.parts[0]?.keys[0]]||"magic")}</span>
    <span>${esc(s.name)}<small>${esc(info)}</small></span></span>
    <span class="slc-level">${s.level}</span><span class="slc-marks">${marks}</span>
    <span class="slc-rolls">${rolls||"—"}</span><span class="slc-mean">${score==null?"—":String(score).replace(".",",")}</span>
    <span class="slc-source" title="${esc(s.pack)}">${esc(s.source)}</span></button>`;
}

export function mountLibrary(host,api,back){
  const $=selector=>host.querySelector(selector);
  const filters={element:"Тип урона или лечение",kind:"Эффект",cls:"Класс",school:"Школа",rules:"Редакция",book:"Книга",pack:"Компендиум"};
  let state=startState(),rows=[],visible=[],page=0,mode="table",ranges=false,loading=true,request,timer;
  host.className="sl-catalog";
  host.innerHTML=`<div class="slc-top">
    <button type="button" data-do="back" title="Вернуться к персонажу">${icon("arrow")} К персонажу</button>
    <strong>Общая библиотека</strong>
    <label class="sl-search">${icon("lens")}<input type="search" aria-label="Искать во всей библиотеке" placeholder="Название, класс, огонь, бонусное действие…"></label>
    <button type="button" data-do="reload" title="Перечитать библиотеки" aria-label="Обновить">${icon("reset")}</button>
    <div class="sl-switch"><button type="button" data-mode="list">${modeIcon(false)}Список</button><button type="button" data-mode="table">${modeIcon(true)}Таблица</button></div></div>
    <div class="slc-main">
    <aside class="slc-filters">
      <div class="slc-caption"><strong>Фильтры</strong><button type="button" data-do="reset">Сбросить</button></div>
      <p class="slc-cycle-help">Клик · включить → исключить → снять</p>
      <div class="slc-label">Круг</div>
      <div class="slc-levels">${Array.from({length:10},(_,i)=>facetButton("level",i,String(i))).join("")}</div>
      <div class="slc-label">Время накладывания</div>
      <div class="slc-times">${Object.entries(timeOptions).map(([k,v])=>facetButton("time",k,v,castingIcon(k))).join("")}</div>
      <details class="slc-facet-group" data-options="time"><summary>Другое время <span></span></summary><div></div></details>
      <div class="slc-focus">${facetButton("focus","yes","Концентрация",castingIcon("conc"))}</div>
      <div class="slc-selects">${Object.entries(filters).map(([k,v])=>`<details class="slc-facet-group" data-options="${k}"><summary>${v} <span></span></summary><div></div></details>`).join("")}</div>
    </aside>
    <div class="slc-results">
    <div class="slc-tools"><b aria-live="polite"></b><span class="slc-spacer"></span>
      <label class="slc-ranges"><input type="checkbox" data-display="ranges"> Диапазоны урона вместо кубов</label>
      <button type="button" data-do="group">По кругам</button>
      <select aria-label="Сортировка" data-filter="order" title="${damageHelp}">${Object.entries(orderOptions).map(([k,v])=>option(k,v)).join("")}</select>
    </div>
    <div class="slc-notice" hidden></div>
    <div class="slc-scroll"><div class="slc-head"><span>Заклинание</span><span>Круг</span><span>Время</span><span data-roll-label>Кубы и тип</span><button type="button" title="${damageHelp}" data-do="score">Ср.</button><span>Источник</span></div>
      <div class="slc-items"></div></div>
    <div class="slc-footer"><span>${api.libraryDrop?"Демо · перетащите заклинание сюда":"Клик открывает заклинание · Перетащите строку на лист персонажа"}</span><span class="slc-spacer"></span>
      <button type="button" data-do="prev" aria-label="Назад">‹</button><span class="slc-page"></span><button type="button" data-do="next" aria-label="Далее">›</button>
    </div></div></div>`;
  const search=$("input"), items=$(".slc-items"), count=$(".slc-tools b"), notice=$(".slc-notice");
  function choices(){
    const options={kind:{damage:"Урон",heal:"Лечение",attack:"Атака",save:"Спасбросок",ritual:"Ритуал"}};
    const sorted=xs=>[...new Set(xs.filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ru"));
    const names=key=>Object.fromEntries(sorted(rows.flatMap(s=>s[key])).map(v=>[v,v]));
    const keys=new Set(rows.flatMap(s=>s.parts.flatMap(d=>d.keys)));
    options.element=Object.fromEntries([...keys].map(k=>[k,types[k]||globalThis.CONFIG?.DND5E?.damageTypes?.[k]?.label||k]).sort((a,b)=>a[1].localeCompare(b[1],"ru")));
    options.cls=names("classes");
    for(const key of Object.keys(filters))setOptions(key,options[key]??names(key));
    const units={...timeUnits};
    for(const row of rows)if(row.time && !timeOptions[row.time] && !units[row.time])units[row.time]=row.activation;
    setOptions("time",units,Object.keys(timeOptions));
  }
  function setOptions(key,options,extraValues=[]){
    const group=$('[data-options="'+key+'"]');
    group.querySelector("div").innerHTML=Object.entries(options)
      .map(([value,label])=>facetButton(key,value,label)).join("") || '<span class="slc-unavailable">Нет вариантов</span>';
    const active=state.facets.get(key);
    if(!active)return;
    const valid=new Set([...Object.keys(options),...extraValues]);
    for(const value of active.keys())if(!valid.has(value))active.delete(value);
    if(!active.size)state.facets.delete(key);
  }
  function cycleFacet(key,value){
    const values=state.facets.get(key) ?? new Map();
    const status=values.get(value);
    if(status==="exclude")values.delete(value);
    else values.set(value,status==="include"?"exclude":"include");
    if(values.size)state.facets.set(key,values);
    else state.facets.delete(key);
  }
  function controls(){
    for(const button of host.querySelectorAll(".slc-facet")){
      const {facet,value,label}=button.dataset;
      const status=state.facets.get(facet)?.get(value) ?? "neutral";
      button.dataset.state=status;
      button.setAttribute("aria-checked",{neutral:"false",include:"true",exclude:"mixed"}[status]);
      button.setAttribute("aria-label",status==="exclude"?label+" · исключено":label);
      button.title=facetStatus[status]+" · "+label;
    }
    for(const group of host.querySelectorAll("[data-options]")){
      const active=Array.from(state.facets.get(group.dataset.options) ?? [])
        .filter(([value])=>group.dataset.options!=="time" || !Object.hasOwn(timeOptions,value))
        .map(([,status])=>status);
      const included=active.filter(status=>status==="include").length;
      const excluded=active.length-included;
      group.querySelector("summary span").textContent=[included&&"✓ "+included,excluded&&"− "+excluded].filter(Boolean).join("  ");
    }
    for(const b of host.querySelectorAll("button[data-mode]"))b.setAttribute("aria-pressed",b.dataset.mode===mode);
    $('[data-do=group]').setAttribute("aria-pressed",state.group);
    $('[data-filter=order]').value=state.order;
    $('[data-roll-label]').textContent=ranges?"Диапазон и тип":"Кубы и тип";
    const metric=state.order.startsWith("max-")?"Макс.":"Ср.";
    const suffix=state.order==="name"?"":state.order.endsWith("high")?" ↓":" ↑";
    $('[data-do=score]').textContent=metric+suffix;
    host.dataset.mode=mode;
  }
  function draw(){
    controls();
    if(loading)return;
    const pages=Math.max(1,Math.ceil(visible.length/pageSize));
    page=Math.max(0,Math.min(page,pages-1));
    count.textContent=`${visible.length} из ${rows.length}`;
    const offset=page*pageSize;
    const metric=state.order.startsWith("max-")?"max":"mean";
    let last;
    items.innerHTML=visible.slice(offset,offset+pageSize).map((s,i)=>{
      const label=state.group&&s.level!==last?`<div class="slc-group">${s.level?s.level+" круг":"Заговоры"}</div>`:"";
      last=s.level;
      return label+spellRow(s,i+offset,{ranges,metric});
    }).join("")||`<div class="sl-none">${rows.length?"Нет совпадений. Попробуйте снять часть фильтров.":"Нет доступных заклинаний. Проверьте права на компендиумы."}</div>`;
    $(".slc-scroll").scrollTop=0;
    $('[data-do=prev]').disabled=!page;
    $('[data-do=next]').disabled=page===pages-1;
    $(".slc-page").textContent=`${page+1} / ${pages}`;
  }
  function apply(){
    clearTimeout(timer);
    state.query=search.value;
    page=0;
    visible=findCatalog(rows,state);
    draw();
  }
  async function load(){
    request?.abort();
    request=new AbortController();
    const {signal}=request;
    loading=true;rows=[];visible=[];notice.hidden=true;items.replaceChildren();
    count.textContent="Загрузка…";
    controls();
    const progress=(n,total,size)=>{count.textContent=`${n} / ${total} · ${size} закл.`;};
    try{
      const data=await (api.catalog??collectCatalog)({signal,progress});
      if(signal.aborted)return;
      rows=data.rows;
      if(data.failures.length){
        notice.hidden=false;
        notice.textContent=`Не загружено · ${data.failures.length}. ${data.failures.slice(0,3).join(", ")}`;
      }
      choices();
    }catch(error){
      if(signal.aborted)return;
      notice.hidden=false;notice.textContent="Не удалось загрузить библиотеку. Нажмите «Обновить».";
      api.error(error);
    }
    if(!signal.aborted){loading=false;apply();}
  }
  search.oninput=()=>{clearTimeout(timer);timer=setTimeout(apply,70);};
  host.onchange=e=>{
    if(e.target.dataset.display==="ranges"){
      ranges=e.target.checked;
      const scroll=$(".slc-scroll").scrollTop;
      draw();
      $(".slc-scroll").scrollTop=scroll;
    }else if(e.target.dataset.filter==="order"){
      state.order=e.target.value;
      apply();
    }
  };
  host.onkeydown=e=>{
    if(e.key!=="Escape")return;
    e.preventDefault();e.stopPropagation();
    if(search.value){search.value="";apply();}else back();
  };
  host.onclick=async e=>{
    const b=e.target.closest("button");if(!b)return;
    const d=b.dataset;
    if(d.entry!=null){
      try{await api.librarySheet(visible[d.entry].uuid);}catch(error){api.error(error);}
      return;
    }
    if(d.mode){mode=d.mode;draw();return;}
    if(d.facet)cycleFacet(d.facet,d.value);
    switch(d.do){
      case "back":back();return;
      case "reset":state=startState();search.value="";break;
      case "reload":load();return;
      case "group":state.group=!state.group;break;
      case "score":
        if(state.order.startsWith("max-"))state.order=state.order==="max-high"?"max-low":"max-high";
        else state.order=state.order==="high"?"low":"high";
        break;
      case "prev":page--;draw();return;
      case "next":page++;draw();return;
    }
    apply();
  };
  host.ondragstart=e=>{
    const button=e.target.closest("[data-entry]");
    if(!button || !e.dataTransfer)return;
    const {uuid}=visible[button.dataset.entry];
    e.dataTransfer.setData("text/plain",JSON.stringify({type:"Item",uuid}));
    e.stopPropagation();
  };
  if(api.libraryDrop){
    const footer=$(".slc-footer");
    footer.ondragover=e=>e.preventDefault();
    footer.ondrop=e=>{e.preventDefault();api.libraryDrop(e.dataTransfer.getData("text/plain"));};
  }
  load();search.focus();
  return {focus:()=>search.focus(),destroy(){request.abort();clearTimeout(timer);host.remove();}};
}
