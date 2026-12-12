import { resolvePhaseWideAttack, resolveActivePhaseResponsibilities } from "./football-matchday-phase-responsibilities.js";
import { resolveLocalPassWindow } from "./football-matchday-tactical-possession.js";
// Kampmotor v6: compact-low-block attacking chain, resolved BEFORE chance creation.
// Principles: FIFA switch of play / third-man combinations and England Football
// attacking width. The probabilities below are GAME-MODEL HEURISTICS, not
// probabilities inferred from historical player tracking.
const ROUTES = Object.freeze({
  wide_isolation: {
    plans: ["positional_overloads", "wide_fast_433", "overlap_channels"],
    groups: [["CB", "DM", "CM"], ["LW", "RW", "LM", "RM"], ["LB", "RB"]],
    metrics: ["widthScore", "buildUpScore"],
    actions: [
      "Første støttepasning trekker den kompakte blokken mot ballside",
      "Kantspilleren binder sin forsvarer ute",
      "Backen tilbyr overlapp og åpner pasningsvinkelen",
      "Vending og løp angriper rommet som oppstår på motsatt side"
    ],
    counterKey: "wideCover",
    success: "Breddeovertallet tvinger blokken til å forskyve seg og åpner et angrepsrom.",
    xg: 0.10
  },
  crossing: {
    plans: ["crossing_box_presence"],
    groups: [["LB", "RB"], ["LW", "RW", "LM", "RM"], ["ST"], ["CM", "DM"]],
    metrics: ["widthScore", "balanceScore"],
    actions: [
      "Back og kant skaper et overtall før innleggsområdet",
      "Kantspilleren frigjøres til innleggsrom",
      "Spissen angriper innleggssonen mens midtbanen følger etter",
      "Midtbanestøtten sikrer returrommet etter innlegget"
    ],
    counterKey: "boxCover",
    success: "Overtall ute og samtidige løp gir et reelt innleggs- og avslutningsvindu.",
    xg: 0.10
  },
  wall_pass: {
    plans: ["target_man_focus", "central_possession_4231"],
    groups: [["DM", "CM"], ["ST"], ["AM", "CM"]],
    metrics: ["buildUpScore", "depthScore"],
    actions: [
      "Midtbanen finner første støttepasning foran blokken",
      "Spissen møter og holder oppspillet",
      "Spissen legger av til rettvendt tredjemann",
      "Tredjemann angriper mellom eller rundt forsvarsleddene"
    ],
    counterKey: "centralCover",
    success: "Spissens avlegg frigjør tredjemann før den kompakte blokken rekker å reorganisere.",
    xg: 0.09
  },
  late_commitment: {
    plans: ["chase_the_equaliser", "all_out_attack"],
    groups: [["DM", "CM"], ["LW", "RW", "LM", "RM"], ["ST"], ["CB"]],
    metrics: ["widthScore", "depthScore"],
    actions: [
      "Midtbanen flytter laget høyere og søker støtte i bredden",
      "Kanten utfordrer utenfor den kompakte blokken",
      "Spissen og neste løper fyller boksen",
      "Stopper og midtbane må sikre returrommet mens angrepet avsluttes"
    ],
    counterKey: "boxCover",
    success: "Kollektivt slutttrykk finner et avslutningsvindu, med restforsvaret fortsatt utsatt.",
    xg: 0.12
  }
});
const finite = (value) => typeof value === "number" && Number.isFinite(value);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round3 = (n) => Math.round(n * 1000) / 1000;

function knownCompactBlock(opponent) {
  const traits = opponent?.styleTraits;
  const authored = opponent?.id === "low_block_opponent" ||
    opponent?.baseStyleId === "low_block_opponent";
  // A named low-block scenario is a deliberately-authored preset; arbitrary
  // opponents must have BOTH compactness and low line evidenced numerically.
  const compactness = finite(traits?.defensiveCompactness)
    ? traits.defensiveCompactness : authored ? 82 : null;
  const line = finite(traits?.highLine) ? traits.highLine : authored ? 35 : null;
  return finite(compactness) && finite(line) &&
    compactness >= 72 && line <= 55 ? { compactness, line } : null;
}

function roleChain(lineup, groups) {
  const used = new Set();
  const chosen = [];
  for (const group of groups) {
    const candidate = lineup.filter((p) => p?.playerId &&
      !used.has(p.playerId) && p.matchFitKnown === true &&
      finite(p.matchScore) && group.includes(p.position))
      .sort((a, b) => b.matchScore - a.matchScore)[0];
    if (!candidate) return null;
    used.add(candidate.playerId);
    chosen.push(candidate);
  }
  return chosen;
}

// Fotballboka V12: a local, authored duel, not tracking or measured player skill.
 // The defender's commitment and recovery are relative to the feint, and
 // the exit and subsequent release are distinct decisions.
