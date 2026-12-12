import { resolveTransitionCoverPlan } from "./football-matchday-phase-responsibilities.js";
import { resolveLinkRestDefence } from "./football-matchday-link-rest-defence.js";
import { resolveLinkTransitionChoice } from "./football-matchday-link-transition-choice.js";
import { resolveLinkRegainAction } from "./football-matchday-link-regain.js";
import { resolveLinkRegainExchange } from "./football-matchday-link-regain-exchange.js";
// Kampmotor v6: connected defensive transition AFTER a simulated build-up loss.
// The ball loss is the cause, not a second independently drawn tactical event.
// Everything here is a game-model hypothesis, never observed player tracking.
// Only documented lineup role fit and existing team/opponent dimensions count.
const finite = (value) => typeof value === "number" && Number.isFinite(value);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const round3 = (value) => Math.round(value * 1000) / 1000;

function coveringPlayers(lineup) {
  if (!Array.isArray(lineup)) return null;
  const eligible = lineup.filter((entry) => entry?.playerId &&
    entry.matchFitKnown === true && finite(entry.matchScore));
  const centreBack = eligible.filter((entry) => entry.position === "CB")
    .sort((a, b) => b.matchScore - a.matchScore)[0];
  const midfieldCover = eligible.filter((entry) =>
    ["DM", "CM"].includes(entry.position) && entry.playerId !== centreBack?.playerId)
    .sort((a, b) => b.matchScore - a.matchScore)[0];
  if (!centreBack || !midfieldCover) return null;
  return [centreBack, midfieldCover];
}

// Scenario-local decision, not inferred tracking. A returning player is
// one of the existing cover pair; do not award another cover contribution.
export function resolveDefensiveTransitionChoice(session, buildUpPhase, cover) {
  if(session?.causalDefensiveTransitionChoiceVersion!==1 ||
    buildUpPhase?.situation!=="high_press_vs_build_up" ||
    buildUpPhase?.status!=="turnover")return null;
  const cue=session.opponent?.tacticalBehaviour?.ownDefensiveTransition;
  const period=Array.isArray(session.timeline)?session.timeline.length:0;
  const xi=session.lineupSnapshot;
  if(cue?.basis!=="authored_scenario" || cue.evidence!=="supported" ||
    cue.period!==period || typeof cue.route!=="string" || cue.route!==buildUpPhase.route ||
    !["immediate","delay_only","none"].includes(cue.pressureAccess) ||
    !["ready","not_ready"].includes(cue.supportAccess) ||
    !["ready","exposed"].includes(cue.depthCover) ||
    cue.opponentOutlet!=="completed_if_unpressed" ||
    !["before_next_action","after_next_action","not_required"].includes(cue.recoveryArrival) ||
    !Array.isArray(xi)||xi.length!==11||new Set(xi.map(p=>p?.playerId)).size!==11 ||
    !xi.every(p=>p?.playerId&&p.matchFitKnown===true&&finite(p.matchScore)&&
      p.matchScore>=0&&p.matchScore<=100&&typeof p.roleId==="string"&&p.roleId.length>0) ||
    !Array.isArray(cover)||cover.length!==2||
    cue.depthPlayerId!==cover[0].playerId||cue.midfieldPlayerId!==cover[1].playerId)return null;
  const first=xi.find(p=>p.playerId===cue.firstDefenderId);
  if(!first||first.position==="GK"||cover.some(p=>p.playerId===first.playerId))return null;
  if(cue.recoveryArrival==="not_required"){
    if(cue.recoveringPlayerId!==null||cue.depthCover!=="ready")return null;
  }else if(cue.depthCover!=="exposed"||
    !cover.some(p=>p.playerId===cue.recoveringPlayerId))return null;
  const recoveredInTime=cue.recoveryArrival==="before_next_action";
  const coverAvailable=cue.depthCover==="ready"||recoveredInTime;
  const choice=cue.pressureAccess==="immediate"&&cue.supportAccess==="ready"&&cue.depthCover==="ready"
    ?"counterpress":cue.pressureAccess!=="none"&&recoveredInTime
    ?"delay":"fall";
  return {choice,basis:"authored_defensive_transition_scenario_not_observed",period,
    route:cue.route,firstDefenderId:first.playerId,depthPlayerId:cue.depthPlayerId,
    midfieldPlayerId:cue.midfieldPlayerId,pressureAccess:cue.pressureAccess,
    supportAccess:cue.supportAccess,depthCover:cue.depthCover,
    recoveringPlayerId:cue.recoveringPlayerId,recoveryArrival:cue.recoveryArrival,
    coverAvailable,extraRandomDraws:0,eventCount:1};
}

