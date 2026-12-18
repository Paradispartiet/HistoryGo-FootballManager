// FM AI 11.6: explicit club priorities, comparable motor-derived scenarios, no predicted table.
import {buildSeasonPlanningAdvice} from "./football-manager-season-planning.js";
import {calculateIndividualCapacity} from "./football-individual-training.js";
const rows=x=>Array.isArray(x)?x:[];
const int=x=>Number.isSafeInteger(x)&&x>=0;
const score=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=100;
const round=x=>Math.round(x*100)/100;
const mean=a=>a.length?round(a.reduce((n,x)=>n+x,0)/a.length):null;
const text=x=>typeof x==="string"&&x.trim()?x.trim().slice(0,500):null;
const fail=reason=>({status:"unavailable",execution:false,reason});
export const CLUB_PRIORITIES=Object.freeze(["sports","sustainability","development"]);
function actualStanding(s){
  if(!s||![s.position,s.clubCount,s.played,s.points,s.won,s.drawn,s.lost,s.totalRounds].every(int)||
    s.position<1||s.position>s.clubCount||s.played>s.totalRounds||s.won+s.drawn+s.lost!==s.played||
    s.points!==3*s.won+s.drawn)return null;
  return {position:s.position,clubCount:s.clubCount,played:s.played,points:s.points,won:s.won,drawn:s.drawn,lost:s.lost,totalRounds:s.totalRounds};
}
function summarize(arm,n){
  const w=arm.weeks.slice(0,n),last=w.at(-1);if(!last)return null;
  const minutes=new Map(),sessions=new Map();
  for(const week of w){
    for(const p of week.players)minutes.set(p.playerId,(minutes.get(p.playerId)??0)+p.minutes);
    for(const a of week.applied)sessions.set(a.playerId,(sessions.get(a.playerId)??0)+1);
  }
  return {rounds:w.length,minutes:w.reduce((n,x)=>n+x.plannedMinutes,0),
    meanTeamFit:mean(w.map(x=>x.selection.teamScore)),meanLoad:mean(w.map(x=>x.selection.meanPostMatchLoad)),
    highLoadAppearances:w.reduce((n,x)=>n+x.players.filter(p=>p.minutes>0&&p.postMatch.load>=80).length,0),
    uniqueStarters:[...minutes.values()].filter(x=>x>0).length,
    maxPlayerMinutes:Math.max(0,...minutes.values()),individualSessions:[...sessions.values()].reduce((n,x)=>n+x,0),
    trainedPlayers:sessions.size,availableAtEnd:last.players.filter(p=>p.after.injuryWeeks===0&&p.after.returnWeeks===0).length,
    players:last.players.map(p=>({playerId:p.playerId,name:p.name,minutes:minutes.get(p.playerId),sessions:sessions.get(p.playerId)??0,load:p.after.load}))};
}
export function buildClubStrategyAdvice({clubContext,priority="sports",...args}={}){
  const {snapshot,teamFit,developmentContext:dc,rotationContext:rc}=args;
  if(!CLUB_PRIORITIES.includes(priority))return fail("Velg en dokumentert strategisk prioritering.");
  if(!clubContext||!text(clubContext.clubName)||!dc||!rc||!Array.isArray(snapshot?.evidence)||
    !Number.isSafeInteger(snapshot?.asOf?.season)||clubContext.season!==snapshot.asOf.season)return fail("Gyldig klubb- og sesonggrunnlag kreves.");
  const roster=snapshot.evidence;
  if(!roster.length||new Set(roster.map(p=>p.playerId)).size!==roster.length)return fail("Spillertroppen kunne ikke valideres.");
  const known=roster.filter(p=>p.condition&&score(p.condition.load)&&typeof p.condition.injured==="boolean"&&Number.isFinite(p.condition.recommendedMinutes));
  const eligible=new Set(known.filter(p=>!p.condition.injured&&p.condition.recommendedMinutes>=90).map(p=>p.playerId));
  const roles=rows(teamFit?.assignments).filter(a=>a?.isComplete===true&&typeof a.slot?.position==="string");
  const required=new Map();for(const a of roles)required.set(a.slot.position,(required.get(a.slot.position)??0)+1);
  const active=new Set(roster.map(p=>p.playerId));
  const players=rows(dc.players).filter(p=>active.has(p.id));
  const depth=[...required].map(([position,slots])=>({position,slots,
    eligiblePlayers:new Set(players.filter(p=>eligible.has(p.id)&&[...rows(p.naturalPositions),...rows(p.usablePositions)].includes(position)).map(p=>p.id)).size}));
  const capacity=calculateIndividualCapacity(dc.catalogue,{staffCategories:dc.staffCategories});
  const reserved=rows(dc.assignments).length;
  const baseline=buildSeasonPlanningAdvice({...args,clubPriority:null,experiencePriorityIds:[]});
  if(baseline.status!=="season")return baseline;
  const selected=buildSeasonPlanningAdvice({...args,clubPriority:priority,experiencePriorityIds:[]});
  if(selected.status!=="season")return selected;
  const a=baseline.revised,b=selected.revised,n=Math.min(a.completedRounds,b.completedRounds);
  const reference=summarize(a,n),proposed=summarize(b,n);
  const periods=[];
  for(let start=0;start<n;start+=3){
    const end=Math.min(n,start+3),x=a.weeks.slice(start,end),y=b.weeks.slice(start,end);
    periods.push({firstRound:x[0].round,lastRound:x.at(-1).round,rounds:x.length,
      referenceFit:mean(x.map(w=>w.selection.teamScore)),proposedFit:mean(y.map(w=>w.selection.teamScore)),
      referenceLoad:mean(x.map(w=>w.selection.meanPostMatchLoad)),proposedLoad:mean(y.map(w=>w.selection.meanPostMatchLoad)),
      changedLineups:y.filter((w,i)=>w.selection.key!==x[i].selection.key).length});
  }
  return {status:"club_strategy",execution:false,priority,horizon:baseline.horizon,comparableRounds:n,completed:{reference:a.completedRounds,proposed:b.completedRounds},
    club:{name:text(clubContext.clubName),boardExpectation:text(clubContext.boardExpectation),seasonObjective:text(clubContext.seasonObjective),standing:actualStanding(clubContext.standing)},
    roster:{active:roster.length,known:known.length,available:eligible.size,injured:known.filter(p=>p.condition.injured).length,
      limited:known.filter(p=>!p.condition.injured&&p.condition.recommendedMinutes<90).length,depth},
    training:{capacity,reserved,free:Math.max(0,capacity-reserved),staffCategories:rows(dc.staffCategories).filter(x=>typeof x==="string")},
    reference,proposed,periods,changedLineups:periods.reduce((sum,p)=>sum+p.changedLineups,0),
    limitation:"Styrets registrerte mål vises som tekst, uten automatisk tolkning til en strategi eller prognose. Begge alternativer er dynamiske 4–9-runders scenarioer med samme trening og kandidatpool. Den valgte klubbprioriteringen virker kun innen ett poeng av beste 55/45-balanse: sportslig lagfit, lavere belastning eller færre hittil simulerte startminutter. Ordinær rollefortrolighet avgjør deretter. Fysiske adgangskrav beholdes. Posisjonsdekning er ikke en garanti for at flere posisjoner kan dekkes samtidig. Ingen beregnede tabellplasseringer, budsjetter, overganger eller nye spillere. Ingen lagring."};
}
