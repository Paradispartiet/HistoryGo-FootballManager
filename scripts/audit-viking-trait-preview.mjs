import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {derivePlayerAttributeIndex,normalizeAttributeCatalogue} from "../src/football-player-attributes.js";
import {buildQueue} from "./audit-viking-evidence-queue.mjs";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const research=read("docs/research/viking-player-trait-evidence-2026-12-12.json");
const original=read("data/football_players.json").players;
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const attrs=new Set(read("data/football_attributes.json").attributes.map(a=>a.id));
const roles=read("data/football_roles.json").roles;
const coverage=JSON.parse(execFileSync(process.execPath,["scripts/audit-eliteserien-player-strength-coverage.mjs","--json"],{encoding:"utf8",maxBuffer:32*1024*1024}));
const queue=buildQueue(coverage);
const pending=new Map(queue.queue.filter(p=>p.reason==="missing_individual_strength").map(p=>[p.playerId,p]));
const seen=new Set();
const preview=structuredClone(original);
const byId=new Map(preview.map(p=>[p.id,p]));
let proposed=0;
for(const r of [...research.records,...research.insufficient]){
  assert.ok(!seen.has(r.playerId),"duplicate research identity");seen.add(r.playerId);
  const p=byId.get(r.playerId),q=pending.get(r.playerId);
  assert.ok(p&&q&&p.name===r.name,"identity or effective coverage mismatch "+r.playerId);
  assert.ok(p.clubAffiliations.some(a=>a.clubId==="viking"));
  assert.equal(r.approval,"research_only");assert.equal(r.publicationAllowed,false);
  assert.match(r.source,/^https:\/\//);
  assert.ok(Array.isArray(r.strengthCandidates)&&new Set(r.strengthCandidates).size===r.strengthCandidates.length);
  assert.ok(r.strengthCandidates.every(x=>attrs.has(x)));
  assert.ok(r.claim||r.reason);
  if(r.strengthCandidates.length){
    assert.ok(r.scope);assert.equal(p.strengths.length,0);
    p.strengths=[...r.strengthCandidates];proposed++;
  }
}
const positionReviews=research.positionIdentityReview??[];
const positionIds=new Set();
for(const r of positionReviews){
  assert.ok(!positionIds.has(r.playerId),"duplicate position review");positionIds.add(r.playerId);
  const p=byId.get(r.playerId);assert.ok(p&&seen.has(r.playerId));
  assert.deepEqual(p.naturalPositions,r.currentPositions,"position review stale");
  assert.equal(r.status,"review_required");
  assert.ok(r.evidence.length&&r.evidence.every(x=>x.startsWith("https://")));
}
const oldIndex=derivePlayerAttributeIndex(structuredClone(original),{catalogue,roles});
const newIndex=derivePlayerAttributeIndex(structuredClone(preview),{catalogue,roles});
const affected=new Set(research.records.map(r=>r.playerId));
let otherProfiles=0,changedProfiles=0,changedValues=0;
for(const p of original){
  const next=byId.get(p.id);
  const a=oldIndex.profiles[p.id],b=newIndex.profiles[p.id];
  assert.ok(a&&b);
  if(!affected.has(p.id)){assert.deepEqual(next,p);assert.deepEqual(a,b);otherProfiles++;continue;}
  assert.deepEqual({...next,strengths:p.strengths},p,"non-strength change");
  let changed=false;
  for(const k of Object.keys(a.values)){
    assert.ok(Number.isInteger(b.values[k])&&b.values[k]>=1&&b.values[k]<=20);
    if(a.values[k]!==b.values[k]){changedValues++;changed=true;}
  }
  changedProfiles+=Number(changed);
}
assert.equal(proposed,research.records.length);
assert.equal(execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim(),"");
console.log(JSON.stringify({mode:"read-only trait preview",reviewed:seen.size,proposed,
 insufficient:research.insufficient.length,traitTokens:research.records.reduce((n,r)=>n+r.strengthCandidates.length,0),
 baseSquadProposals:research.records.filter(r=>pending.get(r.playerId).priority===1).length,
 positionReview:research.records.filter(r=>r.positionReview).map(r=>({id:r.playerId,current:byId.get(r.playerId).naturalPositions,proposed:r.positionReview})),
 positionIdentityReview:positionReviews.map(r=>({id:r.playerId,current:r.currentPositions,proposed:r.suggestedPosition,status:r.status})),
 checkedOtherProfiles:otherProfiles,changedProfiles,changedValues,canonicalWrite:false,publicationAllowed:false},null,2));
