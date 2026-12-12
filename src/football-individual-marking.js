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

// Snapshot the accepted instruction when a period is actually simulated.
// Missing field = no history recorded; explicit null = tracked, no assignment.
// This is reporting data only. Never feeds probability, random draws or xG.
export function individualMarkingPeriodAudit(session){
  const assignment=activeIndividualMarking(session);
  if(!assignment&&!arr(session?.timeline).some(p=>p&&Object.hasOwn(p,"individualMarkingInstruction")))return {};
  return {individualMarkingInstruction:assignment?{
    markerId:assignment.marker.playerId,markerName:assignment.marker.name,
    targetId:assignment.target.playerId,targetName:assignment.target.name,
    planId:assignment.planId,system:assignment.system
  }:null};
}

// Compact consecutive intervals. A missing, invalid or duplicate period
// breaks continuity; never reconstruct assignments from the final lineup.
export function summarizeIndividualMarkingInstructions(result){
  const periods=arr(result?.timeline);
  const reviewed=new Map((summarizeIndividualMarkingReview(result)?.periods||[]).map(p=>[p.segment,p]));
  const counts=new Map();
  for(const p of periods)if(Number.isInteger(p?.segment))counts.set(p.segment,(counts.get(p.segment)||0)+1);
  const groups=[];
  let assigned=0,executed=0,notExecuted=0,unassigned=0;
  for(const p of [...periods].sort((a,b)=>(a?.segment??-1)-(b?.segment??-1))){
    const range=p?.range;
    if(!p||!Object.hasOwn(p,"individualMarkingInstruction")||!Number.isInteger(p.segment)||p.segment<0||
      counts.get(p.segment)!==1||!Number.isInteger(range?.from)||!Number.isInteger(range?.to)||
      range.from<1||range.to>90||range.to<range.from)continue;
    const a=p.individualMarkingInstruction;
    if(a!==null&&(!a||![a.markerId,a.markerName,a.targetId,a.targetName,a.planId].every(valid)||
      a.markerId===a.targetId||!systems.has(a.system)))continue;
    const phase=reviewed.get(p.segment);
    if(phase&&(!a||phase.markerId!==a.markerId||phase.targetId!==a.targetId||phase.planId!==a.planId))continue;
    const status=a===null?"unassigned":phase?"executed":"not_executed";
    if(a===null)unassigned++;else {assigned++;if(phase)executed++;else notExecuted++;}
    const key=JSON.stringify(a===null?[status]:[status,a.markerId,a.markerName,a.targetId,a.targetName,a.planId,a.system]);
    const last=groups.at(-1);
    if(last&&last.key===key&&last.lastSegment+1===p.segment&&last.to+1===range.from){
      last.lastSegment=p.segment;last.to=range.to;last.periods++;
    }else groups.push({key,firstSegment:p.segment,lastSegment:p.segment,from:range.from,to:range.to,
      periods:1,status,...(a===null?{}:{markerName:a.markerName,targetName:a.targetName,planId:a.planId,system:a.system})});
  }
  return assigned?{basis:"recorded_instruction_not_outcome",assigned,executed,notExecuted,unassigned,
    intervals:groups.map(({key,...g})=>g)}:null;
}


// The runtime modern_433 adapter has three CM slots. Its documented single
// pivot can be explicitly assigned the canonical holding_midfielder role.
// Never assume any CM is a screen; older saves retain their original gate.
// En eksplisitt, entydig sikringsrolle har prioritet over høyeste CM-fit.
export function explicitNamedMarkingHoldingScreen(session){
  if(session?.causalNamedMarkingHoldingMidfielderVersion!==1||
    session.selectedFormationId!=="modern_433"||session.markingSystem!=="man_oriented")return null;
  const candidates=arr(session.lineupSnapshot).filter(p=>p?.position==="CM"&&p.roleId==="holding_midfielder");
  if(candidates.length!==1)return null;
  const screen=candidates[0];
  return screen.matchFitKnown===true&&Number.isFinite(screen.matchScore)&&screen.matchScore>=55&&screen.matchScore<=100?screen:null;
}
export function namedMarkingScreenCompatible(session,screen){
  return screen?.position==="DM"&&screen.roleId==="balancing_six"||
    session?.causalNamedMarkingHoldingMidfielderVersion===1&&session.selectedFormationId==="modern_433"&&
    screen?.position==="CM"&&screen.roleId==="holding_midfielder"&&
    explicitNamedMarkingHoldingScreen(session)?.playerId===screen.playerId;
}
