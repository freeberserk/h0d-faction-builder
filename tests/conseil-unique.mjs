import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=JSON.parse(await readFile(new URL("../data/conseil-dent-ambre.json",import.meta.url),"utf8"));
const fsRoot=new URL("../",import.meta.url);
assert.equal(source.schema,"h0d-council-unique-v1");
assert.equal(source.characters.length,9);
assert.equal(source.characters.reduce((s,x)=>s+x.items.length,0),52);
assert.deepEqual(source.characters.map(x=>x.key).sort(),["brok","eron","isha","kael","maela","nerys","odran","sava","tarek"]);

const allItems=source.characters.flatMap(c=>c.items);
const allObjects=allItems.filter(x=>x.kind==="object");
assert.equal(allItems.length,52);
assert.equal(allObjects.length,24);
assert.ok(allItems.every(x=>x.catalogueKey&&x.props===undefined),"Aucune copie locale de propriétés.");
assert.equal(allObjects.filter(x=>x.catalogueKey==="focus-personnel").length,9);
assert.equal(allObjects.filter(x=>x.catalogueKey==="kit-de-garde-conseil").length,2);
assert.equal(allObjects.filter(x=>["kit-de-forge-itinerant","trousse-de-soins-tribale","kit-de-garde-conseil",
"kit-de-pisteur-maela","necessaire-des-yeux-bleus","kit-des-enclos","kit-de-recuperation-sava"].includes(x.catalogueKey)).length,8);
const getNpc=k=>source.characters.find(c=>c.key===k);
assert.equal(getNpc("isha").items.find(x=>x.catalogueKey==="billes-de-fronde").runtimeProps.H0D_Objet_Quantite,"20");
assert.equal(getNpc("maela").items.find(x=>x.catalogueKey==="fleches-renforcees").runtimeProps.H0D_Objet_Quantite,"20");
assert.equal(getNpc("nerys").items.find(x=>x.catalogueKey==="grenade-iem-simple").runtimeProps.H0D_Objet_Quantite,"8");
for(const el of ["feu","gel","choc","acide"])assert.equal(getNpc("sava").items.find(x=>x.catalogueKey==="grenade-elementaire-"+el+"-simple").runtimeProps.H0D_Objet_Quantite,"3");
assert.equal(getNpc("sava").items.filter(x=>x.catalogueKey?.startsWith("grenade-elementaire-")).length,4);

