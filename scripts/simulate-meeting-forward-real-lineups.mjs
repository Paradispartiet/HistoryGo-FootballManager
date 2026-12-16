// Controlled phase trials with actual catalogue players from legal club pools.
// These are constructed XIs, not historical match lineups or empirical frequencies.
import { planChoiceEvent, recordChoice, choiceDecision, reviewLeaguePlans, describePlanEvidence, completeChoiceMatch } from "../src/football-manager-choice-register.js";
import { validateFineClockSave } from "../src/football-match-clock-save.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateTeamFit } from "../dist/index.js";
import { adaptHgFormations } from "../src/hg-football-formation-adapter.js";
import { normalizeAttributeCatalogue, derivePlayerAttributeIndex } from "../src/football-player-attributes.js";
import { resolveClubSquadAccess, listPlayableClubPoolPlayers } from "../src/football-club-squad.js";
import { applyMatchPlanChange, createMatchdaySession, advanceMatchClock, advanceMatchClockBlock, createLeaguePressEscapePolicy, resolveMatchdayDecision, applyOpponentAdaptation, logMatchMoment, finalizeMatchdaySession, currentMatchMinute } from "../src/football-matchday-engine.js";
import { resolveHighPressBuildUp } from "../src/football-matchday-high-press-v6.js";

const read = name => JSON.parse(readFileSync(new URL("../data/"+name+".json", import.meta.url), "utf8"));
const players = read("football_players").players;
const clubs = read("football_clubs").clubs;
const roles = read("football_roles").roles;
const formations = read("football_formations").formations.filter(f => ["4-3-3","4-4-2"].includes(f.id));
const plans = read("football_tactics").tactics.filter(t => ["patient_build_up","direct_second_balls"].includes(t.id));
const profiles = read("football_league_club_profiles").profiles;
const national = new Set((read("football_unlocks").placeUnlocks || [])
  .filter(p => String(p.placeRole || "").includes("national")).map(p => p.placeId));
const candidateIds = new Set(players.filter(p => !(p.sourcePlaceIds || []).some(id => national.has(id))).map(p => p.id));
const attrs = derivePlayerAttributeIndex(players, { catalogue:normalizeAttributeCatalogue(read("football_attributes")), roles }).profiles;
const byId = new Map(players.map(p => [p.id, {...p,attributes:attrs[p.id]}]));
const clubById = new Map(clubs.map(c => [c.id,c]));
const opponents = profiles.filter(p => p.tacticalBehaviour?.pressCoordination === "collective" &&
  ["central","wide"].includes(p.tacticalBehaviour?.passingLaneCover))
  .map(p => ({...p,id:p.clubId,name:clubById.get(p.clubId).name,strength:clubById.get(p.clubId).strength}));
const arr = v => Array.isArray(v) ? v : [];
const roleFor = {GK:"line_keeper",CB:"ball_playing_centre_back",LB:"support_fullback",RB:"support_fullback",
  DM:"balancing_six",CM:"box_to_box",LW:"wide_dribbler",RW:"wide_dribbler",ST:"linking_striker"};
