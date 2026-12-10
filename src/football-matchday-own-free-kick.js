import { currentScheduledMatchEvent } from "./football-match-clock-events.js";
// Fotballboka 2.0 – own free-kick variants in one existing match period.
// Explicit game scenarios, not tracking or measured set-piece ability.
import { resolveRestartRule } from "./football-matchday-restart-rules.js";
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const clamp=v=>Math.max(.12,Math.min(.82,v));
const round=v=>Math.round(v*1000)/1000;
const id=v=>typeof v==="string"&&v.trim().length>0;
export function validOwnFreeKickScenario(c,lineup){
  if(c?.basis!=="authored_scenario"||c.evidence!=="supported"||![0,2].includes(c.period)||
    !["direct_free_kick","indirect_free_kick"].includes(c.kind)||
    !["direct_shot","cross","short"].includes(c.variant)||
    !["central","half_space","wide"].includes(c.location)||
    !["open","closed"].includes(c.deliveryAccess)||
    !["open","contested","closed"].includes(c.targetAccess)||
    !["ready","exposed"].includes(c.restDefence)||
    !["open","closed"].includes(c.counterOutlet)||
    !Array.isArray(c.safetyPlayerIds)||c.safetyPlayerIds.length!==2)return false;
  const direct=c.variant==="direct_shot";
  if(direct&&(c.kind!=="direct_free_kick"||c.targetPlayerId!==null||
    c.linkPlayerId!==null||!["open","partially_blocked","blocked"].includes(c.wallAccess)||
    !["set","moving","screened"].includes(c.keeperReadiness)||
    !["near","medium","long"].includes(c.distanceBand)))return false;
  if(!direct&&(c.wallAccess!==null||c.keeperReadiness!==null||c.distanceBand!==null||
    !id(c.targetPlayerId)||c.variant==="short"&&!id(c.linkPlayerId)||
    c.variant==="cross"&&c.linkPlayerId!==null))return false;
  const rule=resolveRestartRule(c.rule);
  // The scenario has explicit referee confirmation of a lawful start.
  // Indirect routines require a separate target (or link and target).
  // No direct shot path for an indirect kick.
  if(rule?.status!=="play_on"||rule.kind!==c.kind||rule.side!=="for")return false;
  const ids=[c.takerPlayerId,...c.safetyPlayerIds,
    ...(!direct?[c.targetPlayerId]:[]),...(c.variant==="short"?[c.linkPlayerId]:[])];
  if(!ids.every(id)||new Set(ids).size!==ids.length)return false;
  if(lineup===undefined)return true;
  if(!Array.isArray(lineup)||lineup.length!==11||new Set(lineup.map(p=>p?.playerId)).size!==11||
    !lineup.every(p=>id(p?.playerId)&&id(p.roleId)&&p.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100))return false;
  const byId=new Map(lineup.map(p=>[p.playerId,p]));
  if(ids.some(x=>!byId.has(x)||byId.get(x).position==="GK"))return false;
  return c.safetyPlayerIds.every(x=>["CB","DM","CM","LB","RB","WB","LWB","RWB"].includes(byId.get(x).position));
}
export function resolveOwnFreeKick(session,{rng=Math.random}={}){
  if(session?.causalOwnFreeKickVersion!==1)return null;
  const scheduled=currentScheduledMatchEvent(session);
  if(!scheduled)return null;
  const period=scheduled.authoredPeriod;
  const event=scheduled.event,c=event?.freeKickScenario;
  if(event?.id!=="own_free_kick_scenario"||c?.period!==period||
    !Array.isArray(session.lineupSnapshot)||!validOwnFreeKickScenario(c,session.lineupSnapshot))return null;
  const planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  const {restDefenseScore,balanceScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(!planId||![restDefenseScore,balanceScore].every(x=>finite(x)&&x>=0&&x<=100))return null;
  const byId=new Map(session.lineupSnapshot.map(p=>[p.playerId,p]));
  const fit=x=>byId.get(x).matchScore;
  const direct=c.variant==="direct_shot";
  const executionFit=c.variant==="short"?(fit(c.takerPlayerId)+fit(c.linkPlayerId))/2:fit(c.takerPlayerId);
  const wallPenalty=direct&&c.wallAccess==="partially_blocked" ? .12 : 0;
  const delivery=c.deliveryAccess==="closed"||(direct&&c.wallAccess==="blocked")?0:
    clamp(.58+(executionFit-65)*.004-wallPenalty);
  // These are access/continuation gates, not the probability of scoring.
  // Role fit is a bounded game proxy, not a sourced free-kick skill.
  const distanceAdjustment=direct?({near:.08,medium:0,long:-.12})[c.distanceBand]:0;
  const angleAdjustment=direct?({central:.04,half_space:0,wide:-.08})[c.location]:0;
  const keeperAdjustment=direct?({set:-.08,moving:.04,screened:.08})[c.keeperReadiness]:0;
  const accessAdjustment=c.targetAccess==="open" ? .08 : -.08;
  const target=c.targetAccess==="closed"?0:direct?
    clamp(.45+distanceAdjustment+angleAdjustment+keeperAdjustment+accessAdjustment):
    clamp(.46+(fit(c.targetPlayerId)-65)*.004+accessAdjustment);
  const safetyFit=c.safetyPlayerIds.reduce((n,x)=>n+fit(x),0)/2;
  const counter=c.counterOutlet==="closed"||c.restDefence==="ready"?0:
    clamp(.38-(safetyFit-65)*.003-(restDefenseScore-65)*.004-(balanceScore-65)*.002);
  const draw=rng();if(!finite(draw))return null;
  const roll=Math.max(0,Math.min(.999999999,draw));
  const threatWeight=delivery*target;
  const counterWeight=(1-threatWeight)*counter;
  const threat=roll<threatWeight;
  const escaped=!threat&&roll<threatWeight+counterWeight;
  const status=threat?direct?"direct_shot_window":"receiving_window":escaped?"counterattack_against":"contained";
  const side=threat?"for":escaped?"against":null;
  const cause=threat?direct?"Frisparket får et simulert skuddvindu gjennom muren og keeperdekningen.":
    "Den avtalte pasningsveien gir et simulert mottaks- og avslutningsvindu.":
    escaped?"Frisparket avverges, og motstanderen utnytter den beskrevne kontringsutveien.":"Frisparket gir ingen ekstra farlig handling.";
  const actions=[
    {action:"Regelmotoren bekrefter lovlig igangsetting",result:"completed"},
    {action:direct?"Skuddveien forbi muren vurderes":c.variant==="cross"?"Innlegg mot avtalt mottaker vurderes":"Kort kombinasjon via separat mellomledd vurderes",result:delivery===0?"blocked":threat?"simulated_available":"not_confirmed"},
    {action:direct?"Avstand, vinkel og keeperens beredskap vurderes":"Mottakerens tilgang til avslutningsrom vurderes",result:delivery===0?"not_reached":threat?"simulated_available":"not_confirmed"},
    {action:"Ved avverget angrep vurderes kontringsutvei og sikring",result:threat?"not_reached":escaped?"chance_window":"contained"}];
  return {version:6,situation:"own_free_kick",planId,route:c.variant,status,side,probability:round(threatWeight),
    xgDeltaFor:threat?(direct ? .06 : .08):0,xgDeltaAgainst:escaped ? .08 : 0,cause,
    steps:actions.map((s,i)=>({...s,order:i+1})),
    evidence:{basis:"authored_free_kick_game_heuristic_not_observed",eventId:event.id,period,
      rule:resolveRestartRule(c.rule),variant:c.variant,location:c.location,distanceBand:c.distanceBand,
      wallAccess:c.wallAccess,keeperReadiness:c.keeperReadiness,targetAccess:c.targetAccess,
      deliveryAccess:c.deliveryAccess,takerPlayerId:c.takerPlayerId,targetPlayerId:c.targetPlayerId,
      linkPlayerId:c.linkPlayerId,safetyPlayerIds:[...c.safetyPlayerIds],restDefence:c.restDefence,counterOutlet:c.counterOutlet,
      deliveryProbability:round(delivery),conditionalTargetProbability:round(target),
      conditionalCounterProbability:round(counter),threatWeight:round(threatWeight),counterWeight:round(counterWeight),
      eventCount:1,randomDraws:1}};
}
export function annotateOwnFreeKickChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="own_free_kick"||!phase.side)return chances;
  const i=chances.findIndex(c=>c.side===phase.side);if(i<0)return chances;
  return chances.map((c,j)=>j===i?{...c,tacticalMoment:{kind:"own_free_kick",
    label:phase.side==="against"?"Kontring etter frispark":"Eget frispark",description:phase.cause,
    cause:phase.cause,steps:phase.steps,side:phase.side,planId:phase.planId,
    status:phase.side==="for"?"advantage":"countered",observed:false,basis:"simulated_own_free_kick_scenario",
    keyAction:phase.steps[phase.side==="against"?3:2].action,
    xgDelta:phase.side==="for"?phase.xgDeltaFor:phase.xgDeltaAgainst}}:c);
}