// Optional scenario geometry uses the defending team's viewpoint.
// Three equal width bands are a declared game convention, not measured
// tracking or an inferred role location. Depth is still the existing duty.
function resolveHandoverCorridor(spatial,coverPlayer){
  if(spatial?.basis!=="authored_pitch_geometry" ||
    !["left","central","right"].includes(spatial.targetCorridor) ||
    !coverPlayer?.roleId || spatial.coverRoleId!==coverPlayer.roleId ||
    !finite(spatial.pitchWidthMeters)||spatial.pitchWidthMeters<45||spatial.pitchWidthMeters>90 ||
    !finite(spatial.arrivalXMeters)||spatial.arrivalXMeters<0||
    spatial.arrivalXMeters>spatial.pitchWidthMeters)return null;
  const fraction=spatial.arrivalXMeters/spatial.pitchWidthMeters;
  const arrivalCorridor=fraction<1/3?"left":fraction<2/3?"central":"right";
  return {basis:"authored_width_bands_not_observed",targetCorridor:spatial.targetCorridor,
    arrivalCorridor,arrivalXMeters:spatial.arrivalXMeters,pitchWidthMeters:spatial.pitchWidthMeters,
    coverRoleId:coverPlayer.roleId,correctCorridor:arrivalCorridor===spatial.targetCorridor};
}

// Scenario-specific spacing contract for the local cover pair only.
// Y grows away from our own goal. The limits are authored game inputs,
// not universal coaching thresholds or inferred player tracking.
function resolveLocalCoverCompactness(contract,depthCorridor,screenCorridor){
  if(contract?.basis!=="authored_cover_spacing" ||
    contract.coordinateFrame!=="defending_goal_y0_right_xmax" ||
    !finite(contract.pitchLengthMeters)||contract.pitchLengthMeters<90||contract.pitchLengthMeters>120 ||
    ![contract.depthYMeters,contract.screenYMeters].every(v=>finite(v)&&v>=0&&v<=contract.pitchLengthMeters) ||
    !finite(contract.minVerticalGapMeters)||contract.minVerticalGapMeters<=0 ||
    !finite(contract.maxVerticalGapMeters)||contract.maxVerticalGapMeters<contract.minVerticalGapMeters ||
    contract.maxVerticalGapMeters>contract.pitchLengthMeters ||
    !finite(contract.maxHorizontalGapMeters)||contract.maxHorizontalGapMeters<=0 ||
    contract.maxHorizontalGapMeters>depthCorridor.pitchWidthMeters)return null;
  const verticalGapMeters=contract.screenYMeters-contract.depthYMeters;
  const horizontalGapMeters=Math.abs(screenCorridor.arrivalXMeters-depthCorridor.arrivalXMeters);
  const depthBehind=verticalGapMeters>0;
  const verticalAligned=verticalGapMeters>=contract.minVerticalGapMeters&&verticalGapMeters<=contract.maxVerticalGapMeters;
  const horizontalAligned=horizontalGapMeters<=contract.maxHorizontalGapMeters;
  return {basis:"authored_local_cover_spacing_not_observed",verticalGapMeters,horizontalGapMeters,
    depthBehind,verticalAligned,horizontalAligned,compact:depthBehind&&verticalAligned&&horizontalAligned};
}