function resolveCreativeDribbleDuel(cue,creator,receiver,period,planId){
  if(cue?.basis!=="authored_scenario"||cue.evidence!=="supported"||cue.version!==1||
    cue.period!==period||cue.planId!==planId||cue.creatorId!==creator.playerId||
    cue.receiverId!==receiver.playerId||!["straight","feint","brake_feint"].includes(cue.move)||
    !["left","right"].includes(cue.exitSide)||!["left","right"].includes(cue.fakeSide)||
    !["hold","commit"].includes(cue.defenderPolicy)||
    !["open","covered"].includes(cue.exitLane)||!["open","covered"].includes(cue.releaseLane)||
    ![cue.feintSeconds,cue.exitSeconds,cue.releaseSeconds,cue.reactionDelaySeconds,cue.recoverySeconds,cue.supportArrivalSeconds]
      .every(v=>finite(v)&&v>=0&&v<=20)||
    cue.feintSeconds>cue.exitSeconds||cue.exitSeconds>cue.releaseSeconds||
    (cue.move!=="straight"&&cue.fakeSide===cue.exitSide))return null;
  const commitAt=cue.feintSeconds+cue.reactionDelaySeconds;
  const recoverAt=commitAt+cue.recoverySeconds;
  const committed=cue.move!=="straight"&&cue.defenderPolicy==="commit"&&commitAt<=cue.exitSeconds;
  const displaced=committed&&cue.exitSeconds<recoverAt;
  const defenderResponse=displaced?"wrong_footed":committed?"recovered":cue.defenderPolicy==="hold"?"held_position":"not_committed";
  // Provisional game coefficients only. Braking takes time: it is useful
  // against a committed defender but a cost against a patient one.
  const dribbleAdjustment=(displaced?.12:0)-(cue.move==="brake_feint"?.04:cue.move==="feint"?.02:0);
  const supportReady=cue.supportArrivalSeconds<=cue.releaseSeconds;
  return {basis:"authored_dribble_duel_not_tracking",period,planId,move:cue.move,
    creatorId:creator.playerId,receiverId:receiver.playerId,exitSide:cue.exitSide,fakeSide:cue.fakeSide,
    feintSeconds:cue.feintSeconds,exitSeconds:cue.exitSeconds,releaseSeconds:cue.releaseSeconds,
    reactionDelaySeconds:cue.reactionDelaySeconds,recoverySeconds:cue.recoverySeconds,
    defenderPolicy:cue.defenderPolicy,defenderResponse,commitAt:committed?commitAt:null,
    recoverAt:committed?recoverAt:null,exitLane:cue.exitLane,releaseLane:cue.releaseLane,
    supportArrivalSeconds:cue.supportArrivalSeconds,supportReady,dribbleAdjustment:round3(dribbleAdjustment),
    exitAvailable:cue.exitLane==="open",releaseAvailable:cue.releaseLane==="open"&&supportReady};
}

