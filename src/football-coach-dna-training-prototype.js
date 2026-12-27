// Experimental read-only specialist planner. Uses canonical training engines,
// not custom training effects. Coach preferences are authored hypotheses.
import { getTrainingProgramCompositionIds, getTrainingProgramCompositionById } from "./football-training-program-compositions.js";
import { calculateWeeklyTrainingIntensity, getProgramWeeklyLoad, evaluateProgramFocusCoherence } from "./football-training-plan.js";
import { recommendTrainingFocus, getMatchupRelevantFocusIds, getWeaknessRelevantFocusId } from "./football-training-week.js";
import { createDefaultExerciseDesign, createTrainingExerciseHypothesis } from "./football-training-exercise-design.js";
import { summarizeTrainingReadiness } from "./football-training-session-guidance.js";
import { normalizeIndividualTrainingCatalogue, calculateIndividualCapacity, getIndividualTrack, evaluateIndividualAssignment } from "./football-individual-training.js";
import { isInjured, returnToPlayAdvice } from "./football-player-condition.js";

export const COACH_TRAINING_VERSION = "coach-dna-training-prototype.v1";
const policies = Object.freeze({
  "knutsen-glimt": {
    programs: ["press_week", "buildup_vs_press", "balanced_learning"],
    focus: ["pressing", "build_up", "width", "role_understanding"],
    claims: { press_week: ["K04","K07"], buildup_vs_press: ["K02"], balanced_learning: ["K02","K03"] },
    individual: ["weakness_work", "role_drills"]
  },
  "eggen-rbk-1990s": {
    programs: ["formation_familiarisation", "finishing_week", "balanced_learning"],
    focus: ["formation_familiarity", "depth_runs", "role_understanding"],
    claims: { formation_familiarisation: ["E03","E05"], finishing_week: ["E02","E03"], balanced_learning: ["E04","E05"] },
    individual: ["role_drills", "weakness_work"]
  }
});
const limit = 8; // Preference only among near-equivalent existing engine rankings.
const has = (x, k) => Object.hasOwn(x, k);
const bounded = (x, max) => Number.isFinite(x) && x >= 0 && x <= max;
const text = x => typeof x === "string" && x.length > 0;
const compareId = (a,b) => a<b?-1:a>b?1:0;
function selectFocus(program, allowed, locked, advice, policy) {
  const candidates=program.relatedTrainingFocusIds.filter(id=>allowed.has(id));
  if (locked !== null) return candidates.includes(locked)?locked:null;
  return advice.focusIds.find(id=>candidates.includes(id)) ??
    policy.focus.find(id=>candidates.includes(id)) ?? candidates[0] ?? null;
}

function exerciseProposal(profileId, session, week, program, index) {
  const base = createDefaultExerciseDesign(session);
  let config = {...base.config}, claimIds=[];
  if (program.id==="recovery_prevention") { /* keep recovery design unchanged */ } else if (profileId==="knutsen-glimt") {
    if (base.archetypeId==="pressing") { config.direction="transition"; claimIds=["K04","K05"]; }
    else if (base.archetypeId==="build_up") { config.direction="positional"; config.numbers="attack_overload"; claimIds=["K02","K03"]; }
  } else {
    if (base.archetypeId==="finishing" || base.archetypeId==="team_shape") {
      config.direction="directional"; config.area=base.archetypeId==="team_shape"?"medium":"tight"; claimIds=["E03","E05"];
    }
  }
  const hypothesis=createTrainingExerciseHypothesis({...session,week,index,programTitle:program.title},config);
  return { title:session.title, day:session.day, sessionIndex:index,
    plannedIntensity:session.intensity, plannedDuration:session.duration,
    fatigueLoad:session.fatigueLoad, claimIds, hypothesis,
    designStatus:claimIds.length?"coach-inspired-hypothesis":"canonical-default",
    status:"planned-not-executed" };
}

