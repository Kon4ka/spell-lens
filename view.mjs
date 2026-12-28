import {filterSpells,readSpell} from "./model.mjs";

export const esc = v => String(v ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const paths = {
  star:"M12 2l3 6.6 7 .9-5.2 5 .9 7-5.7-3.3-5.7 3.3.9-7-5.2-5 7-.9Z",
  lens:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6",
  book:"M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M6 9l2 .5M6 13l2 .5M16 9.5l2-.5M16 13.5l2-.5",
  magic:"M12 2q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10ZM4 2v4M2 4h4m14 14v4m-2-2h4",
  pin:"M8 3h8l-1 7 4 4H5l4-4ZM12 14v8",
  fire:"M11 22C1 19 5 10 8 8c0 3 2 4 2 4 3-5 0-10 0-10 11 6 13 17 4 20 2-4-1-6-1-6-2 1-3 4-2 6Z",
  ice:"M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4M18 19l-1-4 4-1",
  bolt:"M14 2 4 14h7l-1 8 10-12h-7Z", heart:"M12 21 3 12C-2 4 8 1 12 7c4-6 14-3 9 5Z",
  clear:"M6 6l12 12M6 18 18 6", arrow:"M4 12h16M14 6l6 6-6 6", reset:"M4 10a8 8 0 1 1 1 7M4 4v6h6"
};
const icon = (k,on=false) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${on?"currentColor":"none"}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const kindIcons = {fire:"fire",cold:"ice",lightning:"bolt",healing:"heart",temphp:"heart"};
const btn = (key,body,label,pressed,cls="") => `<button type="button" class="${cls}" data-cmd="${key}" title="${esc(label)}" aria-label="${esc(label)}" ${pressed == null?"":`aria-pressed="${pressed}"`}>${body}</button>`;
const select = (field,name,options) => `<select data-field="${field}" aria-label="${name}"><option value="">${name}</option>${Object.entries(options).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select>`;
const badge = (text,title) => `<span class="sl-mark" title="${title}">${text}</span>`;
const levelName = n => n ? `${n} круг` : "Заговор";
const colors={
  force:"#d54a4d",fire:"#cc8835",radiant:"#eec84b",acid:"#cfcb43",poison:"#a6c307",
  necrotic:"#73d59a",healing:"#64e8dd",temphp:"#64e8dd",cold:"#41c5eb",
  lightning:"#406fc1",thunder:"#ce7edf",psychic:"#e898e1",
  piercing:"#9fbad1",bludgeoning:"#c3a380",slashing:"#d89480"
};
export const hue=d=>Object.hasOwn(colors,d?.keys[0])?colors[d.keys[0]]:"#d7c8ad";

export function spellTitle(name) {
  const match=name.match(/^(.+?)\s+\[([^\[\]]+)\]$/);
  return match?`${esc(match[1])} <small>[${esc(match[2])}]</small>`:esc(name);
}

export function spellAccent(s) {
  const first=s.acts.find(a=>a.damage.length)?.damage[0];
  const control=s.acts.some(a=>a.statusSave);
  return {
    tint:first?hue(first):control?"#bb9ae8":"#d7c8ad",
    motif:first?.heal?"heal":control?"save":"",
    colored:!!first || control
  };
}

const groups = s => s.acts.filter(a=>a.damage.length || a.checks.length);
function stats(s,detail=false) {
  return groups(s).map(a => {
    const title = esc(a.name || s.name);
    const onSave = {half:"При успехе — половина урона",none:"При успехе — без урона",full:"При успехе — полный урон"}[a.save];
    return `${detail && groups(s).length>1 ? `<div class="sl-caption">${title}</div>` : ""}
      <div class="sl-stat" title="${title}">
        <span class="sl-check">${a.checks.map(esc).join("<br>") || (detail?"":"—")}</span>
        <div>${a.damage.map(d=>{
          const k = d.heal ? "healing" : d.keys[0];
          return `<div class="sl-roll" style="--tint:${hue(d)}"><strong>${esc(d.formula)||"—"}</strong><span>${d.range ?? "—"}</span><span class="sl-element sl-${Object.hasOwn(kindIcons,k)?k:"other"}">${kindIcons[k]?icon(kindIcons[k]):""}${esc(d.type)}</span></div>`;
        }).join("")}</div>
      </div>${detail && onSave && a.damage.length?`<div class="sl-muted">${onSave}</div>`:""}`;
  }).join("");
}
function row(s,state) {
  const fav = state.favorites.has(s.id);
  return `<div class="sl-row" data-spell="${esc(s.id)}">
    ${btn("fav",icon("star",fav),fav?"Убрать из избранного":"В избранное",fav,"sl-fav")}
    <button type="button" data-cmd="pick" class="sl-pick" aria-label="${esc(s.name)}, закрепить просмотр">
      <span class="sl-tier" title="${levelName(s.level)}">${s.level}</span>
      <span class="sl-name">${s.img?`<img loading="lazy" alt="" src="${esc(s.img)}">`:icon(kindIcons[s.acts.flatMap(a=>a.damage)[0]?.keys[0]] || "magic")}
        <span>${esc(s.name)}${s.conc?badge("К","Концентрация"):""}${s.ritual?badge("Р","Ритуал"):""}${s.uses?badge(esc(s.uses),"Использования"):""}${s.prepared?"":badge("−","Не подготовлено")}${s.duplicate?`<small>${esc([s.citation,s.source].filter(Boolean).join(" · ") || s.id)}</small>`:""}</span>
      </span>
      <span class="sl-time" title="${esc(s.activation)}">${esc(({action:"Дейст.",bonus:"Бонус",reaction:"Реакц."})[s.time] || s.activation || "—")}</span>
      <span class="sl-values">${stats(s) || `<span class="sl-muted">${esc([s.range,s.duration].filter(Boolean).join(" · ") || s.school)}</span>`}</span>
    </button></div>`;
}

export function mount(root,api) {
  const state = {query:"",ready:true,star:false,level:null,time:"",kind:"",focus:"",alpha:false,favorites:api.favorites()};
  let spells=[], visible=[], current, pinned, timer, version=0, busy=false, snapshot;
  const $ = sel=>root.querySelector(sel);
  root.classList.add("sl-panel");
  root.innerHTML = `<div class="sl-bar">
    <label class="sl-search">${icon("lens")}<input type="search" autocomplete="off" placeholder="Название, урон, спасбросок…" aria-label="Поиск заклинаний"></label>
    <div class="sl-switch">${btn("ready","Подготовлено","Подготовленные, заговоры и особые",true)}${btn("all","Все на листе","Все заклинания персонажа",false)}</div>
    ${btn("star",icon("star"),"Только избранное",false)}
    <div class="sl-count" aria-live="polite"></div></div>
    <div class="sl-slots"></div>
    <div class="sl-filters">
      ${select("time","Любое время",{action:"Действие",bonus:"Бонусное",reaction:"Реакция",minute:"Минуты",hour:"Часы"})}
      ${select("kind","Все эффекты",{damage:"Урон",heal:"Лечение",attack:"Атака",save:"Спасбросок",area:"По области",ritual:"Ритуал"})}
      ${select("focus","Концентрация",{free:"Без концентрации",conc:"Нужна концентрация"})}
      ${select("origin","Все книги",{})}
      ${btn("sort","А–Я","По алфавиту · повторное нажатие вернёт порядок листа",false)}
      ${btn("reset",icon("reset")+"Сброс","Сбросить фильтры и сортировку")}
      <span class="sl-active"></span>
    </div>
    <div class="sl-body"><section class="sl-left">
      <div class="sl-tablehead"><span>Круг</span><span>Заклинание</span><span>Время</span><span>Проверка</span><span>Кубы</span><span>Мин–макс</span><span>Тип</span></div>
      <div class="sl-list"></div></section><aside class="sl-preview"></aside></div>`;
  const search = $("input"), table = $(".sl-list"), preview = $(".sl-preview");
  const rows=new Map();
  const template=document.createElement("template");
  let selectedRow;

  // Keep the original nodes while filtering. Only parse new or changed rows.
  function drawRows() {
    const changed=[];
    for(const spell of visible){
      const cached=rows.get(spell.id);
      const favorite=state.favorites.has(spell.id);
      if(cached?.spell===spell && cached.favorite===favorite)continue;
      const html=row(spell,state);
      const entry={spell,favorite,html,node:cached?.node};
      if(cached?.html!==html)changed.push(entry);
      rows.set(spell.id,entry);
    }
    if(changed.length){
      template.innerHTML=changed.map(entry=>entry.html).join("");
      for(const entry of changed){
        entry.node=template.content.firstElementChild;
        entry.node.remove();
      }
    }
    if(!visible.length){
      table.innerHTML=`<div class="sl-none">${spells.length?"Ничего не найдено. Измените фильтры или выберите «Все на листе».":"На листе пока нет заклинаний."}</div>`;
      return;
    }
    const nodes=visible.map(spell=>rows.get(spell.id).node);
    if(nodes.length!==table.childElementCount || nodes.some((node,i)=>node!==table.children[i])){
      table.replaceChildren(...nodes);
    }
  }
  function slots() {
    const {pools, concentration} = snapshot;
    $(".sl-slots").innerHTML = btn("level-all","Все","Все круги",state.level==null)
      + Array.from({length:10},(_,i)=>{
        const pool = pools["spell"+i], max = Number(pool?.max ?? 0), left = Number(pool?.value ?? 0);
        const info = i ? max?`${left}/${max}`:"—" : "∞";
        return btn("level-"+i,`<b>${i}</b> <span>${info}</span>`,levelName(i)+(i?" · ячейки "+info:""),state.level===i,i && max && left===0?"sl-empty":"");
      }).join("") + (pools.pact?.max?`<span title="Ячейки договора">Дог. ${Number(pools.pact.value)}/${Number(pools.pact.max)}</span>`:"");
    const active=$(".sl-active");
    active.textContent=concentration ? "К · "+concentration : "";
    active.title=concentration ? "Текущая концентрация · "+concentration : "";
  }
  function show(s,force=false) {
    clearTimeout(timer);
    if (!force && current===s?.id) return;
    current=s?.id;
    const token=++version;
    selectedRow?.classList.remove("sl-selected");
    if (!s) {preview.replaceChildren();preview.removeAttribute("data-motif");preview.style.removeProperty("--accent");return;}
    const {motif,tint,colored}=spellAccent(s);
    preview.dataset.motif=motif;
    preview.style.setProperty("--accent",colored?tint:"transparent");
    selectedRow=rows.get(s.id).node;
    selectedRow.classList.add("sl-selected");
    const values=[["Время",s.activation],["Дистанция",s.range],["Цель",s.target],["Длительность",s.duration],["Компоненты",s.components],["Класс",s.source],["Источник",s.citation],["Условие",s.condition]];
    preview.innerHTML=`<div class="sl-detail">
      <div class="sl-kicker">${esc([levelName(s.level),s.school].filter(Boolean).join(" · "))} ${btn("pin",icon("pin"),pinned?"Открепить":"Закрепить",!!pinned)}</div>
      <div class="sl-title">${spellTitle(s.name)}</div>
      ${s.conc||s.ritual?`<div class="sl-tags">${[s.conc&&"Концентрация",s.ritual&&"Ритуал"].filter(Boolean).join(" · ")}</div>`:""}
      ${s.conc&&snapshot.concentration?`<div class="sl-warning">Уже есть концентрация · ${esc(snapshot.concentration)}</div>`:""}
      ${groups(s).length?`<div class="sl-box">${stats(s,true)}${s.acts.some(a=>a.damage.length)?'<div class="sl-muted">За один бросок · без усиления ячейкой</div>':""}</div>`:""}
      <dl>${values.filter(([,v])=>v).map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      <div class="sl-desc">…</div></div>
      <div class="sl-foot">${btn("sheet",icon("book"),"Открыть на листе заклинания")}${btn("cast",(s.prepared?"Применить":"Не подготовлено")+(s.prepared?icon("arrow"):""),s.prepared?"Использовать через D&D 5e":"Не подготовлено",null,"sl-cast")}</div>`;
    $('[data-cmd="cast"]').disabled=busy || !s.prepared;
    timer=setTimeout(async()=>{
      try {
        const html=await api.description(s.id);
        if (token===version) $(".sl-desc").innerHTML=html || "Нет описания.";
      } catch(err) {
        if (token===version) $(".sl-desc").textContent="Описание доступно на листе заклинания.";
        console.warn("Spell Lens | описание",err);
      }
    },api.hasDescription?.(s.id)?0:65);
  }
  function render(keep=false) {
    const scroll=keep?table.scrollTop:0;
    visible=filterSpells(spells,state);
    $(".sl-count").textContent=`${visible.length} из ${spells.length}`;
    for (const [k,v] of Object.entries({ready:state.ready,all:!state.ready,star:state.star,sort:state.alpha})) {
      $(`[data-cmd="${k}"]`).setAttribute("aria-pressed",String(v));
    }
    slots();
    drawRows();
    table.scrollTop=scroll;
    if (!visible.some(s=>s.id===pinned)) pinned=null;
    show(visible.find(s=>s.id===(pinned || (keep && current))) ?? visible[0],true);
  }
  function refresh() {
    snapshot=api.snapshot();
    spells=snapshot.items.map(readSpell);
    const ids=new Set(spells.map(s=>s.id));
    for(const id of rows.keys())if(!ids.has(id))rows.delete(id);
    const names=new Map();
    for(const s of spells) names.set(s.name,(names.get(s.name) ?? 0)+1);
    for(const s of spells) s.duplicate=names.get(s.name)>1;
    const origin=$('[data-field="origin"]');
    origin.length=1;
    for(const [field,prefix] of [["rules","r:"],["book","b:"]]){
      for(const value of [...new Set(spells.map(s=>s[field]).filter(Boolean))].sort()){
        origin.add(new Option(value,prefix+value));
      }
    }
    origin.value=state.origin || "";
    if(origin.selectedIndex<0){state.origin="";origin.selectedIndex=0;}
    render(true);
  }
  const controller=new AbortController();
  const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:controller.signal});
  on(search,"input",()=>{state.query=search.value;render();});
  on(root,"change",e=>{
    if (!e.target.dataset.field) return;
    if(e.target.closest(".sl-filters")) {state[e.target.dataset.field]=e.target.value;render();}
  });
  const locate=el=>rows.get(el.closest("[data-spell]")?.dataset.spell)?.spell;
  function hover(e) {
    if(pinned) return;
    const s=locate(e.target);
    if(s && s.id!==current) show(s);
  }
  on(table,"pointerover",hover);
  on(table,"focusin",hover);
  on(root,"keydown",e=>{
    e.stopPropagation();
    if(e.key==="Escape"){
      e.preventDefault();
      if(pinned){pinned=null;show(visible.find(s=>s.id===current),true);}
      else if(search.value){state.query=search.value="";render();}
      else api.close();
    }
    if(e.target!==search || !visible.length) return;
    if(["ArrowDown","ArrowUp"].includes(e.key)) {
      e.preventDefault();
      const i=visible.findIndex(s=>s.id===current);
      pinned=null;
      show(visible[Math.max(0,Math.min(visible.length-1,i+(e.key==="ArrowDown"?1:-1)))],true);
      $(".sl-selected")?.scrollIntoView({block:"nearest"});
    }
    if(e.key==="Enter"){e.preventDefault();$('[data-cmd="pin"]')?.click();}
  });
  on(root,"click",async e=>{
    const button=e.target.closest("button[data-cmd]");
    if(!button || button.closest(".sl-desc")) return;
    e.stopPropagation();
    const cmd=button.dataset.cmd;
    const s=locate(button) ?? visible.find(s=>s.id===current);
    if(cmd==="pick" || cmd==="pin") {
      pinned=pinned===s.id?null:s.id;show(s,true);return;
    }
    if(cmd==="fav"){
      if(state.favorites.has(s.id)) state.favorites.delete(s.id);else state.favorites.add(s.id);
      api.save(state.favorites);render(true);return;
    }
    if(cmd==="sheet"){api.sheet(s.id);return;}
    if(cmd==="cast"){
      if(busy || !s?.prepared) return;
      busy=button.disabled=true;
      try{await api.cast(s.id);}catch(err){api.error(err);}
      finally{busy=false;const b=$('[data-cmd="cast"]');if(b)b.disabled=!visible.find(v=>v.id===current)?.prepared;}
      return;
    }
    if(cmd==="ready"||cmd==="all") state.ready=cmd==="ready";
    if(cmd==="star") state.star=!state.star;
    if(cmd==="sort") state.alpha=!state.alpha;
    if(cmd.startsWith("level-")) state.level=cmd==="level-all"?null:Number(cmd.slice(6));
    if(cmd==="reset"){
      Object.assign(state,{star:false,level:null,time:"",kind:"",focus:"",origin:"",query:"",alpha:false,ready:true});
      pinned=null;search.value="";root.querySelectorAll("select").forEach(el=>el.value="");
    }
    render();
  });
  refresh();
  function refreshFavorites(){
    state.favorites=api.favorites();
    render(true);
  }
  return {refresh,refreshFavorites,focus:()=>{search.focus();search.select();},destroy:()=>{controller.abort();clearTimeout(timer);version++;}};
}
