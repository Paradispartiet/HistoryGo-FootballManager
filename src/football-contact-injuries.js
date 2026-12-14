// Independent contact injury exposure; gameplay calibration, not medical risk.
// Unlike overload, a rested player can suffer a collision. Probability is
// conditional on additional observed minutes, not the number of UI pauses.
export const CONTACT_INJURY_RATE_PER_90=0.012;
export function contactInjuryChance(minutes){
  if(!Number.isFinite(minutes)||minutes<=0)return 0;
  return 1-Math.pow(1-CONTACT_INJURY_RATE_PER_90,Math.min(90,minutes)/90);
}
export function liveContactInjuryCandidate({playerId,playedMinutes,checkedMinutes=0,alreadyInjured=false,rng=Math.random}={}){
  if(typeof playerId!=="string"||!playerId||alreadyInjured||
    !Number.isInteger(playedMinutes)||playedMinutes<1||playedMinutes>90||
    !Number.isInteger(checkedMinutes)||checkedMinutes<0||checkedMinutes>=playedMinutes)return null;
  const chance=contactInjuryChance(playedMinutes-checkedMinutes);
  const draw=rng();
  if(!Number.isFinite(draw)||draw<0||draw>1)return null;
  const severity=draw/chance;
  return {playerId,checkedMinutes:playedMinutes,chance,
    injury:draw<chance?{kind:"contact",weeksOut:severity<0.1?4:severity<0.35?2:1,
      reason:"Kontaktskade under kamp (simulert kollisjon)"}:null};
}