const std=[8,10,12,13,14,15],stats=["FOR","DEX","CON","INT","SAG","CHA"];
const attackTargets={brok:6,eron:2,isha:3,kael:4,maela:7,nerys:4,odran:4,sava:5,tarek:7};
const preferred={brok:"Marteau de Brok",eron:"Bâton de marche d’Eron",isha:"Fronde simple d’Isha",kael:"Lance courte du Conseil",
maela:"Arc à bobine de Maela",nerys:"Fronde mécanique",odran:"Bâton-câble d’Odran",sava:"Fronde mécanique de récupération",tarek:"Lance courte du Mur-de-Fer"};
for(const npc of source.characters){
 const p=npc.actor.props;
 assert.equal(p.H0D_Creature_Statut_PNJ,"Héroïque");
 assert.equal(Number(p.H0D_Creature_Niveau_PNJ),4);
 assert.equal(Number(p.H0D_Creature_Menace),4);
 const scores=stats.map(k=>Number(p["H0D_Creature_"+k+"_SCORE"]));
 assert.equal(scores.reduce((a,b)=>a+b),73,npc.key+": 72 base + one level four boost");
 assert.deepEqual(scores.map(x=>x===16?15:x).sort((a,b)=>a-b),std,npc.key+": SRD array");
 for(const stat of stats)assert.equal(Number(p["H0D_Creature_"+stat+"_MOD"]),Math.floor((Number(p["H0D_Creature_"+stat+"_SCORE"])-10)/2));
 assert.ok(!Object.keys(p).some(k=>k.includes("_Container")),"Stale Actor item cache");
 for(const item of npc.items){
   assert.ok(["weapon","armor","object"].includes(item.kind));
   if(item.catalogueKey){
     assert.ok(item.catalogueKey && typeof item.catalogueKey==="string");
     assert.equal(item.props,undefined,"Les props canoniques ne doivent pas être dupliquées.");
     if(item.kind==="weapon"){
       assert.equal(item.runtimeProps.H0D_Arme_Equipee,true);
       assert.equal(item.runtimeProps.H0D_Arme_Active,npc.items.find(x=>x.kind==="weapon").key===item.key);
     }else if(item.kind==="armor"){
       assert.equal(item.runtimeProps.H0D_Armure_Active,true);
     }else{
       assert.equal(item.kind,"object");
       assert.equal(item.runtimeProps.H0D_Objet_Actif,true);
       assert.equal(item.runtimeProps.H0D_Stockage,"PJ");
       assert.ok(Number(item.runtimeProps.H0D_Objet_Quantite)>0);
     }
     continue;
   }
   assert.ok(!Object.keys(item.props).some(k=>k.includes("_Container")),"Stale Item cache");
   if(item.kind==="weapon"){
     assert.equal(typeof item.props.H0D_Arme_Portee,"number");
     assert.equal(item.props.H0D_Arme_Equipee,true);
   }
 }
 const weapon=npc.items.find(x=>x.name===preferred[npc.key]);
 assert.ok(weapon,npc.key+": missing main weapon");
 // Toutes les armes sont désormais canoniques : la catégorie d'attaque principale
 // figure dans les références Catalogue et n'est pas dupliquée dans le JSON Conseil.
 const preferredRange=["isha","maela","nerys","sava"].includes(npc.key);
 const weaponStats=weapon.props??{H0D_Arme_Categorie:preferredRange?"distance":"melee",H0D_Arme_Bonus_Attaque:0};
 assert.ok(weaponStats,npc.key+": missing weapon stats");
 const cat=weaponStats.H0D_Arme_Categorie;
 const bonus=Number(p["H0D_Creature_"+(cat==="distance"?"DEX":"FOR")+"_MOD"]);
 const attack=Number(p.H0D_Creature_Attaque_Base)+bonus+Number(weaponStats.H0D_Arme_Bonus_Attaque);
 assert.equal(attack,attackTargets[npc.key],npc.key+": exported attack changed");
 for(const mode of ["portrait","token"]){
   const asset=npc.image[mode];
   assert.ok(asset.startsWith("modules/h0d-faction-builder/assets/conseil/"));
   const raw=await readFile(new URL(asset.replace("modules/h0d-faction-builder/",""),fsRoot));
   assert.equal(raw.toString("ascii",0,4),"RIFF");
   assert.equal(raw.toString("ascii",8,12),"WEBP");
 }
}
const original=await readFile(new URL("../scripts/h0d-council-unique.js",import.meta.url),"utf8");
const {installCouncilUnique,isLegacyCouncilActor,matchCouncilItems,councilDifficultyProps}=await import("data:text/javascript,"+encodeURIComponent(original));
globalThis.game={user:{isGM:true},actors:[]};
globalThis.ui={notifications:{info:()=>{},warn:()=>{},error:()=>{}}};
globalThis.foundry={utils:{getRoute:x=>x,escapeHTML:x=>x},
  applications:{api:{DialogV2:{confirm:async()=>true}}}};
globalThis.fetch=async()=>({ok:true,json:async()=>source});
let catalogueAvailable=false,axeAvailable=false,tablierAvailable=false,eronAvailable=false,lanceAvailable=false;
const brokCanonical={key:"marteau-de-brok",kind:"weapon",catalogue:{pret_pour_builder:true},
 props:{H0D_Arme_Categorie:"melee",H0D_Arme_Bonus_Attaque:"0",H0D_Arme_Degats:"1d8",
 H0D_Arme_Traits_Table:{"0":{H0D_Arme_Trait_Type:"outil",H0D_Arme_Trait_Valeur:0}},
 H0D_Arme_Equipee:false,H0D_Arme_Active:false}};
