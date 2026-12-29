import {mount} from "./view.mjs";
import {isPrepared,upcastSlots} from "./model.mjs";
import {mountWidget} from "./widget.mjs";

const ID = "spell-lens";
const windows = new Map();
let dock, dockActor, dockTimer;
const inUse=new Set();
const canOpen = actor => actor?.isOwner && ["character","npc"].includes(actor.type);
const warn = message => ui.notifications.warn(message);
function report(error) {
  console.error("Spell Lens | ошибка",error);
  ui.notifications.error("Заклинания · "+error.message);
}

function adapter(app) {
  const actor = app.actor;
  const key = [ID,game.world.id,game.user.id,actor.uuid].join(".");
  const descriptions = new Map();
  const get = id => {
    const item = actor.items.get(id);
    if (!canOpen(actor) || item?.type!=="spell") throw new Error("Заклинание недоступно");
    return item;
  };
  const higherSlots=item=>upcastSlots(item,actor.system.spells ?? {},CONFIG.DND5E.spellcasting);
  return {
    snapshot() {
      descriptions.clear();
      const concentration = actor.concentration;
      return {
        name:actor.name,
        items:actor.items.filter(i=>i.type==="spell"),
        pools:actor.system.spells ?? {},
        concentration:Array.from(concentration?.items ?? [],i=>i.name).join(", ")
          || (concentration?.effects?.size?"Активна":"")
      };
    },
    favorites() {
      try {return new Set(JSON.parse(localStorage.getItem(key) || "[]"));}
      catch {return new Set();}
    },
    save(ids) {
      try {
        localStorage.setItem(key,JSON.stringify([...ids]));
        if(app.panel && dockActor===actor)dock?.refreshFavorites();
        if(!app.panel)windows.get(actor.uuid)?.panel?.refreshFavorites();
      }
      catch {warn("Не удалось сохранить избранное в этом браузере.");}
    },
    hasDescription:id=>descriptions.has(id),
    description(id) {
      if (descriptions.has(id)) return descriptions.get(id);
      const request=get(id).getChatData({secrets:actor.isOwner}).then(data=>data.description);
      if(descriptions.size>=32)descriptions.delete(descriptions.keys().next().value);
      descriptions.set(id,request);
      request.catch(()=>{
        if(descriptions.get(id)===request)descriptions.delete(id);
      });
      return request;
    },
    sheet:id=>get(id).sheet.render({force:true}),
    async librarySheet(uuid){
      const item=await fromUuid(uuid);
      if(item?.type!=="spell" || !(item.pack?game.packs.get(item.pack)?.visible:item.testUserPermission(game.user,"OBSERVER")))throw new Error("Заклинание недоступно");
      return item.sheet.render({force:true});
    },
    upcastOptions:id=>higherSlots(get(id)),
    async cast(id,slot) {
      const item=get(id);
      if(!isPrepared(item)) return warn("Заклинание не подготовлено.");
      if(!item.system.activities?.filter(a=>a.canUse).length) return warn("Нет доступной активности. Проверьте лист заклинания.");
      if(slot && !higherSlots(item).some(option=>option.key===slot))return warn("Для усиления больше нет этой ячейки.");
      const key=actor.uuid+"."+item.id;
      if(inUse.has(key))return;
      inUse.add(key);
      try {return await (slot?item.use({spell:{slot}},{configure:true}):item.use());}
      finally {inUse.delete(key);}
    },
    error:report,
    close:()=>app.close()
  };
}

function selectedActor(){
  const controlled=globalThis.canvas?.tokens?.controlled ?? [];
  if(controlled.length>1)return null;
  return controlled.length ? controlled[0].actor : game.user.character;
}

function removeDock(){
  clearTimeout(dockTimer);
  dock?.destroy();
  dock=dockActor=null;
}

function toggleWidget(actor){
  if(dock && (!actor || dockActor.uuid===actor.uuid))return removeDock();
  actor ??= selectedActor();
  if(!canOpen(actor))return warn("Выберите один свой токен или откройте виджет из листа.");
  removeDock();
  const key=[ID,"dock",game.world.id,game.user.id].join(".");
  let prefs={};
  try {prefs=JSON.parse(localStorage.getItem(key)) || {};}catch {}
  const host=document.createElement("div");
  document.body.append(host);
  const api=adapter({actor});
  try {
    dock=mountWidget(host,api,{
      point:Number.isFinite(prefs.point?.x)&&Number.isFinite(prefs.point?.y)?prefs.point:null,
      mode:prefs.mode==="arc"?"arc":"row",
      store(mode,point){try {localStorage.setItem(key,JSON.stringify({mode,point}));}catch {}},
      open:()=>open(actor)
    });
    dockActor=actor;
    if(host.hidden){
      removeDock();
      warn("У персонажа нет доступных подготовленных заклинаний.");
    }
  }catch(err){host.remove();report(err);}
}

function scheduleDock(){
  clearTimeout(dockTimer);
  dockTimer=setTimeout(()=>{
    if(!canOpen(dockActor))return removeDock();
    try {
      if(!dock.refresh())removeDock();
    }catch(err){report(err);}
  },60);
}

