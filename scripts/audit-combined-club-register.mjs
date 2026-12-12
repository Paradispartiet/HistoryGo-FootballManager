// Read-only three-way integration audit. No canonical writes.
// Usage: node scripts/audit-combined-club-register.mjs clubId=commit [clubId=commit ...]
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {isDeepStrictEqual as eq} from "node:util";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:64*1024*1024}).trim();
const read=(ref,path)=>JSON.parse(git("show",ref+":"+path));
const path="data/football_players.json", clubsPath="data/football_clubs.json";
const head=git("rev-parse","HEAD");
const original=read(head,path), originalClubs=read(head,clubsPath);
const map=rows=>{const out=new Map(); for(const row of rows){assert.ok(row.id);assert.ok(!out.has(row.id),"duplicate ID "+row.id);out.set(row.id,row);}return out;};
const baseline=map(original.players), result=map(structuredClone(original.players));
const norm=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ø/g,"o").replace(/æ/g,"ae").replace(/ð/g,"d").replace(/[^a-z0-9]/g,"");
const names=new Map();
for(const p of original.players){const n=norm(p.name);if(!names.has(n))names.set(n,new Set());names.get(n).add(p.id);}
const touched=new Set(), added=new Set(), summaries=[];
function mergeValue(base,current,incoming,label){
 if(eq(incoming,base)||eq(incoming,current))return current;
 if(eq(current,base))return structuredClone(incoming);
 if(base&&current&&incoming&&[base,current,incoming].every(v=>typeof v==="object"&&!Array.isArray(v))){
  const out={};for(const key of new Set([...Object.keys(base),...Object.keys(current),...Object.keys(incoming)])){
   const value=mergeValue(base[key],current[key],incoming[key],label+"."+key);if(value!==undefined)out[key]=value;
  }return out;
 }
 throw Error("Conflicting concurrent change: "+label);
}
function mergeAffiliations(base=[],current=[],incoming=[],label){
 const index=a=>{const m=new Map(a.map(v=>[v.clubId,v]));assert.equal(m.size,a.length,label+" duplicate affiliation");return m;};
 const b=index(base),c=index(current),i=index(incoming),out=[];
 for(const key of b.keys())assert.ok(i.has(key),label+" removes historical affiliation "+key);
 for(const key of new Set([...c.keys(),...i.keys(),...b.keys()])){
  const value=mergeValue(b.get(key),c.get(key),i.get(key),label+"."+key);
  if(value!==undefined)out.push(value);
 }
 return out.sort((a,b)=>a.clubId<b.clubId?-1:a.clubId>b.clubId?1:0);
}
// Independent guard checks: disjoint edits combine, same-field divergence fails.
assert.deepEqual(mergeValue({a:1,b:1},{a:2,b:1},{a:1,b:3},"fixture"),{a:2,b:3});
assert.throws(()=>mergeValue(1,2,3,"fixture"),/Conflicting/);
assert.equal(mergeAffiliations([],[{clubId:"a"}],[{clubId:"b"}],"fixture").length,2);
assert.throws(()=>mergeAffiliations([{clubId:"a"}],[{clubId:"a"}],[],"fixture"),/removes/);
const expected={};
for(const arg of process.argv.slice(2)){
 const [clubId,ref]=arg.split("=");assert.ok(clubId&&/^[a-f0-9]{40}$/.test(ref));
 assert.ok(!expected[clubId],"duplicate club input");
 const baseRef=git("merge-base",head,ref);
 const old=map(read(baseRef,path).players), incoming=map(read(ref,path).players);
 let newCount=0,changed=0;
 for(const id of old.keys())assert.ok(incoming.has(id),"branch deletes identity "+id);
 for(const [id,p] of incoming){
  const before=old.get(id);
  if(!before){
   if(result.has(id)){assert.deepEqual(result.get(id),p,"same new identity has conflicting records "+id);continue;}
   const n=norm(p.name);assert.ok(n&&!names.has(n),"new name collision "+p.name);
   names.set(n,new Set([id]));result.set(id,structuredClone(p));added.add(id);newCount++;continue;
  }
  if(eq(before,p))continue;
  assert.ok(result.has(id),"base identity missing "+id);
  const cur=result.get(id),out={};
  for(const key of new Set([...Object.keys(before),...Object.keys(cur),...Object.keys(p)])){
   const value=key==="clubAffiliations"?mergeAffiliations(before[key],cur[key],p[key],id+"."+key):mergeValue(before[key],cur[key],p[key],id+"."+key);
   if(value!==undefined)out[key]=value;
  }
  if(!eq(cur,out)){result.set(id,out);touched.add(id);changed++;}
 }
 const c=read(ref,clubsPath).clubs.find(c=>c.id===clubId);assert.ok(c);
 expected[clubId]=[c.playerPoolSize,c.playablePlayerPoolSize];
 summaries.push({clubId,ref,baseRef,newCount,changed,expected:expected[clubId]});
}
assert.ok(summaries.length>=2,"supply at least two club snapshots");
const players=[...result.values()];
for(const [id,p] of baseline){
 const next=result.get(id);assert.ok(next,"missing old player "+id);
 for(const a of p.clubAffiliations??[])assert.ok(next.clubAffiliations?.some(x=>x.clubId===a.clubId),"lost affiliation "+id+" "+a.clubId);
 if(!touched.has(id))assert.deepEqual(next,p);
}
const counts=originalClubs.clubs.map(c=>{
 const pool=listClubPoolPlayers({clubId:c.id,players});
 const before=listClubPoolPlayers({clubId:c.id,players:original.players});
 const actual=[pool.length,pool.filter(isSimulationReadyPlayer).length];
 if(expected[c.id])assert.deepEqual(actual,expected[c.id],c.id+" integrated pool mismatch");
 return {clubId:c.id,registered:actual[0],playable:actual[1],delta:actual[0]-before.length};
});
const catalogue=normalizeAttributeCatalogue(JSON.parse(readFileSync("data/football_attributes.json","utf8")));
const roles=JSON.parse(readFileSync("data/football_roles.json","utf8")).roles;
const originalIndex=derivePlayerAttributeIndex(structuredClone(original.players),{catalogue,roles});
const combinedIndex=derivePlayerAttributeIndex(structuredClone(players),{catalogue,roles});
let checked=0;
for(const id of baseline.keys())if(!touched.has(id)){assert.deepEqual(combinedIndex.profiles[id],originalIndex.profiles[id],"unrelated profile drift "+id);checked++;}
assert.equal(git("status","--porcelain"),"","audit must not modify checkout");
console.log(JSON.stringify({mode:"read-only",base:head,baseline:baseline.size,total:players.length,newIdentities:added.size,updatedExisting:touched.size,unchangedProfilesChecked:checked,inputs:summaries,clubs:counts.filter(c=>expected[c.clubId]||c.delta!==0||c.clubId==="valerenga"),provisional:true},null,2));