const axeCanonical={key:"hache-de-recuperation-brok",kind:"weapon",catalogue:{pret_pour_builder:true},
 props:{H0D_Arme_Categorie:"melee",H0D_Arme_Bonus_Attaque:"0",H0D_Arme_Degats:"1d8",
 H0D_Arme_Type_Degats:"Tranchant",H0D_Arme_Mains:"1",H0D_Arme_Encombrement:"1",
 H0D_Arme_Traits_Table:{"0":{H0D_Arme_Trait_Type:"outil",H0D_Arme_Trait_Valeur:0}},
 H0D_Arme_Equipee:false,H0D_Arme_Active:false}};
const tablierCanonical={key:"tablier-plaques-forgeron-brok",kind:"armor",catalogue:{pret_pour_builder:true,
 prerequis_port:{force_minimale:14},malus_vitesse_metres:-1.5,emplacements_amelioration_max:3},
 props:{H0D_Armure_Type:"armure",H0D_Armure_Zone:"corps",H0D_Armure_Bonus_Defense:3,
 H0D_Armure_Encombrement:2,H0D_Armure_Malus:"-1,5 m déplacement (réf. Template Manager)",
 H0D_Armure_Traits_Table:{},H0D_Armure_Active:false}};
const eronCanonical={key:"baton-de-marche-eron",kind:"weapon",catalogue:{pret_pour_builder:true},
 props:{H0D_Arme_Categorie:"melee",H0D_Arme_Carac_Attaque:"FOR",H0D_Arme_Carac_Degats:"FOR",
 H0D_Arme_Degats:"1d6",H0D_Arme_Bonus_Degats:"1",H0D_Arme_Bonus_Attaque:"0",
 H0D_Arme_Type_Degats:"Contondant",H0D_Arme_Mains:"2",H0D_Arme_Encombrement:"1",
 H0D_Arme_Traits_Table:{},H0D_Arme_Equipee:false,H0D_Arme_Active:false}};
const eronLanceCanonical={key:"lance-courte-secours-eron",kind:"weapon",catalogue:{pret_pour_builder:true},
 props:{H0D_Arme_Categorie:"melee",H0D_Arme_Carac_Attaque:"FOR",H0D_Arme_Carac_Degats:"FOR",
 H0D_Arme_Degats:"1d8",H0D_Arme_Bonus_Degats:"1",H0D_Arme_Bonus_Attaque:"0",
 H0D_Arme_Type_Degats:"Perforant",H0D_Arme_Mains:"1",H0D_Arme_Encombrement:"1",
 H0D_Arme_Traits_Table:{"0":{H0D_Arme_Trait_Type:"polyvalent",H0D_Arme_Trait_Parametre:"Tranchant",H0D_Arme_Trait_Valeur:0}},
 H0D_Arme_Equipee:false,H0D_Arme_Active:false}};
