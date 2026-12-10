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
