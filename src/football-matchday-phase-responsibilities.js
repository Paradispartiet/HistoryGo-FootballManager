// Explicit manager responsibilities, not inferred positional tracking.
export const PHASE_DUTIES=Object.freeze({
  in_possession:["depth_cover","screen","forward_outlet"],
  defensive_transition:["depth_cover","screen","first_pressure"],
  out_of_possession:["depth_cover","screen","first_pressure"],
  offensive_transition:["depth_cover","screen","forward_outlet"]
});
const positions={
  depth_cover:["CB","LB","RB","WB","LWB","RWB","DM"],
  screen:["DM","CM"],
  first_pressure:["ST","LW","RW","LM","RM","AM","CM","DM","LB","RB","WB","LWB","RWB","CB"],
  forward_outlet:["ST","LW","RW","LM","RM","AM","CM"]
};
const id=v=>typeof v==="string"&&v.trim().length>0;
export function eligiblePhaseDutyPlayers(lineup,duty){
  return (Array.isArray(lineup)?lineup:[]).filter(p=>id(p?.playerId)&&id(p.slotId)&&id(p.roleId)&&
    positions[duty]?.includes(p.position)&&p.matchFitKnown===true&&Number.isFinite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100);
}
function activePlanId(s){return s?.activePlanSnapshot?.id||s?.tacticSnapshot?.id||s?.selectedTacticId;}
export function resolvePhaseResponsibilities(plan,lineup,planId){
  if(plan?.basis!=="authored_phase_plan"||plan.evidence!=="supported"||!id(planId)||plan.planId!==planId||
    !Array.isArray(lineup)||lineup.length!==11||
    lineup.some(p=>!id(p?.playerId)||!id(p.slotId))||
    new Set(lineup.map(p=>p.playerId)).size!==11||new Set(lineup.map(p=>p.slotId)).size!==11||
    !plan.phases||Object.keys(plan.phases).length!==4)return null;
  const slots=new Map(lineup.map(p=>[p.slotId,p]));
  const phases={};
  for(const [phase,duties] of Object.entries(PHASE_DUTIES)){
    const assigned=plan.phases[phase];
    if(!assigned||Object.keys(assigned).length!==duties.length)return null;
    const used=new Set();
    phases[phase]={};
    for(const duty of duties){
      const task=assigned[duty],p=slots.get(task?.slotId);
      if(!p||used.has(p.playerId)||!id(task.roleId)||task.roleId!==p.roleId||
        !positions[duty].includes(p.position)||p.matchFitKnown!==true||
        !Number.isFinite(p.matchScore)||p.matchScore<0||p.matchScore>100)return null;
      used.add(p.playerId);
      phases[phase][duty]={slotId:p.slotId,playerId:p.playerId,roleId:p.roleId,position:p.position,matchScore:p.matchScore};
    }
  }
  const changes=[];
  for(const [from,to] of [["in_possession","defensive_transition"],["defensive_transition","out_of_possession"],
    ["out_of_possession","offensive_transition"],["offensive_transition","in_possession"]]){
    const byPlayer=phase=>Object.fromEntries(Object.entries(phases[phase]).map(([d,p])=>[p.playerId,d]));
    const a=byPlayer(from),b=byPlayer(to);
    changes.push({from,to,changes:[...new Set([...Object.keys(a),...Object.keys(b)])]
      .filter(playerId=>a[playerId]!==b[playerId])
      .map(playerId=>({playerId,fromDuty:a[playerId]||null,toDuty:b[playerId]||null}))});
  }
  return {basis:"authored_phase_duties_not_observed",planId,phases,changes};
}
export function applyPhaseResponsibilityPlan(session,plan){
  if(session?.causalPhaseResponsibilitiesVersion!==1||session.phase==="resolved")return session;
  if(plan===null)return {...session,phaseResponsibilityPlan:null};
  if(!resolvePhaseResponsibilities(plan,session.lineupSnapshot,activePlanId(session)))return session;
  return {...session,phaseResponsibilityPlan:JSON.parse(JSON.stringify(plan))};
}
export function resolveActivePhaseResponsibilities(session){
  if(session?.causalPhaseResponsibilitiesVersion!==1)return null;
  return resolvePhaseResponsibilities(session.phaseResponsibilityPlan,session.lineupSnapshot,activePlanId(session));
}
export function resolveTransitionCoverPlan(session){
  const plan=resolveActivePhaseResponsibilities(session);
  if(!plan)return null;
  const d=plan.phases.defensive_transition;
  const cue=session.opponent?.tacticalBehaviour?.ownDefensiveTransition;
  if(cue&&(cue.depthPlayerId!==d.depth_cover.playerId||cue.midfieldPlayerId!==d.screen.playerId||
    cue.firstDefenderId!==d.first_pressure.playerId))return null;
  return {basis:plan.basis,planId:plan.planId,phase:"defensive_transition",cover:[d.depth_cover,d.screen],
    firstPressureId:d.first_pressure.playerId,
    changes:plan.changes.find(x=>x.from==="in_possession"&&x.to==="defensive_transition").changes};
}