const extraMockDefinitions=new Map(
  source.characters.flatMap(npc=>npc.items.filter(i=>i.catalogueKey && !["marteau-de-brok","hache-de-recuperation-brok","tablier-plaques-forgeron-brok","baton-de-marche-eron","lance-courte-secours-eron"].includes(i.catalogueKey)).map(i=>[i.catalogueKey,{
    key:i.catalogueKey,kind:i.kind,catalogue:{pret_pour_builder:true},
    props:i.kind==="weapon"
      ?{H0D_Arme_Equipee:false,H0D_Arme_Active:false,H0D_Arme_Bonus_Attaque:"0"}
      :i.kind==="armor"?{H0D_Armure_Active:false}
      :{H0D_Objet_Actif:false,H0D_Objet_Quantite:"1",H0D_Objet_Munition_Active:false}
  }]))
);
assert.equal(source.characters.flatMap(c=>c.items).filter(i=>["weapon","armor"].includes(i.kind)).length,28);
assert.equal(source.characters.flatMap(c=>c.items).filter(i=>["weapon","armor"].includes(i.kind)&&!!i.catalogueKey).length,28);
for(const [key,expected] of Object.entries({brok:-1.5,eron:3,kael:-1.5,tarek:-1.5})){
 assert.equal(Number(source.characters.find(c=>c.key===key).actor.props.H0D_Creature_Vitesse_Divers),expected);
}
let returnMode="reverse", finalItemWrites=0;
const ddKey="H0D_Creature_DD_Capacites";
const ddField={key:ddKey,type:"numberField",defaultValue:"0"};
const updated=[],folders=[],templateStub={id:"template",system:{body:{contents:[[ddField]]},props:{},templateSystemUniqueVersion:1},prototypeToken:{}};
for(const value of ["17",17,0,"0","",null]){
  const explicit=Object.freeze({[ddKey]:value});
  assert.deepEqual(councilDifficultyProps(templateStub,explicit),explicit);
}
const neutral=Object.freeze({unrelated:4});
assert.deepEqual(councilDifficultyProps({toObject:()=>templateStub},neutral),{unrelated:4,[ddKey]:"0"});
assert.deepEqual(councilDifficultyProps({system:{props:{[ddKey]:"19"}}},neutral),{unrelated:4,[ddKey]:"19"});
assert.equal(Object.hasOwn(neutral,ddKey),false);
assert.deepEqual(templateStub.system.props,{});
for(const fields of [[],[ddField,ddField],[{...ddField,type:"label"}],[{...ddField,defaultValue:"16"}]]){
  assert.throws(()=>councilDifficultyProps({system:{body:fields}},neutral),/champ DD/);
}
let initialDD;
globalThis.Actor={implementation:{createDocuments:async([payload])=>{
 initialDD=payload.system.props[ddKey];
 const items=[];items.get=id=>items.find(x=>x.id===id);
 const actor={id:"created-"+payload.name,name:payload.name,img:payload.img,prototypeToken:payload.prototypeToken,
  system:{props:{}},items,flags:payload.flags,
  getFlag:(ns,k)=>actor.flags[ns]?.[k],sheet:{render:()=>{actor.opened=true;}},
  update:async values=>{updated.push(values);if(values.system?.props)actor.system.props=values.system.props;},
  createEmbeddedDocuments:async(_kind,entries)=>{const out=entries.map((data,i)=>({
    id:"item-"+i,name:data.name,system:{props:{}},flags:structuredClone(data.flags),
    getFlag(ns,key){return this.flags?.[ns]?.[key];},
    update:async x=>{if(x.system?.props)out[i].system.props=x.system.props;}
  }));items.push(...out);
  if(returnMode==="duplicate")return out.map((doc,i)=>i===1?out[0]:doc);
  if(returnMode==="unknown"){out[0].flags["h0d-faction-builder"].entryKey="unknown";return out;}
  if(returnMode==="missing")return out.slice(1);
  return [...out].reverse();},
  delete:async()=>{game.actors=game.actors.filter(x=>x!==actor);}
 };
 game.actors.push(actor);return [actor];
}}};
const council=await installCouncilUnique({
 moduleId:"h0d-faction-builder",rootFolder:"H0D — Factions générées",
 templateState:()=>({ok:true}),template:()=>templateStub,actorTemplateKey:"actor-creature",
 clone:x=>structuredClone(x),ensureFolder:async(name,parent)=>{const t={name,parent,id:"folder"+folders.length};folders.push(t);return t;},
 systemFromTemplate:()=>({props:{}}),
 forceTemplateAndProps:async(doc,t,p)=>{if(doc.id.startsWith("item-"))finalItemWrites++;doc.system.props=structuredClone(p);},
 itemData:(entry,kind)=>({name:entry.name,kind,flags:{"h0d-faction-builder":{kind,entryKey:entry.key}}}),notify:()=>{},
 getCatalogueDefinition:key=>catalogueAvailable
 ?(key==="marteau-de-brok"?structuredClone(brokCanonical)
 :key==="hache-de-recuperation-brok"&&axeAvailable?structuredClone(axeCanonical)
 :key==="tablier-plaques-forgeron-brok"&&tablierAvailable?structuredClone(tablierCanonical)
 :key==="baton-de-marche-eron"&&eronAvailable?structuredClone(eronCanonical)
 :key==="lance-courte-secours-eron"&&lanceAvailable?structuredClone(eronLanceCanonical)
 :extraMockDefinitions.has(key)?structuredClone(extraMockDefinitions.get(key)):null):null
});
await assert.rejects(council.create("brok"),/Référence absente ou non prête dans H0D Catalogue/);
assert.equal(game.actors.length,0,"Ne pas générer un Acteur partiel si le Catalogue est absent.");
catalogueAvailable=true;
await assert.rejects(council.create("brok"),/hache-de-recuperation-brok/);
assert.equal(game.actors.length,0,"Hache absente : Brok ne doit pas être créé partiellement.");
axeAvailable=true;
await assert.rejects(council.create("brok"),/tablier-plaques-forgeron-brok/);
assert.equal(game.actors.length,0,"Tablier absent : Brok ne doit pas être créé partiellement.");
tablierAvailable=true;
const previousFolders=folders.length;
templateStub.system.body.contents=[];
await assert.rejects(council.create("brok"),/champ DD/);
assert.equal(folders.length,previousFolders);
assert.equal(game.actors.length,0);
templateStub.system.body.contents=[[ddField]];
for(const mode of ["duplicate","unknown","missing"]){
  returnMode=mode;
  const writes=finalItemWrites;
  await assert.rejects(council.create("brok"),/identité|Tous les objets/);
  assert.equal(finalItemWrites,writes,"No final Item write with invalid association");
  assert.equal(game.actors.length,0,"Only the failed new Council creation is cleaned up");
}
returnMode="reverse";
const brok=await council.create("brok");
assert.equal(brok.items[0].name,"Marteau de Brok");
assert.equal(brok.items[0].system.props.H0D_Arme_Degats,"1d8");
assert.equal(brok.items[0].system.props.H0D_Arme_Traits_Table["0"].H0D_Arme_Trait_Type,"outil");
assert.equal(brok.items[0].system.props.H0D_Arme_Equipee,true);
assert.equal(brok.items[0].system.props.H0D_Arme_Active,true);
assert.equal(brok.items[1].name,"Hache de récupération");
assert.equal(brok.items[1].system.props.H0D_Arme_Degats,"1d8");
assert.equal(brok.items[1].system.props.H0D_Arme_Type_Degats,"Tranchant");
assert.equal(brok.items[1].system.props.H0D_Arme_Mains,"1");
assert.equal(brok.items[1].system.props.H0D_Arme_Encombrement,"1");
assert.equal(brok.items[1].system.props.H0D_Arme_Traits_Table["0"].H0D_Arme_Trait_Type,"outil");
assert.equal(brok.items[1].system.props.H0D_Arme_Traits_Table["0"].H0D_Arme_Trait_Valeur,0);
assert.equal(brok.items[1].system.props.H0D_Arme_Equipee,true);
assert.equal(brok.items[1].system.props.H0D_Arme_Active,false);
assert.equal(brok.items[2].name,"Tablier de plaques du forgeron");
assert.equal(brok.items[2].system.props.H0D_Armure_Type,"armure");
assert.equal(brok.items[2].system.props.H0D_Armure_Bonus_Defense,3);
assert.equal(brok.items[2].system.props.H0D_Armure_Encombrement,2);
assert.equal(brok.items[2].system.props.H0D_Armure_Malus,"-1,5 m déplacement (réf. Template Manager)");
assert.deepEqual(brok.items[2].system.props.H0D_Armure_Traits_Table,{});
assert.equal(brok.items[2].system.props.H0D_Armure_Active,true);
assert.equal(brok.items.length,5);
assert.ok(brok.img.endsWith("/brok.webp"));
assert.ok(brok.prototypeToken.texture.src.includes("tokens/brok.webp"));
assert.equal(brok.system.props.H0D_Creature_Statut_PNJ,"Héroïque");
await assert.rejects(council.create("brok"));
await council.open("brok");assert.equal(brok.opened,true);
// Eron : son bâton ne doit jamais être remplacé par un 1d8 ni enrichi artificiellement.
await assert.rejects(council.create("eron"),/baton-de-marche-eron/);
assert.equal(game.actors.filter(actor=>actor.name==="Eron des Racines").length,0,
 "Eron ne doit pas être créé si son bâton canonique est absent.");
