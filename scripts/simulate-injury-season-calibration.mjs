// Condition-engine season calibration, not a full match or browser simulation.
import { createCondition, isInjured, conditionFor, injuryHistorySummary, applyTrainingInjuries,
  applyMatchToConditions, applyWeeklyRecovery, returnToPlayAdvice } from "../src/football-player-condition.js";
import { liveContactInjuryCandidate, CONTACT_INJURY_RATE_PER_90 } from "../src/football-contact-injuries.js";

const seeds=300,weeks=30,ids=Array.from({length:18},(_,i)=>"cal-"+i);
const policies=[
  {name:"rotation",intensity:1,training:0.85,rotate:true},
  {name:"ordinary",intensity:1,training:1,rotate:false},
  {name:"overload",intensity:1.24,training:1.6,rotate:false}
];
function stream(seed,week,phase){
  let state=(Math.imul(seed,7919)+Math.imul(week,104729)+Math.imul(phase,65537))>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
// Key contact draws by player, week and interval rather than sequence of selection.
function contactDraw(seed,week,index,interval,channel){
  let x=(Math.imul(seed,0x9e3779b1)^Math.imul(week,0x85ebca6b)^Math.imul(index+1,0xc2b2ae35)^Math.imul(interval+1,0x27d4eb2d)^channel)>>>0;
  x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296;
}
function simulate(policy,seed){
  let squad=ids.map(id=>createCondition(id));
  const totals={injuries:0,relapses:0,contact:0,tackle:0,unavailable:0,load:0,
    shortStarts:0,abandoned:0,playedInjured:0,minutes:0,contactExposureMinutes:0,
    exceededReturn:0,substitutions:0,invalidTime:0};
  for(let week=1;week<=weeks;week++){
    const restedIds=policy.rotate?squad.filter(p=>p.load>=55||p.returnWeeks>0).map(p=>p.playerId):[];
    squad=applyTrainingInjuries(squad,{week,playerIds:ids,restedIds,intensity:policy.training,rng:stream(seed,week,1)});
    const available=squad.filter(p=>!isInjured(p));
    if(policy.rotate)available.sort((a,b)=>a.load-b.load||a.minutesPlayed-b.minutesPlayed||a.playerId.localeCompare(b.playerId));
    const lineup=available.slice(0,11).map(p=>p.playerId);
    const bench=available.slice(11).map(p=>p.playerId);
    if(lineup.length<11)totals.shortStarts++;
    if(lineup.length<7){totals.abandoned++;totals.unavailable+=squad.filter(isInjured).length;totals.load+=squad.reduce((n,p)=>n+p.load,0)/ids.length;squad=applyWeeklyRecovery(squad,{trainingIntensity:policy.training});continue;}
    const minutes=new Map(),withdrawals=[];
    let quota=3,elapsed=0;
    const replace=id=>{
      const index=lineup.indexOf(id);
      if(index<0)return;
      if(quota>0&&bench.length){lineup[index]=bench.shift();quota--;totals.substitutions++;}
      else lineup.splice(index,1);
    };
    // 15-minute intervals provide a prospective full-match exposure experiment,
    // including the last interval not yet wired into the production contact pilot.
    for(let interval=0;interval<6;interval++){
      const end=(interval+1)*15;
      if(policy.rotate&&quota>0&&bench.length){
        for(const id of [...lineup]){
          const p=conditionFor(squad,id);
          const advice=returnToPlayAdvice(p,{intensity:policy.intensity});
          if(p.returnWeeks>0&&(minutes.get(id)||0)>=advice.recommendedMinutes&&quota>0&&bench.length)replace(id);
        }
      }
      for(const id of [...lineup]){
        if(isInjured(conditionFor(squad,id)))totals.playedInjured++;
        const before=minutes.get(id)||0;
        minutes.set(id,before+15);
        totals.contactExposureMinutes+=15;
        const i=ids.indexOf(id);
        const candidate=liveContactInjuryCandidate({playerId:id,playedMinutes:before+15,checkedMinutes:before,
          rng:()=>contactDraw(seed,week,i,interval,0x12345),
          tackleInjuries:true,mechanismRng:()=>contactDraw(seed,week,i,interval,0xabcde)});
        if(candidate?.injury){
          withdrawals.push({playerId:id,minute:end,injury:candidate.injury});
          totals[candidate.injury.kind==="tackle"?"tackle":"contact"]++;
          if(end<90)replace(id);
        }
      }
      elapsed=end;
      if(lineup.length<7){totals.abandoned++;break;}
    }
    const played=[...minutes].map(([playerId,minutes])=>({playerId,minutes}));
    const totalMinutes=played.reduce((n,p)=>n+p.minutes,0);
    totals.minutes+=totalMinutes;
    if(played.some(p=>p.minutes>elapsed)||totalMinutes>elapsed*11||quota<0||new Set(played.map(p=>p.playerId)).size!==played.length)totals.invalidTime++;
    for(const appearance of played){
      const p=conditionFor(squad,appearance.playerId);
      if(p.returnWeeks>0&&appearance.minutes>returnToPlayAdvice(p,{intensity:policy.intensity}).recommendedMinutes)totals.exceededReturn++;
    }
    squad=applyMatchToConditions(squad,{played,intensity:policy.intensity,activePlayerIds:ids,
      injuryWithdrawals:withdrawals,rng:stream(seed,week,2)});
    totals.unavailable+=squad.filter(isInjured).length;
    totals.load+=squad.reduce((n,p)=>n+p.load,0)/ids.length;
    squad=applyWeeklyRecovery(squad,{trainingIntensity:policy.training});
  }
  totals.injuries=squad.reduce((n,p)=>n+injuryHistorySummary(p).total,0);
  totals.relapses=squad.reduce((n,p)=>n+injuryHistorySummary(p).relapses,0);
  totals.load/=weeks;
  return totals;
}
const results=Object.fromEntries(policies.map(p=>{
  const rows=Array.from({length:seeds},(_,i)=>simulate(p,i+1));
  return [p.name,Object.fromEntries(Object.keys(rows[0]).map(k=>[k,rows.reduce((n,r)=>n+r[k],0)/seeds]))];
}));
console.log("INJURY_CALIBRATION_JSON "+JSON.stringify({seeds,weeks,squadSize:ids.length,totalSeasons:seeds*policies.length,results}));
let failed=0;
function check(label,pass){console.log((pass?"PASS ":"FAIL ")+label);if(!pass)failed++;}
const a=results.rotation,b=results.ordinary,c=results.overload;
check("900 simulated seasons never select an injured player",Object.values(results).every(r=>r.playedInjured===0));
check("playing minutes and substitutions stay within bounds",Object.values(results).every(r=>r.invalidTime===0&&r.substitutions<=weeks*3));
check("rotation reduces carried load",a.load<b.load&&b.load<c.load);
check("overload increases injuries",c.injuries>a.injuries&&c.injuries>b.injuries);
check("overload increases unavailable player-weeks",c.unavailable>a.unavailable&&c.unavailable>b.unavailable);
check("overload increases relapses",c.relapses>a.relapses);
check("all policies retain independent contact and tackle injuries",Object.values(results).every(r=>r.contact>0&&r.tackle>0));
check("total injury ledger includes all contact events",Object.values(results).every(r=>r.injuries>=r.contact+r.tackle));
check("contact rate remains near configured per-minute rate",Object.values(results).every(r=>Math.abs((r.contact+r.tackle)/(r.contactExposureMinutes/90)-CONTACT_INJURY_RATE_PER_90)<0.004));
check("tackle proportion within preliminary calibration band",Object.values(results).every(r=>{const share=r.tackle/(r.contact+r.tackle);return share>0.35&&share<0.55;}));
check("repeat seed reproduces complete season",JSON.stringify(simulate(policies[2],17))===JSON.stringify(simulate(policies[2],17)));
check("rotation produces fewer excessive comeback minutes",a.exceededReturn<c.exceededReturn);
if(failed)process.exitCode=1;
