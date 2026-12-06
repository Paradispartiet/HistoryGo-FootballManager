// Period-by-period own spatial assignments, NOT continuous player tracking.
// Position labels give nominal corridors only. No inferred opponent occupancy,
// pressure, pass lanes or scoring adjustment. Existing specialist evidence
// may override a nominal assignment in the SAME completed period.
const CORRIDORS=Object.freeze(["left_wide","left_halfspace","central","right_halfspace","right_wide"]);
const POSITIONS=Object.freeze({
  GK:"central",CB:"central",SW:"central",DM:"central",CM:"central",AM:"central",ST:"central",CF:"central",
  LB:"left_wide",LWB:"left_wide",LM:"left_wide",LW:"left_wide",
  RB:"right_wide",RWB:"right_wide",RM:"right_wide",RW:"right_wide",
  LCB:"left_halfspace",LCM:"left_halfspace",LAM:"left_halfspace",LDM:"left_halfspace",
  RCB:"right_halfspace",RCM:"right_halfspace",RAM:"right_halfspace",RDM:"right_halfspace"
});
const id=v=>typeof v==="string"&&v.trim().length>0;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function validLineup(lineup){
  return Array.isArray(lineup)&&lineup.length>=10&&lineup.length<=11&&
    lineup.every(p=>id(p?.playerId)&&id(p.slotId)&&id(p.position)&&id(p.roleId))&&
    new Set(lineup.map(p=>p.playerId)).size===lineup.length&&
    new Set(lineup.map(p=>p.slotId)).size===lineup.length;
}
function overridesFor(space,segment,planId,lineup){
  const out=new Map();
  if(!space||![1,2].includes(space.version)||space.basis!=="simulated_corridor_assignments_not_tracking"||
    space.segment!==segment||space.planId!==planId||space.physicalSpaceKnown!==false||
    !Array.isArray(space.corridors)||space.corridors.length!==CORRIDORS.length||
    !CORRIDORS.every((id,i)=>space.corridors[i]?.id===id))return out;
  const players=new Map(lineup.map(p=>[p.playerId,p]));
  for(const c of space.corridors){
    if(!Array.isArray(c.assignedPlayers))return new Map();
    for(const a of c.assignedPlayers){
      const p=players.get(a?.playerId);
      if(!p||out.has(a.playerId)||p.position!==a.position||p.roleId!==a.roleId||
        !id(a.duty))return new Map();
      out.set(a.playerId,{corridor:c.id,duty:a.duty});
    }
  }
  return out;
}
function previousAssignments(prev,segment){
  if(prev?.version!==3||prev.basis!=="period_own_assignments_not_tracking"||
    prev.segment!==segment-1||!id(prev.planId)||!Array.isArray(prev.players)||
    prev.players.length<10||prev.players.length>11||
    !prev.players.every(p=>id(p?.playerId)&&id(p.slotId)&&
      (p.corridor===null||CORRIDORS.includes(p.corridor)))||
    new Set(prev.players.map(p=>p.playerId)).size!==prev.players.length||
    new Set(prev.players.map(p=>p.slotId)).size!==prev.players.length)return null;
  return new Map(prev.players.map(p=>[p.slotId,p]));
}
export function resolvePeriodSpaceRegister(session,tacticalSpace){
  if(session?.causalPeriodSpaceRegisterVersion!==1||!validLineup(session.lineupSnapshot))return null;
  const planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  if(!id(planId))return null;
  const history=Array.isArray(session.timeline)?session.timeline:[];
  const segment=history.length,lineup=session.lineupSnapshot;
  const overrides=overridesFor(tacticalSpace,segment,planId,lineup);
  const players=lineup.map(p=>{
    const a=overrides.get(p.playerId);
    const nominalCorridor=own(POSITIONS,p.position)?POSITIONS[p.position]:null;
    return {playerId:p.playerId,slotId:p.slotId,position:p.position,roleId:p.roleId,
      nominalCorridor,corridor:a?.corridor??nominalCorridor,
      basis:a?"resolved_specialist_assignment":nominalCorridor?"nominal_position":"unknown",
      duty:a?.duty??null};
  });
  const prev=history.at(-1)?.spaceRegister;
  const previous=previousAssignments(prev,segment);
  const changes=[];
  if(previous){
    for(const p of players){
      const old=previous.get(p.slotId);
      if(!old)changes.push({slotId:p.slotId,playerId:p.playerId,kind:"slot_added"});
      else if(old.playerId!==p.playerId)changes.push({slotId:p.slotId,playerId:p.playerId,
        previousPlayerId:old.playerId,kind:"player_replaced"});
      else if(old.corridor!==p.corridor)changes.push({slotId:p.slotId,playerId:p.playerId,
        fromCorridor:old.corridor,toCorridor:p.corridor,kind:"assignment_changed"});
    }
    const currentSlots=new Set(players.map(p=>p.slotId));
    for(const old of previous.values())if(!currentSlots.has(old.slotId))
      changes.push({slotId:old.slotId,playerId:old.playerId,kind:"slot_removed"});
  }
  return {version:3,basis:"period_own_assignments_not_tracking",segment,planId,
    previousSegment:previous?segment-1:null,planChanged:previous?prev.planId!==planId:null,
    physicalSpaceKnown:false,players,changes,
    corridors:CORRIDORS.map(id=>{
      const assigned=players.filter(p=>p.corridor===id);
      return {id,ownAssignmentCount:assigned.length,
        ownPlayerIds:assigned.map(p=>p.playerId),
        specialistAssignmentCount:assigned.filter(p=>p.basis==="resolved_specialist_assignment").length,
        actualOwnCount:null,actualOpponentCount:null,numericalBalance:null,
        availability:"unknown"};
    }),
    unknownPlayerIds:players.filter(p=>p.corridor===null).map(p=>p.playerId),
    extraRandomDraws:0,scoring:"none"};
}