// A documented dribbler with vision can choose a different way to break a
// compact block. The two gates share one draw and replace the normal route;
// the dribble alone does not create an extra shot or a guaranteed pass.
export function resolveSourcedCreativeBreakthrough(session, block, {rng=Math.random}={}) {
  if(session?.causalSourcedCreativeBreakthroughVersion!==1)return null;
  const planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  if(!["central_possession_4231","positional_overloads"].includes(planId))return null;
  if(!block||!finite(block.compactness)||!finite(block.line))return null;
  const lineup=Array.isArray(session.lineupSnapshot)?session.lineupSnapshot:[];
  const valid=p=>typeof p?.playerId==="string"&&p.playerId&&p.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100;
  if(lineup.length!==11||!lineup.every(valid)||new Set(lineup.map(p=>p.playerId)).size!==11)return null;
  const byFit=(a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId);
  const creator=lineup.filter(p=>["AM","ST"].includes(p.position)&&
    ["free_creator","classic_ten","false_nine","linking_striker"].includes(p.roleId)&&
    ["dribbling","vision"].every(skill=>p.sourcedCreativeSkills?.includes(skill))).sort(byFit)[0];
  if(!creator)return null;
  const receiver=lineup.filter(p=>p.playerId!==creator.playerId&&
    ["ST","LW","RW","AM","CM"].includes(p.position)).sort(byFit)[0];
  const {depthScore,restDefenseScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(!receiver||![depthScore,restDefenseScore].every(v=>finite(v)&&v>=0&&v<=100))return null;
  const cover=session.opponent?.tacticalBehaviour?.centralCover;
  const collectiveCover=cover==="collective";
  const period=Array.isArray(session.timeline)?session.timeline.length:0;
  const cue=session.opponent?.tacticalBehaviour?.creativeDribbleDuel;
  const duel=cue?.period===period?resolveCreativeDribbleDuel(cue,creator,receiver,period,planId):null;
  const dribble=duel&&!duel.exitAvailable?0:clamp(0.52+(creator.matchScore-65)*0.005-(block.compactness-72)*0.005-(collectiveCover?0.10:0)+(duel?.dribbleAdjustment??0),0.12,0.82);
  const release=duel&&!duel.releaseAvailable?0:clamp(0.50+(receiver.matchScore-65)*0.004+(depthScore-65)*0.003-(collectiveCover?0.08:0),0.12,0.82);
  const draw=rng();if(!finite(draw))return null;
  const roll=clamp(draw,0,0.999999999);
  const passed=roll<dribble,success=passed&&roll<dribble*release;
  const status=success?"breakthrough":passed?"release_contained":"dribble_contained";
  const cause=success?"Kreatøren passerer første forsvarer og finner en medspiller i det åpne rommet.":
    passed?"Kreatøren passerer første forsvarer, men neste pasningsrom stenges.":
    "Forsvaret avverger den individuelle utfordringen.";
  const actions=["Kreatøren mottar ballen foran blokken","Kreatøren utfordrer første forsvarer",
    "En medspiller søker rommet som åpnes","Kreatøren forsøker å spille medspilleren fri"];
  return {version:6,situation:"compact_block_vs_attack",planId,route:"sourced_creative_breakthrough",status,
    side:success?"for":null,probability:round3(dribble*release),cause,
    steps:actions.map((action,i)=>({action,result:i===0||success||(passed&&i===1)?"available":!passed&&i>1?"not_reached":"blocked"})),
    xgDeltaFor:success?0.09:0,xgDeltaAgainst:0,
    evidence:{basis:"sourced_player_traits_generic_game_hypothesis_not_observed",defensiveCompactness:block.compactness,
      highLine:block.line,cover:cover||"unknown",creatorId:creator.playerId,creatorName:creator.name||creator.playerId,
      ...(duel?{dribbleDuel:duel}:{}),
      receiverId:receiver.playerId,skills:["dribbling","vision"],dribbleProbability:round3(dribble),
      conditionalReleaseProbability:round3(release),support:[creator,receiver].map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
      eventCount:1,randomDraws:1}};
}

// Høgmo 2011: two central screening midfielders in an organised mid-block.
// Do not recast the opponent as a low block, or assume an observed opponent
// XI. Two linked gates replace the normal attack phase, with one draw.
export function resolveDoubleMidfieldScreen(session,{rng=Math.random}={}){
  if(session?.causalDoubleMidfieldScreenVersion!==1||
    session.opponent?.tacticalBehaviour?.defensivePattern!=="double_midfield_screen")return null;
  const id=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  const wide=["wide_fast_433","overlap_channels","crossing_box_presence","positional_overloads"].includes(id);
  const central=["central_possession_4231","target_man_focus"].includes(id);
  if(!wide&&!central)return null;
  const lineup=Array.isArray(session.lineupSnapshot)?session.lineupSnapshot:[];
  if(lineup.length<10||lineup.length>11||!lineup.every(p=>typeof p?.playerId==="string"&&p.playerId&&
    p.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100)||
    new Set(lineup.map(p=>p.playerId)).size!==lineup.length)return null;
  const {buildUpScore,depthScore,widthScore,balanceScore,restDefenseScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(![buildUpScore,depthScore,widthScore,balanceScore,restDefenseScore].every(v=>finite(v)&&v>=0&&v<=100))return null;
  const threat=session.opponent?.transitionThreat??session.opponent?.styleTraits?.transitionThreat;
  if(!finite(threat)||threat<0||threat>100)return null;
  const best=(positions,excluded=[])=>lineup.filter(p=>positions.includes(p.position)&&!excluded.includes(p.playerId))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId))[0];
  const pivot=best(["DM","CM"]),striker=best(["ST"]);
  if(!pivot||!striker)return null;
  let first,second,flank=null;
  if(wide){
    const lBack=best(["LB","LWB"]),rBack=best(["RB","RWB"]),lWing=best(["LW","LM"]),rWing=best(["RW","RM"]);
    const left=lBack&&lWing?[lBack,lWing]:null,right=rBack&&rWing?[rBack,rWing]:null;
    if(!left&&!right)return null;
    const score=ps=>ps.reduce((n,p)=>n+p.matchScore,0)/ps.length;
    const chosen=!right?left:!left?right:score(left)>=score(right)?left:right;
    flank=!left?"right":!right?"left":Math.abs(score(left)-score(right))>2?(chosen===left?"left":"right"):null;
    first=chosen;second=[striker,pivot];
  }else{
    const runner=best(["AM","CM","ST"],[pivot.playerId,striker.playerId]);
    if(!runner)return null;
    first=[pivot,striker];second=[runner];
  }
  const fit=ps=>ps.reduce((n,p)=>n+p.matchScore,0)/ps.length;
  // Wide play bypasses the central screen, but the final box gate still
  // depends on the receiver and support. Central play must beat both screens.
  const entry=clamp((wide?0.57:0.43)+(fit(first)-65)*0.005+
    ((wide?widthScore:buildUpScore)-65)*0.004,0.12,0.82);
  const finish=clamp((wide?0.48:0.39)+(fit(second)-65)*0.005+
    (depthScore-65)*0.004,0.12,0.82);
  const draw=rng();if(!finite(draw))return null;
  const roll=clamp(draw,0,0.999999999),entered=roll<entry,success=entered&&roll<entry*finish;
  const status=success?"breakthrough":entered?"second_screen_contained":"first_screen_contained";
  const counterRisk=success?0:restDefenseScore>=70?0:
    restDefenseScore>=55?(threat>=70?0.03:0):threat>=70?0.09:0.03;
  const actions=wide?["Støttespiller søker ballen utenfor den sentrale skjermen","Back og kant forsøker å komme rundt blokken",
    "Spissen og midtbanestøtten utfordrer forsvarernes avslutningsdekning"]:
    ["Midtbanen finner en støttepasning mot første skjermspiller","Spissen møter ballen og forsøker å passere første skjerm",
      "En separat tredjemann forsøker å passere den gjenværende sikringen"];
  return {version:6,situation:"compact_block_vs_attack",planId:id,
    route:wide?"double_screen_wide_bypass":"double_screen_central_combination",status,
    side:success?"for":counterRisk>0?"against":null,probability:round3(entry*finish),
    cause:success?(wide?"Bredden omgår den doble skjermen og åpner avslutningsrom.":"Støtte og tredjemannsbevegelse passerer begge sentrale sikringsledd."):
      entered?(wide?"Bredden kommer rundt skjermen, men forsvarerne kontrollerer avslutningsrommet.":"Første skjerm passeres, men den andre stenger tredjemannsløpet."):
      wide?"Kantkombinasjonen kommer ikke rundt blokken.":"Første skjerm stenger støttepasningen.",
    steps:actions.map((action,i)=>({action,result:i===0||success||(entered&&i===1)?"available":!entered&&i>1?"not_reached":"blocked"})),
    xgDeltaFor:success?0.09:0,xgDeltaAgainst:counterRisk,
    evidence:{basis:"sourced_double_screen_midblock_game_hypothesis_not_observed",
      defensivePattern:"double_midfield_screen",opponentPlayerId:null,targetFlank:flank,
      entryProbability:round3(entry),conditionalFinishProbability:round3(finish),
      firstSupport:first.map(p=>p.playerId),secondSupport:second.map(p=>p.playerId),
      restDefenseScore,transitionThreat:threat,
      support:[...first,...second].map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
      eventCount:1,randomDraws:1}};
}

