import { LEAGUE_RESTART_BASIS } from "../football-matchday-league-set-pieces.js";

// Presentation only: the engine may already have calculated unseen minutes.
export function visibleMatchLog(session) {
  const log = Array.isArray(session?.minuteLog) ? session.minuteLog : [];
  if (session?.outcome || session?.phase === "resolved") return log;
  const minute = Number(session?.liveMinute);
  return Number.isFinite(minute) && minute > 0
    ? log.filter((entry) => Number(entry.minute) <= minute) : [];
}

export function visibleMatchScore(session) {
  const last = [...visibleMatchLog(session)].reverse().find((entry) => entry.scoreAfter);
  if (last) return { ...last.scoreAfter };
  if (session?.outcome || session?.phase === "resolved") {
    return { ...(session.score || { for: 0, against: 0 }) };
  }
  return { for: 0, against: 0 };
}

const clean = (value) => typeof value === "string" ? value.trim() : "";

export function readShotTacticalMoment(entry) {
  const moment = entry?.tacticalMoment;
  // Earlier draft saves could tag unrelated shots with a league restart.
  // Keep that restart in its recorded period; never let it imply an assist.
  return !moment || moment.basis === LEAGUE_RESTART_BASIS ||
    (moment.side && moment.side !== entry.side) ? null : moment;
}

// Only actual, visible shots; stable log order breaks ties in the same minute.
export function createMatchPitchHighlights(session) {
  return visibleMatchLog(session).filter((entry) =>
    Number.isInteger(entry?.minute) && entry.minute >= 0 &&
    ["goal", "chance"].includes(entry.type) &&
    ["for", "against"].includes(entry.side)
  ).sort((a, b) => a.minute - b.minute).map((entry) => {
    const goal = entry.type === "goal";
    const own = entry.side === "for";
    const moment = readShotTacticalMoment(entry);
    const assist = goal && own ? clean(entry.assist) : "";
    const label = goal ? (own ? "Mål for oss" : "Mål imot") : (own ? "Sjanse for oss" : "Sjanse imot");
    return {
      minute: entry.minute, type: entry.type, side: entry.side, label,
      detail: (goal && own && clean(entry.scorer)) || (goal ? "" : clean(entry.detail)),
      xg: Number.isFinite(entry.quality) && entry.quality >= 0 && entry.quality <= 1 ? entry.quality : null,
      score: Number.isInteger(entry.scoreAfter?.for) && Number.isInteger(entry.scoreAfter?.against)
        ? `${entry.scoreAfter.for}–${entry.scoreAfter.against}` : "",
      ...(assist ? { assist } : {}),
      tacticalLabel: clean(moment?.label),
      tacticalCause: clean(moment?.cause) || clean(moment?.description),
      tacticalSteps: Array.isArray(moment?.steps) ? moment.steps
        .filter((step) => clean(step?.action) && step.result !== "not_reached")
        .map((step) => ({
          action: clean(step.action), stopped: [step.result, step.outcome].some(
            (value) => ["blocked", "failed", "countered"].includes(value))
        })) : []
    };
  });
}

export function createMatchPitchHighlight(session) {
  return createMatchPitchHighlights(session).at(-1) || null;
}

const shotXg = new Intl.NumberFormat("nb-NO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const PERIOD_TACTICS = new Map([
  ["high_press_vs_build_up", "Oppbygging mot høyt press"],
  ["compact_block_vs_attack", "Angrep mot lav blokk"],
  ["our_press_vs_opponent_build_up", "Eget press mot oppbygging"],
  ["own_corner", "Egen corner"],
  ["own_free_kick", "Eget frispark"],
  ["opponent_set_piece", "Dødball imot"],
  ["opponent_switch_cross", "Spillvending og innlegg imot"],
  ["opponent_direct_second_ball", "Direkte spill og andreball imot"],
  ["opponent_wingback_pin", "Vingbackbredde og mellomrom imot"]
]);

