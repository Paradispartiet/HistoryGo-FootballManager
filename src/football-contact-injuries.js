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

// Unchecked minutes in a completed match (including players already substituted).
// Diagnose at full time, never fabricate an injury minute or change played minutes.
function contactCompletionDraw(matchId,playerId,channel){
  let h=2166136261;
  for(const c of JSON.stringify([matchId,playerId,channel]))h=Math.imul(h^c.charCodeAt(0),16777619);
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
export function completeContactExposure({enabled=false,matchId,played=[],liveExposure=[],withdrawals=[],conditions=[],rng,mechanismRng}={}){
  const exposure=Array.isArray(liveExposure)?liveExposure.map(e=>({...e})):[];
  const diagnoses=[];
  if(!enabled||typeof matchId!=="string"||!matchId)return {exposure,diagnoses};
  const checked=new Map(exposure.filter(e=>e?.playerId&&Number.isInteger(e.checkedMinutes)&&e.checkedMinutes>=0).map(e=>[e.playerId,e.checkedMinutes]));
  const excluded=new Set([...withdrawals.map(e=>e?.playerId),...conditions.filter(c=>c?.injury?.weeksOut>0).map(c=>c.playerId)]);
  const seen=new Set();
  for(const p of played){
    const id=p?.playerId;
    if(!id||seen.has(id)||excluded.has(id)||!Number.isInteger(p.minutes)||p.minutes<1||p.minutes>90)continue;
    seen.add(id);
    const candidate=liveContactInjuryCandidate({playerId:id,playedMinutes:p.minutes,checkedMinutes:checked.get(id)||0,
      rng:()=>rng?rng(id):contactCompletionDraw(matchId,id,"remaining"),tackleInjuries:true,
      mechanismRng:()=>mechanismRng?mechanismRng(id):contactCompletionDraw(matchId,id,"mechanism")});
    if(!candidate)continue;
    checked.set(id,candidate.checkedMinutes);
    if(candidate.injury)diagnoses.push({playerId:id,name:p.name||id,injury:{...candidate.injury}});
  }
  return {exposure:[...checked].map(([playerId,checkedMinutes])=>({playerId,checkedMinutes})),diagnoses};
}
