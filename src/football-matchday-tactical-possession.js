// A matchday possession / transition account, attached to an ALREADY scored
// manager decision. Never generate a second xG effect, goal or random roll.
// These are simulated event resolutions: not historical player tracking.
const SITUATIONS = Object.freeze({
  press_winback_high: "press_for",
  press_baited: "press_for",
  opp_possession_grind: "press_for",
  opp_possession_switch: "press_for",
  opp_high_press: "escape_press",
  opp_press_second_balls: "second_ball",
  press_first_line_broken: "escape_press",
  cat_libero_pressed: "escape_press",
  cat_second_ball_pressure: "second_ball",
  pyramid_second_ball: "second_ball",
  opp_set_piece_second_ball: "second_ball",
  opp_counter_threat: "defend_counter",
  opp_counter_second_wave: "defend_counter",
  modern_transition_threat: "defend_counter",
  rest_counter_test: "defend_counter",
  rest_counterpress_gap: "defend_counter",
  press_space_behind: "defend_counter",
  cat_counter_window: "attack_counter",
  cat_wingback_escape: "attack_counter"
});

const STAGES = Object.freeze({
  press_for: {
    positive: ["Pressutløser oppstår", "Førsteforsvarer presser ballen",
      "Støttespillerne bryter neste pasning", "Laget vinner ballen og kan fortsette angrepet"],
    negative: ["Presset settes inn", "Støtten rundt ballfører mangler",
      "Motstanderen spiller forbi pressleddet", "Laget må løpe hjem og forsvare neste angrep"]
  },
  escape_press: {
    positive: ["Motstanderen presser oppspillet", "Ballfører finner støttevinkel",
      "Laget spiller forbi første pressledd", "Kontrollert videre angrep blir mulig"],
    negative: ["Motstanderen presser oppspillet", "Støttevinklene stenges",
      "Oppspillet brytes eller må klareres", "Motstanderen får gunstig utgangspunkt for nytt angrep"]
  },
  second_ball: {
    positive: ["Første duell utkjempes", "Støttespillerne er på plass",
      "Laget sikrer andreballen", "Ny angrepsfase blir mulig"],
    negative: ["Første duell utkjempes", "Nedfallsrommet blir stående åpent",
      "Motstanderen får andreballen", "Et nytt angrep må forsvares"]
  },
  defend_counter: {
    positive: ["Balltap eller klarering utløser overgangstrussel",
      "Restforsvaret stenger første vertikale pasning",
      "Støttespillerne samler blokken", "Kontringen stoppes før det siste rommet åpnes"],
    negative: ["Balltap eller klarering utløser overgangstrussel",
      "Første pasning spiller forbi sikringen",
      "Kontringsløpet angriper rommet bak midtbanen",
      "Motstanderen får en farligere angrepssituasjon"]
  },
  attack_counter: {
    positive: ["Laget vinner eller mottar ball i overgang",
      "Første fremoverpasning treffer en støttespiller",
      "Et dybdeløp setter motstanderen i ubalanse",
      "Laget får mulighet til å angripe siste ledd"],
    negative: ["Laget vinner eller mottar ball i overgang",
      "Første pasning mangler riktig støtte",
      "Motstanderens restforsvar tar ned kontringen",
      "Overgangen stopper og laget må etablere ny balanse"]
  }
});

const finite = (v) => typeof v === "number" && Number.isFinite(v);

// Selected events only. A neutral choice, missing effects or a non-transition
// event is not evidence that a decisive ball recovery/turnover happened.
export function resolveTacticalPossession({ event, decision } = {}) {
  const kind = SITUATIONS[event?.id];
  if (!kind || !["positive", "negative"].includes(decision?.tone) ||
      !decision?.effects || !finite(decision.effects.xgDeltaFor) ||
      !finite(decision.effects.xgDeltaAgainst)) return null;
  const favourable = decision.tone === "positive";
  const steps = STAGES[kind][favourable ? "positive" : "negative"];
  const xgFor = decision.effects.xgDeltaFor;
  const xgAgainst = decision.effects.xgDeltaAgainst;
  const direction = ["defend_counter"].includes(kind)
    ? (favourable ? "for" : "against")
    : favourable ? "for" : "against";
  const hasShotPressure = direction === "against" ? xgAgainst > 0 : xgFor > 0;
  return {
    eventId: event.id,
    eventSequence: event.sequence || null,
    decisionId: decision.optionId,
    kind,
    outcome: favourable ? "successful" : "broken",
    side: direction,
    steps: steps.map((action, index) => ({
      order: index + 1, action,
      result: !favourable && index >= 2 ? "countered" : "played"
    })),
    summary: steps[3],
    // This is the EXACT already-counted decision modifier, not an xG
    // measurement for a specific pass, shot, ball carrier or pitch region.
    existingXgEffect: { for: xgFor, against: xgAgainst },
    chancePressure: hasShotPressure ? "increased" : "not_increased",
    scoring: "existing_decision_only"
  };
}