eronAvailable=true;
await assert.rejects(council.create("eron"),/lance-courte-secours-eron/);
assert.equal(game.actors.filter(actor=>actor.name==="Eron des Racines").length,0,
 "La lance absente ne doit pas créer un Eron partiel.");
lanceAvailable=true;
const createdEron=await council.create("eron");
const baton=createdEron.items.find(item=>item.name==="Bâton de marche d’Eron");
assert.ok(baton);
assert.equal(baton.system.props.H0D_Arme_Degats,"1d6");
assert.equal(baton.system.props.H0D_Arme_Bonus_Degats,"1");
assert.equal(baton.system.props.H0D_Arme_Type_Degats,"Contondant");
assert.equal(baton.system.props.H0D_Arme_Mains,"2");
assert.equal(baton.system.props.H0D_Arme_Encombrement,"1");
assert.deepEqual(baton.system.props.H0D_Arme_Traits_Table,{});
assert.equal(baton.system.props.H0D_Arme_Equipee,true);
assert.equal(baton.system.props.H0D_Arme_Active,true);
const eronLance=createdEron.items.find(item=>item.name==="Lance courte de secours");
assert.ok(eronLance);
assert.equal(eronLance.system.props.H0D_Arme_Degats,"1d8");
assert.equal(eronLance.system.props.H0D_Arme_Bonus_Degats,"1");
assert.equal(eronLance.system.props.H0D_Arme_Type_Degats,"Perforant");
assert.equal(eronLance.system.props.H0D_Arme_Mains,"1");
assert.equal(eronLance.system.props.H0D_Arme_Encombrement,"1");
assert.equal(eronLance.system.props.H0D_Arme_Traits_Table["0"].H0D_Arme_Trait_Type,"polyvalent");
assert.equal(eronLance.system.props.H0D_Arme_Traits_Table["0"].H0D_Arme_Trait_Parametre,"Tranchant");
assert.equal(eronLance.system.props.H0D_Arme_Traits_Table["0"].H0D_Arme_Trait_Valeur,0);
assert.equal(eronLance.system.props.H0D_Arme_Equipee,true);
assert.equal(eronLance.system.props.H0D_Arme_Active,false);
assert.equal(createdEron.items.length,5);
const tarek=await council.create("tarek");
assert.equal(initialDD,"0","DC initialized in the new actor payload");
assert.equal(tarek.system.props[ddKey],"0","DC survives template application");
assert.equal(tarek.system.props.H0D_Creature_Menace,"4");
assert.equal(Object.hasOwn(getNpc("tarek").actor.props,ddKey),false);
assert.equal(tarek.items.length,6);
assert.equal(createdEron.system.props[ddKey],"0");
const kael=source.characters.find(x=>x.key==="kael");
const older={id:kael.sourceActorId,name:kael.name,img:"custom.png",items:[],system:{props:{PV:33}},flags:{},
 getFlag:()=>undefined,update:async function(changes){this.flags["h0d-faction-builder"]={councilUnique:true,councilKey:"kael"};this.edits=changes;}};
