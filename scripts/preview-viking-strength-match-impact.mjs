// Cross-era Viking catalogue XI, not a historical starting eleven. Isolate each research trait; no canonical writes.
import fs from "node:fs";
import assert from "node:assert/strict";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex,splitRoleRequirements} from "../src/football-player-attributes.js";
import {derivePlayerAttributes} from "../src/football-player-attributes-base.js";
import {listPlayableClubPoolPlayers} from "../src/football-club-squad.js";
import {calculateTeamFit} from "../src/football-team-fit-engine.js";
import {simulateMatchday,OPPONENT_PROFILES} from "../src/football-matchday-engine.js";
const read=p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const raw=read("data/football_players.json").players;
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const roles=read("data/football_roles.json").roles.map(r=>({...r,requiredSkills:splitRoleRequirements(catalogue,r).skills}));
const formation=read("data/football_formations.json").formations.find(f=>f.id==="4-3-3");
const tactics=read("data/football_tactics.json").tactics.filter(t=>["patient_build_up","high_press_343","wide_fast_433","low_block_transition_541"].includes(t.id));
const review=read("docs/research/viking-player-trait-evidence-2026-12-12.json");
const positionReview=read("docs/research/viking-position-verification-2026-12-12.json");
const effective=structuredClone(raw);
const index=derivePlayerAttributeIndex(effective,{catalogue,roles});
const pool=listPlayableClubPoolPlayers({clubId:"viking",players:effective});
const snapshots=effective.map(p=>({...p,attributes:index.profiles[p.id]}));
const additions=review.records.map(r=>{
 const p=pool.find(p=>p.id===r.playerId);
 assert.ok(p&&p.name===r.name&&p.strengths.length===0);
 assert.equal(r.publicationAllowed,false);
 return {...p,strengths:[...r.strengthCandidates]};
});
const lineup={},selected=new Set();
for(const slot of formation.slots){
 const p=pool.filter(p=>!selected.has(p.id)&&p.naturalPositions.includes(slot.position)).sort((a,b)=>b.classHeight-a.classHeight||a.id.localeCompare(b.id))[0]??pool.find(p=>!selected.has(p.id)&&p.usablePositions.includes(slot.position));
 assert.ok(p,slot.slotId);selected.add(p.id);
 lineup[slot.slotId]={playerId:p.id,roleId:roles.find(r=>r.validPositions.includes(slot.position)).id};
}
const opponent=OPPONENT_PROFILES.find(p=>p.id==="high_press_opponent");assert.ok(opponent);
assert.equal(formation.slots.length,11);assert.equal(tactics.length,4);
const results=[],skipped=[];
for(const c of additions.filter(p=>p.strengths.length)){
 const slots=formation.slots.filter(s=>[...c.naturalPositions,...c.usablePositions].includes(s.position)).filter((s,i,a)=>a.findIndex(t=>t.position===s.position)===i);
 if(!slots.length){skipped.push(c.id);continue;}
 const before=pool.find(p=>p.id===c.id),after=c;
 const profile=p=>derivePlayerAttributes(p,{catalogue,roles,scaling:index.scaling});
 const b=profile(before),a=profile(after);
 for(const slot of slots)for(const role of roles.filter(r=>r.validPositions.includes(slot.position)))for(const tactic of tactics){
  const xi=structuredClone(lineup);
  for(const s of formation.slots)if(s.slotId!==slot.slotId&&xi[s.slotId].playerId===c.id){
   const replacement=pool.find(p=>p.id!==c.id&&!Object.values(xi).some(x=>x.playerId===p.id)&&[...p.naturalPositions,...p.usablePositions].includes(s.position));
   assert.ok(replacement);xi[s.slotId].playerId=replacement.id;
  }
  xi[slot.slotId]={playerId:c.id,roleId:role.id};
  assert.equal(new Set(Object.values(xi).map(x=>x.playerId)).size,11);
  const run=(p,attributes)=>{
   const fit=calculateTeamFit({lineup:xi,formation,tactic,players:snapshots.filter(q=>q.id!==p.id).concat({...p,attributes}),roles});
   assert.equal(fit.completeCount,11);const f=fit.assignments.find(a=>a.player?.id===p.id)?.fit;assert.ok(f);
   const match=simulateMatchday({teamFit:fit,formation,opponent,activeClassifications:[]});
   assert.ok(Number.isFinite(match.expectedGoals.for)&&Number.isFinite(match.expectedGoals.against));
   return {individual:f.matchScore,roleFit:f.roleFit,roleClassBonus:f.roleClassBonus,team:fit.teamScore,xg:match.expectedGoals};
  };
  results.push({id:c.id,position:slot.position,role:role.id,tactic:tactic.id,control:run(before,b),variant:run(after,a)});
 }
}
// Position effects are isolated from the trait experiment. Only explicit
// position evidence is eligible for this preview, never a canonical change.
const positionResults=[];
for(const r of positionReview.records){
 const before=pool.find(p=>p.id===r.playerId);
 assert.ok(before);assert.deepEqual(before.naturalPositions,r.currentPositions);
 assert.equal(r.publicationAllowed,false);
 if(r.status!=="explicit_position_preview")continue;
 const after={...before,naturalPositions:r.previewPositions,
   usablePositions:before.usablePositions.filter(p=>!r.previewPositions.includes(p))};
 for(const position of [...new Set([...before.naturalPositions,...after.naturalPositions])]){
  const slot=formation.slots.find(s=>s.position===position);
  if(!slot)continue;
  for(const role of roles.filter(r=>r.validPositions.includes(position))){
   const xi=structuredClone(lineup);
   for(const s of formation.slots)if(s.slotId!==slot.slotId&&xi[s.slotId].playerId===before.id){
    const replacement=pool.find(p=>p.id!==before.id&&!Object.values(xi).some(x=>x.playerId===p.id)&&[...p.naturalPositions,...p.usablePositions].includes(s.position));
    assert.ok(replacement);xi[s.slotId].playerId=replacement.id;
   }
   xi[slot.slotId]={playerId:before.id,roleId:role.id};
   assert.equal(new Set(Object.values(xi).map(x=>x.playerId)).size,11);
   for(const tactic of tactics){
    const run=p=>{
     const attributes=derivePlayerAttributes(p,{catalogue,roles,scaling:index.scaling});
     const fit=calculateTeamFit({lineup:xi,formation,tactic,players:snapshots.filter(q=>q.id!==p.id).concat({...p,attributes}),roles});
     assert.equal(fit.completeCount,11);
     const individual=fit.assignments.find(a=>a.player?.id===p.id)?.fit;assert.ok(individual);
     const match=simulateMatchday({teamFit:fit,formation,opponent,activeClassifications:[]});
     assert.ok(Number.isFinite(match.expectedGoals.for)&&Number.isFinite(match.expectedGoals.against));
     return {individual:individual.matchScore,roleFit:individual.roleFit,team:fit.teamScore,xg:match.expectedGoals};
    };
    positionResults.push({id:before.id,position,role:role.id,tactic:tactic.id,control:run(before),variant:run(after)});
   }
  }
 }
}
assert.ok(positionResults.length>0,"explicit position preview not exercised");
assert.deepEqual(raw,read("data/football_players.json").players);
assert.ok(results.length>0);
const diff=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
console.log(JSON.stringify({previewOnly:true,publicationAllowed:false,canonicalWrites:0,lineupType:"mixed-era catalogue fixture",lineup,positionPairs:positionResults.length,positionSimulations:positionResults.length*2,positionFitChanged:positionResults.filter(r=>r.control.individual!==r.variant.individual).length,positionXgChanged:positionResults.filter(r=>diff(r.control.xg,r.variant.xg)).length,positionResults,opponent:opponent.id,pairs:results.length,simulations:results.length*2,fitChanged:results.filter(r=>r.control.individual!==r.variant.individual).length,teamChanged:results.filter(r=>r.control.team!==r.variant.team).length,xgChanged:results.filter(r=>diff(r.control.xg,r.variant.xg)).length,skipped,summaries:additions.filter(p=>p.strengths.length).map(p=>{const own=results.filter(r=>r.id===p.id);return {id:p.id,pairs:own.length,fitChanged:own.filter(r=>r.control.individual!==r.variant.individual).length,xgChanged:own.filter(r=>diff(r.control.xg,r.variant.xg)).length};})},null,2));
