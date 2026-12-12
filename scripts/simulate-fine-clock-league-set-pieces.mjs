// Permanent regression for ordinary league fixtures with opponent set pieces.
// Constructed legal XIs and seeded game draws, not historical results.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateTeamFit } from "../dist/index.js";
import { adaptHgFormations } from "../src/hg-football-formation-adapter.js";
import { normalizeAttributeCatalogue, derivePlayerAttributeIndex } from "../src/football-player-attributes.js";
import { listPlayableClubPoolPlayers } from "../src/football-club-squad.js";
import { validateFineClockSave } from "../src/football-match-clock-save.js";
import { createMatchdaySession, advanceMatchClockBlock, resolveMatchdayDecision, applyOpponentAdaptation, logMatchMoment, finalizeMatchdaySession, currentMatchMinute } from "../src/football-matchday-engine.js";
const read = name => JSON.parse(readFileSync(new URL("../data/"+name+".json", import.meta.url), "utf8"));
const players = read("football_players").players;
const clubs = read("football_clubs").clubs;
const roles = read("football_roles").roles;
const plans = read("football_tactics").tactics.filter(t => ["patient_build_up","direct_second_balls"].includes(t.id));
const profiles = read("football_league_club_profiles").profiles;
const attrs = derivePlayerAttributeIndex(players, { catalogue:normalizeAttributeCatalogue(read("football_attributes")), roles }).profiles;
const byId = new Map(players.map(p => [p.id, {...p,attributes:attrs[p.id]}]));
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

