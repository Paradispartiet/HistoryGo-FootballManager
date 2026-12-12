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
  return resolveDutyPlan(plan,lineup,planId,false);
}
function resolveDutyPlan(plan,lineup,planId,reduced){
  if(plan?.basis!=="authored_phase_plan"||plan.evidence!=="supported"||!id(planId)||plan.planId!==planId||
    !Array.isArray(lineup)||(reduced?lineup.length<7||lineup.length>10:lineup.length!==11)||
    lineup.some(p=>!id(p?.playerId)||!id(p.slotId))||
    new Set(lineup.map(p=>p.playerId)).size!==lineup.length||new Set(lineup.map(p=>p.slotId)).size!==lineup.length||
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
// Only use an explicitly reduced, already-active lineup. This does not issue
// cards, remove players, or implement the substitution/disciplinary lifecycle.
export function resolveReducedPhaseResponsibilities(session){
  const c=session?.underloadScenario,active=session?.lineupSnapshot,prior=c?.priorLineup;
  const plan=session?.phaseResponsibilityPlan,planId=activePlanId(session);
  if(session?.causalUnderloadDutiesVersion!==1||c?.basis!=="authored_scenario"||
    c.evidence!=="supported"||c.dismissalConfirmed!==true||!Number.isInteger(c.fromSegment)||
    c.fromSegment<0||c.fromSegment>(Array.isArray(session.timeline)?session.timeline.length:0)||
    !Array.isArray(prior)||prior.length!==11||!Array.isArray(active)||active.length<7||active.length>10||
    !Array.isArray(c.dismissedIds)||c.dismissedIds.length!==11-active.length||
    new Set(c.dismissedIds).size!==c.dismissedIds.length||
    new Set(active.map(p=>p?.playerId)).size!==active.length||
    active.filter(p=>p?.position==="GK").length!==1)return null;
  const baseline=resolvePhaseResponsibilities(plan,prior,planId);
  if(!baseline)return null;
  const dismissed=new Set(c.dismissedIds),byId=new Map(prior.map(p=>[p.playerId,p]));
  if(c.dismissedIds.some(playerId=>!byId.has(playerId))||
    active.some(p=>{const before=byId.get(p?.playerId);return !before||dismissed.has(p.playerId)||
      p.slotId!==before.slotId||p.position!==before.position||p.roleId!==before.roleId;})||
    prior.some(p=>!dismissed.has(p.playerId)&&!active.some(a=>a.playerId===p.playerId)))return null;
  const phases={},reassigned=[];
  for(const [phase,duties] of Object.entries(PHASE_DUTIES)){
    const original=baseline.phases[phase],reserved=new Set();
    phases[phase]={};
    // Protect all remaining valid duties before reassigning vacant ones.
    for(const duty of duties){
      const old=original[duty];
      const kept=eligiblePhaseDutyPlayers(active,duty).find(p=>p.playerId===old.playerId);
      if(kept){reserved.add(kept.playerId);phases[phase][duty]={slotId:kept.slotId,roleId:kept.roleId};}
    }
    const missing=duties.filter(d=>!phases[phase][d]);
    function fill(index){
      if(index===missing.length)return true;
      const duty=missing[index];
      const candidates=eligiblePhaseDutyPlayers(active,duty).filter(p=>!reserved.has(p.playerId))
        .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId));
      for(const p of candidates){
        reserved.add(p.playerId);phases[phase][duty]={slotId:p.slotId,roleId:p.roleId};
        if(fill(index+1))return true;
        reserved.delete(p.playerId);delete phases[phase][duty];
      }
      return false;
    }
    if(!fill(0))return null;
    for(const duty of missing)reassigned.push({phase,duty,fromPlayerId:original[duty].playerId,
      toPlayerId:active.find(p=>p.slotId===phases[phase][duty].slotId).playerId});
  }
  const resolved=resolveDutyPlan({...plan,phases},active,planId,true);
  return resolved?{...resolved,underload:{basis:"authored_confirmed_dismissal_not_tracking",
    fromSegment:c.fromSegment,activeCount:active.length,dismissedIds:c.dismissedIds.slice(),reassigned}}:null;
}
export function resolveActivePhaseResponsibilities(session){
  if(session?.causalPhaseResponsibilitiesVersion!==1)return null;
  if(session?.causalUnderloadDutiesVersion===1&&session.lineupSnapshot?.length<11)
    return resolveReducedPhaseResponsibilities(session);
  return resolvePhaseResponsibilities(session.phaseResponsibilityPlan,session.lineupSnapshot,activePlanId(session));
}
// An assignment transfer is a planned responsibility, not proof of a run
// or of physical occupation of a space. Only report shared duties.
export function phaseDutyHandover(plan,from,to){
  const a=plan?.phases?.[from],b=plan?.phases?.[to];
  if(!a||!b)return null;
  const duties=Object.keys(a).filter(d=>b[d]).map(duty=>{
    const previous=a[duty],next=b[duty];
    return {duty,fromPlayerId:previous.playerId,toPlayerId:next.playerId,
      fromSlotId:previous.slotId,toSlotId:next.slotId,
      status:previous.playerId===next.playerId?"retained":"reassigned"};
  });
  return {basis:"planned_duty_transfer_not_observed_movement",from,to,duties};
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
    plannedHandover:phaseDutyHandover(plan,"in_possession","defensive_transition"),
    changes:plan.changes.find(x=>x.from==="in_possession"&&x.to==="defensive_transition").changes};
}