function planIndividuals(profileId, policy, input, intensity, protectLoad) {
  const catalogue=normalizeIndividualTrainingCatalogue(input.individualCatalogue);
  const conditions=new Map(input.conditions.map(c=>[c.playerId,c]));
  const capacity=calculateIndividualCapacity(catalogue,{staffCategories:input.staffCategories});
  const existing=input.existingAssignments;
  if (existing.length>capacity || new Set(existing.map(a=>a?.playerId)).size!==existing.length ||
      existing.some(a=>!a||!conditions.has(a.playerId)||!getIndividualTrack(catalogue,a.trackId))) {
    return {status:"manual-review",capacity,proposals:[],reason:"Existing assignments require review; no automatic overwrite."};
  }
  const used=new Set(existing.map(a=>a?.playerId));
  const locked=new Set(input.lockedPlayerIds);
  const eligible=new Set(input.allowedIndividualTrackIds);
  const candidates=[];
  for (const player of input.players) {
    const condition=conditions.get(player.id);
    if (!condition || used.has(player.id)||locked.has(player.id)) continue;
    const injured=isInjured(condition);
    const returning=returnToPlayAdvice(condition,{intensity});
    const needsRecovery=!injured&&(condition.load>50||returning.stage!=="normal");
    // Authored conservative gameplay policy; no new physical model.
    const needsSharpness=!injured&&!needsRecovery&&!protectLoad&&condition.load<=35&&
      Number.isFinite(condition.form)&&condition.form>=-3&&condition.form<=-1;
    const choices=injured?["rehab"]:needsRecovery?["recovery"]:protectLoad?[]:
      needsSharpness?["sharpness",...policy.individual]:policy.individual;
    for(const trackId of choices) {
      if (!eligible.has(trackId)) continue;
      const track=getIndividualTrack(catalogue,trackId);
      const roleId=track?.requires==="role"?player.roleId??null:null;
      // Only supplied, role-relevant weaknesses may be addressed.
      const weaknesses=Array.isArray(player.weaknesses)?player.weaknesses.filter(w=>w?.roleRelevant===true):[];
      const attributeId=track?.requires==="weakness"?(weaknesses.find(w=>text(w.attributeId))?.attributeId??null):null;
      if(trackId==="role_drills"&&(!bounded(player.roleFamiliarity,100)||player.roleFamiliarity>=70)) continue;
      const validity=evaluateIndividualAssignment({track,player,condition,roleId,attributeId,weaknesses});
      if(!validity.valid)continue;
      const priority=injured?0:needsRecovery?1:trackId==="sharpness"?2:3+policy.individual.indexOf(trackId);
      candidates.push({playerId:player.id,trackId,roleId,attributeId,priority,
        observedLoad:condition.load,claimIds:trackId==="role_drills"&&profileId==="eggen-rbk-1990s"?["E04","E05"]:[],
        reason:injured?"Spilleren er ute med registrert skade.":needsRecovery?"Registrert belastning eller gradvis retur.":trackId==="sharpness"?"Svak midlertidig kampform og lav belastning.":validity.reason,
        ...(trackId==="sharpness"?{observedForm:condition.form}:{}),
        status:"planned-not-executed"});
      break;
    }
  }
  candidates.sort((a,b)=>a.priority-b.priority||b.observedLoad-a.observedLoad||compareId(a.playerId,b.playerId));
  return {status:"proposal",capacity,existingCount:existing.length,
    proposals:candidates.slice(0,capacity-existing.length)};
}

/**
 * Input is an authoritative, caller-prepared snapshot of the roster, existing
 * training context and legal choices. All recommendations are hypothetical
 * until an app adapter validates this exact save/week/revision and applies them.
 */
