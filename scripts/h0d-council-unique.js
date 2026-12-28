/**
 * Conseil de la Dent d'Ambre — personnages uniques, créés sans compendium.
 *
 * Important : un conseiller vivant n'est JAMAIS resynchronisé / régénéré.
 * L'import d'origine et les portraits sont uniquement utilisés à la création.
 * Les options "adopter" et "ouvrir" n'écrasent aucune fiche existante.
 */
/** Anciennes fiches du Conseil importées sous des noms étendus dans le BAC.
 * La validation du flag h0d-conseil évite d'associer un homonyme par hasard.
 * L'identification n'entraîne aucune réécriture des données du personnage.
 */
export const LEGACY_COUNCIL_NAMES = Object.freeze({
  brok: ["Brok - Maitres de la Forge", "Brok - Maitre de la Forge"],
  eron: ["Eron - Maitre des Soins", "Eron - Maitre des Remedes"],
  isha: ["Isha - Maitresse des Recits"]
});
export function isLegacyCouncilActor(actor,entry) {
  if(!actor || !entry?.key)return false;
  // Foundry v14 valide le scope de getFlag() contre les modules actifs.
  // Les données historiques subsistent sous actor.flags même si h0d-conseil
  // n'est plus installé. Lire directement la valeur sans appeler getFlag().
  if(!actor.flags?.["h0d-conseil"]?.packVersion)return false;
  const normalized=value=>String(value??"")
    .normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .replace(/\s+/g," ").trim().toLowerCase();
  const actual=normalized(actor.name);
  return (LEGACY_COUNCIL_NAMES[entry.key]??[]).some(name=>normalized(name)===actual);
}

// Match every returned Item before writing any of their final properties.
function councilEquipmentIdentity(kind,key){
    if(!["weapon","armor","object"].includes(kind)||typeof key!=="string"||!key.trim())
      throw new Error("H0D Conseil : identité d'équipement absente ou invalide.");
    return JSON.stringify([kind,key]);
}
function indexCouncilPlans(moduleId,plannedItems){
  const identity=councilEquipmentIdentity;
  const expected=new Map();
  for(const plan of plannedItems){
    const signature=identity(plan.source.kind,plan.source.key);
    if(expected.has(signature))throw new Error("H0D Conseil : identité de référence dupliquée : "+signature);
    const flags=plan.payload?.flags?.[moduleId];
    if(identity(flags?.kind,flags?.entryKey)!==signature)
      throw new Error("H0D Conseil : identité du payload incohérente : "+signature);
    expected.set(signature,plan);
  }
  return expected;
}
export function matchCouncilItems(moduleId, plannedItems, createdItems) {
  const identity=councilEquipmentIdentity;
  const expected=indexCouncilPlans(moduleId,plannedItems);
  if(createdItems.length!==expected.size)
    throw new Error("Tous les objets du Conseil n'ont pas été créés.");
  const matched=new Map(), ids=new Set();
  for(const doc of createdItems){
    const signature=identity(doc.getFlag?.(moduleId,"kind"),doc.getFlag?.(moduleId,"entryKey"));
    if(!expected.has(signature)||matched.has(signature)||!doc.id||ids.has(doc.id))
      throw new Error("H0D Conseil : identité d'Item créé inconnue ou dupliquée : "+signature);
    matched.set(signature,doc);
    ids.add(doc.id);
  }
  return Array.from(expected,([signature,plan])=>({doc:matched.get(signature),plan}));
}

// The Creature template uses "0" to select the recommended DC. Only seed
// missing inputs on new Council actors, never an effective DC or a saved actor.
export function councilDifficultyProps(template,props){
  const key="H0D_Creature_DD_Capacites";
  if(Object.hasOwn(props,key))return {...props};
  const system=typeof template.toObject==="function"?template.toObject().system:template.system;
  if(Object.hasOwn(system?.props??{},key))return {...props,[key]:system.props[key]};
  const fields=[];
  function walk(node){
    if(!node || typeof node!=="object")return;
    if(node.key===key)fields.push(node);
    for(const child of Object.values(node))walk(child);
  }
  walk(system?.header);
  walk(system?.body);
  if(fields.length!==1 || fields[0].type!=="numberField" || fields[0].defaultValue!=="0")
    throw new Error("H0D Conseil : champ DD absent, ambigu ou sans valeur neutre reconnue.");
  return {...props,[key]:fields[0].defaultValue};
}

