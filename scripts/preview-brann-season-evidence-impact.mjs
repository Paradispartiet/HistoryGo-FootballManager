// Read-only comparison of real preview profiles against identical controls.
// Candidate evidence is NOT approved for publication.
import fs from "node:fs";
import assert from "node:assert/strict";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex,splitRoleRequirements} from "../src/football-player-attributes.js";
import {derivePlayerAttributes} from "../src/football-player-attributes-base.js";
import {calculateTeamFit} from "../src/football-team-fit-engine.js";
import {calculateMatchStrength,simulateMatchday,OPPONENT_PROFILES} from "../src/football-matchday-engine.js";
const read=p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const raw=read("data/football_players.json").players;
const snapshot=JSON.stringify(raw);
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const roleData=read("data/football_roles.json").roles;
const roles=roleData.map(r=>({...r,requiredSkills:splitRoleRequirements(catalogue,r).skills}));
const formation=read("data/football_formations.json").formations.find(f=>f.id==="4-3-3");
const tactics=read("data/football_tactics.json").tactics;
const baseline=derivePlayerAttributeIndex(structuredClone(raw),{catalogue,roles});
const evidence=read("docs/research/brann-season-evidence-2026-12-12.json");
assert.equal(evidence.publicationAllowed,false);
const tests=[
 {id:"kristall_mani_ingason",token:"finishing",status:"candidate_for_preview_review"},
 {id:"kristall_mani_ingason",token:"chance_creation",status:"comparison_only"},
 {id:"niklas_jensen_wassberg",token:"stamina",status:"historical_plus_minutes_pending"},
 {id:"jonas_torsvik",token:"RB",status:"position_evidence_candidate",kind:"position"}
];
assert.ok(tests.every(t=>evidence.records.some(r=>r.id===t.id)));
assert.equal(formation.slots.length,11);
const opp=OPPONENT_PROFILES.find(p=>p.id==="high_press_opponent");assert.ok(opp);
const tacticCases=["patient_build_up","high_press_343","wide_fast_433","low_block_transition_541"].map(id=>tactics.find(t=>t.id===id));assert.ok(tacticCases.every(Boolean));
const defaults=Object.fromEntries(formation.slots.map(s=>[s.slotId,roles.find(r=>r.validPositions.includes(s.position))?.id]));
assert.ok(Object.values(defaults).every(Boolean));
const neutral=formation.slots.map((s,i)=>({id:"neutral_"+i,name:"Neutral "+i,classHeight:85,naturalPositions:[s.position],usablePositions:[],poorFits:[],preferredRoles:[],needs:[],likesTactics:[],dislikesTactics:[],archetypes:[],strengths:[],warningWhenMisused:"",attributes:{values:{},provenance:{}}}));
const lineup=Object.fromEntries(formation.slots.map((s,i)=>[s.slotId,{playerId:neutral[i].id,roleId:defaults[s.slotId]}]));
const results=[];
const summaries=[];
for(const item of tests){
 const p=raw.find(p=>p.id===item.id);assert.ok(p);
 const before={...p,strengths:p.strengths.filter(s=>s!==item.token),...(item.kind==="position"?{usablePositions:p.usablePositions.filter(pos=>pos!==item.token)}:{})};
 const after=item.kind==="position"?{...before,usablePositions:[...new Set([...before.usablePositions,item.token])]}:{...before,strengths:[...before.strengths,item.token]};
 const profile=q=>derivePlayerAttributes(q,{catalogue,roles,scaling:baseline.scaling});
 const b=profile(before),a=profile(after);
 const changed=catalogue.attributes.filter(s=>b.values[s.id]!==a.values[s.id]).length;
 if(item.kind!=="position")assert.ok(changed>0,item.id+" "+item.token+" no attribute effect");
 else assert.ok(!before.naturalPositions.includes(item.token)&&!before.usablePositions.includes(item.token)&&after.usablePositions.includes(item.token),"position trial must add only a usable flank");
 const positions=item.kind==="position"?new Set([item.token]):new Set([...p.naturalPositions,...p.usablePositions]);
 for(const slot of formation.slots.filter(s=>positions.has(s.position)).filter((s,i,all)=>all.findIndex(v=>v.position===s.position)===i)){
  for(const role of roles.filter(r=>r.validPositions.includes(slot.position))){
  for(const tactic of tacticCases){
   const run=(q,attributes)=>{
    const trial={...q,attributes};
    const xi=neutral.filter(n=>n.id!==lineup[slot.slotId].playerId).concat(trial);
    const fit=calculateTeamFit({lineup:{...lineup,[slot.slotId]:{playerId:q.id,roleId:role.id}},formation,tactic,players:xi,roles});
    assert.equal(fit.completeCount,11);
    const strength=calculateMatchStrength({teamFit:fit,formation});
    const match=simulateMatchday({teamFit:fit,formation,opponent:opp,activeClassifications:[]});
    assert.ok(Number.isFinite(fit.teamScore)&&Number.isFinite(match.expectedGoals.for)&&Number.isFinite(match.expectedGoals.against));
    const individual=fit.assignments.find(r=>r.player?.id===q.id);assert.ok(individual?.fit);
    return {teamScore:fit.teamScore,individualScore:individual.fit.matchScore,positionFit:individual.fit.positionFit,roleFit:individual.fit.roleFit,roleClassBonus:individual.fit.roleClassBonus,metrics:strength.tacticalProfile,xg:match.expectedGoals};
   };
   // Both are modelled qualitative signals. Do not infer evidence quality
   // from any engine provenance or treat differences as real match forecasts.
   const control=run(before,b),variant=run(after,a);
   if(item.kind==="position")assert.ok(variant.positionFit===78&&control.positionFit<78,"documented usable flank must improve position fit without declaring it preferred");
   results.push({...item,position:slot.position,role:role.id,tactic:tactic.id,changedAttributes:changed,control,variant});
  }
  }
 }
 const own=results.filter(r=>r.id===item.id&&r.token===item.token);
 summaries.push({...item,pairs:own.length,changedPositionFit:own.filter(r=>r.control.positionFit!==r.variant.positionFit).length,changedAttributes:changed,changedIndividualFit:own.filter(r=>r.control.individualScore!==r.variant.individualScore).length,changedRoleBonus:own.filter(r=>r.control.roleClassBonus!==r.variant.roleClassBonus).length,changedExpectedGoals:own.filter(r=>JSON.stringify(r.control.xg)!==JSON.stringify(r.variant.xg)).length,maxIndividualDelta:Math.max(...own.map(r=>Math.abs(r.variant.individualScore-r.control.individualScore)))});
}
assert.equal(JSON.stringify(raw),snapshot);
assert.equal(JSON.stringify(read("data/football_players.json").players),snapshot);
assert.ok(tests.every(t=>results.some(r=>r.id===t.id&&r.token===t.token)));
console.log(JSON.stringify({previewOnly:true,publicationAllowed:false,canonicalWrites:0,claimCount:tests.length,pairedMatches:results.length,simulations:results.length*2,changedTeamScore:results.filter(r=>r.control.teamScore!==r.variant.teamScore).length,changedExpectedGoals:results.filter(r=>JSON.stringify(r.control.xg)!==JSON.stringify(r.variant.xg)).length,changedIndividualFit:results.filter(r=>r.control.individualScore!==r.variant.individualScore).length,summaries,examples:results.filter(r=>r.control.individualScore!==r.variant.individualScore||JSON.stringify(r.control.xg)!==JSON.stringify(r.variant.xg)).slice(0,12)},null,2));
