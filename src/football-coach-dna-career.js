// Coach AI 3.0b: phase-scoped, read-only career proposals with explicit
// confirmation. The app owns fixture, squad, phase, and all mutations.
import {coachProfile} from "./football-coach-dna-app-adapter.js";
import {planCoachTraining} from "./football-coach-dna-training-prototype.js";
import {planCoachLineup} from "./football-coach-dna-lineup-prototype.js";
import {planCoachOpponent} from "./football-coach-dna-opponent-prototype.js";

const text=v=>typeof v==="string"&&v.trim().length>0;
const pos=v=>Number.isSafeInteger(v)&&v>0;
const phases={analysis:["strategy"],inbox:["strategy"],training:["strategy","program","individual","focus"],match_prep:["lineup","strategy"],matchday:["lineup","strategy"]};
const same=(a,b)=>["saveId","fixtureId","season","week"].every(k=>a?.[k]===b?.[k]);
export function validCoachCareerContext(c){
  return c?.mode==="league"&&c.active===true&&!c.session&&c.fixture?.isCurrent===true&&
    c.fixture?.opponent?.isClubProfile===true&&!c.fixture.opponent.isPlayoff&&
    c.fixture.fixtureId===c.fixtureId&&text(c.saveId)&&text(c.fixtureId)&&
    pos(c.season)&&pos(c.week)&&Object.hasOwn(phases,c.phase);
}
export function coachCareerSelection(saved,saveId,value){
  const profile=coachProfile(value);
  if(!text(saveId)||(!profile&&value!=="manual"))return saved;
  const old=saved?.saveId===saveId?saved:null;
  if(old&&old.profileId===profile&&Number.isSafeInteger(old.revision)&&Array.isArray(old.history))return old;
  return {saveId,profileId:profile,revision:(Number.isSafeInteger(old?.revision)?old.revision:0)+1,
    history:Array.isArray(old?.history)?old.history.slice(-60):[]};
}
export function coachCareerSteps(c,career){
  if(!validCoachCareerContext(c)||career?.saveId!==c.saveId||!coachProfile(career.profileId)||!Number.isSafeInteger(career.revision)||career.revision<0||!Array.isArray(career.history))return [];
  const done=new Set((career.history||[]).filter(h=>same(h,c)).map(h=>h.kind));
  return phases[c.phase].filter(kind=>!done.has(kind)&&
    !(kind==="strategy"&&c.analysisReady)&&!(kind==="program"&&c.programId)&&
    !(kind==="focus"&&(c.focusId||!c.programId||c.trainingApplied))&&
    !(["program","individual"].includes(kind)&&c.trainingApplied));
}
export function proposeCoachCareerStep(career,c,kind,inputs){
  if(!coachCareerSteps(c,career).includes(kind))return null;
  const scope={saveId:c.saveId,fixtureId:c.fixtureId,season:c.season,week:c.week,phase:c.phase,revision:career.revision,profileId:career.profileId,kind};
  const dates={season:c.season,week:c.week,day:{analysis:1,inbox:2,training:3,match_prep:5,matchday:6}[c.phase]};
  const shared={saveId:c.saveId,fixtureId:c.fixtureId,revision:career.revision,asOf:dates};
  let result;
  if(kind==="lineup")result=planCoachLineup(career.profileId,{...inputs.lineup,...shared});
  else if(kind==="strategy")result=planCoachOpponent(career.profileId,{...inputs.strategy,...shared,fixture:c.fixture});
  else result=planCoachTraining(career.profileId,{...inputs.training,...shared,week:c.week,lockedProgramId:c.programId||null,lockedFocusId:c.focusId||null});
  const stop=reason=>({...scope,status:"manual-review",reason,action:null});
  if(result.status!=="proposal")return stop(result.reason);
  const p=result.proposal;
  let action,summary;
  if(kind==="strategy"){
    action={planId:p.plan.planId,analysisPlan:p.analysisPlan};
    summary={title:p.plan.name,detail:p.analysisPlan.hypothesis,watch:p.analysisPlan.watch,risk:p.analysisPlan.risk,claimIds:p.claimIds,teamScore:p.plan.teamScore,tacticalFeedback:p.tacticalFeedback};
  }else if(kind==="lineup"){
    action={lineup:p.lineup};
    summary={title:p.changes.length?p.changes.length+" endringer i startelleveren":"Behold startelleveren",changes:p.changes,
      teamScore:p.canonicalTeamScore,previousTeamScore:p.previousTeamScore,formEvidence:p.formEvidence,claimIds:p.claimIds};
  }else if(kind==="program"){
    action={programId:p.programId};
    summary={title:p.programTitle,detail:p.selectionReason,focusId:p.focusId,weeklyLoad:p.weeklyLoad,adaptation:p.adaptation,claimIds:p.claimIds};
  }else if(kind==="focus"){
    action={focusId:p.focusId};
    summary={title:p.focusId,detail:p.programTitle,claimIds:p.claimIds};
  }else{
    if(p.individual.status!=="proposal"||!p.individual.proposals.length)return stop("Ingen ledig, verifisert individuell treningsoppgave.");
    action={assignments:p.individual.proposals.map(({playerId,trackId,roleId,attributeId})=>({playerId,trackId,roleId,attributeId}))};
    summary={title:action.assignments.length+" individuelle oppgaver",capacity:p.individual.capacity,claimIds:p.individual.proposals.flatMap(p=>p.claimIds)};
  }
  return {...scope,status:"proposal",action,summary,execution:false};
}
export function validateCoachCareerStep(career,c,previous,inputs){
  if(previous?.status!=="proposal")return null;
  const fresh=proposeCoachCareerStep(career,c,previous.kind,inputs);
  return fresh?.status==="proposal"&&JSON.stringify(fresh)===JSON.stringify(previous)?fresh.action:null;
}
// Called only after the app's preconditions and canonical operation succeed.
export function recordCoachCareerStep(career,c,proposal){
  if(!validCoachCareerContext(c)||!same(c,proposal)||proposal.profileId!==career?.profileId||
    proposal.revision!==career.revision||proposal.status!=="proposal"||!coachCareerSteps(c,career).includes(proposal.kind))return career;
  const row={saveId:c.saveId,fixtureId:c.fixtureId,season:c.season,week:c.week,kind:proposal.kind,
    profileId:career.profileId,summary:proposal.summary,action:proposal.action};
  return {...career,revision:career.revision+1,history:[...(career.history||[]),row].slice(-60)};
}
export function coachCareerHistory(career,scope){
  return career?.saveId===scope?.saveId&&Array.isArray(career.history)?career.history.filter(h=>same(h,scope)):[];
}