game.actors.push(older);
const adopted=await council.adopt("kael");
assert.equal(adopted,older);
assert.equal(older.img,"custom.png");
assert.equal(older.system.props.PV,33);
assert.ok(!Object.keys(older.edits).some(k=>k.startsWith("system.")));
const legacies=[
  ["brok","Brok - Maitres de la Forge"],
  ["eron","Eron - Maitre des Soins"],
  ["isha","Isha - Maitresse des Récits"]
];
game.actors=[];
for (const [key,name] of legacies){
  const npc=source.characters.find(x=>x.key===key);
  const old={id:"legacy-"+key,name,img:"https://forge-vtt.example/old/"+key+".png",
    items:[{name:"Original "+key}],system:{props:{PV:27,Notes:"Journal de campagne privé"}},
    flags:{"h0d-conseil":{packVersion:"1.0",equivalentLevel:4}},
    getFlag:function(ns,k){
      // Foundry v14 : un scope d'ancien module désactivé provoque une erreur.
      if(ns==="h0d-conseil")throw new Error('Flag scope "h0d-conseil" is not valid or not currently active');
      return this.flags[ns]?.[k];
    },
    update:async function(changes){this.edits=changes;
      for(const [k,v] of Object.entries(changes)){
        if(k.startsWith("flags.h0d-faction-builder."))this.flags["h0d-faction-builder"]={
          ...(this.flags["h0d-faction-builder"]??{}),[k.split(".").at(-1)]:v};
      }
    }
  };
  game.actors.push(old);
  assert.equal(isLegacyCouncilActor(old,npc),true,key+": legacy alias not recognized");
  await assert.rejects(council.create(key),/existe déjà/,key+": should never duplicate the legacy Actor");
  const adopted=await council.adopt(key);
  assert.equal(adopted,old);
  assert.equal(old.img,"https://forge-vtt.example/old/"+key+".png");
  assert.equal(old.items.length,1);
  assert.equal(old.system.props.PV,27);
  assert.equal(old.system.props.Notes,"Journal de campagne privé");
  assert.ok(Object.keys(old.edits).every(k=>k.startsWith("flags.")),key+": adoption must write flags only");
  assert.ok(old.flags["h0d-faction-builder"].councilUnique,key+": adoption did not mark actor");
  const sameName={...old,flags:{},getFlag:()=>undefined};
  assert.equal(isLegacyCouncilActor(sameName,npc),false,"An untagged namesake must not be recognized as legacy Council.");
  game.actors=[];
}
// Régression : créer Maela avec les trois anciennes fiches Conseil conservées
// dans le monde doit fonctionner même si le scope de leur module est désactivé.
game.actors=legacies.map(([key,name])=>({
  id:"old-"+key,name,flags:{"h0d-conseil":{packVersion:"1.0"}},
  getFlag(ns,k){
    if(ns==="h0d-conseil")throw new Error('Flag scope "h0d-conseil" is not valid or not currently active');
    return this.flags[ns]?.[k];
  }
}));
assert.equal(council.suggestedAction("maela"),"create","Menu should offer Maela creation");
const createdMaela=await council.create("maela");
assert.equal(createdMaela.name,"Maela");
assert.ok(createdMaela.items.length>0,"Maela's equipment must be imported");
assert.equal(council.suggestedAction("maela"),"open");
assert.equal(game.actors.filter(actor=>actor.name==="Maela").length,1,"Maela must not be duplicated");
await assert.rejects(council.create("maela"),/existe déjà/);
console.log("OK: inactive h0d-conseil scope read safely; Maela creation and old Council adoption work.");