// A resolved period can contain important defending even without an attached
// shot. Read the engine's cause; never infer shot or exact minute from a period.
export function createPlayedTacticalPeriods(session) {
  const resolved = Boolean(session?.outcome || session?.phase === "resolved");
  const displayed = Number(session?.liveMinute) || 0;
  return (Array.isArray(session?.timeline) ? session.timeline : []).flatMap((period) => {
    const { range, tacticalPhase, leagueSetPiece } = period || {};
    if (!Number.isInteger(range?.from) || !Number.isInteger(range?.to) ||
      range.from > range.to || (!resolved && range.to > displayed)) return [];
    return [tacticalPhase, leagueSetPiece].flatMap((phase, index) => {
      if (!phase) return [];
      const transition = clean(phase.transition?.cause);
      const cause = transition || clean(phase.cause);
      const label = transition ? "Omstilling etter balltap" : PERIOD_TACTICS.get(phase.situation);
      return label && cause ? [{ from: range.from, to: range.to, label, cause,
        ...(index === 1 ? { periodOnly: true } : {}) }] : [];
    });
  });
}

// Keep the last explained period on screen while the next period unfolds.
export function createLatestPlayedTacticalPeriods(session) {
  const played = createPlayedTacticalPeriods(session);
  const end = played.reduce((latest, period) => Math.max(latest, period.to), -Infinity);
  return played.filter((period) => period.to === end);
}

export function renderPlayedTacticalPeriod(parent, period, context) {
  const note = node("div", "match-pitch-tactical match-pitch-period");
  note.append(node("strong", "", `${period.from}–${period.to}' · ${period.label}`),
    node("p", "", period.cause));
  if (period.periodOnly) note.append(node("small", "", "Dødballen er ikke koblet til et bestemt skudd eller mål."));
  else if (context) note.append(node("small", "", context));
  parent.append(note);
}

export function renderMatchPitchHighlight(panel, session, {
  highlight = createMatchPitchHighlight(session), replay = false
} = {}) {
  const pitch = document.createElement("figure");
  pitch.className = "match-flow-pitch";
  if (highlight) {
    pitch.dataset.highlightSide = highlight.side;
    pitch.dataset.highlightType = highlight.type;
  }
  // Fixed geometry only. Dynamic strings below enter the DOM via textContent.
  pitch.innerHTML = `
    <svg viewBox="0 0 680 344" aria-hidden="true" focusable="false">
      <rect class="match-pitch-turf" width="680" height="344" rx="12"/>
      <path class="match-pitch-stripes" d="M34 24h76v296H34zM187 24h76v296h-76zM340 24h76v296h-76zM493 24h76v296h-76z"/>
      <rect class="match-pitch-own-end" x="34" y="24" width="148" height="296"/>
      <rect class="match-pitch-away-end" x="498" y="24" width="148" height="296"/>
      <g class="match-pitch-lines">
        <rect x="34" y="24" width="612" height="296"/>
        <path d="M340 24v296M34 98h92v148H34M646 98h-92v148h92M34 142h33v60H34M646 142h-33v60h33"/>
        <path d="M34 156H19v32h15M646 156h15v32h-15"/>
        <circle cx="340" cy="172" r="46"/>
        <path d="M126 139a41 41 0 0 1 0 66M554 139a41 41 0 0 0 0 66"/>
        <circle cx="340" cy="172" r="2"/><circle cx="94" cy="172" r="2"/><circle cx="586" cy="172" r="2"/>
      </g>
      <path class="match-pitch-marker match-pitch-marker-own" d="M44 137v70"/>
      <path class="match-pitch-marker match-pitch-marker-away" d="M636 137v70"/>
    </svg>
    <div class="match-pitch-ends" aria-hidden="true"><span>Eget mål</span><span>Motstanderens mål</span></div>`;
  const caption = document.createElement("figcaption");
  const event = document.createElement("strong");
  event.className = "match-pitch-event";
  event.textContent = highlight
    ? `${highlight.minute}' · ${highlight.label}${highlight.detail ? ` · ${highlight.detail}` : ""}`
    : "Ingen mål eller sjanser vist ennå";
  const metadata = node("small", "match-pitch-metadata", highlight
    ? [highlight.xg !== null ? `${shotXg.format(highlight.xg)} xG` : "",
      highlight.score ? `Stilling ${highlight.score}` : ""].filter(Boolean).join(" · ") : "");
  caption.append(event);
  if (metadata.textContent) caption.append(metadata);
  if (highlight?.assist) caption.append(node("small", "match-pitch-assist", `Målgivende: ${highlight.assist}`));
  if (highlight?.tacticalLabel) {
    const tactical = node("div", "match-pitch-tactical");
    tactical.append(node("strong", "", `Taktikk: ${highlight.tacticalLabel}`));
    if (highlight.tacticalCause) tactical.append(node("p", "", highlight.tacticalCause));
    if (replay && highlight.tacticalSteps.length) {
      const steps = node("ol", "match-pitch-steps");
      highlight.tacticalSteps.forEach(({ action, stopped }) =>
        steps.append(node("li", "", stopped ? `${action} (stanset)` : action)));
      tactical.append(steps);
    }
    caption.append(tactical);
  }
  caption.append(node("small", "", highlight?.tacticalLabel
    ? "Simulert situasjon. Banen viser målretning, ikke spillerposisjoner."
    : "Banen markerer målet som ble angrepet, ikke skuddsted eller spillerposisjoner."));
  pitch.append(caption);
  panel.append(pitch);
}