function assign(formation, roster, plan, pinnedForwardId = null) {
  const slots = formation.slots.map(s => ({...s,roleId:s.slotId === "rst" ? "channel_runner" : roleFor[s.position]}));
  assert.ok(slots.every(s => roles.some(r => r.id === s.roleId && r.validPositions.includes(s.position))));
  const valid = (p,s) => !arr(p.poorFits).includes(s.position) &&
    [...arr(p.naturalPositions),...arr(p.usablePositions)].includes(s.position);
  const desired = p => plan.id === "direct_second_balls" ? ["heading"] : ["dribbling","vision","hold_up_play"];
  const priority = (p,s) => (arr(p.naturalPositions).includes(s.position) ? 2 : 0) +
    Number(arr(p.preferredRoles).includes(s.roleId)) +
    (s.roleId === "linking_striker" ? desired(p).filter(k => arr(p.strengths).includes(k) && p.attributes?.provenance?.[k] === "belagt").length*4 : 0);
  const choices = new Map(slots.map(s => [s.slotId, roster.filter(p => valid(p,s) && (!pinnedForwardId || (s.roleId === "linking_striker" ? p.id === pinnedForwardId : p.id !== pinnedForwardId))).sort((a,b) => priority(b,s)-priority(a,s)||a.id.localeCompare(b.id))]));
  // Bipartite matching, so an early selection cannot falsely make a legal XI impossible.
  const assigned = new Map(), owner = new Map();
  function match(s, seen) {
    for (const p of choices.get(s.slotId)) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      if (!owner.has(p.id) || match(owner.get(p.id),seen)) {
        assigned.set(s.slotId,p.id); owner.set(p.id,s); return true;
      }
    }
    return false;
  }
  const order = [...slots].sort((a,b) =>
    Number(a.roleId==="linking_striker")-Number(b.roleId==="linking_striker") ||
    choices.get(a.slotId).length-choices.get(b.slotId).length || a.slotId.localeCompare(b.slotId));
  if (!order.every(s => match(s,new Set()))) return null;
  assert.equal(new Set(assigned.values()).size,11);
  return Object.fromEntries(slots.map(s => [s.slotId,{playerId:assigned.get(s.slotId),roleId:s.roleId}]));
}
assert.equal(formations.length,2);
assert.equal(plans.length,2);
// Bounded full-match fine-clock league matrix. Reuse the legal XI builder.
// This is a gameplay regression, not evidence of historical match outcomes.
const clockRows=[];
let returnTrials=0, flankTrials=0;
const clockCoverage={brann:0,rosenborg:0};
const clockExcluded={};
const clockLimitPerOpponent=12;
const seededRandom=seed=>{
  let x=seed>>>0;
  return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
};
function playClockTrial(kickoff,version,seed,restore){
  const original=JSON.stringify(kickoff);
  const setPiecePilot=version===2&&kickoff.id.startsWith("clock-expanded-")&&
    ["lillestrom","hamkam","sandefjord"].includes(kickoff.opponent?.id)&&
    kickoff.events.some(e=>["opp_set_piece_threat","opp_set_piece_second_ball"].includes(e.id));
  let session={...JSON.parse(original),phase:"event_1",liveMinute:0,
    ...(version===2?{matchClockVersion:2,...(setPiecePilot?{fineClockSpecialistsVersion:1}:{})}:{})};
  const oldRandom=Math.random;
  try{
    Math.random=seededRandom(seed);
    for(let block=0;block<4;block++){
      const before=session.timeline.length;
      const prefix=JSON.stringify(session.timeline);
      session=advanceMatchClockBlock(session);
      assert.equal(JSON.stringify(session.timeline.slice(0,before)),prefix);
      assert.equal(session.timeline.length,version===2?[4,9,14,18][block]:block+1);
      assert.ok(session.timeline.slice(before).every(p=>["for","against"].every(side=>
        Number.isFinite(p.expectedGoals?.[side])&&p.expectedGoals[side]>=0)));
      const end=currentMatchMinute(session);
      if(version===2)assert.equal(end,[20,45,70,90][block]);
      session={...session,liveMinute:end};
      if(version===2)assert.equal(advanceMatchClockBlock(session),session);
      if(version===2 && (kickoff.id.startsWith("press-test-")||kickoff.id.startsWith("clock-expanded-")))
        assert.ok(validateFineClockSave({...session,phase:block===3?"final_playback":session.phase}));
      if(restore)session=JSON.parse(JSON.stringify(session));
      if(block===3)break;
      if(block===0 && kickoff.manualDirect){
        session=applyMatchPlanChange(session,kickoff.autonomousPlanScenario.nextPlan);
      }
      if(kickoff.repeatPlan && block>0){
        session=applyMatchPlanChange(session,block===1?kickoff.tacticSnapshot:kickoff.autonomousPlanScenario.nextPlan);
      }
      const event=session.events[block],option=event.options[seed%event.options.length];
      assert.ok(option);
      const resolution=resolveMatchdayDecision({event,option,
        tacticalProfile:session.teamFitSnapshot?.tacticalProfile,
        matchEngineEffects:session.matchEngineEffects,coachSnapshot:session.coachSnapshot,
        trainingFocus:session.trainingFocus});
      assert.ok(resolution);
      session=logMatchMoment(session,{type:"decision",side:"for",detail:option.label});
      session={...session,decisions:[...session.decisions,{eventId:event.id,eventTitle:event.title,
        optionId:option.id,optionLabel:option.label,tone:resolution.tone,effects:resolution.effects,
        feedback:resolution.feedback}],phase:`event_${Math.min(block+2,3)}`};
      session=applyOpponentAdaptation(session);
    }
    const result=finalizeMatchdaySession(session);
    assert.ok(result);
    assert.equal(session.decisions.length,3);
    assert.equal(currentMatchMinute(session),90);
    let lastMinute=0;
    const running={for:0,against:0},sampled={for:0,against:0};
    for(const entry of session.minuteLog){
      assert.ok(entry.minute>=lastMinute&&entry.minute<=90);
      lastMinute=entry.minute;
      if(entry.type==="goal")running[entry.side]++;
      if(["goal","chance"].includes(entry.type))sampled[entry.side]+=entry.quality;
      assert.deepEqual(entry.scoreAfter,running);
    }
    assert.deepEqual(result.score,running);
    if(setPiecePilot){
      const supported=["opp_set_piece_threat","opp_set_piece_second_ball"];
      const pattern=session.opponent?.tacticalBehaviour?.setPiecePattern;
      const documented=["historical_delivery_box_duel","historical_set_piece_focus"].includes(pattern);
      const scheduled=session.events.map((event,block)=>({event,block})).filter(x=>supported.includes(x.event.id));
      const actual=session.timeline.filter(p=>p.tacticalPhase?.situation==="opponent_set_piece");
      assert.deepEqual(actual.map(p=>p.clockBlock),documented?scheduled.map(x=>x.block):[]);
      for(const p of actual){assert.equal(p.endsManagerBlock,true);assert.equal(p.tacticalPhase.evidence.eventCount,1);}
      for(const p of session.timeline)for(const side of ["for","against"]){
        assert.equal(p.dedicatedShotXg[side],0);
        assert.ok(Math.abs(p.expectedGoals[side]-p.nonDedicatedBudgetXg[side])<1e-9);
      }
    }
    for(const side of ["for","against"]){
      const sum=session.timeline.reduce((n,p)=>n+p.expectedGoals[side],0);
      assert.ok(Math.abs(result.expectedGoals[side]-sum)<.006);
      if(version===2)assert.ok(Math.abs(result.sampledShotXg[side]-sampled[side])<.006);
    }
    assert.equal(JSON.stringify(kickoff),original);
    return {score:result.score,xg:result.expectedGoals,review:result.pressEscapeReview,
      shots:session.minuteLog.filter(e=>["goal","chance"].includes(e.type)).length,
      sampledShotXg:sampled,decisions:session.decisions.map(d=>d.optionId),
      planChanges:session.planChanges,opponentAdjustments:session.opponentAdjustments,
      timeline:session.timeline,minuteLog:session.minuteLog};
  }finally{Math.random=oldRandom;}
}
function testClockLeaguePair({club,opponent,scope,formation,tactic,lineup,fit,roster}){
  if(scope!=="pool"||formation.id!=="4-3-3"||!Object.hasOwn(clockCoverage,opponent.id)||
    clockCoverage[opponent.id]>=clockLimitPerOpponent)return;
  const nextPlan=plans.find(p=>p.id==="direct_second_balls");
  const home={...opponent,isClubProfile:true,isPlayoff:false,homeAway:"home",
    matchId:`clock-pilot-${club.id}-${opponent.id}-${tactic.id}`};
  const policy=createLeaguePressEscapePolicy(home,tactic,nextPlan);
  if(!policy){clockExcluded.policy=(clockExcluded.policy||0)+1;return;}
  const kickoff=createMatchdaySession({teamFit:fit,formation,tactic,opponent:home,roles,
    activeClassifications:[],autonomousPlanScenario:policy});
  if(kickoff.events.length!==3||kickoff.events.some(e=>/scenario|opp_set_piece/.test(e.id))){
    clockExcluded.specialistOrEventCount=(clockExcluded.specialistOrEventCount||0)+1;return;
  }
  const actual=new Set(roster.map(p=>p.id));
  assert.equal(kickoff.lineupSnapshot.length,11);
  assert.ok(kickoff.lineupSnapshot.every(p=>actual.has(p.playerId)));
  const seed=104729+clockRows.length*7919;
  kickoff.id=home.matchId;
  if(club.id==="bodo_glimt" && opponent.id==="rosenborg" && tactic.id==="patient_build_up"){
    const named=createMatchdaySession({teamFit:fit,formation,tactic,opponent:{...home,round:1},roles,
      activeClassifications:[],autonomousPlanScenario:policy,opponentIdentityContext:{players,formations}});
    named.id="press-test-flank-2";
    const test=playClockTrial(named,2,seed,false);
    const baseline=playClockTrial({...named,opponentIdentity:null},2,seed,false);
    const replay=playClockTrial(named,2,seed,true);
    assert.deepEqual(JSON.parse(JSON.stringify(replay)),JSON.parse(JSON.stringify(test)));
    assert.deepEqual(test.timeline.slice(0,3),baseline.timeline.slice(0,3));
    const phase=test.timeline[3].tacticalPhase, response=phase.evidence.leagueFlankCover;
    assert.deepEqual(response.observedSegments,[1,2]);
    assert.ok(named.opponentIdentity.lineup.some(p=>p.playerId===response.markerId && ["RB","LB"].includes(p.position)));
    assert.ok(named.opponentIdentity.lineup.some(p=>p.playerId===response.coverId && p.position==="CB"));
    assert.equal(phase.evidence.meetingForward.choice,"central_layoff");
    assert.equal(baseline.timeline[3].tacticalPhase.evidence.meetingForward.choice,"wide_layoff");
    assert.notEqual(phase.probability,baseline.timeline[3].tacticalPhase.probability);
    assert.ok(test.timeline.filter(p=>p.tacticalPhase?.evidence?.leagueFlankCover).length<=2);
    flankTrials++;
  }
  if(club.id==="bodo_glimt" && opponent.id==="brann" && tactic.id==="patient_build_up"){
    const regroup={...kickoff,id:"press-test-493"};
    const medium=playClockTrial(regroup,2,582,false);
    assert.deepEqual(JSON.parse(JSON.stringify(playClockTrial(regroup,2,582,true))),JSON.parse(JSON.stringify(medium)));
    assert.equal(medium.opponentAdjustments.filter(a=>a.id==="regroup_midfield").length,1);
    assert.equal(medium.timeline[8].tacticalPhase.evidence.pressIntensity,82);
    assert.equal(medium.timeline[9].tacticalPhase.evidence.pressIntensity,74);
    const manager={...kickoff,managerPlanLock:true,manualDirect:true,matchClockVersion:2};
    const event=planChoiceEvent(manager,plans,0);
    assert.ok(event);
    let r=null;
    for(const i of [0,1,2,3]){
      const input={...manager,id:"press-test-manual-"+i};
      const game=playClockTrial(input,2,seed,false);
      assert.equal(game.planChanges.length,1);
      assert.equal(game.planChanges[0].atSegment,4);
      r=recordChoice(r,{event,standing:"level",optionId:nextPlan.id,matchId:input.id,eventIndex:0,domain:"plan"});
      r=reviewLeaguePlans(r,{...input,...game});
      r=completeChoiceMatch(r,input.id);
      assert.equal(r.history.at(-1).planEvidence.status,["two_turnovers","two_breakthroughs","two_breakthroughs","mixed"][i]);
      assert.equal(choiceDecision(r,event,"level").mode,i===2?"automatic":"manual");
      if(i===2){
        assert.deepEqual(game.timeline[6].tacticalPhase.evidence.leagueDirectResponse.observedSegments,[4,5]);
        const corrupt=structuredClone(r);
        corrupt.history.at(-1).planEvidence.observations.pop();
        assert.equal(choiceDecision(corrupt,event,"level").mode,"manual");
        const changed=structuredClone(r);
        changed.history.at(-1).planEvidence.context="changed";
        assert.equal(choiceDecision(changed,event,"level").mode,"manual");
        const legacy=structuredClone(r);
        delete legacy.history.at(-1).planEvidence.followUp;
        assert.equal(choiceDecision(legacy,event,"level").mode,"manual");
        assert.equal(choiceDecision(r,{...event,reviewOpponent:"rosenborg"},"level").mode,"manual");
      }
    }

    // Tre bevisste valg. Bare oppspill etter siste bytte teller.
    for(const k of [3,16,386]){
      const input={...manager,id:"press-test-manual-"+k,repeatPlan:true};
      const game=playClockTrial(input,2,k,false);
      const restored=playClockTrial(input,2,k,true);
      assert.deepEqual(JSON.parse(JSON.stringify(restored)),JSON.parse(JSON.stringify(game)));
      assert.deepEqual(game.planChanges.map(c=>c.atSegment),[4,9,14]);
      const phases=game.timeline.map(p=>p.tacticalPhase);
      assert.ok(phases.slice(14,16).every(p=>!p.evidence.leagueDirectResponse));
      assert.deepEqual(phases[16].evidence.leagueDirectResponse.observedSegments,[14,15]);
      if(k===386){
        const control=playClockTrial({...input,autonomousPlanScenario:{...input.autonomousPlanScenario,
          directResponseVersion:0}},2,k,false);
        assert.deepEqual(game.timeline.slice(0,16),control.timeline.slice(0,16));
        assert.equal(phases[16].status,"turnover");
        assert.equal(control.timeline[16].tacticalPhase.status,"breakthrough");
      }
      const late=planChoiceEvent(manager,plans,2);
      let records=null;
      for(const id of ["a","b"]){
        records=recordChoice(records,{event:late,standing:"level",optionId:nextPlan.id,matchId:id,eventIndex:2,domain:"plan"});
        records=completeChoiceMatch(reviewLeaguePlans(records,{...input,...game,id}),id);
      }
      const evidence=records.history.at(-1).planEvidence;
      assert.equal(evidence.status,"two_breakthroughs");
      assert.equal(evidence.followUp.response,"direct_cover");
      assert.equal(evidence.followUp.outcome,phases[16].status);
      assert.equal(choiceDecision(records,late,"level").mode,k===3?"automatic":"manual");
    }

    for(const [id,status] of [[2,"mixed_observed"],[4,"improvement_observed"],
        [14,"insufficient_evidence"],[40,"no_improvement_observed"]]){
      const input={...kickoff,id:"press-test-"+id};
      const game=playClockTrial(input,2,seed,false);
      const replay=playClockTrial(input,2,seed,true);
      assert.deepEqual(JSON.parse(JSON.stringify(replay)),JSON.parse(JSON.stringify(game)));
      assert.equal(game.planChanges.length,2);
      const change=game.planChanges[1], start=change.trigger.preview.period;
      assert.equal(change.trigger.basis,"league_controlled_return");
      assert.equal(change.evaluation.status,status);
      assert.equal(game.timeline[start-1].tacticalPhase.status,"turnover");
      assert.ok(game.timeline[start-1].tacticalPhase.evidence.leagueDirectResponse);
      assert.equal(game.timeline[start].tacticalPhase.evidence.laneCover,"direct_outlet");
      const saved={...input,...game,matchClockVersion:2};
      const register=reviewLeaguePlans(null,saved);
      assert.equal(register.planReports.at(-1).status,status);
      assert.ok(describePlanEvidence(register).includes("Tålmodig"));
      assert.equal(register.entries.length,0);
      const completed=completeChoiceMatch(register,input.id);
      assert.deepEqual(reviewLeaguePlans(completed,saved),completed);
      assert.equal(reviewLeaguePlans(null,{...saved,timeline:game.timeline.slice(0,17)}).planReports,undefined);
      const locked=playClockTrial({...input,managerPlanLock:true},2,seed,false);
      assert.equal(locked.planChanges.length,0);
      assert.deepEqual(game.timeline.slice(0,2),locked.timeline.slice(0,2));
      returnTrials++;
    }
  }
  const old=playClockTrial(kickoff,1,seed,false);
  const fine=playClockTrial(kickoff,2,seed,false);
  const replay=playClockTrial(kickoff,2,seed,true);
  // Compare the persisted representation: JSON canonicalizes signed zero.
  // All scores, chances, decisions, evidence and timeline fields must match.
  assert.deepEqual(JSON.parse(JSON.stringify(replay)),JSON.parse(JSON.stringify(fine)),
    "JSON resume must preserve the full seeded match");
  clockCoverage[opponent.id]++;
  clockRows.push({club:club.id,opponent:opponent.id,plan:tactic.id,seed,
    legacy:{score:old.score,xg:old.xg,shots:old.shots},
    fine:{score:fine.score,xg:fine.xg,shots:fine.shots,
      autoSwitches:fine.planChanges.filter(c=>c.trigger?.basis==="repeated_league_build_up_losses").length,
      directResponses:fine.timeline.filter(p=>p.tacticalPhase?.evidence?.leagueDirectResponse).length,
      authoredSupportResponses:fine.timeline.filter(p=>p.tacticalPhase?.evidence?.secondBallSupport?.opponentAdaptation).length},
    restoredIdentically:true});
}
const outcomes = {}, selections = {}, liveSelections = {}, samples = {};
const add = (map,key) => {map[key]=(map[key]||0)+1;};
const actionFor = phase => phase?.evidence?.meetingForward?.choice ||
  (phase?.evidence?.directFlick ? "direct_flick" : phase ? "legacy_"+phase.route : "no_phase");
