import { readOpponentFixtureIdentity } from "./football-opponent-identity.js";

// Explicit, fixture-bound responsibilities. No probability/skill changes here.
// One marker and one target per instruction; no implicit transfer on a substitution.
const arr=v=>Array.isArray(v)?v:[];
const valid=v=>typeof v==="string"&&v.trim().length>0;
const markerPositions=new Set(["CB","LB","RB","WB","DM","CM"]);
const targetPositions=new Set(["ST","LW","RW","AM","CM","DM","WB","LB","RB","CB"]);
const systems=new Set(["man_oriented","hybrid"]);
const phases=new Set(["pre_match","event_1","event_2","event_3"]);
function context(session){
  const identity=readOpponentFixtureIdentity(session);
  const planId=session?.activePlanSnapshot?.id||session?.tacticSnapshot?.id||session?.selectedTacticId;
  return identity&&systems.has(session?.markingSystem)&&phases.has(session.phase)&&
    valid(session.selectedFormationId)&&valid(planId)
    ?{identity,planId,formationId:session.selectedFormationId,system:session.markingSystem}:null;
}
export function individualMarkingOptions(session){
  const c=context(session);
  if(!c)return {markers:[],targets:[]};
  const own=arr(session.lineupSnapshot);
  const unique=(list,key,value)=>list.filter(p=>p?.[key]===value).length===1;
  const markers=own.filter(p=>valid(p?.playerId)&&valid(p.name)&&valid(p.slotId)&&valid(p.roleId)&&
    markerPositions.has(p.position)&&unique(own,"playerId",p.playerId)&&unique(own,"slotId",p.slotId))
    .map(p=>({playerId:p.playerId,name:p.name,slotId:p.slotId,roleId:p.roleId,position:p.position}));
  const targets=c.identity.lineup.filter(p=>targetPositions.has(p.position))
    .map(p=>({playerId:p.playerId,name:p.name,slotId:p.slotId,position:p.position}));
  return {markers,targets};
}
function assignment(session,markerId,targetId){
  const c=context(session);
  if(!c)return null;
  const {markers,targets}=individualMarkingOptions(session);
  const marker=markers.find(p=>p.playerId===markerId),target=targets.find(p=>p.playerId===targetId);
  if(!marker||!target)return null;
  return {version:1,fixtureId:c.identity.fixtureId,clubId:c.identity.clubId,
    formationId:c.formationId,planId:c.planId,system:c.system,marker,target};
}
export function activeIndividualMarking(session){
  const saved=session?.individualMarking;
  if(!saved)return null;
  const expected=assignment(session,saved.marker?.playerId,saved.target?.playerId);
  if(!expected)return null;
  // Compare semantic fields, not JSON property insertion order.
  const {marker,target,...outer}=expected;
  if(Object.keys(outer).some(k=>saved[k]!==outer[k])||
    Object.keys(marker).some(k=>saved.marker?.[k]!==marker[k])||
    Object.keys(target).some(k=>saved.target?.[k]!==target[k]))return null;
  return expected;
}
export function applyIndividualMarking(session,{markerId,targetId,clear=false}={}){
  if(!context(session))return session;
  if(clear===true){
    if(!Object.hasOwn(session,"individualMarking"))return session;
    const {individualMarking:removed,...rest}=session;
    return rest;
  }
  const next=assignment(session,markerId,targetId);
  if(!next)return session;
  const current=activeIndividualMarking(session);
  if(current&&current.marker.playerId===markerId&&current.target.playerId===targetId)return session;
  return {...session,individualMarking:next};
}
export function discardInvalidIndividualMarking(session){
  if(!session||!Object.hasOwn(session,"individualMarking")||activeIndividualMarking(session))return session;
  const {individualMarking:removed,...rest}=session;
  return rest;
}


// Report ONLY executed named phases, never current assignments or inferred
// tackles/goals. Read the immutable timeline so old saves work without migration.
export function summarizeIndividualMarkingReview(result){
  const periods=arr(result?.timeline), counts=new Map();
  for(const p of periods)if(Number.isInteger(p?.segment))counts.set(p.segment,(counts.get(p.segment)||0)+1);
  const names=new Map(arr(result?.playerStats?.appearances).filter(p=>valid(p?.playerId)&&valid(p.name)).map(p=>[p.playerId,p.name]));
  const rows=[];
  for(const p of periods){
    const phase=p?.tacticalPhase,e=phase?.evidence?.runMarking?.individualMarking;
    const range=p?.range;
    if(phase?.situation!=="opponent_coordinated_runs"||!["contained","breakthrough"].includes(phase.status)||
      e?.basis!=="simulated_linking_striker_responsibility_partition_not_tracking"||
      !Number.isInteger(p.segment)||p.segment<0||counts.get(p.segment)!==1||
      !Number.isInteger(range?.from)||!Number.isInteger(range?.to)||range.from<1||range.to>90||range.to<range.from||
      ![e.markerId,e.markerName,e.targetId,e.targetName].every(valid)||
      !Array.isArray(e.coverIds)||e.coverIds.length!==4||!e.coverIds.every(valid)||
      new Set([e.markerId,...e.coverIds,e.targetId]).size!==6)continue;
    const support=arr(phase.evidence.supportingPlayers);
    if(![e.markerId,...e.coverIds].every(id=>support.filter(x=>x?.playerId===id).length===1))continue;
    const cover=e.coverIds.map(playerId=>{
      const player=support.find(x=>x.playerId===playerId);
      return {playerId,name:names.get(playerId)||null,position:player.position||null,roleId:player.roleId||null};
    });
    rows.push({segment:p.segment,from:range.from,to:range.to,markerId:e.markerId,markerName:e.markerName,
      targetId:e.targetId,targetName:e.targetName,cover,status:phase.status,planId:phase.planId||null});
  }
  rows.sort((a,b)=>a.segment-b.segment);
  if(!rows.length)return null;
  return {basis:"executed_simulated_periods_not_player_tracking",periods:rows,
    contained:rows.filter(p=>p.status==="contained").length,
    breakthroughs:rows.filter(p=>p.status==="breakthrough").length};
}
