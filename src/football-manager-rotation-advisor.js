// FM AI 10.8: deterministic multi-match rotation scenarios, never a save write.
import {buildLineupPortfolio} from "./football-manager-lineup-advisor.js";
import {prepareOpponentAdvice} from "./football-manager-opponent-advisor.js";
import {createManagerConsultation} from "./football-manager-consultation.js";
import {applyMatchLoad,applyWeeklyRecovery,returnToPlayAdvice,isInjured} from "./football-player-condition.js";

const rows=x=>Array.isArray(x)?x:[];
const id=x=>typeof x==="string"&&x.trim().length>0;
const range=(x,min,max)=>typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;
const count=x=>Number.isSafeInteger(x)&&x>=0;
const stable=(a,b)=>a<b?-1:a>b?1:0;
const round=x=>Math.round(x*100)/100;
const mean=(sum,n)=>n?round(sum/n):null;
const beamWidth=2;
const maxFixtures=3;
const highLoad=80; // Existing workload reaction threshold, not a medical limit.
function fixtureList(input){
  if(!Array.isArray(input)||input.length<2||input.length>maxFixtures)return null;
  const seen=new Set();
  for(const [i,f] of input.entries()){
    if(!id(f?.fixtureId)||seen.has(f.fixtureId)||!Number.isSafeInteger(f.round)||f.round<1||
      f.isCurrent!==(i===0)||!id(f.opponent?.id)||!id(f.opponent?.name)||!["home","away"].includes(f.homeAway)||
      (i>0&&f.round!==input[i-1].round+1))return null;
    seen.add(f.fixtureId);
  }
  return input;
}
function readConditions(snapshot,conditions,intensity){
  const active=new Map(rows(snapshot?.evidence).map(r=>[r.playerId,r]));
  const raw=new Map(),dupes=new Set();
  for(const c of rows(conditions)){
    if(!active.has(c?.playerId))continue;
    if(raw.has(c.playerId))dupes.add(c.playerId);
    else raw.set(c.playerId,c);
  }
  const known=new Map();
  for(const [key,c] of raw){
    if(dupes.has(key)||!range(c.load,0,100)||!count(c.returnWeeks)||!count(c.consecutiveFullMatches)||
       !count(c.matchesPlayed)||!Number.isFinite(c.minutesPlayed)||c.minutesPlayed<0||!range(c.form,-3,3)||
       (c.injury!=null&&(!Number.isSafeInteger(c.injury.weeksOut)||c.injury.weeksOut<1)))continue;
    const e=active.get(key),p=createManagerConsultation(snapshot,key,90)?.physical;
    if(!p||p.currentLoad!==c.load||p.injured!==isInjured(c)||
      p.recommendedMinutes!==returnToPlayAdvice(c,{intensity}).recommendedMinutes||
      e.minuteComparison?.intensity!==intensity)continue;
    known.set(key,{...c,injury:c.injury?{...c.injury}:null});
  }
  return {active,known};
}
function fitFor(candidate){
  return {completeCount:11,totalSlots:11,teamScore:candidate.teamScore,metrics:candidate.metrics,
    relationships:{relationshipScore:candidate.relationshipScore}};
}
function newState(conditions){
  return {key:"",conditions,steps:[],fitSum:0,edgeSum:0,edgeKnown:0,loadSum:0,highLoadAppearances:0,peakLoad:0};
}
function take(state,option,fixture,index,trainingIntensity,matchIntensity){
  const recovered=index===0?state.conditions:applyWeeklyRecovery(state.conditions,{trainingIntensity});
  const map=new Map(recovered.map(c=>[c.playerId,c]));
  const ids=option.lineup.map(s=>s.playerId);
  if(ids.length!==11||new Set(ids).size!==11||ids.some(key=>{
    const c=map.get(key);return !c||isInjured(c)||returnToPlayAdvice(c,{intensity:matchIntensity}).recommendedMinutes<90;
  }))return null;
  const played=ids.map(playerId=>({playerId,minutes:90}));
  const next=applyMatchLoad(recovered,{played,intensity:matchIntensity});
  const after=new Map(next.map(c=>[c.playerId,c]));
  const loads=ids.map(key=>after.get(key)?.load);
  if(!loads.every(x=>range(x,0,100)))return null;
  const loadSum=loads.reduce((a,b)=>a+b,0),peak=Math.max(...loads),high=loads.filter(x=>x>=highLoad).length;
  const edge=option.assessments[index]?.edge??null;
  const step={fixtureId:fixture.fixtureId,round:fixture.round,opponentId:fixture.opponent.id,opponentName:fixture.opponent.name,
    homeAway:fixture.homeAway,teamScore:option.teamScore,opponentEdge:edge,plannedMinutes:990,
    meanPostMatchStarterLoad:mean(loadSum,11),peakPostMatchStarterLoad:peak,highLoadAppearances:high,
    lineup:option.lineup.map(s=>({slotId:s.slotId,position:s.position,roleId:s.roleId,playerId:s.playerId,name:s.name,
      beforeLoad:map.get(s.playerId).load,afterLoad:after.get(s.playerId).load,minutes:90}))};
  return {key:state.key+"|"+option.key,conditions:next,steps:[...state.steps,step],
    fitSum:state.fitSum+option.teamScore,edgeSum:state.edgeSum+(edge??0),edgeKnown:state.edgeKnown+(edge===null?0:1),
    loadSum:state.loadSum+loadSum,highLoadAppearances:state.highLoadAppearances+high,peakLoad:Math.max(state.peakLoad,peak)};
}
const sports=(a,b)=>b.fitSum-a.fitSum||a.highLoadAppearances-b.highLoadAppearances||a.loadSum-b.loadSum||stable(a.key,b.key);
const rotation=(a,b)=>a.highLoadAppearances-b.highLoadAppearances||a.peakLoad-b.peakLoad||a.loadSum-b.loadSum||sports(a,b);
const balanceValue=a=>0.55*a.fitSum+0.45*(100*a.steps.length-a.loadSum/11);
const balance=(a,b)=>balanceValue(b)-balanceValue(a)||rotation(a,b);
const opponent=(a,b)=>b.edgeSum-a.edgeSum||sports(a,b);
function describe(state,known,active,promises){
  const used=new Map();
  for(const step of state.steps)for(const p of step.lineup)used.set(p.playerId,(used.get(p.playerId)||0)+90);
  const after=new Map(state.conditions.map(c=>[c.playerId,c]));
  return {key:state.key,matches:state.steps,plannedMinutes:990*state.steps.length,uniqueStarters:used.size,
    meanTeamScore:mean(state.fitSum,state.steps.length),meanPostMatchStarterLoad:mean(state.loadSum,state.steps.length*11),
    peakPostMatchStarterLoad:state.peakLoad,highLoadAppearances:state.highLoadAppearances,
    totalOpponentEdge:state.edgeKnown===state.steps.length?round(state.edgeSum):null,
    playersWithOpenPromisesUsed:[...promises].filter(key=>used.has(key)).length,
    playerMinutes:[...known.keys()].filter(key=>used.has(key)||promises.has(key)).map(key=>({playerId:key,name:active.get(key).name,
      minutes:used.get(key)||0,initialLoad:known.get(key).load,finalLoad:after.get(key)?.load??null,openPromise:promises.has(key)}))
      .sort((a,b)=>b.minutes-a.minutes||stable(a.playerId,b.playerId))};
}
export function buildRotationPlans({snapshot,teamFit,evaluate,fixtures,plan,conditions,matchIntensity,trainingIntensity,maxEvaluations=72}={}){
  const fail=reason=>({status:"unavailable",reason,execution:false});
  const schedule=fixtureList(fixtures);
  if(!schedule||!range(matchIntensity,0.6,1.6)||!range(trainingIntensity,0.5,1.6)||
     !Number.isSafeInteger(maxEvaluations)||maxEvaluations<12||maxEvaluations>120)
    return fail("To eller tre sammenhengende serierunder og et dokumentert intensitetsgrunnlag kreves.");
  const portfolio=buildLineupPortfolio({snapshot,teamFit,evaluate,maxEvaluations,opponentContext:{fixture:schedule[0],plan},includeRotationCandidates:true});
  if(portfolio.status!=="portfolio")return fail(portfolio.reason);
  const {active,known}=readConditions(snapshot,conditions,matchIntensity);
  const candidates=portfolio.rotationCandidates.filter(c=>c.lineup.every(p=>known.has(p.playerId)));
  if(!candidates.length)return fail("Ingen kontrollert startellever har fullstendig, samsvarende fysisk grunnlag.");
  const relevant=new Set(candidates.flatMap(c=>c.lineup.map(s=>s.playerId)));
  const initial=[...known.values()].filter(c=>relevant.has(c.playerId));
  const advisors=schedule.map((fixture,i)=>prepareOpponentAdvice({fixture,plan,allowFuture:i>0}));
  const options=candidates.map(c=>({...c,assessments:advisors.map(a=>{try{return a?.assess(fitFor(c))??null;}catch{return null;}})}));
  const fullOpponentCoverage=advisors.every(Boolean)&&options.every(o=>o.assessments.every(Boolean));
  const strategies=[["sport",sports],["rotation",rotation],["balance",balance],...(fullOpponentCoverage?[["opponent",opponent]]:[])];
  const promises=new Set([...relevant].filter(key=>{
    const h=createManagerConsultation(snapshot,key)?.history;
    return h?.promises.some(p=>p.engineStatus==="active"&&p.openedSeason===p.asOfSeason);
  }));
  const historyCoverage=[...relevant].filter(key=>!!createManagerConsultation(snapshot,key)?.history).length;
  let beam=[newState(initial)],expanded=0,rejected=0,completedMatches=0;
  for(const [index,fixture] of schedule.entries()){
    const next=[];
    for(const state of beam)for(const option of options){
      expanded++;
      const n=take(state,option,fixture,index,trainingIntensity,matchIntensity);
      if(n)next.push(n);else rejected++;
    }
    if(!next.length)break;
    completedMatches++;
    const chosen=new Map();
    for(const [,order] of strategies)for(const n of next.slice().sort(order).slice(0,beamWidth))chosen.set(n.key,n);
    beam=[...chosen.values()];
  }
  let fixed=newState(initial),fixedBlockedRound=null;
  const current=options.find(c=>c.key===portfolio.current.key);
  for(const [index,fixture] of schedule.entries()){
    const next=current?take(fixed,current,fixture,index,trainingIntensity,matchIntensity):null;
    if(!next){fixedBlockedRound=fixture.round;fixed=null;break;}
    fixed=next;
  }
  const summarize=s=>describe(s,known,active,promises);
  const profiles=completedMatches===schedule.length?strategies.map(([profile,order])=>({profile,plan:summarize(beam.slice().sort(order)[0])})):[];
  return {status:"rotation",execution:false,engineAuthority:true,fixtures:schedule.map(f=>({fixtureId:f.fixtureId,round:f.round,opponentName:f.opponent.name,homeAway:f.homeAway})),
    profiles,fixedLineup:fixed?summarize(fixed):null,fixedBlockedRound,fullOpponentCoverage,
    coverage:{activePlayers:active.size,knownConditions:known.size,candidatePlayers:relevant.size,historyCoverage},
    search:{teamFitEvaluations:portfolio.search.evaluations,candidateCount:options.length,expanded,rejected,completedMatches,
      requestedMatches:schedule.length,beamWidthPerPriority:beamWidth,exhaustive:false},
    assumptions:{matchIntensity,trainingIntensity,weeklyRecoveryBetweenMatches:1,minutesPerStarter:90,highLoadThreshold:highLoad},
    limitation:"Scenario for to–tre påfølgende serierunder, én ukes restitusjon mellom kampene med samme antatte treningsintensitet. Fast formasjon, roller og kampplan. Lagfit er målt nå, ikke fremtidig form eller kampresultat. Bare XI fra det avgrensede 10.6-søket; reserver som er utilgjengelige nå, kan mangle i senere alternativer. Ingen nye skader, individuelle treningseffekter, kampbytter eller resultater simuleres. Åpne løfter vises kun som planlagt bruk, ikke oppfyllelse. Ingen lagring eller automatisk beslutning."};
}