export function summarizeTacticalPossessions(decisions = []) {
  const chains = decisions.map((entry) => entry?.tacticalPossession).filter(Boolean);
  return {
    total: chains.length,
    successful: chains.filter((chain) => chain.outcome === "successful").length,
    broken: chains.filter((chain) => chain.outcome === "broken").length,
    kinds: [...new Set(chains.map((chain) => chain.kind))],
    // No summed xG: decisions already provide these exact effects.
    xgAlreadyCounted: true
  };
}

// Five-corridor account of selected participants in a resolved period.
// A zone is an intended assignment in this game model, never tracking data.
// Do not infer positions for the remaining XI or any opponent.
export function resolveTacticalSpace(session,phase){
  if(session?.causalTacticalSpaceVersion!==1||phase?.situation!=="compact_block_vs_attack"||
    !["breakthrough","repelled"].includes(phase.status))return null;
  const segment=Array.isArray(session.timeline)?session.timeline.length:0;
  const evidence=phase.evidence||{};
  if(session.causalLocalSpaceVersion===1&&evidence.localWideOverload)
    return resolveLocalTacticalSpace(session,phase,segment);
  const response=evidence.widthRestoration||evidence.halfspaceResponse;
  if(!response||Boolean(evidence.widthRestoration)===Boolean(evidence.halfspaceResponse)||
    response.basis!=="simulated_period_response_not_tracking"||response.sourceSegment!==segment-1||
    response.planId!==phase.planId||response.physicalSpaceKnown!==false)return null;
  const lineup=session.lineupSnapshot,support=evidence.support;
  if(!Array.isArray(lineup)||lineup.length!==11||lineup.some(p=>typeof p?.playerId!=="string"||!p.playerId)||
    new Set(lineup.map(p=>p.playerId)).size!==11||
    !Array.isArray(support)||support.length!==3||new Set(support.map(p=>p?.playerId)).size!==3)return null;
  const current=new Map(lineup.map(p=>[p.playerId,p]));
  if(support.some(p=>{const a=current.get(p?.playerId);return !a||a.matchFitKnown!==true||
    a.position!==p.position||a.roleId!==p.roleId||a.matchScore!==p.matchScore||
    !finite(p.matchScore)||p.matchScore<0||p.matchScore>100;}))return null;
  const corridors=["left_wide","left_halfspace","central","right_halfspace","right_wide"];
  let assignments, targetCorridor,depthId=null,screenId=null;
  if(evidence.widthRestoration){
    if(phase.route!=="wide_isolation"||!["left","right"].includes(response.flank)||
      support[0].playerId!==response.pivotId||support[1].playerId!==response.outletId||
      support[2].playerId!==response.overlapId||
      !["CB","DM","CM"].includes(support[0].position)||
      !(response.flank==="left"?["LW","LM"]:["RW","RM"]).includes(support[1].position)||
      support[2].position!==(response.flank==="left"?"LB":"RB"))return null;
    targetCorridor=response.flank+"_wide";
    assignments=[[support[0],"central","support"],[support[1],targetCorridor,"width_outlet"],[support[2],targetCorridor,"overlap_support"]];
    depthId=evidence.phaseResponsibility?.depthId??null;
    screenId=evidence.phaseResponsibility?.screenId??null;
  }else{
    if(phase.route!=="wall_pass"||!["left","right"].includes(response.sourceFlank)||
      response.targetCorridor!==response.sourceFlank+"_halfspace"||
      support[0].playerId!==response.passerId||support[1].playerId!==response.supportId||
      support[2].playerId!==response.runnerId||!["DM","CM"].includes(support[0].position)||
      support[1].position!=="ST"||!["AM","CM"].includes(support[2].position))return null;
    targetCorridor=response.targetCorridor;
    assignments=[[support[0],"central","passer"],[support[1],"central","link_forward"],[support[2],targetCorridor,"inside_outlet"]];
    depthId=response.depthId??null;
    screenId=response.screenId??null;
  }
  const assigned=new Set(assignments.map(([p])=>p.playerId));
  const reserveIds=[depthId,screenId].filter(x=>x!==null);
  if(reserveIds.some(id=>!current.has(id)||assigned.has(id))||
    new Set(reserveIds).size!==reserveIds.length)return null;
  return {version:1,basis:"simulated_corridor_assignments_not_tracking",segment,planId:phase.planId,
    sourceSegment:response.sourceSegment,targetCorridor,
    outcome:phase.status,physicalSpaceKnown:false,
    corridors:corridors.map(id=>({id,assignedPlayers:assignments.filter(([,zone])=>zone===id)
      .map(([p,,duty])=>({playerId:p.playerId,position:p.position,roleId:p.roleId,duty})),
      actualOwnCount:null,actualOpponentCount:null,numericalBalance:null})),
    reservedDuties:{depthId,screenId},
    unassignedPlayerIds:lineup.filter(p=>!assigned.has(p.playerId)).map(p=>p.playerId),
    extraRandomDraws:0,scoring:"existing_phase_only"};
}

