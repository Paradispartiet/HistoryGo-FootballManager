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