let setups=0, missingXI=0, trials=0, liveTrials=0;
const gaps=[];
for (const club of clubs) {
  const access=resolveClubSquadAccess({club,players,candidateIds,unlockedPlaceIds:[],squadSize:15});
  const scopes={
    base:arr(access?.baseSquad).map(id=>byId.get(id)).filter(Boolean),
    pool:listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean)
  };
  for (const [scope,roster] of Object.entries(scopes)) for (const formation of formations) for (const tactic of plans) {
    const lineup=assign(formation,roster,tactic);
    if (!lineup) {missingXI++;gaps.push({club:club.id,scope,formation:formation.id,plan:tactic.id});continue;}
    const fit=calculateTeamFit({lineup,formation,tactic,players:roster,roles});
    assert.equal(fit.completeCount,11);
    setups++;
    for (const opponent of opponents) {
      if (opponent.id===club.id) continue;
      const kickoff=createMatchdaySession({teamFit:fit,formation,tactic,opponent,roles,activeClassifications:[]});
      assert.equal(kickoff.lineupSnapshot.length,11);
      const actualIds=new Set(roster.map(p=>p.id));
      assert.ok(kickoff.lineupSnapshot.every(p=>actualIds.has(p.playerId)));
      // Paired forced low/high rolls are outcome probes, never frequency estimates.
      let choice;
      for (const roll of [0.01,0.99]) {
        const phase=resolveHighPressBuildUp(kickoff,{rng:()=>roll});
        const action=actionFor(phase);
        if(choice!==undefined) assert.equal(action,choice);
        choice=action;
        add(outcomes,action+"/"+(phase?.status||"none"));
        if(phase?.status==="retained") {
          assert.equal(phase.xgDeltaFor,0); assert.equal(phase.xgDeltaAgainst,0); assert.equal(phase.side,null);
        }
        if(!samples[action] && phase?.evidence?.meetingForward) samples[action]={club:club.id,opponent:opponent.id,scope,formation:formation.id,plan:tactic.id,evidence:phase.evidence.meetingForward};
        if(!samples[action] && phase?.evidence?.directFlick) samples[action]={club:club.id,opponent:opponent.id,scope,formation:formation.id,plan:tactic.id,evidence:phase.evidence.directFlick};
        trials++;
      }
      add(selections,choice);
      const next=advanceMatchClock(kickoff);
      const period=next.timeline[0];
      assert.ok(Number.isFinite(period.expectedGoals.for)&&Number.isFinite(period.expectedGoals.against));
      const livePhase=period.tacticalPhase;
      if(livePhase?.situation==="high_press_vs_build_up") {
        assert.equal(period.tacticalXg,undefined);
        if(livePhase.status==="retained") {
          assert.equal(period.expectedGoals.for,period.baselineExpectedGoals.for);
          assert.equal(period.expectedGoals.against,period.baselineExpectedGoals.against);
        }
        add(liveSelections,actionFor(livePhase));
      } else add(liveSelections,"other_or_no_phase");
      liveTrials++;
      testClockLeaguePair({club,opponent,scope,formation,tactic,lineup,fit,roster});
    }
  }
}
assert.ok(setups>0 && trials>0,"actual catalogue must yield testable setups");
assert.equal(returnTrials,4);
assert.equal(flankTrials,1);
assert.ok(clockRows.length>=2,"fine clock league pilot requires real legal XIs");
assert.ok(clockCoverage.brann>0&&clockCoverage.rosenborg>0,"both pilot opponents must be exercised");
console.log("FINE_CLOCK_LEAGUE_MATRIX "+JSON.stringify({coverage:clockCoverage,excluded:clockExcluded,
  pairedMatches:clockRows.length,fullMatchExecutions:clockRows.length*3,rows:clockRows,
  basis:"seeded_gameplay_regression_not_empirical_calibration"}));