// Only register the numbers owned by the resolved local specialist.
// They describe the authored simulated situation, not tracked occupancy.
function resolveLocalTacticalSpace(session,phase,segment){
  const e=phase.evidence,o=e.localWideOverload,r=e.phaseResponsibility;
  if(phase.route!=="wide_isolation"||e.cover!=="collective"||e.counterKey!=="wideCover"||
    o.basis!=="authored_local_numbers_and_arrivals_not_tracking"||o.period!==segment||
    r?.status!=="available"||r.planId!==phase.planId||r.flank!==o.flank||
    !["left","right"].includes(o.flank)||!finite(o.deadlineSeconds)||o.deadlineSeconds<=0||o.deadlineSeconds>20||
    !["open","covered"].includes(o.remainingLane))return null;
  const lineup=session.lineupSnapshot,support=e.support,ids=o.attackerIds,defs=o.defenders;
  if(!Array.isArray(lineup)||lineup.length!==11||lineup.some(p=>typeof p?.playerId!=="string"||!p.playerId)||
    new Set(lineup.map(p=>p.playerId)).size!==11||
    !Array.isArray(support)||support.length!==3||new Set(support.map(p=>p?.playerId)).size!==3||
    !Array.isArray(ids)||![2,3].includes(ids.length)||new Set(ids).size!==ids.length||
    !ids.includes(r.outletId)||!ids.includes(r.overlapId)||
    !Array.isArray(defs)||defs.length<1||defs.length>4||
    defs.some(d=>typeof d?.scenarioId!=="string"||!d.scenarioId.trim()||!finite(d.arrivalSeconds)||d.arrivalSeconds<0||d.arrivalSeconds>20)||
    new Set(defs.map(d=>d.scenarioId)).size!==defs.length||!defs.some(d=>d.arrivalSeconds===0))return null;
  const current=new Map(lineup.map(p=>[p.playerId,p]));
  if(support.some(p=>{const a=current.get(p?.playerId);return !a||a.matchFitKnown!==true||a.position!==p.position||
    a.roleId!==p.roleId||a.matchScore!==p.matchScore||!finite(p.matchScore)||p.matchScore<0||p.matchScore>100;}))return null;
  const [pivot,wing,back]=support;
  if(wing.playerId!==r.outletId||back.playerId!==r.overlapId||
    !(o.flank==="left"?["LW","LM"]:["RW","RM"]).includes(wing.position)||
    back.position!==(o.flank==="left"?"LB":"RB")||
    ids.some(id=>!support.some(p=>p.playerId===id))||
    (ids.length===3&&!["DM","CM"].includes(pivot.position)))return null;
  const reserved=[r.depthId,r.screenId];
  if(reserved.some(id=>!current.has(id)||support.some(p=>p.playerId===id))||new Set(reserved).size!==2)return null;
  let readyIds=ids.slice(),arrivals=null,corePairReady=true;
  if(o.attackerArrivals!=null){
    arrivals=o.attackerArrivals;
    if(!Array.isArray(arrivals)||arrivals.length!==ids.length||
      new Set(arrivals.map(a=>a?.playerId)).size!==ids.length||
      arrivals.some(a=>!ids.includes(a?.playerId)||!finite(a.arrivalSeconds)||a.arrivalSeconds<0||a.arrivalSeconds>20))return null;
    readyIds=arrivals.filter(a=>a.arrivalSeconds<=o.deadlineSeconds).map(a=>a.playerId);
    corePairReady=readyIds.includes(r.outletId)&&readyIds.includes(r.overlapId);
    if(o.plannedAttackers!==ids.length||o.corePairReady!==corePairReady||
      JSON.stringify(o.readyAttackerIds)!==JSON.stringify(readyIds)||
      JSON.stringify(o.lateAttackerIds)!==JSON.stringify(ids.filter(id=>!readyIds.includes(id))))return null;
  }
  const authoredPass=session.opponent?.tacticalBehaviour?.ownLocalWideOverload?.passWindow;
  let passWindow=null;
  if(session.causalLocalPassVersion===1&&authoredPass!=null){
    if(!arrivals)return null;
    passWindow=resolveLocalPassWindow(authoredPass,arrivals,{...r,players:support},o.deadlineSeconds);
    if(!passWindow||JSON.stringify(passWindow)!==JSON.stringify(o.passWindow))return null;
  }else if(o.passWindow!=null)return null;
  const readyDefs=defs.filter(d=>d.arrivalSeconds<=o.deadlineSeconds);
  const diff=readyIds.length-readyDefs.length;
  const state=diff>0?"overload":diff===0?"balanced":"underload";
  if(o.attackers!==readyIds.length||o.readyDefenders!==readyDefs.length||
    o.initialDefenders!==defs.filter(d=>d.arrivalSeconds===0).length||
    o.lateDefenders!==defs.length-readyDefs.length||o.numericalState!==state||
    o.coverPenalty!==(diff>0&&corePairReady&&o.remainingLane==="open"&&(!passWindow||passWindow.progressive)?0.09:0.18))return null;
  const targetCorridor=o.flank+"_wide";
  const localNumbers={basis:o.basis,deadlineSeconds:o.deadlineSeconds,
    plannedAttackerIds:ids.slice(),readyAttackerIds:readyIds.slice(),lateAttackerIds:ids.filter(id=>!readyIds.includes(id)),
    attackerArrivals:arrivals?arrivals.map(a=>({...a})):null,
    readyDefenderScenarioIds:readyDefs.map(d=>d.scenarioId),
    lateDefenderScenarioIds:defs.filter(d=>d.arrivalSeconds>o.deadlineSeconds).map(d=>d.scenarioId),
    defenderArrivals:defs.map(d=>({...d})),attackers:readyIds.length,defenders:readyDefs.length,
    difference:diff,numericalState:state,corePairReady,remainingLane:o.remainingLane,coverPenalty:o.coverPenalty,
    ...(passWindow?{passWindow}: {})};
  const corridors=["left_wide","left_halfspace","central","right_halfspace","right_wide"];
  return {version:2,basis:"simulated_corridor_assignments_not_tracking",segment,planId:phase.planId,
    sourceSegment:null,targetCorridor,outcome:phase.status,physicalSpaceKnown:false,
    corridors:corridors.map(id=>({id,assignedPlayers:support.filter(p=>id===(ids.includes(p.playerId)?targetCorridor:"central"))
      .map(p=>({playerId:p.playerId,position:p.position,roleId:p.roleId,duty:p===wing?"width_outlet":p===back?"overlap_support":"support"})),
      actualOwnCount:null,actualOpponentCount:null,numericalBalance:null,
      ...(id===targetCorridor?{localNumbers}:{})})),
    reservedDuties:{depthId:r.depthId,screenId:r.screenId},
    unassignedPlayerIds:lineup.filter(p=>!support.some(a=>a.playerId===p.playerId)).map(p=>p.playerId),
    extraRandomDraws:0,scoring:"existing_phase_only"};
}