function renderMatchPitchReplay(highlights) {
  const replay = node("details", "match-pitch-replay match-pitch-highlights");
  replay.append(node("summary", "", `Se kampens høydepunkter (${highlights.length})`));
  const picker = node("label", "match-pitch-picker", "Velg hendelse");
  const select = node("select", "match-pitch-select");
  highlights.forEach((event, i) => {
    const option = node("option", "", `${event.minute}' · ${event.label}${event.tacticalLabel ? ` · ${event.tacticalLabel}` : ""}`);
    option.value = String(i);
    select.append(option);
  });
  picker.append(select);
  const view = node("div", "match-pitch-replay-view");
  view.setAttribute("aria-live", "polite");
  const show = () => {
    view.replaceChildren();
    renderMatchPitchHighlight(view, null, { highlight: highlights[Number(select.value)], replay: true });
  };
  select.value = String(highlights.findIndex((event) => event.tacticalLabel || event.type === "goal"));
  if (!select.value) select.value = "0";
  select.addEventListener("change", show);
  replay.addEventListener("toggle", () => {
    if (replay.open && !view.firstChild) show();
  });
  replay.append(picker, view);
  return replay;
}

// ============================================================================
// Manager Matchday Scene v1 + Post-match analysis v1
// Visual hierarchy on top of existing state. The match engine, readiness,
// explanation, league and persistence remain authoritative.
// ============================================================================

import {
  createPostMatchAnalysisModel,
  ensurePostMatchStylesheet,
  renderPostMatchAnalysis
} from "./manager-post-match-analysis-v1.js";

function text(value, fallback) {
  const normalized = String(value || "").trim();
  return normalized || fallback;
}

function list(value) {
  return Array.isArray(value) ? value.filter(Boolean) : [];
}

function opponentParts(opponentBrief) {
  const parts = text(opponentBrief, "Motstander · kampbrief kommer ved avspark")
    .split("·")
    .map((part) => part.trim())
    .filter(Boolean);
  return {
    name: parts[0] || "Motstander",
    context: parts.slice(1).join(" · ") || "Kampbrief kommer ved avspark"
  };
}

function resolvePhase(session, lastMatch, readiness) {
  if (session?.phase === "pre_match") return "pre_match";
  if (session && session.phase !== "resolved") return "live";
  if (lastMatch) return "report";
  return readiness?.canStartMatch ? "ready" : "blocked";
}