// V2.13: expand validation, not production eligibility. Use the actual
// formation adapter consumed by app.js, rather than the legacy slot catalogue.
const runtime433=adaptHgFormations(read("hgFootball/formations"),read("hgFootball/formationEras"))
  .find(f=>f.id==="modern_433");
assert.equal(runtime433?.baseShape,"4-3-3");
assert.equal(runtime433.slots.length,11);
const elite=clubs.filter(c=>c.tier==="eliteserien");
assert.equal(elite.length,16);
const runtimeSetups=[];
const runtimeGaps=[];
for(const club of elite){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  for(const tactic of plans){
    const lineup=assign(runtime433,roster,tactic);
    if(!lineup){runtimeGaps.push({club:club.id,plan:tactic.id,reason:"no_legal_XI"});continue;}
    const fit=calculateTeamFit({lineup,formation:runtime433,tactic,players:roster,roles});
    assert.equal(fit.completeCount,11);
    runtimeSetups.push({club,tactic,fit,roster});
  }
}
// Samme direkte plan gjennom hele kampen. Motstanderen må lese den nye
// støttebevegelsen på nytt før den kan dekkes.
{
  const {fit,tactic}=runtimeSetups.find(s=>s.club.id==="bodo_glimt" && s.tactic.id==="direct_second_balls");
  const opponent={...opponents.find(o=>o.id==="brann"),homeAway:"home",isClubProfile:true,matchId:"rotation"};
  const policy=createLeaguePressEscapePolicy(opponent,tactic,tactic);
  const base=createMatchdaySession({teamFit:fit,formation:runtime433,tactic,opponent,roles,
    activeClassifications:[],autonomousPlanScenario:policy});
  for(const i of [1,5,37]){
    const input={...base,id:"press-test-rotation-"+i,managerPlanLock:true};
    const game=playClockTrial(input,2,i,false);
    const restored=playClockTrial(input,2,i,true);
    assert.deepEqual(JSON.parse(JSON.stringify(restored)),JSON.parse(JSON.stringify(game)));
    const legacy=playClockTrial({...input,autonomousPlanScenario:{...policy,rotationVersion:0}},2,i,false);
    const rotated=game.timeline.filter(p=>p.tacticalPhase?.evidence?.supportRotation);
    assert.equal(rotated.length,i===5?3:i===1?2:1);
    const start=rotated[0].segment;
    assert.deepEqual(game.timeline.slice(0,start),legacy.timeline.slice(0,start));
    assert.equal(game.planChanges.length,0);
    assert.match(game.review,/indreløper/);
    assert.ok(!legacy.review);
    const loss=game.timeline[start-1].tacticalPhase;
    assert.equal(loss.status,"turnover");
    assert.deepEqual(loss.evidence.leagueDirectResponse.observedSegments,[start-3,start-2]);
    for(const [index,p] of rotated.entries()){
      const {supportRotation:r,support,leagueDirectResponse:counter}=p.tacticalPhase.evidence;
      assert.equal(p.segment,start+index);
      assert.equal(r.extraRandomDraws,0);
      assert.equal(r.previousId,loss.evidence.support[2].playerId);
      assert.equal(r.supportId,support[2].playerId);
      assert.notEqual(r.fromSlot,r.toSlot);
      assert.ok(r.projected>r.covered);
      assert.equal(p.tacticalPhase.planId,tactic.id);
      if(index===2)assert.deepEqual(counter.observedSegments,[start,start+1]);
      else assert.equal(counter,undefined);
    }
    if(i===37){
      assert.equal(rotated[0].tacticalPhase.status,"turnover");
      assert.equal(legacy.timeline[start].tacticalPhase.status,"breakthrough");
    }
    if(i===1){
      const tired={...input,lineupSnapshot:input.lineupSnapshot.map(p=>p.slotId==="cm1"?{...p,startFreshness:0}:p)};
      const protectedPlan={...input,phaseResponsibilityPlan:{planId:tactic.id,phases:{}}};
      for(const blocked of [tired,protectedPlan]){
        const trial=playClockTrial(blocked,2,i,false);
        const blockedPhase=trial.timeline[start].tacticalPhase;
        assert.equal(blockedPhase.evidence.supportRotation,undefined);
        assert.equal(blockedPhase.evidence.leagueDirectResponse.basis,"simulated_league_direct_cover_held");
        assert.equal(blockedPhase.probability,Math.round(rotated[0].tacticalPhase.evidence.supportRotation.covered*1000)/1000);
        assert.notEqual(trial.timeline[start+1].tacticalPhase.evidence.leagueDirectResponse?.basis,"simulated_league_direct_cover_held");
      }
    }
  }
}