// A complementary screen is part of the SAME cover pair and deadline.
// Only explicit scenario evidence may disable cover for its absence.
// The two roles may cover the same width band at different depths; width
// alone cannot establish vertical spacing, distances or physical overlap.
function resolveCollectiveCoverShift(cue,responsibility,depthCorridor,depthInTime){
  const screen=cue.collectiveScreen;
  const player=responsibility?.cover?.[1];
  if(!depthCorridor || screen?.basis!=="authored_scenario" ||
    screen.evidence!=="supported" || !player?.playerId ||
    screen.playerId!==player.playerId ||
    player.playerId===responsibility.cover[0].playerId ||
    ![screen.recognitionSeconds,screen.movementSeconds].every(v=>finite(v)&&v>=0&&v<=20) ||
    screen.spatial?.pitchWidthMeters!==depthCorridor.pitchWidthMeters)return null;
  const corridor=resolveHandoverCorridor(screen.spatial,player);
  if(!corridor)return null;
  const arrivalSeconds=screen.recognitionSeconds+screen.movementSeconds;
  const inTime=arrivalSeconds<cue.outletDeadlineSeconds;
  const screenReady=inTime&&corridor.correctCorridor;
  const depthReady=depthInTime&&depthCorridor.correctCorridor;
  const spacing=resolveLocalCoverCompactness(cue.localCoverSpacing,depthCorridor,corridor);
  return {basis:"authored_collective_cover_not_observed",screenPlayerId:player.playerId,
    depthPlayerId:responsibility.cover[0].playerId,
    screen:{arrivalSeconds,inTime,corridor,ready:screenReady},
    ...(spacing?{spacing}:{}),
    depthReady,screenReady,coverAvailable:depthReady&&screenReady&&(!spacing||spacing.compact),extraRandomDraws:0};
}

// Only explicit scenario timing may turn a planned cover transfer into
// an available/unavailable cover gate. No movement inferred from fit.
export function resolveTimedCoverHandover(session,buildUpPhase,responsibility){
  const shape=session?.opponent?.tacticalBehaviour;
  const cue=shape?.ownCoverHandover;
  const period=Array.isArray(session?.timeline)?session.timeline.length:0;
  const duty=responsibility?.plannedHandover?.duties?.find(d=>d.duty==="depth_cover");
  if(session?.causalDefensiveTransitionChoiceVersion!==1 ||
    buildUpPhase?.situation!=="high_press_vs_build_up" || buildUpPhase?.status!=="turnover" ||
    shape?.ownDefensiveTransition!=null || cue?.basis!=="authored_scenario" ||
    cue.evidence!=="supported" || cue.period!==period ||
    typeof cue.route!=="string" || !cue.route || cue.route!==buildUpPhase.route ||
    duty?.status!=="reassigned" || cue.fromPlayerId!==duty.fromPlayerId ||
    cue.toPlayerId!==duty.toPlayerId ||
    responsibility?.cover?.[0]?.playerId!==duty.toPlayerId ||
    ![cue.recognitionSeconds,cue.movementSeconds,cue.outletDeadlineSeconds].every(v=>finite(v)&&v>=0&&v<=20) ||
    cue.outletDeadlineSeconds<=0)return null;
  const arrivalSeconds=cue.recognitionSeconds+cue.movementSeconds;
  const corridor=resolveHandoverCorridor(cue.spatial,responsibility.cover[0]);
  // Missing or invalid spatial data does not erase validated timing evidence.
  const inTime=arrivalSeconds<cue.outletDeadlineSeconds;
  const collective=resolveCollectiveCoverShift(cue,responsibility,corridor,inTime);
  // Arriving exactly at the attacking deadline is not prior cover.
  return {basis:"authored_cover_handover_timing_not_observed",period,route:cue.route,
    fromPlayerId:duty.fromPlayerId,toPlayerId:duty.toPlayerId,
    recognitionSeconds:cue.recognitionSeconds,movementSeconds:cue.movementSeconds,
    arrivalSeconds,outletDeadlineSeconds:cue.outletDeadlineSeconds,
    ...(corridor?{corridor,inTime}:{}),
    ...(collective?{collective}:{}),
    coverAvailable:inTime&&(!corridor||corridor.correctCorridor)&&(!collective||collective.coverAvailable),extraRandomDraws:0};
}

