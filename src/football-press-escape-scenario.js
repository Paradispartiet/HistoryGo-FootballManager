import { advanceMatchClock, applyMatchPlanChange } from "./football-matchday-engine.js";

const planIds = ["patient_build_up", "direct_second_balls", "wide_fast_433"];
const lineup = [
  ["gk","GK","line_keeper"], ["cb","CB","ball_playing_centre_back"],
  ["cb2","CB","duel_centre_back"], ["lb","LB","support_fullback"], ["rb","RB","support_fullback"],
  ["dm","DM","balancing_six"], ["cm","CM","box_to_box"], ["am","AM","classic_ten"],
  ["lw","LW","wide_dribbler"], ["rw","RW","inverted_winger"], ["st","ST","linking_striker"]
].map(([playerId,position,roleId]) => ({playerId,position,roleId,matchFitKnown:true,matchScore:playerId === "cm" ? 100 : 74}));

const targets = [
  {choice:"central_layoff",receiverId:"cm",x:33,y:55},
  {choice:"wide_layoff",receiverId:"lw",x:8,y:55}
];
const reaction = {
  basis:"authored_scenario", evidence:"supported", planId:planIds[0], carrierId:"st",
  orientation:"forward", pressure:"light", releaseSeconds:3,
  movements:targets.map(({choice,receiverId}) =>
    ({choice,receiverId,startSeconds:0,readySeconds:2,flightSeconds:1,deadlineSeconds:8})),
  coverUnits:[
    {unitId:"cover-a",initialLane:"central",policy:"follow",triggerChoice:"wide_layoff",reactionSeconds:1,travelSeconds:1},
    {unitId:"cover-b",initialLane:"depth",policy:"handoff",replacesUnitId:"cover-a",reactionSeconds:0,travelSeconds:5}
  ],
  formationGeometry:{
    basis:"authored_screening_bands", evidence:"supported", coordinateFrame:"own_goal_y0_left_x0",
    pitchWidth:66, pitchLength:105, shiftEndSeconds:2, carrier:{x:33,y:35}, targets,
    lines:[
      {id:"midfield",halfDepth:1,start:{left:18,right:48,y:45},end:{left:2,right:25,y:45}},
      {id:"defence",halfDepth:1,start:{left:15,right:51,y:65},end:{left:2,right:28,y:65}}
    ]
  },
  adaptationPolicy:{
    basis:"authored_adaptation_policy", evidence:"supported", maxShiftMeters:10, maxGapReductionMeters:4
  },
  collectiveAttackShapePolicy:{
    basis:"authored_wide_and_half_space", evidence:"supported",
    winger:{receiverId:"lw",target:{x:3,y:54}},
    midfielder:{receiverId:"cm",origin:{x:33,y:35},target:{x:22,y:40},speedMetersPerSecond:5}
  }
};

export function renderPressEscapeScenario(profiles, tactics) {
  const profile = profiles?.brann;
  const [buildUp, direct, wide] = planIds.map(id => tactics?.find(plan => plan.id === id));
  if (!profile || !buildUp || !direct || !wide) return null;

  const card = document.createElement("article");
  card.className = "scenario-card";
  card.innerHTML = `
    <h3>Spill deg ut av høyt press</h3>
    <p>En øvelse med et testlag mot et pressmønster inspirert av Brann. Spill tre perioder og se hvorfor laget endrer angrepet.</p>
    <button class="scenario-action" type="button" data-start="width">Finn indreløperen</button>
    <button class="scenario-action" type="button" data-start="switch">Bytt kampplan</button>
    <p data-plan hidden></p>
    <ol aria-live="polite"></ol>
    <button class="scenario-action" type="button" data-next hidden>Spill neste periode</button>
    <button class="scenario-action" type="button" data-manual hidden>Velg raskt kantspill selv</button>
  `;
  const next = card.querySelector("[data-next]");
  const manual = card.querySelector("[data-manual]");
  const plan = card.querySelector("[data-plan]");
  const log = card.querySelector("ol");
  let session;
  let blocked;

  function showPlan() {
    plan.hidden = false;
    plan.textContent = `Kampplan: ${session.activePlanSnapshot.name}`;
  }

  function start(variant) {
    blocked = variant === "switch";
    session = {
      id:blocked ? "pressure-lesson-switch-3" : "pressure-lesson-width-5",
      selectedTacticId:buildUp.id, tacticSnapshot:buildUp, activePlanSnapshot:buildUp,
      opponent:{...profile,id:profile.clubId,name:"Brann",strength:74},
      lineupSnapshot:lineup,
      teamFitSnapshot:{historicalScore:65,tacticalProfile:{
        buildUpScore:75,balanceScore:73,widthScore:71,depthScore:72,restDefenseScore:68,pressScore:65
      }},
      strengthSnapshot:{finalStrength:72},
      events:[{},{}], timeline:[], planChanges:[], minuteLog:[], score:{for:0,against:0},
      causalMeetingForwardDecisionVersion:1, causalAutonomousSpaceChoiceVersion:1,
      causalOpponentReactionWindowsVersion:1, causalCollectiveOpponentCoverVersion:1,
      causalOpponentFormationGeometryVersion:1, causalOpponentTacticalMemoryVersion:1,
      causalCollectiveAttackShapeVersion:1,
      ...(blocked ? {autonomousPlanScenario:{basis:"authored_press_escape_plan",nextPlan:direct}} : {})
    };
    log.replaceChildren();
    next.hidden = false;
    manual.hidden = !blocked;
    showPlan();
  }

  function report(message) {
    const item = document.createElement("li");
    item.textContent = message;
    log.append(item);
  }

  next.addEventListener("click", () => {
    const period = session.timeline.length;
    const opponent = {...session.opponent,tacticalBehaviour:{...session.opponent.tacticalBehaviour,
      ownOpponentReaction:{...reaction,period,staticCoveredLanes:blocked ? ["central"] : []}}};
    const beforeChanges = session.planChanges.length;
    session = advanceMatchClock({...session,opponent});
    const phase = session.timeline.at(-1)?.tacticalPhase;
    const trigger = session.planChanges[beforeChanges]?.trigger;
    if (trigger) report(trigger.explanation);
    report(phase?.cause ?? "Perioden er spilt med den valgte kampplanen.");
    showPlan();
    if (session.timeline.length === 3) {
      next.hidden = true;
      manual.hidden = true;
      card.querySelector(`[data-start="${blocked ? "switch" : "width"}"]`).focus();
    }
  });
  manual.addEventListener("click", () => {
    session = applyMatchPlanChange(session,wide);
    report("Du valgte raskt kantspill. Laget følger kampplanen du satte.");
    showPlan();
    manual.hidden = true;
    next.focus();
  });
  for (const button of card.querySelectorAll("[data-start]")) {
    button.style.minHeight = "44px";
    button.addEventListener("click", () => {
      start(button.dataset.start);
      next.focus();
    });
  }
  next.style.minHeight = "44px";
  manual.style.minHeight = "44px";
  return card;
}
