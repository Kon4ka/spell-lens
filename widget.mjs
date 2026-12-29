import {isPrepared,readSpell,manualOrder} from "./model.mjs";
import {esc,hue,spellTitle,spellAccent} from "./visual.mjs";
import {clamp,positionFan} from "./geometry.mjs";

const symbols={
  book:"M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M6 9l2 .5M6 13l2 .5M16 9.5l2-.5M16 13.5l2-.5",
  arc:"M2 17a10 10 0 0 1 20 0M12 4l2 3-2 3-2-3Z M1 17h3v3H1zM20 17h3v3h-3z",
  row:"M2 8h5v8H2zM9.5 8h5v8h-5zM17 8h5v8h-5z",
  drag:"M3 8h6l3-3 3 3h6M3 16h6l3 3 3-3h6M6 12h12",
  next:"M8 5l8 7-8 7",prev:"M16 5l-8 7 8 7",
  star:"M12 1l2.8 7 7.5.8-5.7 5 .9 7.7-5.5-3.8-5.5 3.8.9-7.7-5.7-5L9.2 8Z",
  spark:"M12 2Q13 11 22 12 13 13 12 22 11 13 2 12 11 11 12 2ZM4 2v4M2 4h4m14 14v4m-2-2h4"
};
const glyph=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[k]}"/></svg>`;
const control=(cmd,body,label,attrs="")=>`<button type="button" data-slw="${cmd}" aria-label="${esc(label)}" ${attrs}>${body}</button>`;
const title=text=>`title="${esc(text)}"`;
const join=xs=>xs.filter(Boolean).map(esc).join(" · ");
const image=s=>s.img?`<img draggable="false" alt="" src="${esc(s.img)}">`:glyph("spark");
const position=(x,y)=>`left:${x}px;top:${y}px`;
const slotCapacity=pool=>Number(pool?.override ?? pool?.max ?? 0);

function showsCircle(level,pools,atLevel) {
  if(level===0)return atLevel.length>0;
  if(slotCapacity(pools["spell"+level])>0)return true;
  const pact=pools.pact;
  return atLevel.some(({system})=>{
    if(system.method==="pact")return slotCapacity(pact)>0 && Number(pact.level)>=level;
    return system.properties?.has?.("ritual") || ["ritual","innate","atwill"].includes(system.method);
  });
}

function meter(level,pools,total) {
  const pool=pools["spell"+level];
  const max=slotCapacity(pool), left=Number(pool?.value ?? 0);
  const empty=level>0 && max && left===0;
  let dots=!level?"∞":max>5||left>max?`${left}/${max}`:max?Array.from({length:max},(_,i)=>`<i class="${i<left?"on":""}"></i>`).join(""):"–";
  const label=(level?`${level} круг, ячейки ${left} из ${max}`:"Заговоры")+`, подготовлено ${total}`;
  return control("level",`<b>${level}</b><span>${dots}</span>`,label,`data-level="${level}" aria-expanded="false" class="${empty?"spent":""}" ${!total?'aria-disabled="true"':""}`);
}

function tile(s,p,fav) {
  const parts=s.acts.flatMap(a=>a.damage), d=parts[0];
  const shortTime={action:"Действ.",bonus:"Бонус",reaction:"Реакция"};
  const label=d?.formula?.replace(/\s/g,"") || s.acts.flatMap(a=>a.checks)[0]?.replace("Атака ","").replace(" Сл "," ") || shortTime[s.time] || s.activation || "—";
  const marks=[s.conc?"К":"",s.ritual?"Р":"",s.time==="bonus"?"Б":s.time==="reaction"?"↶":""].filter(Boolean).join(" ");
  const info=join([s.name,s.citation]);
  const {motif,tint,colored}=spellAccent(s);
  return control("spell",`<span class="slw-icon">${image(s)}${fav?glyph("star"):""}${marks?`<small>${marks}</small>`:""}</span>
    <strong>${esc(label)}${parts.length>1?" …":""}</strong>`,s.name,
    `style="${position(p.x,p.y)};--tint:${tint};--accent:${colored?tint:"transparent"}" data-motif="${motif}" data-id="${esc(s.id)}" aria-description="${info}" aria-expanded="false"`);
}

