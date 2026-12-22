import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {calculateTeamFit} from "../src/football-team-fit-engine.js";
import {createCondition, liveLoadAdvice, returnToPlayAdvice, applyWeeklyRecovery, applyIndividualTrainingEffects} from "../src/football-player-condition.js";
import {createMatchdaySession, advanceMatchClockBlock, resolveMatchdayDecision, applyMatchdaySubstitution, applyMatchPlanChange, finalizeMatchdaySession} from "../src/football-matchday-engine.js";
import {planCoachLiveMatch,validateCoachLiveProposal} from "../src/football-coach-dna-live-prototype.js";
const read=name=>JSON.parse(readFileSync(new URL("../"+name,import.meta.url),"utf8"));
const formation=read("data/football_formations.json").formations.find(f=>f.id==="4-3-3");
const roles=read("data/football_roles.json").roles,tactics=read("data/football_tactics.json").tactics;
const research=read("docs/research/coach-dna-pilots-v1.json");
const clubProfiles=read("data/football_league_club_profiles.json").profiles;
const preferred={GK:"sweeperkeeper",LB:"support_fullback",RB:"support_fullback",CB:"ball_playing_centre_back",DM:"balancing_six",CM:"box_to_box",LW:"wide_dribbler",RW:"inverted_winger",ST:"channel_runner"};
const player=(id,position)=>({id,name:id,naturalPositions:[position],usablePositions:[],poorFits:[],preferredRoles:[],needs:[],likesTactics:[],dislikesTactics:[],archetypes:[],strengths:[],classHeight:85,attributes:{values:{},provenance:{}}});
const players=formation.slots.map(s=>player("p-"+s.slotId,s.position));
const benchPlayers=[player("reserve-cm","CM"),player("reserve-st","ST"),player("reserve-cb","CB"),player("reserve-lw","LW")];
players.push(...benchPlayers);
const lineup=Object.fromEntries(formation.slots.map(s=>[s.slotId,{playerId:"p-"+s.slotId,roleId:preferred[s.position]}]));
const conditions=players.map(p=>({...createCondition(p.id,p.name),load:10}));
const tactic=tactics.find(t=>t.id==="wide_fast_433");
const fit=(t,xi=lineup)=>calculateTeamFit({lineup:xi,formation,tactic:t,players,roles});
const opponent={...clubProfiles.find(o=>o.clubId==="rosenborg"),id:"rosenborg",name:"Rosenborg",fixtureId:"fixture-1",homeAway:"home",isClubProfile:true};
const create=()=>({...createMatchdaySession({teamFit:fit(tactic),formation,tactic,opponent,benchPlayers,roles,coachContext:{coachUnderstanding:80,formationFamiliarity:80,roleFitClarity:80}}),matchClockVersion:2,fineClockSpecialistsVersion:1,phase:"event_1"});
let seed=42;
const rng=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
const withRng=fn=>{const orig=Math.random;Math.random=rng;try{return fn()}finally{Math.random=orig}};
const advance=s=>{const next=withRng(()=>advanceMatchClockBlock(s));assert.notEqual(next,s,"canonical block must advance");return {...next,liveMinute:next.timeline.at(-1).range.to}};
const input=(s,patch={})=>({saveId:"career-1",fixtureId:"fixture-1",revision:3,session:s,sessionId:s.id,paused:true,tactics,
 allowedPlanIds:tactics.map(t=>t.id),allowedOptionIds:s.events[Number(s.phase.at(-1))-1]?.options.map(o=>o.id)??[],lockedPlayerIds:[],allowedSubstituteIds:benchPlayers.map(p=>p.id),conditions,loadIntensity:1,maxIntensity:100,players,roles,
 evaluatePlan:t=>fit(t,Object.fromEntries(s.lineupSnapshot.map(r=>[r.slotId,{playerId:r.playerId,roleId:r.roleId}]))),...patch});