// Separate fixed-input exact regressions from the moving catalogue. Adding a
// sourced player must not silently rewrite the exact regression expectations.
const routeReference=JSON.parse(readFileSync(new URL("./fixtures/press-route-reference-v1.json",import.meta.url),"utf8"));
assert.equal(routeReference.schema,"hgfm.press-route-regression-fixture.v1");
assert.equal(routeReference.formationId,runtime433.id);
const routeCases=[
  ["bodo_glimt","rosenborg",1,["wide_fast_433"]],
  ["bodo_glimt","rosenborg",5,["wide_fast_433"]],
  ["sarpsborg08","brann",5,["direct_second_balls","patient_build_up","wide_fast_433"]]
];
let liveRouteChanges=0;
for(const mode of ["reference","live"])for(const [clubId,oppId,seed,expected] of routeCases){
  const live=runtimeSetups.find(s=>s.club.id===clubId && s.tactic.id===routeReference.tacticId);
  assert.ok(live);
  const {tactic}=live;
  let fit=live.fit;
  if(mode==="reference"){
    const fixed=routeReference.clubs[clubId];
    assert.equal(fixed.players.length,11);
    assert.equal(new Set(fixed.players.map(p=>p.id)).size,11);
    assert.ok(fixed.players.every(p=>live.roster.some(q=>q.id===p.id)));
    fit=calculateTeamFit({lineup:fixed.lineup,formation:runtime433,tactic,players:structuredClone(fixed.players),roles});
    assert.equal(fit.completeCount,11);
  }
  const opponent={...opponents.find(o=>o.id===oppId),homeAway:"home",isClubProfile:true,round:1,matchId:"routes"};
  const policy=createLeaguePressEscapePolicy(opponent,tactic,plans.find(p=>p.id==="direct_second_balls"),read("football_tactics").tactics);
  const base=createMatchdaySession({teamFit:fit,formation:runtime433,tactic,opponent,roles,
    activeClassifications:[],autonomousPlanScenario:policy,opponentIdentityContext:{players,formations}});
  const input={...base,id:"press-test-v3-"+seed};
  const game=playClockTrial(input,2,seed,false);
  assert.equal(JSON.stringify(game),JSON.stringify(playClockTrial(input,2,seed,true)));
  const locked=playClockTrial({...input,managerPlanLock:true},2,seed,false);
  assert.equal(locked.planChanges.length,0);
  const actual=game.planChanges.map(c=>c.toPlanId);
  if(mode==="reference")assert.deepEqual(actual,expected);
  else liveRouteChanges+=actual.length;
  if(!actual.length){
    assert.equal(mode,"live");
    assert.deepEqual(game.timeline.map(p=>p.tacticalPhase),locked.timeline.map(p=>p.tacticalPhase));
    assert.deepEqual(reviewLeaguePlans(null,{...input,...game,matchClockVersion:2}).planReports,[]);
    continue;
  }
  const start=game.planChanges[0].atSegment;
  const phases=g=>g.timeline.slice(0,start).map(p=>p.tacticalPhase);
  assert.deepEqual(phases(game),phases(locked));
  assert.notEqual(game.timeline[start].tacticalPhase.route,locked.timeline[start].tacticalPhase.route);
  assert.equal(game.timeline[start].buildUpAnalysis.options.length,3);
  for(const [i,c] of game.planChanges.entries()){
    if(i)assert.ok(c.atSegment-game.planChanges[i-1].atSegment>=3);
    const {buildUpAnalysis:a,tacticalPhase:p}=game.timeline[c.atSegment];
    assert.equal(a.selected,c.toPlanId);
    if(a.reason==="validated_return")continue;
    assert.equal(a.reason,"repeated_losses");
    assert.ok(a.observations.every(o=>o.outcome==="turnover" && o.segment<a.period));
    const selected=a.options.find(o=>o.planId===c.toPlanId);
    assert.equal(selected.probability,p.probability);
    assert.deepEqual(selected.playerIds,p.evidence.support.map(s=>s.playerId));
  }
  const saved={...input,...game,matchClockVersion:2};
  const register=reviewLeaguePlans(null,saved);
  assert.deepEqual(register.planReports.map(r=>r.action),actual);
  if(mode==="reference"&&oppId==="rosenborg"){
    assert.match(describePlanEvidence(register),/Bredt og hurtig/);
    assert.equal(register.planReports[0].status,seed===1?"improvement_observed":"no_improvement_observed");
    if(seed===1){
      const response=register.planReports[0].response;
      assert.equal(response,6);
      const control=playClockTrial({...input,opponentIdentity:null},2,seed,false);
      assert.ok(game.timeline[response].tacticalPhase.probability<control.timeline[response].tacticalPhase.probability);
    }
    const changed=structuredClone(saved);
    changed.timeline[start+1].tacticalPhase.evidence.support[0].roleId="different";
    assert.equal(reviewLeaguePlans(null,changed).planReports[0].status,"insufficient_evidence");
  }
}
assert.ok(liveRouteChanges>0,"live catalogue must exercise actual automatic tactical changes");
console.log("PRESS_ROUTE_REFERENCE_AND_LIVE "+JSON.stringify({referenceCases:routeCases.length,liveCases:routeCases.length,liveRouteChanges,referenceCommit:routeReference.sourceCommit}));

