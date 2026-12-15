// FM 7.6: small, bounded learning modifier, never a medical or rating effect.
import { getPlayerTrust } from "./football-player-trust.js";
import { promiseTrustAdjustment } from "./football-player-promises.js";
import { getSimulatedPersonality } from "./football-player-personality.js";
import { getPlayerMotivation } from "./football-player-motivation.js";

export function getTrainingLearningFactor(motivation,condition) {
  if (!motivation || motivation.source !== "simulation" || motivation.observations < 3 ||
      !Number.isFinite(motivation.motivation) || !Number.isFinite(condition?.load) ||
      condition.load < 0 || condition.load > 100 || condition.injury) return 1;
  const raw = 1 + (Math.max(0,Math.min(100,motivation.motivation))-50)*0.004;
  const ceiling = condition.load >= 65 ? 1 : 1.15;
  return Math.round(Math.max(0.85,Math.min(ceiling,raw))*100)/100;
}

export function buildTrainingLearningFactors(inbox,assignments,conditionsById,season,week) {
  if (!Number.isSafeInteger(season)||season<1||!Number.isSafeInteger(week)||week<1) return {};
  // Cutoff is the first day of the training week, not the later settlement.
  const date={season,week,day:1};
  const result=[];
  for(const a of Array.isArray(assignments)?assignments:[]) {
    if(typeof a?.playerId!=="string"||!a.playerId.trim())continue;
    const p=getSimulatedPersonality(a.playerId);
    const trust=getPlayerTrust(inbox?.threads,a.playerId,date);
    if(!p||!trust)continue;
    const score=trust.score+promiseTrustAdjustment(inbox?.playerPromises,a.playerId,date,p.traits.patience);
    const history=Array.isArray(inbox?.motivationHistory)?inbox.motivationHistory.filter(r=>r?.date?.season===season&&r.date.week<week):[];
    const motivation=getPlayerMotivation(history,a.playerId,date,p.traits,score);
    result.push([a.playerId,getTrainingLearningFactor(motivation,conditionsById?.[a.playerId])]);
  }
  return Object.fromEntries(result);
}