const K="knutsen-glimt",E="eggen-rbk-1990s";
const run=(id,s,patch={})=>planCoachLiveMatch(id,input(s,patch));
let n=0;const check=(name,fn)=>{fn();n++;console.log("OK "+name)};
const kick=create();assert.equal(kick.events.length,3);
const s20=advance(kick);const a=run(K,s20),b=run(E,s20);
console.log("20 min",JSON.stringify({score:s20.score,event:s20.events[0].id,k:a.proposal?.kind+":"+(a.proposal?.optionId??a.proposal?.planId),e:b.proposal?.kind+":"+(b.proposal?.optionId??b.proposal?.planId),options:a.alternatives?.events.map(x=>[x.optionId,x.assessment.tone]),plans:a.alternatives?.plans.map(x=>[x.planId,x.assessment.improvement])}));
check("real first block 4 periods and 20 minutes",()=>{assert.equal(s20.timeline.length,4);assert.equal(s20.liveMinute,20);assert.equal(a.status,"proposal");assert.equal(b.status,"proposal")});
for(const [id,r] of [[K,a],[E,b]]) {
 check(id+" canonical event effects",()=>{for(const x of r.alternatives.events){const event=s20.events[0],option=event.options.find(o=>o.id===x.optionId);assert.deepEqual(x.assessment,resolveMatchdayDecision({event,option,tacticalProfile:s20.teamFitSnapshot.tacticalProfile,matchEngineEffects:s20.matchEngineEffects,coachSnapshot:s20.coachSnapshot,trainingFocus:s20.trainingFocus}))}});
 check(id+" source claim IDs",()=>{const ids=research.profiles.find(p=>p.researchId===id).principles.map(p=>p.id);assert.ok(r.report.claimIds.every(c=>ids.includes(c)))});
 check(id+" exact revealed score",()=>{assert.deepEqual(r.report.score,s20.score);assert.equal(r.report.minute,20);assert.equal(r.execution,false)});
}
check("unrevealed result inaccessible",()=>{const hidden={...s20,liveMinute:19};assert.equal(run(K,hidden).status,"await-reveal");assert.equal(run(K,hidden).report,undefined)});
check("no choices before kickoff",()=>assert.equal(run(K,kick).status,"await-reveal"));
check("play state blocks analysis",()=>assert.equal(run(K,s20,{paused:false}).status,"manual-review"));
check("other fixture rejected",()=>assert.equal(run(K,s20,{fixtureId:"other"}).status,"manual-review"));
check("other match session rejected",()=>assert.equal(run(K,s20,{sessionId:"other"}).status,"manual-review"));
check("legacy clock not silently converted",()=>assert.equal(run(K,{...s20,matchClockVersion:1}).status,"manual-review"));
check("pending injury blocks specialist action",()=>assert.equal(run(K,{...s20,pendingMatchInjury:{playerId:"p-lcm"}}).status,"manual-review"));
check("spoofed score rejected",()=>assert.equal(run(K,{...s20,score:{for:6,against:0}}).status,"insufficient-evidence"));
check("broken schedule rejected",()=>assert.equal(run(K,{...s20,timeline:s20.timeline.slice(1)}).status,"await-reveal"));
check("already answered event rejected",()=>assert.equal(run(K,{...s20,decisions:[{}]}).status,"await-reveal"));
check("event allowlist respected",()=>{const option=a.alternatives.events[0].optionId;const r=run(K,s20,{allowedOptionIds:[option],lockPlan:true});assert.equal(r.proposal.optionId,option)});
check("unlisted option rejected",()=>assert.equal(run(K,s20,{allowedOptionIds:["made-up"]}).status,"insufficient-evidence"));
check("explicit plan lock",()=>assert.equal(run(K,s20,{lockPlan:true}).alternatives.plans.length,0));
check("missing load status rejected",()=>assert.equal(run(K,s20,{conditions:conditions.slice(1)}).status,"manual-review"));
check("invalid intensity rejected",()=>assert.equal(run(K,s20,{loadIntensity:2}).status,"insufficient-evidence"));
check("canonical load advice preserved",()=>assert.deepEqual(a.load,liveLoadAdvice(conditions,{lineup:s20.lineupSnapshot,minute:20,intensity:1})));
const tired=conditions.map(c=>c.playerId==="p-lcm"?{...c,load:94}:c);
const injuryReturn=conditions.map(c=>c.playerId==="p-lcm"?{...c,returnWeeks:2,load:70}:c);
for(const [name,cs] of [["heavy-load",tired],["return",injuryReturn]]) {
 const r=run(K,s20,{conditions:cs});
 check(name+" urgent legal replacement",()=>{assert.equal(r.status,"proposal");assert.equal(r.proposal.kind,"substitution");assert.equal(r.proposal.outPlayerId,"p-lcm");assert.equal(r.proposal.inPlayerId,"reserve-cm");assert.equal(r.proposal.urgent,true)});
 check(name+" canonical substitution preserves history",()=>{const p=r.proposal;const next=applyMatchdaySubstitution(s20,{outPlayerId:p.outPlayerId,inPlayerId:p.inPlayerId,minute:20,gameState:r.report.gameState});assert.deepEqual(next.timeline,s20.timeline);assert.deepEqual(next.substitutions.at(-1).effects,p.assessment.effects);assert.equal(next.lineupSnapshot.find(x=>x.slotId==="lcm").playerId,"reserve-cm")});
 check(name+" locked outgoing player requires review",()=>assert.equal(run(K,s20,{conditions:cs,lockedPlayerIds:["p-lcm"]}).status,"manual-review"));
 check(name+" unsuitable or injured bench not selected",()=>assert.equal(run(K,s20,{conditions:cs.map(c=>c.playerId==="reserve-cm"?{...c,injury:{weeksOut:2}}:c),allowedSubstituteIds:["reserve-cm"]}).status,"manual-review"));
}
// Canonical event choices are applied by the fixture adapter, not this adviser.
// The engine owns the result of each ensuing block; no score is sampled by AI.
function answer(s,id){const r=run(id,s,{lockPlan:true,allowedSubstituteIds:[]});const x=r.alternatives.events[0];assert.ok(x);return {...s,decisions:[...s.decisions,{eventId:x.eventId,optionId:x.optionId,...x.assessment}],phase:"event_"+(s.decisions.length+2)}}
const s45=advance(answer(s20,K)),s70=advance(answer(s45,E));
check("second real block reaches halftime",()=>{assert.equal(s45.timeline.length,9);assert.equal(s45.liveMinute,45);assert.equal(run(E,s45).status,"proposal")});
check("third real block reaches 70 minutes",()=>{assert.equal(s70.timeline.length,14);assert.equal(s70.liveMinute,70);assert.equal(run(K,s70).status,"proposal")});
const replied=answer(s70,K);
const full=advance({...replied,phase:"event_3"});
check("full match 18 periods and 3 decisions",()=>{assert.equal(full.timeline.length,18);assert.equal(full.liveMinute,90);assert.equal(full.decisions.length,3);assert.notEqual(run(E,full).status,"proposal")});
check("same save deterministic and source session unchanged",()=>{const before=JSON.stringify(s20);assert.deepEqual(a,run(K,s20));assert.equal(before,JSON.stringify(s20))});
check("revision and save context retained",()=>{const r=run(K,s20,{saveId:"other",revision:4});assert.equal(r.saveId,"other");assert.equal(r.revision,4);assert.equal(a.saveId,"career-1")});
// Scored game-state scenarios from the same revealed engine-created pause;
// replace both displayed score and last period display only for policy tests.
const state=(s,forGoals,againstGoals)=>({...s,score:{for:forGoals,against:againstGoals},timeline:s.timeline.map((r,i)=>i===s.timeline.length-1?{...r,scoreAfter:{for:forGoals,against:againstGoals}}:r)});
const behind=state(s45,0,1),leading=state(s45,1,0);
check("scoreline drives actual game state",()=>{assert.equal(run(K,behind).report.gameState,"behind");assert.equal(run(E,leading).report.gameState,"leading")});
for(const [label,s] of [["behind",behind],["leading",leading],["level",state(s45,0,0)]]){
 for(const id of [K,E]){
  const r=run(id,s);console.log(label,id,JSON.stringify({main:r.proposal?.kind,option:r.alternatives?.events[0]?.optionId,plans:r.alternatives?.plans.map(x=>[x.planId,x.assessment.improvement])}));
  check(label+" "+id+" all plan proposals canonical",()=>{for(const c of r.alternatives.plans){const to=tactics.find(t=>t.id===c.planId),from=tactics.find(t=>t.id===s.selectedTacticId),opts=input(s);const next=applyMatchPlanChange(s,to,{currentPlanData:from,currentTeamFit:opts.evaluatePlan(from),nextTeamFit:opts.evaluatePlan(to),players,roles});assert.deepEqual(c.assessment,next.planChanges.at(-1));assert.deepEqual(s.timeline,next.timeline);assert.ok(c.assessment.improvement>0.15)}});
 }
}
check("leading triggers real plan opportunity",()=>assert.ok(run(K,leading).alternatives.plans.length>0));
check("intensity ceiling respected",()=>assert.ok(run(K,leading,{maxIntensity:30}).alternatives.plans.every(c=>tactics.find(t=>t.id===c.planId).intensity<=30)));
check("duplicate switch at same pause blocked",()=>{const p=run(K,leading).alternatives.plans[0];const next={...leading,planChanges:[{...p.assessment,atSegment:leading.timeline.length}]};assert.equal(run(K,next).alternatives.plans.length,0)});
check("canonical autonomous controller not competed with",()=>assert.equal(run(K,leading,{session:{...leading,autonomousPlanScenario:{basis:"pilot"}}}).alternatives.plans.length,0));
check("distinct specialist decisions at same level-score pause",()=>{
  const equal=state(s45,0,0), k=run(K,equal), e=run(E,equal);
  assert.notEqual(k.alternatives.events[0].optionId,e.alternatives.events[0].optionId)
});
check("fresh plan validates without executing",()=>{const r=validateCoachLiveProposal(K,input(s20),a);assert.equal(r.status,"validated");assert.equal(r.execution,false);assert.equal(r.command.kind,a.proposal.kind)});
check("stale revisions rejected",()=>assert.equal(validateCoachLiveProposal(K,input(s20,{revision:4}),a).status,"stale-or-blocked"));
check("unpaused revalidation rejected",()=>assert.equal(validateCoachLiveProposal(K,input(s20,{paused:false}),a).status,"stale-or-blocked"));
check("other save cannot apply",()=>assert.equal(validateCoachLiveProposal(K,input(s20,{saveId:"other"}),a).status,"stale-or-blocked"));
check("tampered proposal cannot apply",()=>assert.equal(validateCoachLiveProposal(K,input(s20),{...a,proposal:{...a.proposal,planId:"fake"}}).status,"stale-or-blocked"));
check("new manual plan lock supersedes proposal",()=>assert.equal(validateCoachLiveProposal(K,input(s20,{lockPlan:true}),a).status,"stale-or-blocked"));
check("two observed comparable buildup turnovers are reported",()=>{
  const s={...s20,timeline:s20.timeline.map((r,i)=>i>=s20.timeline.length-2?{...r,tacticalPhase:{situation:"high_press_vs_build_up",planId:s20.selectedTacticId,status:"turnover"}}:r)};
  assert.equal(run(K,s).report.observedRepeatedBuildUpLoss,true);
  assert.equal(run(K,s20).report.observedRepeatedBuildUpLoss,false);
});
check("different plan observation never treated as same repeated failure",()=>{
  const s={...s20,timeline:s20.timeline.map((r,i)=>i>=s20.timeline.length-2?{...r,tacticalPhase:{situation:"high_press_vs_build_up",planId:"other",status:"turnover"}}:r)};
  assert.equal(run(K,s).report.observedRepeatedBuildUpLoss,false);
});
// End-to-end headless adapter exercise: canonical effects are applied only
// after each validated command. This deliberately does not write a career.
function playSpecialist(id,fixtureId="fixture-1") {
  seed=42;const initial=create();
  let s=advance({...initial,opponent:{...initial.opponent,fixtureId}}),rev=0;const actions=[];
  for(let pause=0;pause<3;pause++){
    let answered=false;
    for(let steps=0;steps<4;steps++){
      const request=input(s,{revision:rev,fixtureId});
      const r=planCoachLiveMatch(id,request),validation=validateCoachLiveProposal(id,request,r);
      assert.equal(validation.status,"validated",id+" "+r.reason);
      const c=validation.command;const previous=s.timeline;
      if(c.kind==="plan"){
        const from=tactics.find(t=>t.id===s.selectedTacticId),to=tactics.find(t=>t.id===c.planId);
        s=applyMatchPlanChange(s,to,{currentPlanData:from,currentTeamFit:request.evaluatePlan(from),nextTeamFit:request.evaluatePlan(to),players,roles});
        assert.equal(s.selectedTacticId,c.planId);
      }else if(c.kind==="substitution"){
        s=applyMatchdaySubstitution(s,{...c,minute:s.liveMinute,gameState:r.report.gameState});
        assert.equal(s.substitutions.at(-1).inPlayerId,c.inPlayerId);
      }else{
        const event=s.events[pause],option=event.options.find(o=>o.id===c.optionId);
        const decision=resolveMatchdayDecision({event,option,tacticalProfile:s.teamFitSnapshot.tacticalProfile,matchEngineEffects:s.matchEngineEffects,coachSnapshot:s.coachSnapshot,trainingFocus:s.trainingFocus});
        s={...s,decisions:[...s.decisions,{eventId:event.id,eventTitle:event.title,optionId:option.id,optionLabel:option.label,...decision}],phase:"event_"+Math.min(pause+2,3)};
        answered=true;
      }
      assert.deepEqual(s.timeline,previous);actions.push({minute:s.liveMinute,...c});rev++;
      if(answered)break;
    }
    assert.ok(answered,"one event answered per pause");
    s=advance(s);
  }
  const result=finalizeMatchdaySession(s);assert.ok(result,"canonical full-time report");
  return {session:s,result,actions};
}
for(const id of [K,E]){
  const played=playSpecialist(id);console.log("Full specialist match",id,JSON.stringify({score:played.session.score,actions:played.actions}));
  check(id+" real complete match via validated actions",()=>{assert.equal(played.session.timeline.length,18);assert.equal(played.session.liveMinute,90);assert.equal(played.session.decisions.length,3);assert.equal(played.actions.filter(x=>x.kind==="event").length,3);assert.ok(played.actions.some(x=>x.kind==="plan"));assert.ok(played.session.substitutions.length<=3)});
}
console.log("Coach DNA live prototype: "+n+"/"+n);