// Fotballboka: a meeting run may draw a marker out of the third player's
// lane. A generic marking style does NOT prove that a defender followed,
// nor that the remaining cover disappeared. Require a scoped authored cue.
export function resolveDecoyThirdMan(session,routeName,planId){
  const shape=session?.opponent?.tacticalBehaviour;
  const cue=shape?.ownDecoyThirdMan;
  if(session?.causalPhaseResponsibilitiesVersion!==1||routeName!=="wall_pass"||
    shape?.centralCover!=="collective"||cue?.basis!=="authored_scenario"||
    cue.evidence!=="supported"||cue.planId!==planId||
    !Number.isInteger(cue.period)||cue.period<0||
    cue.period!==(Array.isArray(session.timeline)?session.timeline.length:0)||
    !["follows","holds"].includes(cue.markerResponse)||
    !["open","covered"].includes(cue.remainingLane)||
    (cue.markerResponse==="holds"&&cue.remainingLane==="open"))return null;
  const lineup=session.lineupSnapshot;
  if(!Array.isArray(lineup)||lineup.length!==11||
    lineup.some(p=>typeof p?.playerId!=="string"||!p.playerId)||
    new Set(lineup.map(p=>p.playerId)).size!==11)return null;
  const actor=(id,positions,roles)=>lineup.find(p=>p.playerId===id&&
    p.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100&&
    positions.includes(p.position)&&roles.includes(p.roleId));
  const passer=actor(cue.passerId,["DM","CM"],["balancing_six","holding_midfielder","deep_playmaker","regista","box_to_box","pressing_midfielder"]);
  // Stretch–meet: separate depth runner and receiving player.
  const stretch=cue.movement==="stretch_meet";
  const sweep=cue.movement==="sweep_space";
  if(cue.movement!=null&&!stretch&&!sweep)return null;
  const decoy=actor(cue.decoyId,["ST"],stretch?["channel_runner","advanced_forward"]:["linking_striker","false_nine"]);
  const runner=actor(cue.runnerId,["AM","CM"],["classic_ten","free_creator","box_to_box","pressing_midfielder"]);
  if(!passer||!decoy||!runner||new Set([passer.playerId,decoy.playerId,runner.playerId]).size!==3)return null;
  const duties=resolveActivePhaseResponsibilities(session)?.phases.in_possession;
  if(session.phaseResponsibilityPlan&&(!duties||duties.forward_outlet.playerId!==runner.playerId||
    [duties.depth_cover.playerId,duties.screen.playerId].includes(runner.playerId)))return null;
  let movement=null;
  if(stretch){
    const {stretchStartSeconds,meetStartSeconds,receiptSeconds,coverArrivalSeconds}=cue;
    if(![stretchStartSeconds,meetStartSeconds,receiptSeconds,coverArrivalSeconds].every(v=>finite(v)&&v>=0&&v<=20)||
      receiptSeconds===0)return null;
    const coordinated=stretchStartSeconds<=meetStartSeconds&&meetStartSeconds<receiptSeconds;
    const beforeCover=receiptSeconds<coverArrivalSeconds;
    movement={kind:"stretch_meet",stretchStartSeconds,meetStartSeconds,receiptSeconds,coverArrivalSeconds,coordinated,beforeCover};
  }
  if(sweep){
    // A vacated central pocket is not necessarily usable: the marker must
    // leave it, the replacement must arrive afterwards, and cover can return.
    const {vacatedZone,decoyDestination,exitSeconds,markerExitSeconds,entrySeconds,receiptSeconds,coverArrivalSeconds}=cue;
    if(vacatedZone!=="central_pocket"||!["left_halfspace","right_halfspace"].includes(decoyDestination)||
      ![exitSeconds,entrySeconds,receiptSeconds,coverArrivalSeconds].every(v=>finite(v)&&v>=0&&v<=20)||
      receiptSeconds===0||
      (cue.markerResponse==="follows"?(!finite(markerExitSeconds)||markerExitSeconds<exitSeconds||markerExitSeconds>20):markerExitSeconds!==null))return null;
    const cleared=cue.markerResponse==="follows"&&markerExitSeconds<coverArrivalSeconds&&cue.remainingLane==="open";
    const coordinated=cleared&&entrySeconds>=markerExitSeconds&&entrySeconds<=receiptSeconds;
    const beforeCover=receiptSeconds<coverArrivalSeconds;
    movement={kind:"sweep_space",vacatedZone,decoyDestination,exitSeconds,markerExitSeconds,entrySeconds,
      receiptSeconds,coverArrivalSeconds,cleared,coordinated,beforeCover};
  }
  const laneOpened=cue.markerResponse==="follows"&&cue.remainingLane==="open"&&(!movement||movement.coordinated&&movement.beforeCover);
  return {players:[passer,decoy,runner],evidence:{
    basis:"authored_marker_response_not_observed",period:cue.period,
    passerId:passer.playerId,decoyId:decoy.playerId,runnerId:runner.playerId,
    opponentMarkerId:null,markerResponse:cue.markerResponse,remainingLane:cue.remainingLane,
    ...(movement?{movement}:{}),laneOpened,coverPenalty:laneOpened?0:0.18,eventCount:1,extraRandomDraws:0}};
}

