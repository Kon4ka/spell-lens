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
  sound:"M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14",
  force:"M12 2 3 6v6q0 6 9 10 9-4 9-10V6Z M12 6v11M7 11h10",
  sun:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",
  mind:"M1 12Q12 -3 23 12 12 27 1 12ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  skull:"M7 17a8 8 0 1 1 10 0v4H7ZM7 11l2 1m6 0 2-1M10 19v2m4-2v2",
  vial:"M8 3h8m-6 0v6L3 20h18L14 9V3M7 14h10",
  drop:"M12 2Q5 11 5 15a7 7 0 1 0 14 0Q19 11 12 2ZM9 15l2 3",
  pierce:"M3 21 21 3m-9 2 9-2-2 9",
  slash:"M4 17 18 3m-7 18L21 11M3 10l7-7",
  hammer:"M3 8l5-5 10 10-5 5zM10 15l-6 6-2-2 6-6",
  clear:"M6 6l12 12M6 18 18 6", arrow:"M4 12h16M14 6l6 6-6 6", reset:"M4 10a8 8 0 1 1 1 7M4 4v6h6"
};
export const icon = (k,on=false) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${on?"currentColor":"none"}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
export const kindIcons = {fire:"fire",cold:"ice",lightning:"bolt",healing:"heart",temphp:"heart",radiant:"sun",necrotic:"skull",acid:"vial",poison:"drop",psychic:"mind",thunder:"sound",force:"force",slashing:"slash",piercing:"pierce",bludgeoning:"hammer"};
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


const castingSymbols={
  action:["Действие","#58d588","M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0"],
  bonus:["Бонусное действие","#ffa14a","M12 3 22 20H2Z"],
  free:["Свободное действие","#53baff","M12 2C10 6 5 10 5 15a7 7 0 1 0 14 0c0-5-5-9-7-13Z"],
  reaction:["Реакция","#45e1cf","M4 5v7h7M4 12a8 8 0 1 1 2 6"],
  conc:["Концентрация","#eb65d5","M12 2v5M12 17v5M4 18l4-4M20 18l-4-4M12 5a7 7 0 1 1 0 14 7 7 0 1 1 0-14"]
};
export function castingIcon(key,label=""){
  const entry=castingSymbols[key];
  if(!Array.isArray(entry))return esc(label||key||"—");
  const [name,color,path]=entry;
  const title=esc(label||name);
  return `<span class="sl-glyph" role="img" aria-label="${title}" title="${title}" style="color:${color}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="${["action","bonus","free"].includes(key)?"currentColor":"none"}" stroke="currentColor" stroke-width="${key==="reaction"||key==="conc"?2.7:1}" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/>${key==="free"?'<path d="M9 14q0 3 3 4" stroke="#1b5494" stroke-width="2" fill="none"/>':""}</svg></span>`;
}
