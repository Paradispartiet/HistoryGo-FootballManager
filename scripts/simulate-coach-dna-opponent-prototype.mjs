import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {calculateTeamFit} from "../src/football-team-fit-engine.js";
import {buildManagerEvidence} from "../src/football-manager-evidence.js";
import {createCondition} from "../src/football-player-condition.js";
import {prepareOpponentAdvice} from "../src/football-manager-opponent-advisor.js";
import {planCoachOpponent,previousCoachTacticalFeedback} from "../src/football-coach-dna-opponent-prototype.js";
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

// Coach AI 3.0b: career scope and actual specialist engines, without writes.
import {coachCareerSelection,coachCareerSteps,proposeCoachCareerStep,validateCoachCareerStep,recordCoachCareerStep,coachCareerHistory} from "../src/football-coach-dna-career.js";
import {captureModeSession,applyModeSession,createSecondarySession} from "../src/football-mode-sessions.js";
import {getTrainingProgramCompositionIds} from "../src/football-training-program-compositions.js";
import {TRAINING_FOCUSES} from "../src/football-training-week.js";
const ca=coachCareerSelection(null,"save-1",K);
const ctx={active:true,mode:"league",session:null,saveId:"save-1",fixtureId:fixture.fixtureId,fixture,season:1,week:4,phase:"matchday",programId:null,focusId:null,analysisReady:false};
const careerInputs={strategy:base,lineup:{snapshot,teamFit:evaluate(tactics.find(t=>t.id===currentPlanId)),roleFamiliarity:{},lockedSlotIds:[],
 allowedPlayerIdsBySlot:Object.fromEntries(formation.slots.map(s=>[s.slotId,players.map(p=>p.id)])),evaluate:xi=>calculateTeamFit({lineup:xi,formation,tactic:tactics.find(t=>t.id===currentPlanId),players,roles})}};
