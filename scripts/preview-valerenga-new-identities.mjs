// Research-only import and attribute sensitivity; never writes canonical data.
import assert from "node:assert/strict";
import fs from "node:fs";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex,derivePlayerAttributes} from "../src/football-player-attributes.js";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const read=p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const original=read("data/football_players.json").players;
const review=read("docs/research/valerenga-new-identity-evidence-2026-12-12.json");
const evidence=read("docs/research/valerenga-existing-affiliation-evidence-2026-12-12.json");
const roster=read("docs/research/valerenga-roster-review-2026-12-12.json");
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const roles=read("data/football_roles.json").roles;
const ids=new Set(original.map(p=>p.id));
const valid=new Set(catalogue.attributes.map(a=>a.id));
const norm=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ø/g,"o").replace(/æ/g,"ae").replace(/[^a-z0-9]/g,"");
const names=new Set(original.map(p=>norm(p.name)));
const pool=players=>listClubPoolPlayers({clubId:review.clubId,players});
const playable=players=>pool(players).filter(isSimulationReadyPlayer).length;
assert.equal(ids.size,original.length);
assert.equal(review.records.length,17);
assert.equal(new Set(review.records.map(p=>p.id)).size,17);
for(const c of review.records){
 assert.equal(c.classHeight,null);assert.equal(c.publicationAllowed,false);assert.equal(c.approvedNumericRatings,0);
 const rosterEntry=roster.records.find(p=>p.name===c.name);
 assert.ok(rosterEntry&&!rosterEntry.existingPlayerId,c.name);
 assert.ok(!ids.has(c.id)&&![c.name,...rosterEntry.aliases].some(n=>names.has(norm(n))),"identity collision "+c.id);
 assert.ok(c.sources.length&&c.sources.every(s=>s.startsWith("https://")));
 assert.ok(c.strengthCandidates.every(s=>valid.has(s)),"unknown strength token "+c.id);
}
const affiliated=structuredClone(original);
for(const rec of evidence.records){
 const p=affiliated.find(p=>p.id===rec.playerId);assert.ok(p);
 const old=p.clubAffiliations.find(a=>a.clubId===review.clubId);
 if(old)assert.deepEqual(old,rec.affiliation);
 else p.clubAffiliations.push(rec.affiliation);
}
assert.equal(pool(affiliated).length,pool(original).length+7);
const baseline=derivePlayerAttributeIndex(structuredClone(original),{catalogue,roles});
// Common class heights are experimental inputs anchored to existing club levels,
// not evaluations of individual players. No young player receives an approved rating.
const individual=read("docs/research/valerenga-class-calibration-2026-12-12.json");
const proposals=new Map(individual.calibration.map(c=>[c.id,c]));
assert.equal(proposals.size,17);
for(const c of review.records){
 const q=proposals.get(c.id);assert.ok(q);
 assert.equal(q.approval,"research_only");
 assert.ok(q.range[0]<=q.proposal&&q.proposal<=q.range[1]);
 for(const ref of q.referenceProfiles){
  const p=original.find(p=>p.id===ref.id);
  assert.ok(p,"missing calibration anchor "+ref.id);
  assert.equal(p.classHeight,ref.classHeight,"reference changed; review calibration "+ref.id);
 }
}
const levels=[79,82,84,"individual_proposals"];
const scenarios=[];
for(const classHeight of levels)for(const secondary of [false,true])for(const strengthsEnabled of [false,true]){
 const additions=review.records.map(c=>({
  id:c.id,name:c.name,nationality:c.nationality,era:"modern",eraSource:"belagt",classHeight:classHeight==="individual_proposals"?proposals.get(c.id).proposal:classHeight,classSource:"utledet",
  naturalPositions:c.positionStatus==="source_supported_candidate"?c.naturalPositions:secondary&&c.positionStatus==="secondary_position_candidate"?c.provisionalPositionGroup:[],
  usablePositions:c.id==="petter_dahle_strand"?["RB"]:[],poorFits:[],strengths:strengthsEnabled?c.strengthCandidates:[],
  archetypeIds:[],archetypes:[],needs:[],preferredRoles:[],likesTactics:[],dislikesTactics:[],sourcePlaceIds:[],clubStatus:{},clubStatusSource:{},
  // Temporary fixture relation, not a canonical claim. Preserve the actual evidence status in research.
  clubAffiliations:[{clubId:review.clubId,relation:c.affiliationStatus==="played_for"?"played_for":c.affiliationStatus==="academy_first_team_squad"?"academy":c.affiliationStatus==="loaned_to"?"loaned_to":"contracted_to",status:"squad_profile",source:"belagt"}],
  warningWhenMisused:"Unapproved research fixture; no production rating."
 }));
 const players=[...structuredClone(affiliated),...additions];
 assert.equal(new Set(players.map(p=>p.id)).size,original.length+17);
 assert.equal(pool(players).length,pool(original).length+24);
 assert.equal(playable(players),playable(affiliated)+(secondary?16:14));
 const runtime=derivePlayerAttributeIndex(structuredClone(players),{catalogue,roles});
 let changedPlayers=0,changedValues=0,changedProvenance=0;
 for(const p of original){
  const old=baseline.profiles[p.id],next=runtime.profiles[p.id];
  const fixed=derivePlayerAttributes(players.find(x=>x.id===p.id),{catalogue,roles,scaling:baseline.scaling});
  assert.deepEqual(fixed.values,old.values,"fixed-scale drift "+p.id);
  let changed=false;
  for(const k of valid){
   if(old.values[k]!==next.values[k]){changed=true;changedValues++;}
   if(old.provenance[k]!==next.provenance[k])changedProvenance++;
  }
  if(changed)changedPlayers++;
 }
 const profiles=additions.map(p=>{
  const v=runtime.profiles[p.id];
  assert.equal(Object.keys(v.values).length,valid.size);
  assert.ok(Object.values(v.values).every(n=>Number.isInteger(n)&&n>=1&&n<=20));
  const neutral=derivePlayerAttributes({...p,strengths:[]},{catalogue,roles,scaling:runtime.scaling});
  return {id:p.id,positions:p.naturalPositions,strengthDeltas:p.strengths.map(k=>({id:k,value:v.values[k],neutral:neutral.values[k],delta:v.values[k]-neutral.values[k]}))};
 });
 scenarios.push({classHeight,secondary,strengthsEnabled,registered:pool(players).length,playable:playable(players),changedPlayers,changedValues,changedProvenance,releaseSafe:!changedPlayers&&!changedProvenance,profiles});
}
assert.equal(scenarios.length,16);
for(const s of scenarios.filter(s=>s.classHeight==="individual_proposals"))assert.ok(s.releaseSafe,"individual calibration changes existing attributes");
assert.deepEqual(original,read("data/football_players.json").players);
console.log(JSON.stringify({mode:"read-only",canonicalWrites:0,originalPlayers:original.length,projectedPlayers:original.length+17,scenarios,publicationAllowed:false},null,2));
