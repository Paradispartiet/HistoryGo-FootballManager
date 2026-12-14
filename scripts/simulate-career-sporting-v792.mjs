// FM 7.9.2: paired score experiment using the existing legacy matchday engine.
import { simulateMatchday, pickOpponentProfile } from "../src/football-matchday-engine.js";
import { runCareerCalibration } from "./simulate-career-management-v79.mjs";

export function sportingMatch({season,week,completeCount,conditionPenalty,motivationModifier,rngFor,rngAgainst}){
 const metric=65;
 const teamFit={teamScore:68,completeCount,totalSlots:11,metrics:{balanceScore:metric,widthScore:metric,depthScore:metric,buildUpScore:metric,pressScore:metric,restDefenseScore:metric,roleFitAverage:metric},relationships:{relationshipScore:metric},historicalFormationFit:{historicalScore:65},badgeEffects:{}};
 const opponent=pickOpponentProfile((week-1)%5);
 return simulateMatchday({teamFit,formation:{id:"classic_442",name:"4-4-2"},activeClassifications:[],opponent,conditionPenalty,motivationModifier,rngFor:rngFor(),rngAgainst:rngAgainst()});
}
const result=runCareerCalibration({seeds:6,seedOffset:18,matchRunner:sportingMatch});
console.log("SPORTING_792_JSON "+JSON.stringify(result));
