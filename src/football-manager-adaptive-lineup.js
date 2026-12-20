// FM AI 11.2 — re-rank verified candidate XIs against the evolving simulation.
import {applyMatchLoad,isInjured,returnToPlayAdvice} from "./football-player-condition.js";
import {summarizeLineupFamiliarity} from "./football-role-familiarity-engine.js";
const score=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=100;
const round=x=>Math.round(x*100)/100;
const stable=(a,b)=>a<b?-1:a>b?1:0;
const statusList=["perfekt","god","brukbar","feilbrukt"];
const familiarityWindow=1; // Advisor policy: only near-equal balance alternatives may win on continuity.
export const adaptiveCandidateLimit=124;
export function adaptiveLineupKey(usage){
  return JSON.stringify(usage.map(p=>[p.slotId,p.playerId,p.roleId]).sort((a,b)=>stable(a[0],b[0])));
}
export function chooseAdaptiveLineup({candidates,conditions,roleFamiliarity,matchIntensity,experiencePriorityIds=[],clubPriority=null,periodMinutes={}}={}){
  if(clubPriority!==null&&!["sports","sustainability","development"].includes(clubPriority))return null;
  if(!Array.isArray(candidates)||!candidates.length||candidates.length>adaptiveCandidateLimit||
    !Array.isArray(conditions)||typeof matchIntensity!=="number"||!Number.isFinite(matchIntensity)||matchIntensity<0.6||matchIntensity>1.6)return null;
  const byId=new Map();
  for(const c of conditions){if(!c?.playerId||byId.has(c.playerId))return null;byId.set(c.playerId,c);}
  const priorities=new Set(Array.isArray(experiencePriorityIds)?experiencePriorityIds.filter(x=>typeof x==="string"):[]);
  const ranked=[],seen=new Set();
  for(const candidate of candidates){
    const u=candidate?.usage;
    if(!Array.isArray(u)||u.length!==11||new Set(u.map(p=>p?.playerId)).size!==11||new Set(u.map(p=>p?.slotId)).size!==11||
      !u.every(p=>typeof p.playerId==="string"&&p.playerId&&typeof p.slotId==="string"&&p.slotId&&typeof p.roleId==="string"&&p.roleId&&statusList.includes(p.status))||
      !score(candidate.teamScore))continue;
    const key=adaptiveLineupKey(u);
    if(seen.has(key))continue;seen.add(key);
    const selected=u.map(p=>byId.get(p.playerId));
    if(selected.some(c=>!c||!score(c.load)||isInjured(c)||returnToPlayAdvice(c,{intensity:matchIntensity}).recommendedMinutes<90))continue;
    const after=applyMatchLoad(selected,{played:u.map(p=>({playerId:p.playerId,minutes:90})),intensity:matchIntensity});
    const loads=after.map(c=>c.load);
    if(loads.length!==11||!loads.every(score))continue;
    const mean=round(loads.reduce((a,b)=>a+b,0)/11);
    const familiarity=summarizeLineupFamiliarity(roleFamiliarity,u).averageFamiliarity;
    ranked.push({candidate,key,teamScore:candidate.teamScore,meanPostMatchLoad:mean,peakPostMatchLoad:Math.max(...loads),
      familiarity,experienceReviewStarters:selected.filter(c=>priorities.has(c.playerId)&&c.load>=65).length,
      ...(clubPriority==="development"?{periodStarterMinutes:u.reduce((n,p)=>n+(Object.hasOwn(periodMinutes??{},p.playerId)&&Number.isFinite(periodMinutes[p.playerId])&&periodMinutes[p.playerId]>=0?periodMinutes[p.playerId]:0),0)}:{}),
      balanceValue:round(0.55*candidate.teamScore+0.45*(100-mean))});
  }
  if(!ranked.length)return null;
  const best=Math.max(...ranked.map(r=>r.balanceValue));
  // Explicit club priorities operate only within the existing one-point balance window.
  const clubOrder=(a,b)=>clubPriority==="sports"?b.teamScore-a.teamScore:
    clubPriority==="sustainability"?a.meanPostMatchLoad-b.meanPostMatchLoad||a.peakPostMatchLoad-b.peakPostMatchLoad:
    clubPriority==="development"?a.periodStarterMinutes-b.periodStarterMinutes:0;
  const close=ranked.filter(r=>r.balanceValue>=best-familiarityWindow).sort((a,b)=>clubOrder(a,b)||b.familiarity-a.familiarity||a.experienceReviewStarters-b.experienceReviewStarters||b.balanceValue-a.balanceValue||
    a.peakPostMatchLoad-b.peakPostMatchLoad||stable(a.key,b.key));
  return {...close[0],eligibleCandidates:ranked.length,evaluatedCandidates:seen.size,bestBalanceValue:best,familiarityWindow};
}