function details(s,snap,fav,upcasts) {
  const checks=s.acts.filter(a=>a.damage.length||a.checks.length);
  const lines=checks.map(a=>{
    const saved={half:"При успехе — половина",none:"При успехе — без урона",full:"При успехе — полный урон"}[a.save];
    return `<section>${checks.length>1?`<small>${esc(a.name)}</small>`:""}
      ${a.checks.length?`<b>${join(a.checks)}</b>`:""}
      ${a.damage.map(d=>`<div class="slw-numbers" style="--tint:${hue(d)}"><strong>${esc(d.formula)||"—"}</strong><b>${d.range??"—"}</b><span>${esc(d.type)}</span></div>`).join("")}
      ${saved && a.damage.length?`<small>${saved}</small>`:""}</section>`;
  }).join("");
  const pool=snap.pools["spell"+s.level], pact=snap.pools.pact;
  const slots=s.level && pool?.max ? `Ячейки ${pool.value}/${pool.max}`:"";
  const uses=s.uses?`Использования ${s.uses}`:"";
  const pactInfo=pact?.max?`Договор ${pact.value}/${pact.max} (${pact.level} кр.)`:"";
  const status=join([slots,pactInfo,uses]);
  const warn=s.conc && snap.concentration ? `<div class="slw-warning">Концентрация занята · ${esc(snap.concentration)}</div>`:"";
  const upgrades=upcasts.map(({key,level,type,value})=>{
    const label=`Усилить до ${level}-го круга · ${type==="pact"?"договор · ":""}доступно ${value}`;
    return control("upcast",`${type==="pact"?"Д":""}${level}`,label,`data-slot="${esc(key)}" ${title(label)}`);
  }).join("");
  return `<div class="slw-scroll">
    <div class="slw-heading"><span>${join([s.level?`${s.level} круг`:"Заговор",s.school])}</span>
      ${control("favorite",glyph("star"),"Избранное",`aria-pressed="${fav}" title="Избранное"`)}</div>
    <div class="slw-name">${spellTitle(s.name)}</div>
    <div class="slw-sub">${join([s.citation,s.source])}</div>
    ${lines}${warn}
    <div class="slw-props">${join([s.activation,s.range,s.target])}<br>${join([s.conc&&"Концентрация",s.ritual&&"Ритуал",s.duration,s.components])}</div>
    ${s.condition?`<div>${esc(s.condition)}</div>`:""}
    ${status?`<div class="slw-sub">${status}</div>`:""}
    <div class="slw-desc">…</div>
    <small>${join([snap.name,checks.some(a=>a.damage.length)&&"За один бросок без усиления"])}</small>
    </div><div class="slw-actions">
    ${control("sheet",glyph("book"),"Открыть заклинание",title("Открыть заклинание"))}
    ${upgrades?`<div class="slw-upcast" role="group" aria-label="Усиление"><span>Усилить</span><div>${upgrades}</div></div>`:""}</div>`;
}