// Explicit attacking departures and compensating cover, not player tracking.
// The existing transition cover pair must protect the centre and vacated flank
// before the opponent's outlet. No new chance, probability or random draw.
export function resolveDynamicRestDefence(session,buildUpPhase,responsibility){
  const shape=session?.opponent?.tacticalBehaviour;
  const cue=shape?.ownDynamicRestDefence;
  const period=Array.isArray(session?.timeline)?session.timeline.length:0;
  const cover=responsibility?.cover;
  const xi=session?.lineupSnapshot;
  if(session?.causalDynamicRestDefenceVersion!==1||
    buildUpPhase?.situation!=="high_press_vs_build_up"||buildUpPhase.status!=="turnover"||
    shape?.ownDefensiveTransition!=null||shape?.ownCoverHandover!=null||
    cue?.basis!=="authored_scenario"||cue.evidence!=="supported"||
    cue.period!==period||typeof cue.route!=="string"||!cue.route||cue.route!==buildUpPhase.route||
    !["left","right"].includes(cue.flank)||
    ![cue.lossSeconds,cue.outletDeadlineSeconds].every(v=>finite(v)&&v>=0&&v<=20)||
    cue.outletDeadlineSeconds<=cue.lossSeconds||
    !Array.isArray(cover)||cover.length!==2||cover[0].playerId===cover[1].playerId||
    !Array.isArray(xi)||xi.length!==11||new Set(xi.map(p=>p?.playerId)).size!==11||
    !Array.isArray(cue.departures)||cue.departures.length<1||cue.departures.length>10||
    !Array.isArray(cue.coverArrivals)||cue.coverArrivals.length!==2)return null;
  const eligible=p=>p?.playerId&&p.position!=="GK"&&p.matchFitKnown===true&&
    finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100&&typeof p.roleId==="string"&&p.roleId.length>0;
  const players=new Map(xi.map(p=>[p?.playerId,p]));
  const lanes=["central",cue.flank];
  if(new Set(cue.departures.map(d=>d?.playerId)).size!==cue.departures.length)return null;
  for(const d of cue.departures){
    if(!eligible(players.get(d?.playerId))||!lanes.includes(d.fromCorridor)||
      !finite(d.departureSeconds)||d.departureSeconds<0||d.departureSeconds>cue.lossSeconds||
      !finite(d.returnSeconds)||d.returnSeconds<=cue.lossSeconds||d.returnSeconds>20)return null;
  }
  if(!cue.departures.some(d=>d.fromCorridor===cue.flank))return null;
  if(new Set(cue.coverArrivals.map(a=>a?.playerId)).size!==2)return null;
  const assignments=cover.map((p,i)=>{
    const a=cue.coverArrivals.find(x=>x?.playerId===p.playerId);
    const d=cue.departures.find(x=>x.playerId===p.playerId);
    if(!eligible(players.get(p.playerId))||!a||!lanes.includes(a.corridor)||
      !finite(a.arrivalSeconds)||a.arrivalSeconds<0||a.arrivalSeconds>20||
      (d&&a.arrivalSeconds<d.returnSeconds))return null;
    const requiredCorridor=i===0?"central":cue.flank;
    const readyAtLoss=a.arrivalSeconds<=cue.lossSeconds;
    const inTime=a.arrivalSeconds<cue.outletDeadlineSeconds;
    return {playerId:p.playerId,duty:i===0?"depth_cover":"screen",requiredCorridor,
      corridor:a.corridor,arrivalSeconds:a.arrivalSeconds,readyAtLoss,inTime,
      correctCorridor:a.corridor===requiredCorridor,ready:inTime&&a.corridor===requiredCorridor};
  });
  if(assignments.some(a=>!a))return null;
  const exposedAtLoss=assignments.filter(a=>!a.readyAtLoss||!a.correctCorridor).map(a=>a.requiredCorridor);
  const exposedAtOutlet=assignments.filter(a=>!a.ready).map(a=>a.requiredCorridor);
  return {basis:"authored_dynamic_rest_defence_not_tracking",period,route:cue.route,flank:cue.flank,
    lossSeconds:cue.lossSeconds,outletDeadlineSeconds:cue.outletDeadlineSeconds,
    departures:cue.departures.map(d=>({playerId:d.playerId,fromCorridor:d.fromCorridor,
      departureSeconds:d.departureSeconds,returnSeconds:d.returnSeconds})),
    assignments,exposedAtLoss,exposedAtOutlet,coverAvailable:exposedAtOutlet.length===0,
    extraRandomDraws:0,eventCount:1};
}

