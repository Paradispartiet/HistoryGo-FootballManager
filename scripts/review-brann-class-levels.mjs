// Compare provisional career levels to the actual Brann pool. No rating approval.
import fs from "node:fs";
import assert from "node:assert/strict";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex,splitRoleRequirements} from "../src/football-player-attributes.js";
import {derivePlayerAttributes,calculateRoleAttributeFit} from "../src/football-player-attributes-base.js";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const read=p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const raw=read("data/football_players.json").players,snapshot=JSON.stringify(raw);
const records=read("docs/research/brann-new-identity-calibration-2026-12-11.json").records;
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const roles=read("data/football_roles.json").roles;
const pool=listClubPoolPlayers({clubId:"brann",players:raw});
assert.equal(pool.length,99);assert.equal(pool.filter(isSimulationReadyPlayer).length,99);
const candidateIds=new Set(records.map(r=>r.id));assert.equal(candidateIds.size,13);
const peers=pool.filter(p=>!candidateIds.has(p.id));assert.equal(peers.length,86);
const base=derivePlayerAttributeIndex(structuredClone(raw),{catalogue,roles});
const eligible=(p,r)=>[...p.naturalPositions,...p.usablePositions].some(pos=>r.validPositions.includes(pos));
const score=(profile,r)=>calculateRoleAttributeFit(profile,r,catalogue);
const median=a=>{const s=a.slice().sort((x,y)=>x-y);return s.length?(s[Math.floor((s.length-1)/2)]+s[Math.ceil((s.length-1)/2)])/2:null};
const summaries=[];
let roleTrials=0,attributeChecks=0;
for(const r of records){
 const p=raw.find(p=>p.id===r.id);assert.ok(p);assert.equal(p.classSource,"utledet");
 assert.equal(r.approvedNumericRatings,0);assert.equal(r.publicationAllowed,false);
 const [lo,hi]=r.provisionalClassInterval;assert.ok(p.classHeight>=lo&&p.classHeight<=hi);
 const variants=[lo,p.classHeight,hi].map(classHeight=>({classHeight,profile:derivePlayerAttributes({...structuredClone(p),classHeight},{catalogue,roles,scaling:base.scaling})}));
 for(const v of variants)for(const a of catalogue.attributes){assert.ok(Number.isFinite(v.profile.values[a.id])&&v.profile.values[a.id]>=1&&v.profile.values[a.id]<=20);attributeChecks++;}
 const compatible=roles.filter(role=>eligible(p,role)&&splitRoleRequirements(catalogue,role).skills.length);
 assert.ok(compatible.length);
 const roleComparisons=compatible.map(role=>{
  const comparator=peers.filter(q=>eligible(q,role));
  const values=comparator.map(q=>score(base.profiles[q.id],role));
  const documented=comparator.filter(q=>q.classSource==="belagt");
  const trials=variants.map(v=>{const fit=score(v.profile,role);assert.ok(Number.isFinite(fit));roleTrials++;return {classHeight:v.classHeight,fit,peersAbove:values.filter(s=>s>fit).length,peersTied:values.filter(s=>s===fit).length,peersBelow:values.filter(s=>s<fit).length};});
  return {role:role.id,peerCount:comparator.length,documentedLevelPeerCount:documented.length,peerMedianFit:median(values),peerMedianClass:median(comparator.map(q=>q.classHeight)),documentedLevelAnchors:documented.sort((a,b)=>Math.abs(a.classHeight-p.classHeight)-Math.abs(b.classHeight-p.classHeight)).slice(0,3).map(q=>({id:q.id,name:q.name,classHeight:q.classHeight,roleFit:score(base.profiles[q.id],role)})),trials};
 });
 summaries.push({id:p.id,name:p.name,rosterStatus:r.rosterStatus,provisionalInterval:[lo,hi],currentClass:p.classHeight,roleComparisons,decision:"not_approved_by_simulation"});
}
const corpusScenarios=[];
for(const variant of ["low","high"]){
 const trial=structuredClone(raw);
 for(const r of records)trial.find(p=>p.id===r.id).classHeight=r.provisionalClassInterval[variant==="low"?0:1];
 const index=derivePlayerAttributeIndex(trial,{catalogue,roles});
 let alteredExistingProfiles=0,alteredExistingValues=0;
 for(const p of raw.filter(p=>!candidateIds.has(p.id))){const b=base.profiles[p.id],a=index.profiles[p.id];if(JSON.stringify(a)!==JSON.stringify(b))alteredExistingProfiles++;alteredExistingValues+=catalogue.attributes.filter(k=>a.values[k.id]!==b.values[k.id]).length;}
 corpusScenarios.push({variant,alteredExistingProfiles,alteredExistingValues,scaling:index.scaling});
}
assert.equal(JSON.stringify(raw),snapshot);
assert.equal(JSON.stringify(read("data/football_players.json").players),snapshot);
console.log(JSON.stringify({previewOnly:true,publicationAllowed:false,canonicalWrites:0,approvedNumericRatings:0,players:records.length,peerPool:peers.length,roleTrials,attributeChecks,corpusScenarios,summaries},null,2));
