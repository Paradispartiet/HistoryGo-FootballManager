// Compare real club-pool XIs with and without candidate strengths; no canonical writes.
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
const review=read("docs/research/valerenga-new-identity-evidence-2026-12-12.json");
const calibration=read("docs/research/valerenga-class-calibration-2026-12-12.json");
const aff=read("docs/research/valerenga-existing-affiliation-evidence-2026-12-12.json");
const players=structuredClone(raw),levels=new Map(calibration.calibration.map(c=>[c.id,c.proposal]));
for(const rec of aff.records){const p=players.find(p=>p.id===rec.playerId);assert.ok(p);if(!p.clubAffiliations.some(a=>a.clubId==="valerenga"))p.clubAffiliations.push(rec.affiliation);}
const additions=review.records.map(c=>({id:c.id,name:c.name,nationality:c.nationality,era:"modern",classHeight:levels.get(c.id),naturalPositions:c.positionStatus==="source_supported_candidate"?c.naturalPositions:[],usablePositions:c.id==="petter_dahle_strand"?["RB"]:[],poorFits:[],strengths:c.strengthCandidates,archetypeIds:[],archetypes:[],needs:[],preferredRoles:[],likesTactics:[],dislikesTactics:[],sourcePlaceIds:[],clubStatus:{},clubStatusSource:{},clubAffiliations:[{clubId:"valerenga",relation:c.affiliationStatus==="played_for"?"played_for":c.affiliationStatus==="academy_first_team_squad"?"academy":c.affiliationStatus==="loaned_to"?"loaned_to":"contracted_to",status:"squad_profile",source:"belagt"}]}));
const effective=structuredClone([...players,...additions]);
const index=derivePlayerAttributeIndex(effective,{catalogue,roles});
const pool=listPlayableClubPoolPlayers({clubId:"valerenga",players:effective}).filter(p=>p.era==="modern");
const snapshots=effective.map(p=>({...p,attributes:index.profiles[p.id]}));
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
 const before={...c,strengths:[]},after=c;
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
assert.deepEqual(raw,read("data/football_players.json").players);
assert.ok(results.length>0);
const diff=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
console.log(JSON.stringify({previewOnly:true,publicationAllowed:false,canonicalWrites:0,lineup,opponent:opponent.id,pairs:results.length,simulations:results.length*2,fitChanged:results.filter(r=>r.control.individual!==r.variant.individual).length,teamChanged:results.filter(r=>r.control.team!==r.variant.team).length,xgChanged:results.filter(r=>diff(r.control.xg,r.variant.xg)).length,skipped,summaries:additions.filter(p=>p.strengths.length).map(p=>{const own=results.filter(r=>r.id===p.id);return {id:p.id,pairs:own.length,fitChanged:own.filter(r=>r.control.individual!==r.variant.individual).length,xgChanged:own.filter(r=>diff(r.control.xg,r.variant.xg)).length};})},null,2));
