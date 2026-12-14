// Independent contact injury exposure; gameplay calibration, not medical risk.
// Unlike overload, a rested player can suffer a collision. Probability is
// conditional on additional observed minutes, not the number of UI pauses.
export const CONTACT_INJURY_RATE_PER_90=0.012;
export function contactInjuryChance(minutes){
  if(!Number.isFinite(minutes)||minutes<=0)return 0;
  return 1-Math.pow(1-CONTACT_INJURY_RATE_PER_90,Math.min(90,minutes)/90);
}
export function liveContactInjuryCandidate({playerId,playedMinutes,checkedMinutes=0,alreadyInjured=false,rng=Math.random,tackleInjuries=false,mechanismRng=rng}={}){
  if(typeof playerId!=="string"||!playerId||alreadyInjured||
    !Number.isInteger(playedMinutes)||playedMinutes<1||playedMinutes>90||
    !Number.isInteger(checkedMinutes)||checkedMinutes<0||checkedMinutes>=playedMinutes)return null;
  const chance=contactInjuryChance(playedMinutes-checkedMinutes);
  const draw=rng();
  if(!Number.isFinite(draw)||draw<0||draw>1)return null;
  const severity=draw/chance;
  let injury=null;
  if(draw<chance){
    // Conditional mechanism only: no additional chance of injury. This is
    // a simulated tackle, not evidence of a foul, card or opponent identity.
    const mechanism=tackleInjuries?mechanismRng():null;
    const tackled=Number.isFinite(mechanism)&&mechanism>=0&&mechanism<0.45;
    injury=tackled
      ?{kind:"tackle",weeksOut:severity<0.1?4:severity<0.35?2:1,
        reason:"Taklingsskade under kamp (simulert takling)",mechanism:"simulated_tackle"}
      :{kind:"contact",weeksOut:severity<0.1?4:severity<0.35?2:1,
        reason:"Kontaktskade under kamp (simulert kollisjon)"};
  }
  return {playerId,checkedMinutes:playedMinutes,chance,injury};
}