const proposal=proposeCoachCareerStep(ca,ctx,"strategy",careerInputs);
const checkCareer=(name,fn)=>check("career "+name,fn);
checkCareer("selected trainer is career scoped",()=>{assert.equal(ca.profileId,K);assert.deepEqual(coachCareerSteps(ctx,ca),["lineup","strategy"]);assert.deepEqual(coachCareerSteps({...ctx,saveId:"other"},ca),[])});
checkCareer("same canonical strategy",()=>{assert.equal(proposal.status,"proposal");assert.equal(proposal.action.planId,k.proposal.plan.planId);assert.deepEqual(proposal.action.analysisPlan,k.proposal.analysisPlan)});
checkCareer("Eggen strategy differs",()=>assert.notEqual(proposeCoachCareerStep(coachCareerSelection(ca,"save-1",E),ctx,"strategy",careerInputs).action.planId,proposal.action.planId));
checkCareer("no automatic execution or mutation",()=>{const before=JSON.stringify(ca);assert.deepEqual(proposeCoachCareerStep(ca,ctx,"strategy",careerInputs),proposal);assert.equal(proposal.execution,false);assert.equal(JSON.stringify(ca),before)});
checkCareer("revalidate exact proposal",()=>assert.deepEqual(validateCoachCareerStep(ca,ctx,proposal,careerInputs),proposal.action));
checkCareer("reject changed phase, week, fixture, profile",()=>{
 for(const [c,career] of [[{...ctx,phase:"training"},ca],[{...ctx,week:5},ca],[{...ctx,fixtureId:"new"},ca],[ctx,coachCareerSelection(ca,"save-1",E)]])assert.equal(validateCoachCareerStep(career,c,proposal,careerInputs),null);
});
checkCareer("reject tampered command",()=>assert.equal(validateCoachCareerStep(ca,ctx,{...proposal,action:{...proposal.action,planId:"invented"}},careerInputs),null));
checkCareer("no suggestions during active match, nonleague, inactive or missing opponent",()=>{
 for(const c of [{...ctx,session:{}},{...ctx,mode:"scenario"},{...ctx,active:false},{...ctx,fixture:null}])assert.deepEqual(coachCareerSteps(c,ca),[]);
});
checkCareer("manual existing analysis stays intact",()=>assert.ok(!coachCareerSteps({...ctx,analysisReady:true},ca).includes("strategy")));
const logged=recordCoachCareerStep(ca,ctx,proposal);
checkCareer("record once with immutable original and fixture scope",()=>{
 assert.equal(ca.history.length,0);assert.equal(logged.history.length,1);assert.equal(logged.revision,ca.revision+1);assert.equal(recordCoachCareerStep(logged,ctx,proposal),logged);
 assert.deepEqual(coachCareerHistory(logged,ctx),logged.history);assert.deepEqual(coachCareerHistory(logged,{...ctx,fixtureId:"new"}),[]);
});
checkCareer("manual takeover preserves history, new save clears history",()=>{
 const manual=coachCareerSelection(logged,"save-1","manual");
 assert.equal(manual.profileId,null);assert.deepEqual(manual.history,logged.history);assert.deepEqual(coachCareerSteps(ctx,manual),[]);assert.deepEqual(coachCareerSelection(logged,"save-2",K).history,[]);
});
checkCareer("mode snapshot isolates and restores career",()=>{
 const snap=captureModeSession({coachAICareer:logged});assert.deepEqual(snap.coachAICareer,logged);
 const state={};applyModeSession(state,snap);assert.deepEqual(state.coachAICareer,logged);assert.notEqual(state.coachAICareer,logged);
 assert.equal(createSecondarySession(snap,"scenario").coachAICareer,undefined);
});
checkCareer("canonical lineup on matchday",()=>{
 const r=proposeCoachCareerStep(ca,ctx,"lineup",careerInputs);
 assert.equal(r.status,"proposal");assert.equal(Object.keys(r.action.lineup).length,11);
 assert.deepEqual(validateCoachCareerStep(ca,ctx,r,careerInputs),r.action);
});
const trainCtx={...ctx,phase:"training",analysisReady:true};
const catalogue=read("data/football_individual_training.json");
const trainInput={training:{
 players:players.map(p=>({...p,roleId:lineup[formation.slots.find(s=>"p-"+s.slotId===p.id).slotId].roleId,roleFamiliarity:10})),conditions,
 context:{teamFit:careerInputs.lineup.teamFit,wearRisk:0.1,injuryRisk:0.1},
 allowedProgramIds:getTrainingProgramCompositionIds(),allowedFocusIds:TRAINING_FOCUSES.map(f=>f.id),
 staffCategories:[],existingAssignments:[],lockedPlayerIds:[],individualCatalogue:catalogue,allowedIndividualTrackIds:catalogue.tracks.map(t=>t.id)}};
checkCareer("program from actual training engine, no focus until program chosen",()=>{
 const r=proposeCoachCareerStep(ca,trainCtx,"program",trainInput);assert.equal(r.status,"proposal");assert.ok(getTrainingProgramCompositionIds().includes(r.action.programId));
 assert.equal(proposeCoachCareerStep(ca,trainCtx,"focus",trainInput),null);
 const chosen={...trainCtx,programId:r.action.programId};
 assert.equal(proposeCoachCareerStep(ca,chosen,"program",trainInput),null);
 const focus=proposeCoachCareerStep(ca,chosen,"focus",trainInput);
 assert.equal(focus.status,"proposal");assert.ok(TRAINING_FOCUSES.some(f=>f.id===focus.action.focusId));
 assert.equal(proposeCoachCareerStep(ca,{...chosen,focusId:focus.action.focusId},"focus",trainInput),null);
});
checkCareer("individual coaching respects capacity",()=>{
 const r=proposeCoachCareerStep(ca,trainCtx,"individual",trainInput);assert.equal(r.status,"proposal");assert.ok(r.action.assignments.length<=r.summary.capacity);
});
checkCareer("high load requests recovery",()=>{
 const r=proposeCoachCareerStep(ca,trainCtx,"program",{training:{...trainInput.training,conditions:conditions.map(c=>({...c,load:85}))}});
 assert.equal(r.action.programId,"recovery_prevention");
});
checkCareer("missing physical status blocks training",()=>{
 const r=proposeCoachCareerStep(ca,trainCtx,"program",{training:{...trainInput.training,conditions:conditions.slice(1)}});
 assert.equal(r.status,"manual-review");assert.equal(r.action,null);
});
checkCareer("phase gates reject training on matchday",()=>assert.equal(proposeCoachCareerStep(ca,ctx,"program",trainInput),null));
console.log("Coach DNA opponent and career: "+n+"/"+n);