// 3.0a app adapter: a real fixture uses matchId rather than fixtureId.
import {coachPilotEligible,coachSessionSelection,coachLiveInput,coachLiveProposal,coachCommand,recordCoachAction} from '../src/football-coach-dna-app-adapter.js';
import {validateFineClockSave} from '../src/football-match-clock-save.js';
const matchIdOnly=s=>{const {fixtureId,...o}=s.opponent;return {...s,opponent:{...o,matchId:fixtureId}};};
const pre=matchIdOnly({...kick,phase:'pre_match',liveMinute:0});
const selected=coachSessionSelection(pre,K);
const live=coachSessionSelection(matchIdOnly(s20),K);
const adapterRequest=(session,extra={})=>coachLiveInput({session,saveId:'career-1',fixtureId:'fixture-1',paused:true,tactics,conditions,players,roles,loadIntensity:1,evaluatePlan:input(session).evaluatePlan,...extra});
check('eligible real matchId pre-match',()=>assert.ok(coachPilotEligible(pre,tactics)));
check('selecting trainer does not alter XI or tactic',()=>{assert.equal(selected.coachAIProfile,K);assert.deepEqual(selected.lineupSnapshot,pre.lineupSnapshot);assert.equal(selected.selectedTacticId,pre.selectedTacticId)});
check('valid real fine-clock pause',()=>assert.ok(validateFineClockSave(live)));
check('real app fixture accepts matchId',()=>assert.equal(coachLiveProposal(adapterRequest(live)).status,'proposal'));
check('different fixture rejects',()=>assert.equal(adapterRequest(live,{fixtureId:'another'}),null));
check('unpaused rejects',()=>assert.equal(adapterRequest(live,{paused:false}),null));
check('manual takeover rejects',()=>assert.equal(adapterRequest(coachSessionSelection(live,'manual')),null));
check('unknown coach cannot change selection',()=>assert.equal(coachSessionSelection(live,'unknown'),live));
check('conflicting fixture identity rejects',()=>assert.equal(adapterRequest({...live,opponent:{...live.opponent,fixtureId:'bad'}}),null));
check('unrevealed block cannot generate action',()=>assert.notEqual(coachLiveProposal(adapterRequest({...live,liveMinute:15}))?.status,'proposal'));
const request=adapterRequest(live), proposal=coachLiveProposal(request);
check('fresh action verifies',()=>assert.equal(coachCommand(request,proposal).kind,proposal.proposal.kind));
check('changed revision blocks action',()=>assert.equal(coachCommand(adapterRequest({...live,coachAIRevision:2}),proposal),null));
check('changed profile blocks action',()=>assert.equal(coachCommand(adapterRequest(coachSessionSelection(live,E)),proposal),null));
check('accepted action retained without altering engine history',()=>{const next=recordCoachAction(live,proposal,'tested action');assert.equal(next.coachAIHistory.length,1);assert.equal(next.coachAIRevision,2);assert.deepEqual(next.timeline,live.timeline);assert.deepEqual(next.score,live.score);assert.equal(recordCoachAction(next,proposal,'tested action'),next);assert.equal(coachCommand(adapterRequest(next),proposal),null)});
check('cross-session report rejected',()=>{const other={...live,id:'other'};assert.equal(recordCoachAction(other,proposal,'wrong'),other)});
console.log('Coach AI app adapter: '+n+'/'+n);

