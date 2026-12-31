import {buildUnifiedManagerAdvice} from "../football-manager-unified-advisor.js";
import {buildStrategicSelfReview} from "../football-manager-strategic-self-review.js";
import {archiveCareerExperience,rememberClubPreference,readCareerMemory,removeCareerMemory,summarizeCareerMemory} from "../football-manager-career-memory.js";
import {buildOpponentSeasonAdvice} from "../football-manager-opponent-season.js";
import {buildClubStrategyAdvice} from "../football-manager-club-strategy.js";
import {readCareerExperiences,saveCareerExperience,removeCareerExperience,buildExperiencePriorities,buildExperienceCampaignAdvice} from "../football-manager-experience-advisor.js";
import {createCareerCheckpoint,evaluateCareerCheckpoint,readCareerCheckpoints,saveCareerCheckpoint,removeCareerCheckpoint} from "../football-manager-career-review.js";
import { buildSeasonPlanningAdvice } from "../football-manager-season-planning.js";
import { buildCoupledCampaignAdvice, buildAdaptiveCampaignAdvice } from "../football-manager-coupled-campaign.js";
import { buildStrategicManagerAdvice } from "../football-manager-strategic-advisor.js";
import { createManagerConversation } from "../football-manager-conversation.js";
import { getLineupAdvisorOptions, compareLineupSwap, buildLineupPortfolio } from "../football-manager-lineup-advisor.js";
import { buildRotationPlans } from "../football-manager-rotation-advisor.js";
import { buildPlayerDevelopmentAdvice } from "../football-manager-development-advisor.js";
import { createManagerConsultation, assessManagerConsultation } from "../football-manager-consultation.js";
import { requestLocalAhaConsultation, validLocalAhaToken } from "../football-manager-aha-client.js";
import { readPortablePromiseModel, diagnosePortablePromises } from "../football-manager-portable-model.js";

import { loadBundledPromiseModel } from "../football-manager-bundled-model.js";

let portableAhaModel=loadBundledPromiseModel();
let portableModelOrigin=portableAhaModel?"bundled":null;

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function clampCount(value, max) {
  return Math.max(0, Math.min(max, Number(value) || 0));
}

function qualitativeMetric(value, { positive = 65, caution = 40, reverse = false } = {}) {
  const number = Number(value);
  if (!Number.isFinite(number)) return { label: "Ukjent", tone: "neutral" };
  if (reverse) {
    if (number >= positive) return { label: "Høyt", tone: "negative" };
    if (number <= caution) return { label: "Lavt", tone: "positive" };
    return { label: "Normalt", tone: "neutral" };
  }
  if (number >= positive) return { label: "Sterkt", tone: "positive" };
  if (number <= caution) return { label: "Krever arbeid", tone: "negative" };
  return { label: "Stabilt", tone: "neutral" };
}

function lastResultLabel(lastMatch) {
  if (!lastMatch) return "Ingen kamp spilt";
  const outcome = { win: "Seier", draw: "Uavgjort", loss: "Tap" }[lastMatch.outcome] || "Siste kamp";
  const goalsFor = Number(lastMatch.score?.for);
  const goalsAgainst = Number(lastMatch.score?.against);
  const score = Number.isFinite(goalsFor) && Number.isFinite(goalsAgainst)
    ? ` ${goalsFor}–${goalsAgainst}`
    : "";
  const opponent = lastMatch.opponent?.name ? ` mot ${lastMatch.opponent.name}` : "";
  return `${outcome}${score}${opponent}`;
}

function statusItem(id, label, value, detail, tone, target) {
  return { id, label, value, detail, tone, target };
}

export function createOfficeSceneModel({
  clubName = "Klubben",
  clubWeekState = null,
  phaseLabel = "Oppsett",
  nextActions = [],
  nextMatch = null,
  lineupCount = 0,
  lineupTotal = 11,
  rosterCount = 0,
  rosterRequired = 15,
  trainingSelected = false,
  inboxAttentionCount = 0,
  inboxFocusTitle = "Innboksen er rolig",
  readiness = null,
  teamStatus = "Laget er ikke vurdert ennå.",
  assistantSignal = "Les laget og klubbens signaler før du bestemmer neste grep.",
  standing = null,
  lastMatch = null,
  boardTrust = null,
  playerMorale = null,
  mediaPressure = null
} = {}) {
  const week = Number(clubWeekState?.week) || 1;
  const primary = asArray(nextActions)[0] || {
    tag: "Klart",
    title: "Ingen åpne grep",
    hint: "Klubbuka er under kontroll."
  };
  const filled = clampCount(lineupCount, lineupTotal);
  const roster = clampCount(rosterCount, Math.max(rosterRequired, rosterCount));
  const canStartMatch = Boolean(readiness?.canStartMatch);
  const lineupReady = filled >= lineupTotal;
  const rosterReady = roster >= rosterRequired;
  const unread = Math.max(0, Number(inboxAttentionCount) || 0);
  const nextMatchLabel = nextMatch?.opponent || nextMatch?.name || "Ikke terminfestet";
  const nextMatchMeta = nextMatch
    ? `${nextMatch.round ? `Runde ${nextMatch.round} · ` : ""}${nextMatch.venue || (nextMatch.homeAway === "home" ? "Hjemme" : nextMatch.homeAway === "away" ? "Borte" : "")}${nextMatch.ground ? ` · ${nextMatch.ground}` : ""}`
    : "Sesongen eller terminlisten er ikke klar.";

  const statuses = [
    statusItem("lineup", "Lag", `${filled}/${lineupTotal}`, lineupReady ? "Startelleveren er satt." : `${lineupTotal - filled} plasser gjenstår.`, lineupReady ? "positive" : "negative", "tactics"),
    statusItem("training", "Trening", trainingSelected ? "Valgt" : "Ikke valgt", trainingSelected ? "Ukeplanen er låst inn." : "Velg fokus og program.", trainingSelected ? "positive" : "negative", "trening"),
    statusItem("inbox", "Assistentråd", unread > 0 ? `${unread} venter` : "Håndtert", unread > 0 ? inboxFocusTitle : "Ingen signaler sperrer veien videre.", unread > 0 ? "attention" : "positive", "inbox"),
    statusItem("readiness", "Kampklarhet", canStartMatch ? "Kampklar" : "Ikke klar", canStartMatch ? "Alle autoritative krav er oppfylt." : readiness?.summary || readiness?.reason || "Tropp, laguttak eller trening gjenstår.", canStartMatch ? "positive" : "negative", "kamp")
  ];

  const seasonLine = standing
    ? `${standing.position}. plass · ${standing.points} poeng${Number.isFinite(standing.goalDifference) ? ` · ${standing.goalDifference > 0 ? "+" : ""}${standing.goalDifference}` : ""}`
    : "Ingen tabellstatus ennå";

  return {
    clubName,
    week,
    phaseLabel,
    mainIssue: { tag: primary.tag || "Neste", title: primary.title || "Neste handling", hint: primary.hint || "Se neste handling nederst." },
    nextMatch: { label: nextMatchLabel, meta: nextMatchMeta, available: Boolean(nextMatch) },
    statuses,
    teamStatus,
    assistantSignal,
    seasonLine,
    lastResult: lastResultLabel(lastMatch),
    board: qualitativeMetric(boardTrust),
    morale: qualitativeMetric(playerMorale),
    media: qualitativeMetric(mediaPressure, { reverse: true }),
    rosterReady,
    lineupReady,
    canStartMatch
  };
}

function createActionButton(item, onOpenArea) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "office-status-card";
  button.dataset.tone = item.tone;
  button.dataset.officeTarget = item.target;
  button.setAttribute("aria-label", `${item.label}: ${item.value}. ${item.detail}`);
  const label = document.createElement("span");
  label.textContent = item.label;
  const value = document.createElement("strong");
  value.textContent = item.value;
  const detail = document.createElement("small");
  detail.textContent = item.detail;
  button.append(label, value, detail);
  if (typeof onOpenArea === "function") button.addEventListener("click", () => onOpenArea(item.target));
  return button;
}

// Present only evidence supplied by the read-only manager module.
const adviceLabels = {
  exclude_from_selection:"Ikke ta ut til kamp", limit_minutes:"Begrens spilletiden",
  consider_rotation:"Vurder rotasjon", discuss_role:"Vurder spillersamtale",
  review_previous_promises:"Gjennomgå tidligere løfter",
  review_tactical_dimension:"Undersøk taktisk dimensjon"
};
const metricLabels = {balanceScore:"Balanse",widthScore:"Bredde",depthScore:"Dybde",
  buildUpScore:"Oppbygging",pressScore:"Press",restDefenseScore:"Sikringsspill"};

export function createManagerEvidenceBrief(snapshot) {
  if (snapshot?.version !== "fm-ai-evidence.v1") return null;
  const evidence = asArray(snapshot.evidence), names = new Map(evidence.map(row=>[row.playerId,row.name]));
  const recommendations = asArray(snapshot.recommendations);
  const missing = recommendations.filter(r=>r.action==="verify_condition").length;
  const advice = recommendations.filter(r=>Object.hasOwn(adviceLabels,r.action)).map(r=>{
    const tactical=r.action==="review_tactical_dimension";
    const weakest=snapshot.tactics?.weakest;
    return { title:(r.playerId ? (names.get(r.playerId)||r.playerId)+": " : "")+adviceLabels[r.action],
      reason:tactical&&weakest? (metricLabels[weakest.key]||weakest.key)+": "+weakest.value+"/100. Vurder i lys av spillestilen.":r.reason,
      source:r.source, priority:r.priority, action:r.action, playerId:r.playerId };
  });
  return { rosterCount:evidence.length, missing, advice,
    date:snapshot.asOf ? "Sesong "+snapshot.asOf.season+" · uke "+snapshot.asOf.week+" · dag "+snapshot.asOf.day : "Ukjent tidspunkt",
    limitations:asArray(snapshot.limitations).slice() };
}
const questionTopics = {
  all:"Alle råd", physical:"Hvem bør hvile eller få begrenset spilletid?",
  psychology:"Hvem bør jeg snakke med?", career:"Hvilke tidligere løfter bør jeg følge opp?",
  tactics:"Hva bør jeg undersøke taktisk?"
};
const topicActions = {
  physical:["exclude_from_selection","limit_minutes","consider_rotation"],
  psychology:["discuss_role"], career:["review_previous_promises"], tactics:["review_tactical_dimension"]
};

export function queryManagerEvidence(snapshot,{topic="all",playerId=""}={}) {
  const brief=createManagerEvidenceBrief(snapshot);
  if(!brief)return null;
  if(!Object.hasOwn(questionTopics,topic))return {status:"unsupported",advice:[],missing:0};
  const roster=asArray(snapshot.evidence);
  if(playerId&&!roster.some(p=>p.playerId===playerId))return {status:"unknown_player",advice:[],missing:0};
  const scoped=playerId?roster.filter(p=>p.playerId===playerId):roster;
  const missing=topic==="all"||topic==="physical"?asArray(snapshot.recommendations).filter(r=>r.action==="verify_condition"&&(!playerId||r.playerId===playerId)).length:0;
  const advice=brief.advice.filter(r=>(topic==="all"||topicActions[topic].includes(r.action))&&(!playerId||r.playerId===playerId));
  const coverage=topic==="tactics"?(snapshot.tactics&&!playerId?1:0):
    topic==="physical"?scoped.filter(p=>p.condition).length:
    topic==="psychology"?scoped.filter(p=>p.psychology).length:
    topic==="career"?scoped.filter(p=>p.careerMemory).length:scoped.length;
  return {status:advice.length?"advice":coverage?"no_advice":"insufficient_evidence",advice,missing,coverage,scopeCount:scoped.length};
}

