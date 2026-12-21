// FM AI 8.0 foundation: read-only evidence adapter, not a language model.
import { individualInjuryRisk, returnToPlayAdvice, isInjured } from "./football-player-condition.js";
import { getPlayerTrust } from "./football-player-trust.js";
import { getPlayerMotivation } from "./football-player-motivation.js";
import { getSimulatedPersonality } from "./football-player-personality.js";
import { promiseTrustAdjustment } from "./football-player-promises.js";
import { playerCareerMemory } from "./football-career-memory.js";
import { calculateMatchStrength } from "./football-matchday-engine.js";
import { comparePlayerMinutes } from "./football-manager-decisions.js";
import { reviewManagerDecisions } from "./football-manager-review.js";

const rows = value => Array.isArray(value) ? value : [];
const id = value => typeof value === "string" && value.trim().length > 0;
const validDate = d => Number.isSafeInteger(d?.season) && d.season > 0 && Number.isSafeInteger(d?.week) && d.week > 0 && Number.isSafeInteger(d?.day) && d.day >= 1 && d.day <= 7;
const before = (a,b) => validDate(a) && a.season === b.season && (a.week < b.week || a.week === b.week && a.day < b.day);
const score = x => Number.isFinite(x) && x >= 0 && x <= 100;
function uniqueRows(list) {
  const map = new Map(), duplicates = new Set();
  for (const row of rows(list)) {
    if (!id(row?.playerId)) continue;
    if (map.has(row.playerId)) duplicates.add(row.playerId);
    else map.set(row.playerId,row);
  }
  for (const key of duplicates) map.delete(key);
  return map;
}
function conditionEvidence(c, intensity) {
  if (!c || !score(c.load) || !Number.isFinite(c.returnWeeks) || c.returnWeeks < 0 ||
      (c.injury != null && !isInjured(c))) return null;
  const advice = returnToPlayAdvice(c,{intensity});
  const risk = individualInjuryRisk(c,90);
  return { source:"football-player-condition", load:c.load, injured:isInjured(c),
    form:Number.isFinite(c.form)&&c.form>=-3&&c.form<=3?c.form:null,
    stage:advice.stage, recommendedMinutes:advice.recommendedMinutes,
    simulatedOverloadAndRelapseRisk:risk.total, riskReasons:[...risk.reasons] };
}
function psychologyEvidence(inbox, playerId, asOf) {
  if (!validDate(asOf)) return null;
  const personality = getSimulatedPersonality(playerId);
  const trust = getPlayerTrust(inbox?.threads,playerId,asOf);
  if (!personality || !trust) return null;
  const history = rows(inbox?.motivationHistory).filter(r => before(r?.date,asOf));
  const motivation = getPlayerMotivation(history,playerId,asOf,personality.traits,
    trust.score + promiseTrustAdjustment(inbox?.playerPromises,playerId,asOf,personality.traits.patience));
  if (!motivation || motivation.observations < 3) return null;
  return {source:"football-player-motivation", observations:motivation.observations,
    satisfaction:motivation.satisfaction, motivation:motivation.motivation, band:motivation.band,
    completedTrustCycles:trust.completed};
}
const metricNames = ["balanceScore","widthScore","depthScore","buildUpScore","pressScore","restDefenseScore"];
function tacticalEvidence(input) {
  const fit = input?.teamFit;
  if (!fit || fit.completeCount !== 11 || (fit.totalSlots ?? 11) !== 11 ||
      !score(fit.teamScore) || !metricNames.every(key => score(fit.metrics?.[key]))) return null;
  const s = calculateMatchStrength(input);
  const metrics = metricNames.map(key => ({key,value:s.tacticalProfile[key]}))
    .sort((a,b)=>a.value-b.value || a.key.localeCompare(b.key));
  return {source:"football-matchday-engine", strength:s.finalStrength,
    formation:s.formationProfile.name, metrics, weakest:metrics[0]};
}
export function buildManagerEvidence({players=[],conditions=[],inbox={},asOf=null,matchInput=null,intensity=1}={}) {
  const roster=uniqueRows(players), physical=uniqueRows(conditions);
  const evidence=[], recommendations=[];
  const push=(playerId,priority,action,source,reason)=>recommendations.push({playerId,priority,action,source,reason});
  for (const [playerId,player] of roster) {
    const condition=conditionEvidence(physical.get(playerId),intensity);
    const psychology=psychologyEvidence(inbox,playerId,asOf);
    const memory=validDate(asOf)?playerCareerMemory(inbox?.threads,inbox?.playerPromises,playerId,asOf):null;
    evidence.push({playerId,name:typeof player.name==="string"?player.name:playerId,condition,psychology,careerMemory:memory,minuteComparison:condition?comparePlayerMinutes(physical.get(playerId),{intensity}):null,decisionReview:reviewManagerDecisions({inbox,condition:condition?physical.get(playerId):null,playerId,asOf})});
    if (!condition) push(playerId,1,"verify_condition","football-player-condition","Fysisk tilstand mangler eller er ugyldig.");
    else if (condition.injured) push(playerId,0,"exclude_from_selection",condition.source,"Spilleren er registrert skadet.");
    else if (condition.recommendedMinutes<90) push(playerId,1,"limit_minutes",condition.source,"Motorens anbefalte kampbruk: "+condition.recommendedMinutes+" minutter.");
    else if (condition.simulatedOverloadAndRelapseRisk>0) push(playerId,2,"consider_rotation",condition.source,condition.riskReasons.join("; "));
    if (psychology?.band==="concerned") push(playerId,3,"discuss_role",psychology.source,"Simulert misnøye basert på "+psychology.observations+" tidligere kamper; ikke et løfte om spilletid.");
    if (memory?.broken>0) push(playerId,4,"review_previous_promises","football-career-memory","Tidligere brutte løfter: "+memory.broken+". Historikk, ikke nåværende tillit.");
  }
  const tactics=tacticalEvidence(matchInput);
  if (tactics) push(null,5,"review_tactical_dimension",tactics.source,"Laveste observerte taktiske metrikk: "+tactics.weakest.key+" ("+tactics.weakest.value+").");
  recommendations.sort((a,b)=>a.priority-b.priority || (a.playerId??"").localeCompare(b.playerId??"") || a.action.localeCompare(b.action));
  return {version:"fm-ai-evidence.v1",mode:"read_only_simulation",asOf:validDate(asOf)?{season:asOf.season,week:asOf.week,day:asOf.day}:null,
    evidence,tactics,recommendations,limitations:["Ingen språkmodell eller automatisk managerhandling.","Skaderisiko her dekker belastning og tilbakefall, ikke all kontaktskaderisiko.","Psykologiske signaler er simulerte og krever observerte kamper."]};
}