// Local numerical balance is an authored situation, not inferred from
// nominal formations. A late defender does not count at the pass deadline.
// Reuse the existing wide-cover penalty; surplus alone does not prove a lane.
export function resolveLocalWideOverload(session,planId,responsibility){
  const shape=session?.opponent?.tacticalBehaviour,cue=shape?.ownLocalWideOverload;
  if(responsibility?.status!=="available"||shape?.wideCover!=="collective"||
    cue?.basis!=="authored_scenario"||cue.evidence!=="supported"||cue.planId!==planId||
    cue.period!==(Array.isArray(session.timeline)?session.timeline.length:0)||
    cue.flank!==responsibility.flank||!finite(cue.deadlineSeconds)||
    cue.deadlineSeconds<=0||cue.deadlineSeconds>20||
    !["open","covered"].includes(cue.remainingLane))return null;
  const ids=cue.attackerIds,defenders=cue.defenders;
  if(!Array.isArray(ids)||![2,3].includes(ids.length)||new Set(ids).size!==ids.length||
    !ids.includes(responsibility.outletId)||!ids.includes(responsibility.overlapId)||
    !Array.isArray(defenders)||defenders.length<1||defenders.length>4)return null;
  const support=responsibility.players[0];
  if(ids.length===3&&(!["DM","CM"].includes(support.position)||!ids.includes(support.playerId)))return null;
  if(defenders.some(d=>typeof d?.scenarioId!=="string"||!d.scenarioId.trim()||
    !finite(d.arrivalSeconds)||d.arrivalSeconds<0||d.arrivalSeconds>20)||
    new Set(defenders.map(d=>d.scenarioId)).size!==defenders.length||
    !defenders.some(d=>d.arrivalSeconds===0))return null;
  const initial=defenders.filter(d=>d.arrivalSeconds===0).length;
  const ready=defenders.filter(d=>d.arrivalSeconds<=cue.deadlineSeconds);
  // Optional explicit attacker arrivals use the SAME deadline as defenders.
  // The legacy scenario assumed every listed attacker was ready by deadline.
  let arrivalEvidence=null;
  let readyIds=ids.slice();
  let balanceRestored=ids.length>initial&&ids.length-ready.length<=0;
  if(session.causalLocalSpaceVersion===1&&cue.attackerArrivals!=null){
    const arrivals=cue.attackerArrivals;
    if(!Array.isArray(arrivals)||arrivals.length!==ids.length||
      new Set(arrivals.map(a=>a?.playerId)).size!==ids.length||
      arrivals.some(a=>!ids.includes(a?.playerId)||!finite(a.arrivalSeconds)||a.arrivalSeconds<0||a.arrivalSeconds>20))return null;
    readyIds=arrivals.filter(a=>a.arrivalSeconds<=cue.deadlineSeconds).map(a=>a.playerId);
    const times=[0,...arrivals.map(a=>a.arrivalSeconds),...defenders.map(d=>d.arrivalSeconds)]
      .filter(t=>t<=cue.deadlineSeconds);
    const earlierOverload=times.some(t=>arrivals.filter(a=>a.arrivalSeconds<=t).length>defenders.filter(d=>d.arrivalSeconds<=t).length);
    balanceRestored=earlierOverload&&readyIds.length<=ready.length;
    arrivalEvidence={attackerArrivals:arrivals.map(a=>({playerId:a.playerId,arrivalSeconds:a.arrivalSeconds})),
      readyAttackerIds:readyIds,lateAttackerIds:ids.filter(id=>!readyIds.includes(id)),
      corePairReady:readyIds.includes(responsibility.outletId)&&readyIds.includes(responsibility.overlapId)};
  }
  let passWindow=null;
  if(session.causalLocalPassVersion===1&&cue.passWindow!=null){
    if(!arrivalEvidence)return null;
    passWindow=resolveLocalPassWindow(cue.passWindow,arrivalEvidence.attackerArrivals,responsibility,cue.deadlineSeconds);
    if(!passWindow)return null;
  }
  const difference=readyIds.length-ready.length;
  const numericalState=difference>0?"overload":difference===0?"balanced":"underload";
  // A free player may relieve half the EXISTING collective-cover penalty
  // only with an explicitly open lane. No additional xG or second draw.
  const coverPenalty=difference>0&&cue.remainingLane==="open"&&(!arrivalEvidence||arrivalEvidence.corePairReady)&&(!passWindow||passWindow.progressive)?0.09:0.18;
  return {basis:"authored_local_numbers_and_arrivals_not_tracking",period:cue.period,flank:cue.flank,
    attackerIds:ids.slice(),defenders:defenders.map(d=>({scenarioId:d.scenarioId,arrivalSeconds:d.arrivalSeconds})),
    deadlineSeconds:cue.deadlineSeconds,attackers:readyIds.length,initialDefenders:initial,
    ...(arrivalEvidence?{plannedAttackers:ids.length,...arrivalEvidence}:{}),
    ...(passWindow?{passWindow}:{}),
    readyDefenders:ready.length,lateDefenders:defenders.length-ready.length,
    numericalState,balanceRestored,
    remainingLane:cue.remainingLane,coverPenalty,eventCount:1,extraRandomDraws:0};
}