// Pin the existing route's named group slots. Remaining groups are filled
// with known eligible players, never stealing another assigned duty.
// Return null on incompatibility; callers retain their pre-existing model.
function selectPhaseGroup(lineup,groups,pins,heldBack=[]){
  const reserved=new Set([...Object.values(pins),...heldBack]);
  if(reserved.size!==Object.keys(pins).length+heldBack.length)return null;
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
    firstPressureId:d.first_pressure.playerId,screenId:d.screen.playerId,depthId:d.depth_cover.playerId,
    plannedHandover:phaseDutyHandover(plan,phase==="defensive_transition"?"in_possession":"defensive_transition",phase)}:null;
}
export function resolvePhaseRegainSupport(session,groups){
  const plan=resolveActivePhaseResponsibilities(session);
  if(!plan||groups.length!==3)return null;
  const d=plan.phases.offensive_transition;
  const cue=session.opponent?.tacticalBehaviour?.ownRegainTransition;
  if(cue&&(cue.supportPlayerId!==d.screen.playerId||cue.runnerPlayerId!==d.forward_outlet.playerId))return null;
  // A fullback may be the assigned depth cover. Do not simultaneously
  // send that player into the width support group on the same transition.
  const players=selectPhaseGroup(session.lineupSnapshot,groups,{
    0:d.screen.playerId,2:d.forward_outlet.playerId
  },[d.depth_cover.playerId]);
  return players?{basis:plan.basis,planId:plan.planId,phase:"offensive_transition",players,
    screenId:d.screen.playerId,outletId:d.forward_outlet.playerId,
    depthId:d.depth_cover.playerId,widthSupportId:players[1].playerId,
    plannedHandover:phaseDutyHandover(plan,"out_of_possession","offensive_transition")}:null;
}


// Fotballboka: established attack, width and defensive balance.
// Pin the compatible wide outlet; do not spend the reserved defensive
// duties in this chain. This is an assignment, not measured movement.
export function resolvePhaseWideAttack(session,groups){
  const plan=resolveActivePhaseResponsibilities(session);
  if(!plan||groups.length!==3)return null;
  const d=plan.phases.in_possession;
  const outlet=d.forward_outlet;
  const flank=["LW","LM"].includes(outlet.position)?"left":
    ["RW","RM"].includes(outlet.position)?"right":null;
  if(!flank||!groups[1].includes(outlet.position))return null;
  const backPosition=flank==="left"?"LB":"RB";
  // An overlap is on the outlet's own flank. An opposite-side fullback
  // cannot replace it, and a reserved fullback cannot leave cover.
  const localGroups=[groups[0],groups[1],groups[2].filter(p=>p===backPosition)];
  const players=selectPhaseGroup(session.lineupSnapshot,localGroups,{1:outlet.playerId},
    [d.depth_cover.playerId,d.screen.playerId]);
  return {basis:plan.basis,planId:plan.planId,phase:"in_possession",
    status:players?"available":"unavailable",flank,players,
    depthId:d.depth_cover.playerId,screenId:d.screen.playerId,
    outletId:outlet.playerId,overlapId:players?.[2]?.playerId??null};
}