// Season delegation must prove the canonical result and the exact next round.
// These read-only predicates neither advance the calendar nor register results.
function coachCompletedRound(run,s){
  return run?.continuous===true&&text(run.saveId)&&text(run.fixtureId)&&coachProfile(run.profile)&&pos(run.season)&&pos(run.round)&&pos(run.week)&&s?.mode==="league"&&s.saveId===run.saveId&&
    s.career?.saveId===run.saveId&&s.career.profileId===run.profile&&
    s.season?.status==="active"&&s.season.seasonNumber===run.season&&
    s.season.currentRound===run.round+1&&Array.isArray(s.season.completedMatchIds)&&
    s.season.completedMatchIds.includes(run.fixtureId)&&
    text(s.report?.id)&&s.report.leagueContext?.fixtureId===run.fixtureId&&
    s.report.leagueContext.round===run.round&&s.report.playedInClubWeek===run.week&&
    !s.report.abandonment&&!s.session&&s.playoff?.status!=="active";
}
export function coachSeasonReviewEligible(run,s){
  return Boolean(coachCompletedRound(run,s)&&s.clubWeek?.phase==="review"&&s.clubWeek.week===run.week);
}
export function coachSeasonNextFixture(run,next,s){
  return Boolean(coachCompletedRound(run,s)&&s.clubWeek?.phase==="analysis"&&s.clubWeek.week===run.week+1&&
    next?.saveId===run.saveId&&next.profile===run.profile&&next.season===run.season&&
    next.round===run.round+1&&next.week===run.week+1&&text(next.fixtureId)&&
    next.fixtureId!==run.fixtureId&&!s.season.completedMatchIds.includes(next.fixtureId));
}
