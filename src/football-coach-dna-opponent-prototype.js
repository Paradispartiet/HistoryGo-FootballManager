// Coach AI 2.3: read-only pre-match proposals over canonical club and fit engines.
import { prepareOpponentAdvice } from "./football-manager-opponent-advisor.js";
import { evaluatePlanForGameState } from "./football-match-plan.js";
import { createOpponentAnalysisWorkspace, createOpponentAnalysisPlan } from "./football-opponent-analysis.js";
import { createManagerConsultation } from "./football-manager-consultation.js";

export const COACH_OPPONENT_VERSION = "coach-dna-opponent-prototype.v1";
const FIT_WINDOW = 4; // Same authored shortlist margin as 2.2, not a learned parameter.
const policies = {
  "knutsen-glimt": {
    preferences: ["positional_overloads","counter_press_recovery","wide_fast_433"],
    claims: ["K02","K03","K04","K05"],
    focus: ["build_up","press","spaces","transition"],
    measures: {build_up:"steer_first_pass",press:"free_player",spaces:"shift_block",transition:"balance_around_ball"}
  },
  "eggen-rbk-1990s": {
    preferences: ["wide_fast_433","positional_overloads","counter_press_recovery"],
    claims: ["E02","E03","E04","E05"],
    focus: ["spaces","transition","press","build_up"],
    measures: {build_up:"protect_next_space",press:"train_escape",spaces:"train_key_relation",transition:"train_transition_window"}
  }
};
const text = x => typeof x==="string" && x.trim().length>0;
const score = x => Number.isFinite(x)&&x>=0&&x<=100;
const int = (x,min,max) => Number.isSafeInteger(x)&&x>=min&&x<=max;
const stable = (a,b) => a<b?-1:a>b?1:0;
const metricKeys = ["balanceScore","widthScore","depthScore","buildUpScore","pressScore","restDefenseScore"];
const positions = new Set(["perfekt","god","brukbar"]);
// Scope the observed report to the previous completed fixture in this career.
// Missing/legacy reports are deliberately ignored rather than inferred.
export function previousCoachTacticalFeedback({report,league,saveId,season,week,fixtureId}={}){
  const ctx=report?.leagueContext;
  const seasonKey=[saveId,league?.managerClubId,league?.tier?.id||league?.competition?.tierId||"league",season].join(":");
  if(!text(saveId)||!text(fixtureId)||!text(league?.managerClubId)||league?.status!=="active"||
    league.seasonNumber!==season||!int(week,2,10000)||!int(league.currentRound,2,10000)||
    !text(report?.id)||report.abandonment||report.status==="abandoned"||report.clubMailSeasonKey!==seasonKey||
    report.playedInClubWeek!==week-1||ctx?.round!==league.currentRound-1||
    !text(ctx?.fixtureId)||ctx.fixtureId===fixtureId||!Array.isArray(league.completedMatchIds)||
    !league.completedMatchIds.includes(ctx.fixtureId)||!metricKeys.includes(report.exposedWeaknessMetric)||
    !score(report.exposedWeaknessValue))return null;
  return {reportId:report.id,fixtureId:ctx.fixtureId,round:ctx.round,week:report.playedInClubWeek,
    season,saveId,metric:report.exposedWeaknessMetric,value:report.exposedWeaknessValue};
}
const rowKey = rows => JSON.stringify([...rows].sort((a,b)=>stable(a[0],b[0])));