// Samme startfrø med tidligere lagringsformat og med motsatt ving.
{
const live=runtimeSetups.find(s=>s.club.id==="bodo_glimt" && s.tactic.id==="patient_build_up");
assert.ok(live);
const {tactic}=live;
const fixed=routeReference.clubs.bodo_glimt;
assert.ok(fixed.players.every(p=>live.roster.some(q=>q.id===p.id)));
const fit=calculateTeamFit({lineup:fixed.lineup,formation:runtime433,tactic,players:structuredClone(fixed.players),roles});
assert.equal(fit.completeCount,11);
const opponent={...opponents.find(o=>o.id==="rosenborg"),homeAway:"home",isClubProfile:true,round:1,matchId:"routes"};
const policy=createLeaguePressEscapePolicy(opponent,tactic,plans.find(p=>p.id==="direct_second_balls"),read("football_tactics").tactics);
const base=createMatchdaySession({teamFit:fit,formation:runtime433,tactic,opponent,roles,activeClassifications:[],autonomousPlanScenario:policy,opponentIdentityContext:{players,formations}});
for(const [seed,expected] of [[26,"turnover"],[78,"breakthrough"],[16,null]]){
  const input={...base,id:"press-test-v3-"+seed};
  const game=playClockTrial(input,2,seed,false);
  assert.equal(JSON.stringify(game),JSON.stringify(playClockTrial(input,2,seed,true)));
  const old=structuredClone(input);
  delete old.autonomousPlanScenario.wingVersion;
  const legacy=playClockTrial(old,2,seed,false);
  const turns=game.timeline.filter(p=>p.tacticalPhase?.evidence.wingSwitch);
  assert.equal(turns.length,expected?3:2);
  const start=turns[0].segment;
  assert.deepEqual(game.timeline.slice(0,start),legacy.timeline.slice(0,start));
  assert.ok(!legacy.timeline.some(p=>p.tacticalPhase?.evidence.wingSwitch));
  const first=turns[0].tacticalPhase;
  assert.ok(first.probability>legacy.timeline[start].tacticalPhase.probability);
  assert.notEqual(first.evidence.support[2].position,legacy.timeline[start].tacticalPhase.evidence.support[2].position);
  const saved={...input,...game,matchClockVersion:2};
  const report=s=>reviewLeaguePlans(null,s).planReports.find(r=>r.wing).wing;
  assert.equal(report(saved).reply??null,expected);
  if(expected){
    assert.ok(turns[2].tacticalPhase.probability<first.probability);
    assert.equal(turns[2].tacticalPhase.status,expected);
    assert.match(describePlanEvidence(reviewLeaguePlans(null,saved)),/Motsatt back/);
  }
  const changed=structuredClone(saved);
  changed.timeline[start+1].tacticalPhase.evidence.support[2].roleId="changed";
  assert.equal(report(changed).status,"insufficient_evidence");
}
}


 // Current catalogue: do not require historical exact outcomes from changed XI.
 {
 const live=runtimeSetups.find(s=>s.club.id==="bodo_glimt"&&s.tactic.id==="patient_build_up");
 const {fit,tactic}=live;
 const opponent={...opponents.find(o=>o.id==="rosenborg"),homeAway:"home",isClubProfile:true,round:1,matchId:"routes"};
 const policy=createLeaguePressEscapePolicy(opponent,tactic,plans.find(p=>p.id==="direct_second_balls"),read("football_tactics").tactics);
 const kickoff=createMatchdaySession({teamFit:fit,formation:runtime433,tactic,opponent,roles,activeClassifications:[],
   autonomousPlanScenario:policy,opponentIdentityContext:{players,formations}});
 const stats={fullMatches:0,restorePairs:0,wingMatches:0,attempts:0,followed:0,breakthroughs:0,turnovers:0,combinedPilotMatches:0};
 for(const seed of [1,5,16,26,37,78,101,149,205,307,401,503]){
   const input={...kickoff,id:"press-test-v3-"+seed};
   for(const integrated of [false,true]){
     const current=integrated?{...input,causalLeagueReactionPilotVersion:8,causalLeagueRetainedRestartVersion:1}:input;
     const game=playClockTrial(current,2,seed,false);
     // Compare complete serialized saves, including every tactical period.
     // JSON canonicalizes IEEE signed zero; -0 and 0 are equal in xG.
     assert.deepEqual(JSON.parse(JSON.stringify(game)),
       JSON.parse(JSON.stringify(playClockTrial(current,2,seed,true))));
     stats.fullMatches++;stats.restorePairs++;if(integrated)stats.combinedPilotMatches++;
     const turns=game.timeline.filter(p=>p.tacticalPhase?.evidence?.wingSwitch);
     if(turns.length)stats.wingMatches++;
     for(const p of turns){
       const phase=p.tacticalPhase,w=phase.evidence.wingSwitch;
       assert.equal(phase.route,"switch_play");assert.equal(phase.planId,"wide_fast_433");
       assert.equal(phase.evidence.meetingForward,undefined);assert.equal(w.extraRandomDraws,0);
       assert.equal(phase.evidence.support[2].playerId,w.toId);assert.notEqual(w.toId,w.fromId);
       assert.ok(current.lineupSnapshot.some(p=>p.playerId===w.toId));
       assert.ok(["breakthrough","turnover"].includes(phase.status));
       stats.attempts++;if(w.attempt===3)stats.followed++;
       if(phase.status==="breakthrough")stats.breakthroughs++;else stats.turnovers++;
     }
     for(const p of game.timeline){
       const phase=p.tacticalPhase,r=phase?.evidence?.meetingForward?.spatialChoice?.opponentReaction;
       if(r?.scenarioOrigin?.version===8){assert.equal(phase.route,"third_man");assert.equal(phase.evidence.wingSwitch,undefined);}
     }
   }
 }
 assert.equal(stats.fullMatches,stats.restorePairs);assert.equal(stats.attempts,stats.breakthroughs+stats.turnovers);
 console.log("LEAGUE_WING_INTEGRATION "+JSON.stringify(stats));
 }