export function renderManagerEvidenceBrief(snapshot, {conversation=null,careerId=null,lineupContext=null}={}) {
  const session=conversation||createManagerConversation();
  session.sync(snapshot,careerId);
  const brief=createManagerEvidenceBrief(snapshot);
  if(!brief)return null;
  const details=document.createElement("details");
  details.className="office-assistant-brief";
  const summary=document.createElement("summary");
  summary.textContent="AHA FM · "+brief.advice.length+" råd";
  const scope=document.createElement("p");
  scope.textContent=brief.date+" · "+brief.rosterCount+" spillere vurdert";
  details.append(summary,scope);
  const controls=document.createElement("div");
  const topicLabel=document.createElement("label"), topic=document.createElement("select");
  topicLabel.textContent="Spør om: ";topic.setAttribute("aria-label","Spør AHA FM om");
  for(const [value,label] of Object.entries(questionTopics)){
    const option=document.createElement("option");option.value=value;option.textContent=label;topic.append(option);
  }
  topicLabel.append(topic);
  const playerLabel=document.createElement("label"), player=document.createElement("select");
  playerLabel.textContent="Spiller: ";player.setAttribute("aria-label","Velg spiller");
  const all=document.createElement("option");all.value="";all.textContent="Hele troppen";player.append(all);
  for(const row of asArray(snapshot.evidence)){
    const option=document.createElement("option");option.value=row.playerId;option.textContent=row.name;player.append(option);
  }
  playerLabel.append(player);controls.append(topicLabel,playerLabel);
  const results=document.createElement("div");results.dataset.managerEvidenceResults="true";results.setAttribute("aria-live","polite");
  function update(){
    if(topic.value==="tactics"){player.value="";player.disabled=true;}else player.disabled=false;
    const answer=queryManagerEvidence(snapshot,{topic:topic.value,playerId:player.value});
    results.replaceChildren();
    if(answer.missing){
      const missing=document.createElement("p");missing.textContent=answer.missing+" spillere mangler gyldig fysisk tilstand.";results.append(missing);
    }
    if(!answer.advice.length){
      const empty=document.createElement("p");
      empty.textContent=answer.status==="insufficient_evidence"?"For lite dokumentert grunnlag til å gi råd.":"Ingen konkrete råd fra tilgjengelig grunnlag.";
      results.append(empty);
    }
    for(const row of answer.advice){
      const item=document.createElement("p"), title=document.createElement("strong"), reason=document.createElement("span"), source=document.createElement("small");
      title.textContent=row.title;reason.textContent=" — "+row.reason;source.textContent=" · Grunnlag: "+row.source;
      item.append(title,reason,source);results.append(item);
    }
  }
  topic.addEventListener("change",update);player.addEventListener("change",update);
  details.append(controls,results);update();
  const form=document.createElement("form"), questionLabel=document.createElement("label"), question=document.createElement("input");
  questionLabel.textContent="Spør med egne ord: ";
  question.type="text";question.maxLength=300;question.autocomplete="off";
  question.setAttribute("aria-label","Skriv spørsmål til AHA FM");
  question.placeholder="Hvem bør hvile?";
  questionLabel.append(question);
  const submit=document.createElement("button");submit.type="submit";submit.textContent="Spør";
  const answerHost=document.createElement("div");answerHost.dataset.managerQuestionResults="true";answerHost.setAttribute("aria-live","polite");
  const resetConversation=document.createElement("button");resetConversation.type="button";resetConversation.textContent="Ny managersamtale";
  const conversationNote=document.createElement("small");conversationNote.textContent="Samtalen huskes i denne sideøkten og den aktive karrieren. Nye svar bruker alltid gjeldende spilldata. Ingen lagring eller ekstern overføring.";
  function renderConversation(){
    answerHost.replaceChildren();const state=session.view();resetConversation.disabled=!state.turns.length;
    const add=(tag,text,parent=answerHost)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;};
    if(!state.turns.length){add("p","Spør om en spiller, motivasjon, løfter, skader eller lagets taktikk. Følg opp med «Hva med 30 minutter?»");return;}
    for(const turn of state.turns){
      const article=document.createElement("article");article.dataset.managerConversationTurn=String(turn.id);
      if(turn.stale)article.dataset.stale="true";
      add("strong",turn.question,article);
      add("small",(turn.subject?turn.subject+" · ":"")+"Sesong "+turn.asOf.season+" · uke "+turn.asOf.week+" · dag "+turn.asOf.day+(turn.stale?" · Tidligere grunnlag – ikke et aktuelt råd":""),article);
      if(turn.message)add("p",turn.message,article);
      for(const section of turn.sections){
        const block=document.createElement("section");add("strong",section.title,block);
        for(const row of section.lines)add("p",row.text+(row.source?" · Grunnlag: "+row.source:""),block);
        article.append(block);
      }
      answerHost.append(article);
    }
  }
  form.append(questionLabel,submit,resetConversation);
  resetConversation.addEventListener("click",()=>{if(!details.isConnected)return;session.clear();renderConversation();});
  form.addEventListener("submit",event=>{
    event.preventDefault();if(!details.isConnected)return;
    const t=session.ask(question.value,{selectedPlayerId:player.value,model:portableAhaModel});
    question.value="";renderConversation();
    if(!session.view().active)answerHost.textContent=t.message;
  });
  renderConversation();
  details.append(form,conversationNote,answerHost);
  const comparison=document.createElement("details");comparison.dataset.managerMinuteComparison="true";
  const compareTitle=document.createElement("summary");compareTitle.textContent="Sammenlign spilletid";
  const compareLabel=document.createElement("label"), comparePlayer=document.createElement("select");
  compareLabel.textContent="Velg spiller: ";comparePlayer.setAttribute("aria-label","Spiller for sammenligning");
  const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Velg spiller";comparePlayer.append(placeholder);
  for(const row of asArray(snapshot.evidence)){
    const option=document.createElement("option");option.value=row.playerId;option.textContent=row.name;comparePlayer.append(option);
  }
  compareLabel.append(comparePlayer);
  const compareResults=document.createElement("div");compareResults.setAttribute("aria-live","polite");compareResults.dataset.managerComparisonResults="true";
  function renderComparison(){
    compareResults.replaceChildren();
    const add=(tag,text,parent=compareResults)=>{const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;};
    if(!comparePlayer.value){add("p","Velg en spiller for å sammenligne hypotetisk kampbruk.");return;}
    const selected=asArray(snapshot.evidence).find(p=>p.playerId===comparePlayer.value);
    const data=selected?.minuteComparison;
    if(!data){add("p","For lite dokumentert fysisk grunnlag.");return;}
    add("p","Motorens anbefalte kampbruk: opptil "+data.recommendedMinutes+" minutter. Belastning nå: "+data.currentLoad+"/100.");
    for(const alternative of data.alternatives){
      const item=document.createElement("p");
      add("strong",alternative.minutes+" min: ",item);
      add("span",alternative.eligible?"Belastning etter kamp "+alternative.projectedLoad+"/100 · simulert belastnings-/tilbakefallsrisiko "+(alternative.simulatedOverloadAndRelapseRisk*100).toFixed(2)+" % · belastningstillit "+alternative.workloadTrust+"/100"+(alternative.withinReturnGuidance?"":" · over anbefalt returgrense"):alternative.reason,item);
      compareResults.append(item);
    }
    add("small",data.limitation);
  }
  comparePlayer.addEventListener("change",renderComparison);
  comparison.append(compareTitle,compareLabel,compareResults);renderComparison();details.append(comparison);
  const reviewPanel=document.createElement("details");reviewPanel.dataset.managerDecisionReview="true";
  const reviewTitle=document.createElement("summary");reviewTitle.textContent="Tidligere managerbeslutninger";
  const reviewLabel=document.createElement("label"), reviewPlayer=document.createElement("select");
  reviewLabel.textContent="Spiller: ";reviewPlayer.setAttribute("aria-label","Spiller for beslutningshistorikk");
  const reviewPlaceholder=document.createElement("option");reviewPlaceholder.value="";reviewPlaceholder.textContent="Velg spiller";reviewPlayer.append(reviewPlaceholder);
  for(const row of asArray(snapshot.evidence)){
    const option=document.createElement("option");option.value=row.playerId;option.textContent=row.name;reviewPlayer.append(option);
  }
  reviewLabel.append(reviewPlayer);
  const reviewResults=document.createElement("div");reviewResults.dataset.managerReviewResults="true";reviewResults.setAttribute("aria-live","polite");
  function renderReview(){
    reviewResults.replaceChildren();
    const add=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;reviewResults.append(node);};
    if(!reviewPlayer.value){add("p","Velg en spiller for å gjennomgå registrerte beslutninger.");return;}
    const review=asArray(snapshot.evidence).find(p=>p.playerId===reviewPlayer.value)?.decisionReview;
    if(!review){add("p","Ingen dokumenterte beslutningsutfall funnet.");return;}
    if(review.medical){
      const m=review.medical;
      add("strong","Siste registrerte kampbruk ved skaderetur");
      add("p","Anbefalt "+m.recommendedMinutes+" min · faktisk "+m.actualMinutes+" min · "+(m.exceeded?m.overMinutes+" min over anbefalingen":"innenfor anbefalingen"));
      add("small",m.limitation);
    }
    const status={fulfilled:"Oppfylt",broken:"Brutt",active:"Åpent eller uavklart",expired:"Registrert utløpt"};
    for(const p of review.promises){
      add("p","Sesong "+p.opened.season+", uke "+p.opened.week+" · Spilletidsløfte: "+status[p.status]+" · "+p.actualMinutes+"/"+p.targetMinutes+" min i "+p.observedAvailableMatches+"/"+p.targetMatches+" tilgjengelige kamper");
    }
    for(const p of review.development){
      add("p","Sesong "+p.opened.season+", uke "+p.opened.week+" · Rolletrening: "+(p.followup?"Oppfølging registrert i uke "+p.followup.date.week:"Ingen dokumentert oppfølging"));
    }
    for(const lesson of review.lessons)add("p",lesson);
    add("small",review.limitation);
  }
  reviewPlayer.addEventListener("change",renderReview);
  reviewPanel.append(reviewTitle,reviewLabel,reviewResults);renderReview();details.append(reviewPanel);
  const consult=document.createElement("details");consult.dataset.managerConsultation="true";
  const consultTitle=document.createElement("summary");consultTitle.textContent="Helhetlig beslutningsvurdering";
  const consultLabel=document.createElement("label"), consultPlayer=document.createElement("select");
  consultLabel.textContent="Spiller: ";consultPlayer.setAttribute("aria-label","Spiller for helhetlig vurdering");
  const cp=document.createElement("option");cp.value="";cp.textContent="Velg spiller";consultPlayer.append(cp);
  for(const row of asArray(snapshot.evidence)){const o=document.createElement("option");o.value=row.playerId;o.textContent=row.name;consultPlayer.append(o);}
  consultLabel.append(consultPlayer);
  const minuteLabel=document.createElement("label"), minute=document.createElement("select");
  minuteLabel.textContent="Vurder kampdose: ";minute.setAttribute("aria-label","Kampdose for helhetlig vurdering");minuteLabel.append(minute);
  const consultResults=document.createElement("div");consultResults.dataset.managerConsultationResults="true";consultResults.setAttribute("aria-live","polite");
  const exportButton=document.createElement("button");exportButton.type="button";exportButton.textContent="Eksporter analysegrunnlag til lokal AHA";exportButton.disabled=true;
  const connection=document.createElement("details");connection.dataset.managerAhaConnection="true";
  const connectionTitle=document.createElement("summary");connectionTitle.textContent="Lokal AHA-forbindelse (prøve)";
  const consentNote=document.createElement("p");consentNote.textContent="Start AHA-tjenesten på samme enhet, med denne sidens opprinnelse godkjent. Bare når du trykker Analyser lokalt, sendes valgt spillers begrensede simulerte fakta til 127.0.0.1. Ingen navn, ID-er eller hele lagringsfilen sendes. Bruk bare en nettleser og side du stoler på.";
  const keyLabel=document.createElement("label"),key=document.createElement("input");
  keyLabel.textContent="Midlertidig AHA-nøkkel: ";key.type="password";key.maxLength=64;key.autocomplete="off";key.setAttribute("aria-label","Midlertidig AHA-nøkkel");keyLabel.append(key);
  const send=document.createElement("button");send.type="button";send.textContent="Analyser lokalt";send.disabled=true;
  const remote=document.createElement("div");remote.dataset.managerAhaResults="true";remote.setAttribute("aria-live","polite");
  let packet=null,activeRequest=null;
  let portableLoadVersion=0;
  const portablePanel=document.createElement("details");portablePanel.dataset.managerAhaPortable="true";
  const portableTitle=document.createElement("summary");portableTitle.textContent="AHA på enheten";
  const portableNote=document.createElement("p");portableNote.textContent="Den verifiserte AHA-spesialisten følger med spillet. Ingen modellfil, server eller tilgangsnøkkel er nødvendig. Vurderingene kjøres på enheten. Modellen er eksperimentell; motorstatus er alltid fasit. Du kan slå modellen av eller prøve en egen kompatibel forskningsfil.";
  const modelLabel=document.createElement("label"),modelFile=document.createElement("input");modelLabel.textContent="Lokal AHA-modell: ";modelFile.type="file";modelFile.accept=".json,application/json";modelFile.setAttribute("aria-label","Lokal AHA-modellfil");modelLabel.append(modelFile);
  const clearModel=document.createElement("button");clearModel.type="button";clearModel.textContent="Slå av lokal modell";
  const restoreModel=document.createElement("button");restoreModel.type="button";restoreModel.textContent="Bruk innebygd AHA-modell";
  const modelResult=document.createElement("div");modelResult.dataset.managerAhaPortableResults="true";modelResult.setAttribute("aria-live","polite");
  function renderPortable(){
    modelResult.replaceChildren();clearModel.disabled=!portableAhaModel;restoreModel.disabled=portableModelOrigin==="bundled"&&!!portableAhaModel;
    const add=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;modelResult.append(n);};
    if(!portableAhaModel){add("p","Ingen lokal modell lastet.");return;}
    add("strong",(portableModelOrigin==="bundled"?"Innebygd AHA-forskningsmodell":"Importert forskningsmodell")+" · "+portableAhaModel.parameters+" parametere");
    if(!packet){add("p","Velg en spiller for å vurdere registrerte løfter.");return;}
    const rows=diagnosePortablePromises(portableAhaModel,packet),labels={fulfilled:"Oppfylt",broken:"Brutt",active:"Åpent",expired:"Utløpt"};
    if(!rows.length)add("p","Ingen dokumenterte løfter i dette grunnlaget.");
    for(const row of rows)add("p","Løfte "+row.record+": "+labels[row.engineStatus]+" · "+(row.modelStatus==="agreement"?"Samsvar":row.modelStatus==="disagreement"?"Avvik – motorstatus beholdes":"Utenfor modellens grunnlag")+(row.prediction?" · modell: "+labels[row.prediction]:""));
    add("small","Lokal diagnose, ikke automatisk managerhandling eller generell språkmodell.");
  }
  modelFile.addEventListener("change",async()=>{
    const file=modelFile.files?.[0],version=++portableLoadVersion;modelFile.value="";
    if(!file)return;
    try{
      if(file.size>24000)throw Error("size");
      const model=readPortablePromiseModel(await file.text());
      if(version!==portableLoadVersion||!portablePanel.isConnected)return;
      portableAhaModel=model;portableModelOrigin="imported";renderPortable();
    }catch{if(version===portableLoadVersion&&portablePanel.isConnected){renderPortable();const n=document.createElement("p");n.textContent="Modellfilen kunne ikke valideres. Tidligere lokal modell er uendret.";modelResult.append(n);}}
  });
  clearModel.addEventListener("click",()=>{portableLoadVersion++;portableAhaModel=null;portableModelOrigin=null;renderPortable();});
  restoreModel.addEventListener("click",()=>{portableLoadVersion++;portableAhaModel=loadBundledPromiseModel();portableModelOrigin=portableAhaModel?"bundled":null;renderPortable();});
  portablePanel.append(portableTitle,portableNote,clearModel,restoreModel,modelLabel,modelResult);
  const updateSend=()=>{send.disabled=!packet||!validLocalAhaToken(key.value)||!!activeRequest;};
  function resetRemote(){
    if(activeRequest)activeRequest.abort();
    activeRequest=null;remote.replaceChildren();updateSend();
  }
  key.addEventListener("input",resetRemote);
  send.addEventListener("click",async()=>{
    if(!packet||!validLocalAhaToken(key.value)||activeRequest)return;
    const current=packet,request=new AbortController();
    activeRequest=request;updateSend();remote.textContent="Kontakter lokal AHA…";
    const timer=setTimeout(()=>request.abort(),8000);
    try{
      const result=await requestLocalAhaConsultation(current,key.value,{signal:request.signal});
      if(activeRequest!==request||packet!==current||!connection.isConnected)return;
      remote.replaceChildren();
      const add=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;remote.append(node);};
      add("strong","AHA bekreftet samme beslutningsgrunnlag");
      add("p",result.modelLoaded?"Eksperimentell nevralt trent spesialist er tilgjengelig.":"Tilkoblet uten nevralt trenet modell.");
      const labels={fulfilled:"Oppfylt",broken:"Brutt",active:"Åpent",expired:"Utløpt"};
      for(const row of result.records){
        const model=row.modelStatus==="agreement"?"Samsvar":row.modelStatus==="disagreement"?"Avvik – spillmotorens status beholdes":row.modelStatus==="outside_model_scope"?"Utenfor modellens grunnlag":"Modell ikke lastet";
        add("p","Løfte "+row.record+": "+labels[row.engineStatus]+" · "+model+(row.prediction?" · modell: "+labels[row.prediction]:""));
      }
      add("small","Ingen beslutninger er utført. Modellen er ikke en generell språkmodell.");
    }catch{
      if(activeRequest===request&&packet===current&&connection.isConnected)remote.textContent="Kunne ikke bekrefte lokal AHA. Kontroller at tjenesten kjører, at nøkkelen er riktig og at nettleseren tillater lokal tilkobling. Lokale FM-råd er uendret.";
    }finally{clearTimeout(timer);if(activeRequest===request){activeRequest=null;updateSend();}}
  });
  connection.append(connectionTitle,consentNote,keyLabel,send,remote);
  function renderConsultation(){
    consultResults.replaceChildren();packet=null;exportButton.disabled=true;resetRemote();
    const add=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;consultResults.append(node);};
    if(!consultPlayer.value){add("p","Velg en spiller for å vurdere fysisk tilstand, motivasjon, løfter og laggrunnlag sammen.");renderPortable();return;}
    packet=createManagerConsultation(snapshot,consultPlayer.value,minute.value===""?null:Number(minute.value));
    const result=assessManagerConsultation(packet);
    if(!result){add("p","For lite dokumentert grunnlag.");renderPortable();return;}
    const status={blocked:"Skadebegrensning",over_guidance:"Over anbefalt kampdose",insufficient_evidence:"Uavklart grunnlag",review:"Til manuell vurdering"};
    add("strong",status[result.status]);
    for(const f of result.findings)add("p",f.text+" · Grunnlag: "+f.source);
    if(result.unknown.length)add("p","Mangler: "+result.unknown.join(", "));
    add("small",result.limitation);exportButton.disabled=false;updateSend();renderPortable();
  }
  function chooseMinutes(){
    minute.replaceChildren();
    const none=document.createElement("option");none.value="";none.textContent="Ingen valgt kampdose";minute.append(none);
    const row=asArray(snapshot.evidence).find(r=>r.playerId===consultPlayer.value);
    const minutes=[...new Set([0,30,60,90,...asArray(row?.minuteComparison?.alternatives).map(a=>a.minutes)])].filter(n=>Number.isInteger(n)&&n>=0&&n<=90).sort((a,b)=>a-b);
    for(const n of minutes){const o=document.createElement("option");o.value=String(n);o.textContent=n+" minutter";minute.append(o);}
    minute.disabled=!consultPlayer.value;renderConsultation();
  }
  consultPlayer.addEventListener("change",chooseMinutes);minute.addEventListener("change",renderConsultation);
  exportButton.addEventListener("click",()=>{
    if(!packet)return;
    const blob=new Blob([JSON.stringify(packet,null,2)+"\n"],{type:"application/json"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="fm-aha-consultation.json";
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  const exportNote=document.createElement("small");exportNote.textContent="Eksporten er en lokal fil med begrensede simulerte fakta, uten spillernavn eller ID-er. Ingen automatisk opplasting eller ekstern analyse.";
  consult.append(consultTitle,consultLabel,minuteLabel,consultResults,exportButton,exportNote,connection,portablePanel);chooseMinutes();details.append(consult);
  const strategy=document.createElement("details");strategy.dataset.managerLineupAdvisor="true";
  const strategyTitle=document.createElement("summary");strategyTitle.textContent="Sammenlign alternative laguttak";
  const strategyNote=document.createElement("p");strategyNote.textContent="Prøv ett hypotetisk spillerbytte i startelleveren, med samme rolle, formasjon og kampplan. Ingen endringer gjennomføres.";
  const slotLabel=document.createElement("label"),slotSelect=document.createElement("select");
  slotLabel.textContent="Plass i startelleveren: ";slotSelect.setAttribute("aria-label","Plass for laguttakssammenligning");slotLabel.append(slotSelect);
  const candidateLabel=document.createElement("label"),candidateSelect=document.createElement("select");
  candidateLabel.textContent="Alternativ spiller: ";candidateSelect.setAttribute("aria-label","Alternativ spiller i laguttak");candidateLabel.append(candidateSelect);
  const compareButton=document.createElement("button");compareButton.type="button";compareButton.textContent="Beregn alternativt laguttak";
  const strategyResult=document.createElement("div");strategyResult.dataset.managerLineupResults="true";strategyResult.setAttribute("aria-live","polite");
  const available=getLineupAdvisorOptions(snapshot,lineupContext?.teamFit);
  const addOption=(select,value,label)=>{const o=document.createElement("option");o.value=value;o.textContent=label;select.append(o);};
  addOption(slotSelect,"","Velg plass");addOption(candidateSelect,"","Velg spiller");
  for(const s of available?.slots||[])addOption(slotSelect,s.slotId,s.position+" · "+s.name);
  for(const c of available?.candidates||[])addOption(candidateSelect,c.playerId,c.name);
  const clearStrategy=()=>{
    strategyResult.textContent=!available?"En gyldig startellever kreves.":!available.candidates.length?"Ingen andre spillere i aktiv tropp.":"Velg en plass og en alternativ spiller.";
    slotSelect.disabled=!available||!available.candidates.length;candidateSelect.disabled=slotSelect.disabled;
    compareButton.disabled=!available||!slotSelect.value||!candidateSelect.value;
  };
  slotSelect.addEventListener("change",clearStrategy);candidateSelect.addEventListener("change",clearStrategy);
  compareButton.addEventListener("click",()=>{
    if(!strategy.isConnected||compareButton.disabled)return;
    const r=compareLineupSwap({snapshot,teamFit:lineupContext?.teamFit,slotId:slotSelect.value,candidateId:candidateSelect.value,evaluate:lineupContext?.evaluate});
    strategyResult.replaceChildren();
    const add=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;strategyResult.append(n);};
    if(r.status!=="comparison"){add("p",r.reason);return;}
    const metricNames={teamScore:"Lagfit",balanceScore:"Balanse",widthScore:"Bredde",depthScore:"Dybde",buildUpScore:"Oppbygging",pressScore:"Press",restDefenseScore:"Sikringsspill"};
    add("strong",r.changed[0].name+" → "+r.changed[1].name);
    add("p","Individuell rollefit: "+r.fit.before+" → "+r.fit.after+"/100");
    for(const m of r.metrics)add("p",metricNames[m.key]+": "+m.before+" → "+m.after+" ("+(m.delta>0?"+":"")+m.delta+")");
    const load=x=>x.meanProjectedLoad===null?"Ufullstendig ("+x.projectionCoverage+"/11)":x.meanProjectedLoad+"/100";
    add("strong","Belastning ved hypotetiske 90 minutter per starter");
    add("p","Registrert skadet: "+r.before.blocked+" → "+r.after.blocked+" · Over anbefalt kampdose: "+r.before.overGuidance+" → "+r.after.overGuidance+" · Uavklart: "+r.before.unknown+" → "+r.after.unknown);
    add("p","Gjennomsnittlig beregnet belastning for startelleveren: "+load(r.before)+" → "+load(r.after)+". Gjennomsnittet gjelder ulike spillergrupper.");
    for(const c of r.changed){
      add("strong",c.name+" · "+c.before.minutes+" → "+c.after.minutes+" minutter");
      add("p","Anbefalt maksimal kampdose: "+(c.after.recommendedMinutes??"ukjent")+" · Motivasjonssignal: "+({concerned:"misnøye",steady:"stabil",content:"tilfreds"}[c.after.motivationBand]||"ukjent"));
      if(c.after.openPromises===null)add("p","Løftehistorikk: uavklart.");
      else for(const p of c.after.openPromises)add("p","Åpent løfte: "+p.remainingMinutes+" minutter gjenstår i "+p.remainingOpportunities+" tilgjengelige kampmuligheter. Valgt kampdose er hypotetisk; løftet er uendret.");
    }
    add("small",r.limitation);
  });
  const portfolioButton=document.createElement("button");portfolioButton.type="button";portfolioButton.textContent="Sammenlign strategiske startellevere";
  portfolioButton.disabled=!available||typeof lineupContext?.evaluate!=="function";
  const portfolioResult=document.createElement("div");portfolioResult.dataset.managerLineupPortfolio="true";portfolioResult.setAttribute("aria-live","polite");
  portfolioButton.addEventListener("click",()=>{
    if(!strategy.isConnected||portfolioButton.disabled)return;
    const r=buildLineupPortfolio({snapshot,teamFit:lineupContext?.teamFit,evaluate:lineupContext?.evaluate,opponentContext:lineupContext?.opponentContext});
    portfolioResult.replaceChildren();
    const add=(host,tag,t)=>{const n=document.createElement(tag);n.textContent=t;host.append(n);return n;};
    if(r.status!=="portfolio"){add(portfolioResult,"p",r.reason);return;}
    const names={sport:"Sportslig styrke",rotation:"Lavere startbelastning",followup:"Spilleroppfølging",balance:"Helhetlig balanse",opponent:"Motstandertilpasset lag"};
    const metrics={teamScore:"Lagfit",balanceScore:"Balanse",widthScore:"Bredde",depthScore:"Dybde",buildUpScore:"Oppbygging",pressScore:"Press",restDefenseScore:"Sikringsspill"};
    const load=x=>x.meanProjectedLoad===null?"ukjent ("+x.projectionCoverage+"/11 målt)":x.meanProjectedLoad+"/100";
    add(portfolioResult,"p",r.search.validAlternatives+" alternative startellevere kontrollert · "+r.search.twoChangeAlternatives+" med to bytter · "+r.search.withinGuidanceAlternatives+" innen fysisk veiledning. Avgrenset søk ("+r.search.evaluations+"/"+r.search.budget+" motorberegninger).");
    add(portfolioResult,"p","Nåværende lag: Lagfit "+r.current.teamScore+"/100 · Beregnet startbelastning "+load(r.current)+" · Skadde "+r.current.blocked+" · Uavklart "+r.current.unknown+" · Over anbefalt kampdose "+r.current.overGuidance+".");
    if(!r.profiles.length)add(portfolioResult,"p","Ingen dokumentert startellever innen fysisk veiledning funnet i dette avgrensede søket. Vurder kampdose og formasjon manuelt.");
    if(r.opponent){
      const o=r.opponent,panel=add(portfolioResult,"details","");panel.dataset.managerOpponentPortfolio="true";
      add(panel,"summary","Neste motstander: "+o.opponentName+" · "+(o.homeAway==="home"?"Hjemme":"Borte"));
      add(panel,"p","Kampplan: "+o.planName+". "+(o.style||"Spillestil ikke beskrevet."));
      add(panel,"p","Stilmodell fra spillets klubbprofil"+(o.era?" ("+o.era+")":"")+", ikke observert startellever eller bekreftet dagsform.");
      if(o.inPossessionShape)add(panel,"p","Med ball: "+o.inPossessionShape);
      if(o.outOfPossessionShape)add(panel,"p","Uten ball: "+o.outOfPossessionShape);
      if(o.strengths.length)add(panel,"p","Styrker: "+o.strengths.join("; "));
      if(o.weaknesses.length)add(panel,"p","Svakheter: "+o.weaknesses.join("; "));
      if(o.formationMatchup)add(panel,"p","Formasjonskunnskap: "+o.formationMatchup.summary);
      add(panel,"p",o.assessedAlternatives+" alternative XI med kampplanvurdering. "+(r.current.opponentAssessment?"Nåværende kampplanfordel: "+r.current.opponentAssessment.edge+" ("+r.current.opponentAssessment.verdict+").":"Nåværende kampplanfordel er uavklart."));
      if(!r.profiles.some(p=>p.profile==="opponent"))add(panel,"p","Ingen verifisert motstandertilpasset startellever innen fysisk veiledning.");
    }else add(portfolioResult,"p","Motstandertilpasning utilgjengelig: aktiv terminfestet klubbprofil eller kampplan mangler eller kunne ikke valideres.");
    const grouped=new Map();
    for(const p of r.profiles){const g=grouped.get(p.alternative.key)||{labels:[],alternative:p.alternative};g.labels.push(names[p.profile]);grouped.set(p.alternative.key,g);}
    for(const g of grouped.values()){
      const x=g.alternative,entry=add(portfolioResult,"details","");entry.dataset.managerPortfolioOption="true";
      add(entry,"summary",g.labels.join(" · ")+" — "+(x.changes.length?x.changes.length+" endringer":"Behold nåværende XI"));
      add(entry,"p","Lagfit "+x.teamScore+"/100 · Svakeste taktiske verdi "+x.weakest+"/100 · Startbelastning "+load(x)+".");
      if(x.opponentAssessment&&r.current.opponentAssessment){
        const a=x.opponentAssessment,b=r.current.opponentAssessment;
        add(entry,"p","Kampplanfordel mot neste motstander: "+b.edge+" → "+a.edge+" · "+a.verdict+". Motorpoeng, ikke mål eller vinnersjanse.");
        for(const p of a.opportunities)add(entry,"p",p.label+": "+(p.metricValue??"ukjent")+" / terskel "+p.threshold+" · "+({ready:"dekning",gap:"mangler dekning",unknown:"uavklart"}[p.readiness]||p.readiness));
        for(const c of a.combinations)add(entry,"p",c.label+": "+({ready:"samspill med dekning",partial:"delvis dekning",countered:"motgrep",unknown:"ukjent",unknown_counter:"ukjent motgrep"}[c.status]||c.status)+" · "+c.readyCount+" ledd klare.");
        for(const n of a.notes)add(entry,"p",n);
      }
      for(const c of x.changes)add(entry,"p",c.position+": "+c.from+" → "+c.to);
      for(const [key,label] of Object.entries(metrics))add(entry,"p",label+": "+r.current.metrics[key]+" → "+x.metrics[key]);
      add(entry,"p","Dokumentert rolleoppfølging: "+x.developmentPlayers+" spillere · Mulig dekning av åpne spilletidsløfter: "+x.promisePlayers+" spillere · Historikkgrunnlag "+x.historyCoverage+"/11.");
      add(entry,"p","Motivasjonssignal: "+x.concernedPlayers+" med dokumentert misnøye av "+x.motivationCoverage+" observerte startere.");
      const list=add(entry,"ol","");for(const s of x.lineup)add(list,"li",s.position+" · "+s.name+" · Rollefit "+s.fit+"/100");
    }
    if(!r.profiles.some(p=>p.profile==="followup"))add(portfolioResult,"p","Eget oppfølgingsalternativ mangler: ingen relevante, fullstendig dokumenterte oppfølgingsbehov blant de rangerbare lagene.");
    add(portfolioResult,"small",r.balanceUsesHistory?"Balanse: 40 % lagfit, 25 % svakeste taktiske verdi, 25 % lav startbelastning, 10 % oppfølgingsindikator.":"Balanse: 45 % lagfit, 25 % svakeste taktiske verdi, 30 % lav startbelastning. Oppfølging utelatt ved ufullstendig historikk.");
    add(portfolioResult,"small",r.limitation);
  });
  const rotationPanel=document.createElement("details");rotationPanel.dataset.managerRotationAdvisor="true";
  const rotationTitle=document.createElement("summary");rotationTitle.textContent="Planlegg rotasjon over flere kamper";
  const rotationNote=document.createElement("p");rotationNote.textContent="Vurder de neste to eller tre serierundene samlet. Hypotetiske 90-minutters uttak, med beregnet restitusjon mellom kampene. Ingen endringer lagres.";
  const horizonLabel=document.createElement("label"),horizon=document.createElement("select");
  horizonLabel.textContent="Antall kamper: ";horizon.setAttribute("aria-label","Antall kamper i rotasjonsplan");horizonLabel.append(horizon);
  const context=lineupContext?.rotationContext,fixtures=Array.isArray(context?.fixtures)?context.fixtures:[];
  for(const n of [2,3])if(fixtures.length>=n)addOption(horizon,String(n),n+" kamper");
  if(fixtures.length>=3)horizon.value="3";
  const rotationButton=document.createElement("button");rotationButton.type="button";rotationButton.textContent="Beregn rotasjonsplaner";
  rotationButton.disabled=!available||typeof lineupContext?.evaluate!=="function"||fixtures.length<2||fixtures[0]?.isCurrent!==true;
  horizon.disabled=rotationButton.disabled;
  const rotationResult=document.createElement("div");rotationResult.dataset.managerRotationResults="true";rotationResult.setAttribute("aria-live","polite");
  if(rotationButton.disabled)rotationResult.textContent="En gyldig startellever og minst to kommende, sammenhengende serierunder kreves.";
  horizon.addEventListener("change",()=>rotationResult.replaceChildren());
  rotationButton.addEventListener("click",()=>{
    if(!rotationPanel.isConnected||rotationButton.disabled)return;
    const r=buildRotationPlans({...context,fixtures:fixtures.slice(0,Number(horizon.value)),snapshot,teamFit:lineupContext.teamFit,evaluate:lineupContext.evaluate});
    rotationResult.replaceChildren();
    const add=(host,tag,t)=>{const n=document.createElement(tag);n.textContent=t;host.append(n);return n;};
    if(r.status!=="rotation"){add(rotationResult,"p",r.reason);return;}
    const names={sport:"Sportslig plan",rotation:"Belastningsplan",balance:"Balanseløsning",opponent:"Motstandertilpasset plan"};
    add(rotationResult,"p",r.search.candidateCount+" kontrollerte startellevere · "+r.search.expanded+" scenariooverganger undersøkt · "+r.search.completedMatches+"/"+r.search.requestedMatches+" runder med gyldig plan.");
    add(rotationResult,"p","Fysisk grunnlag: "+r.coverage.knownConditions+"/"+r.coverage.activePlayers+" spillere. "+r.coverage.candidatePlayers+" spillere inngår i kandidatlagene.");
    add(rotationResult,"p","Antatt kampintensitet "+r.assumptions.matchIntensity+" · treningsintensitet "+r.assumptions.trainingIntensity+" · én ukes restitusjon mellom kampene.");
    const stats=x=>"Lagfit i snitt "+x.meanTeamScore+"/100 · Belastning etter kamp i snitt "+x.meanPostMatchStarterLoad+"/100 · Høyeste belastning "+x.peakPostMatchStarterLoad+"/100 · "+x.highLoadAppearances+" starter med belastning ≥ "+r.assumptions.highLoadThreshold+" etter kamp · "+x.uniqueStarters+" ulike spillere.";
    if(r.fixedLineup)add(rotationResult,"p","Referanse – samme XI hver kamp: "+stats(r.fixedLineup));
    else add(rotationResult,"p","Referanse – samme XI hver kamp: ikke gjennomførbar innen dokumentert fysisk veiledning (runde "+r.fixedBlockedRound+").");
    if(!r.fullOpponentCoverage)add(rotationResult,"p","Motstandertilpasset rangering utelatt fordi minst én kamp mangler validert kampplangrunnlag.");
    if(!r.profiles.length)add(rotationResult,"p","Ingen fullstendig plan funnet innen avgrenset søk og fysisk veiledning. Vurder innbyttere eller annen formasjon manuelt.");
    const groups=new Map();
    for(const p of r.profiles){const g=groups.get(p.plan.key)||{labels:[],plan:p.plan};g.labels.push(names[p.profile]);groups.set(p.plan.key,g);}
    for(const g of groups.values()){
      const x=g.plan,entry=add(rotationResult,"details","");entry.dataset.managerRotationOption="true";
      add(entry,"summary",g.labels.join(" · "));
      add(entry,"p",stats(x));
      add(entry,"p",x.plannedMinutes+" planlagte spillerminutter · "+x.playersWithOpenPromisesUsed+" spillere med registrerte åpne løfter får planlagt kampbruk. Løftene er uendret.");
      if(x.totalOpponentEdge!==null)add(entry,"p","Samlet kampplanfordel: "+x.totalOpponentEdge+" motorpoeng (ikke mål eller vinnersjanse).");
      for(const m of x.matches){
        const match=add(entry,"details","");match.dataset.managerRotationMatch="true";
        add(match,"summary","Runde "+m.round+" · "+m.opponentName+" · "+(m.homeAway==="home"?"Hjemme":"Borte"));
        add(match,"p","Lagfit "+m.teamScore+"/100 · belastning i snitt "+m.meanPostMatchStarterLoad+"/100"+(m.opponentEdge===null?"":" · kampplanfordel "+m.opponentEdge));
        const list=add(match,"ol","");
        for(const p of m.lineup)add(list,"li",p.position+" · "+p.name+" · belastning "+p.beforeLoad+" → "+p.afterLoad);
      }
      const playerDetails=add(entry,"details","");add(playerDetails,"summary","Samlet kampbruk per spiller");
      for(const p of x.playerMinutes)add(playerDetails,"p",p.name+" · "+p.minutes+" min · "+p.initialLoad+" → "+(p.finalLoad??"ukjent")+"/100"+(p.openPromise?" · åpent løfte":""));
    }
    add(rotationResult,"small","Balanseløsning: 55 % lagfit og 45 % lav gjennomsnittlig startbelastning. Belastningsplanen prioriterer færre starter med høy belastning, deretter lavere toppbelastning.");
    add(rotationResult,"small",r.limitation);
  });
  rotationPanel.append(rotationTitle,rotationNote,horizonLabel,rotationButton,rotationResult);
  strategy.append(strategyTitle,strategyNote,slotLabel,candidateLabel,compareButton,strategyResult,portfolioButton,portfolioResult,rotationPanel);clearStrategy();details.append(strategy);
  const development=document.createElement("details");development.dataset.managerDevelopmentAdvisor="true";
  const developmentTitle=document.createElement("summary");developmentTitle.textContent="Individuell utviklingsplan";
  const developmentIntro=document.createElement("p");developmentIntro.textContent="Prioriter individuell trening, restitusjon og opptrening. Se betinget rollefortrolighet over tre uker uten å endre karrieren.";
  const developmentButton=document.createElement("button");developmentButton.type="button";developmentButton.textContent="Vurder spillerutvikling";
  developmentButton.disabled=!lineupContext?.developmentContext;
  const developmentResult=document.createElement("div");developmentResult.dataset.managerDevelopmentResults="true";developmentResult.setAttribute("aria-live","polite");
  if(developmentButton.disabled)developmentResult.textContent="Individuelt treningsgrunnlag er ikke tilgjengelig.";
  developmentButton.addEventListener("click",()=>{
    if(!development.isConnected||developmentButton.disabled)return;
    const r=buildPlayerDevelopmentAdvice({...lineupContext.developmentContext,snapshot,teamFit:lineupContext.teamFit});
    developmentResult.replaceChildren();
    const add=(host,tag,t)=>{const n=document.createElement(tag);n.textContent=t;host.append(n);return n;};
    if(r.status!=="development"){add(developmentResult,"p",r.reason);return;}
    add(developmentResult,"p",r.capacity.total+" treningsplasser · "+r.capacity.reserved+" allerede disponert · "+r.capacity.free+" ledige · "+r.capacity.proposed+" foreslått.");
    add(developmentResult,"p","Dokumentert grunnlag: fysisk tilstand "+r.coverage.physical+"/"+r.coverage.active+" · rolle "+r.coverage.role+"/"+r.coverage.active+" · beslutningshistorikk "+r.coverage.history+"/"+r.coverage.active+".");
    if(r.capacity.overCapacity)add(developmentResult,"p","Eksisterende tildelinger overskrider kapasiteten; ingen nye plasser foreslås.");
    const chosen=new Set(r.proposedPlayerIds);
    if(chosen.size){
      add(developmentResult,"h4","Prioritert individuell oppfølging");
      for(const p of r.players.filter(p=>chosen.has(p.playerId)))add(developmentResult,"p",p.name+" · "+p.proposal.trackName+" · "+p.reason);
    }else add(developmentResult,"p","Ingen nye tildelinger foreslås innenfor tilgjengelig kapasitet og dokumentert grunnlag.");
    const label=add(developmentResult,"label","Spiller: "),select=add(label,"select","");
    select.setAttribute("aria-label","Spiller i utviklingsplan");
    for(const p of r.players)addOption(select,p.playerId,p.name);
    const individual=add(developmentResult,"div","");individual.dataset.managerDevelopmentPlayer="true";
    const renderPlayer=()=>{
      individual.replaceChildren();
      const p=r.players.find(x=>x.playerId===select.value);if(!p)return;
      add(individual,"h4",p.name);
      add(individual,"p",p.reason||"Ingen ny vurdering.");
      if(p.physicalKnown)add(individual,"p","Belastning "+p.load+"/100 · motorens anbefalte kampminutter "+p.recommendedMinutes+".");
      if(p.role)add(individual,"p",p.role.name+" · rollefortrolighet "+p.role.familiarity.value+"/100 · "+p.role.familiarity.label+".");
      if(p.scheduled)add(individual,"p","Eksisterende tildeling: "+(p.scheduled.trackName||p.scheduled.trackId)+". Beholdes uendret.");
      if(p.proposal){
        const x=p.proposal;
        add(individual,"p",(chosen.has(p.playerId)?"Prioritert forslag: ":"Mulig tiltak: ")+x.trackName+" · belastning "+(x.loadDelta>0?"+":"")+x.loadDelta+" · stabsstøtte "+x.staffSupport+".");
        if(x.familiarityGain)add(individual,"p","Beregnet rolletreningsbidrag: +"+x.familiarityGain+".");
        if(x.rehabWeeks)add(individual,"p","Motorens opptreningseffekt: "+x.rehabWeeks+" ekstra uke(r) reduksjon i registrert skadeperiode, dersom tiltaket gjennomføres.");
      }
      const h=p.history;
      add(individual,"p",h.currentPlans===null?"Rolletreningshistorikk ikke dokumentert.":h.currentPlans+" registrerte rolleplaner denne sesongen · "+h.followups+" dokumenterte oppfølginger · "+h.pending+" uten dokumentert oppfølging.");
      if(h.openPromises===null)add(individual,"p","Spilletidsløfter: grunnlag ikke dokumentert.");
      else for(const promise of h.openPromises)add(individual,"p","Åpent løfte: "+promise.remainingMinutes+" minutter gjenstår over "+promise.remainingOpportunities+" tilgjengelige kampmuligheter. Ingen endring av løftet.");
      if(h.previous)add(individual,"p","Tidligere sesonger: "+h.previous.decisions+" managersvar · "+h.previous.developmentCompleted+" dokumenterte utviklingsoppfølginger.");
      if(p.projection){
        const x=p.projection;
        add(individual,"h4","Betinget treukersscenario");
        add(individual,"p","Start: "+x.start+"/100 · antatt "+x.scenarioMinutesPerWeek+" kampminutter per uke i eksisterende uttak.");
        for(let i=0;i<x.comparableWeeks;i++){
          const a=x.trained[i],b=x.reference[i];
          add(individual,"p","Uke "+a.week+": rollefortrolighet "+b.roleFamiliarity+" uten ekstra rolletrening / "+a.roleFamiliarity+" med rolletrening · belastning "+b.load+" / "+a.load+".");
        }
        if(x.extraFamiliarity!==null)add(individual,"p","Beregnet ekstra rollefortrolighet: +"+x.extraFamiliarity+" etter "+x.comparableWeeks+" sammenlignbare uker.");
        if(x.comparableWeeks<3)add(individual,"p","Scenarioet stopper før tre uker på grunn av fysisk veiledning eller rådgivningsgrensen.");
      }
    };
    select.addEventListener("change",renderPlayer);renderPlayer();
    add(developmentResult,"small",r.limitation);
  });
  development.append(developmentTitle,developmentIntro,developmentButton,developmentResult);details.append(development);
  const careerPanel=document.createElement("details");careerPanel.dataset.managerCareerReview="true";
  const careerAdd=(host,tag,t)=>{const n=document.createElement(tag);n.textContent=t;host.append(n);return n;};
  careerAdd(careerPanel,"summary","Karriereevaluering · 11.4");
  careerAdd(careerPanel,"p","Lagre et beregnet råd for de neste inntil tre kampene, og sammenlign med registrert kampbruk etterpå. Kun lokal lagring når du velger det.");
  const careerList=careerAdd(careerPanel,"div","");careerList.dataset.managerCareerCheckpoints="true";careerList.setAttribute("aria-live","polite");
  const contextNow=()=>{try{return lineupContext?.getCareerReviewContext?.()??null;}catch{return null;}};
  function refreshCareerReview(){
    careerList.replaceChildren();
    const c=contextNow();
    if(!c||c.careerId!==careerId){careerAdd(careerList,"p","Aktiv ligakarriere kreves.");return;}
    let records=[];
    try{records=readCareerCheckpoints(localStorage,careerId);}catch{careerAdd(careerList,"p","Lokal lagring er ikke tilgjengelig.");return;}
    if(!records.length){careerAdd(careerList,"p","Ingen lagrede kontrollpunkter.");return;}
    for(const r of records.slice().reverse()){
      const item=careerAdd(careerList,"details","");careerAdd(item,"summary","Sesong "+r.asOf.season+" · runde "+r.fixtures[0].round+"–"+r.fixtures.at(-1).round);
      const report=careerAdd(item,"div","");
      const review=careerAdd(item,"button","Evaluer registrert kampbruk");review.type="button";
      review.addEventListener("click",()=>{
        if(!item.isConnected)return;
        const outcome=evaluateCareerCheckpoint(r,contextNow());report.replaceChildren();
        if(outcome.status==="pending"){careerAdd(report,"p",outcome.played+"/"+outcome.requested+" planlagte kamper registrert.");return;}
        if(outcome.status!=="review"){careerAdd(report,"p",outcome.reason);return;}
        careerAdd(report,"p",outcome.coverage.known+"/"+outcome.coverage.total+" sammenlignbare spillere · "+outcome.coveredPlanned+" planlagte / "+outcome.coveredActual+" registrerte minutter for disse.");
        for(const lesson of outcome.lessons)careerAdd(report,"p",lesson.text);
        for(const p of outcome.players.slice().sort((a,b)=>Math.abs(b.minuteDelta)-Math.abs(a.minuteDelta)))careerAdd(report,"p",p.name+" · "+p.plannedMinutes+" → "+p.actualMinutes+" min · nåværende belastning "+p.currentLoad+"/100.");
        careerAdd(report,"small",outcome.limitation);
        const retain=careerAdd(report,"button","Behold evalueringen som erfaring");retain.type="button";
        const message=careerAdd(report,"p","");message.setAttribute("aria-live","polite");
        retain.addEventListener("click",()=>{
          if(!report.isConnected)return;
          try{const result=saveCareerExperience(localStorage,{record:r,context:contextNow()});
            message.textContent=result.status==="saved"?"Erfaring lagret lokalt.":result.reason;refreshExperiences();}catch{message.textContent="Lokal lagring er ikke tilgjengelig.";}
        });
      });
      const remove=careerAdd(item,"button","Fjern dette kontrollpunktet");remove.type="button";
      remove.addEventListener("click",()=>{if(item.isConnected&&contextNow()?.careerId===careerId){try{removeCareerCheckpoint(localStorage,careerId,r.seasonKey,r.key);}catch{}refreshCareerReview();}});
    }
  }
  function attachCareerCheckpoint(host,advice){
    const save=careerAdd(host,"button","Lagre råd for karriereevaluering");save.type="button";
    save.disabled=!contextNow()||contextNow()?.careerId!==careerId;
    const msg=careerAdd(host,"p","");msg.setAttribute("aria-live","polite");
    save.addEventListener("click",()=>{
      if(!host.isConnected||save.disabled)return;
      const c=contextNow();
      if(c?.careerId!==careerId||c?.asOf.season!==snapshot.asOf?.season||c?.asOf.week!==snapshot.asOf?.week||c?.asOf.day!==snapshot.asOf?.day){msg.textContent="Karrieren har endret seg. Beregn rådet på nytt.";return;}
      const r=createCareerCheckpoint({advice,context:c});
      if(r.status!=="checkpoint"){msg.textContent=r.reason;return;}
      try{const result=saveCareerCheckpoint(localStorage,r.record);msg.textContent=result.status==="saved"?"Rådet er lagret lokalt for senere evaluering.":result.reason;refreshCareerReview();}catch{msg.textContent="Lokal lagring er ikke tilgjengelig.";}
    });
  }
  const experiencePanel=document.createElement("details");experiencePanel.dataset.managerExperienceAdvisor="true";
  careerAdd(experiencePanel,"summary","Erfaringsbasert rådgiver · 11.5");
  careerAdd(experiencePanel,"p","Bruk eksplisitt beholdte evalueringer som ekstra vurderingsgrunnlag. Ingen automatisk endring av karriere eller modell.");
  const experienceList=careerAdd(experiencePanel,"div","");experienceList.dataset.managerExperienceList="true";
  const experienceResult=careerAdd(experiencePanel,"div","");experienceResult.dataset.managerExperienceResult="true";experienceResult.setAttribute("aria-live","polite");
  function refreshExperiences(){
    experienceList.replaceChildren();experienceResult.replaceChildren();
    const c=contextNow();if(!c||c.careerId!==careerId){careerAdd(experienceList,"p","Aktiv ligakarriere kreves.");return;}
    let records=[];try{records=readCareerExperiences(localStorage,careerId);}catch{}
    const priorities=buildExperiencePriorities(records,c);
    if(priorities.status==="priorities")careerAdd(experienceList,"p",priorities.usedExperiences+" sammenlignbare erfaringer · "+priorities.signals.length+" spillere med ekstra vurderingsbehov.");
    if(!records.length)careerAdd(experienceList,"p","Ingen beholdte erfaringer.");
    for(const e of records){
      const row=careerAdd(experienceList,"div","");careerAdd(row,"p","Sesong "+e.asOf.season+" · runde "+e.fixtures[0].round+"–"+e.fixtures.at(-1).round);
      const archive=careerAdd(row,"button","Arkiver erfaring i karrierehukommelsen");archive.type="button";
      archive.disabled=e.seasonKey!==c.seasonKey;
      const archiveMessage=careerAdd(row,"p","");archiveMessage.setAttribute("aria-live","polite");
      archive.addEventListener("click",()=>{
        if(!row.isConnected||archive.disabled)return;
        try{const result=archiveCareerExperience(localStorage,{context:contextNow(),seasonKey:e.seasonKey,checkpointKey:e.checkpointKey});
          archiveMessage.textContent=result.status==="saved"?"Erfaring arkivert.":result.reason;refreshCareerMemory();}catch{archiveMessage.textContent="Lokal lagring er ikke tilgjengelig.";}
      });
      const remove=careerAdd(row,"button","Fjern erfaring");remove.type="button";remove.addEventListener("click",()=>{if(row.isConnected&&contextNow()?.careerId===careerId){try{removeCareerExperience(localStorage,careerId,e.seasonKey,e.checkpointKey);}catch{}refreshExperiences();}});
    }
  }
  const experienceButton=careerAdd(experiencePanel,"button","Sammenlign laguttak med og uten erfaring");experienceButton.type="button";
  experienceButton.disabled=!lineupContext||!contextNow();
  experienceButton.addEventListener("click",()=>{
    if(!experiencePanel.isConnected||experienceButton.disabled)return;
    experienceResult.replaceChildren();
    const c=contextNow();if(c?.careerId!==careerId){careerAdd(experienceResult,"p","Karrieregrunnlaget er endret.");return;}
    let records=[];try{records=readCareerExperiences(localStorage,careerId);}catch{}
    const r=buildExperienceCampaignAdvice({experiences:records,context:c,snapshot,teamFit:lineupContext.teamFit,evaluate:lineupContext.evaluate,
      rotationContext:lineupContext.rotationContext,developmentContext:lineupContext.developmentContext,horizon:fixtures.length>=3?3:2});
    if(r.status!=="experience_advice"){careerAdd(experienceResult,"p",r.reason);return;}
    careerAdd(experienceResult,"p",r.priorities.usedExperiences+" erfaringer · "+r.changedRounds+" endrede laguttak i "+r.comparableRounds+" felles runder.");
    for(const p of r.priorities.signals){const name=snapshot.evidence.find(x=>x.playerId===p.playerId)?.name??p.playerId;careerAdd(experienceResult,"p",name+" · "+p.minuteDelta+" flere registrerte minutter enn planlagt · belastning "+p.load+"/100.");}
    for(const [i,w] of r.revised.weeks.slice(0,r.comparableRounds).entries()){
      const a=r.reference.weeks[i];careerAdd(experienceResult,"p","Runde "+w.round+" · lagfit "+a.selection.teamScore+" → "+w.selection.teamScore+" · belastning "+a.selection.meanPostMatchLoad+" → "+w.selection.meanPostMatchLoad);
    }
    careerAdd(experienceResult,"small",r.priorities.limitation+" "+r.limitation);
  });
  refreshCareerReview();refreshExperiences();
  const integrated=document.createElement("details");integrated.dataset.managerStrategicAdvisor="true";
  const integratedTitle=document.createElement("summary");integratedTitle.textContent="Helhetlig AI-manager · 11.0";
  const integratedIntro=document.createElement("p");integratedIntro.textContent="Samle taktikk, motstandere, rotasjon, individuell trening og dokumentert spilleroppfølging i én vurdering.";
  const integratedButton=document.createElement("button");integratedButton.type="button";integratedButton.textContent="Lag helhetlig strategisk vurdering";
  integratedButton.disabled=!lineupContext;
  const integratedResult=document.createElement("div");integratedResult.dataset.managerStrategicResults="true";integratedResult.setAttribute("aria-live","polite");
  integratedButton.addEventListener("click",()=>{
    if(!integrated.isConnected||integratedButton.disabled)return;
    const r=buildStrategicManagerAdvice({snapshot,teamFit:lineupContext.teamFit,evaluate:lineupContext.evaluate,
      rotationContext:lineupContext.rotationContext,developmentContext:lineupContext.developmentContext,
      horizon:fixtures.length>=3?3:2});
    integratedResult.replaceChildren();
    const add=(host,tag,t)=>{const n=document.createElement(tag);n.textContent=t;host.append(n);return n;};
    if(r.status==="unavailable"){add(integratedResult,"p",r.reason);return;}
    add(integratedResult,"p","Dokumentert grunnlag: fysisk "+r.coverage.physical+"/"+r.coverage.active+" · motivasjon "+r.coverage.psychology+"/"+r.coverage.active+" · historikk "+r.coverage.history+"/"+r.coverage.active+".");
    for(const warning of r.warnings)add(integratedResult,"p",warning);
    if(r.plan){
      add(integratedResult,"h4","Balansert kampplan");
      add(integratedResult,"p",r.plan.plannedMinutes+" planlagte spillerminutter · lagfit "+r.plan.meanTeamScore+"/100 · gjennomsnittlig startbelastning etter kamp "+r.plan.meanPostMatchStarterLoad+"/100.");
      for(const m of r.plan.matches)add(integratedResult,"p","Runde "+m.round+" · "+m.opponentName+" · lagfit "+m.teamScore+"/100"+(m.opponentEdge===null?"":" · kampplanfordel "+m.opponentEdge));
      const labels={teamScore:"Lagfit",balanceScore:"Balanse",widthScore:"Bredde",depthScore:"Dybde",buildUpScore:"Oppbygging",pressScore:"Press",restDefenseScore:"Sikringsspill"};
      if(r.tactics){const t=add(integratedResult,"details","");add(t,"summary","Taktiske delmål i første kamp");for(const m of r.tactics)add(t,"p",labels[m.key]+" · "+m.current+" → "+m.planned);}
      const choices=add(integratedResult,"details","");add(choices,"summary","Andre prioriteringer");
      for(const x of r.alternatives)add(choices,"p",({sport:"Sportslig",rotation:"Belastning",balance:"Balanse",opponent:"Motstander"})[x.profile]+" · lagfit "+x.meanTeamScore+" · belastning "+x.meanPostMatchStarterLoad+(x.totalOpponentEdge===null?"":" · kampplanfordel "+x.totalOpponentEdge));
    }
    if(r.capacity)add(integratedResult,"p",r.capacity.proposed+" forslag til trening innen "+r.capacity.free+" ledige plasser. Eksisterende tildelinger beholdes.");
    add(integratedResult,"h4","Spillere med oppfølgingsbehov");
    const labels={missing_physical:"Fysisk grunnlag mangler",injury:"Registrert skade",limited_minutes:"Begrenset kampdose",documented_motivation:"Dokumentert misnøye",open_promise:"Åpent spilletidsløfte",development_followup:"Rolleplan uten dokumentert oppfølging",joint_training_review:"Kamp og individuell trening må samordnes",different_projection_usage:"Rolleprognosens kampbruk avviker fra rotasjonen"};
    for(const p of r.players.filter(p=>p.reviewReasons.length||p.proposedTraining||p.existingTraining)){
      const item=add(integratedResult,"details","");add(item,"summary",p.name+(p.plannedMinutes===null?"":" · "+p.plannedMinutes+" planlagte min"));
      for(const reason of p.reviewReasons)add(item,"p",labels[reason]);
      if(p.proposedTraining)add(item,"p","Separat treningsforslag: "+p.proposedTraining.trackName);
      if(p.existingTraining)add(item,"p","Eksisterende trening: "+(p.existingTraining.trackName||p.existingTraining.trackId));
      for(const promise of p.openPromises??[])add(item,"p",promise.remainingMinutes+" minutter gjenstår i registrert løfte; oppfyllelse er ikke simulert.");
    }
    add(integratedResult,"small",r.limitation);
    const coupled=buildCoupledCampaignAdvice({snapshot,teamFit:lineupContext.teamFit,evaluate:lineupContext.evaluate,
      rotationContext:lineupContext.rotationContext,developmentContext:lineupContext.developmentContext,horizon:fixtures.length>=3?3:2});
    const joint=add(integratedResult,"details","");joint.dataset.managerCoupledCampaign="true";
    add(joint,"summary","Samordnet kamp og individuell trening · 11.1");
    if(coupled.status!=="coupled")add(joint,"p",coupled.reason);
    else{
      add(joint,"p",coupled.comparableRounds+"/"+coupled.horizon+" sammenlignbare runder · "+coupled.coverage.known+"/"+coupled.coverage.active+" spillere med samsvarende grunnlag.");
      add(joint,"p","Eksisterende trening i begge scenarioer; ekstra forslag i det ene. "+coupled.capacity+" plasser per uke.");
      for(const arm of [{label:"Kun eksisterende trening",data:coupled.reference},{label:"Med ekstra forslag",data:coupled.withExtra}]){
        const panel=add(joint,"details","");add(panel,"summary",arm.label+" · "+arm.data.completedRounds+" runder");
        for(const w of arm.data.weeks){
          add(panel,"p","Runde "+w.round+" · "+w.applied.length+" gjennomførte individuelle økter · "+w.skipped.length+" utsatte eller avviste forslag.");
          for(const a of w.applied){const p=w.players.find(x=>x.playerId===a.playerId);add(panel,"p",p.name+" · "+a.trackId+" · belastning "+p.before.load+" → "+p.postMatch.load+" → "+p.afterRecovery.load+" → "+p.after.load);}
        }
        if(arm.data.blocked)add(panel,"p","Stopp før runde "+arm.data.blocked.round+": planlagt kampdose overskrider fysisk veiledning.");
      }
      const affected=coupled.comparisons.filter(p=>p.loadDelta!==0||p.reference.injuryWeeks!==p.withExtra.injuryWeeks||p.reference.returnWeeks!==p.withExtra.returnWeeks||p.roles.some(x=>x.reference!==x.withExtra));
      for(const p of affected){
        add(joint,"p",p.name+" · belastning uten/med ekstra forslag "+p.reference.load+" / "+p.withExtra.load+" · skadeuker "+p.reference.injuryWeeks+" / "+p.withExtra.injuryWeeks);
        for(const x of p.roles.filter(x=>x.reference!==x.withExtra))add(joint,"p",x.roleId+" · rollefortrolighet "+x.reference+" / "+x.withExtra);
      }
      add(joint,"small",coupled.limitation);
    }
    const adaptivePanel=add(integratedResult,"details","");adaptivePanel.dataset.managerAdaptiveCampaign="true";
    add(adaptivePanel,"summary","Dynamisk laguttak · 11.2");
    add(adaptivePanel,"p","Sammenlign fast og revidert kampplan med samme treningsregler.");
    const adaptiveButton=add(adaptivePanel,"button","Beregn dynamisk laguttak");adaptiveButton.type="button";
    const adaptiveResult=add(adaptivePanel,"div","");adaptiveResult.dataset.managerAdaptiveResults="true";adaptiveResult.setAttribute("aria-live","polite");
    adaptiveButton.addEventListener("click",()=>{
      if(!adaptivePanel.isConnected)return;
      const a=buildAdaptiveCampaignAdvice({snapshot,teamFit:lineupContext.teamFit,evaluate:lineupContext.evaluate,
        rotationContext:lineupContext.rotationContext,developmentContext:lineupContext.developmentContext,horizon:fixtures.length>=3?3:2});
      adaptiveResult.replaceChildren();
      if(a.status!=="adaptive"){add(adaptiveResult,"p",a.reason);return;}
      add(adaptiveResult,"p",a.candidatePool+" motorverifiserte lagalternativer · "+a.comparableRounds+"/"+a.horizon+" sammenlignbare runder.");
      add(adaptiveResult,"p","Fast plan: "+a.reference.completedRounds+" runder · Revidert plan: "+a.revised.completedRounds+" runder.");
      for(const w of a.revised.weeks){
        const p=add(adaptiveResult,"details","");p.dataset.managerAdaptiveRound="true";
        add(p,"summary","Runde "+w.round+" · "+w.selection.changes+" endringer fra opprinnelig plan");
        const b=a.reference.weeks.find(x=>x.fixtureId===w.fixtureId)?.selection;
        add(p,"p","Lagfit "+(b?b.teamScore+" → ":"")+w.selection.teamScore+" · startbelastning etter kamp "+(b?b.meanPostMatchLoad+" → ":"")+w.selection.meanPostMatchLoad+" · rollefortrolighet "+(b?b.familiarity+" → ":"")+w.selection.familiarity);
        add(p,"p",w.selection.eligibleCandidates+" fysisk mulige alternativer"+(w.selection.opponentEdge===null?"":" · kampplanfordel "+w.selection.opponentEdge));
        const list=add(p,"ol","");for(const s of w.selection.lineup)add(list,"li",s.position+" · "+s.name);
      }
      if(a.revised.blocked)add(adaptiveResult,"p","Ingen verifisert XI innen fysisk veiledning før runde "+a.revised.blocked.round+".");
      if(a.reference.blocked)add(adaptiveResult,"p","Fast plan stopper før runde "+a.reference.blocked.round+".");
      add(adaptiveResult,"small",a.limitation);
      attachCareerCheckpoint(adaptiveResult,a);
    });
    const seasonPanel=add(integratedResult,"details","");seasonPanel.dataset.managerSeasonPlanning="true";
    add(seasonPanel,"summary","Langsiktig sesongplan · 11.3");
    add(seasonPanel,"p","Vurder fire til ni kommende serierunder i utviklingsperioder på inntil tre kamper.");
    const seasonLabel=add(seasonPanel,"label","Planleggingshorisont: "),seasonHorizon=add(seasonLabel,"select","");
    seasonHorizon.setAttribute("aria-label","Sesongplanens antall runder");
    for(let n=4;n<=Math.min(9,fixtures.length);n++)addOption(seasonHorizon,String(n),n+" runder");
    if(fixtures.length>=4)seasonHorizon.value=String(Math.min(6,fixtures.length));
    const seasonButton=add(seasonPanel,"button","Beregn sesongplan");seasonButton.type="button";seasonButton.disabled=fixtures.length<4;
    const seasonResult=add(seasonPanel,"div","");seasonResult.dataset.managerSeasonResults="true";seasonResult.setAttribute("aria-live","polite");
    if(seasonButton.disabled)add(seasonResult,"p","Minst fire kommende dokumenterte serierunder kreves.");
    seasonHorizon.addEventListener("change",()=>seasonResult.replaceChildren());
    seasonButton.addEventListener("click",()=>{
      if(!seasonPanel.isConnected||seasonButton.disabled)return;
      const s=buildSeasonPlanningAdvice({snapshot,teamFit:lineupContext.teamFit,evaluate:lineupContext.evaluate,
        rotationContext:lineupContext.rotationContext,developmentContext:lineupContext.developmentContext,horizon:Number(seasonHorizon.value)});
      seasonResult.replaceChildren();
      if(s.status!=="season"){add(seasonResult,"p",s.reason??"Sesongplanen kunne ikke beregnes.");return;}
      add(seasonResult,"p",s.comparableRounds+"/"+s.horizon+" sammenlignbare runder · "+s.phases.length+" utviklingsperioder · "+s.coverage.known+"/"+s.coverage.active+" spillere med verifisert grunnlag.");
      add(seasonResult,"p","Fast referanse: "+s.reference.completedRounds+" runder · Revidert plan: "+s.revised.completedRounds+" runder.");
      for(const phase of s.phases){
        const panel=add(seasonResult,"details","");panel.dataset.managerSeasonPhase="true";
        add(panel,"summary","Periode "+phase.phase+" · runde "+phase.firstRound+"–"+phase.lastRound);
        for(const [label,m] of [["Fast referanse",phase.reference],["Revidert plan",phase.revised]]){
          if(!m){add(panel,"p",label+": ingen gjennomførbare runder.");continue;}
          add(panel,"p",label+" · "+m.completedRounds+"/"+phase.requestedRounds+" runder · "+m.plannedMinutes+" spillerminutter.");
          add(panel,"p","Lagfit "+m.meanTeamFit+" · belastning "+m.meanPostMatchLoad+" · "+m.uniqueStarters+" ulike startere · "+m.trainingSessions+" individuelle økter.");
          add(panel,"p","Rollefortrolighet, snittendring "+(m.meanRoleChange??"ukjent")+" over "+m.rolePairCount+" spiller–rolle-par · "+m.endAvailable+"/"+m.coveredPlayers+" uten registrert skade eller returbegrensning.");
        }
        if(phase.difference){const d=phase.difference;add(panel,"p","Forskjell i "+phase.comparableRounds+" felles runder: lagfit "+d.meanTeamFit+" · belastning "+d.meanPostMatchLoad+" · rollefortrolighet "+(d.meanRoleChange??"ukjent")+".");}
        if(phase.revised){
          const people=add(panel,"details","");add(people,"summary","Spilleroppfølging ved kontrollpunkt");
          for(const p of phase.revised.players)add(people,"p",p.name+" · "+p.minutes+" min · "+p.trainingSessions+" økter · belastning "+p.load+" · skadeuker "+p.injuryWeeks+" · returuker "+p.returnWeeks);
        }
      }
      if(s.revised.blocked)add(seasonResult,"p","Revidert plan stopper før runde "+s.revised.blocked.round+".");
      if(s.reference.blocked)add(seasonResult,"p","Fast referanse stopper før runde "+s.reference.blocked.round+".");
      add(seasonResult,"small",s.review+" "+s.limitation);
      attachCareerCheckpoint(seasonResult,s);
    });
  });
  integrated.append(integratedTitle,integratedIntro,integratedButton,integratedResult);details.append(integrated);
  const clubPanel=document.createElement("details");clubPanel.dataset.managerClubStrategy="true";
  careerAdd(clubPanel,"summary","Klubbstrategi · 11.6");
  const club=lineupContext?.clubContext;
  careerAdd(clubPanel,"p","Styrets registrerte forventning: "+(club?.boardExpectation||"Ikke dokumentert."));
  careerAdd(clubPanel,"p","Registrert sesongmål: "+(club?.seasonObjective||"Ikke dokumentert."));
  careerAdd(clubPanel,"p","Velg hva som skal prioriteres blant nesten likeverdige lag. Ingen endringer lagres.");
  const choiceLabel=careerAdd(clubPanel,"label","Strategisk prioritering: "),priority=careerAdd(choiceLabel,"select","");
  priority.setAttribute("aria-label","Klubbens strategiske prioritering");
  for(const [value,label] of [["sports","Sportslig lagfit"],["sustainability","Lavere belastning"],["development","Bredere kampbruk"]])addOption(priority,value,label);
  const clubHorizonLabel=careerAdd(clubPanel,"label","Planleggingshorisont: "),clubHorizon=careerAdd(clubHorizonLabel,"select","");
  clubHorizon.setAttribute("aria-label","Klubbstrategiens antall runder");
  for(let n=4;n<=Math.min(9,fixtures.length);n++)addOption(clubHorizon,String(n),n+" runder");
  if(fixtures.length>=4)clubHorizon.value=String(Math.min(6,fixtures.length));
  const clubButton=careerAdd(clubPanel,"button","Beregn klubbstrategi");clubButton.type="button";clubButton.disabled=!club||fixtures.length<4;
  const clubResults=careerAdd(clubPanel,"div","");clubResults.dataset.managerClubStrategyResults="true";clubResults.setAttribute("aria-live","polite");
  if(clubButton.disabled)careerAdd(clubResults,"p","Aktiv klubb og minst fire dokumenterte serierunder kreves.");
  for(const input of [priority,clubHorizon])input.addEventListener("change",()=>clubResults.replaceChildren());
  clubButton.addEventListener("click",()=>{
    if(!clubPanel.isConnected||clubButton.disabled)return;
    const r=buildClubStrategyAdvice({clubContext:club,priority:priority.value,snapshot,teamFit:lineupContext.teamFit,evaluate:lineupContext.evaluate,
      rotationContext:lineupContext.rotationContext,developmentContext:lineupContext.developmentContext,horizon:Number(clubHorizon.value)});
    clubResults.replaceChildren();if(r.status!=="club_strategy"){careerAdd(clubResults,"p",r.reason??"Klubbstrategien kunne ikke beregnes.");return;}
    const standing=r.club.standing;
    careerAdd(clubResults,"p",standing?"Faktisk tabellstatus: "+standing.position+"/"+standing.clubCount+" · "+standing.points+" poeng etter "+standing.played+" kamper.":"Tabellstatus ikke verifisert.");
    careerAdd(clubResults,"p",r.roster.available+"/"+r.roster.active+" spillere tilgjengelige for 90 minutter · "+r.roster.known+" med kjent fysisk grunnlag.");
    careerAdd(clubResults,"p",r.training.free+" ledige av "+r.training.capacity+" individuelle treningsplasser. Eksisterende plasser beholdes.");
    for(const p of r.roster.depth)careerAdd(clubResults,"p",p.position+" · "+p.eligiblePlayers+" tilgjengelige spillere for "+p.slots+" plasser.");
    careerAdd(clubResults,"p",r.comparableRounds+"/"+r.horizon+" sammenlignbare runder · "+r.changedLineups+" endrede laguttak.");
    for(const p of r.periods)careerAdd(clubResults,"p","Runde "+p.firstRound+"–"+p.lastRound+" · lagfit "+p.referenceFit+" → "+p.proposedFit+" · belastning "+p.referenceLoad+" → "+p.proposedLoad);
    if(r.reference&&r.proposed){
      careerAdd(clubResults,"p","Ulike startere "+r.reference.uniqueStarters+" → "+r.proposed.uniqueStarters+" · individuelle økter "+r.reference.individualSessions+" → "+r.proposed.individualSessions+".");
      const usage=careerAdd(clubResults,"details","");careerAdd(usage,"summary","Planlagt kampbruk per spiller");
      for(const p of r.proposed.players){const a=r.reference.players.find(x=>x.playerId===p.playerId);careerAdd(usage,"p",p.name+" · "+(a?.minutes??"ukjent")+" → "+p.minutes+" minutter.");}
    }
    careerAdd(clubResults,"small",r.limitation);
    const remember=careerAdd(clubResults,"button","Behold strategisk preferanse");remember.type="button";
    const rememberMessage=careerAdd(clubResults,"p","");rememberMessage.setAttribute("aria-live","polite");
    remember.addEventListener("click",()=>{
      if(!clubResults.isConnected||!remember.isConnected)return;
      try{const result=rememberClubPreference(localStorage,{context:contextNow(),snapshot,advice:r,fixtureId:fixtures[0]?.fixtureId});
        rememberMessage.textContent=result.status==="saved"?"Strategisk preferanse lagret.":result.reason;refreshCareerMemory();}
      catch{rememberMessage.textContent="Lokal lagring er ikke tilgjengelig.";}
    });
  });
  const opponentSeason=careerAdd(details,"details","");opponentSeason.dataset.managerOpponentSeason="true";
  careerAdd(opponentSeason,"summary","Motstandertilpasset sesongstrategi · 11.7");
  careerAdd(opponentSeason,"p","Sammenlign fast kampplan med en kampplan tilpasset hver motstander, uten å bytte formasjon eller spillerroller.");
  const opLabel=careerAdd(opponentSeason,"label","Planleggingshorisont: "),opHorizon=careerAdd(opLabel,"select","");
  opHorizon.setAttribute("aria-label","Motstanderstrategiens antall runder");
  for(let n=4;n<=Math.min(9,fixtures.length);n++)addOption(opHorizon,String(n),n+" runder");
  if(fixtures.length>=4)opHorizon.value=String(Math.min(6,fixtures.length));
  const opButton=careerAdd(opponentSeason,"button","Beregn motstanderstrategi");opButton.type="button";opButton.disabled=!lineupContext?.opponentPlanContext||fixtures.length<4;
  const opResult=careerAdd(opponentSeason,"div","");opResult.dataset.managerOpponentSeasonResults="true";opResult.setAttribute("aria-live","polite");
  if(opButton.disabled)careerAdd(opResult,"p","Kampplankatalog og minst fire dokumenterte serierunder kreves.");
  opHorizon.addEventListener("change",()=>opResult.replaceChildren());
  opButton.addEventListener("click",()=>{
    if(!opponentSeason.isConnected||opButton.disabled)return;
    const r=buildOpponentSeasonAdvice({opponentPlanContext:lineupContext.opponentPlanContext,snapshot,teamFit:lineupContext.teamFit,evaluate:lineupContext.evaluate,
      rotationContext:lineupContext.rotationContext,developmentContext:lineupContext.developmentContext,horizon:Number(opHorizon.value)});
    opResult.replaceChildren();if(r.status!=="opponent_season"){careerAdd(opResult,"p",r.reason??"Motstanderstrategien kunne ikke beregnes.");return;}
    careerAdd(opResult,"p",r.comparableRounds+"/"+r.horizon+" sammenlignbare runder · "+r.coverage+" med motstandervurdering · "+r.changedPlans+" foreslåtte kampplanbytter.");
    careerAdd(opResult,"p","Motstanderfordel, snitt "+(r.meanReferenceEdge??"ukjent")+" → "+(r.meanRevisedEdge??"ukjent")+" · belastning "+(r.meanReferenceLoad??"ukjent")+" → "+(r.meanRevisedLoad??"ukjent")+".");
    for(const w of r.rounds){
      const row=careerAdd(opResult,"details","");row.dataset.managerOpponentSeasonRound="true";
      careerAdd(row,"summary","Runde "+w.round+" · "+w.opponentName+" · "+(w.homeAway==="home"?"Hjemme":"Borte"));
      careerAdd(row,"p",w.plan.currentPlanName+" → "+w.plan.planName+" · "+(w.plan.changed?"Foreslått bytte":"Behold kampplan"));
      careerAdd(row,"p","Samme XI: motstanderfordel "+(w.plan.baselineEdge??"ukjent")+" → "+(w.plan.edge??"ukjent")+" · lagfit "+w.plan.baselineFit+" → "+w.revised.teamFit+" · belastning "+w.plan.baselineLoad+" → "+w.revised.meanLoad+".");
      careerAdd(row,"p",w.plan.assessed+"/"+w.plan.attempted+" alternative kampplaner med gyldig motorgrunnlag · kampintensitet "+w.reference.intensity+" → "+w.revised.intensity+".");
      if(w.plan.reason==="missing_opponent_evidence")careerAdd(row,"p","Dokumentert motstandergrunnlag mangler. Kampplanen beholdes.");
      for(const note of w.plan.notes)careerAdd(row,"p",note);
    }
    if(r.completed.reference!==r.completed.proposed)careerAdd(opResult,"p","Scenarioene stoppet etter ulikt antall gjennomførbare kamper.");
    careerAdd(opResult,"small",r.limitation);
  });
  const memoryPanel=document.createElement("details");memoryPanel.dataset.managerCareerMemory="true";
  careerAdd(memoryPanel,"summary","Langsiktig karrierehukommelse · 11.8");
  careerAdd(memoryPanel,"p","Behold valgte strategiske prioriteringer og dokumenterte kampbruksevalueringer på tvers av sesonger. Arkivering er frivillig og lokal.");
  const memoryList=careerAdd(memoryPanel,"div","");memoryList.dataset.managerCareerMemoryList="true";memoryList.setAttribute("aria-live","polite");
  const priorityNames={sports:"Sportslig lagfit",sustainability:"Lavere belastning",development:"Bredere kampbruk"};
  function refreshCareerMemory(){
    memoryList.replaceChildren();
    const c=contextNow();if(!c||c.careerId!==careerId){careerAdd(memoryList,"p","Aktiv ligakarriere kreves.");return;}
    let entries=[];try{entries=readCareerMemory(localStorage,careerId);}catch{}
    const r=summarizeCareerMemory(entries,c);
    if(r.status!=="memory"){careerAdd(memoryList,"p",r.reason);return;}
    careerAdd(memoryList,"p",r.total+" av 32 arkivplasser brukt · "+r.seasons.length+" sesonger med synlige oppføringer.");
    if(!r.total)careerAdd(memoryList,"p","Ingen arkiverte oppføringer.");
    for(const p of Object.keys(priorityNames))careerAdd(memoryList,"p",priorityNames[p]+": "+r.preferenceCounts[p]+" valgte prioriteringer.");
    if(r.suggestedPriority){
      careerAdd(memoryList,"p","Oftest valgt: "+priorityNames[r.suggestedPriority]+".");
      const use=careerAdd(memoryList,"button","Bruk tidligere preferanse i strategivelgeren");use.type="button";
      use.addEventListener("click",()=>{
        if(!use.isConnected||contextNow()?.careerId!==careerId)return;
        let fresh;try{fresh=summarizeCareerMemory(readCareerMemory(localStorage,careerId),contextNow());}catch{return;}
        if(fresh.status!=="memory"||fresh.suggestedPriority!==r.suggestedPriority){refreshCareerMemory();return;}
        priority.value=fresh.suggestedPriority;clubResults.replaceChildren();clubPanel.open=true;
      });
    }else careerAdd(memoryList,"p","For lite entydig historikk til å foreslå en preferanse.");
    function removeEntry(host,e){
      const button=careerAdd(host,"button","Fjern arkivoppføring");button.type="button";
      button.addEventListener("click",()=>{if(button.isConnected&&contextNow()?.careerId===careerId){try{removeCareerMemory(localStorage,careerId,e.seasonKey,e.kind,e.key);}catch{}refreshCareerMemory();}});
    }
    for(const season of r.seasons){
      const group=careerAdd(memoryList,"details","");group.dataset.managerCareerMemorySeason="true";
      careerAdd(group,"summary","Sesong "+season.season+(season.historical?" · historisk arkiv":" · aktiv sesong"));
      for(const e of season.preferences){const row=careerAdd(group,"div","");careerAdd(row,"p","Uke "+e.asOf.week+" · valgt "+priorityNames[e.priority]+" · "+e.horizon+" planlagte runder (preferanse, ikke gjennomføring).");removeEntry(row,e);}
      for(const e of season.experiences){const row=careerAdd(group,"div","");careerAdd(row,"p","Runde "+e.fixtures[0].round+"–"+e.fixtures.at(-1).round+" · "+e.coveredPlayers+" spillere · "+e.plannedMinutes+" planlagte / "+e.actualMinutes+" registrerte minutter · "+e.largeDeviations+" avvik på minst 90 min.");removeEntry(row,e);}
    }
    if(r.excludedCount){
      const excluded=careerAdd(memoryList,"details","");careerAdd(excluded,"summary",r.excludedCount+" oppføringer uten samsvarende aktivt grunnlag");
      for(const e of r.excluded){const row=careerAdd(excluded,"div","");careerAdd(row,"p","Sesong "+e.asOf.season+" · uke "+e.asOf.week+" · "+(e.kind==="preference"?"Preferanse":"Erfaring"));removeEntry(row,e);}
    }
    careerAdd(memoryList,"small",r.limitation);
    const audit=buildStrategicSelfReview(entries,c);
    if(audit.status!=="self_review")return;
    const panel=careerAdd(memoryList,"details","");panel.dataset.managerStrategicSelfReview="true";
    careerAdd(panel,"summary","Strategisk selvevaluering · 11.9");
    const show=(host,m)=>{
      careerAdd(host,"p",m.periodCount+" evaluerte kampperioder · "+m.coveredObservations+" spillerobservasjoner.");
      if(!m.periodCount){careerAdd(host,"p","Ingen sammenlignbare kampbruksevalueringer.");return;}
      careerAdd(host,"p",m.plannedMinutes+" planlagte / "+m.actualMinutes+" registrerte minutter.");
      careerAdd(host,"p","Samlet absolutt avvik: "+m.absoluteDelta+" min · nettoavvik: "+m.signedDelta+" min.");
      careerAdd(host,"p","Absolutt periodeavvik per spiller-runde: "+m.meanAbsoluteMinutesPerPlayerRound+" min.");
      careerAdd(host,"p",m.overObservations+" observasjoner med minst 90 min mer enn planlagt · "+m.underObservations+" med minst 90 min mindre.");
      const periods=careerAdd(host,"details","");careerAdd(periods,"summary","Avvik per kampperiode");
      for(const p of m.periods)careerAdd(periods,"p","Runde "+p.firstRound+"–"+p.lastRound+" · "+p.coveredPlayers+" spillere · absolutt avvik "+p.absoluteDelta+" min.");
      if(m.repeated.length){
        const repeated=careerAdd(host,"details","");careerAdd(repeated,"summary","Spillere med gjentatte store avvik");
        for(const p of m.repeated){
          const name=snapshot.evidence.find(x=>x.playerId===p.playerId)?.name??p.playerId;
          careerAdd(repeated,"p",name+" · "+p.overPeriods+" perioder over planen · "+p.underPeriods+" under planen.");
        }
      }
    };
    careerAdd(panel,"h4","Aktiv sesong");show(panel,audit.current);
    for(const h of audit.historical){
      const group=careerAdd(panel,"details","");careerAdd(group,"summary","Historisk sesong "+h.season+" · ikke etterprøvd på nytt");show(group,h);
    }
    if(audit.cadence.reason==="repeated_period_deviations"){
      careerAdd(panel,"p","Forslag: nytt kontrollpunkt etter to kamper, fordi store avvik er registrert i flere aktive kampperioder.");
      const plan=careerAdd(panel,"button","Beregn ny plan for to kamper");plan.type="button";plan.disabled=!lineupContext||fixtures.length<2;
      const result=careerAdd(panel,"div","");result.setAttribute("aria-live","polite");
      plan.addEventListener("click",()=>{
        if(!plan.isConnected||plan.disabled)return;
        result.replaceChildren();
        const now=contextNow();
        if(now?.careerId!==careerId||now?.asOf.season!==snapshot.asOf?.season||now?.asOf.week!==snapshot.asOf?.week||now?.asOf.day!==snapshot.asOf?.day){
          careerAdd(result,"p","Åpne rådgiveren på nytt med oppdatert karrieregrunnlag.");return;
        }
        let fresh;try{fresh=buildStrategicSelfReview(readCareerMemory(localStorage,careerId),now);}catch{return;}
        if(fresh.status!=="self_review"||fresh.cadence.suggestedRounds!==2){refreshCareerMemory();return;}
        const a=buildAdaptiveCampaignAdvice({snapshot,teamFit:lineupContext.teamFit,evaluate:lineupContext.evaluate,
          rotationContext:lineupContext.rotationContext,developmentContext:lineupContext.developmentContext,horizon:2});
        if(a.status!=="adaptive"){careerAdd(result,"p",a.reason??"Kampplanen kunne ikke beregnes.");return;}
        careerAdd(result,"p",a.revised.completedRounds+"/2 gjennomførbare runder · "+a.revised.plannedMinutes+" planlagte minutter.");
        for(const w of a.revised.weeks)careerAdd(result,"p","Runde "+w.round+" · lagfit "+w.selection.teamScore+" · belastning "+w.selection.meanPostMatchLoad);
        if(a.revised.completedRounds===2)attachCareerCheckpoint(result,a);
      });
    }else careerAdd(panel,"p",audit.cadence.reason==="insufficient_current_periods"?"For lite aktivt grunnlag til å anbefale kortere kontrollperiode.":"Behold ordinært kontrollpunkt etter tre kamper.");
    careerAdd(panel,"small",audit.limitation);
  }
  refreshCareerMemory();
  const unifiedPanel=document.createElement("details");unifiedPanel.dataset.managerUnifiedAdvisor="true";
  careerAdd(unifiedPanel,"summary","AHA AI-manager · 12.0");
  careerAdd(unifiedPanel,"p","Én samlet beslutningsplan for klubb, kommende motstandere, spillere, trening, erfaring og valgt trenerprofil.");
  const unifiedLabel=careerAdd(unifiedPanel,"label","Klubbprioritet: "),unifiedPriority=careerAdd(unifiedLabel,"select","");
  unifiedPriority.setAttribute("aria-label","AI-managerens klubbprioritet");
  addOption(unifiedPriority,"memory","Tidligere preferanse eller balanse");
  for(const [value,label] of Object.entries(priorityNames))addOption(unifiedPriority,value,label);
  const unifiedHorizonLabel=careerAdd(unifiedPanel,"label","Planleggingshorisont: "),unifiedHorizon=careerAdd(unifiedHorizonLabel,"select","");
  unifiedHorizon.setAttribute("aria-label","AI-managerens antall runder");
  for(let n=4;n<=Math.min(9,fixtures.length);n++)addOption(unifiedHorizon,String(n),n+" runder");
  if(fixtures.length>=4)unifiedHorizon.value=String(Math.min(6,fixtures.length));
  const unifiedButton=careerAdd(unifiedPanel,"button","Beregn samlet managerplan");unifiedButton.type="button";
  unifiedButton.disabled=!lineupContext?.clubContext||!lineupContext?.opponentPlanContext||fixtures.length<4||!contextNow();
  const unifiedResult=careerAdd(unifiedPanel,"div","");unifiedResult.dataset.managerUnifiedResults="true";unifiedResult.setAttribute("aria-live","polite");
  if(unifiedButton.disabled)careerAdd(unifiedResult,"p","Aktiv karriere, kampplankatalog og minst fire dokumenterte runder kreves.");
  for(const input of [unifiedPriority,unifiedHorizon])input.addEventListener("change",()=>unifiedResult.replaceChildren());
  unifiedButton.addEventListener("click",()=>{
    if(!unifiedPanel.isConnected||unifiedButton.disabled)return;
    unifiedResult.replaceChildren();const c=contextNow();
    if(c?.careerId!==careerId){careerAdd(unifiedResult,"p","Karrieregrunnlaget er endret.");return;}
    let memories=[],experiences=[],coachBridge=null;
    try{memories=readCareerMemory(localStorage,careerId);experiences=readCareerExperiences(localStorage,careerId);}catch{}
    try{coachBridge=lineupContext.getCoachBridge?.()??null;}catch{}
    const r=buildUnifiedManagerAdvice({context:c,memories,experiences,coachBridge,clubContext:lineupContext.clubContext,
      priority:unifiedPriority.value==="memory"?null:unifiedPriority.value,snapshot,teamFit:lineupContext.teamFit,evaluate:lineupContext.evaluate,
      rotationContext:lineupContext.rotationContext,developmentContext:lineupContext.developmentContext,
      opponentPlanContext:lineupContext.opponentPlanContext,horizon:Number(unifiedHorizon.value)});
    if(r.status!=="unified"){careerAdd(unifiedResult,"p",r.reason);return;}
    careerAdd(unifiedResult,"h4",r.club.name||"Klubbplan");
    careerAdd(unifiedResult,"p","Prioritering: "+(priorityNames[r.priority]||"Balansert")+(r.prioritySource==="remembered"?" · fra tidligere valg":"")+".");
    careerAdd(unifiedResult,"p","Styrets forventning: "+(r.club.boardExpectation||"Ikke dokumentert.")+" · Sesongmål: "+(r.club.seasonObjective||"Ikke dokumentert."));
    careerAdd(unifiedResult,"p",r.scenario.revised.completedRounds+"/"+r.scenario.horizon+" gjennomførbare runder · "+r.scenario.revised.plannedMinutes+" planlagte minutter.");
    careerAdd(unifiedResult,"p",r.coverage.physical+"/"+r.coverage.active+" med fysisk grunnlag · "+r.experience.used+" ferske erfaringer · "+r.memory.visible+" synlige arkivoppføringer.");
    for(const w of r.scenario.revised.weeks){
      const row=careerAdd(unifiedResult,"details","");row.dataset.managerUnifiedRound="true";
      const f=r.scenario.fixtures.find(x=>x.fixtureId===w.fixtureId);
      careerAdd(row,"summary","Runde "+w.round+" · "+f.opponentName);
      careerAdd(row,"p","Kampplan "+(w.selection.opponentPlan?.planName||"Opprinnelig")+" · lagfit "+w.selection.teamScore+" · belastning "+w.selection.meanPostMatchLoad+".");
      const list=careerAdd(row,"ol","");for(const p of w.selection.lineup)careerAdd(list,"li",p.position+" · "+p.name);
      for(const a of w.applied)careerAdd(row,"p","Individuell trening: "+(w.players.find(p=>p.playerId===a.playerId)?.name||a.playerId)+" · "+a.trackId);
    }
    careerAdd(unifiedResult,"h4","Coach DNA");
    careerAdd(unifiedResult,"p",r.coach.name||"Manuell manager · ingen aktiv trenerprofil.");
    if(r.coach.simulationPreference){
      const p=r.coach.simulationPreference;
      const reasons={fixture_mismatch:"Kampen samsvarer ikke",lineup_mismatch:"Startelleveren avviker fra trenerens grunnlag",plan_not_eligible:"Kampplanen er ikke fysisk eller taktisk godkjent",opponent_evidence_or_edge:"Motstandergrunnlaget eller fordelen er utilstrekkelig",balance_window:"Utenfor eksisterende balansevindu"};
      careerAdd(unifiedResult,"p",p.status==="accepted"?"Trenerens kampplan er brukt i første simulerte kamp. Ordinær plan: "+p.ordinaryPlanId+" · trenerens plan: "+p.planId:"Trenerens kampplan er ikke brukt: "+(reasons[p.reason]??"Mangler verifisert grunnlag")+".");
    }
    if(r.coach.reason)careerAdd(unifiedResult,"p",r.coach.reason);
    for(const p of r.coach.proposals)careerAdd(unifiedResult,"p",p.kind+" · "+(p.summary?.title||p.reason||"Manuell vurdering"));
    for(const p of r.coach.conflicts)careerAdd(unifiedResult,"p","Ulik anbefaling: "+p.kind+" · avklar i trenerens eksisterende kontrollpanel.");
    careerAdd(unifiedResult,"p",r.playerReview.length+" spillere med dokumenterte oppfølgingsbehov.");
    for(const warning of r.warnings)careerAdd(unifiedResult,"p",warning);
    if(r.checkpointAdvice){careerAdd(unifiedResult,"p","Neste kontrollpunkt etter "+r.checkpointRounds+" kamper.");attachCareerCheckpoint(unifiedResult,r.checkpointAdvice);}
    careerAdd(unifiedResult,"small",r.limitation);
  });
  details.insertBefore(unifiedPanel,details.querySelector(":scope > summary")?.nextSibling??null);
  details.append(careerPanel,experiencePanel,clubPanel,memoryPanel);
  const note=document.createElement("small");
  note.textContent="Rådene er simulerte og lesebaserte. Du tar alle beslutninger. "+brief.limitations.join(" ");
  details.append(note);
  return details;
}

export function renderOfficeCommand(container, model, { onOpenArea } = {}) {
  if (!container) return;
  container.textContent = "";
  container.dataset.phase = String(model.phaseLabel || "").toLowerCase();

  const head = document.createElement("header");
  head.className = "office-command-head";
  const copy = document.createElement("div");
  const eyebrow = document.createElement("p");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = `${model.clubName} · Uke ${model.week}`;
  const title = document.createElement("h2");
  title.textContent = "Managerkontoret";
  const phase = document.createElement("p");
  phase.className = "office-command-phase";
  phase.textContent = model.phaseLabel;
  copy.append(eyebrow, title, phase);

  const pulse = document.createElement("div");
  pulse.className = "office-command-pulse";
  const pulseLabel = document.createElement("span");
  pulseLabel.textContent = "Klubbpuls";
  const pulseValue = document.createElement("strong");
  pulseValue.textContent = `${model.board.label} styre · ${model.morale.label.toLowerCase()} moral · ${model.media.label.toLowerCase()} medietrykk`;
  pulse.append(pulseLabel, pulseValue);
  head.append(copy, pulse);

  const main = document.createElement("div");
  main.className = "office-command-main";
  const priority = document.createElement("article");
  priority.className = "office-priority-card";
  const priorityLabel = document.createElement("span");
  priorityLabel.textContent = `Ukas hovedsak · ${model.mainIssue.tag}`;
  const priorityTitle = document.createElement("strong");
  priorityTitle.textContent = model.mainIssue.title;
  const priorityHint = document.createElement("p");
  priorityHint.textContent = model.mainIssue.hint;
  const priorityNote = document.createElement("small");
  priorityNote.textContent = "Utføres med den autoritative «Neste handling» nederst.";
  priority.append(priorityLabel, priorityTitle, priorityHint, priorityNote);

  const match = document.createElement("button");
  match.type = "button";
  match.className = "office-next-match-card";
  match.disabled = !model.nextMatch.available;
  const matchLabel = document.createElement("span");
  matchLabel.textContent = "Neste kamp";
  const matchTitle = document.createElement("strong");
  matchTitle.textContent = model.nextMatch.label;
  const matchMeta = document.createElement("small");
  matchMeta.textContent = model.nextMatch.meta;
  match.append(matchLabel, matchTitle, matchMeta);
  if (typeof onOpenArea === "function" && model.nextMatch.available) match.addEventListener("click", () => onOpenArea("kamp"));
  main.append(priority, match);

  const statusGrid = document.createElement("div");
  statusGrid.className = "office-status-grid";
  model.statuses.forEach((item) => statusGrid.append(createActionButton(item, onOpenArea)));

  const briefing = document.createElement("section");
  briefing.className = "office-briefing-grid";
  const assistant = document.createElement("article");
  assistant.className = "office-assistant-brief";
  const assistantLabel = document.createElement("span");
  assistantLabel.textContent = "Assistentens viktigste råd";
  const assistantTitle = document.createElement("strong");
  assistantTitle.textContent = model.teamStatus;
  const assistantBody = document.createElement("p");
  assistantBody.textContent = model.assistantSignal;
  assistant.append(assistantLabel, assistantTitle, assistantBody);

  const season = document.createElement("button");
  season.type = "button";
  season.className = "office-season-brief";
  const seasonLabel = document.createElement("span");
  seasonLabel.textContent = "Sesongstatus";
  const seasonTitle = document.createElement("strong");
  seasonTitle.textContent = model.seasonLine;
  const seasonBody = document.createElement("small");
  seasonBody.textContent = model.lastResult;
  season.append(seasonLabel, seasonTitle, seasonBody);
  if (typeof onOpenArea === "function") season.addEventListener("click", () => onOpenArea("statistikk"));
  briefing.append(assistant, season);

  container.append(head, main, statusGrid, briefing);

}