function buildStages(phase) {
  const order = ["preparation", "match", "report"];
  const activeByPhase = {
    blocked: "preparation",
    ready: "preparation",
    pre_match: "preparation",
    live: "match",
    report: "report"
  };
  const labels = {
    preparation: "Forberedelse",
    match: "Kamp",
    report: "Rapport"
  };
  const active = activeByPhase[phase] || "preparation";
  const activeIndex = order.indexOf(active);
  return order.map((id, index) => ({
    id,
    label: labels[id],
    state: index < activeIndex ? "complete" : index === activeIndex ? "active" : "upcoming"
  }));
}

function phaseView(phase) {
  const views = {
    blocked: {
      eyebrow: "Før kamp",
      title: "Gjør laget kampklart",
      status: "Forberedelser mangler",
      tone: "blocked",
      action: "Fullfør forberedelsene",
      target: "blocker"
    },
    ready: {
      eyebrow: "Før kamp",
      title: "Kampplanen er klar",
      status: "Klar til kampforberedelse",
      tone: "ready",
      action: "Åpne kampforberedelsen",
      target: "create_session"
    },
    pre_match: {
      eyebrow: "Kampforberedelse",
      title: "Ta siste møte før avspark",
      status: "Avspark venter",
      tone: "ready",
      action: "Start kampen",
      target: "kickoff"
    },
    live: {
      eyebrow: "Kampen pågår",
      title: "Les kampbildet og ta grep",
      status: "Live",
      tone: "live",
      action: "Gå til kampbildet",
      target: "live"
    },
    report: {
      eyebrow: "Etter kampen",
      title: "Forstå resultatet",
      status: "Kamprapport klar",
      tone: "report",
      action: "Åpne kampanalysen",
      target: "analyse"
    }
  };
  return views[phase] || views.blocked;
}