// Optional authored information flow: the physical lane and the player's
// knowledge are separate. Only observations/messages received BEFORE release
// can affect this phase's existing pass decision. No historical tracking claim.
export function resolveTimedLaneInformation(info,{carrierId,recipientByLane,decisionSeconds,maxSeconds=20}){
  if(info?.version!==1||!Array.isArray(info.events)||info.events.length>64||
    !finite(decisionSeconds)||decisionSeconds<0||decisionSeconds>maxSeconds)return null;
  const lanes=Object.keys(recipientByLane);
  const known={};
  for(const lane of lanes){
    const relevant=[];
    for(const event of info.events){
      if(!event||!lanes.includes(event.lane)||!["scan","signal"].includes(event.kind)||
        !["open","covered","unknown"].includes(event.state)||!finite(event.seconds)||
        event.seconds<0||event.seconds>maxSeconds||typeof event.actorId!=="string"||
        typeof event.recipientId!=="string")return null;
      if(event.lane!==lane||event.seconds>=decisionSeconds||event.recipientId!==carrierId)continue;
      const trusted=event.kind==="scan"?event.actorId===carrierId:
        event.actorId===recipientByLane[lane]&&event.actorId!==carrierId;
      if(trusted)relevant.push(event);
    }
    const latest=relevant.length?Math.max(...relevant.map(e=>e.seconds)):null;
    const current=relevant.filter(e=>e.seconds===latest);
    const states=[...new Set(current.map(e=>e.state))];
    known[lane]={state:states.length===1?states[0]:"unknown",seconds:latest,
      sources:[...new Set(current.map(e=>e.kind))].sort(),conflict:states.length>1};
  }
  return {version:1,basis:"authored_information_before_release_not_tracking",lanes:known};
}
function resolvePassInformation(info,cue,pivotId){
  return resolveTimedLaneInformation(info,{carrierId:cue.ballCarrierId,
    recipientByLane:{foot:cue.receiverId,space:cue.receiverId,support:pivotId},decisionSeconds:cue.releaseSeconds});
}

