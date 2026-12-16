import { validateAbandonedMatchSave } from "./football-match-clock-save.js";
import { createAbandonedMatchRecord } from "./football-matchday-engine.js";
import { settleAbandonedMatch } from "./football-abandoned-match-settlement.js";
import { applyMatchPlayerStats } from "./football-player-stats.js";
import { getManagerFixture } from "./football-league-season.js";
import { persistModeEnvelope } from "./football-mode-sessions.js";

// Explicit gameplay rule, not a claim about NFF regulations. Scope limited
// to ordinary league matches before the last round (season review is separate).
export const LEAGUE_ABANDONMENT_PILOT_POLICY=Object.freeze({
  version:1,id:"ordinary-league-simulation-v1",basis:"simulation_rule",competition:"league",
  forfeitScore:Object.freeze({for:0,against:3}),keepWorseObservedDefeat:true
});
export function canUseLeagueAbandonmentPilot({mode,season,playoff,session}={}){
  return mode==="league"&&season?.status==="active"&&playoff?.status!=="active"&&
    Number.isInteger(season.currentRound)&&season.currentRound<season.competition?.rounds&&
    session?.opponent?.isClubProfile===true&&!session.opponent.isPlayoff&&
    typeof session.opponent.matchId==="string"&&getManagerFixture(season)?.id===session.opponent.matchId;
}
// Contact and tackle activation follows the same bounded league pilot.
// Only revealed manager pauses are covered; final playback is not a new draw.
export function leagueInjuryPilotOptions(args){
  const enabled=canUseLeagueAbandonmentPilot(args);
  return {allowAbandonment:enabled,contactInjuries:enabled,tackleInjuries:enabled};
}
// Calculate a whole mode snapshot, including report and actual player stats.
// No ordinary result pipeline is called; no administrative goals are credited.
export function prepareLeagueAbandonmentSnapshot(snapshot,{intensity=1}={}){
  const session=snapshot?.matchday?.session;
  if(!canUseLeagueAbandonmentPilot({mode:"league",season:snapshot?.leagueSeason,playoff:snapshot?.leaguePlayoff,session})||
    !validateAbandonedMatchSave(session))return null;
  const record=createAbandonedMatchRecord(session);
  if(!record)return null;
  const receipts=Array.isArray(snapshot.matchday.abandonmentReceipts)?snapshot.matchday.abandonmentReceipts:[];
  const prior={competition:"league",competitionState:snapshot.leagueSeason,
    conditions:snapshot.playerCondition||[],receipts};
  const settled=settleAbandonedMatch(prior,record,LEAGUE_ABANDONMENT_PILOT_POLICY,
    {responsibleSide:"manager",decisionId:`league-pilot-${record.id}`,intensity});
  if(settled===prior)return null;
  const receipt=settled.receipts.at(-1);
  const stats=snapshot.playerSeasonStats||{};
  const ids=Array.isArray(stats.matchIds)?stats.matchIds:[];
  if(ids.includes(record.id)||(snapshot.playerConditionMatchIds||[]).includes(record.id))return null;
  return {...snapshot,leagueSeason:settled.competitionState,playerCondition:settled.conditions,
    playerConditionMatchIds:[...(snapshot.playerConditionMatchIds||[]),record.id].slice(-60),
    playerSeasonStats:{rows:applyMatchPlayerStats(stats.rows||[],record.playerStats),matchIds:[...ids,record.id]},
    matchday:{...snapshot.matchday,session:null,abandonmentReceipts:settled.receipts,
      lastMatch:{...record,status:"adjudicated_abandonment",officialScore:{...receipt.officialScore},
        score:{...receipt.officialScore},outcome:"loss",administrative:receipt,
        opponent:{...session.opponent},formationSnapshot:session.formationSnapshot,
        playedInClubWeek:snapshot.clubWeekState?.week??null,
        analysis:["Kampen ble avbrutt; resultatet ble avgjort administrativt etter spillets ligapilotregel."]}}};
}
// The mode envelope is the single durable write. Do not mutate live state or
// clear the old session on a failed write. Other mode snapshots are untouched.
export function persistLeagueAbandonmentSnapshot(storage,envelope,snapshot){
  if(!storage||typeof storage.setItem!=="function"||envelope?.activeMode!=="league"||
    !snapshot||snapshot.matchday?.session!==null||
    snapshot.matchday?.lastMatch?.status!=="adjudicated_abandonment")return null;
  try{return persistModeEnvelope(storage,{...envelope,sessions:{...envelope.sessions,league:snapshot}});}
  catch(_){return null;}
}