// Period-level response to a simulated central attack being stopped.
// Select a coherent width unit; do not infer tracking, free space or possession.
export function resolveWidthRestoration(session,routeName,planId,responsibility){
  if(session?.causalWidthRestorationVersion!==1||routeName!=="wide_isolation"||
    session.opponent?.tacticalBehaviour?.ownLocalWideOverload!=null)return null;
  const timeline=session.timeline,last=Array.isArray(timeline)?timeline.at(-1):null;
  const prior=last?.tacticalPhase;
  if(!last||last.segment!==timeline.length-1||prior?.situation!=="compact_block_vs_attack"||
    prior.route!=="wall_pass"||prior.status!=="repelled"||prior.side!==null||
    !["target_man_focus","central_possession_4231"].includes(prior.planId)||
    prior.planId===planId||prior.evidence?.cover!=="collective"||
    prior.evidence?.counterKey!=="centralCover"||
    !Array.isArray(prior.steps)||prior.steps.length!==4||!prior.steps.some(s=>s.result==="blocked"))return null;
  const previous=prior.evidence.support;
  if(!Array.isArray(previous)||previous.length!==3||
    previous.some((p,i)=>typeof p?.playerId!=="string"||!p.playerId||
      !ROUTES.wall_pass.groups[i].includes(p.position)||!finite(p.matchScore)||p.matchScore<0||p.matchScore>100)||
    new Set(previous.map(p=>p.playerId)).size!==3)return null;
  const lineup=session.lineupSnapshot;
  if(!Array.isArray(lineup)||lineup.length!==11||lineup.some(p=>typeof p?.playerId!=="string"||!p.playerId)||
    new Set(lineup.map(p=>p.playerId)).size!==11)return null;
  // Explicit phase duties take precedence. Never override an invalid or
  // incompatible assignment, or spend its reserved depth/screen players.
  if(session.phaseResponsibilityPlan&&responsibility?.status!=="available")return null;
  const group=positions=>lineup.filter(p=>p.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100&&
    typeof p.roleId==="string"&&p.roleId&&positions.includes(p.position))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId));
  let chosen;
  if(responsibility?.status==="available"){
    chosen={flank:responsibility.flank,players:responsibility.players};
  }else{
    const pivot=group(["DM","CM"])[0];
    if(!pivot)return null;
    const candidates=[["left",["LW","LM"],"LB"],["right",["RW","RM"],"RB"]].map(([flank,positions,backPosition])=>{
      const wing=group(positions)[0],back=group([backPosition])[0];
      return wing&&back?{flank,players:[pivot,wing,back]}:null;
    }).filter(Boolean);
    const score=c=>c.players.reduce((sum,p)=>sum+p.matchScore,0);
    candidates.sort((a,b)=>score(b)-score(a)||Math.min(...b.players.map(p=>p.matchScore))-Math.min(...a.players.map(p=>p.matchScore))||a.flank.localeCompare(b.flank));
    chosen=candidates[0];
  }
  if(!chosen)return null;
  return {players:chosen.players,evidence:{basis:"simulated_period_response_not_tracking",sourceSegment:last.segment,
    sourcePlanId:prior.planId,sourceRoute:prior.route,sourceStatus:prior.status,
    planId,flank:chosen.flank,pivotId:chosen.players[0].playerId,
    outletId:chosen.players[1].playerId,overlapId:chosen.players[2].playerId,
    selection:responsibility?.status==="available"?"manager_phase_duties":"compatible_same_flank_fit",
    physicalSpaceKnown:false,extraRandomDraws:0}};
}
// Select an inside alternative after a verified blocked same-flank attack.
 // This is a planned target corridor, not a measured player or defender position.
