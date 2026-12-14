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
    competition:result.competition,fixtureId:result.fixtureId,officialScore:{...result.score},
    playedMinutes:result.playedMinutes,observedScore:{...result.observedScore}}};
}

// Validate fixture-bound administrative metadata without changing ordinary
// saved results. Never infer an administrative result from a score alone.
export function validSavedAdministrativeResults(entries,competition){
  const decisions=new Set(),records=new Set();
  for(const {metadata,fixtureId,score,completed,managerInvolved} of entries){
    if(metadata===undefined)continue;
    if(!metadata||!completed||!managerInvolved||
      metadata.competition!==competition||metadata.fixtureId!==fixtureId||!validId(fixtureId)||
      !validId(metadata.recordId)||!validId(metadata.decisionId)||!validId(metadata.reason)||
      !validScore(metadata.observedScore)||!validScore(metadata.officialScore)||!validScore(score)||
      metadata.officialScore.for!==score.for||metadata.officialScore.against!==score.against||
      !Number.isInteger(metadata.playedMinutes)||metadata.playedMinutes<=0||metadata.playedMinutes>=90||
      decisions.has(metadata.decisionId)||records.has(metadata.recordId))return false;
    decisions.add(metadata.decisionId);records.add(metadata.recordId);
  }
  return true;
}
export function alreadyUsedAdministrativeDecision(result,metadata){
  return result?.status==="adjudicated_abandonment"&&metadata.some(m=>
    m&&(m.decisionId===result.decisionId||m.recordId===result.id));
}


// IFAB Law 3 establishes the seven-player threshold, not a universal
// administrative score. The simulation must supply an explicit competition
// policy and an explicit determination of responsibility.
export function resolveAbandonmentByPolicy(record,policy,{responsibleSide,decisionId}={}){
  if(policy?.version!==1||policy?.basis!=="simulation_rule"||
    policy.competition!==record?.competition||!modes.includes(policy.competition)||
    responsibleSide!=="manager"||!validId(policy.id)||!validId(decisionId)||
    !validScore(policy.forfeitScore)||policy.forfeitScore.for>=policy.forfeitScore.against)return null;
  const score=policy.forfeitScore;
  const observed=record.observedScore;
  if(!validScore(observed))return null;
  const officialScore=policy.keepWorseObservedDefeat===true&&
    observed.against-observed.for>score.against-score.for?observed:score;
  return createAdministrativeMatchResult(record,{
    competition:policy.competition,fixtureId:record.fixtureId,decisionId,
    reason:`Simulert konkurranseavgjørelse (${policy.id}): laget kunne ikke fortsette.`,
    officialScore
  });
}
