import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const js=await readFile(new URL("../scripts/h0d-faction-builder.js",import.meta.url),"utf8");
assert.ok(js.includes("DialogV2.wait({")||js.includes("Dialog.wait({"),"Persistent Foundry dialog required");
assert.ok(js.includes('action:"close"'),"Explicit close control required");
assert.ok(js.includes("busy=true"),"Double-click lock required");
assert.ok(js.includes("button.disabled=true"),"Disable active action while busy");
assert.ok(js.includes("attachFactionMenu(dialog"),"Dynamic menu attachment required");
assert.ok(js.includes("resolveMenuSelection("),"Validate selected faction and group");
assert.ok(js.includes("async()=>"),"Repeatable action handler");
console.log("OK: h0d-faction-builder persistent multi-generation window controls");

// H0D-01B: run the real function, no writes on existing Actor.
const {runInNewContext}=await import("node:vm");
const start=js.indexOf("async function buildFactionActor(");assert.ok(start>=0);const end=js.indexOf("\n}\n",start);assert.ok(end>start);
let writes=0;const actor={getFlag:(_m,k)=>k==="generated"?true:k==="buildKey"?"x::default":null,delete(){writes++;throw Error("unexpected delete");},deleteEmbeddedDocuments(){writes++;throw Error("unexpected delete items");}};
const ctx={ARCHETYPES:new Map([["x",{label:"X",factionKey:"f"}]]),FACTIONS:new Map([["f",{label:"F"}]]),LOADOUTS:new Map(),templateState:()=>({ok:true}),game:{actors:[actor]},MODULE_ID:"test",foundry:{utils:{randomID:()=>"new"}},TEMPLATE_KEYS:{actor:"actor"},template(){throw Error("creation path reached");}};
const build=runInNewContext(js.slice(start,end+2)+"\nbuildFactionActor",ctx);
assert.equal(await build("x",{mode:"skip"}),actor);for(const mode of ["update","replace"])await assert.rejects(build("x",{mode}),/H0D P0/);assert.equal(writes,0);
await assert.rejects(build("x",{mode:"create"}),/creation path reached/);assert.equal(writes,0);
console.log("OK P0: existing faction Actor protected; independent creation remains reachable.");