const expandedRows=[];
const expandedExcluded=[];
const expandedUnsupported=[];
for(const [opponentIndex,clubOpponent] of elite.entries()){
  const profile=profiles.find(p=>p.clubId===clubOpponent.id);
  assert.ok(profile,"missing league club profile "+clubOpponent.id);
  for(const [planIndex,tactic] of plans.entries()) for(const [venueIndex,homeAway] of ["home","away"].entries()){
    const eligible=runtimeSetups.filter(s=>s.club.id!==clubOpponent.id&&s.tactic.id===tactic.id);
    assert.ok(eligible.length,"no legal opposition XI for "+clubOpponent.id);
    const shift=(opponentIndex+planIndex+venueIndex)%eligible.length;
    const ordered=[...eligible.slice(shift),...eligible.slice(0,shift)];
    let selected=null;
    for(const setup of ordered){
      const opponent={...profile,id:clubOpponent.id,name:clubOpponent.name,strength:clubOpponent.strength,
        homeAway,isClubProfile:true,isPlayoff:false,matchId:"clock-expanded-"+setup.club.id+"-"+clubOpponent.id+"-"+tactic.id+"-"+homeAway};
      const policy=createLeaguePressEscapePolicy(opponent,tactic,plans.find(p=>p.id==="direct_second_balls"),read("football_tactics").tactics);
      const kickoff=createMatchdaySession({teamFit:setup.fit,formation:runtime433,tactic,opponent,roles,
        activeClassifications:[],autonomousPlanScenario:policy});
      const setPieceClub=["lillestrom","hamkam","sandefjord"].includes(clubOpponent.id);
      const unsupportedEvent=e=>/scenario/.test(e.id)||(/opp_set_piece/.test(e.id)&&
        !(setPieceClub&&["opp_set_piece_threat","opp_set_piece_second_ball"].includes(e.id)));
      if(kickoff.events.length!==3||kickoff.events.some(unsupportedEvent)){
        expandedExcluded.push({club:setup.club.id,opponent:clubOpponent.id,plan:tactic.id,homeAway,reason:"specialist_or_event_count"});
        continue;
      }
      selected={setup,kickoff,opponent,policy};break;
    }
    if(!selected){
      expandedUnsupported.push({opponent:clubOpponent.id,plan:tactic.id,homeAway,reason:"no_ordinary_eligible_fixture",candidateCount:ordered.length});
      continue;
    }
    const {setup,kickoff,opponent,policy}=selected;
    assert.equal(kickoff.formationSnapshot.id,"modern_433");
    const actual=new Set(setup.roster.map(p=>p.id));
    assert.equal(kickoff.lineupSnapshot.length,11);
    assert.equal(new Set(kickoff.lineupSnapshot.map(p=>p.playerId)).size,11);
    assert.ok(kickoff.lineupSnapshot.every(p=>actual.has(p.playerId)));
    const seed=250007+expandedRows.length*7927;
    kickoff.id=opponent.matchId;
    const old=playClockTrial(kickoff,1,seed,false);
    const fine=playClockTrial(kickoff,2,seed,false);
    const replay=playClockTrial(kickoff,2,seed,true);
    assert.deepEqual(JSON.parse(JSON.stringify(replay)),JSON.parse(JSON.stringify(fine)));
    expandedRows.push({club:setup.club.id,opponent:clubOpponent.id,plan:tactic.id,homeAway,seed,
      eventIds:kickoff.events.map(e=>e.id),specialistPhases:fine.timeline.filter(p=>p.tacticalPhase?.situation==="opponent_set_piece").length,
      policy:policy?.basis??null,legacy:{score:old.score,xg:old.xg,shots:old.shots},
      fine:{score:fine.score,xg:fine.xg,shots:fine.shots,
        autoSwitches:fine.planChanges.filter(c=>c.trigger?.basis==="repeated_league_build_up_losses").length,
        directResponses:fine.timeline.filter(p=>p.tacticalPhase?.evidence?.leagueDirectResponse).length},
      restoredIdentically:true});
  }
}
assert.equal(expandedRows.length+expandedUnsupported.length,elite.length*plans.length*2);
assert.equal(new Set([...expandedRows,...expandedUnsupported].map(r=>[r.opponent,r.plan,r.homeAway].join("/"))).size,64);
assert.equal(expandedUnsupported.length,0,"all 64 league combinations must have an eligible full match");
assert.equal(expandedRows.length,64);
assert.equal(new Set(expandedRows.map(r=>r.opponent)).size,16);
for(const opponent of ["brann","rosenborg"]) for(const tactic of plans) for(const homeAway of ["home","away"]){
  assert.ok(expandedRows.some(r=>r.opponent===opponent&&r.plan===tactic.id&&r.homeAway===homeAway),"missing pilot control "+opponent+"/"+tactic.id+"/"+homeAway);
}
console.log("FINE_CLOCK_ELITESERIEN_RUNTIME_MATRIX "+JSON.stringify({
  formation:runtime433.id,opponentCoverage:new Set(expandedRows.map(r=>r.opponent)).size,
  managerClubCoverage:new Set(expandedRows.map(r=>r.club)).size,
  home:expandedRows.filter(r=>r.homeAway==="home").length,away:expandedRows.filter(r=>r.homeAway==="away").length,
  pairedMatches:expandedRows.length,fullMatchExecutions:expandedRows.length*3,
  runtimeGaps,expandedExcluded,expandedUnsupported,requestedSetups:64,rows:expandedRows,basis:"seeded_gameplay_regression_not_empirical_calibration"
}));
assert.equal(trials,2*liveTrials);
console.log("MEETING_FORWARD_REAL_LINEUPS "+JSON.stringify({clubs:clubs.length,opponents:opponents.map(p=>p.id),setups,missingXI,trials,liveTrials,selections,outcomes,liveSelections,samples,gaps}));

