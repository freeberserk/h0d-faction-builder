import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
const script=await readFile(new URL("../scripts/h0d-faction-builder.js",import.meta.url),"utf8");
const extract=name=>{
  const start=script.indexOf("function "+name+"(");
  assert.ok(start>=0,name);
  const end=script.indexOf("\n}\n",start);
  assert.ok(end>start,name);
  return script.slice(script.slice(0,start).endsWith("async ")?start-6:start,end+2);
};
const t={id:"weapon",system:{props:{},templateSystemUniqueVersion:1},img:"test"};
let provider, calls=0;
const ctx={
  clone:x=>structuredClone(x),tmApi:()=>provider,
  templateVersion:x=>x.system.templateSystemUniqueVersion,
  foundry:{utils:{mergeObject:(a,b)=>({...a,...b}),randomID:()=>"new"}},
  MODULE_ID:"test",itemTemplateForKind:()=>t,catalogueEquipmentApi:()=>null,
  resolveFactionCatalogueItem:e=>({status:"missing",props:e.props,key:null})
};
const code=["systemFromTemplate","prepareGeneratedEquipmentProps","forceTemplateAndProps","itemData"].map(extract).join("\n");
const api=runInNewContext(code+"\n({prepareGeneratedEquipmentProps,forceTemplateAndProps,itemData})",ctx);
const props={known:3,zero:0,disabled:false};
assert.throws(()=>api.itemData({key:"x",name:"X",props},"weapon"),/Template Manager compatible/);
provider={planEquipmentImprovementDefaults:(tpl,p)=>{
  calls++;assert.equal(tpl,t);assert.equal(p.known,3);
  return {applicable:true,additions:{slot:false,value:"0"}};
}};
const payload=api.itemData({key:"x",name:"X",props},"weapon");
assert.equal(payload.system.props.slot,false);
assert.equal(payload.system.props.value,"0");
assert.equal(payload.system.props.known,3);
assert.equal(payload.system.props.zero,0);
assert.equal(payload.system.props.disabled,false);
assert.deepEqual(props,{known:3,zero:0,disabled:false});
const writes=[];
const doc={system:{props:{}},update:async patch=>{
  writes.push(patch);
  // CSB discards props during template application; final injection must restore them.
  if(patch.system)doc.system={props:{}};
  else doc.system.props=patch["system.props"];
}};
await api.forceTemplateAndProps(doc,t,props,"weapon");
assert.equal(writes.length,2);
assert.equal(writes[0].system.props.slot,false);
assert.equal(doc.system.props.slot,false);
assert.equal(doc.system.props.value,"0");
assert.equal(doc.system.props.known,3);
assert.equal(calls,2);
const before=writes.length;
provider=undefined;
await assert.rejects(api.forceTemplateAndProps(doc,t,props,"armor"),/Template Manager compatible/);
assert.equal(writes.length,before);
assert.equal(api.itemData({key:"x",name:"X",props},"object").system.props.slot,undefined);
provider={planEquipmentImprovementDefaults:()=>({applicable:true,additions:{known:999}})};
assert.throws(()=>api.itemData({key:"x",name:"X",props},"weapon"),/non additive/);
const build=extract("buildFactionActor");
assert.ok(build.indexOf("const payload=rows.map") < build.indexOf("await ensureFolder"),"preflight before world writes");
assert.ok(build.indexOf('if(actor && mode==="skip")') < build.indexOf("const payload=rows.map"),"P0 skip remains independent");
const council=await readFile(new URL("../scripts/h0d-council-unique.js",import.meta.url),"utf8");
assert.ok(council.indexOf("const plannedItems=e.items.map")<council.indexOf("const folder=await councilFolder()"));
assert.ok(council.includes("forceTemplateAndProps(doc,tpl,props,source.kind)"));
console.log("OK — structural defaults from provider, preflight, reinjection after simulated CSB reset, P0 and Council paths.");