export function createMatchdaySceneModel({
  teamName,
  opponentBrief,
  opponent,
  competitionLabel,
  roundLabel,
  venueLabel,
  formationName,
  tacticName,
  trainingLabel,
  lastSignal,
  opponentThreat,
  primaryAction,
  readiness = {},
  session = null,
  lastMatch = null,
  report = null
} = {}) {
  const brief = opponentParts(opponentBrief);
  const phase = resolvePhase(session, lastMatch, readiness);
  const view = phaseView(phase);
  const blockers = list(readiness.blockers).map((item) => ({
    code: item?.code || "blocker",
    message: text(item?.message, "Fullfør kampforberedelsen."),
    target: item?.code === "opponent_analysis_missing" ? "opponent_analysis" : item?.target || "dashboard"
  }));
  const firstBlocker = blockers[0] || null;
  const reportAnalysis = list(report?.analysis);
  const keyFactors = list(report?.keyFactors);
  const resultLabel = report
    ? `${text(report.outcomeLabel, "Resultat")} · ${text(report.scoreLine, "–")}`
    : "Ikke spilt";
  const turningPoint = text(
    report?.bestDecision?.label || report?.decisiveUnit || keyFactors[0],
    phase === "report" ? "Rapporten forklarer kampens viktigste utslag." : "Avgjøres i kampbildet."
  );
  const learningPoint = text(
    report?.nextWeekAdvice || reportAnalysis[0],
    phase === "report" ? "Ta læringen med inn i neste manageruke." : "Assistenten oppsummerer etter kampen."
  );
  const primaryTarget = view.target === "blocker" ? firstBlocker?.target || "details" : view.target;
  const statusSummary = phase === "report"
    ? text(report?.formationVerdict || report?.decisiveUnit, "Kampen er ferdig og klar for analyse.")
    : text(readiness.summary, readiness.canStartMatch ? "Laget er kampklart." : "Kampforberedelsene er ikke fullført.");
  const opponentName = text(opponent?.name || brief.name, "Motstander");
  const opponentContext = [
    text(competitionLabel, ""),
    text(roundLabel, ""),
    text(venueLabel, ""),
    text(opponent?.era || opponent?.archetypeName || brief.context, "")
  ].filter(Boolean).join(" · ");
  const planLabel = [formationName, tacticName].filter(Boolean).join(" · ") || "Ingen kampplan valgt";
  const threatLabel = text(
    opponentThreat || opponent?.threat || opponent?.style || opponent?.archetypeName,
    "Les motstanderens viktigste trussel i kampbriefen."
  );

  return {
    phase,
    stages: buildStages(phase),
    eyebrow: view.eyebrow,
    title: view.title,
    statusLabel: view.status,
    statusTone: view.tone,
    teamName: text(teamName, "Ditt lag"),
    opponentName,
    opponentContext: opponentContext || brief.context,
    planLabel,
    trainingLabel: text(trainingLabel, "Ikke valgt"),
    signalLabel: text(lastSignal, "Ingen nye klubbsignaler"),
    threatLabel,
    primaryAction: text(primaryAction, primaryTarget === "opponent_analysis" ? "Åpne motstanderanalysen" : view.action),
    primaryTarget,
    summary: statusSummary,
    blockers,
    result: {
      label: resultLabel,
      turningPoint,
      learningPoint
    },
    highlights: phase === "report" ? createMatchPitchHighlights({ ...lastMatch, phase: "resolved" }) : [],
    playedTactics: phase === "report" ? createPlayedTacticalPeriods({ ...lastMatch, phase: "resolved" }) : [],
    postMatch: phase === "report" ? createPostMatchAnalysisModel({ lastMatch, report }) : null,
    statusCards: [
      {
        id: "readiness",
        label: "Kampklarhet",
        value: phase === "report" ? resultLabel : view.status,
        detail: blockers.length > 0 ? blockers[0].message : statusSummary,
        tone: blockers.length > 0 ? "blocked" : phase === "live" ? "live" : "ready",
        target: blockers.length > 0 ? firstBlocker.target : "details"
      },
      {
        id: "plan",
        label: "Formasjon og kampplan",
        value: planLabel,
        detail: "Åpne Lag for å endre oppstilling, roller eller kampplan.",
        tone: planLabel === "Ingen kampplan valgt" ? "blocked" : "neutral",
        target: "tactics"
      },
      {
        id: "training",
        label: "Treningsuka",
        value: text(trainingLabel, "Ikke valgt"),
        detail: "Treningen påvirker belastning og støtte i kampbildet.",
        tone: text(trainingLabel, "Ikke valgt") === "Ikke valgt" ? "blocked" : "neutral",
        target: "trening"
      },
      {
        id: "opponent",
        label: "Motstanderens trussel",
        value: threatLabel,
        detail: text(lastSignal, "Åpne kampdetaljene for full brief."),
        tone: "neutral",
        target: phase === "report" ? "analyse" : "details"
      }
    ]
  };
}

function node(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = value;
  return element;
}

function actionButton(label, className, target, handler) {
  const button = node("button", className, label);
  button.type = "button";
  button.dataset.matchdayTarget = target;
  button.addEventListener("click", () => handler?.(target));
  return button;
}

