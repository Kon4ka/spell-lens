import {collectCatalog,findCatalog} from "./catalog.mjs";
import {types} from "./model.mjs";
import {esc,icon,hue,kindIcons,castingIcon} from "./visual.mjs";

const pageSize=80;
const startState=()=>({query:"",level:null,time:"",focus:"",order:"name",group:true});
const timeOptions={action:"Действие",bonus:"Бонусное",free:"Свободное",reaction:"Реакция"};
const timeUnits={minute:"Минуты",hour:"Часы",day:"Дни",special:"Особое"};
const meanHelp="Средний урон за один бросок без усиления. Для разных действий берётся наибольшее значение. Лечение не учитывается.";
const option=(key,name)=>`<option value="${esc(key)}">${esc(name)}</option>`;
const listOptions=(all,obj)=>option("",all)+Object.entries(obj).map(([k,v])=>option(k,v)).join("");
const modeIcon=table=>`<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${table?"M2 3h16v14H2zM2 8h16M2 12h16M8 3v14":"M2 4h2m2 0h12M2 10h2m2 0h12M2 16h2m2 0h12"}"/></svg>`;
function spellRow(s,index){
  const marks=castingIcon(s.time,s.activation)+(s.conc?castingIcon("conc"):"")+(s.ritual?'<span class="sl-mark" title="Ритуал">Р</span>':"");
  const info=[s.school,s.distance,s.classes.join(", ")].filter(Boolean).join(" · ");
  const rolls=s.parts.map(d=>{
    const symbol=Object.hasOwn(kindIcons,d.keys[0])?icon(kindIcons[d.keys[0]]):"";
    return `<span class="slc-roll" style="--tint:${hue(d)}"><b>${esc(d.formula)}</b><span>${symbol}${esc(d.type)}</span></span>`;
  }).join("");
  return `<button type="button" class="slc-row" draggable="true" data-entry="${index}" title="${esc([s.name,info,s.pack].filter(Boolean).join("\n"))}">
    <span class="slc-identity"><span class="slc-art">${s.img?`<img draggable="false" loading="lazy" src="${esc(s.img)}" alt="">`:icon(kindIcons[s.parts[0]?.keys[0]]||"magic")}</span>
    <span>${esc(s.name)}<small>${esc(info)}</small></span></span>
    <span class="slc-level">${s.level}</span><span class="slc-marks">${marks}</span>
    <span class="slc-rolls">${rolls||"—"}</span><span class="slc-mean">${s.mean==null?"—":String(s.mean).replace(".",",")}</span>
    <span class="slc-source" title="${esc(s.pack)}">${esc(s.source)}</span></button>`;
}

export function mountLibrary(host,api,back){
  const $=selector=>host.querySelector(selector);
  const filters={element:"Тип урона или лечение",kind:"Эффект",cls:"Класс",school:"Школа",rules:"Редакция",book:"Книга",pack:"Компендиум"};
  let state=startState(),rows=[],visible=[],page=0,mode="table",loading=true,request,timer;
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
      <div class="slc-label">Круг</div>
      <div class="slc-levels">${Array.from({length:10},(_,i)=>`<button type="button" data-circle="${i}" title="${i?i+" круг":"Заговоры"}">${i}</button>`).join("")}</div>
      <div class="slc-label">Время накладывания</div>
      <div class="slc-times">${Object.entries(timeOptions).map(([k,v])=>`<button type="button" data-time="${k}">${castingIcon(k)}${v}</button>`).join("")}</div>
      <select data-filter="time" aria-label="Другое время"></select>
      <div class="slc-label">${castingIcon("conc")} Концентрация</div>
      <div class="slc-focus"><button type="button" data-focus="">Все</button><button type="button" data-focus="yes">Нужна</button><button type="button" data-focus="no">Без</button></div>
      <div class="slc-selects">${Object.entries(filters).map(([k,v])=>`<select aria-label="${v}" data-filter="${k}">${option("",v)}</select>`).join("")}</div>
    </aside>
    <div class="slc-results">
    <div class="slc-tools"><b aria-live="polite"></b><span class="slc-spacer"></span>
      <button type="button" data-do="group">По кругам</button>
      <select aria-label="Сортировка" data-filter="order" title="${meanHelp}">${option("name","Название А–Я")+option("high","Урон ↓")+option("low","Урон ↑")}</select>
    </div>
    <div class="slc-notice" hidden></div>
    <div class="slc-scroll"><div class="slc-head"><span>Заклинание</span><span>Круг</span><span>Время</span><span>Кубы и тип</span><button type="button" title="${meanHelp}" data-do="mean">Ср. ↓</button><span>Источник</span></div>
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
    for(const k of Object.keys(filters)){
      const el=$('[data-filter="'+k+'"]');
      el.innerHTML=listOptions(filters[k],options[k]??names(k));
      el.disabled=el.length===1;
      if(state[k] && !Array.from(el.options).some(o=>o.value===state[k]))state[k]="";
    }
    const units={...timeUnits};
    for(const row of rows)if(row.time && !timeOptions[row.time] && !units[row.time])units[row.time]=row.activation;
    $('[data-filter=time]').innerHTML=listOptions("Другое время",units);
  }
  function controls(){
    for(const b of host.querySelectorAll("button[data-circle],button[data-time],button[data-focus],button[data-mode],[data-do=group]")){
      const d=b.dataset;
      const active=d.mode?d.mode===mode:d.time?d.time===state.time:d.circle?Number(d.circle)===state.level:d.focus!=null?d.focus===state.focus:state.group;
      b.setAttribute("aria-pressed",active);
    }
    for(const el of host.querySelectorAll("select")){
      const key=el.dataset.filter;
      el.value=key==="time" && timeOptions[state.time]?"":state[key]??"";
    }
    $('[data-do=mean]').textContent=state.order==="low"?"Ср. ↑":state.order==="high"?"Ср. ↓":"Ср.";
    host.dataset.mode=mode;
  }
  function draw(){
    controls();
    if(loading)return;
    const pages=Math.max(1,Math.ceil(visible.length/pageSize));
    page=Math.max(0,Math.min(page,pages-1));
    count.textContent=`${visible.length} из ${rows.length}`;
    const offset=page*pageSize;
    let last;
    items.innerHTML=visible.slice(offset,offset+pageSize).map((s,i)=>{
      const label=state.group&&s.level!==last?`<div class="slc-group">${s.level?s.level+" круг":"Заговоры"}</div>`:"";
      last=s.level;
      return label+spellRow(s,i+offset);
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
  host.onchange=e=>{if(e.target.dataset.filter){state[e.target.dataset.filter]=e.target.value;apply();}};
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
    if(d.circle)state.level=state.level===Number(d.circle)?null:Number(d.circle);
    if(d.time)state.time=state.time===d.time?"":d.time;
    if(d.focus!=null)state.focus=d.focus;
    switch(d.do){
      case "back":back();return;
      case "reset":state=startState();search.value="";break;
      case "reload":load();return;
      case "group":state.group=!state.group;break;
      case "mean":state.order=state.order==="high"?"low":"high";break;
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