// Identity tests independent of Foundry document iteration order.
const ns="h0d-faction-builder";
const plan=(kind,key)=>({source:{kind,key},payload:{flags:{[ns]:{kind,entryKey:key}}}});
const doc=(kind,key,id)=>({id,getFlag:(scope,field)=>scope===ns?({kind,entryKey:key})[field]:undefined});
const plans=[plan("weapon","same"),plan("armor","same"),plan("object","focus")];
const docs=[doc("object","focus","c"),doc("armor","same","b"),doc("weapon","same","a")];
assert.deepEqual(matchCouncilItems(ns,plans,docs).map(x=>x.doc.id),["a","b","c"]);
assert.throws(()=>matchCouncilItems(ns,[plans[0],plans[0]],docs.slice(0,2)),/dupliquée/);
assert.throws(()=>matchCouncilItems(ns,[{...plans[0],payload:plans[1].payload}],docs.slice(0,1)),/incohérente/);
assert.throws(()=>matchCouncilItems(ns,plans,[docs[0],docs[1],doc("weapon","same","b")]),/dupliquée/);
assert.throws(()=>matchCouncilItems(ns,plans,[docs[0],docs[1],doc("weapon","","a")]),/invalide/);
console.log("OK — Conseil : retour inversé, identités stables et refus avant injection en cas d'association invalide.");
