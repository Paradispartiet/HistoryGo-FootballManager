import {currentScheduledMatchEvent} from "./football-match-clock-events.js";
import {resolveFinishingActionPhase} from "./football-matchday-finishing-duel.js";
import {resolveTimedLaneInformation} from "./football-matchday-tactical-possession.js";
import {createLocalSpace,createReactiveLocalSpace,chooseReactivePassWindow,resolveReactiveExchange,resolveContinuousPlay} from "./football-matchday-local-space.js";

// A five-minute bucket is an accounting interval, never a ball trajectory.
// All local times below are seconds from ONE explicitly authored source
// event. The episode lives and ends within the same bucket.
const time=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=45;
const fit=(xi,id)=>typeof id==="string"&&id.length>0&&xi.filter(p=>p.playerId===id).length===1&&
  xi.some(p=>p.playerId===id&&p.matchFitKnown===true&&Number.isFinite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100);
const states=(control,playerId,seconds)=>({control,playerId,seconds});

// Retired V18 API: old opt-in saves may still contain evidence, but must
// never use it to assert a carrier or possession in another time bucket.
export function resolveBallHandoff(){return null;}

function seed(source,c,xi){
  if(source.situation==="restart_rule"&&source.status==="play_on"){
    const k=source.evidence.continuation,q=c.continuation;
    if(k?.nextState==="own_control"&&k.nextAttempted===true&&fit(xi,k.controllingPlayerId)){
      const at=Math.max(q.nextReleaseSeconds,q.nextReceiverArrivalSeconds);
      if(time(at))return states("for",k.controllingPlayerId,at);
    }
    if(k?.firstControl==="own_control"&&k.nextAttempted===false&&fit(xi,k.receiverId)&&time(k.firstControlSeconds))
      return states("for",k.receiverId,k.firstControlSeconds);
  }
  if(source.situation==="finishing_duel"&&source.status==="saved"&&source.evidence.side==="against"){
    const k=source.evidence.keeperContinuation;
    if(k?.nextState==="keeper_holds"&&fit(xi,k.keeperId)&&time(k.controlAt))return states("for",k.keeperId,k.controlAt);
    if(k?.nextState==="own_defender_control"&&fit(xi,source.evidence.defenderPlayerId)&&time(k.controlAt))
      return states("for",source.evidence.defenderPlayerId,k.controlAt);
    // Existing keeper model does not contain flight/receipt time for an
    // outlet. Do not infer that a receiver controls it at the release time.
    const outlet=c.openPlayEpisode?.outletReceipt;
    if(k?.nextState==="own_outlet_control"&&fit(xi,k.outletId)&&outlet?.receiverId===k.outletId&&
      [outlet.receiptSeconds,outlet.receiverReadySeconds,outlet.defenderArrivalSeconds].every(time)&&
      outlet.receiptSeconds>k.releaseSeconds&&outlet.receiverReadySeconds<=outlet.receiptSeconds&&
      outlet.defenderArrivalSeconds>outlet.receiptSeconds&&outlet.contact==="controlled")
      return states("for",k.outletId,outlet.receiptSeconds);
  }
  return null;
}
function passOption(p,state,xi,pressure,end,knowledge=null,decision=state.seconds){
  if(!p||!fit(xi,p.receiverId)||p.receiverId===state.playerId||
    !["open","covered","unknown"].includes(p.lane)||!["open","covered","unknown"].includes(p.knownLane)||
    !["clear","offside","unknown"].includes(p.offside)||
    !["controlled","deflected","unknown"].includes(p.defenderContact)||
    ![p.releaseSeconds,p.flightSeconds,p.receiverReadySeconds,p.defenderArrivalSeconds].every(time)||
    p.releaseSeconds<decision||p.flightSeconds<=0)return null;
  const arrival=p.releaseSeconds+p.flightSeconds;
  if(arrival>end||p.defenderArrivalSeconds<state.seconds)return null;
  const knownLane=knowledge??p.knownLane;
  return {...p,knownLane,arrival,available:knownLane==="open"&&p.offside==="clear"&&p.releaseSeconds<pressure};
}
export function resolveLocalBallEpisode(session,source,{rng=Math.random}={}){
  if(session?.matchClockVersion!==2||session.fineClockSpecialistsVersion!==1||!source)return null;
  const scheduled=currentScheduledMatchEvent(session);
  if(!scheduled||scheduled.authoredPeriod!==source.evidence?.period||scheduled.event?.id!==source.evidence.eventId)return null;
  const c=scheduled.event.restartScenario||scheduled.event.finishingScenario,q=c?.openPlayEpisode,xi=session.lineupSnapshot;
  const twoSided=[5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22].includes(q?.version),reactive=q?.version===4||twoSided,spatial=q?.version===3||reactive,policy=q?.version===2||spatial,windows=policy?q.decisionWindows:q?.actions;
  if(![1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22].includes(q?.version)||q.basis!=="authored_scenario"||q.evidence!=="supported"||
    !time(q.endSeconds)||q.endSeconds===0||(!reactive&&(!Array.isArray(windows)||windows.length<1||windows.length>(policy?36:12)))||
    !Array.isArray(xi)||xi.length!==11||new Set(xi.map(p=>p?.playerId)).size!==11)return null;
  let state=seed(source,c,xi);
  if(!state||state.seconds>=q.endSeconds)return null;
  if(twoSided){
    if(q.version>=6&&q.geometry?.looseBallPolicy!=="bounded_ground_roll_v1")return null;
    if(q.version>=7&&q.geometry?.shotPolicy!=="ground_shot_v1")return null;
    if(q.version>=8&&q.geometry?.organizationPolicy!=="complementary_targets_v1")return null;
    if(q.version>=9&&q.geometry?.keeperPolicy!=="reactive_ground_keeper_v1")return null;
    if(q.version>=10&&q.geometry?.shotLedgerPolicy!=="ordered_local_shots_v1")return null;
    if(q.version>=11&&q.geometry?.carryPolicy!=="controlled_ground_carry_v1")return null;
    if(q.version>=12&&q.geometry?.duelPolicy!=="pressure_and_ball_access_v1")return null;
    if(q.version>=13&&q.geometry?.transitionPolicy!=="loss_reaction_v1")return null;
    if(q.version>=14&&q.geometry?.capacityPolicy!=="individual_task_capacity_v1")return null;
    if(q.version>=15&&q.geometry?.continuationPolicy!=="resumable_live_play_v1")return null;
    if(q.version>=16&&q.geometry?.restartPolicy!=="goal_kickoff_v1")return null;
    if(q.version>=17&&q.geometry?.contestPolicy!=="exclusive_ground_access_v1")return null;
    if(q.version>=18&&q.geometry?.throwPolicy!=="whole_ball_short_throw_v1")return null;
    if(q.version>=19&&q.geometry?.goalLinePolicy!=="whole_ball_goal_line_v1")return null;
    if(q.version>=20&&q.geometry?.foulPolicy!=="explicit_holding_v1")return null;
    if(q.version>=21&&q.geometry?.penaltyPolicy!=="law14_ground_penalty_v1")return null;
    if(q.version===22&&q.geometry?.fatiguePolicy!=="action_displacement_load_v1")return null;
    const geometry={...q.geometry,...(q.geometry?.fullMatchPolicy!==undefined?{fullMatchPolicy:undefined}:{}),...(q.version===5?{looseBallPolicy:undefined}:{}),
      ...(q.version<7?{shotPolicy:undefined}:{}),...(q.version<8?{organizationPolicy:undefined}:{}),
      ...(q.version<9?{keeperPolicy:undefined}:{}),...(q.version<10?{shotLedgerPolicy:undefined}:{}),...(q.version<11?{carryPolicy:undefined}:{}),...(q.version<12?{duelPolicy:undefined}:{}),...(q.version<13?{transitionPolicy:undefined}:{}),...(q.version<14?{capacityPolicy:undefined}:{}),...(q.version<15?{continuationPolicy:undefined}:{}),...(q.version<16?{restartPolicy:undefined}:{}),...(q.version<17?{contestPolicy:undefined}:{}),...(q.version<18?{throwPolicy:undefined}:{}),...(q.version<19?{goalLinePolicy:undefined}:{}),...(q.version<20?{foulPolicy:undefined}:{}),...(q.version<21?{penaltyPolicy:undefined}:{}),...(q.version<22?{fatiguePolicy:undefined}:{})};
    const exchange=(q.version>=15?resolveContinuousPlay:resolveReactiveExchange)(geometry,xi,state,q.endSeconds,
      {rng,planId:source.planId,eventId:scheduled.event.id,period:scheduled.authoredPeriod,
        ...(q.version>=15?{continuitySeed:JSON.stringify([session.id,scheduled.event.id,scheduled.authoredPeriod,session.timeline.length])}:{})});
    if(!exchange)return null;
    return {basis:"authored_local_episode_seconds_not_tracking",policyVersion:q.version,segment:session.timeline.length,
      sourceEventId:scheduled.event.id,initial:state,...exchange,finish:exchange.finish??null,
      durationSeconds:exchange.terminal.seconds,randomDraws:q.version>=10?
        exchange.shots.reduce((sum,f)=>sum+f.evidence.randomDraws,0):exchange.finish?.evidence.randomDraws??0,nextBucketControl:"unknown"};
  }
  let space=reactive?createReactiveLocalSpace(q.geometry,xi,state.seconds,q.endSeconds,state.playerId):
    spatial?createLocalSpace(q.geometry,xi,state.seconds,q.endSeconds):null;
  if(spatial&&(!space||!space.pos(state.playerId,state.seconds)))return null;
  const initial={...state},actions=[];
  let finish=null,stop="actions_exhausted";
  for(let i=0;i<12;i++){
    // V2 windows are conditional alternatives, not a predetermined chain.
    // Only a unique cue for the actual state at the actual instant may act.
    // Different receipt/defence outcomes can activate different windows.
    if(!policy&&i>=windows.length)break;
    if(reactive&&state.control!=="for"){stop="unresolved_ball_contact";break;}
    const generated=reactive?chooseReactivePassWindow(space,q.geometry,xi,state,q.endSeconds):null;
    if(reactive&&!generated){stop="no_known_pass_window";break;}
    const matches=reactive?[generated]:policy?windows.filter(w=>w?.atSeconds===state.seconds&&w.control===state.control&&
      (state.control!=="for"||w.carrierId===state.playerId)):[windows[i]];
    if(policy&&matches.length!==1){stop=matches.length?"ambiguous_decision":"no_current_decision";break;}
    const a=matches[0];
    if(a?.atSeconds!==state.seconds||state.seconds>=q.endSeconds){stop="unresolved_time_gap";break;}
    const before={...state};
    if(a.kind==="regain"&&["against","loose"].includes(state.control)){
      if(!fit(xi,a.recovererId)||!["controlled","deflected","unknown"].includes(a.recoveryContact)||
        ![a.arrivalSeconds,a.opponentReleaseSeconds].every(time)||
        Math.min(a.arrivalSeconds,a.opponentReleaseSeconds)<=state.seconds||
        Math.max(a.arrivalSeconds,a.opponentReleaseSeconds)>q.endSeconds){stop="invalid_regain";break;}
      const at=Math.min(a.arrivalSeconds,a.opponentReleaseSeconds);
      state=a.arrivalSeconds<a.opponentReleaseSeconds&&a.recoveryContact==="controlled"?states("for",a.recovererId,at):
        a.arrivalSeconds===a.opponentReleaseSeconds||
        (a.arrivalSeconds<a.opponentReleaseSeconds&&a.recoveryContact==="deflected")?states("loose",null,at):states("unknown",null,at);
      actions.push({kind:"regain",before,after:{...state},arrivalSeconds:a.arrivalSeconds,
        opponentReleaseSeconds:a.opponentReleaseSeconds,recoveryContact:a.recoveryContact});
      continue;
    }
    if(state.control!=="for"||a.carrierId!==state.playerId){stop="no_confirmed_carrier";break;}
    if(a.kind==="pass"){
      // V3: pressure follows the shared moving carrier and defenders;
      // no authored "open lane" or arrival-time override.
      const pressure=spatial?(space.pressure(state.playerId,state.seconds,q.endSeconds)??q.endSeconds):a.pressureSeconds;
      if(!time(pressure)||pressure<state.seconds){stop="invalid_pressure";break;}
      let information=null,decision=state.seconds;
      if(policy){
        decision=a.decisionSeconds;
        if(!time(decision)||decision<state.seconds||decision>=pressure||
          !["forward","sideways","backwards"].includes(a.orientation)){
          stop="invalid_orientation_or_decision";break;
        }
        let cues=a.information;
        if(spatial){
          if(!cues||!Array.isArray(cues.events)){stop="invalid_information";break;}
          // A signal remains a message, not proof of reality. A scan is
          // constrained to geometry actually present at its timestamp.
          cues={...cues,events:cues.events.filter(e=>e?.seconds>=state.seconds).map(e=>{
            if(e.kind!=="scan"||e.actorId!==state.playerId||e.recipientId!==state.playerId)return e;
            const target=e.lane==="forward"?a.forward?.target:e.lane==="support"?a.support?.target:null;
            return {...e,state:space.observe(state.playerId,target,e.seconds)??"unknown"};
          })};
        }
        information=resolveTimedLaneInformation(cues,{carrierId:state.playerId,
          recipientByLane:{forward:a.forward?.receiverId,support:a.support?.receiverId},decisionSeconds:decision,maxSeconds:45});
        if(!information){stop="invalid_information";break;}
      }
      const prepare=(p,knowledge)=>{
        if(!spatial)return passOption(p,state,xi,pressure,q.endSeconds,knowledge,decision);
        if(!p||!time(p.releaseSeconds)||!time(p.flightSeconds)||p.flightSeconds<=0||
          p.releaseSeconds<decision||p.releaseSeconds+p.flightSeconds>q.endSeconds)return null;
        const geometry=space.evaluatePass(state.playerId,p.receiverId,p.target,p.releaseSeconds,p.releaseSeconds+p.flightSeconds);
        if(!geometry)return null;
        // A contact at the exact arrival is contested, not automatic
        // opponent possession. A controlled touch is explicit evidence.
        const actualLane=geometry.firstContact&&geometry.firstContact.seconds<geometry.arrivalSeconds?"covered":"open";
        const option=passOption({...p,lane:actualLane,knownLane:knowledge??"unknown",
          receiverReadySeconds:geometry.receiverReady?geometry.arrivalSeconds:q.endSeconds,
          defenderArrivalSeconds:geometry.firstContact?.seconds??q.endSeconds},
          state,xi,pressure,q.endSeconds,knowledge,decision);
        return option?{...option,geometry}:null;
      };
      const forward=prepare(a.forward,information?.lanes.forward.state),
        support=prepare(a.support,information?.lanes.support.state);
      if((!reactive&&(!forward||!support))||
        (forward&&support&&forward.receiverId===support.receiverId)){stop="invalid_options";break;}
      const chosen=forward?.available&&(!policy||a.orientation!=="backwards")?forward:support?.available?support:null;
      if(!chosen){stop="no_known_pass_window";break;}
      // Once released, no retry of the support alternative. Receiver
      // must actually be ready at arrival and win the defensive race.
      const opponent=chosen.defenderArrivalSeconds;
      const received=chosen.lane==="open"&&(spatial?chosen.geometry.receiverReady&&chosen.geometry.firstContact===null:
        chosen.receiverReadySeconds<=chosen.arrival&&opponent>chosen.arrival);
      const defensiveContact=chosen.lane==="covered"||opponent<chosen.arrival;
      const contactAt=Math.max(chosen.releaseSeconds,Math.min(opponent,chosen.arrival));
      state=received?states("for",chosen.receiverId,chosen.arrival):
        defensiveContact?states(chosen.defenderContact==="controlled"?"against":
          chosen.defenderContact==="deflected"?"loose":"unknown",null,contactAt):
        states(chosen.lane==="unknown"?"unknown":"loose",null,chosen.arrival);
      actions.push({kind:"pass",route:chosen===forward?"forward":"support",before,options:[forward,support].filter(Boolean),
        ...(reactive?{movement:{basis:space.basis,presser:space.presser,targets:space.targets}}:{}),
        ...(information?{decisionSeconds:decision,orientation:a.orientation,information}:{}),
        ...(spatial?{pressureSeconds:pressure,ballPosition:received?chosen.geometry.target:chosen.geometry.contactPoint}:{}),
        after:{...state},result:received?"received":state.control==="against"?"intercepted":state.control==="loose"?"contested":"unresolved"});
      if(reactive&&received&&state.seconds<q.endSeconds){
        // Replan from the exact positions reached at this receipt, not
        // from the initial formation or a hypothetical alternate branch.
        const next=createReactiveLocalSpace(q.geometry,xi,state.seconds,q.endSeconds,state.playerId,space);
        if(!next){stop="invalid_reactive_state";break;}
        space=next;
      }
      continue;
    }
    if(a.kind==="retain"){
      if(!time(a.untilSeconds)||a.untilSeconds<=state.seconds||a.untilSeconds>q.endSeconds||
        !time(a.pressureSeconds)||a.pressureSeconds<state.seconds||
        !time(a.shieldUntilSeconds)||!["won","contested","unknown"].includes(a.challenge)){stop="invalid_retention";break;}
      if(a.pressureSeconds>a.untilSeconds||a.shieldUntilSeconds>=a.untilSeconds)state=states("for",state.playerId,a.untilSeconds);
      else state=states(a.challenge==="won"?"against":a.challenge==="contested"?"loose":"unknown",null,a.pressureSeconds);
      actions.push({kind:"retain",before,after:{...state},pressureSeconds:a.pressureSeconds,shieldUntilSeconds:a.shieldUntilSeconds});
      continue;
    }
    if(a.kind==="finish"){
      if(!time(a.contactSeconds)||a.contactSeconds<=state.seconds||a.contactSeconds>q.endSeconds||
        !a.duel||a.duel.side!=="for"||a.duel.actorPlayerId!==state.playerId){stop="invalid_finish";break;}
      finish=resolveFinishingActionPhase({...a.duel,period:scheduled.authoredPeriod,ballControl:"controlled"},xi,source.planId,
        {rng,eventId:scheduled.event.id,period:scheduled.authoredPeriod});
      if(!finish){stop="invalid_finish";break;}
      state=states("unknown",null,a.contactSeconds);
      actions.push({kind:"finish",before,after:{...state},result:finish.status});
      stop=finish.evidence.duelShot?"shot":"unresolved_finish";break;
    }
    stop="unsupported_action";break;
  }
  return {basis:"authored_local_episode_seconds_not_tracking",...(policy?{policyVersion:q.version}:{}),segment:session.timeline.length,
    sourceEventId:scheduled.event.id,initial,actions,terminal:state,stop,finish,
    durationSeconds:state.seconds,randomDraws:finish?.evidence.randomDraws||0,
    // Stored only as history. No outgoing state at the next clock bucket.
    nextBucketControl:"unknown"};
}
