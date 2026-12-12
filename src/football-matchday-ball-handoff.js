import {currentScheduledMatchEvent} from "./football-match-clock-events.js";
import {resolveFinishingActionPhase} from "./football-matchday-finishing-duel.js";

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
    if(k?.nextState==="own_outlet_control"&&fit(xi,k.outletId)&&time(c.openPlayEpisode?.outletReceiptSeconds)&&
      c.openPlayEpisode.outletReceiptSeconds>k.releaseSeconds)
      return states("for",k.outletId,c.openPlayEpisode.outletReceiptSeconds);
  }
  return null;
}
function passOption(p,state,xi,pressure,end){
  if(!p||!fit(xi,p.receiverId)||p.receiverId===state.playerId||
    !["open","covered","unknown"].includes(p.lane)||!["open","covered","unknown"].includes(p.knownLane)||
    !["clear","offside","unknown"].includes(p.offside)||
    ![p.releaseSeconds,p.flightSeconds,p.receiverReadySeconds,p.defenderArrivalSeconds].every(time)||
    p.releaseSeconds<state.seconds||p.flightSeconds<=0)return null;
  const arrival=p.releaseSeconds+p.flightSeconds;
  if(arrival>end||p.defenderArrivalSeconds<state.seconds)return null;
  return {...p,arrival,available:p.knownLane==="open"&&p.offside==="clear"&&p.releaseSeconds<pressure};
}
export function resolveLocalBallEpisode(session,source,{rng=Math.random}={}){
  if(session?.matchClockVersion!==2||session.fineClockSpecialistsVersion!==1||!source)return null;
  const scheduled=currentScheduledMatchEvent(session);
  if(!scheduled||scheduled.authoredPeriod!==source.evidence?.period||scheduled.event?.id!==source.evidence.eventId)return null;
  const c=scheduled.event.restartScenario||scheduled.event.finishingScenario,q=c?.openPlayEpisode,xi=session.lineupSnapshot;
  if(q?.version!==1||q.basis!=="authored_scenario"||q.evidence!=="supported"||
    !time(q.endSeconds)||q.endSeconds===0||!Array.isArray(q.actions)||q.actions.length<1||q.actions.length>12||
    !Array.isArray(xi)||xi.length!==11||new Set(xi.map(p=>p?.playerId)).size!==11)return null;
  let state=seed(source,c,xi);
  if(!state||state.seconds>=q.endSeconds)return null;
  const initial={...state},actions=[];
  let finish=null,stop="actions_exhausted";
  for(const a of q.actions){
    // No jump across an unmodelled interval: the next decision must
    // start when the preceding receipt/duel actually ends.
    if(a?.atSeconds!==state.seconds||state.seconds>=q.endSeconds){stop="unresolved_time_gap";break;}
    const before={...state};
    if(a.kind==="regain"&&["against","loose"].includes(state.control)){
      if(!fit(xi,a.recovererId)||![a.arrivalSeconds,a.opponentReleaseSeconds].every(time)||
        Math.min(a.arrivalSeconds,a.opponentReleaseSeconds)<=state.seconds||
        Math.max(a.arrivalSeconds,a.opponentReleaseSeconds)>q.endSeconds){stop="invalid_regain";break;}
      const at=Math.min(a.arrivalSeconds,a.opponentReleaseSeconds);
      state=a.arrivalSeconds<a.opponentReleaseSeconds?states("for",a.recovererId,at):
        a.arrivalSeconds===a.opponentReleaseSeconds?states("loose",null,at):states("against",null,at);
      actions.push({kind:"regain",before,after:{...state},arrivalSeconds:a.arrivalSeconds,opponentReleaseSeconds:a.opponentReleaseSeconds});
      continue;
    }
    if(state.control!=="for"||a.carrierId!==state.playerId){stop="no_confirmed_carrier";break;}
    if(a.kind==="pass"){
      if(!time(a.pressureSeconds)||a.pressureSeconds<state.seconds){stop="invalid_pressure";break;}
      const forward=passOption(a.forward,state,xi,a.pressureSeconds,q.endSeconds),
        support=passOption(a.support,state,xi,a.pressureSeconds,q.endSeconds);
      if(!forward||!support||forward.receiverId===support.receiverId){stop="invalid_options";break;}
      const chosen=forward.available?forward:support.available?support:null;
      if(!chosen){stop="no_known_pass_window";break;}
      // Once released, no retry of the support alternative. Receiver
      // must actually be ready at arrival and win the defensive race.
      const opponent=chosen.defenderArrivalSeconds;
      const received=chosen.lane==="open"&&chosen.receiverReadySeconds<=chosen.arrival&&opponent>chosen.arrival;
      const intercepted=chosen.lane==="covered"||opponent<chosen.arrival;
      state=received?states("for",chosen.receiverId,chosen.arrival):
        intercepted?states("against",null,Math.max(chosen.releaseSeconds,Math.min(opponent,chosen.arrival))):
        states("loose",null,chosen.arrival);
      actions.push({kind:"pass",route:chosen===forward?"forward":"support",before,options:[forward,support],
        after:{...state},result:received?"received":intercepted?"intercepted":"contested"});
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
  return {basis:"authored_local_episode_seconds_not_tracking",segment:session.timeline.length,
    sourceEventId:scheduled.event.id,initial,actions,terminal:state,stop,finish,
    durationSeconds:state.seconds,randomDraws:finish?.evidence.randomDraws||0,
    // Stored only as history. No outgoing state at the next clock bucket.
    nextBucketControl:"unknown"};
}
