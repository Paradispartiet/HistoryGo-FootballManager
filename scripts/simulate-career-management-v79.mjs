// FM 7.9: paired synthetic career experiment, not a browser league or score simulation.
import { createCondition, isInjured, applyTrainingInjuries, applyMatchToConditions, applyWeeklyRecovery, applyIndividualTrainingEffects, applySummerBreak, injuryHistorySummary, workloadReaction, fatigueFactorFor } from "../src/football-player-condition.js";
import { openPlayerPromise, advancePlayerPromises } from "../src/football-player-promises.js";
import { observeMotivationHistory } from "../src/football-player-motivation.js";
import { playerCareerMemory } from "../src/football-career-memory.js";
import { buildTrainingLearningFactors } from "../src/football-training-motivation.js";
import { summarizeMatchMotivation } from "../src/football-match-motivation.js";
import { normalizeIndividualTrainingCatalogue, resolveIndividualTrainingWeek } from "../src/football-individual-training.js";
import { applyTrainingRoleGrowth, getRoleFamiliarity } from "../src/football-role-familiarity-engine.js";

export function runCareerCalibration({seeds=6,seedOffset=0,matchRunner=null}={}){
 if(!Number.isSafeInteger(seeds)||seeds<1||seeds>100||!Number.isSafeInteger(seedOffset)||seedOffset<0)throw Error('Invalid calibration seed range');
 const ids=Array.from({length:18},(_,i)=>"cal-career-"+i);
 const players=Object.fromEntries(ids.map(id=>[id,{id,name:id}]));
 const catalogue=normalizeIndividualTrainingCatalogue({tracks:[{id:"role",name:"Rolletrening",requires:"role",familiarityGrowth:7,loadDelta:3,relatedStaffTypes:["coach"]}]});
 const policies=[{name:"rotation",training:0.85,intensity:1,rotate:true,keep:true},{name:"ordinary",training:1,intensity:1,rotate:false,keep:true},{name:"overload",training:1.6,intensity:1.24,rotate:false,keep:false}];
 let checks=0;
 const check=(v,msg)=>{if(!v)throw Error("Career 7.9: "+msg);checks++};
 const rngFor=(seed,season,week,phase)=>{let x=(seed*7919+season*19793+week*104729+phase*65537)>>>0;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}};
 const run=(policy,seed)=>{
  let conditions=ids.map(id=>createCondition(id,id)),history=[],promises=[],threads=[],familiarity={};
  let load=0,unavailable=0,playedInjured=0,modifiers=0,positive=0,negative=0,shortLineups=0,learning=0;
  let points=0,neutralPoints=0,wins=0,draws=0,losses=0,goalsFor=0,goalsAgainst=0,xgFor=0,xgAgainst=0,neutralXgFor=0,neutralXgAgainst=0,appliedMotivation=0;
  for(let season=1;season<=3;season++){
   if(season>1){
    const prior=playerCareerMemory(threads,promises,ids[17],{season,week:1,day:1});
    check(prior?.decisions===season-1,"one dated prior-season plan per completed season");
    conditions=applySummerBreak(conditions);
    check(conditions.every(p=>p.load===0&&!isInjured(p)),"summer resets physical condition");
   }
   for(let week=1;week<=30;week++){
    const date={season,week,day:7},target=ids[17];
    const restedIds=policy.rotate?conditions.filter(p=>p.load>=55||p.returnWeeks>0).map(p=>p.playerId):[];
    conditions=applyTrainingInjuries(conditions,{week,playerIds:ids,restedIds,intensity:policy.training,rng:rngFor(seed,season,week,1)});
    let eligible=conditions.filter(p=>!isInjured(p));
    if(policy.rotate)eligible.sort((a,b)=>a.load-b.load||a.minutesPlayed-b.minutesPlayed||a.playerId.localeCompare(b.playerId));
    if(week>=7&&week<=9&&policy.keep&&eligible.some(p=>p.playerId===target))eligible=[eligible.find(p=>p.playerId===target),...eligible.filter(p=>p.playerId!==target)];
    const starters=eligible.slice(0,11),starterIds=new Set(starters.map(p=>p.playerId));
    const played=starters.map(p=>({playerId:p.playerId,minutes:90}));
    if(starters.length<11)shortLineups++;
    playedInjured+=starters.filter(isInjured).length;
    const selectionSnapshot=conditions.map(p=>({playerId:p.playerId,name:p.name,started:starterIds.has(p.playerId),available:!isInjured(p)}));
    const match={matchId:"cal-"+season+"-"+week,selectionSnapshot,appearances:played};
    const inbox={threads,playerPromises:promises,motivationHistory:history};
    const modifier=summarizeMatchMotivation(inbox,starters,conditions,season,week);
    check(modifier.modifier>=-2&&modifier.modifier<=2,"bounded match modifier");
    check(!starters.some(p=>p.load>=65)&&starters.length===11||modifier.modifier<=0,"no bonus with high load or incomplete lineup");
    if(week<=3)check(modifier.modifier===0,"no new season bonus before sufficient evidence");
    modifiers+=modifier.modifier;if(modifier.modifier>0)positive++;if(modifier.modifier<0)negative++;
    let outcome="draw";
    if(typeof matchRunner==="function"){
      const conditionPenalty=starters.length?Math.round((1-starters.reduce((n,p)=>n+fatigueFactorFor(p),0)/starters.length)*27):0;
      const args={season,week,completeCount:starters.length,conditionPenalty,motivationModifier:modifier.modifier,rngFor:()=>rngFor(seed,season,week,3),rngAgainst:()=>rngFor(seed,season,week,4)};
      const actual=matchRunner(args),neutral=matchRunner({...args,motivationModifier:0});
      const point=r=>r.outcome==="win"?3:r.outcome==="draw"?1:0;
      check(["win","draw","loss"].includes(actual.outcome),"valid sporting outcome");
      check(Number.isFinite(actual.expectedGoals.for)&&Number.isFinite(actual.expectedGoals.against),"finite expected goals");
      const applied=actual.teamStrength-neutral.teamStrength;
      check(Math.abs(applied)<=2&&(!conditionPenalty||applied<=0),"bounded applied modifier");
      if(applied===0)check(JSON.stringify(actual.score)===JSON.stringify(neutral.score)&&JSON.stringify(actual.expectedGoals)===JSON.stringify(neutral.expectedGoals),"common streams preserve neutral counterfactual");
      points+=point(actual);neutralPoints+=point(neutral);appliedMotivation+=applied;
      wins+=actual.outcome==="win"?1:0;draws+=actual.outcome==="draw"?1:0;losses+=actual.outcome==="loss"?1:0;
      goalsFor+=actual.score.for;goalsAgainst+=actual.score.against;xgFor+=actual.expectedGoals.for;xgAgainst+=actual.expectedGoals.against;
      neutralXgFor+=neutral.expectedGoals.for;neutralXgAgainst+=neutral.expectedGoals.against;outcome=actual.outcome;
    }
    conditions=applyMatchToConditions(conditions,{played,activePlayerIds:ids,intensity:policy.intensity,rng:rngFor(seed,season,week,2),outcome});
    const updated=advancePlayerPromises(promises,match,date);promises=updated.promises;
    check(JSON.stringify(advancePlayerPromises(promises,match,date).promises)===JSON.stringify(promises),"promise replay is idempotent");
    history=observeMotivationHistory(history,match,date);
    if(week===6){
     const thread={id:"inbox:selection:cal:"+season,type:"assistant",eventKind:"unused_regular",playerId:target,playerName:target,deliveredSeason:season,deliveredWeek:week,deliveredDay:7,status:"resolved",resolvedChoiceId:"promise_minutes_30",resolvedAt:date,choices:[{id:"promise_minutes_30"}]};
     promises=openPlayerPromise(promises,thread,date);check(Boolean(promises),"synthetic explicit promise opens");threads.push(thread);
    }
    unavailable+=conditions.filter(isInjured).length;load+=conditions.reduce((n,p)=>n+p.load,0)/ids.length;
    conditions=applyWeeklyRecovery(conditions,{trainingIntensity:policy.training});
    if(restedIds.length)conditions=applyIndividualTrainingEffects(conditions,{loadDeltas:Object.fromEntries(restedIds.map(id=>[id,-8]))});
    const assignments=conditions.filter(p=>!isInjured(p)).slice(0,1).map(p=>({playerId:p.playerId,trackId:"role",roleId:"test-role"}));
    const conditionsById=Object.fromEntries(conditions.map(p=>[p.playerId,p]));
    const factors=buildTrainingLearningFactors({threads,playerPromises:promises,motivationHistory:history},assignments,conditionsById,season,week);
    const args={catalogue,assignments,playersById:players,conditionsById,staffCategories:["coach"],playsRoleThisWeek:Object.fromEntries(starters.map(p=>[p.playerId,"test-role"]))};
    const neutral=resolveIndividualTrainingWeek(args),adjusted=resolveIndividualTrainingWeek({...args,learningFactorsByPlayerId:factors});
    check(JSON.stringify(neutral.loadDeltas)===JSON.stringify(adjusted.loadDeltas)&&JSON.stringify(neutral.rehabWeeks)===JSON.stringify(adjusted.rehabWeeks)&&JSON.stringify(neutral.formDeltas)===JSON.stringify(adjusted.formDeltas),"motivation does not alter physical effects");
    conditions=applyIndividualTrainingEffects(conditions,adjusted);
    familiarity=applyTrainingRoleGrowth(familiarity,adjusted.familiarityGains);
    learning+=adjusted.familiarityGains.reduce((n,p)=>n+p.growth,0);
    check(conditions.every(p=>p.load>=0&&p.load<=100),"load remains bounded");
    check(ids.every(id=>getRoleFamiliarity(familiarity,id,"test-role")>=0&&getRoleFamiliarity(familiarity,id,"test-role")<=100),"learning remains bounded");
    if(week%10===0){({conditions,history,promises,threads,familiarity}=JSON.parse(JSON.stringify({conditions,history,promises,threads,familiarity})));check(conditions.length===18,"save/load preserves squad")}
   }
  }
  const career=playerCareerMemory(threads,promises,ids[17],{season:4,week:1,day:1});
  check(career?.decisions===3,"three seasons of promises retained");
  check(playedInjured===0,"never select injured player");
  if(typeof matchRunner==="function")check(wins+draws+losses===90&&points===wins*3+draws,"consistent three-season points ledger");
  return {...(typeof matchRunner==="function"?{points,neutralPoints,wins,draws,losses,goalsFor,goalsAgainst,xgFor,xgAgainst,neutralXgFor,neutralXgAgainst,appliedMotivation}:{}),injuries:conditions.reduce((n,p)=>n+injuryHistorySummary(p).total,0),unavailable,load:load/90,trust:conditions.reduce((n,p)=>n+workloadReaction(p).trust,0)/18,fulfilled:career.fulfilled,broken:career.broken,expired:career.expired,positive,negative,modifierMean:modifiers/90,learning,shortLineups};
 };
 const results={};
 for(const policy of policies){
  const rows=Array.from({length:seeds},(_,i)=>run(policy,seedOffset+i+1));
  results[policy.name]=Object.fromEntries(Object.keys(rows[0]).map(k=>[k,rows.reduce((sum,r)=>sum+r[k],0)/seeds]));
 }
 check(results.rotation.load<results.overload.load,"rotation reduces load");
 check(results.rotation.trust>results.overload.trust,"rotation preserves workload trust");
 check(results.rotation.fulfilled>results.overload.fulfilled,"explicit playing-time priority fulfils more promises");
 check(results.overload.negative>results.rotation.negative,'repeated overload has a stronger adverse motivation signal');
 check(results.overload.positive===0,'overload policy cannot gain a positive motivation bonus in this fixture');
 return {checks,seeds,seedOffset,policies:3,seasons:9*seeds,rounds:270*seeds,results};
}
const result=runCareerCalibration();
console.log("CAREER_79_JSON "+JSON.stringify(result));