const formation=adaptHgFormations(read("hgFootball/formations"),read("hgFootball/formationEras")).find(f=>f.id==="modern_433");
assert.equal(formation?.slots.length,11);
const elite=clubs.filter(c=>c.tier==="eliteserien");
assert.equal(elite.length,16);
assert.equal(plans.length,2);
const specialistIds=new Set(["opp_set_piece_threat","opp_set_piece_second_ball"]);
const canonical=v=>JSON.parse(JSON.stringify(v));
const setups=[];
for(const club of elite){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  for(const tactic of plans){
    const lineup=assign(formation,roster,tactic);
    if(!lineup)continue;
    const fit=calculateTeamFit({lineup,formation,tactic,players:roster,roles});
    assert.equal(fit.completeCount,11);
    setups.push({club,tactic,fit,roster});
  }
}
assert.equal(setups.length,32,"all 16 clubs must have a legal XI in both plans");
function play(kickoff,version,seed,restore){
  const original=JSON.stringify(kickoff);
  let session={...canonical(kickoff),phase:"event_1",liveMinute:0,
    ...(version===2?{matchClockVersion:2,fineClockSpecialistsVersion:1}:{})};
  const scheduledChecks=[];
  const oldRandom=Math.random;
  let state=seed>>>0;
  try{
    Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
    for(let block=0;block<4;block++){
      const before=canonical(session.timeline);
      const scheduledEvent=session.events[block];
      if(scheduledEvent&&specialistIds.has(scheduledEvent.id)){
        const pattern=session.opponent?.tacticalBehaviour?.setPiecePattern??null;
        scheduledChecks.push({id:scheduledEvent.id,block,pattern,expected:["historical_delivery_box_duel","historical_set_piece_focus"].includes(pattern)});
      }
      const advanced=advanceMatchClockBlock(session);
      assert.notEqual(advanced,session,"block rejected "+kickoff.id+"/"+block);
      session=advanced;
      assert.deepEqual(canonical(session.timeline.slice(0,before.length)),before);
      assert.equal(session.timeline.length,version===2?[4,9,14,18][block]:block+1);
      const minute=currentMatchMinute(session);
      if(version===2)assert.equal(minute,[20,45,70,90][block]);
      session={...session,liveMinute:minute};
      if(version===2){
        assert.equal(advanceMatchClockBlock(session),session);
        assert.ok(validateFineClockSave({...session,phase:block===3?"final_playback":session.phase}),"invalid persisted block "+kickoff.id+"/"+block);
      }
      if(restore)session=canonical(session);
      if(block===3)break;
      const event=session.events[block],option=event.options[seed%event.options.length];
      const resolution=resolveMatchdayDecision({event,option,tacticalProfile:session.teamFitSnapshot?.tacticalProfile,
        matchEngineEffects:session.matchEngineEffects,coachSnapshot:session.coachSnapshot,trainingFocus:session.trainingFocus});
      assert.ok(resolution);
      session=logMatchMoment(session,{type:"decision",side:"for",detail:option.label});
      session={...session,decisions:[...session.decisions,{eventId:event.id,eventTitle:event.title,
        optionId:option.id,optionLabel:option.label,tone:resolution.tone,effects:resolution.effects,feedback:resolution.feedback}],
        phase:"event_"+Math.min(block+2,3)};
      session=applyOpponentAdaptation(session);
    }
    const result=finalizeMatchdaySession(session);
    assert.ok(result);
    assert.equal(currentMatchMinute(session),90);
    assert.equal(session.decisions.length,3);
    const scheduledEvents=session.events.filter(e=>specialistIds.has(e.id));
    // A generic set-piece decision is not evidence of a causal club routine.
    // Only verified profile patterns can enter the specialist resolver.
    const documentedPattern=scheduledChecks.some(c=>c.expected);
    const expectedEvents=scheduledChecks.filter(c=>c.expected);
    assert.equal(scheduledChecks.length,scheduledEvents.length);
    const actual=session.timeline.filter(p=>p.tacticalPhase?.situation==="opponent_set_piece");
    assert.equal(actual.length,expectedEvents.length,"specialist execution mismatch "+kickoff.id+" / clock "+version+" / pattern "+(session.opponent?.tacticalBehaviour?.setPiecePattern??"generic"));
    assert.deepEqual(actual.map(p=>p.tacticalPhase.evidence.eventId),expectedEvents.map(e=>e.id));
    assert.deepEqual(actual.map(p=>version===2?p.clockBlock:p.segment),expectedEvents.map(e=>e.block));
    assert.deepEqual(actual.map(p=>p.tacticalPhase.evidence.opponentPattern),expectedEvents.map(e=>e.pattern));
    for(const p of actual){
      assert.equal(p.tacticalPhase.evidence.eventCount,1);
      assert.equal(p.tacticalPhase.evidence.randomDraws,1);
      if(version===2)assert.equal(p.endsManagerBlock,true);
    }
    const goals={for:0,against:0};
    let last=0;
    for(const e of session.minuteLog){
      assert.ok(e.minute>=last&&e.minute<=90);last=e.minute;
      if(e.type==="goal")goals[e.side]++;
      assert.deepEqual(e.scoreAfter,goals);
    }
    assert.deepEqual(result.score,goals);
    if(version===2)for(const side of ["for","against"]){
      for(const p of session.timeline){
        assert.equal(p.dedicatedShotXg[side],0,"opponent set piece must not create an invented dedicated shot");
        assert.ok(Math.abs(p.expectedGoals[side]-p.nonDedicatedBudgetXg[side])<1e-9);
      }
      assert.ok(Math.abs(result.expectedGoals[side]-session.timeline.reduce((n,p)=>n+p.expectedGoals[side],0))<.006);
    }
    assert.equal(JSON.stringify(kickoff),original);
    return {timeline:session.timeline,minuteLog:session.minuteLog,decisions:session.decisions,score:result.score,xg:result.expectedGoals,
      scheduledEvents:scheduledEvents.map(e=>e.id),documentedPattern,scheduledChecks,
      specialistEvents:actual.map(p=>({id:p.tacticalPhase.evidence.eventId,minute:p.range.to,status:p.tacticalPhase.status}))};
  }finally{Math.random=oldRandom;}
}
const rows=[];
for(const opponentId of ["lillestrom","hamkam","sandefjord"]){
  const clubOpponent=elite.find(c=>c.id===opponentId),profile=profiles.find(p=>p.clubId===opponentId);
  assert.ok(clubOpponent&&profile);
  for(const tactic of plans)for(const homeAway of ["home","away"]){
    const candidates=setups.filter(s=>s.club.id!==opponentId&&s.tactic.id===tactic.id);
    const offset=rows.length%candidates.length;
    let kickoff,selected;
    for(const setup of [...candidates.slice(offset),...candidates.slice(0,offset)]){
      const opponent={...profile,id:opponentId,name:clubOpponent.name,strength:clubOpponent.strength,
        homeAway,isClubProfile:true,isPlayoff:false,matchId:"clock-set-piece-"+setup.club.id+"-"+opponentId+"-"+tactic.id+"-"+homeAway};
      const candidate=createMatchdaySession({teamFit:setup.fit,formation,tactic,opponent,roles,activeClassifications:[]});
      if(candidate.events.length!==3||!candidate.events.some(e=>specialistIds.has(e.id))||
        candidate.events.some(e=>/scenario/.test(e.id)))continue;
      candidate.id=opponent.matchId;kickoff=candidate;selected=setup;break;
    }
    assert.ok(kickoff,"missing fixture "+opponentId+"/"+tactic.id+"/"+homeAway);
    assert.equal(kickoff.lineupSnapshot.length,11);
    assert.equal(new Set(kickoff.lineupSnapshot.map(p=>p.playerId)).size,11);
    assert.ok(kickoff.lineupSnapshot.every(p=>selected.roster.some(r=>r.id===p.playerId)));
    const seed=730003+rows.length*7919;
    const legacy=play(kickoff,1,seed,false);
    const fine=play(kickoff,2,seed,false);
    const replay=play(kickoff,2,seed,true);
    assert.deepEqual(canonical(fine),canonical(replay));
    rows.push({club:selected.club.id,opponent:opponentId,plan:tactic.id,homeAway,seed,
      documentedPattern:fine.documentedPattern,scheduledEvents:fine.scheduledEvents,
      legacy:{score:legacy.score,xg:legacy.xg,events:legacy.specialistEvents,scheduledChecks:legacy.scheduledChecks},
      fine:{score:fine.score,xg:fine.xg,events:fine.specialistEvents,scheduledChecks:fine.scheduledChecks},restoredIdentically:true});
    console.log("FINE_CLOCK_SET_PIECE_CASE "+JSON.stringify(rows.at(-1)));
  }
}
assert.equal(rows.length,12);
assert.ok(rows.some(r=>r.documentedPattern&&r.fine.events.length>0),"documented specialist control missing");
assert.ok(rows.some(r=>!r.documentedPattern&&r.fine.events.length===0),"generic fallback control missing");
console.log("FINE_CLOCK_ELITESERIEN_SET_PIECES "+JSON.stringify({pairedMatches:rows.length,fullMatchExecutions:rows.length*3,rows,
  basis:"seeded_gameplay_regression_not_empirical_calibration"}));