// 3.2: only a registered, current-round report may transfer delegation.
import {coachSeasonReviewEligible,coachSeasonNextFixture} from '../src/football-coach-dna-career.js';
const delegated={continuous:true,saveId:'career-1',profile:K,season:1,round:2,week:4,fixtureId:'r2'};
const registered={mode:'league',saveId:'career-1',career:{saveId:'career-1',profileId:K},season:{status:'active',seasonNumber:1,currentRound:3,completedMatchIds:['r1','r2']},clubWeek:{phase:'review',week:4},report:{id:'report-2',leagueContext:{fixtureId:'r2',round:2},playedInClubWeek:4},session:null};
const nextRound={saveId:'career-1',profile:K,season:1,round:3,week:5,fixtureId:'r3'};
const advancedWeek={...registered,clubWeek:{phase:'analysis',week:5}};
check('season review: canonical report and completed round',()=>assert.ok(coachSeasonReviewEligible(delegated,registered)));
check('season handoff: next unplayed fixture and exactly one week',()=>assert.ok(coachSeasonNextFixture(delegated,nextRound,advancedWeek)));
for(const [name,bad] of [
  ['manual single fixture',{continuous:false}],['wrong save',{saveId:'other'}],['wrong profile',{profile:E}],['previous season',{season:2}],['wrong round',{round:3}],['wrong week',{week:3}]
])check('season review rejects '+name,()=>assert.equal(coachSeasonReviewEligible({...delegated,...bad},registered),false));
for(const [name,bad] of [
  ['unregistered result',{season:{...registered.season,completedMatchIds:['r1']}}],
  ['wrong report',{report:{...registered.report,leagueContext:{fixtureId:'r1',round:2}}}],
  ['abandoned match',{report:{...registered.report,abandonment:true}}],
  ['season ended',{season:{...registered.season,status:'completed'}}],
  ['playoff',{playoff:{status:'active'}}],['wrong mode',{mode:'scenario'}],['active session',{session:{id:'s'}}],
  ['not review',{clubWeek:{phase:'matchday',week:4}}]
])check('season review rejects '+name,()=>assert.equal(coachSeasonReviewEligible(delegated,{...registered,...bad}),false));
for(const [name,bad] of [['same fixture',{fixtureId:'r2'}],['skipped round',{round:4}],['skipped week',{week:6}],['wrong profile',{profile:E}],['new season',{season:2}]])
  check('season next rejects '+name,()=>assert.equal(coachSeasonNextFixture(delegated,{...nextRound,...bad},advancedWeek),false));
