// FM 7.7: pre-match simulated readiness, bounded and independent of tactical fit.
import { getPlayerTrust } from "./football-player-trust.js";
import { promiseTrustAdjustment } from "./football-player-promises.js";
import { getSimulatedPersonality } from "./football-player-personality.js";
import { getPlayerMotivation } from "./football-player-motivation.js";

export function summarizeMatchMotivation(inbox,lineup,conditions,season,week){
  const neutral={observed:0,modifier:0};
  if(!Number.isSafeInteger(season)||season<1||!Number.isSafeInteger(week)||week<1||
    !Array.isArray(lineup)||lineup.length!==11||lineup.some(p=>typeof p?.playerId!=="string"||!p.playerId.trim())||
    new Set(lineup.map(p=>p.playerId)).size!==11)return neutral;
  const date={season,week,day:5};
  const history=Array.isArray(inbox?.motivationHistory)?inbox.motivationHistory.filter(r=>r?.date?.season===season&&r.date.week<week):[];
  const physical=new Map((Array.isArray(conditions)?conditions:[]).map(p=>[p?.playerId,p]));
  let observed=0,total=0,allFit=true;
  for(const {playerId} of lineup){
    const condition=physical.get(playerId);
    const fit=condition&&!condition.injury&&Number.isFinite(condition.load)&&condition.load>=0&&condition.load<65;
    if(!fit)allFit=false;
    if(!condition||condition.injury||!Number.isFinite(condition.load)||condition.load<0||condition.load>100)continue;
    const p=getSimulatedPersonality(playerId),trust=getPlayerTrust(inbox?.threads,playerId,date);
    if(!p||!trust)continue;
    const score=trust.score+promiseTrustAdjustment(inbox?.playerPromises,playerId,date,p.traits.patience);
    const state=getPlayerMotivation(history,playerId,date,p.traits,score);
    if(!state||state.observations<3)continue;
    observed++;
    // Workload trust is a relationship signal, not another physical penalty.
    // Old saves without the signal stay neutral (the condition engine uses 75).
    const confidence=Number.isFinite(condition.workloadTrust)?Math.max(0,Math.min(100,condition.workloadTrust)):75;
    const management=Math.max(-15,Math.min(5,(confidence-75)*0.15));
    total+=Math.min(fit?50:0,Math.max(-50,state.motivation-50+management));
  }
  if(observed<6)return {observed,modifier:0};
  const raw=Math.sign(total)*Math.round(Math.abs(total)/11/10);
  return {observed,modifier:Math.max(-2,Math.min(allFit?2:0,raw))};
}