// Fotballboka: coordinate release, body orientation and the receiving run.
// Explicit scenario cues only; support preference is not a completed pass.
export function resolveLocalPassWindow(cue,arrivals,responsibility,deadline){
  if(cue?.basis!=="authored_scenario"||cue.evidence!=="supported"||
    !Array.isArray(arrivals)||!finite(deadline)||deadline<=0||deadline>20||
    cue.ballCarrierId!==responsibility?.outletId||cue.receiverId!==responsibility?.overlapId||
    !["forward","sideways","backwards"].includes(cue.orientation)||
    !["free","light","hard","duel"].includes(cue.pressure)||
    ![cue.footLane,cue.spaceLane,cue.supportLane].every(x=>["open","covered"].includes(x))||
    !finite(cue.releaseSeconds)||cue.releaseSeconds<0||cue.releaseSeconds>=deadline||
    !finite(cue.runStartSeconds)||cue.runStartSeconds<0||cue.runStartSeconds>20)return null;
  const arrival=id=>arrivals.find(a=>a.playerId===id)?.arrivalSeconds;
  const carrier=arrival(cue.ballCarrierId),runner=arrival(cue.receiverId);
  if(!finite(carrier)||!finite(runner)||cue.runStartSeconds>runner)return null;
  const pivotId=responsibility.players?.[0]?.playerId;
  const pivot=arrival(pivotId);
  const carrierReady=carrier<=cue.releaseSeconds;
  const forwardClimate=carrierReady&&["forward","sideways"].includes(cue.orientation)&&["free","light"].includes(cue.pressure);
  const information=cue.information===undefined?null:resolvePassInformation(cue.information,cue,pivotId);
  if(cue.information!==undefined&&!information)return null;
  const knowsOpen=lane=>!information||information.lanes[lane].state==="open";
  const foot=forwardClimate&&runner<=cue.releaseSeconds&&cue.footLane==="open"&&knowsOpen("foot");
  const space=forwardClimate&&cue.runStartSeconds<=cue.releaseSeconds&&runner>cue.releaseSeconds&&runner<=deadline&&cue.spaceLane==="open"&&knowsOpen("space");
  const support=carrierReady&&finite(pivot)&&pivot<=cue.releaseSeconds&&cue.supportLane==="open"&&knowsOpen("support");
  const choice=foot?"to_feet":space?"into_space":support?"support_preferred":"no_coordinated_pass";
  return {basis:"authored_pass_window_not_tracking",ballCarrierId:cue.ballCarrierId,receiverId:cue.receiverId,
    supportId:support?pivotId:null,releaseSeconds:cue.releaseSeconds,runStartSeconds:cue.runStartSeconds,
    receiptDeadlineSeconds:deadline,receiverArrivalSeconds:runner,orientation:cue.orientation,pressure:cue.pressure,
    footLane:cue.footLane,spaceLane:cue.spaceLane,supportLane:cue.supportLane,carrierReady,forwardClimate,
    ...(information?{information}:{}),
    choice,progressive:foot||space,extraRandomDraws:0};
}