// The adapter must supply the canonical catalogue, active fixture, fresh
// evidence, legal plan IDs, manual intensity ceiling and a fit evaluator for
// the SAME XI and formation. No mutation or execution is performed here.
export function planCoachOpponent(profileId,input={}) {
  if(!Object.hasOwn(policies,profileId))throw new RangeError("Unknown coach profile");
  const {saveId,fixtureId,revision,asOf,fixture,formation,snapshot,lineup,tactics,allowedPlanIds,
    currentPlanId,maxIntensity,evaluate}=input;
  if(!text(saveId)||!text(fixtureId)||!int(revision,0,Number.MAX_SAFE_INTEGER)||
    !int(asOf?.season,1,10000)||!int(asOf?.week,1,10000)||!int(asOf?.day,1,7))
    throw new TypeError("Missing save, fixture, revision or date");
  const base={version:COACH_OPPONENT_VERSION,profileId,saveId,fixtureId,revision,asOf:{...asOf},execution:false};
  const stop=(status,reason)=>({...base,status,reason,proposal:null});
  if(fixture?.fixtureId!==fixtureId||fixture?.isCurrent!==true||
    snapshot?.mode!=="read_only_simulation"||snapshot?.version!=="fm-ai-evidence.v1"||
    !["season","week","day"].every(k=>snapshot?.asOf?.[k]===asOf[k]))
    return stop("insufficient-evidence","Mangler aktiv kamp eller ferskt evidenssnapshot.");
  const slots=formation?.slots;
  if(!text(formation?.id)||!Array.isArray(slots)||slots.length!==11||
    slots.some(s=>!text(s?.slotId)||!text(s?.position))||new Set(slots.map(s=>s.slotId)).size!==11||
    !lineup||Object.keys(lineup).length!==11||
    slots.some(s=>!text(lineup[s.slotId]?.playerId)||!text(lineup[s.slotId]?.roleId))||
    new Set(Object.values(lineup).map(r=>r.playerId)).size!==11||typeof evaluate!=="function")
    return stop("insufficient-evidence","Mangler fast, komplett ellever og lagmotor.");
  const roster=snapshot.evidence;
  if(!Array.isArray(roster)||roster.some(r=>!text(r?.playerId))||
    new Set(roster.map(r=>r.playerId)).size!==roster.length||
    slots.some(s=>!roster.some(r=>r.playerId===lineup[s.slotId].playerId)))
    return stop("insufficient-evidence","Mangler entydig spillerevidens.");
  for(const s of slots) {
    const p=createManagerConsultation(snapshot,lineup[s.slotId].playerId,90)?.physical;
    if(p?.injured!==false||!(p.recommendedMinutes>=90)||p.alternative?.eligible!==true||
      !score(p.alternative?.projectedLoad)||p.alternative.projectedLoad>95)
      return stop("manual-review","Startelleveren må avklares fysisk før kampplanen foreslås.");
  }
  if(!Array.isArray(tactics)||tactics.some(t=>!text(t?.id))||
    new Set(tactics.map(t=>t.id)).size!==tactics.length||
    !Array.isArray(allowedPlanIds)||new Set(allowedPlanIds).size!==allowedPlanIds.length||
    allowedPlanIds.some(id=>!tactics.some(t=>t.id===id))||!score(maxIntensity))
    return stop("insufficient-evidence","Mangler lovlige kampplaner eller intensitetstak.");
  const current=tactics.find(t=>t.id===currentPlanId);
  if(current?.formation!==formation.id||!prepareOpponentAdvice({fixture,plan:current}))
    return stop("insufficient-evidence","Mangler støttet klubbprofil eller eksisterende kampplan.");
  const lock=input.lockedPlanId??null;
  if(lock!==null&&(!allowedPlanIds.includes(lock)||lock!==currentPlanId))
    return stop("manual-review","Låst kampplan er ikke konsistent med den aktive planen.");
  const key=rowKey(slots.map(s=>[s.slotId,lineup[s.slotId].playerId,lineup[s.slotId].roleId,s.position]));
  const policy=policies[profileId], candidates=[], rejected=[];
  for(const tactic of tactics.filter(t=>allowedPlanIds.includes(t.id)).sort((a,b)=>stable(a.id,b.id))) {
    const reject=reason=>rejected.push({planId:tactic.id,reason});
    if(tactic.formation!==formation.id||!score(tactic.intensity)||tactic.intensity>maxIntensity||
       lock!==null&&tactic.id!==lock||!evaluatePlanForGameState(tactic,"level")?.fits) {
      reject("not-permitted");continue;
    }
    const advice=prepareOpponentAdvice({fixture,plan:tactic});
    if(!advice){reject("unsupported-plan");continue;}
    let fit;
    try { fit=evaluate(tactic); } catch {reject("evaluation-failed");continue;}
    const assignments=fit?.assignments;
    if(!Array.isArray(assignments)||assignments.length!==11||fit.duplicatePlayers?.length!==0||
      assignments.some(a=>!a?.isComplete||!text(a.slot?.slotId)||!positions.has(a.fit?.status)||!Array.isArray(a.role?.validPositions)||!a.role.validPositions.includes(a.slot?.position))||
      rowKey(assignments.map(a=>[a.slot.slotId,a.player?.id,a.role?.id,a.slot.position]))!==key||
      !score(fit?.teamScore)||!metricKeys.every(k=>score(fit.metrics?.[k]))) {
      reject("unverified-fit");continue;
    }
    const assessment=advice.assess(fit);
    if(!assessment){reject("unverified-matchup");continue;}
    candidates.push({tactic,fit,assessment,context:advice.context});
  }
  if(!candidates.length)return stop("manual-review","Ingen lovlig og verifisert kampplan.");
  const bestFit=Math.max(...candidates.map(c=>c.fit.teamScore));
  const shortlist=candidates.filter(c=>c.fit.teamScore>=bestFit-FIT_WINDOW);
  const preference=id=>{const n=policy.preferences.indexOf(id);return n<0?policy.preferences.length:n;};
  // Opponent matchup first among feasible near-equivalent team fits. Coach
  // philosophy breaks ties after transition exposure; no altered engine effects.
  const o=fixture.opponent, t=o.styleTraits;
  const exposedLine=c=>t.transitionThreat>=65&&["medium_high","high"].includes(c.tactic.defensiveLine);
  const feedback=input.previousMatch;
  const validFeedback=feedback?.saveId===saveId&&feedback.season===asOf.season&&feedback.week===asOf.week-1&&
    int(fixture.round,2,10000)&&feedback.round===fixture.round-1&&text(feedback.reportId)&&text(feedback.fixtureId)&&
    feedback.fixtureId!==fixtureId&&metricKeys.includes(feedback.metric)&&score(feedback.value);
  // Previous match weakness is only a tie-break after opponent edge and
  // transition safety. No guessed improvement or alteration of engine scores.
  const ordered=rows=>[...rows].sort((a,b)=>b.assessment.edge-a.assessment.edge||
    Number(exposedLine(a))-Number(exposedLine(b))||
    preference(a.tactic.id)-preference(b.tactic.id)||b.fit.teamScore-a.fit.teamScore||stable(a.tactic.id,b.tactic.id));
  const baseline=ordered(shortlist)[0];
  const equivalent=shortlist.filter(c=>c.assessment.edge===baseline.assessment.edge&&exposedLine(c)===exposedLine(baseline));
  const bestMetric=validFeedback?Math.max(...equivalent.map(c=>c.fit.metrics[feedback.metric])):null;
  const narrowed=validFeedback&&lock===null?equivalent.filter(c=>c.fit.metrics[feedback.metric]===bestMetric):equivalent;
  shortlist.splice(0,shortlist.length,...ordered(narrowed));
  const tacticalFeedback=validFeedback?{...feedback,baselinePlanId:baseline.tactic.id,
    baselineMetric:baseline.fit.metrics[feedback.metric],selectedMetric:shortlist[0].fit.metrics[feedback.metric],
    changed:baseline.tactic.id!==shortlist[0].tactic.id,comparablePlans:equivalent.length}:null;
  const chosen=shortlist[0];
  const signal={build_up:t.shortBuildUp>=60,press:t.pressIntensity>=70,
    spaces:t.highLine>=65||t.defensiveCompactness>=65,transition:t.transitionThreat>=65};
  // Rest-defence warning outranks stylistic emphasis when the chosen line
  // exposes transition space; otherwise choose among actual profile signals.
  const exposed=exposedLine(chosen);
  const focusId=exposed?"transition":policy.focus.find(id=>signal[id])??policy.focus[0];
  const workspace=createOpponentAnalysisWorkspace({fixture,formation,tactic:chosen.tactic,teamFit:chosen.fit,tactics});
  const analysisPlan=createOpponentAnalysisPlan({workspace,focusId,countermeasureId:policy.measures[focusId],week:asOf.week});
  if(!analysisPlan)return stop("manual-review","Analysearbeidsrommet kunne ikke verifisere motgrepet.");
  const describe=c=>({planId:c.tactic.id,name:c.tactic.name,intensity:c.tactic.intensity,
    settings:Object.fromEntries(["pressing","tempo","width","buildUp","defensiveLine"].map(k=>[k,c.tactic[k]])),
    teamScore:c.fit.teamScore,metrics:Object.fromEntries(metricKeys.map(k=>[k,c.fit.metrics[k]])),
    matchup:c.assessment,withinFitWindow:c.fit.teamScore>=bestFit-FIT_WINDOW});
  return {...base,status:"proposal",proposal:{
    opponent:chosen.context,profileSignals:Object.fromEntries(["highLine","shortBuildUp","defensiveCompactness","pressIntensity","transitionThreat"].map(k=>[k,t[k]])),
    plan:describe(chosen),previousPlanId:currentPlanId,
    changed:chosen.tactic.id!==currentPlanId,formationId:formation.id,claimIds:[...policy.claims],
    analysisPlan,signalPresent:signal[focusId],transitionWarning:exposed,tacticalFeedback,
    alternatives:candidates.map(describe),rejected,bestTeamScore:bestFit,fitWindow:FIT_WINDOW,maxIntensity,
    limitations:"Manuelt definert trenerinspirert prioritering; klubbprofilen er modellert tradisjon, ikke observert lagoppstilling. Kun før kamp, samme ellever/formasjon. Ingen handling utført."
  }};
}
