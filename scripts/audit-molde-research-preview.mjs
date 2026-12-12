import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {derivePlayerAttributeIndex,normalizeAttributeCatalogue} from "../src/football-player-attributes.js";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
import {buildQueue} from "./audit-molde-evidence-queue.mjs";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const original=read("data/football_players.json").players;
const review=read("docs/research/molde-player-evidence-2026-12-12.json");
assert.equal(review.schema,"molde-research-preview-v1");
assert.equal(review.publicationAllowed,false);
const coverage=JSON.parse(execFileSync(process.execPath,["scripts/audit-eliteserien-player-strength-coverage.mjs","--json"],{encoding:"utf8",maxBuffer:32*1024*1024}));
const queue=buildQueue(coverage);
const pending=new Map(queue.queue.filter(p=>p.reason==="missing_individual_strength").map(p=>[p.playerId,p]));
const preview=structuredClone(original),byId=new Map(preview.map(p=>[p.id,p]));
const attrs=read("data/football_attributes.json"),catalogue=normalizeAttributeCatalogue(attrs);
const tokens=new Set(attrs.attributes.map(a=>a.id)),roles=read("data/football_roles.json").roles;
const checked=new Set(),traitIds=new Set(),affIds=new Set(),alreadyCovered=[];
for(const r of [...review.traits,...review.insufficient]){
 assert.ok(!checked.has(r.playerId));checked.add(r.playerId);
 const p=byId.get(r.playerId);assert.ok(p&&p.name===r.name);
 assert.ok(p.clubAffiliations.some(a=>a.clubId==="molde"));
 assert.equal(r.approval,"research_only");assert.equal(r.publicationAllowed,false);
 assert.match(r.source,/^https:\/\//);assert.ok(r.claim||r.reason);
 assert.ok(r.strengthCandidates.every(t=>tokens.has(t)));
 if(!r.strengthCandidates.length)continue;
 assert.ok(r.scope);
 if(!pending.has(r.playerId)||p.strengths.length){alreadyCovered.push(r.playerId);continue;}
 p.strengths=[...r.strengthCandidates];traitIds.add(p.id);
}
for(const r of review.affiliations){
 const p=byId.get(r.playerId);assert.ok(p&&p.name===r.name&&!affIds.has(r.playerId));
 assert.ok(!p.clubAffiliations.some(a=>a.clubId==="molde"));
 assert.equal(r.approval,"research_only");assert.equal(r.publicationAllowed,false);
 assert.ok(r.source.startsWith("https://www.moldefk.no/")&&r.evidence);
 assert.deepEqual(r.affiliation,{clubId:"molde",relation:"played_for",status:"squad_profile",source:"belagt"});
 p.clubAffiliations.push(structuredClone(r.affiliation));p.clubAffiliations.sort((a,b)=>a.clubId<b.clubId?-1:a.clubId>b.clubId?1:0);affIds.add(p.id);
}
const before=derivePlayerAttributeIndex(structuredClone(original),{catalogue,roles});
const after=derivePlayerAttributeIndex(structuredClone(preview),{catalogue,roles});
let unaffected=0,changedProfiles=0,changedValues=0;
for(const p of original){
 const next=byId.get(p.id),a=before.profiles[p.id],b=after.profiles[p.id];assert.ok(next&&a&&b);
 assert.deepEqual({...next,strengths:p.strengths,clubAffiliations:p.clubAffiliations},p);
 if(!affIds.has(p.id))assert.deepEqual(next.clubAffiliations,p.clubAffiliations);
 else assert.deepEqual(next.clubAffiliations.filter(a=>a.clubId!=="molde"),p.clubAffiliations);
 if(!traitIds.has(p.id)){assert.deepEqual(next.strengths,p.strengths);assert.deepEqual(a,b);unaffected++;}
 else{
  if(JSON.stringify(a)!==JSON.stringify(b))changedProfiles++;
  for(const k of Object.keys(a.values)){assert.ok(Number.isInteger(b.values[k])&&b.values[k]>=1&&b.values[k]<=20);if(a.values[k]!==b.values[k])changedValues++;}
 }
}
for(const r of review.positionReview){assert.deepEqual(byId.get(r.playerId).naturalPositions,r.current);assert.equal(r.status,"review_required");}
const pool=listClubPoolPlayers({clubId:"molde",players:preview});
assert.equal(pool.length,queue.registered+affIds.size);assert.equal(preview.length,original.length);
assert.equal(execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim(),"");
console.log("MOLDE_RESEARCH_PREVIEW",JSON.stringify({registeredBefore:queue.registered,registeredAfter:pool.length,playableAfter:pool.filter(isSimulationReadyPlayer).length,
 reviewed:checked.size,traitProposals:review.traits.length,traitsAppliedInMemory:traitIds.size,alreadyCovered,insufficient:review.insufficient.length,
 affiliations:affIds.size,positionReview:review.positionReview.length,unaffectedProfiles:unaffected,changedProfiles,changedValues,
 newIdentities:0,canonicalWrite:false,publicationAllowed:false}));