export function renderManagerMatchdayCommand(container, model, {
  onPrimaryAction,
  onOpenTarget
} = {}) {
  if (!container || !model) return;
  if (model.phase === "report") ensurePostMatchStylesheet();
  container.replaceChildren();

  const scene = node("section", "matchday-scene");
  scene.dataset.phase = model.phase;
  scene.dataset.tone = model.statusTone;

  const head = node("header", "matchday-scene-head");
  const headCopy = node("div", "matchday-scene-head-copy");
  headCopy.append(node("p", "eyebrow", model.eyebrow), node("h2", "", "Kampdagen"));
  const status = node("span", "matchday-scene-status", model.statusLabel);
  status.dataset.tone = model.statusTone;
  head.append(headCopy, status);
  scene.append(head);

  const stages = node("ol", "matchday-stage-rail");
  stages.setAttribute("aria-label", "Kampdagens tre faser");
  model.stages.forEach((stage, index) => {
    const item = node("li", "matchday-stage");
    item.dataset.state = stage.state;
    item.append(node("span", "matchday-stage-index", String(index + 1)), node("strong", "", stage.label));
    stages.append(item);
  });
  scene.append(stages);

  const versus = node("div", "matchday-scene-versus");
  const home = node("article", "matchday-scene-team is-home");
  home.append(node("span", "", "Ditt lag"), node("strong", "", model.teamName));
  const marker = node("div", "matchday-scene-marker");
  marker.append(node("strong", "", "VS"), node("small", "", model.statusTone === "live" ? "LIVE" : "KAMP"));
  const away = node("article", "matchday-scene-team is-away");
  away.append(node("span", "", "Motstander"), node("strong", "", model.opponentName), node("small", "", model.opponentContext));
  versus.append(home, marker, away);
  scene.append(versus);

  const priority = node("section", "matchday-scene-priority");
  const priorityCopy = node("div", "matchday-scene-priority-copy");
  priorityCopy.append(node("span", "", "Viktig nå"), node("strong", "", model.title), node("p", "", model.summary));
  const primary = actionButton(model.primaryAction, "matchday-scene-action", model.primaryTarget, onPrimaryAction);
  priority.append(priorityCopy, primary);
  scene.append(priority);

  const context = node("div", "matchday-scene-context");
  const plan = node("article", "matchday-scene-context-card");
  plan.append(node("span", "", "Kampplan"), node("strong", "", model.planLabel));
  const training = node("article", "matchday-scene-context-card");
  training.append(node("span", "", "Treningsuke"), node("strong", "", model.trainingLabel));
  const signal = node("article", "matchday-scene-context-card");
  signal.append(node("span", "", "Assistentens signal"), node("strong", "", model.signalLabel));
  context.append(plan, training, signal);

  const statusGrid = node("div", "matchday-scene-status-grid");
  model.statusCards.forEach((card) => {
    const button = actionButton("", "matchday-scene-status-card", card.target, onOpenTarget);
    button.dataset.tone = card.tone;
    button.setAttribute("aria-label", `${card.label}: ${card.value}`);
    button.append(node("span", "", card.label), node("strong", "", card.value), node("small", "", card.detail));
    statusGrid.append(button);
  });
  if (model.phase === "report") {
    const report = node("section", "matchday-scene-report");
    report.append(
      node("span", "", "Resultat"),
      node("strong", "", model.result.label),
      node("p", "", model.result.turningPoint),
      node("small", "", model.result.learningPoint)
    );
    scene.append(report);
    if (model.postMatch) scene.append(renderPostMatchAnalysis(model.postMatch, onOpenTarget));
    if (model.highlights?.length) scene.append(renderMatchPitchReplay(model.highlights));
    if (model.playedTactics?.length) {
      const phases = node("details", "match-pitch-replay match-pitch-periods");
      phases.append(node("summary", "", "Se hva kampmotoren registrerte i periodene"));
      model.playedTactics.forEach((period) =>
        renderPlayedTacticalPeriod(phases, period, "Simulert periode, ikke en ekstra skuddsjanse."));
      scene.append(phases);
    }

    // Keep the engine's recorded decisions one click away. Focus the existing
    // review rather than duplicating or reinterpreting its verdicts.
    const decisions = model.postMatch?.decisions;
    if (decisions?.timeline?.length || decisions?.best || decisions?.worst) {
      const jump = node("button", "matchday-scene-decision-jump", "Se managergrep");
      jump.type = "button";
      jump.addEventListener("click", () => {
        const heading = scene.querySelector(".matchday-post-match-decisions .matchday-post-match-section-head");
        if (!heading) return;
        heading.tabIndex = -1;
        heading.focus();
      });
      report.append(jump);
    }

    // Preparation data remains available but should not push the actual
    // result, decisions and next-week actions below four pre-match cards.
    const support = node("details", "matchday-scene-support");
    const summary = node("summary", "", "Se kampplan og forberedelser");
    const supportBody = node("div", "matchday-scene-support-body");
    supportBody.append(context, statusGrid);
    support.append(summary, supportBody);
    scene.append(support);
  } else {
    scene.append(context, statusGrid);
  }

  container.append(scene);
}
