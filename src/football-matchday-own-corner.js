import { currentScheduledMatchEvent } from "./football-match-clock-events.js";
// Fotballboka 2.0. Authored match scenario, not real tracking or inferred skills.
// One scheduled own-corner phase. Probability weights and prices are gameplay
// heuristics, not empirical corner conversion rates.
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const clamp=v=>Math.max(.12,Math.min(.82,v));
const rounded=v=>Math.round(v*1000)/1000;
const id=v=>typeof v==="string"&&v.trim().length>0;
export function validOwnCornerScenario(cue,lineup){
  if(cue?.basis!=="authored_scenario"||cue.evidence!=="supported"||
    cue.restart!=="corner"||![0,2].includes(cue.period)||
    !["near_post","far_post","flick_on","short"].includes(cue.variant)||
    !["near","central","far"].includes(cue.targetZone)||
    !["direct","crossing"].includes(cue.runPattern)||
    !["open","blocked"].includes(cue.deliveryAccess)||
    !["open","contested","closed"].includes(cue.targetAccess)||
    !["open","closed"].includes(cue.reboundAccess)||
    !["open","closed"].includes(cue.counterOutlet)||
    !["ready","exposed"].includes(cue.restDefence)||
    !Array.isArray(cue.safetyPlayerIds)||cue.safetyPlayerIds.length!==2)return false;
  const linked=["flick_on","short"].includes(cue.variant);
  if(cue.variant==="near_post"&&cue.targetZone!=="near"||
    cue.variant==="far_post"&&cue.targetZone!=="far"||
    linked&&!id(cue.linkPlayerId)||!linked&&cue.linkPlayerId!==null)return false;
  const ids=[cue.takerPlayerId,cue.targetPlayerId,cue.reboundPlayerId,...cue.safetyPlayerIds,
    ...(linked?[cue.linkPlayerId]:[])];
  if(!ids.every(id)||new Set(ids).size!==ids.length)return false;
  if(lineup===undefined)return true;
  if(!Array.isArray(lineup)||lineup.length!==11||new Set(lineup.map(p=>p?.playerId)).size!==11||
    !lineup.every(p=>id(p?.playerId)&&id(p.roleId)&&p.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100))return false;
  const players=new Map(lineup.map(p=>[p.playerId,p]));
  if(ids.some(x=>!players.has(x)||players.get(x).position==="GK"))return false;
  if(!["DM","CM","AM","LB","RB","WB","LWB","RWB"].includes(players.get(cue.reboundPlayerId).position))return false;
  if(!cue.safetyPlayerIds.every(x=>["CB","DM","CM","LB","RB","WB","LWB","RWB"].includes(players.get(x).position)))return false;
  return true;
}

