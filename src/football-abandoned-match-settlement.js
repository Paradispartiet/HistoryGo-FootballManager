import { resolveAbandonmentByPolicy } from "./football-match-adjudication.js";
import { completeLeagueRound } from "./football-league-season.js";
import { completePlayoffLeg } from "./football-league-playoff.js";
import { applyTournamentMatchResult } from "./football-tournament.js";
import { applyAbandonedMatchToConditions } from "./football-player-condition.js";

// Produce one new snapshot, or leave the original untouched. The app must
// persist this entire snapshot together before clearing its terminal session.
// This module does not select a competition policy or write localStorage.
const handlers={league:completeLeagueRound,playoff:completePlayoffLeg,tournament:applyTournamentMatchResult};
export function settleAbandonedMatch(snapshot,record,policy,options={}){
  if(!snapshot||!Array.isArray(snapshot.conditions)||!Array.isArray(snapshot.receipts)||
    !snapshot.competitionState||snapshot.competition!==record?.competition||
    !Object.hasOwn(handlers,snapshot.competition))return snapshot;
  if(snapshot.receipts.some(r=>r?.recordId===record.id||r?.decisionId===options.decisionId))return snapshot;
  const award=resolveAbandonmentByPolicy(record,policy,options);
  if(!award)return snapshot;
  // The medical engine rejects invalid appearances instead of inventing minutes.
  const conditions=applyAbandonedMatchToConditions(snapshot.conditions,record,{intensity:options.intensity});
  if(conditions===snapshot.conditions)return snapshot;
  const competitionState=handlers[snapshot.competition](snapshot.competitionState,award);
  if(competitionState===snapshot.competitionState)return snapshot;
  return {...snapshot,competitionState,conditions,receipts:[...snapshot.receipts,{
    recordId:record.id,decisionId:award.decisionId,competition:award.competition,
    fixtureId:award.fixtureId,officialScore:{...award.score},observedScore:{...award.observedScore},
    playedMinutes:award.playedMinutes
  }]};
}