// In a high press the opponent has won OUR build-up ball. Can the first
// forward pass evade the counterpress? If so, does our rest defence hold?
// Resolve both dependencies before xG/chance generation. A stop in either
// stage ends the chain, and its single terminal outcome owns its xG effect.
export function resolveTurnoverTransition(session, buildUpPhase, {
  firstPassRoll = Math.random,
  coverRoll = Math.random
} = {}) {
  // Old in-progress saves never gain new v6 causal rules mid-match.
  if (session?.causalTransitionsVersion !== 1 ||
      buildUpPhase?.situation !== "high_press_vs_build_up" ||
      buildUpPhase?.status !== "turnover") return null;

  const profile = session?.teamFitSnapshot?.tacticalProfile;
  const press = profile?.pressScore;
  const balance = profile?.balanceScore;
  const restDefence = profile?.restDefenseScore;
  const threat = session?.opponent?.transitionThreat ??
    session?.opponent?.styleTraits?.transitionThreat;
  const responsibilityPlan=resolveTransitionCoverPlan(session);
  const cover = responsibilityPlan?.cover || coveringPlayers(session?.lineupSnapshot);
  // Absence of team/opposition evidence is UNKNOWN, not an imaginary weak
  // defender or assumed successful first pass. Fall back to existing v6.
  if (!finite(press) || !finite(balance) || !finite(restDefence) ||
      !finite(threat) || !cover) return null;

  const fit = (cover[0].matchScore + cover[1].matchScore) / 2;
  const firstPassProbability = clamp(
    0.48 + (threat - 70) * 0.004 -
      (press - 65) * 0.003 - (balance - 65) * 0.002,
    0.12, 0.88
  );
  // Rest defence here includes positional support from actual selected
  // players. A good CB alone cannot ensure cover without the midfield link.
  const containProbability = clamp(
    0.44 + (restDefence - 65) * 0.005 +
      (balance - 65) * 0.002 + (fit - 65) * 0.002 -
      (threat - 70) * 0.003,
    0.12, 0.88
  );
  const linkRestDefence=resolveLinkRestDefence(session,buildUpPhase,responsibilityPlan);
  const localDecision=linkRestDefence?resolveLinkTransitionChoice(session,buildUpPhase,linkRestDefence,responsibilityPlan):null;
  const decision=linkRestDefence?localDecision:resolveDefensiveTransitionChoice(session,buildUpPhase,cover);
  // A selected link-specific local plan owns this gate, not an additional
  // independent defensive scenario. Legacy contracts still work otherwise.
  const timedHandover=linkRestDefence?null:resolveTimedCoverHandover(session,buildUpPhase,responsibilityPlan);
  const dynamicRestDefence=linkRestDefence??resolveDynamicRestDefence(session,buildUpPhase,responsibilityPlan);
  const nonPress=Boolean(decision&&decision.choice!=="counterpress");
  // In an explicitly completed-if-unpressed outlet scenario, delay/fall does not use
  // the interception gate. Only the existing cover gate can stop the attack.
  const firstRoll=nonPress?null:firstPassRoll();
  if (!nonPress&&!finite(firstRoll)) return null;
  const passCompleted=nonPress||clamp(firstRoll,0,0.999999999)<firstPassProbability;
  const canContestDepth=(!nonPress||decision.coverAvailable)&&(!timedHandover||timedHandover.coverAvailable)&&(!dynamicRestDefence||dynamicRestDefence.coverAvailable);
  const coverValue=passCompleted&&canContestDepth?coverRoll():null;
  if(passCompleted&&canContestDepth&&!finite(coverValue))return null;
  const contained=passCompleted&&canContestDepth&&
    clamp(coverValue,0,0.999999999)<containProbability;
  const outcome = !passCompleted ? "regained"
    : contained ? "contained"
    : "counterattack";
  const regainAction=linkRestDefence&&localDecision?resolveLinkRegainAction(session,buildUpPhase,linkRestDefence,localDecision,outcome):null;
  const regainExchange=regainAction?resolveLinkRegainExchange(session,regainAction):null;
  const steps = nonPress ? [
    {side:"against",action:"Motstanderen vinner ballen i vår oppbygging",result:"completed"},
    {side:"for",action:decision.choice==="delay"?"Førsteforsvareren forsinker mens sikringen rekker tilbake":"Laget avstår fra umiddelbar gjenvinning og faller mot eget mål",result:"selected"},
    {side:"against",action:"Motstanderen bruker den tilgjengelige fremoverpasningen",result:"completed"},
    {side:"for",action:decision.coverAvailable?"Sikringen er tilgjengelig før neste handling":"Sikringen rekker ikke tilbake før neste handling",result:contained?"contained":"broken"},
    {side:"against",action:"Motstanderen angriper kontringsrommet",result:outcome==="counterattack"?"chance_window":"not_reached"}
  ] : [
    { side: "against", action: "Motstanderen vinner ballen i vår oppbygging", result: "completed" },
    { side: "against", action: "Første fremoverpasning forsøker å passere gjenvinningspresset",
      result: passCompleted ? "completed" : "intercepted" },
    { side: "for", action: "Nærmeste spiller presser mens støtte stenger neste pasningsvei",
      result: passCompleted ? "bypassed" : "regained" },
    { side: "for", action: dynamicRestDefence&&!dynamicRestDefence.coverAvailable
        ? "Offensive løp etterlater usikret rom: "+dynamicRestDefence.exposedAtOutlet.join(", ")
        : timedHandover&&!timedHandover.coverAvailable
        ? timedHandover.collective?.depthReady&&timedHandover.collective.screenReady&&timedHandover.collective.spacing&&!timedHandover.collective.spacing.compact
          ? "Avstanden eller dybderekkefølgen i sikringsparet åpner rom mellom spillerne"
          : timedHandover.collective?.depthReady&&!timedHandover.collective.screenReady
          ? "Midtbaneskjermen dekker ikke avtalt korridor før neste handling"
          : timedHandover.corridor&&timedHandover.inTime&&!timedHandover.corridor.correctCorridor
            ? "Avtalt sikringsspiller når feil korridor før neste handling"
            : "Avtalt sikringsspiller rekker ikke å overta før neste handling"
        : "Midtbanedekning og stoppere sikrer rommet bak ballen",
      result: !passCompleted ? "not_reached" : contained ? "contained" : "broken" },
    { side: "against", action: "Motstanderen angriper åpent kontringsrom",
      result: outcome === "counterattack" ? "chance_window" : "not_reached" }
  ];

  return {
    version: 6,
    situation: "turnover_to_defensive_transition",
    trigger: buildUpPhase.situation,
    outcome,
    status: outcome,
    // This REPLACES the turnover's preliminary risk: 0.04/0.08/0.12
    // must never be added on top of the terminal transition outcome.
    xgDeltaAgainst: outcome === "counterattack" ? 0.14
      : outcome === "contained" ? 0.02 : 0,
    xgDeltaFor: 0,
    probabilities: { firstForwardPass: nonPress?1:round3(firstPassProbability),
      defensiveContainment: canContestDepth?round3(containProbability):0 },
    cause: nonPress ? (decision.choice==="delay"?"Førsteforsvareren velger forsinkelse. ":"Laget velger å falle. ")+(contained?"Tilgjengelig sikring stanser kontringen.":"Motstanderen får et kontringsvindu før forsvaret stanser angrepet.") : outcome === "regained"
      ? "Første fremoverpasning stanses av kollektivt gjenvinningspress."
      : outcome === "contained"
        ? "Presset passeres, men midtbanedekning og restforsvar forsinker kontringen."
        : "Første pasning bryter gjenvinningspresset, og restforsvaret mister rommet bak.",
    steps,
    evidence: {
      ...(regainAction?{linkRegainAction:regainAction}:{}),
      ...(regainExchange?{linkRegainExchange:regainExchange}:{}),
      ...(decision?{defensiveTransitionChoice:{...decision,randomDraws:Number(!nonPress)+Number(passCompleted&&canContestDepth)}}:{}),
      ...(responsibilityPlan?{phaseResponsibility:responsibilityPlan}:{}),
      ...(dynamicRestDefence?{dynamicRestDefence:{...dynamicRestDefence,gateReached:passCompleted,coverDraws:Number(passCompleted&&canContestDepth)}}:{}),
      ...(timedHandover?{timedCoverHandover:{...timedHandover,gateReached:passCompleted,coverDraws:Number(passCompleted&&canContestDepth)}}:{}),
      transitionThreat: threat, pressScore: press,
      balanceScore: balance, restDefenseScore: restDefence,
      cover: cover.map((entry) => ({
        playerId: entry.playerId, roleId: entry.roleId,
        position: entry.position, matchScore: entry.matchScore
      }))
    }
  };
}