check('season next rejects duplicate registration',()=>assert.equal(coachSeasonNextFixture(delegated,nextRound,{...advancedWeek,season:{...advancedWeek.season,completedMatchIds:['r1','r2','r3']}}),false));
check('season next rejects unchanged club week',()=>assert.equal(coachSeasonNextFixture(delegated,nextRound,registered),false));
console.log('Coach AI season handoff: '+n+'/'+n);

// 3.2.1: multi-round exercise using the canonical match and league engines.
// Fixed healthy synthetic squad and known tactical matchup, not a real club career.
import {createLeagueSeason,completeLeagueRound,getNextLeagueOpponent,createLeagueTable} from '../src/football-league-season.js';
import {createInitialClubWeekStateFromBrowser,advanceClubWeekPhaseFromBrowser} from '../src/app-manager-engine-bridge.js';
const syntheticClubs=Array.from({length:16},(_,i)=>({id:"coach-test-"+i,name:"Testklubb "+i,strength:80+i}));
const tier={id:"coach-test",name:"Testserie",level:1,groupSize:16,clubCount:16};
for(const profile of [K,E]){
  let league=createLeagueSeason({managerClub:syntheticClubs[0],opponents:syntheticClubs.slice(1),tier,seed:profile,seasonNumber:1});
  let week=await createInitialClubWeekStateFromBrowser({week:1,phase:"analysis"});
  const seen=new Set(),playedReports=[];
  const career={saveId:"career-1",profileId:profile};
  for(let round=1;round<=30;round++){
    const nextOpponent=getNextLeagueOpponent(league);
    assert.equal(nextOpponent.round,round);
    assert.ok(!seen.has(nextOpponent.matchId),"fixture not played twice");
    for(const phase of ["analysis","inbox","training","match_prep"]){
      assert.equal(week.phase,phase);
      week=await advanceClubWeekPhaseFromBrowser(week);
    }
    assert.equal(week.phase,"matchday");
    const run={continuous:true,saveId:"career-1",profile,season:1,round,week:week.week,fixtureId:nextOpponent.matchId};
    const played=playSpecialist(profile,nextOpponent.matchId);
    const report={...played.result,leagueContext:{fixtureId:run.fixtureId,round},playedInClubWeek:week.week};
    check(profile+" round "+round+" canonical full time",()=>{assert.equal(played.session.liveMinute,90);assert.equal(played.session.timeline.length,18);assert.equal(played.session.decisions.length,3)});
    const before=league;
    if(playedReports.length)check(profile+" round "+round+" rejects previous report before registration",()=>assert.equal(completeLeagueRound(before,playedReports.at(-1)),before));
    check(profile+" round "+round+" rejects wrong round metadata",()=>assert.equal(completeLeagueRound(before,{...report,leagueContext:{...report.leagueContext,round:round+1}}),before));
    check(profile+" round "+round+" rejects wrong round without fixture ID",()=>assert.equal(completeLeagueRound(before,{...report,leagueContext:{round:round+1}}),before));
    check(profile+" round "+round+" rejects wrong fixture without round",()=>assert.equal(completeLeagueRound(before,{...report,leagueContext:{fixtureId:run.fixtureId+"-stale"}}),before));
    if(round===1){
      const expected=completeLeagueRound(before,report);
      check(profile+" valid round-only metadata accepted",()=>assert.deepEqual(completeLeagueRound(before,{...report,leagueContext:{round}}),expected));
      check(profile+" valid fixture-only metadata accepted",()=>assert.deepEqual(completeLeagueRound(before,{...report,leagueContext:{fixtureId:run.fixtureId}}),expected));
      const {leagueContext,...legacyReport}=report;
      check(profile+" legacy report without metadata remains supported",()=>assert.deepEqual(completeLeagueRound(before,legacyReport),expected));
    }
    league=completeLeagueRound(league,report);
    seen.add(run.fixtureId);playedReports.push(report);
    week=await advanceClubWeekPhaseFromBrowser(week);
    const snapshot={mode:"league",saveId:"career-1",career,season:league,clubWeek:week,report,session:null};
    check(profile+" round "+round+" registered once",()=>{assert.notEqual(league,before);assert.equal(createLeagueTable(league).find(r=>r.isManager).played,round);assert.equal(league.completedMatchIds.length,new Set(league.completedMatchIds).size);assert.equal(completeLeagueRound(league,report),league)});
    if(round===30){
      check(profile+" season stops at full time",()=>{assert.equal(league.status,"completed");assert.equal(coachSeasonReviewEligible(run,snapshot),false);assert.equal(getNextLeagueOpponent(league),null)});
    }else{
      check(profile+" round "+round+" review permits progression",()=>assert.equal(coachSeasonReviewEligible(run,snapshot),true));
      week=await advanceClubWeekPhaseFromBrowser(week);
      const next={...run,round:round+1,week:week.week,fixtureId:getNextLeagueOpponent(league).matchId};
      check(profile+" round "+round+" exact next fixture and week",()=>assert.equal(coachSeasonNextFixture(run,next,{...snapshot,clubWeek:week}),true));
    }
  }
  check(profile+" thirty distinct manager fixtures",()=>assert.equal(seen.size,30));
}
console.log("Coach AI 30-round canonical season simulation: "+n+"/"+n);

