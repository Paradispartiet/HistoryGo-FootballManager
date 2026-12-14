// Administrative competition score is deliberately separate from on-field facts.
// The caller supplies the decision and its provenance; this module does not
// invent a universal 0-3 rule or credit awarded goals to players.
const validId=v=>typeof v==="string"&&v.trim().length>0;
const validScore=s=>s&&["for","against"].every(k=>Number.isInteger(s[k])&&s[k]>=0);
const modes=["league","playoff","tournament"];
export function isAbandonmentResult(result){
  return result?.status==="abandoned"||result?.status==="adjudicated_abandonment"||Boolean(result?.abandonment);
}
export function createAdministrativeMatchResult(record,{competition,fixtureId,decisionId,reason,officialScore}={}){
  if(record?.status!=="abandoned"||record.abandonment?.adjudication!=="pending"||
     record.abandonment?.reason!=="below_minimum_players"||record.officialScore!==null||
     !validId(record.id)||!validId(record.fixtureId)||record.fixtureId!==fixtureId||
     !modes.includes(competition)||record.competition!==competition||
     !validId(decisionId)||!validId(reason)||!validScore(officialScore)||!validScore(record.observedScore)||
     !Number.isInteger(record.playedMinutes)||record.playedMinutes<=0||record.playedMinutes>=90)return null;
  return {id:record.id,status:"adjudicated_abandonment",competition,fixtureId,
    decisionId,reason,playedMinutes:record.playedMinutes,observedScore:{...record.observedScore},
    score:{...officialScore},outcome:officialScore.for>officialScore.against?"win":officialScore.for<officialScore.against?"loss":"draw"};
}
export function allowsCompetitionResult(result,competition,fixtureId){
  if(!isAbandonmentResult(result))return true;
  return result?.status==="adjudicated_abandonment"&&modes.includes(competition)&&
    result.competition===competition&&validId(fixtureId)&&result.fixtureId===fixtureId&&
    validId(result.id)&&validId(result.decisionId)&&validId(result.reason)&&
    validScore(result.score)&&validScore(result.observedScore)&&
    Number.isInteger(result.playedMinutes)&&result.playedMinutes>0&&result.playedMinutes<90&&
    result.outcome===(result.score.for>result.score.against?"win":result.score.for<result.score.against?"loss":"draw");
}
export function administrativeResultMetadata(result){
  if(result?.status!=="adjudicated_abandonment")return {};
  return {administrative:{recordId:result.id,decisionId:result.decisionId,reason:result.reason,
    playedMinutes:result.playedMinutes,observedScore:{...result.observedScore}}};
}