export async function installCouncilUnique({
  moduleId,rootFolder,templateState,template,actorTemplateKey,
  clone,ensureFolder,systemFromTemplate,forceTemplateAndProps,itemData,notify,
  perceptionPropsForActor,getCatalogueDefinition
}) {
  const path="modules/"+moduleId+"/data/conseil-dent-ambre.json";
  const route=foundry.utils.getRoute ? foundry.utils.getRoute(path) : path;
  const response=await fetch(route);
  if(!response.ok)throw new Error("Référence Conseil non chargée : HTTP "+response.status);
  const data=await response.json();
  if(data.schema!=="h0d-council-unique-v1" || !Array.isArray(data.characters) ||
     data.characters.length!==9)throw new Error("Manifest Conseil invalide : neuf membres requis.");
  const entries=new Map(data.characters.map(e=>[e.key,e]));
  if(entries.size!==9)throw new Error("Clés Conseil dupliquées.");
  if(data.characters.some(c=>c.npcKind!=="unique-heroic" ||
      c.items?.some(i=>!["weapon","armor","object"].includes(i.kind))))
    throw new Error("Type Conseil ou équipement non reconnu.");

  const isCouncil=actor=>actor.getFlag(moduleId,"councilUnique")===true;
  function candidates(entry){
    return Array.from(game.actors??[]).filter(a=>
      a.name===entry.name || a.id===entry.sourceActorId ||
      isLegacyCouncilActor(a,entry) ||
      (isCouncil(a) && a.getFlag(moduleId,"councilKey")===entry.key)
    );
  }
  function existing(key){
    const c=entries.get(key);if(!c)throw new Error("Conseiller inconnu : "+key);
    const indexed=Array.from(game.actors??[]).find(a=>isCouncil(a) &&
      a.getFlag(moduleId,"councilKey")===key);
    return indexed??null;
  }
  function getEntry(key){const e=entries.get(key);if(!e)throw new Error("Conseiller introuvable : "+key);return e;}
  async function councilFolder(){
    const root=await ensureFolder(rootFolder);
    const faction=await ensureFolder("Clan de la Dent d'Ambre",root.id);
    return ensureFolder("Conseil",faction.id);
  }

  async function create(key){
    if(!game.user?.isGM)throw new Error("Action réservée au MJ.");
    const e=getEntry(key);
    if(existing(key))throw new Error(e.name+" existe déjà. Utilise « Ouvrir ».");
    if(candidates(e).length)throw new Error("Une fiche de "+e.name+" existe déjà dans le monde : utilise « Adopter », sans recréer les équipements.");
    const state=templateState();
    if(!state.ok)throw new Error(state.message);
    const t=template(actorTemplateKey);
    if(!t)throw new Error("Template Créature H0D absent.");
    // Les clés validées n'utilisent plus les propriétés du fichier Conseil.
    // Préflight avant toute création d'Actor pour éviter un import partiel.
    const canonicalItems=new Map();
    for(const item of e.items){
      if(!item.catalogueKey)continue;
      const definition=getCatalogueDefinition?.(item.catalogueKey);
      if(!definition||definition.kind!==item.kind||definition.catalogue?.pret_pour_builder!==true)
        throw new Error("Référence absente ou non prête dans H0D Catalogue : "+item.catalogueKey);
      canonicalItems.set(item.key,definition);
    }
    // Prepare the very same canonical + runtime properties used after creation.
    const plannedItems=e.items.map(source=>{
      const definition=canonicalItems.get(source.key);
      const props=definition
        ? {...clone(definition.props),...clone(source.runtimeProps??{})}
        : source.props;
      const tpl=template({weapon:"item-arme",armor:"item-armure",object:"item-objet"}[source.kind]);
      if(!tpl)throw new Error("Template manquant : "+source.kind);
      return {source,props,tpl,payload:itemData(source,source.kind,null,props)};
    });
    indexCouncilPlans(moduleId,plannedItems);
    const perceptionProps=perceptionPropsForActor
      ? perceptionPropsForActor(key,e.actor.props,{unique:true,name:e.name})
      : {};
    const actorProps=councilDifficultyProps(t,{...perceptionProps,...e.actor.props});
    const system=systemFromTemplate(t);
    system.props={...system.props,H0D_Creature_DD_Capacites:actorProps.H0D_Creature_DD_Capacites};
    const folder=await councilFolder();
    const token=clone(t.prototypeToken??{});
    token.name=e.name;token.actorLink=false;
    token.texture={...(token.texture??{}),src:e.image.token};
    let actor=null;
    try{
      const [created]=await Actor.implementation.createDocuments([{
        name:e.name,type:"character",img:e.image.portrait,folder:folder.id,
        system,prototypeToken:token,
        flags:{[moduleId]:{councilUnique:true,councilKey:key,
          sourceActorId:e.sourceActorId,sourceDataset:data.schema,
          generated:false,referenceVersion:"1"}}
      }]);
      actor=created;
      await forceTemplateAndProps(actor,t,actorProps);
      // Construction des 52 équipements à partir des templates courants.
      // Aucun cache CSB issu de l'ancien export n'est réutilisé.
      const payload=plannedItems.map(item=>item.payload);
      const createdItems=await actor.createEmbeddedDocuments("Item",payload);
      const matched=matchCouncilItems(moduleId,plannedItems,createdItems);
      for(const {doc,plan:{source,props,tpl}} of matched){
        await forceTemplateAndProps(doc,tpl,props,source.kind);
      }
      return actor;
    }catch(err){
      // Un nouvel Actor incomplet ne doit pas tromper le MJ.
      if(actor){try{await actor.delete();}catch(cleanupErr){console.error("H0D Conseil | Nettoyage import incomplet",cleanupErr);}}
      throw err;
    }
  }

  async function adopt(key){
    if(!game.user?.isGM)throw new Error("Action réservée au MJ.");
    const e=getEntry(key);
    const registered=existing(key);
    if(registered)return registered;
    const found=candidates(e);
    if(found.length===0)throw new Error("Aucune fiche existante pour "+e.name+". Utilise « Créer absent ».");
    if(found.length>1)throw new Error("Plusieurs fiches de "+e.name+" trouvées : adoption annulée pour éviter une erreur d'identité.");
    const actor=found[0];
    const current=actor.getFlag(moduleId,"councilKey");
    if(isCouncil(actor) && current && current!==key)throw new Error("Cette fiche appartient déjà à un autre conseiller.");
    const confirmed=await foundry.applications.api.DialogV2.confirm({
      window:{title:"H0D — Adopter "+e.name},
      content:"<p>Associer la fiche <strong>"+foundry.utils.escapeHTML(actor.name)+
        "</strong> au Conseil de la Dent d'Ambre ?</p>"+
        "<p>Seuls les flags d'identification seront écrits. Les statistiques, objets, notes MJ, illustrations, token, PV et emplacement actuel resteront inchangés.</p>",
      yes:{label:"Adopter la fiche"},no:{label:"Annuler"}
    });
    if(!confirmed)return null;
    await actor.update({["flags."+moduleId+".councilUnique"]:true,
      ["flags."+moduleId+".councilKey"]:key,
      ["flags."+moduleId+".sourceActorId"]:e.sourceActorId,
      ["flags."+moduleId+".generated"]:false});
    return actor;
  }

  async function open(key){
    const e=getEntry(key);
    const a=existing(key)??(candidates(e).length===1?candidates(e)[0]:null);
    if(!a)throw new Error(e.name+" n'existe pas dans le monde. Choisis « Créer absent ».");
    a.sheet?.render(true);
    return a;
  }
  // Pour l'interface : proposer Ouvrir, Adopter ou Créer selon le monde.
  // Les opérations elles-mêmes restent strictement protégées.
  function suggestedAction(key){
    const entry=getEntry(key);
    if(existing(key))return "open";
    return candidates(entry).length ? "adopt" : "create";
  }
  function options(){
    return Array.from(entries.values()).map(e=>
      '<option value="'+foundry.utils.escapeHTML(e.key)+'">'+
      foundry.utils.escapeHTML(e.name)+" — "+foundry.utils.escapeHTML(e.role)+
      (existing(e.key)?" ✓":"")+"</option>"
    ).join("");
  }

  notify("info","H0D Conseil : 9 références héroïques prêtes, aucune fiche existante modifiée.");
  return {entries,create,adopt,open,existing,suggestedAction,options,version:"1",count:entries.size};
}