export function resolveHalfspaceResponse(session,routeName,planId){
  if(session?.causalHalfspaceResponseVersion!==1||routeName!=="wall_pass"||
    session.opponent?.tacticalBehaviour?.ownDecoyThirdMan!=null)return null;
  const timeline=session.timeline,last=Array.isArray(timeline)?timeline.at(-1):null,prior=last?.tacticalPhase;
  if(!last||last.segment!==timeline.length-1||prior?.situation!=="compact_block_vs_attack"||
    prior.route!=="wide_isolation"||prior.status!=="repelled"||prior.side!==null||
    !ROUTES.wide_isolation.plans.includes(prior.planId)||prior.planId===planId||
    prior.evidence?.cover!=="collective"||prior.evidence?.counterKey!=="wideCover"||
    !Array.isArray(prior.steps)||prior.steps.length!==4||!prior.steps.some(s=>s.result==="blocked"))return null;
  const support=prior.evidence.support;
  if(!Array.isArray(support)||support.length!==3||support.some((p,i)=>typeof p?.playerId!=="string"||!p.playerId||
    !ROUTES.wide_isolation.groups[i].includes(p.position)||!finite(p.matchScore)||p.matchScore<0||p.matchScore>100)||
    new Set(support.map(p=>p.playerId)).size!==3)return null;
  const flank=["LW","LM"].includes(support[1].position)?"left":"right";
  if(support[2].position!==(flank==="left"?"LB":"RB"))return null;
  const lineup=session.lineupSnapshot;
  if(!Array.isArray(lineup)||lineup.length!==11||lineup.some(p=>typeof p?.playerId!=="string"||!p.playerId)||
    new Set(lineup.map(p=>p.playerId)).size!==11)return null;
  const duties=resolveActivePhaseResponsibilities(session)?.phases.in_possession;
  if(session.phaseResponsibilityPlan&&!duties)return null;
  const held=new Set(duties?[duties.depth_cover.playerId,duties.screen.playerId]:[]);
  const eligible=lineup.filter(p=>!held.has(p.playerId)&&p.matchFitKnown===true&&finite(p.matchScore)&&
    p.matchScore>=0&&p.matchScore<=100&&typeof p.roleId==="string"&&p.roleId);
  const group=(positions,roles)=>eligible.filter(p=>positions.includes(p.position)&&roles.includes(p.roleId))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId));
  const runners=group(["AM","CM"],["classic_ten","free_creator","box_to_box","pressing_midfielder"])
    .filter(p=>!duties||p.playerId===duties.forward_outlet.playerId);
  const strikers=group(["ST"],["linking_striker","false_nine","target_man"]);
  const passers=group(["DM","CM"],["balancing_six","holding_midfielder","deep_playmaker","regista","box_to_box","pressing_midfielder"]);
  let players=null;
  for(const runner of runners){
    const passer=passers.find(p=>p.playerId!==runner.playerId),striker=strikers[0];
    if(passer&&striker){players=[passer,striker,runner];break;}
  }
  if(!players)return null;
  return {players,evidence:{basis:"simulated_period_response_not_tracking",sourceSegment:last.segment,sourcePlanId:prior.planId,
    planId,sourceFlank:flank,targetCorridor:flank+"_halfspace",passerId:players[0].playerId,
    supportId:players[1].playerId,runnerId:players[2].playerId,depthId:duties?.depth_cover.playerId??null,
    screenId:duties?.screen.playerId??null,physicalSpaceKnown:false,extraRandomDraws:0}};
}
export function resolveCompactBlockAttack(session, { rng = Math.random } = {}) {
  if (!session || session.causalCompactBlockVersion !== 1) return null;
  const id = session.activePlanSnapshot?.id ||
    session.tacticSnapshot?.id || session.selectedTacticId;
  // Reactive pressure is only a score-driven v6 advantage while trailing.
  // Momentum is not a substitute for being a goal behind; missing scores
  // also cannot establish that the team is chasing an equaliser.
  if (id === "chase_the_equaliser" || id === "all_out_attack") {
    if (!finite(session.score?.for) || !finite(session.score?.against) ||
        session.score.for >= session.score.against) return null;
  }
  const doubleScreen = resolveDoubleMidfieldScreen(session, { rng });
  if (doubleScreen) return doubleScreen;
  const routeEntry = Object.entries(ROUTES).find(([, value]) => value.plans.includes(id));
  const block = knownCompactBlock(session.opponent);
  if (!routeEntry || !block) return null;
  const creative = resolveSourcedCreativeBreakthrough(session, block, { rng });
  if (creative) return creative;
  const [routeName, route] = routeEntry;
  const profile = session.teamFitSnapshot?.tacticalProfile;
  const values = route.metrics.map((name) => profile?.[name]);
  const restDefense = profile?.restDefenseScore;
  const threat = session.opponent?.transitionThreat ??
    session.opponent?.styleTraits?.transitionThreat;
  const responsibility=routeName==="wide_isolation"?resolvePhaseWideAttack(session,route.groups):null;
  // No phase-specific overlap can be claimed if the same-side back is
  // reserved or absent. Leave this specialised route unresolved.
  if(responsibility?.status==="unavailable")return null;
  const decoy=resolveDecoyThirdMan(session,routeName,id);
  const overload=resolveLocalWideOverload(session,id,responsibility);
  const restoration=resolveWidthRestoration(session,routeName,id,responsibility);
  const halfspace=resolveHalfspaceResponse(session,routeName,id);
  const players = decoy?.players || halfspace?.players || restoration?.players || responsibility?.players || roleChain(Array.isArray(session.lineupSnapshot)
    ? session.lineupSnapshot : [], route.groups);
  if (!values.every(finite) || !finite(restDefense) || !finite(threat) || !players) return null;

  const cover = session.opponent?.tacticalBehaviour?.[route.counterKey];
  const collectiveCover = cover === "collective";
  // "unknown" is neutral, never interpreted as absent opposition coverage.
  const averageFit = players.reduce((sum, p) => sum + p.matchScore, 0) / players.length;
  const minimumFit = Math.min(...players.map((p) => p.matchScore));
  const probability = clamp(
    0.52 + (averageFit - 65) * 0.004 +
      (Math.min(...values) - 65) * 0.003 +
      (minimumFit - 60) * 0.001 -
      (block.compactness - 72) * 0.005 -
      (decoy?decoy.evidence.coverPenalty:overload?overload.coverPenalty:collectiveCover ? 0.18 : 0),
    0.12, 0.82
  );
  const roll = Number(rng());
  if (!finite(roll)) return null;
  const success = clamp(roll, 0, 0.999999999) < probability;
  // Failed attacks do not automatically become shots against: the extra
  // transition-risk window requires the OPPONENT'S transition threat to be
  // known and depends on OUR documented rest defence.
  const counterRisk = success ? 0 :
    restDefense >= 70 ? 0 :
      restDefense >= 55 ? (threat >= 70 ? 0.03 : 0) :
        threat >= 70 ? 0.09 : 0.03;
  const side = success ? "for" : counterRisk > 0 ? "against" : null;
  const failureIndex = collectiveCover && !decoy?.evidence.laneOpened ? 2 : 3;
  const stretch=decoy?.evidence.movement?.kind==="stretch_meet";
  const sweep=decoy?.evidence.movement?.kind==="sweep_space";
  const actions=sweep?["Spissen forsøker å forlate det sentrale mellomrommet mot en halvkorridor",
    "Markørens respons og gjenværende dekning avgjør om rommet frigjøres",
    "En annen spiller forsøker å ankomme etter at rommet er frigjort",
    "Midtbanen forsøker å spille inn før ny dekning kommer"]:stretch?["Spissen forsøker å strekke forsvarsleddet med et dybdeløp",
    "En annen spiller møter i mellomrommet",
    decoy.evidence.laneOpened?"Scenarioets tidsvindu og gjenværende dekning tillater mottak":"Timing eller gjenværende dekning begrenser mottaket",
    "Midtbanen forsøker å finne den møtende spilleren"]:decoy?["Midtbanen forsøker oppspill på møtende spiss",
    "Spissen møter for å trekke markøren ut av rommet",
    decoy.evidence.laneOpened?"Markøren følger i scenarioet; tredjemannsrommet åpnes":"Scenarioets gjenværende dekning beskytter tredjemannsrommet",
    "Tredjemann forsøker å utnytte pasningsvinduet"]:restoration?[
    "Et tidligere sentralt angrep ble avverget; breddeplanen velger en ny angrepskjede",
    "Kantspilleren tilbyr bredde på valgt side",
    "Backen på samme side tilbyr støtte",
    "Laget forsøker å bryte blokken via bredden"]:halfspace?[
    "Et tidligere kantangrep ble avverget; den sentrale planen velger en innvendig angrepskjede",
    "Midtbanen forsøker å finne spissen som støttepunkt",
    "En kompatibel midtbanespiller søker halvkorridoren innenfor den tidligere angrepssiden",
    "Laget forsøker å kombinere gjennom korridoren"]:route.actions;
  return {
    version: 6,
    situation: "compact_block_vs_attack",
    planId: id,
    route: routeName,
    status: success ? "breakthrough" : "repelled",
    side,
    probability: round3(probability),
    cause: overload ? (overload.passWindow?({"to_feet":"Scenarioet tilbyr pasning på fot. ","into_space":"Scenarioet samordner pasning og løp i rom. ","support_preferred":"Støttepasning er foretrukket; ingen ekstra gjennombruddsfordel. ","no_coordinated_pass":"Ingen samordnet fremoverpasning i scenarioet. "}[overload.passWindow.choice]):"")+(overload.balanceRestored?"Forsvaret gjenoppretter lokal tallbalanse i scenarioet. ":overload.numericalState==="overload"?"Angrepet har lokalt overtall i scenarioet. ":"Forsvaret har minst like mange spillere lokalt. ")+(success?"Angrepet lykkes.":"Angrepet stoppes.") : sweep?(decoy.evidence.laneOpened?(success?"Spissen trekker markøren bort i scenarioet; en annen spiller utnytter det frigjorte rommet.":"Rommet frigjøres, men pasningskjeden lykkes ikke."):(success?"Angrepet lykkes til tross for begrenset rom eller timing.":"Rommet frigjøres ikke tidsnok, eller ny dekning hindrer mottaket.")):stretch?(decoy.evidence.laneOpened?(success?"Dybdeløpet strekker forsvarsleddet i scenarioet; møtende spiller utnytter mellomrommet.":"Mellomrommet åpnes, men pasningskjeden lykkes ikke."):(success?"Angrepet lykkes til tross for begrenset mellomrom.":"Timing eller dekning avverger mottaket i mellomrommet.")):decoy? (success? (decoy.evidence.laneOpened?"Møtende spiss trekker markøren ut i scenarioet; tredjemann utnytter åpningen.":"Tredjemann lykkes til tross for gjenværende dekning."):
      decoy.evidence.laneOpened?"Rommet åpnes i scenarioet, men angrepskjeden lykkes ikke.":"Gjenværende dekning avverger tredjemannsangrepet.") : restoration?(success?"Den valgte breddekombinasjonen bryter blokken etter forrige sentrale angrep.":"Breddekombinasjonen forsøkes etter det avvergede sentrale angrepet, men stoppes.") : halfspace?(success?"Den valgte halvkorridorkombinasjonen bryter blokken etter det avvergede kantangrepet.":"Halvkorridorkombinasjonen forsøkes etter det avvergede kantangrepet, men stoppes.") : success ? route.success :
      collectiveCover
        ? "Kollektiv dekning stenger neste løp eller mottaker i angrepskjeden."
        : "Angrepskjeden mister fremdrift mot en kompakt og lav blokk.",
    steps: actions.map((action, i) => ({
      action, result: success || i < failureIndex ? "available" : "blocked"
    })),
    xgDeltaFor: success ? route.xg : 0,
    xgDeltaAgainst: counterRisk,
    evidence: {
      ...(responsibility?{phaseResponsibility:responsibility}:{}),
      ...(decoy?{decoyThirdMan:decoy.evidence}:{}),
      ...(overload?{localWideOverload:overload}:{}),
      ...(restoration?{widthRestoration:restoration.evidence}:{}),
      ...(halfspace?{halfspaceResponse:halfspace.evidence}:{}),
      defensiveCompactness: block.compactness, highLine: block.line,
      transitionThreat: threat, restDefenseScore: restDefense,
      cover: cover || "unknown", counterKey: route.counterKey,
      support: players.map((p) => ({
        playerId: p.playerId, position: p.position,
        roleId: p.roleId, matchScore: p.matchScore
      })),
      metricNames: route.metrics.slice(), metricValues: values
    }
  };
}