class SpellLens extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes:["spell-lens"],
    window:{title:"Заклинания",icon:"fa-solid fa-book-open",resizable:true,minimizable:true},
    position:{width:1120,height:690}
  };
  constructor(actor) {
    super({position:{width:Math.min(1120,Math.floor(window.innerWidth*.96)),height:Math.min(690,Math.floor(window.innerHeight*.9))}});
    this.actor=actor;
  }
  get title() {return `Заклинания · ${this.actor?.name ?? ""}`;}
  async _renderHTML() {return document.createElement("div");}
  _replaceHTML(result,content) {
    this.panel?.destroy();
    content.replaceChildren(result);
    this.panel=mount(result,adapter(this));
  }
  refreshSoon() {
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>{
      if(!canOpen(this.actor)) return this.close();
      try{this.panel?.refresh();}catch(err){report(err);}
    },90);
  }
  async close(options) {
    const result=await super.close(options);
    if(!this.rendered){
      clearTimeout(this.timer);
      this.panel?.destroy();
      if(windows.get(this.actor.uuid)===this) windows.delete(this.actor.uuid);
    }
    return result;
  }
}

async function open(actor) {
  if(!actor){
    const tokens=canvas?.tokens?.controlled ?? [];
    if(tokens.length>1) return warn("Выберите один токен.");
    actor=tokens[0]?.actor ?? game.user.character;
  }
  if(!canOpen(actor)) return warn("Выберите своего персонажа или откройте панель из его листа.");
  const old=windows.get(actor.uuid);
  if(old){
    if(old.minimized) await old.maximize();
    old.bringToFront();
    old.panel?.focus();
    return old;
  }
  const app=new SpellLens(actor);
  windows.set(actor.uuid,app);
  try{
    await app.render({force:true});
    app.panel?.focus();
    return app;
  }catch(err){
    windows.delete(actor.uuid);
    report(err);
  }
}

Hooks.once("init",()=>{
  if(game.system.id!=="dnd5e") return;
  game.modules.get(ID).api={open,toggleWidget};
  game.keybindings.register(ID,"toggleWidget",{
    name:"Показать или скрыть виджет заклинаний",
    editable:[{key:"KeyW",modifiers:["Alt"]}],
    onDown:()=>{toggleWidget();return true;}
  });
  Hooks.on("canvasTearDown",removeDock);
  Hooks.on("controlToken",(token,controlled)=>{
    if(dock && controlled && (token.actor?.uuid!==dockActor.uuid || !selectedActor()))removeDock();
  });
  game.keybindings.register(ID,"open",{
    name:"Открыть панель заклинаний",
    editable:[{key:"KeyS",modifiers:["Alt"]}],
    onDown:()=>{open().catch(report);return true;}
  });
  Hooks.on("getHeaderControlsActorSheetV2",(app,controls)=>{
    const actor=app.document ?? app.actor;
    if(canOpen(actor) && !controls.some(c=>c.action==="spellLens"))
      controls.push({action:"spellLens",label:"Заклинания · Spell Lens",icon:"fa-solid fa-book-open",onClick:()=>open(actor)});
  });
  Hooks.on("renderActorSheetV2",(app,element)=>{
    const actor=app.document ?? app.actor;
    if(!canOpen(actor)){
      element.querySelectorAll(".sl-launch").forEach(button=>button.remove());
      return;
    }
    const anchors=element.querySelectorAll(".spellcasting.card > .info, .spellbook-filters .spellcasting-ability");
    for(const anchor of anchors){
      if(anchor.querySelector(".sl-launch"))continue;
      const button=document.createElement("button");
      button.type="button";
      button.className="sl-launch always-interactive";
      button.title="Показать или скрыть виджет заклинаний · Shift + клик для полной книги";
      button.setAttribute("aria-label",button.title);
      button.innerHTML='<i class="fa-solid fa-book-open" inert></i>';
      button.addEventListener("click",event=>{
        event.stopPropagation();
        if(event.shiftKey || !actor.items.some(i=>i.type==="spell" && isPrepared(i)))open(actor).catch(report);
        else toggleWidget(actor);
      });
      anchor.append(button);
    }
  });
  for(const kind of ["Actor","Item","ActiveEffect","Token"]){
    for(const action of ["create","update","delete"]){
      Hooks.on(action+kind,(doc,changes)=>{
        if(!windows.size && !dock) return;
        if(kind==="Token" && action==="update" && !("delta" in changes || "actorId" in changes || "actorLink" in changes)) return;
        const actor=kind==="Actor"?doc:kind==="Token"?doc.actor:doc.parent?.actor ?? doc.parent;
        if(dock && (dockActor.id===actor?.id || (kind==="Token"&&dockActor.token?.uuid===doc.uuid))){
          if(action==="delete" && (kind==="Actor"||dockActor.token?.uuid===doc.uuid))removeDock();
          else scheduleDock();
        }
        for(const app of windows.values()){
          const ownsToken=kind==="Token" && app.actor.token?.uuid===doc.uuid;
          if(!ownsToken && app.actor.uuid!==actor?.uuid && app.actor.id!==actor?.id) continue;
          if(action==="delete" && (kind==="Actor" || ownsToken)) app.close();
          else app.refreshSoon();
        }
      });
    }
  }
});