// Pin the existing route's named group slots. Remaining groups are filled
// with known eligible players, never stealing another assigned duty.
// Return null on incompatibility; callers retain their pre-existing model.
function selectPhaseGroup(lineup,groups,pins){
  const reserved=new Set(Object.values(pins));
  if(reserved.size!==Object.keys(pins).length)return null;
  const chosen=[];
  function fill(i,used){
    if(i===groups.length)return true;
    const fixed=pins[i];
    const candidates=lineup.filter(p=>p?.playerId&&p.matchFitKnown===true&&
      Number.isFinite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100&&
      groups[i].includes(p.position)&&!used.has(p.playerId)&&
      (fixed?p.playerId===fixed:!reserved.has(p.playerId)))
      .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId));
    for(const p of candidates){
      chosen.push(p);used.add(p.playerId);
      if(fill(i+1,used))return true;
      chosen.pop();used.delete(p.playerId);
    }
    return false;
  }
  return fill(0,new Set())?chosen:null;
}
export function resolvePhasePressUnit(session,route,groups){
  const plan=resolveActivePhaseResponsibilities(session);
  if(!plan)return null;
  const phase=route==="recovery_press"?"defensive_transition":"out_of_possession";
  const screenIndex=({front_press:2,midfield_trap:1,recovery_press:1})[route];
  const count=({front_press:4,midfield_trap:4,recovery_press:3})[route];
  if(!count||groups.length!==count)return null;
  const d=plan.phases[phase],shape=session.opponent?.tacticalBehaviour;
  // Preserve scenario-specific actors/timing already owned by the existing
  // specialist press mechanism. Do not substitute someone into its event.
  if(shape?.pressEscapeTiming!=null||shape?.pressEscapeActionSequence!=null||
    shape?.collectivePressTrigger!=null||shape?.firstDefenderDuel!=null||
    shape?.falsePress!=null)return null;
  const players=selectPhaseGroup(session.lineupSnapshot,groups,{
    0:d.first_pressure.playerId,[screenIndex]:d.screen.playerId,[count-1]:d.depth_cover.playerId
  });
  return players?{basis:plan.basis,planId:plan.planId,phase,players,
    firstPressureId:d.first_pressure.playerId,screenId:d.screen.playerId,depthId:d.depth_cover.playerId}:null;
}
export function resolvePhaseRegainSupport(session,groups){
  const plan=resolveActivePhaseResponsibilities(session);
  if(!plan||groups.length!==3)return null;
  const d=plan.phases.offensive_transition;
  const cue=session.opponent?.tacticalBehaviour?.ownRegainTransition;
  if(cue&&(cue.supportPlayerId!==d.screen.playerId||cue.runnerPlayerId!==d.forward_outlet.playerId))return null;
  const players=selectPhaseGroup(session.lineupSnapshot,groups,{
    0:d.screen.playerId,2:d.forward_outlet.playerId
  });
  return players?{basis:plan.basis,planId:plan.planId,phase:"offensive_transition",players,
    screenId:d.screen.playerId,outletId:d.forward_outlet.playerId}:null;
}


// In possession: pin only duties corresponding to an existing route action.
// Depth cover is rest defence, not necessarily the ball-playing centre-back.
export function resolvePhaseBuildUpUnit(session,route,groups){
  const plan=resolveActivePhaseResponsibilities(session);
  if(!plan)return null;
  const mapping={third_man:[2,3,4],switch_play:[1,2,3],direct_outlet:[2,1,3]}[route];
  if(!mapping||groups.length!==mapping[2])return null;
  const d=plan.phases.in_possession;
  const players=selectPhaseGroup(session.lineupSnapshot,groups,{
    [mapping[0]]:d.screen.playerId,[mapping[1]]:d.forward_outlet.playerId
  });
  return players?{basis:plan.basis,planId:plan.planId,phase:"in_possession",players,
    screenId:d.screen.playerId,outletId:d.forward_outlet.playerId}:null;
}


// Established attack: only pin duties with an explicit corresponding action.
// Depth cover is pinned in late commitment, whose existing chain includes a CB.
export function resolvePhaseCompactAttackUnit(session,route,groups){
  const plan=resolveActivePhaseResponsibilities(session);
  if(!plan)return null;
  const mapping={wide_isolation:[0,1,3],crossing:[3,2,4],wall_pass:[0,1,3],late_commitment:[0,2,4]}[route];
  if(!mapping||groups.length!==mapping[2])return null;
  const d=plan.phases.in_possession;
  const pins={[mapping[0]]:d.screen.playerId,[mapping[1]]:d.forward_outlet.playerId};
  if(route==="late_commitment")pins[3]=d.depth_cover.playerId;
  const players=selectPhaseGroup(session.lineupSnapshot,groups,pins);
  return players?{basis:plan.basis,planId:plan.planId,phase:"in_possession",players,
    screenId:d.screen.playerId,outletId:d.forward_outlet.playerId,
    ...(route==="late_commitment"?{depthId:d.depth_cover.playerId}:{})}:null;
}