// 3.5a: returning players may not cross their canonical dose before the
// next available manager pause. Conditions are controlled game fixtures.
const returnStart=n;
for(const profile of [K,E]){
  const limited=conditions.map(c=>c.playerId==="p-lcm"?{...c,load:10,returnWeeks:2}:c);
  const progressive=conditions.map(c=>c.playerId==="p-lcm"?{...c,load:10,returnWeeks:1}:c);
  check(profile+" limited return has 30-minute canonical ceiling",()=>assert.equal(returnToPlayAdvice(limited.find(c=>c.playerId==="p-lcm")).recommendedMinutes,30));
  check(profile+" at minute 20 proactively removes player before minute 45",()=>{
    const r=run(profile,s20,{conditions:limited,lockPlan:true});
    assert.equal(r.status,"proposal");assert.equal(r.proposal.kind,"substitution");assert.equal(r.proposal.outPlayerId,"p-lcm");assert.equal(r.proposal.urgent,true);
    assert.equal(r.proposal.loadWarning.returnAdvice.remainingMinutes,10);
  });
  check(profile+" at minute 45 proactively removes 60-minute return before minute 70",()=>{
    const r=run(profile,s45,{conditions:progressive,lockPlan:true});
    assert.equal(r.status,"proposal");assert.equal(r.proposal.kind,"substitution");assert.equal(r.proposal.outPlayerId,"p-lcm");assert.equal(r.proposal.urgent,true);
  });
  check(profile+" earlier pause may continue within return limit",()=>{
    const r=run(profile,s20,{conditions:progressive,lockPlan:true});
    assert.equal(r.status,"proposal");assert.ok(!r.alternatives.substitutions.some(x=>x.outPlayerId==="p-lcm"&&x.urgent));
  });
  check(profile+" no legal replacement stops delegation",()=>assert.equal(run(profile,s20,{conditions:limited,allowedSubstituteIds:[]}).status,"manual-review"));
  check(profile+" manual lock stops unsafe progression",()=>assert.equal(run(profile,s20,{conditions:limited,lockedPlayerIds:["p-lcm"]}).status,"manual-review"));
  check(profile+" two urgent return players require manual review",()=>{
    const both=limited.map(c=>c.playerId==="p-rcm"?{...c,load:10,returnWeeks:2}:c);
    assert.equal(run(profile,s20,{conditions:both}).status,"manual-review");
  });
  check(profile+" incoming returning reserve cannot play beyond allowed dose",()=>{
    const cs=limited.map(c=>c.playerId==="reserve-cm"?{...c,returnWeeks:1}:c);
    assert.equal(run(profile,s20,{conditions:cs,allowedSubstituteIds:["reserve-cm"]}).status,"manual-review");
  });
  check(profile+" late substitute can fit a limited 30-minute dose",()=>{
    const cs=conditions.map(c=>c.playerId==="p-lcm"?{...c,load:94}:c.playerId==="reserve-cm"?{...c,returnWeeks:2,load:10}:c);
    const r=run(profile,s70,{conditions:cs,allowedSubstituteIds:["reserve-cm"],lockPlan:true});
    assert.equal(r.status,"proposal");assert.equal(r.proposal.kind,"substitution");assert.equal(r.proposal.inPlayerId,"reserve-cm");
    assert.ok(90-s70.liveMinute<=returnToPlayAdvice(cs.find(c=>c.playerId==="reserve-cm")).recommendedMinutes);
  });
  check(profile+" changed return guidance invalidates previous proposal",()=>{
    const r=run(profile,s20,{conditions:limited,lockPlan:true});
    assert.equal(validateCoachLiveProposal(profile,input(s20,{conditions:progressive,lockPlan:true}),r).status,"stale-or-blocked");
  });
  check(profile+" canonical rehab and weekly return stages",()=>{
    const injured=[{...createCondition("return-test"),injury:{weeksOut:2,kind:"overload"}}];
    const recovered=applyIndividualTrainingEffects(applyWeeklyRecovery(injured),{rehabWeeks:{"return-test":1}});
    assert.equal(injured[0].injury.weeksOut,2);
    assert.equal(recovered[0].injury,null);assert.equal(returnToPlayAdvice(recovered[0]).recommendedMinutes,30);
    const next=applyWeeklyRecovery(recovered);assert.equal(returnToPlayAdvice(next[0]).recommendedMinutes,60);
    assert.equal(returnToPlayAdvice(applyWeeklyRecovery(next)[0]).recommendedMinutes,90);
  });
}
console.log("Coach AI return-to-play safety: "+(n-returnStart)+"/"+(n-returnStart));