export function resolveOwnCorner(session,{rng=Math.random}={}){
  if(session?.causalOwnCornerVersion!==1)return null;
  const scheduled=currentScheduledMatchEvent(session);
  if(!scheduled)return null;
  const period=scheduled.authoredPeriod;
  const event=scheduled.event,cue=event?.cornerScenario;
  if(event?.id!=="own_corner_scenario"||cue?.period!==period||
    !Array.isArray(session.lineupSnapshot)||!validOwnCornerScenario(cue,session.lineupSnapshot))return null;
  const planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  const {balanceScore,restDefenseScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(!planId||![balanceScore,restDefenseScore].every(v=>finite(v)&&v>=0&&v<=100))return null;
  const players=new Map(session.lineupSnapshot.map(p=>[p.playerId,p]));
  const fit=x=>players.get(x).matchScore;
  const deliveryFit=cue.linkPlayerId===null?fit(cue.takerPlayerId):
    (fit(cue.takerPlayerId)+fit(cue.linkPlayerId))/2;
  const safetyFit=cue.safetyPlayerIds.reduce((v,x)=>v+fit(x),0)/2;
  const delivery=cue.deliveryAccess==="blocked"?0:clamp(.58+(deliveryFit-65)*.004);
  const target=cue.targetAccess==="closed"?0:clamp(.46+(fit(cue.targetPlayerId)-65)*.004+
    (cue.targetAccess==="open" ? .08 : -.08));
  const rebound=cue.reboundAccess==="closed"?0:clamp(.38+(fit(cue.reboundPlayerId)-65)*.004);
  const counter=cue.counterOutlet==="closed"||cue.restDefence==="ready"?0:
    clamp(.38-(safetyFit-65)*.003-(restDefenseScore-65)*.004-(balanceScore-65)*.002);
  const draw=rng();if(!finite(draw))return null;
  // Non-overlapping terminal intervals of ONE draw. A missed delivery
  // cannot produce a box rebound. First contact is not an extra shot.
  const roll=Math.max(0,Math.min(.999999999,draw));
  const firstWeight=delivery*target;
  const reboundWeight=delivery*(1-target)*rebound;
  const failedWeight=1-firstWeight-reboundWeight;
  const counterWeight=failedWeight*counter;
  const first=roll<firstWeight;
  const second=!first&&roll<firstWeight+reboundWeight;
  const lost=!first&&!second&&roll<firstWeight+reboundWeight+counterWeight;
  const status=first?"first_contact_threat":second?"second_ball_threat":lost?"counterattack_against":"contained";
  const side=first||second?"for":lost?"against":null;
  const actions=[
    {action:({near_post:"Levering mot nærstolpen",far_post:"Levering mot bakstolpen",
      flick_on:"Avtalt levering med stuss som mellomledd",short:"Kort corner med avtalt støtte"})[cue.variant],
      result:cue.deliveryAccess==="blocked"?"blocked":"simulated_available"},
    {action:"Mottakerens løp og pasningsrom vurderes",result:delivery===0?"not_reached":first?"simulated_available":"not_confirmed"},
    {action:"Nedfallet kan brukes dersom ballen når leveringsrommet",result:delivery===0||first?"not_reached":second?"simulated_available":"not_confirmed"},
    {action:"Ved mislykket angrep vurderes motstanderens utvei og vår sikring",result:first||second?"not_reached":lost?"chance_window":"contained"}
  ];
  const cause=({first_contact_threat:"Corneren gir et simulert første-kontakt-vindu, ikke en registrert avslutning.",
    second_ball_threat:"Et kontrollert nedfall gir et simulert nytt angrepsvindu.",
    counterattack_against:"Angrepet lykkes ikke, og den beskrevne kontringsutveien utfordrer vår sikring.",
    contained:"Ingen ytterligere farlig handling er utløst av corneren."})[status];
  return {version:6,situation:"own_corner",planId,route:cue.variant,status,side,
    probability:rounded(firstWeight+reboundWeight),
    xgDeltaFor:first ? .08 : second ? .04 : 0,xgDeltaAgainst:lost ? .08 : 0,cause,
    steps:actions.map((s,i)=>({...s,order:i+1})),
    evidence:{basis:"authored_corner_game_heuristic_not_observed",eventId:event.id,period,variant:cue.variant,
      targetZone:cue.targetZone,runPattern:cue.runPattern,deliveryAccess:cue.deliveryAccess,
      targetAccess:cue.targetAccess,reboundAccess:cue.reboundAccess,restDefence:cue.restDefence,
      counterOutlet:cue.counterOutlet,takerPlayerId:cue.takerPlayerId,linkPlayerId:cue.linkPlayerId,
      targetPlayerId:cue.targetPlayerId,reboundPlayerId:cue.reboundPlayerId,safetyPlayerIds:[...cue.safetyPlayerIds],
      deliveryProbability:rounded(delivery),conditionalTargetProbability:rounded(target),
      conditionalReboundProbability:rounded(rebound),conditionalCounterProbability:rounded(counter),
      firstContactWeight:rounded(firstWeight),secondBallWeight:rounded(reboundWeight),counterWeight:rounded(counterWeight),
      eventCount:1,randomDraws:1}};
}

export function annotateOwnCornerChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="own_corner"||!phase.side)return chances;
  const i=chances.findIndex(c=>c.side===phase.side);
  if(i<0)return chances;
  return chances.map((c,j)=>j!==i?c:{...c,tacticalMoment:{
    kind:"own_corner",label:phase.side==="against"?"Kontring etter egen corner":"Egen corner",
    description:phase.cause,cause:phase.cause,steps:phase.steps,side:phase.side,
    planId:phase.planId,status:phase.side==="for"?"advantage":"countered",
    observed:false,basis:"simulated_own_corner_scenario",
    keyAction:phase.steps[phase.status==="first_contact_threat"?1:phase.status==="second_ball_threat"?2:3].action,
    xgDelta:phase.side==="for"?phase.xgDeltaFor:phase.xgDeltaAgainst}});
}