// Separate targeted probes: a legal preferred XI may not include the only
// source-backed specialist. Pin each eligible real player individually and
// leave all other slots subject to the same positional matching rules.
const targeted = {};
const sourceSkill = (p,k) => arr(p.strengths).includes(k) && p.attributes?.provenance?.[k] === "belagt";
const targets = [
  {action:"turn_and_release",plan:"patient_build_up",formation:"4-4-2",skills:["dribbling","vision"]},
  {action:"direct_flick",plan:"direct_second_balls",formation:"4-4-2",skills:["heading"]},
  {action:"shield_and_recycle",plan:"patient_build_up",formation:"4-3-3",skills:["hold_up_play"]}
];
for(const target of targets) {
  const tally = {candidates:0,legalXI:0,noLegalXI:0,matchups:0,selected:0,offered:0,choices:{},examples:[],selectedExamples:[]};
  const formation=formations.find(f=>f.id===target.formation);
  const tactic=plans.find(t=>t.id===target.plan);
  for(const club of clubs) {
    const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
    for(const forward of roster.filter(p=>[...arr(p.naturalPositions),...arr(p.usablePositions)].includes("ST") &&
      !arr(p.poorFits).includes("ST") && target.skills.every(k=>sourceSkill(p,k)))) {
      tally.candidates++;
      const lineup=assign(formation,roster,tactic,forward.id);
      if(!lineup){tally.noLegalXI++;continue;}
      tally.legalXI++;
      const fit=calculateTeamFit({lineup,formation,tactic,players:roster,roles});
      assert.equal(fit.completeCount,11);
      for(const opponent of opponents) {
        if(opponent.id===club.id)continue;
        const kickoff=createMatchdaySession({teamFit:fit,formation,tactic,opponent,roles,activeClassifications:[]});
        assert.ok(kickoff.lineupSnapshot.some(p=>p.playerId===forward.id&&p.roleId==="linking_striker"));
        const phase=resolveHighPressBuildUp(kickoff,{rng:()=>.01});
        const choice=actionFor(phase);
        const evidence=phase?.evidence?.meetingForward || phase?.evidence?.directFlick;
        const offered=choice===target.action||arr(evidence?.alternatives).some(a=>a.choice===target.action);
        tally.matchups++;add(tally.choices,choice);
        if(offered)tally.offered++;
        const sample={club:club.id,opponent:opponent.id,playerId:forward.id,playerName:forward.name,choice,offered,evidence:evidence||null};
        if(tally.examples.length<4)tally.examples.push(sample);
        if(choice===target.action){
          tally.selected++;
          if(tally.selectedExamples.length<4)tally.selectedExamples.push(sample);
          assert.equal(evidence.forwardId,forward.id);
          if(phase.status==="retained"){assert.equal(phase.xgDeltaFor,0);assert.equal(phase.xgDeltaAgainst,0);}
        }
      }
    }
  }
  assert.equal(tally.candidates,tally.legalXI+tally.noLegalXI);
  assert.ok(tally.selected<=tally.offered&&tally.offered<=tally.matchups);
  targeted[target.action]=tally;
}
console.log("MEETING_FORWARD_TARGETED "+JSON.stringify(targeted));
