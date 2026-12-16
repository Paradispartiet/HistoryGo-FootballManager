import { currentScheduledMatchEvent } from "./football-match-clock-events.js";
// Fotballboka: v2_keeper_live_command, v2_keeper_duel_read,
// v2_attacker_keeper_response. Authored scenario, not tracking.
// All quality values are provisional game priors, not empirical xG.
const id=x=>typeof x==="string"&&x.trim().length>0;
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const round=x=>Math.round(x*100)/100;
export function validFinishingDuel(c,lineup){
  if(c?.basis!=="authored_scenario"||c.evidence!=="supported"||![0,2].includes(c.period)||
    !["for","against"].includes(c.side)||c.openPlay!==true||
    !["controlled","loose"].includes(c.ballControl)||
    !["central","angled"].includes(c.angle)||!["near","medium"].includes(c.distance)||
    !["none","closing","blocking"].includes(c.defenderPressure)||
    !["set","closing","committed"].includes(c.keeperState)||
    !["open","closed"].includes(c.shotAccess)||!["open","closed"].includes(c.lobAccess)||
    !["open","closed"].includes(c.roundAccess)||!["open","closed"].includes(c.passAccess)||
    !["open","closed"].includes(c.retentionAccess)||!id(c.actorPlayerId))return false;
  if(c.side==="for"){
    if(c.defenderPlayerId!==null)return false;
    if(c.passAccess==="open"?(!id(c.supportPlayerId)||c.supportPlayerId===c.actorPlayerId):c.supportPlayerId!==null)return false;
  }else{
    // Only our keeper and defender are identified against us; opponent
    // attackers remain anonymous. No guessed opposing player identities.
    if(c.supportPlayerId!==null||!id(c.defenderPlayerId)||c.defenderPlayerId===c.actorPlayerId)return false;
  }
  if(lineup===undefined)return true;
  if(!Array.isArray(lineup)||lineup.length!==11||new Set(lineup.map(p=>p?.playerId)).size!==11)return false;
  const byId=new Map(lineup.map(p=>[p.playerId,p]));
  const eligible=(x,gk)=>{const p=byId.get(x);return p&&id(p.roleId)&&p.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100&&(gk?p.position==="GK":p.position!=="GK");};
  return eligible(c.actorPlayerId,c.side==="against")&&
    (c.supportPlayerId===null||eligible(c.supportPlayerId,false))&&
    (c.defenderPlayerId===null||eligible(c.defenderPlayerId,false));
}
export function chooseFinishingAction(c){
  if(c.ballControl!=="controlled")return "no_control";
  // No automatic shot merely because the ball is near goal.
  if(c.keeperState==="closing"&&c.lobAccess==="open"&&c.defenderPressure==="none")return "lob";
  if(c.keeperState==="committed"&&c.roundAccess==="open"&&c.defenderPressure!=="blocking")return "round_keeper";
  if(c.shotAccess==="open"&&c.defenderPressure!=="blocking")return "early_shot";
  if(c.passAccess==="open")return "square_pass";
  if(c.retentionAccess==="open")return "retain";
  return "no_window";
}
// One local continuation after our goalkeeper saves. Scenario timings are
// authored inputs, not measured reactions or historical player attributes.
function resolveKeeperContinuation(c,lineup){
  const k=c.keeperContinuation;
  if(c.side!=="against"||k?.version!==1||k.basis!=="authored_scenario"||k.evidence!=="supported"||
    k.keeperId!==c.actorPlayerId||!["catchable","parry_only"].includes(k.contact)||
    !["hold","parry"].includes(k.technique)||
    !["safe","dangerous"].includes(k.parryZone)||
    ![k.keeperRecoverySeconds,k.attackerArrivalSeconds,k.defenderArrivalSeconds,k.releaseSeconds,k.outletArrivalSeconds]
      .every(v=>finite(v)&&v>=0&&v<=20)||
    !["open","closed"].includes(k.outletLane)||!id(k.outletId)||k.outletId===k.keeperId||
    !lineup.some(p=>p.playerId===k.outletId&&p.position!=="GK"&&p.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100))return null;
  const held=k.contact==="catchable"&&k.technique==="hold";
  const earliest=Math.min(k.keeperRecoverySeconds,k.defenderArrivalSeconds,k.attackerArrivalSeconds);
  // Ties are contested, not automatically won by the keeper.
  const recovery=held?"keeper_control":k.keeperRecoverySeconds<Math.min(k.defenderArrivalSeconds,k.attackerArrivalSeconds)?"keeper_control":
    k.defenderArrivalSeconds<Math.min(k.keeperRecoverySeconds,k.attackerArrivalSeconds)?"defender_control":
    k.attackerArrivalSeconds<Math.min(k.keeperRecoverySeconds,k.defenderArrivalSeconds)?"opponent_control":"contested";
  const controlAt=held?0:earliest;
  const distributed=recovery==="keeper_control"&&k.releaseSeconds>=controlAt&&
    k.outletArrivalSeconds<=k.releaseSeconds&&k.outletLane==="open";
  const nextState=distributed?"own_outlet_control":recovery==="keeper_control"?"keeper_holds":
    recovery==="defender_control"?"own_defender_control":recovery==="opponent_control"?"opponent_rebound_control":"loose_ball";
  return {basis:"authored_keeper_continuation_not_tracking",keeperId:k.keeperId,
    contact:k.contact,technique:k.technique,saveType:held?"held":"parried",parryZone:held?null:k.parryZone,
    keeperRecoverySeconds:k.keeperRecoverySeconds,defenderArrivalSeconds:k.defenderArrivalSeconds,
    attackerArrivalSeconds:k.attackerArrivalSeconds,recovery,controlAt,
    outletId:k.outletId,outletArrivalSeconds:k.outletArrivalSeconds,releaseSeconds:k.releaseSeconds,
    outletLane:k.outletLane,distributed,nextState,extraRandomDraws:0,additionalShot:false};
}

