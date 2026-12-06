import { resolveTacticalSpace } from "./football-matchday-tactical-possession.js";
import { resolvePeriodSpaceRegister } from "./football-matchday-space-register.js";

// Evaluates the already-resolved, time-bounded local numbers, never nominal
// occupancy. Advisory only: no new pass, risk modifier, RNG or scoring.
// Recompute validated current-period evidence instead of trusting a saved
// or caller-supplied register. No persistence of a past open lane.
export function resolvePeriodSpaceEvaluation(session,phase){
  if(session?.causalPeriodSpaceEvaluationVersion!==1)return null;
  const tactical=resolveTacticalSpace(session,phase);
  const register=resolvePeriodSpaceRegister(session,tactical);
  if(!register)return null;
  const corridors=register.corridors.map(c=>({id:c.id,state:"unknown",
    reason:"no_current_local_evidence",attackRecommendation:null,
    numericalState:null,scenarioAttackers:null,scenarioDefenders:null,
    passLane:null,deadlineSeconds:null}));
  const target=tactical?.version===2&&corridors.find(c=>c.id===tactical.targetCorridor);
  const local=target&&tactical.corridors.find(c=>c.id===target.id)?.localNumbers;
  let recommendation=null,restDefence=null;
  if(local){
    const pass=local.passWindow;
    // V2 without an explicit attacker arrival or V1 timing assumption is
    // not evidence that runners are ready. Keep the result unranked.
    const explicitTiming=Array.isArray(local.attackerArrivals);
    let state="unknown",reason="attacker_timing_unknown",action=null;
    if(explicitTiming){
      if(local.remainingLane==="covered"){
        state="covered";reason="remaining_lane_covered";action="reassess_or_recycle";
      }else if(!local.corePairReady){
        state="not_ready";reason="core_pair_late";action="wait_or_recycle";
      }else if(local.difference<=0){
        state="contested";reason="no_local_numerical_advantage";action="reassess_or_recycle";
      }else if(pass&&!pass.progressive){
        state="not_ready";reason="no_coordinated_progressive_pass";action="reassess_or_recycle";
      }else{
        state="attack_candidate";reason="timed_overload_open_lane";action="consider_progression";
      }
    }
    Object.assign(target,{state,reason,attackRecommendation:action,
      numericalState:local.numericalState,scenarioAttackers:local.attackers,
      scenarioDefenders:local.defenders,passLane:local.remainingLane,
      deadlineSeconds:local.deadlineSeconds});
    if(action)recommendation={corridor:target.id,action,reason,
      validForSegment:register.segment,passExecuted:false,
      coordinatedPassChoice:pass?.choice??null};
    const duties=tactical.reservedDuties;
    if(duties?.depthId&&duties?.screenId)
      restDefence={depthId:duties.depthId,screenId:duties.screenId,
        action:"preserve_reserved_duties",actualCoverKnown:false};
  }
  return {version:1,basis:"validated_current_scenario_advice_not_tracking",
    segment:register.segment,planId:register.planId,corridors,recommendation,restDefence,
    physicalSpaceKnown:false,automaticallyExecuted:false,extraRandomDraws:0,scoring:"none"};
}
