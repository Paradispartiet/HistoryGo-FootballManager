// Fotballboka 2.0: authored corner responsibilities, not tracking.
// Return adjustments to the two EXISTING set-piece gates. No new shot,
// draw, player value or claimed historical corner variant.
const zones=["near","central","far"];
const clamp=v=>Math.max(.12,Math.min(.82,v));
export function resolveCornerDefence(session,{eventId,segment,backs,keeper,screen,delivery,recovery}){
  const cue=session?.opponent?.tacticalBehaviour?.cornerDefence;
  const system=session?.markingSystem;
  if(session?.causalCornerDefenceVersion!==1||eventId!=="opp_set_piece_threat"||
    !["zonal","man_oriented","hybrid"].includes(system)||
    cue?.basis!=="authored_scenario"||cue.evidence!=="supported"||
    cue.period!==segment||cue.eventId!==eventId||cue.restart!=="corner"||
    !["near_post","far_post","short"].includes(cue.variant)||
    !["reached_box","blocked_before_delivery"].includes(cue.deliveryResult)||
    !zones.includes(cue.targetZone)||typeof cue.targetSlot!=="string"||!cue.targetSlot.trim()||
    cue.markingSystem!==system||!Array.isArray(cue.assignments)||cue.assignments.length!==2||
    new Set(cue.assignments.map(a=>a?.playerId)).size!==2||
    !Array.isArray(backs)||backs.length!==2||!Array.isArray(keeper)||keeper.length!==1||
    !Array.isArray(screen)||screen.length<1||!Number.isFinite(delivery)||!Number.isFinite(recovery)||
    !["ready","exposed"].includes(cue.reboundCover)||
    cue.keeperPlayerId!==keeper[0].playerId||
    !["available","unavailable"].includes(cue.keeperAccess)||
    !screen.some(p=>p.playerId===cue.reboundPlayerId))return null;
  if(cue.variant==="near_post"&&cue.targetZone!=="near"||
    cue.variant==="far_post"&&cue.targetZone!=="far"||
    cue.deliveryResult==="blocked_before_delivery"&&cue.variant!=="short")return null;
  for(const a of cue.assignments){
    const p=backs.find(p=>p.playerId===a?.playerId);
    if(!p||!["zone","runner"].includes(a.task))return null;
    if(a.task==="zone"&&(!zones.includes(a.zone)||a.targetSlot!==null))return null;
    if(a.task==="runner"&&(a.zone!==null||typeof a.targetSlot!=="string"||
      !a.targetSlot.trim()||(!Array.isArray(p.sourcedDefensiveReactionSkills)||!p.sourcedDefensiveReactionSkills.includes("marking"))))return null;
  }
  const zoneCount=cue.assignments.filter(a=>a.task==="zone").length;
  if(zoneCount!==({zonal:2,man_oriented:0,hybrid:1})[system])return null;
  if(new Set(cue.assignments.map(a=>a.task==="zone"?"zone:"+a.zone:"runner:"+a.targetSlot)).size!==2)return null;
  const targetCovered=cue.assignments.some(a=>a.task==="zone"?a.zone===cue.targetZone:a.targetSlot===cue.targetSlot);
  const blocked=cue.deliveryResult==="blocked_before_delivery";
  // A known responsibility does not guarantee winning a duel. Only a
  // documented scenario gap increases its existing chance gate. 0.06
  // and 0.03 are bounded GAME heuristics, not observed conversion rates.
  const deliveryGap=(!targetCovered?0.06:0)+(cue.keeperAccess==="unavailable"?0.03:0);
  const recoveryGap=cue.reboundCover==="exposed"?0.06:0;
  return {basis:"authored_corner_scenario_game_heuristic_not_observed",system,variant:cue.variant,
    targetZone:cue.targetZone,targetSlot:cue.targetSlot,targetCovered,
    assignments:cue.assignments.map(({playerId,task,zone,targetSlot})=>({playerId,task,zone,targetSlot})),
    keeperPlayerId:cue.keeperPlayerId,keeperAccess:cue.keeperAccess,
    reboundPlayerId:cue.reboundPlayerId,reboundCover:cue.reboundCover,
    blockedBeforeDelivery:blocked,delivery:blocked?0:clamp(delivery+deliveryGap),
    recovery:blocked?0:clamp(recovery+recoveryGap),
    baseDelivery:delivery,baseRecovery:recovery,deliveryGap:blocked?0:deliveryGap,
    recoveryGap:blocked?0:recoveryGap,extraRandomDraws:0,eventCount:1};
}
