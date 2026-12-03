// Fotballboka 2.0 – local counterattack geometry.
// Authored scenario slots, NOT observed positions or historical scouting.
// This selects a possible next action, never a second event or xG bonus.
const lanes=["left","central","right"];
const attackingRoles=["ST","LW","RW","AM"];
const supportRoles=["DM","CM","AM","LB","RB","WB"];

export function resolveLocalCounterOverload(lineup, cue, transition){
  const local=cue?.localCounter;
  if(transition?.decision!=="counterattack" || local?.basis!=="authored_scenario" ||
    local.evidence!=="supported" || !["3v3","4v2"].includes(local.pattern) ||
    !Array.isArray(lineup) || !Array.isArray(local.attackers) ||
    !Array.isArray(local.defenders))return null;
  const [attackCount,initialCount]=local.pattern==="3v3"?[3,3]:[4,2];
  const attackers=local.attackers, defenders=local.defenders;
  const ids=attackers.map(a=>a?.playerId);
  if(attackers.length!==attackCount || new Set(ids).size!==attackCount ||
    defenders.length<initialCount || defenders.length>10 ||
    new Set(defenders.map(d=>d?.slotId)).size!==defenders.length)return null;
  const players=new Map(lineup.map(p=>[p?.playerId,p]));
  for(const a of attackers){
    const p=players.get(a?.playerId);
    if(!p || !p.playerId || p.matchFitKnown!==true || !Number.isFinite(p.matchScore) ||
      p.matchScore<0 || p.matchScore>100 || typeof p.roleId!=="string" || !p.roleId ||
      !lanes.includes(a.corridor) || !["carrier","support","runner"].includes(a.task))return null;
    if(a.task==="carrier" && (p.position==="GK" || a.passLane!==undefined))return null;
    if(a.task==="support" && (!supportRoles.includes(p.position) || a.passLane!==undefined))return null;
    if(a.task==="runner" && (!attackingRoles.includes(p.position) ||
      !["open","closed"].includes(a.passLane)))return null;
  }
  const carriers=attackers.filter(a=>a.task==="carrier");
  const supports=attackers.filter(a=>a.task==="support");
  const runners=attackers.filter(a=>a.task==="runner");
  if(carriers.length!==1 || supports.length!==1 || runners.length!==attackCount-2 ||
    supports[0].playerId!==transition.supportPlayerId ||
    !runners.some(a=>a.playerId===transition.runnerPlayerId))return null;
  const carrier=carriers[0];
  for(const d of defenders){
    if(typeof d?.slotId!=="string" || !d.slotId.trim() ||
      !["initial","before_next_action","after_next_action"].includes(d.arrival) ||
      !["mark","depth"].includes(d.assignment) ||
      (d.assignment==="mark"?!ids.includes(d.targetPlayerId):d.targetPlayerId!==null))return null;
  }
  if(defenders.filter(d=>d.arrival==="initial").length!==initialCount)return null;
  // Only defenders arriving before the next action can close its receiver.
  // A depth slot is accounted for in the authored lane information, not
  // guessed to mark a particular player. Same corridor alone is not blocked.
  const active=defenders.filter(d=>d.arrival!=="after_next_action");
  const marked=new Set(active.filter(d=>d.assignment==="mark").map(d=>d.targetPlayerId));
  // The retained-possession alternative must still be available: otherwise
  // this scenario does not justify changing the existing transition.
  if(marked.has(supports[0].playerId))return null;
  const candidates=runners.map(a=>({
    playerId:a.playerId,corridor:a.corridor,passLane:a.passLane,
    marked:marked.has(a.playerId),differentCorridor:a.corridor!==carrier.corridor,
    available:a.passLane==="open"&&!marked.has(a.playerId)
  }));
  const choices=candidates.filter(a=>a.available).sort((a,b)=>
    Number(b.differentCorridor)-Number(a.differentCorridor) ||
    Number(b.playerId===transition.runnerPlayerId)-Number(a.playerId===transition.runnerPlayerId));
  const selected=choices[0]||null;
  return {
    basis:"authored_local_counter_scenario_not_observed",
    pattern:local.pattern,initialAttackers:attackCount,initialDefenders:initialCount,
    defendersBeforeNextAction:active.length,
    recoveringDefenderSlots:defenders.filter(d=>d.arrival==="before_next_action").map(d=>d.slotId),
    carrierPlayerId:carrier.playerId,carrierMarked:marked.has(carrier.playerId),
    supportPlayerId:supports[0].playerId,candidates,
    selectedRunnerPlayerId:selected?.playerId||null,
    decision:selected?"counterattack":"retain",
    extraRandomDraws:0,eventCount:1
  };
}