export function mountWidget(root,api,options) {
  const ctrl=new AbortController();
  const on=(el,event,handler,settings={})=>el.addEventListener(event,handler,{...settings,signal:ctrl.signal});
  root.classList.add("slw");
  root.innerHTML='<div class="slw-rail"></div><div class="slw-fan"></div><aside class="slw-card" hidden></aside>';
  const [rail,fan,card]=root.children;
  const button=(el,k)=>el.querySelector(`[data-slw="${k}"]`);
  const circles=Array.from({length:10},()=>[]);
  const parsed=new Map();
  let snap,subset,favorites,active,layout,level,locked=false,drag,point=options.point,
    hideTimer,cardTimer,readTimer,version=0,mode=options.mode,blocked=false,lastTouch=0;
  const railKey=()=>rail.querySelector(`[data-level="${level}"]`);
  const tileKey=id=>fan.querySelector(`[data-id="${CSS.escape(id)}"]`);
  function displaySpell(item){
    if(!parsed.has(item.id))parsed.set(item.id,readSpell(item));
    return parsed.get(item.id);
  }
  const cancelHide=()=>{clearTimeout(hideTimer);hideTimer=null;};
  function closeCard(){
    clearTimeout(cardTimer);
    clearTimeout(readTimer);
    version++;
    if(active)tileKey(active.id)?.setAttribute("aria-expanded","false");
    active=null;
    card.hidden=true;
    card.replaceChildren();
  }
  function fold(){
    cancelHide();
    closeCard();
    fan.replaceChildren();
    railKey()?.setAttribute("aria-expanded","false");
    railKey()?.classList.remove("pinned");
    layout=level=undefined;
    locked=false;
  }
  function later(){
    cancelHide();
    if(!locked && !drag)hideTimer=setTimeout(fold,400);
  }
  function inPreview(target){
    return target instanceof Node && (card.contains(target) || !!(active && tileKey(active.id)?.contains(target)));
  }
  function leavePreview(event){
    if(event.pointerType==="touch" || !active || !inPreview(event.target) || inPreview(event.relatedTarget))return;
    clearTimeout(cardTimer);
    cardTimer=setTimeout(closeCard,360);
  }
  function place(){
    const space=innerHeight-20;
    rail.style.setProperty("--step",clamp(Math.floor((space-96)/Math.max(1,rail.children.length-3)),25,39)+"px");
    const dx=Math.max(0,innerWidth-rail.offsetWidth-16),dy=Math.max(0,innerHeight-rail.offsetHeight-16);
    const x=point?clamp(point.x,0,1)*dx:Math.min(96,dx);
    const y=point?clamp(point.y,0,1)*dy:Math.max(0,dy-112);
    rail.style.left=Math.round(x+8)+"px";
    rail.style.top=Math.round(y+8)+"px";
  }
  function preview(id){
    if(active?.id===id || !tileKey(id))return;
    closeCard();
    active=parsed.get(id);
    if(!active)return;
    const rect=tileKey(id).getBoundingClientRect();
    tileKey(id).setAttribute("aria-expanded","true");
    const token=version;
    const {motif,tint,colored}=spellAccent(active);
    card.dataset.motif=motif;
    card.style.setProperty("--accent",colored?tint:"transparent");
    card.innerHTML=details(active,snap,favorites.has(id),api.upcastOptions?.(id) ?? []);
    card.hidden=false;
    const {above,cardEdge,maxHeight,right,cardSide}=layout;
    if(cardSide){
      const width=Math.min(362,cardSide.max-cardSide.min);
      const maxHeight=Math.min(540,innerHeight-18);
      card.style.width=width+"px";
      card.style.maxHeight=maxHeight+"px";
      card.style.left=(right?cardSide.min:cardSide.max-width)+"px";
      // Keep short previews beside the hovered tile as enriched content arrives.
      card.style.setProperty("--origin",Math.max(9,rect.top-48)+"px");
      card.style.top="var(--origin)";
      card.style.bottom="auto";
    }else{
      const bounds=rail.getBoundingClientRect();
      const available=right?innerWidth-bounds.right-16:bounds.left-16;
      const width=Math.min(362,Math.max(250,available),innerWidth-16);
      card.style.width=width+"px";
      card.style.maxHeight=clamp(maxHeight,90,540)+"px";
      const low=right&&available>=width?bounds.right+8:8;
      const high=!right&&available>=width?bounds.left-width-8:innerWidth-width-8;
      card.style.left=clamp(rect.left+rect.width/2-width/2,low,high)+"px";
      card.style.top=above?"auto":cardEdge+"px";
      card.style.bottom=above?innerHeight-cardEdge+"px":"auto";
    }
    card.classList.toggle("beside",!!cardSide);
    card.classList.toggle("below",!cardSide&&!above);
    readTimer=setTimeout(async()=>{
      try{
        const html=await api.description(id);
        if(version===token)card.querySelector(".slw-desc").innerHTML=html||"Описание не заполнено.";
      }catch(err){
        if(version===token)card.querySelector(".slw-desc").textContent="Откройте лист для просмотра описания.";
        console.warn("Spell Lens | описание",err);
      }
    },api.hasDescription?.(id)?0:65);
  }
  function showPage(requested=0){
    closeCard();
    const rect=railKey().getBoundingClientRect();
    layout=positionFan(rail.getBoundingClientRect(),rect.top+rect.height/2,subset.length,mode,innerWidth,innerHeight,requested);
    const {left,y0,span,w,arc,bottom,curves,tiles,pages,page,navX,navY}=layout;
    fan.classList.toggle("slw-arc",arc);
    let base;
    if(arc){
      base=`<svg class="slw-curve" width="${span+w}" height="${bottom-y0}" style="${position(left,y0)}" fill="none" aria-hidden="true">
      ${curves.map(path=>`<path d="${path}" stroke="#c3a576" stroke-opacity=".65" stroke-width="1.5"/>`).join("")}</svg>`;
    }else{
      base=`<div class="slw-bar" style="${position(left-6,y0-5)};width:${span+w+12}px"></div>`;
    }
    const nav=pages>1?`<div class="slw-pages" style="${position(navX,navY)}">${control("prev",glyph("prev"),"Назад")}<span>${page+1}/${pages}</span>${control("next",glyph("next"),"Дальше")}</div>`:"";
    fan.innerHTML=base+tiles.map(p=>tile(displaySpell(subset[p.i]),p,favorites.has(subset[p.i].id))).join("")+nav;
  }
  function openLevel(n,lock=false,page=0){
    cancelHide();
    if(n===level){
      if(lock){
        if(locked){fold();return;}
        railKey().classList.add("pinned");
        locked=true;
      }
      return;
    }
    fold();
    subset=circles[n];
    if(!subset.length)return;
    level=n;
    locked=lock;
    railKey().classList.toggle("pinned",locked);
    railKey().setAttribute("aria-expanded","true");
    showPage(page);
  }
  function refreshFavorites(){
    favorites=api.favorites();
    if(layout)showPage(layout.page);
  }
  let previousRail;
  function refresh(){
    const current=level,keep=locked,page=layout?.page;
    const id=active && (card.matches(":hover") || tileKey(active.id)?.matches(":hover")) ? active.id : null;
    fold();
    snap=api.snapshot();
    favorites=api.favorites();
    parsed.clear();
    for(const circle of circles)circle.length=0;
    for(const item of snap.items){
      if(isPrepared(item))circles[item.system.level ?? 0]?.push(item);
    }
    for(const circle of circles)circle.sort(manualOrder);
    const levels=Array.from({length:10},(_,i)=>9-i).filter(i=>showsCircle(i,snap.pools,circles[i]));
    root.hidden=!levels.some(n=>circles[n].length);
    if(root.hidden)return false;
    const markup=control("move",glyph("drag"),"Переместить",title(`${snap.name} · Перетащить виджет`))+
      levels.map(n=>meter(n,snap.pools,circles[n].length)).join("")+
      control("mode",glyph(mode==="arc"?"row":"arc"),"Сменить раскладку",title(mode==="arc"?"Разложить в ряд":"Разложить полукругом"))+
      control("open",glyph("book"),"Полная книга",title(`${snap.name} · Открыть книгу`));
    if(markup!==previousRail){
      rail.innerHTML=markup;
      previousRail=markup;
      place();
    }
    if(current!==undefined && levels.includes(current)){
      openLevel(current,keep,page);
      if(layout && id)preview(id);
      if(!root.matches(":hover"))later();
    }
    return true;
  }
  function turn(delta) {
    if(layout?.pages>1)showPage((layout.page+layout.pages+delta)%layout.pages);
  }
  async function cast(id,slot){
    if(blocked || !id)return;
    blocked=true;
    fold();
    try {await api.cast(id,slot);} catch(err){api.error(err);}
    finally{setTimeout(()=>{blocked=false;},300);}
  }
  const action=e=>e.target.closest?.("[data-slw]");
  on(root,"pointerover",e=>{
    cancelHide();
    if(inPreview(e.target))clearTimeout(cardTimer);
    if(drag||e.pointerType==="touch")return;
    const b=action(e),k=b?.dataset.slw;
    if(k==="level"&&!locked)openLevel(Number(b.dataset.level));
    if(k==="spell")preview(b.dataset.id);
  });
  on(root,"pointerout",leavePreview);
  on(root,"pointerleave",later);
  // Keep the walk from tile to preview open without putting an invisible
  // click target over the tabletop. A click on the map always dismisses it.
  on(document,"pointermove",e=>{
    if(!layout || locked || drag || root.contains(e.target))return;
    const {left,span,w,top,bottom}=layout;
    const x=e.clientX,y=e.clientY;
    const inside=x>=left-16 && x<=left+span+w+16 &&
      y>=top-42 && y<=bottom+42;
    if(inside)cancelHide();
    else if(!hideTimer)later();
  });
  on(window,"blur",fold);
  on(root,"pointerdown",e=>{
    if(e.pointerType==="touch")lastTouch=Date.now();
    e.stopPropagation();
    const b=action(e);
    if(b?.dataset.slw!=="move" || e.button!==0)return;
    fold();
    const rect=rail.getBoundingClientRect();
    drag={x:e.clientX-rect.left,y:e.clientY-rect.top};
    b.setPointerCapture(e.pointerId);
  });
  on(root,"pointermove",e=>{
    if(!drag)return;
    point={x:clamp((e.clientX-drag.x-8)/Math.max(1,innerWidth-rail.offsetWidth-16),0,1),
      y:clamp((e.clientY-drag.y-8)/Math.max(1,innerHeight-rail.offsetHeight-16),0,1)};
    place();
  });
  function drop(){
    if(!drag)return;
    drag=null;
    options.store(mode,point);
  }
  on(root,"lostpointercapture",drop);
  on(root,"pointerup",drop);
  on(root,"pointercancel",drop);
  on(root,"contextmenu",e=>{
    const b=action(e);
    if(b?.dataset.slw!=="spell")return;
    e.preventDefault();e.stopPropagation();
    fold();api.sheet(b.dataset.id);
  });
  on(root,"click",e=>{
    const b=action(e);
    if(!b||b.closest(".slw-desc"))return;
    e.stopPropagation();
    switch(b.dataset.slw){
      case "level":openLevel(Number(b.dataset.level),true);break;
      case "prev":turn(-1);break;
      case "next":turn(1);break;
      case "open":fold();options.open();break;
      case "mode":{
        mode=mode==="arc"?"row":"arc";
        options.store(mode,point);
        refresh();break;
      }
      case "spell":
        if(Date.now()-lastTouch<800 && active?.id!==b.dataset.id){locked=true;preview(b.dataset.id);}
        else cast(b.dataset.id);
        break;
      case "upcast":cast(active?.id,b.dataset.slot);break;
      case "sheet":if(active)api.sheet(active.id);fold();break;
      case "favorite":{
        if(!active)return;
        const id=active.id;
        if(favorites.has(id))favorites.delete(id);else favorites.add(id);
        api.save(favorites);
        b.setAttribute("aria-pressed",String(favorites.has(id)));
        const tile=tileKey(id).querySelector(".slw-icon");
        tile.querySelector("svg:not(:first-child)")?.remove();
        if(favorites.has(id))tile.insertAdjacentHTML("beforeend",glyph("star"));
        break;
      }
    }
  });
  on(root,"wheel",e=>{
    e.stopPropagation();
    if(!layout || rail.contains(e.target) || card.contains(e.target) || !e.deltaY)return;
    e.preventDefault();
    turn(Math.sign(e.deltaY));
  },{passive:false});
  on(rail,"scroll",fold);
  on(root,"focusin",e=>{
    if(inPreview(e.target))clearTimeout(cardTimer);
    const b=action(e);
    if(b?.dataset.slw==="spell" && Date.now()-lastTouch>=800)preview(b.dataset.id);
  });
  on(root,"focusout",leavePreview);
  on(document,"pointerdown",e=>{if(layout && !root.contains(e.target))fold();},{capture:true});
  on(document,"keydown",e=>{
    if(level===undefined)return;
    if(e.key==="Escape"){fold();e.stopPropagation();return;}
    if(!root.contains(e.target)||!["ArrowLeft","ArrowRight"].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    const i=active?subset.findIndex(item=>item.id===active.id)+(e.key==="ArrowLeft"?-1:1):0;
    const s=subset[(i+subset.length)%subset.length];
    if(!tileKey(s.id))turn(e.key==="ArrowLeft"?-1:1);
    tileKey(s.id)?.focus();
  },{capture:true});
  on(window,"resize",()=>{fold();place();});
  refresh();
  return {refresh,refreshFavorites,fold,destroy(){ctrl.abort();fold();root.remove();}};
}