// Attach only to a chance produced by the already-adjusted xG ledger.
// A repelled attack without a counter-risk window must not label an unrelated
// opponent shot as a transition.
export function annotateCompactBlockChances(chances, phase) {
  if (!Array.isArray(chances) || !phase || !phase.side) return chances;
  const index = chances.findIndex((chance) => chance.side === phase.side);
  if (index < 0) return chances;
  const counter = phase.side === "against";
  return chances.map((chance, i) => i !== index ? chance : {
    ...chance,
    tacticalMoment: {
      kind: phase.route === "sourced_creative_breakthrough" ? "sourced_creative_breakthrough" : counter ? "counter_window" : "block_break",
      label: phase.route === "sourced_creative_breakthrough" ? "Individuelt gjennombrudd" : counter ? "Kontringsrom etter brutt angrep" : phase.route.startsWith("double_screen_") ? "Dobbel midtbaneskjerm brutt" : "Lav blokk brutt",
      ...(phase.route === "sourced_creative_breakthrough" ? { creatorId: phase.evidence.creatorId, creatorName: phase.evidence.creatorName } : {}),
      description: phase.cause,
      planId: phase.planId, planTitle: phase.route.startsWith("double_screen_") ? "Angrep mot dobbel midtbaneskjerm" : "Angrep mot kompakt lav blokk",
      status: counter ? "countered" : "advantage", side: phase.side,
      keyAction: phase.steps.find((step) => step.result === "blocked")?.action ||
        phase.steps[phase.steps.length - 1]?.action,
      cause: phase.cause, steps: phase.steps,
      observed: false, basis: "simulated_before_chances_v6",
      xgDelta: counter ? phase.xgDeltaAgainst : phase.xgDeltaFor
    }
  });
}