export function resolveFinishingDuel(session,{rng=Math.random}={}){
  if(session?.causalFinishingDuelVersion!==1)return null;
  const scheduled=currentScheduledMatchEvent(session);
  if(!scheduled)return null;
  const period=scheduled.authoredPeriod;
  const e=scheduled.event,c=e?.finishingScenario;
  if(e?.id!=="finishing_duel_scenario"||c?.period!==period||
    !Array.isArray(session.lineupSnapshot)||!validFinishingDuel(c,session.lineupSnapshot))return null;
  const planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  if(!planId)return null;
  return resolveFinishingActionPhase(c,session.lineupSnapshot,planId,{rng,eventId:e.id,period});
}
// Shared shot owner: the scheduled duel and an actual local episode use
// the same decision, quality and single outcome draw.
export function resolveFinishingActionPhase(c,lineup,planId,{rng=Math.random,eventId,period}={}){
  if(!planId||!Array.isArray(lineup)||!validFinishingDuel(c,lineup)||c.period!==period)return null;
  const action=chooseFinishingAction(c);
  const isShot=["early_shot","lob","round_keeper"].includes(action);
  // A square pass is a distinct next action, not a confirmed recipient shot.
  let shot=null;
  if(isShot){
    const base={early_shot:.28,lob:.34,round_keeper:.48}[action];
    const quality=round(clamp(base+(c.distance==="near" ? .08 : -.08)+(c.angle==="central" ? .05 : -.08)
      +(c.defenderPressure==="closing" ? -.10 : 0)+(c.keeperState==="set" ? -.08 : 0),.05,.75));
    const draw=rng();if(!finite(draw))return null;
    const roll=clamp(draw,0,.999999999);
    const saveShare=c.keeperState==="set" ? .70 : c.keeperState==="closing" ? .50 : .35;
    const outcome=roll<quality?"goal":roll<quality+(1-quality)*saveShare?"saved":"missed";
    shot={side:c.side,quality,scored:outcome==="goal",outcome,
      shooterPlayerId:c.side==="for"?c.actorPlayerId:null};
  }
  const keeperContinuation=shot?.outcome==="saved"?resolveKeeperContinuation(c,lineup):null;
  const status=shot?.outcome||action;
  const cause=({early_shot:"Angriperen velger tidlig skudd.",lob:"Angriperen velger lobb over keeper i utrusning.",
    round_keeper:"Angriperen utnytter åpningen rundt keeper.",square_pass:"Angriperen velger pasning på tvers; neste avslutning er ikke bekreftet.",
    retain:"Angriperen beholder ballen.",no_control:"Ballkontroll mangler; ingen avslutning.",
    no_window:"Ingen kjent gjennomførbar avslutning eller støttepasning."})[action];
  const outcomeText=shot?({goal:"Mål.",saved:"Keeper redder.",missed:"Skuddet bommer."})[shot.outcome]:"Ingen ny skuddhendelse.";
  return {version:6,situation:"finishing_duel",planId,route:action,status,side:shot?.side||null,
    probability:shot?.quality||0,xgDeltaFor:shot?.side==="for"?shot.quality:0,
    xgDeltaAgainst:shot?.side==="against"?shot.quality:0,cause:cause+" "+outcomeText,
    steps:[{order:1,action:"Vurder ballkontroll, forsvarspress og keeperberedskap",result:"completed"},
      {order:2,action:cause,result:action},{order:3,action:outcomeText,result:status},
      ...(keeperContinuation?[{order:4,action:"Avgjør kontroll etter redningen",result:keeperContinuation.recovery},
        {order:5,action:"Avgjør neste lokale balltilstand",result:keeperContinuation.nextState}]:[])],
    evidence:{basis:"authored_finishing_duel_game_prior_not_observed",eventId,period,
      side:c.side,action,ballControl:c.ballControl,angle:c.angle,distance:c.distance,
      defenderPressure:c.defenderPressure,keeperState:c.keeperState,actorPlayerId:c.actorPlayerId,
      supportPlayerId:c.supportPlayerId,defenderPlayerId:c.defenderPlayerId,
      ...(keeperContinuation?{keeperContinuation}:{}),
      duelShot:shot,eventCount:1,randomDraws:shot?1:0}};
}
export function createDuelChance(phase,range){
  const shot=phase?.situation==="finishing_duel"?phase.evidence.duelShot:null;
  if(!shot)return null;
  return {minute:Math.round((range.from+range.to)/2),side:shot.side,quality:shot.quality,scored:shot.scored,
    detail:shot.scored?"MÅL":shot.outcome==="saved"?"Keeper redder":shot.outcome==="blocked"?"Avslutning blokkert":"Avslutning utenfor",
    duelShot:true,duelShooterId:shot.shooterPlayerId,
    tacticalMoment:{kind:"finishing_duel",label:"Avslutningsduell",basis:"simulated_finishing_duel",observed:false,
      side:shot.side,planId:phase.planId,status:shot.outcome,description:phase.cause,
      cause:phase.cause,steps:phase.steps,keyAction:phase.steps[1].action,xgDelta:shot.quality}};
}