export function planCoachTraining(profileId,input) {
  if(!has(policies,profileId))throw new RangeError("Unknown coach profile");
  if(!input || !text(input.saveId) || !Number.isInteger(input.week) || input.week<1 ||
     !Number.isInteger(input.revision) || input.revision<0) throw new TypeError("Missing save/week/revision");
  const base={version:COACH_TRAINING_VERSION,profileId,saveId:input.saveId,week:input.week,revision:input.revision};
  const stop=(status,reason)=>({...base,status,reason,proposal:null});
  for(const key of ["players","conditions","allowedProgramIds","allowedFocusIds","staffCategories","existingAssignments","lockedPlayerIds","allowedIndividualTrackIds"]) {
    if(!Array.isArray(input[key]))return stop("insufficient-evidence","Missing "+key);
  }
  if(!input.players.length||input.conditions.length!==input.players.length||
     input.players.some(p=>!text(p?.id))||new Set(input.players.map(p=>p.id)).size!==input.players.length||
     new Set(input.conditions.map(c=>c?.playerId)).size!==input.conditions.length||
     input.conditions.some(c=>!bounded(c?.load,100)||!Number.isInteger(c.returnWeeks)||c.returnWeeks<0||
       !(c.injury===null||(Number.isInteger(c.injury?.weeksOut)&&c.injury.weeksOut>0))||
       !input.players.some(p=>p.id===c.playerId))) {
    return stop("insufficient-evidence","Incomplete or ambiguous roster conditions.");
  }
  if(!Array.isArray(input.individualCatalogue?.tracks)||!input.individualCatalogue.tracks.length)return stop("insufficient-evidence","Missing individual training catalogue.");
  const metrics=input.context?.teamFit?.metrics;
  if(!metrics||["buildUpScore","depthScore","pressScore","restDefenseScore","roleFitAverage"].some(k=>!bounded(metrics[k],100))) {
    return stop("insufficient-evidence","Missing canonical team-fit metrics.");
  }
  if(!bounded(input.context?.wearRisk,1)||!bounded(input.context?.injuryRisk,1))return stop("insufficient-evidence","Missing load/risk signals.");
  const policy=policies[profileId], readiness=summarizeTrainingReadiness(input.conditions);
  if(readiness.fatigueRisk===null)return stop("insufficient-evidence","No available player readiness.");
  const context={...input.context,fatigueRisk:readiness.fatigueRisk};
  // Conservative authored policy gate; no changes to engine injury risk.
  const protectLoad=Math.max(readiness.fatigueRisk,context.wearRisk,context.injuryRisk)>=0.7;
  const known=new Set(getTrainingProgramCompositionIds());
  const allowed=new Set(input.allowedProgramIds.filter(id=>known.has(id)));
  const lockedProgram=input.lockedProgramId??null,lockedFocus=input.lockedFocusId??null;
  const advice=recommendTrainingFocus(context);
  const allowedFocus=new Set(input.allowedFocusIds);
  const candidates=[];
  for(const id of allowed) {
    if(lockedProgram!==null&&id!==lockedProgram)continue;
    if(protectLoad&&id!=="recovery_prevention")continue;
    const program=getTrainingProgramCompositionById(id,context);
    const focusId=selectFocus(program,allowedFocus,lockedFocus,advice,policy);
    if(!focusId)continue;
    candidates.push({program,focusId});
  }
  if(!candidates.length)return stop("manual-review","No permitted, coherent program/focus; manual review needed.");
  candidates.sort((a,b)=>b.program.scoring.totalScore-a.program.scoring.totalScore||compareId(a.program.id,b.program.id));
  const best=candidates[0].program.scoring.totalScore;
  const shortlist=candidates.filter(c=>c.program.scoring.totalScore>=best-limit);
  function preference(id){ const i=policy.programs.indexOf(id);return i<0?Infinity:i; }
  // Explicit match evidence takes precedence over authored style only within
  // the existing engine shortlist. General advice does not replace coach DNA.
  const matchupFocusIds=getMatchupRelevantFocusIds(context.formationMatchup);
  const weaknessFocusId=typeof context.lastMatchWeaknessMetric==="string"?
    getWeaknessRelevantFocusId(context.lastMatchWeaknessMetric):null;
  const targetIds=matchupFocusIds.length?matchupFocusIds.slice(0,2):weaknessFocusId?[weaknessFocusId]:[];
  const targetSource=matchupFocusIds.length?"next-matchup":weaknessFocusId?"last-match":"none";
  const matching=shortlist.filter(c=>targetIds.includes(c.focusId));
  const useTarget=!protectLoad&&lockedProgram===null&&lockedFocus===null&&matching.length>0;
  const eligible=useTarget?matching:shortlist;
  const selected=[...eligible].sort((a,b)=>preference(a.program.id)-preference(b.program.id)||b.program.scoring.totalScore-a.program.scoring.totalScore||compareId(a.program.id,b.program.id))[0];
  const adaptation={source:targetSource,targetFocusIds:targetIds,matched:targetIds.includes(selected.focusId),
    eligiblePrograms:matching.length,applied:useTarget,
    reason:protectLoad?"load-protection":lockedProgram!==null||lockedFocus!==null?"manual-lock":
      !targetIds.length?"no-explicit-match-evidence":useTarget?"match-evidence":"outside-legal-shortlist"};
  const {program,focusId}=selected;
  const intensity=calculateWeeklyTrainingIntensity({program,focusId});
  const selectedByStyle=selected!==candidates[0];
  return {...base,status:"proposal",proposal:{
    programId:program.id,focusId,programTitle:program.title,readiness,protectLoad,
    engineProgramScore:program.scoring.totalScore,engineBestProgramScore:best,
    selectionReason:protectLoad?"Belastningsvern":lockedProgram||lockedFocus?"Manually locked program or focus":useTarget?"Kampanalyse: relevant fokus innenfor motorens kvalitetsgrense":selectedByStyle?"Coach preference within engine shortlist":"Existing engine ranking",
    adaptation,
    claimIds:policy.claims[program.id]??[],coherence:evaluateProgramFocusCoherence(program,focusId),
    intensity,weeklyLoad:getProgramWeeklyLoad(program),
    sessions:program.sessions.map((session,index)=>exerciseProposal(profileId,session,input.week,program,index)),
    individual:planIndividuals(profileId,policy,input,intensity,protectLoad),
    alternatives:candidates.map(c=>({programId:c.program.id,focusId:c.focusId,engineScore:c.program.scoring.totalScore})),
    limitations:"Manually authored coach preferences and safety gate. Proposed choices, not historical fact, learned weights or executed training."
  }};
}
