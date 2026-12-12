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
const approved=read("docs/research/brann-strength-evidence-2026-12-12.json").records;
const research=read("docs/research/brann-remaining-strength-research-2026-12-12.json").records;
const tests=[...approved.flatMap(r=>r.claims.filter(c=>c.status==="source_supported_for_preview").map(c=>({id:r.id,token:c.token,status:c.status}))),...research.flatMap(r=>r.claims.filter(c=>c.status==="candidate_for_preview_review").map(c=>({id:r.id,token:c.token,status:c.status})))];
assert.equal(tests.length,14);assert.equal(formation.slots.length,11);
const opp=OPPONENT_PROFILES.find(p=>p.id==="high_press_opponent");assert.ok(opp);
const chosen=tactics.find(t=>t.id==="central_possession_4231");assert.ok(chosen);
const tacticCases=[{...chosen,tags:["possession","structured_build_up"]},{...chosen,tags:["high_line","rest_defense"]},{...chosen,tags:["high_press","wide_attacks"]}];
const defaults=Object.fromEntries(formation.slots.map(s=>[s.slotId,roles.find(r=>r.validPositions.includes(s.position))?.id]));
assert.ok(Object.values(defaults).every(Boolean));
const neutral=formation.slots.map((s,i)=>({id:"neutral_"+i,name:"Neutral "+i,classHeight:85,naturalPositions:[s.position],usablePositions:[],poorFits:[],preferredRoles:[],needs:[],likesTactics:[],dislikesTactics:[],archetypes:[],strengths:[],warningWhenMisused:"",attributes:{values:{},provenance:{}}}));
const lineup=Object.fromEntries(formation.slots.map((s,i)=>[s.slotId,{playerId:neutral[i].id,roleId:defaults[s.slotId]}]));
const results=[];
for(const item of tests){
 const p=raw.find(p=>p.id===item.id);assert.ok(p);
 const before={...p,strengths:p.strengths.filter(s=>s!==item.token)};
 const after={...before,strengths:[...before.strengths,item.token]};
 const profile=q=>derivePlayerAttributes(q,{catalogue,roles,scaling:baseline.scaling});
 const b=profile(before),a=profile(after);
 const changed=catalogue.attributes.filter(s=>b.values[s.id]!==a.values[s.id]).length;
 assert.ok(changed>0,item.id+" "+item.token+" no attribute effect");
 const positions=new Set([...p.naturalPositions,...p.usablePositions]);
 for(const slot of formation.slots.filter(s=>positions.has(s.position)).filter((s,i,all)=>all.findIndex(v=>v.position===s.position)===i)){
  for(const tactic of tacticCases){
   const run=(q,attributes)=>{
    const trial={...q,attributes};
    const xi=neutral.filter(n=>n.id!==lineup[slot.slotId].playerId).concat(trial);
    const fit=calculateTeamFit({lineup:{...lineup,[slot.slotId]:{playerId:q.id,roleId:defaults[slot.slotId]}},formation,tactic,players:xi,roles});
    assert.equal(fit.completeCount,11);
    const strength=calculateMatchStrength({teamFit:fit,formation});
    const match=simulateMatchday({teamFit:fit,formation,opponent:opp,activeClassifications:[]});
    assert.ok(Number.isFinite(fit.teamScore)&&Number.isFinite(match.expectedGoals.for)&&Number.isFinite(match.expectedGoals.against));
    return {teamScore:fit.teamScore,metrics:strength.tacticalProfile,xg:match.expectedGoals};
   };
   // Both are modelled qualitative signals. Do not infer evidence quality
   // from any engine provenance or treat differences as real match forecasts.
   const control=run(before,b),variant=run(after,a);
   results.push({...item,position:slot.position,tags:tactic.tags,changedAttributes:changed,control,variant});
  }
 }
}
assert.equal(JSON.stringify(raw),snapshot);
assert.equal(JSON.stringify(read("data/football_players.json").players),snapshot);
assert.ok(tests.every(t=>results.some(r=>r.id===t.id&&r.token===t.token)));
console.log(JSON.stringify({previewOnly:true,publicationAllowed:false,canonicalWrites:0,claimCount:tests.length,pairedMatches:results.length,simulations:results.length*2,changedTeamScore:results.filter(r=>r.control.teamScore!==r.variant.teamScore).length,changedExpectedGoals:results.filter(r=>JSON.stringify(r.control.xg)!==JSON.stringify(r.variant.xg)).length,results},null,2));