// 3.6a: scoped previous-match evidence can only break otherwise safe ties.
const feedbackStart=n;
const league={status:"active",seasonNumber:1,currentRound:4,managerClubId:"club-1",tier:{id:"tier-1"},completedMatchIds:["prior-1"]};
const report={id:"report-1",leagueContext:{fixtureId:"prior-1",round:3},playedInClubWeek:3,
 clubMailSeasonKey:"save-1:club-1:tier-1:1",exposedWeaknessMetric:"pressScore",exposedWeaknessValue:42};
const feedbackInput={report,league,saveId:"save-1",season:1,week:4,fixtureId:"fixture-1"};
const fb=previousCoachTacticalFeedback(feedbackInput);
check("verified prior report accepted",()=>assert.equal(fb.metric,"pressScore"));
for(const [label,patch] of [["wrong save",{saveId:"other"}],["wrong season",{season:2}],["wrong week",{week:5}],
 ["same fixture",{fixtureId:"prior-1"}],["unregistered report",{league:{...league,completedMatchIds:[]}}],
 ["old round",{report:{...report,leagueContext:{...report.leagueContext,round:2}}}],
 ["invalid metric",{report:{...report,exposedWeaknessMetric:"unknown"}}],
 ["missing value",{report:{...report,exposedWeaknessValue:null}}],["abandoned",{report:{...report,abandonment:true}}]]){
 check("feedback ignores "+label,()=>assert.equal(previousCoachTacticalFeedback({...feedbackInput,...patch}),null));
}
for(const id of [K,E]){
 for(const metric of ["balanceScore","widthScore","depthScore","buildUpScore","pressScore","restDefenseScore"]){
  const feedback={...fb,metric};
  check(id+" previous "+metric+" preserves opponent edge and fit",()=>{
   const original=plan(id).proposal,p=plan(id,{previousMatch:feedback}).proposal;
   assert.ok(p.tacticalFeedback);assert.equal(p.plan.matchup.edge,original.plan.matchup.edge);
   assert.equal(p.transitionWarning,original.transitionWarning);assert.ok(p.bestTeamScore-p.plan.teamScore<=4);
   assert.ok(p.tacticalFeedback.selectedMetric>=p.tacticalFeedback.baselineMetric);
   assert.equal(p.tacticalFeedback.selectedMetric,p.plan.metrics[metric]);
   assert.deepEqual(p.plan.matchup,prepareOpponentAdvice({fixture,plan:tactics.find(t=>t.id===p.plan.planId)}).assess(evaluate(tactics.find(t=>t.id===p.plan.planId))));
  });
 }
 check(id+" stale feedback leaves selection unchanged",()=>{const p=plan(id,{previousMatch:{...fb,week:2}}).proposal;assert.equal(p.tacticalFeedback,null);assert.equal(p.plan.planId,plan(id).proposal.plan.planId)});
 check(id+" tactical feedback cannot override manual plan lock",()=>assert.equal(plan(id,{previousMatch:fb,lockedPlanId:currentPlanId}).proposal.plan.planId,currentPlanId));
 check(id+" tactical feedback cannot bypass intensity cap",()=>assert.ok(plan(id,{previousMatch:fb,maxIntensity:30}).proposal.plan.intensity<=30));
 check(id+" transition risk remains primary",()=>{
   const f=vs({transitionThreat:90}),p=plan(id,{fixture:f,previousMatch:fb}).proposal,baseline=plan(id,{fixture:f}).proposal;
   assert.equal(p.transitionWarning,baseline.transitionWarning);assert.equal(p.plan.matchup.edge,baseline.plan.matchup.edge);
 });
}
console.log("Coach AI tactical feedback: "+(n-feedbackStart)+"/"+(n-feedbackStart));
