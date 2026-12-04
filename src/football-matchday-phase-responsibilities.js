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
