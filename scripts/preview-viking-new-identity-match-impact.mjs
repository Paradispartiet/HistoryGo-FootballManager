// Research-only paired comparisons. All baseline players use the same
// frozen attribute index. The candidate's class/strengths alone vary.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {splitRoleRequirements} from "../src/football-player-attributes.js";
import {derivePlayerAttributes} from "../src/football-player-attributes-base.js";
import {listPlayableClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
import {calculateTeamFit} from "../src/football-team-fit-engine.js";
import {simulateMatchday,OPPONENT_PROFILES} from "../src/football-matchday-engine.js";
const read=p=>JSON.parse(readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const differs=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
const compare=(a,b)=>({individual:a.individual!==b.individual,team:a.team!==b.team,xg:differs(a.xg,b.xg)});
export function previewVikingIdentityMatchImpact({players,newPlayers,levelMap,catalogue,roles,index}){
 assert.equal(new Set(players.map(p=>p.id)).size,players.length);
 const before=JSON.stringify(players),candidatesBefore=JSON.stringify(newPlayers);
 const allRoles=roles.map(r=>({...r,requiredSkills:splitRoleRequirements(catalogue,r).skills}));
 const formation=read("data/football_formations.json").formations.find(f=>f.id==="4-3-3");
 const tactics=read("data/football_tactics.json").tactics.filter(t=>["patient_build_up","high_press_343","wide_fast_433","low_block_transition_541"].includes(t.id));
 const opponents=OPPONENT_PROFILES.filter(p=>["high_press_opponent","low_block_opponent"].includes(p.id));
 assert.equal(formation.slots.length,11);assert.equal(tactics.length,4);assert.equal(opponents.length,2);
 const pool=listPlayableClubPoolPlayers({clubId:"viking",players});
 const snapshots=players.map(p=>({...p,attributes:index.profiles[p.id]}));
 assert.ok(snapshots.every(p=>p.attributes));
 const lineup={},selected=new Set();
 for(const slot of formation.slots){
  const p=pool.filter(p=>!selected.has(p.id)&&p.naturalPositions.includes(slot.position))
   .sort((a,b)=>b.classHeight-a.classHeight||a.id.localeCompare(b.id))[0]??
   pool.find(p=>!selected.has(p.id)&&p.usablePositions.includes(slot.position));
  assert.ok(p,"no baseline player for "+slot.slotId);selected.add(p.id);
  const role=allRoles.find(r=>r.validPositions.includes(slot.position));assert.ok(role);
  lineup[slot.slotId]={playerId:p.id,roleId:role.id};
 }
 const summaries=[],excluded=[];
 let matches=0,totalScenarios=0;
 const stats=()=>({scenarios:0,individual:0,team:0,xg:0});
 const add=(target,d)=>{target.scenarios++;for(const k of ["individual","team","xg"])target[k]+=Number(d[k]);};
 const totalClass=stats(),totalTraits=stats();
 for(const candidate of newPlayers){
  const c=levelMap.get(candidate.id);
  assert.ok(c&&c.approval==="research_only"&&c.publicationAllowed===false);
  assert.ok(!players.some(p=>p.id===candidate.id),"candidate already in baseline");
  if(!isSimulationReadyPlayer(candidate)){excluded.push({id:candidate.id,reason:"no supported playable position"});continue;}
  const slots=formation.slots.filter(s=>[...candidate.naturalPositions,...candidate.usablePositions].includes(s.position))
    .filter((s,i,a)=>a.findIndex(t=>t.position===s.position)===i);
  assert.ok(slots.length,"playable candidate not covered by test formation "+candidate.id);
  const low={...candidate,classHeight:c.range[0]},central={...candidate,classHeight:c.proposal},high={...candidate,classHeight:c.range[1]};
  const variants={low,central,high};
  if(candidate.strengths.length)variants.noTraits={...central,strengths:[]};
  const profiles=Object.fromEntries(Object.entries(variants).map(([k,p])=>[k,derivePlayerAttributes(p,{catalogue,roles:allRoles,scaling:index.scaling})]));
  for(const profile of Object.values(profiles))assert.ok(Object.values(profile.values).every(v=>Number.isInteger(v)&&v>=1&&v<=20));
  const cls=stats(),traits=stats();let scenarios=0;
  const ranges={individualMin:Infinity,individualMax:-Infinity,xgForMin:Infinity,xgForMax:-Infinity,xgAgainstMin:Infinity,xgAgainstMax:-Infinity};
  for(const slot of slots){
   // Two fixed catalogue roles per position (all if fewer than two), not selected
   // after observing outcomes. This bounds the computational budget.
   const eligible=allRoles.filter(r=>r.validPositions.includes(slot.position)).slice(0,2);
   assert.ok(eligible.length);
   for(const role of eligible)for(const tactic of tactics)for(const opponent of opponents){
    const xi=structuredClone(lineup);xi[slot.slotId]={playerId:candidate.id,roleId:role.id};
    assert.equal(new Set(Object.values(xi).map(x=>x.playerId)).size,11);
    const output={};
    for(const [key,p] of Object.entries(variants)){
     const fit=calculateTeamFit({lineup:xi,formation,tactic,players:[...snapshots,{...p,attributes:profiles[key]}],roles:allRoles});
     assert.equal(fit.completeCount,11);
     const individual=fit.assignments.find(a=>a.player?.id===p.id)?.fit;assert.ok(individual);
     const match=simulateMatchday({teamFit:fit,formation,opponent,activeClassifications:[]});
     assert.ok([individual.matchScore,fit.teamScore,match.expectedGoals.for,match.expectedGoals.against].every(Number.isFinite));
     output[key]={individual:individual.matchScore,team:fit.teamScore,xg:match.expectedGoals};
     matches++;
    }
    const classDiff=compare(output.low,output.high);add(cls,classDiff);add(totalClass,classDiff);
    if(output.noTraits){const traitDiff=compare(output.noTraits,output.central);add(traits,traitDiff);add(totalTraits,traitDiff);}
    ranges.individualMin=Math.min(ranges.individualMin,output.central.individual);
    ranges.individualMax=Math.max(ranges.individualMax,output.central.individual);
    ranges.xgForMin=Math.min(ranges.xgForMin,output.central.xg.for);ranges.xgForMax=Math.max(ranges.xgForMax,output.central.xg.for);
    ranges.xgAgainstMin=Math.min(ranges.xgAgainstMin,output.central.xg.against);ranges.xgAgainstMax=Math.max(ranges.xgAgainstMax,output.central.xg.against);
    scenarios++;totalScenarios++;
   }
  }
  assert.ok(scenarios>0);
  summaries.push({id:candidate.id,positions:slots.map(s=>s.position),classProposal:c.proposal,range:c.range,
   strengthCandidates:candidate.strengths,scenarios,classEffect:cls,traitEffect:traits,centralRanges:ranges});
 }
 assert.equal(summaries.length+excluded.length,newPlayers.length);
 assert.equal(totalClass.scenarios,totalScenarios);
 assert.equal(matches,totalScenarios*3+totalTraits.scenarios);
 assert.equal(JSON.stringify(players),before);assert.equal(JSON.stringify(newPlayers),candidatesBefore);
 return {mode:"research_only",lineupType:"mixed-era catalogue fixture",formation:formation.id,
  baselinePlayers:players.length,baselineLineup:lineup,tactics:tactics.map(t=>t.id),opponents:opponents.map(p=>p.id),
  testedPlayers:summaries.length,excluded,scenarios:totalScenarios,matchCalculations:matches,
  classEffect:totalClass,traitEffect:totalTraits,summaries,canonicalWrite:false,publicationAllowed:false};
}
