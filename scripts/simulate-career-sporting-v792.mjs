// FM 7.9.2: paired score experiment using the existing legacy matchday engine.
import { simulateMatchday, pickOpponentProfile } from "../src/football-matchday-engine.js";
import { runCareerCalibration } from "./simulate-career-management-v79.mjs";

export function sportingMatch({season,week,completeCount,conditionPenalty,motivationModifier,rngFor,rngAgainst},mixed=false){
 // Three predeclared fit strata; identical fixtures for each manager policy.
 const stratum=(week-1)%3;
 const metric=mixed?[48,57,65][stratum]:65;
 const teamFit={teamScore:mixed?[54,61,68][stratum]:68,completeCount,totalSlots:11,metrics:{balanceScore:metric,widthScore:metric,depthScore:metric,buildUpScore:metric,pressScore:metric,restDefenseScore:metric,roleFitAverage:metric},relationships:{relationshipScore:metric},historicalFormationFit:{historicalScore:65},badgeEffects:{}};
 const opponent=pickOpponentProfile((week-1)%5);
 return simulateMatchday({teamFit,formation:{id:"classic_442",name:"4-4-2"},activeClassifications:[],opponent,conditionPenalty,motivationModifier,rngFor:rngFor(),rngAgainst:rngAgainst()});
}
const result=runCareerCalibration({seeds:6,seedOffset:18,matchRunner:sportingMatch});
console.log("SPORTING_792_JSON "+JSON.stringify(result));
const mixedResult=runCareerCalibration({seeds:6,seedOffset:24,matchRunner:args=>sportingMatch(args,true)});
console.log("SPORTING_792_MIXED_JSON "+JSON.stringify(mixedResult));
