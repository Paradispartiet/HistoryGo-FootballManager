// FM AI 11.3: measure 3-round development periods without pretending to predict results.
import {buildCoupledCampaignAdvice} from "./football-manager-coupled-campaign.js";
import {getRoleFamiliarity} from "./football-role-familiarity-engine.js";
const round=x=>Math.round(x*100)/100;
const mean=values=>values.length?round(values.reduce((a,b)=>a+b,0)/values.length):null;
const key=(playerId,roleId)=>JSON.stringify([playerId,roleId]);
function summarize(arm,start,end,initialStore){
  const weeks=arm.weeks.slice(start,end),last=weeks.at(-1);
  if(!last)return null;
  const previous=start>0?arm.weeks[start-1]:null;
  const roleBaseline=new Map(previous?.players.flatMap(p=>p.roles.map(r=>[key(p.playerId,r.roleId),r.value]))??[]);
  const roleChanges=last.players.flatMap(p=>p.roles.map(r=>r.value-(previous?(roleBaseline.get(key(p.playerId,r.roleId))??getRoleFamiliarity(initialStore,p.playerId,r.roleId)):getRoleFamiliarity(initialStore,p.playerId,r.roleId))));
  const minutes=new Map();
  for(const w of weeks)for(const p of w.players)minutes.set(p.playerId,(minutes.get(p.playerId)??0)+p.minutes);
  const edges=weeks.map(w=>w.selection.opponentEdge);
  const sessions=weeks.flatMap(w=>w.applied);
  return {completedRounds:weeks.length,plannedMinutes:weeks.reduce((n,w)=>n+w.plannedMinutes,0),
    uniqueStarters:[...minutes.values()].filter(n=>n>0).length,
    meanTeamFit:mean(weeks.map(w=>w.selection.teamScore)),
    meanPostMatchLoad:mean(weeks.map(w=>w.selection.meanPostMatchLoad)),
    meanOpponentEdge:edges.every(Number.isFinite)?mean(edges):null,
    highLoadAppearances:weeks.reduce((n,w)=>n+w.players.filter(p=>p.minutes>0&&p.postMatch.load>=80).length,0),
    trainingSessions:sessions.length,uniqueTrainedPlayers:new Set(sessions.map(s=>s.playerId)).size,
    roleSessions:sessions.filter(s=>s.trackId==="role_drills").length,
    rolePairCount:roleChanges.length,meanRoleChange:mean(roleChanges),
    endAvailable:last.players.filter(p=>p.after.injuryWeeks===0&&p.after.returnWeeks===0).length,
    endInjured:last.players.filter(p=>p.after.injuryWeeks>0).length,
    endHighLoad:last.players.filter(p=>p.after.load>=65).length,
    coveredPlayers:last.players.length,
    players:last.players.map(p=>({playerId:p.playerId,name:p.name,minutes:minutes.get(p.playerId),
      trainingSessions:sessions.filter(s=>s.playerId===p.playerId).length,load:p.after.load,injuryWeeks:p.after.injuryWeeks,returnWeeks:p.after.returnWeeks,
      roles:p.roles.map(r=>({roleId:r.roleId,value:r.value,change:r.value-(previous?(roleBaseline.get(key(p.playerId,r.roleId))??getRoleFamiliarity(initialStore,p.playerId,r.roleId)):getRoleFamiliarity(initialStore,p.playerId,r.roleId))}))}))};
}
export function buildSeasonPlanningAdvice(args={}){
  const horizon=args.horizon??6;
  const result=buildCoupledCampaignAdvice({...args,horizon,adaptive:true,seasonPlanning:true});
  if(result.status!=="adaptive"||!result.seasonPlanning)return result;
  const store=args.developmentContext.roleFamiliarity,phases=[];
  for(let start=0;start<horizon;start+=3){
    const end=Math.min(horizon,start+3),requested=end-start,commonEnd=Math.min(end,result.comparableRounds);
    const reference=summarize(result.reference,start,end,store),revised=summarize(result.revised,start,end,store);
    // Compare exactly the same completed fixtures, never a three-week and a one-week average.
    const a=commonEnd>start?summarize(result.reference,start,commonEnd,store):null;
    const b=commonEnd>start?summarize(result.revised,start,commonEnd,store):null;
    const delta=(x,y)=>x===null||y===null?null:round(y-x);
    phases.push({phase:phases.length+1,firstRound:result.fixtures[start].round,lastRound:result.fixtures[end-1].round,requestedRounds:requested,
      comparableRounds:Math.max(0,commonEnd-start),reference,revised,
      difference:a&&b?{meanTeamFit:delta(a.meanTeamFit,b.meanTeamFit),meanPostMatchLoad:delta(a.meanPostMatchLoad,b.meanPostMatchLoad),
        meanRoleChange:delta(a.meanRoleChange,b.meanRoleChange),uniqueStarters:b.uniqueStarters-a.uniqueStarters,
        trainingSessions:b.trainingSessions-a.trainingSessions,endAvailable:b.endAvailable-a.endAvailable}:null});
  }
  const common=result.comparableRounds;
  return {...result,status:"season",phases,totals:{reference:summarize(result.reference,0,common,store),revised:summarize(result.revised,0,common,store)},
    review:"Kontroller faktiske kamper, skader, trening og klubbprioriteringer ved hvert tre-runders kontrollpunkt. Beregn planen på nytt med oppdatert karrieretilstand; scenarioet oppdaterer ikke spillet automatisk."};
}
