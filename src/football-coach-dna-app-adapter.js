// Opt-in adapter for the existing league matchday. No independent game clock,
// storage or game engine. The app supplies its current save and legal handlers.
import { planCoachLiveMatch, validateCoachLiveProposal } from "./football-coach-dna-live-prototype.js";
import { validateFineClockSave } from "./football-match-clock-save.js";
export const COACH_PROFILES=Object.freeze({
  "knutsen-glimt":"Kjetil Knutsen AI",
  "eggen-rbk-1990s":"Nils Arne Eggen AI"
});
export const coachProfile=value=>Object.hasOwn(COACH_PROFILES,value)?value:null;
export const coachFixtureId=session=>{
  const o=session?.opponent;
  if(o?.matchId&&o.fixtureId&&o.matchId!==o.fixtureId)return null;
  const id=o?.matchId||o?.fixtureId;
  return typeof id==="string"&&id.trim()?id:null;
};
export function coachPilotEligible(session,tactics) {
  const current=tactics?.find?.(t=>t.id===session?.selectedTacticId);
  return Boolean(session?.phase==="pre_match"&&session.opponent?.isClubProfile===true&&!session.opponent.isPlayoff&&
    coachFixtureId(session)&&["home","away"].includes(session.opponent.homeAway)&&
    ["4-3-3","modern_433"].includes(session.selectedFormationId)&&
    (current?.formation===session.selectedFormationId||
      (current?.formation==="4-3-3"&&session.selectedFormationId==="modern_433"))&&
    Array.isArray(session.events)&&session.events.length===3&&session.events.every(e=>e?.id&&!/scenario|opp_set_piece/.test(e.id))&&
    Array.isArray(session.lineupSnapshot)&&session.lineupSnapshot.length===11&&
    new Set(session.lineupSnapshot.map(p=>p.playerId)).size===11&&
    session.timeline?.length===0&&session.minuteLog?.length===0);
}
export function coachSessionSelection(session,value) {
  const next=coachProfile(value);
  if(!session||(!next&&value!=="manual")||coachProfile(session.coachAIProfile)===next)return session;
  return {...session,coachAIProfile:next,coachAIRevision:(Number.isSafeInteger(session.coachAIRevision)?session.coachAIRevision:0)+1};
}
export function coachLiveInput({session,saveId,fixtureId,paused,tactics,conditions,players,roles,evaluatePlan,loadIntensity}) {
  if(!coachProfile(session?.coachAIProfile)||!validateFineClockSave(session)||coachFixtureId(session)!==fixtureId||
    typeof saveId!=="string"||!saveId||typeof session.id!=="string"||!session.id||!Array.isArray(tactics)||!paused||session.pendingMatchInjury||session.abandonment)return null;
  const index=/^event_([1-3])$/.exec(session.phase)?.[1];
  if(!index)return null;
  const event=session.events[Number(index)-1];
  const lockPlan=Boolean(session.managerPlanLock||session.managerPlanPreference||session.managerIndividualMarkingPreference);
  const active=tactics.find(t=>t.id===session.selectedTacticId);
  if(!active||!Array.isArray(event?.options))return null;
  return {session,sessionId:session.id,saveId,fixtureId,paused:true,
    revision:Number.isSafeInteger(session.coachAIRevision)?session.coachAIRevision:0,
    tactics,allowedPlanIds:tactics.filter(t=>t.formation===session.selectedFormationId).map(t=>t.id),
    allowedOptionIds:event.options.map(o=>o.id),allowedSubstituteIds:(session.benchSnapshot||[]).map(p=>p.playerId),
    lockedPlayerIds:[],lockPlan,conditions,players,roles,evaluatePlan,loadIntensity,
    // Never increase the current plan's intensity automatically in the first
    // app pilot. The human manager can still change it via existing controls.
    maxIntensity:active.intensity};
}
export function coachLiveProposal(input) {
  if(!input)return null;
  return planCoachLiveMatch(input.session.coachAIProfile,input);
}
export function coachCommand(input,previous) {
  if(!input)return null;
  const result=validateCoachLiveProposal(input.session.coachAIProfile,input,previous);
  return result.status==="validated"?result.command:null;
}
export function recordCoachAction(session,proposal,actionLabel) {
  const profile=coachProfile(proposal?.profileId),p=proposal?.proposal;
  if(!session||!profile||!p||!["event","plan","substitution"].includes(p.kind)||
    ![20,45,70].includes(proposal.report?.minute)||session.id!==proposal.sessionId)return session;
  const history=Array.isArray(session.coachAIHistory)?session.coachAIHistory:[];
  const key=[proposal.report.minute,p.kind,p.optionId||p.planId||p.outPlayerId,p.inPlayerId||""].join(":");
  if(history.some(r=>r.key===key))return session;
  return {...session,coachAIRevision:(Number.isSafeInteger(session.coachAIRevision)?session.coachAIRevision:0)+1,
    coachAIHistory:[...history,{key,profileId:profile,minute:proposal.report.minute,kind:p.kind,
      label:actionLabel,score:{...proposal.report.score},
      explanation:p.assessment?.feedback||p.assessment?.reasons?.join(" ")||p.assessment?.summary||"",
      claimIds:[...proposal.report.claimIds]}].slice(-9)};
}
