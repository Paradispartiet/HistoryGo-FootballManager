import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {calculateTeamFit} from "../src/football-team-fit-engine.js";
import {buildManagerEvidence} from "../src/football-manager-evidence.js";
import {createCondition} from "../src/football-player-condition.js";
import {prepareOpponentAdvice} from "../src/football-manager-opponent-advisor.js";
import {planCoachOpponent} from "../src/football-coach-dna-opponent-prototype.js";
const read=name=>JSON.parse(readFileSync(new URL("../"+name,import.meta.url),"utf8"));
const formation=read("data/football_formations.json").formations.find(f=>f.id==="4-3-3");
const roles=read("data/football_roles.json").roles;
const tactics=read("data/football_tactics.json").tactics;
const research=read("docs/research/coach-dna-pilots-v1.json");
const profiles=read("data/football_league_club_profiles.json").profiles;
const preferred={GK:"sweeperkeeper",LB:"support_fullback",RB:"support_fullback",CB:"ball_playing_centre_back",DM:"balancing_six",CM:"box_to_box",LW:"wide_dribbler",RW:"inverted_winger",ST:"channel_runner"};
const players=formation.slots.map(s=>({id:"p-"+s.slotId,name:"Testspiller "+s.slotId,naturalPositions:[s.position],usablePositions:[],poorFits:[],preferredRoles:[],needs:[],likesTactics:[],dislikesTactics:[],archetypes:[],strengths:[],classHeight:85,attributes:{values:{},provenance:{}}}));
const lineup=Object.fromEntries(formation.slots.map(s=>[s.slotId,{playerId:"p-"+s.slotId,roleId:preferred[s.position]}]));
const conditions=players.map(p=>({...createCondition(p.id,p.name),load:10}));
const asOf={season:1,week:4,day:6};
const evaluate=tactic=>calculateTeamFit({lineup,formation,tactic,players,roles});
const currentPlanId="wide_fast_433";
const snapshotFor=(c=conditions)=>buildManagerEvidence({players:players.map(p=>({playerId:p.id,name:p.name})),conditions:c,asOf,matchInput:{teamFit:evaluate(tactics.find(t=>t.id===currentPlanId)),formation}});
const snapshot=snapshotFor();
const fixtureFor=o=>({fixtureId:"fixture-1",isCurrent:true,homeAway:"home",round:4,opponent:{...o,id:o.clubId,name:o.clubId,isClubProfile:true}});
const neutral={clubId:"synthetic",styleTraits:{highLine:50,shortBuildUp:50,defensiveCompactness:50,pressIntensity:50,transitionThreat:50},pressResistance:50,defensiveStructure:50};
const fixture=fixtureFor(neutral);
const base={saveId:"save-1",fixtureId:fixture.fixtureId,revision:9,asOf,fixture,formation,snapshot,lineup,tactics,allowedPlanIds:tactics.map(t=>t.id),currentPlanId,maxIntensity:100,evaluate};
const K="knutsen-glimt",E="eggen-rbk-1990s";
const plan=(id,patch={})=>planCoachOpponent(id,{...base,...patch});
const k=plan(K),e=plan(E);
console.log("Neutral",JSON.stringify([k,e].map(r=>({id:r.profileId,status:r.status,reason:r.reason,plan:r.proposal?.plan.planId,alternatives:r.proposal?.alternatives.map(a=>[a.planId,a.teamScore,a.matchup.edge]),focus:r.proposal?.analysisPlan.focusId}))));
let n=0;const check=(name,fn)=>{fn();n++;console.log("OK "+name)};
check("both specialists return proposals",()=>{assert.equal(k.status,"proposal");assert.equal(e.status,"proposal")});
check("different choices with equally good matchup",()=>{assert.equal(k.proposal.plan.planId,"positional_overloads");assert.equal(e.proposal.plan.planId,"wide_fast_433")});
check("neutral evidence not falsely labelled a tactical signal",()=>{assert.equal(k.proposal.signalPresent,false);assert.equal(e.proposal.signalPresent,false)});
for(const r of [k,e]){
 const p=r.proposal, t=tactics.find(x=>x.id===p.plan.planId),fit=evaluate(t);
 check(r.profileId+" canonical team fit and engine edge",()=>{assert.equal(p.plan.teamScore,fit.teamScore);assert.deepEqual(p.plan.matchup,prepareOpponentAdvice({fixture,plan:t}).assess(fit))});
 check(r.profileId+" exact shortlist and maximum engine matchup",()=>{assert.ok(p.bestTeamScore-p.plan.teamScore<=4);assert.equal(p.plan.matchup.edge,Math.max(...p.alternatives.filter(a=>a.withinFitWindow).map(a=>a.matchup.edge)))});
 check(r.profileId+" canonical focus proposal and no action",()=>{assert.equal(p.analysisPlan.fixtureId,fixture.fixtureId);assert.equal(r.execution,false);assert.ok(p.analysisPlan.watch&&p.analysisPlan.risk&&p.analysisPlan.hypothesis)});
 check(r.profileId+" research references valid",()=>{const ids=research.profiles.find(x=>x.researchId===r.profileId).principles.map(p=>p.id);assert.ok(p.claimIds.every(id=>ids.includes(id)))});
}
const vs=(traits,patch={})=>fixtureFor({...neutral,...patch,styleTraits:{...neutral.styleTraits,...traits}});
for(const [label,f] of [["short-build-up",vs({shortBuildUp:90})],["high-line",vs({highLine:90})],["compact",vs({defensiveCompactness:90})],["transition",vs({transitionThreat:90})],["high-press",vs({pressIntensity:90})]]){
 const a=plan(K,{fixture:f}),b=plan(E,{fixture:f});
 console.log("Opponent",label,JSON.stringify([a,b].map(r=>[r.proposal?.plan.planId,r.proposal?.plan.matchup.edge,r.proposal?.analysisPlan.focusId])));
 check(label+" both respond with evidence and legal plan",()=>{for(const r of [a,b]){assert.equal(r.status,"proposal");assert.equal(r.proposal.signalPresent,true);assert.equal(r.proposal.opponent.opponentId,f.opponent.id);assert.ok(r.proposal.plan.intensity<=100)}});
}
check("short buildup changes Knutsen plan to exploit press",()=>assert.notEqual(plan(K,{fixture:vs({shortBuildUp:90})}).proposal.plan.planId,k.proposal.plan.planId));
check("transition threat changes Eggen plan away from high line",()=>{const result=plan(E,{fixture:vs({transitionThreat:90})});assert.equal(result.proposal.plan.planId,"slow_it_down");assert.equal(result.proposal.transitionWarning,false)});
check("transition exposure visible when locked into a high line",()=>{const r=plan(K,{fixture:vs({transitionThreat:90}),lockedPlanId:currentPlanId});assert.equal(r.proposal.transitionWarning,true);assert.equal(r.proposal.analysisPlan.focusId,"transition")});
check("reported profile evidence and settings are unchanged",()=>{const r=plan(K,{fixture:vs({shortBuildUp:90})});assert.equal(r.proposal.profileSignals.shortBuildUp,90);assert.deepEqual(r.proposal.plan.settings,Object.fromEntries(["pressing","tempo","width","buildUp","defensiveLine"].map(k=>[k,tactics.find(t=>t.id===r.proposal.plan.planId)[k]])))});
check("known plan lock respected",()=>assert.equal(plan(K,{lockedPlanId:currentPlanId}).proposal.plan.planId,currentPlanId));
check("conflicting lock rejected",()=>assert.equal(plan(K,{lockedPlanId:"slow_it_down"}).status,"manual-review"));
check("intensity cap respected",()=>assert.equal(plan(E,{maxIntensity:30}).proposal.plan.planId,"slow_it_down"));
check("no plan under cap requests review",()=>assert.equal(plan(E,{maxIntensity:10}).status,"manual-review"));
check("excluded plans not used",()=>assert.equal(plan(K,{allowedPlanIds:["slow_it_down"]}).proposal.plan.planId,"slow_it_down"));
check("wrong formation excluded",()=>assert.equal(plan(K,{allowedPlanIds:["high_press_343"]}).status,"manual-review"));
check("unknown plan rejected",()=>assert.equal(plan(K,{allowedPlanIds:["nonexistent"]}).status,"insufficient-evidence"));
check("future fixture not treated as current",()=>assert.equal(plan(K,{fixture:{...fixture,isCurrent:false}}).status,"insufficient-evidence"));
check("fixture mismatch rejected",()=>assert.equal(plan(K,{fixtureId:"other"}).status,"insufficient-evidence"));
check("generic opponent rejected",()=>assert.equal(plan(K,{fixture:{...fixture,opponent:{...fixture.opponent,isClubProfile:false}}}).status,"insufficient-evidence"));
check("unknown opponent signal rejected",()=>assert.equal(plan(K,{fixture:vs({highLine:undefined})}).status,"insufficient-evidence"));
check("stale evidence rejected",()=>assert.equal(plan(K,{asOf:{...asOf,day:5}}).status,"insufficient-evidence"));
check("injured starter blocked",()=>assert.equal(plan(K,{snapshot:snapshotFor(conditions.map((c,i)=>i===0?{...c,injury:{weeksOut:2,reason:"test"}}:c))}).status,"manual-review"));
check("unavailable condition blocked",()=>assert.equal(plan(K,{snapshot:snapshotFor(conditions.slice(1))}).status,"manual-review"));
check("duplicate XI rejected",()=>assert.equal(plan(K,{lineup:{...lineup,[formation.slots[1].slotId]:lineup[formation.slots[0].slotId]}}).status,"insufficient-evidence"));
check("different evaluated XI rejected",()=>assert.equal(plan(K,{evaluate:t=>({...evaluate(t),assignments:evaluate(t).assignments.slice(1)})}).status,"manual-review"));
check("failed evaluator requests review",()=>assert.equal(plan(K,{evaluate:()=>{throw Error("test")}}).status,"manual-review"));
check("missing metrics rejected",()=>assert.equal(plan(K,{evaluate:t=>({...evaluate(t),metrics:{}})}).status,"manual-review"));
check("deterministic and no input mutation",()=>{const before=JSON.stringify(base);assert.deepEqual(plan(K),k);assert.equal(JSON.stringify(base),before)});
check("separate save and revision carried into proposal",()=>{const separate=plan(K,{saveId:"other",revision:10});assert.equal(separate.saveId,"other");assert.equal(separate.revision,10);assert.equal(k.saveId,"save-1")});
let tested=0,unsupported=0;
for(const club of profiles){
 const f=fixtureFor(club);
 if(!prepareOpponentAdvice({fixture:f,plan:tactics.find(t=>t.id===currentPlanId)})){unsupported++;continue;}
 for(const id of [K,E]){
  const r=plan(id,{fixture:f});check(club.clubId+" "+id+" canonical matchup",()=>{assert.equal(r.status,"proposal");const t=tactics.find(x=>x.id===r.proposal.plan.planId);assert.deepEqual(r.proposal.plan.matchup,prepareOpponentAdvice({fixture:f,plan:t}).assess(evaluate(t)));assert.equal(r.proposal.opponent.opponentId,club.clubId)});tested++;
 }
}
console.log("Club profiles",JSON.stringify({total:profiles.length,testedCoachProfilePairs:tested,rawProfilesWithoutCompleteTraits:unsupported}));
console.log("Coach DNA opponent prototype: "+n+"/"+n);
