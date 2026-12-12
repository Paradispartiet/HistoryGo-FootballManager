import { readOpponentFixtureIdentity } from "./football-opponent-identity.js";
import { activeIndividualMarking, applyIndividualMarking, individualMarkingOptions, namedMarkingScreenCompatible, explicitNamedMarkingHoldingScreen } from "./football-individual-marking.js";
// Preferences are manager choices, not player skill or extra match effects.
const valid = v => typeof v === "string" && v.trim().length > 0;
const standings = ["leading","level","behind"];
const optionsFor = event => Array.isArray(event?.options) ? event.options.filter(o=>valid(o?.id)&&valid(o?.label)) : [];
export function choiceKey(event,standing) {
  const options=optionsFor(event);
  if (!valid(event?.id)||!standings.includes(standing)||options.length<2||
      options.length!==event.options.length||new Set(options.map(o=>o.id)).size!==options.length) return null;
  return JSON.stringify([event.id,standing,options.map(o=>o.id).sort()]);
}
export function normalizeChoiceRegister(raw) {
  const entries=Array.isArray(raw?.entries)?raw.entries.filter(e=>valid(e?.key)&&valid(e?.optionId)&&
    Array.isArray(e.options)&&e.options.some(o=>o?.id===e.optionId)&&
    Number.isInteger(e.manualCount)&&e.manualCount>=1&&e.manualCount<=3&&
    Number.isInteger(e.reviewAfter)&&e.reviewAfter>=0):[];
  const completed=Array.isArray(raw?.completed)?[...new Set(raw.completed.filter(valid))]:[];
  const history=Array.isArray(raw?.history)?raw.history.filter(h=>valid(h?.key)&&valid(h?.optionId)&&valid(h?.encounterId)):[];
  const planReports=Array.isArray(raw?.planReports)?raw.planReports.filter(p=>valid(p?.matchId) &&
    valid(p.opponent) && valid(p.formation) && Array.isArray(p.observed) &&
    ["patient_build_up","direct_second_balls","wide_fast_433"].includes(p.action) &&
    ["insufficient_evidence","mixed_observed","improvement_observed","no_improvement_observed"].includes(p.status)).slice(-80):[];
  return {version:1,...(planReports.length?{planReports}:{}),enabled:raw?.enabled!==false,entries,completed,history};
}
export function choiceDecision(register,event,standing) {
  const r=normalizeChoiceRegister(register),key=choiceKey(event,standing);
  const entry=key?r.entries.find(e=>e.key===key):null;
  if(!entry||!optionsFor(event).some(o=>o.id===entry.optionId))return {mode:"manual",stage:"first",key};
  if(!r.enabled||entry.manualOnly)return {mode:"manual",stage:"paused",key,entry};
  if(entry.manualCount===1)return {mode:"manual",stage:"confirm",key,entry};
  if(event.reviewOpponent && ["patient_build_up","direct_second_balls"].includes(entry.optionId)){
    const prior=r.history.filter(h=>h.key===key && h.optionId===entry.optionId &&
      h.reviewOpponent===event.reviewOpponent && r.completed.includes(h.matchId)).slice(-2);
    if(new Set(prior.map(h=>h.matchId)).size!==2 || prior[0].eventIndex!==prior[1].eventIndex ||
        !valid(prior[0].planEvidence?.context) || prior[0].planEvidence.context!==prior[1].planEvidence?.context ||
        !prior.every(h=>h.planEvidence?.opponent===event.reviewOpponent &&
          h.planEvidence.status==="two_breakthroughs" && h.planEvidence.start===[4,9,14][h.eventIndex] &&
          h.planEvidence.followUp?.segment===h.planEvidence.start+2 &&
          h.planEvidence.followUp.outcome==="breakthrough" &&
          ["direct_cover","flank_cover","same_route"].includes(h.planEvidence.followUp.response) &&
          Array.isArray(h.planEvidence.observations) && h.planEvidence.observations.length===2 && h.planEvidence.observations.every(o=>o==="breakthrough")))
      return {mode:"manual",stage:"evidence_review",key,entry};
  }
  if(entry.manualCount===2&&r.completed.length>=entry.reviewAfter)
    return {mode:"manual",stage:"review",key,entry};
  return {mode:"automatic",stage:entry.manualCount===3?"learned":"awaiting_review",key,entry,optionId:entry.optionId};
}
export function recordChoice(register,{event,standing,optionId,matchId,eventIndex,automatic=false,domain="event"}={}) {
  const r=normalizeChoiceRegister(register),decision=choiceDecision(r,event,standing),key=decision.key;
  const options=optionsFor(event),option=options.find(o=>o.id===optionId);
  if(!key||!option||!valid(matchId)||!Number.isInteger(eventIndex)||eventIndex<0||
      (automatic&&(decision.mode!=="automatic"||decision.optionId!==optionId)))return r;
  const encounterId=JSON.stringify(domain==="event"?[matchId,eventIndex]:[matchId,eventIndex,domain]);
  if(r.history.some(h=>h.encounterId===encounterId))return r;
  const previous=decision.entry;
  const manualCount=automatic?previous.manualCount:Math.min(3,(previous?.manualCount||0)+
    (decision.stage==="paused"?0:1));
  const count=Math.max(1,manualCount);
  // Count the current match plus three intervening completed matches.
  const reviewAfter=count===2&&previous?.manualCount!==2?r.completed.length+4:previous?.reviewAfter||0;
  const entry={key,eventId:event.id,title:valid(event.title)?event.title:event.id,standing,
    options:options.map(o=>({id:o.id,label:o.label})),optionId,manualCount:count,reviewAfter,
    manualOnly:previous?.manualOnly===true};
  return {...r,entries:[...r.entries.filter(e=>e.key!==key),entry],
    history:[...r.history,{key,encounterId,matchId,eventIndex,optionId,optionLabel:option.label,
      ...(domain==="plan" && event.reviewOpponent && ["direct_second_balls","patient_build_up"].includes(optionId)
        ? {reviewOpponent:event.reviewOpponent}:{}),
      source:automatic?"automatic":"manual",stage:decision.stage}]};
}
// Samme oppspill, pressbilde og rollebesetning i begge perioder.
// Endret dekning kan være et godt motgrep, men gjør paret uegnet for læring.
function reviewPlanChoice(item,session) {
  const start=[4,9,14][item.eventIndex];
  const phases=session.timeline.slice(start,start+2).map(p=>p.tacticalPhase);
  const route=item.optionId==="patient_build_up"?"third_man":"direct_outlet";
  const signature=p=>JSON.stringify([p.evidence.pressIntensity,p.evidence.laneCover,
    p.evidence.meetingForward?.choice,p.evidence.support.map(a=>[a.playerId,a.roleId])]);
  const comparable=Number.isInteger(start) && phases.length===2 && phases.every(p=>
    p?.situation==="high_press_vs_build_up" && p.planId===item.optionId && p.route===route &&
    ["turnover","breakthrough"].includes(p.status) && p.evidence?.coordination==="collective" &&
    ["central","wide"].includes(p.evidence.laneCover) && Number.isFinite(p.evidence.pressIntensity) &&
    !p.evidence.supportRotation && !p.evidence.leagueDirectResponse && !p.evidence.leagueFlankCover &&
    Array.isArray(p.evidence.support) && p.evidence.support.length===(route==="third_man"?4:3) &&
    p.evidence.support.every(a=>valid(a?.playerId)&&valid(a.roleId)) &&
    signature(p)===signature(phases[0]));
  const observations=phases.map(p=>p?.status||"unknown");
  const status=!comparable?"insufficient_evidence":observations.every(o=>o==="breakthrough")?
    "two_breakthroughs":observations.every(o=>o==="turnover")?"two_turnovers":"mixed";
  // Se én periode forbi det første paret. Et stengt oppspill skal
  // utløse ny vurdering selv om begge de første forsøkene lyktes.
  const segment=start+2, next=session.timeline[segment]?.tacticalPhase;
  const evidence=next?.evidence;
  const direct=evidence?.leagueDirectResponse, flank=evidence?.leagueFlankCover;
  const reaction=direct||flank;
  const observed=reaction?.observedSegments;
  const samePair=observed?.length===2 && observed[0]===start && observed[1]===start+1;
  const actors=phases[0]?.evidence?.support;
  const directCover=direct?.basis==="simulated_league_direct_route_anticipation" &&
    route==="direct_outlet" && samePair && Array.isArray(actors) && actors.length===3 &&
    actors.every((a,i)=>valid(a?.playerId) && a.playerId===direct.playerIds?.[i] &&
      a?.playerId===evidence.support?.[i]?.playerId && a?.roleId===evidence.support?.[i]?.roleId);
  const flankCover=flank?.basis==="simulated_flank_marking" && samePair &&
    Array.isArray(actors) && actors.at(-1)?.playerId===flank.targetId &&
    valid(flank.markerId) && valid(flank.coverId) && flank.markerId!==flank.coverId;
  const stable=comparable && !evidence?.supportRotation && next?.situation==="high_press_vs_build_up" &&
    next.planId===item.optionId && next.route===route && evidence?.coordination==="collective" &&
    evidence.pressIntensity===phases[0].evidence.pressIntensity &&
    Array.isArray(evidence.support) && evidence.support.length===actors.length && evidence.support.every(a=>valid(a?.playerId)&&valid(a.roleId));
  const response=!stable?"unknown":directCover?"direct_cover":flankCover?"flank_cover":
    !reaction && signature(next)===signature(phases[0])?"same_route":"unknown";
  const outcome=response!=="unknown" && ["breakthrough","turnover"].includes(next.status)
    ?next.status:"not_comparable";
  const context=comparable?signature(phases[0]):null;
  return {...item,planEvidence:{status,start,observations,context,opponent:session.opponent?.id,
    followUp:{segment,response,outcome}}};
}

// Resultater knyttes til ferdigspilte perioder. De teller aldri som klikk.
// Følg vendingen separat fra de to periodene som evaluerer kampplanen.
function reviewWingSwitch(timeline,response,end) {
  const lost=timeline[response]?.tacticalPhase;
  const cover=lost?.evidence?.leagueFlankCover;
  const first=timeline[response+1]?.tacticalPhase?.evidence?.wingSwitch;
  if (!first || response+1>=end || lost?.status!=="turnover") return null;
  const incomplete={status:"insufficient_evidence"};
  const target=lost.evidence.support?.[2];
  if (!cover || !target || target.playerId!==cover?.targetId || lost.evidence.laneCover!=="wide" ||
      !["LW","RW"].includes(target.position) || response+2>=end) return incomplete;
  const attempts=timeline.slice(response+1,response+3).map(p=>p.tacticalPhase);
  const stable=(p,i)=>{
    const e=p?.evidence,w=e?.wingSwitch;
    return p?.planId==="wide_fast_433" && p.route==="switch_play" && w?.attempt===i+1 &&
      w.fromSegment===response && w.fromId===target.playerId && w.toId===first.toId &&
      valid(w.toId) && w.toId!==target.playerId && e.coordination==="collective" &&
      e.laneCover===(i===2?"wide":"central") && Number.isFinite(e.pressIntensity) &&
      e.pressIntensity===lost.evidence.pressIntensity && Array.isArray(e.support) && e.support.length===3 &&
      e.support[2]?.position===(target.position==="LW"?"RW":"LW") && e.support[2].playerId===w.toId &&
      e.support.every((a,j)=>{
        const ref=(j===2?attempts[0].evidence:lost.evidence).support[j];
        return valid(a?.playerId) && valid(a.roleId) && ref?.playerId===a.playerId && ref.roleId===a.roleId;
      }) && ["breakthrough","turnover"].includes(p.status);
  };
  if (!attempts.every(stable)) return incomplete;
  const wins=attempts.filter(p=>p.status==="breakthrough").length;
  const reply=response+3<end?timeline[response+3]?.tacticalPhase:null;
  const tracking=reply?.evidence?.wingSwitch;
  const followed=wins===2 && stable(reply,2) && valid(tracking.markerId) &&
    tracking.markerId!==cover.markerId && tracking.coverId===cover.coverId &&
    tracking.observedSegments?.[0]===response+1 && tracking.observedSegments?.[1]===response+2;
  return {status:"observed",wins,...(followed?{reply:reply.status}:{})};
}

export function reviewLeaguePlans(register,session) {
  const r=normalizeChoiceRegister(register);
  const {timeline,id,planChanges}=session;
  if (!valid(id) || r.completed.includes(id) || session.matchClockVersion!==2 ||
      !Array.isArray(timeline) || timeline.length!==18 || timeline.at(-1)?.range?.to!==90 ||
      !timeline.every((p,i)=>p?.segment===i) || !Array.isArray(planChanges)) return r;
  r.history=r.history.map(h=>h.matchId===id && valid(h.reviewOpponent) && h.reviewOpponent===session.opponent?.id
    ?reviewPlanChoice(h,session):h);
  const reports=[];
  for (const change of planChanges) {
    const trigger=change.trigger;
    const returning=trigger?.basis==="league_controlled_return";
    const choice=trigger?.basis==="league_route_choice";
    if (!returning && !choice && trigger?.basis!=="repeated_league_build_up_losses") continue;
    const start=trigger.observedSegments?.at(-1)+1;
    if (!Number.isInteger(start) || start<2 || start>=18) continue;
    const pair=timeline.slice(start,start+2).map(p=>p.tacticalPhase);
    const route=returning?"third_man":choice?trigger.route:"direct_outlet";
    const actorKey=p=>JSON.stringify(Array.isArray(p?.evidence?.support)?
      p.evidence.support.map(a=>[a?.playerId,a?.roleId,a?.position]):[]);
    const before=timeline.slice(start-2,start).map(p=>p.tacticalPhase);
    const verified=(!choice && !trigger.route) || (start===change.atSegment && trigger.observedSegments.length===2 &&
      trigger.observedSegments[0]===start-2 && route===({wide_fast_433:"switch_play",patient_build_up:"third_man",direct_second_balls:"direct_outlet"})[change.toPlanId] &&
      before.every(p=>p?.planId===change.fromPlanId && p.status==="turnover" &&
        p.situation==="high_press_vs_build_up" && p.route===before[0].route && p.evidence?.coordination==="collective" &&
        p.evidence.laneCover===pair[0]?.evidence?.laneCover && p.evidence.pressIntensity===pair[0]?.evidence?.pressIntensity &&
        Array.isArray(p.evidence.support) && p.evidence.support.length>=3 && p.evidence.support.every(a=>valid(a?.playerId)&&valid(a.roleId)) && actorKey(p)===actorKey(before[0])));
    const comparable=verified && pair.length===2 && pair.every(p=>p?.situation==="high_press_vs_build_up" &&
      p.planId===change.toPlanId && p.route===route &&
      p.evidence?.coordination==="collective" && p.evidence.laneCover===(returning?"direct_outlet":"central") &&
      p.evidence.pressIntensity===pair[0].evidence.pressIntensity &&
      Array.isArray(p.evidence.support) && p.evidence.support.length===(route==="third_man"?4:3) &&
      p.evidence.support.every(a=>valid(a?.playerId)&&valid(a.roleId)) &&
      !p.evidence.supportRotation && !p.evidence.leagueFlankCover &&
      actorKey(p)===actorKey(pair[0]) && ["breakthrough","turnover"].includes(p.status));
    const wins=pair.filter(p=>p?.status==="breakthrough").length;
    const outcome=wins===2?"improvement_observed":wins===0?"no_improvement_observed":"mixed_observed";
    const status=comparable && change.evaluation?.status===outcome ? outcome : "insufficient_evidence";
    const end=planChanges.find(c=>c.atSegment>start)?.atSegment??18;
    const response=returning?start-1:timeline.findIndex((p,i)=>i>=start+2 && i<end &&
      p.tacticalPhase?.planId===change.toPlanId && (choice?
      p.tacticalPhase.evidence?.leagueFlankCover?.basis==="simulated_flank_marking":
      p.tacticalPhase?.evidence?.leagueDirectResponse?.basis==="simulated_league_direct_route_anticipation"));
    const wing=change.toPlanId==="wide_fast_433" && response>=0 && comparable
      ?reviewWingSwitch(timeline,response,end):null;
    reports.push({...(wing?{wing}:{}),matchId:id,opponent:session.opponent?.id,formation:session.formationSnapshot?.id,
      action:change.toPlanId,reason:trigger.explanation,expected:trigger.expected||"Spille forbi sentralt press.",
      start,status,observed:pair.map(p=>p?.status||"unknown"),response:response>=0?response:null});
  }
  return reports.length?{...r,planReports:[...(r.planReports||[]),...reports].slice(-80)}:r;
}

export function describePlanEvidence(register) {
  const reports=normalizeChoiceRegister(register).planReports||[];
  const last=reports.at(-1);
  if (!last) return "";
  const similar=reports.filter(p=>p.action===last.action && p.opponent===last.opponent &&
    p.formation===last.formation && p.status!=="insufficient_evidence");
  const count=status=>similar.filter(p=>p.status===status).length;
  const action=last.action==="wide_fast_433"?"Bredt og hurtig":last.action==="patient_build_up"?"Tålmodig oppbygging":"Direkte spill";
  const observed=last.status==="insufficient_evidence"?"For få sammenlignbare perioder.":
    "Gjennombrudd i "+last.observed.filter(v=>v==="breakthrough").length+" av to perioder.";
  const response=last.response===null?"":last.action==="wide_fast_433"?" Motstanderen dekket kanten i periode "+(last.response+1)+".":" Motstanderen dekket direkte oppspill i periode "+(last.response+1)+".";
  const wing=!last.wing?"":last.wing.status!=="observed"?" For få sammenlignbare vendinger.":
    " Motsatt ving fikk "+last.wing.wins+" gjennombrudd på to forsøk."+
    (last.wing.reply?" Motsatt back fulgte etter. "+(last.wing.reply==="turnover"?"Balltap.":"Nytt gjennombrudd."):"");
  return action+" mot "+last.opponent+". "+last.reason+" Mål: "+last.expected+" "+observed+response+wing+
    " Samme motstander og formasjon: "+count("improvement_observed")+" med to gjennombrudd, "+
    count("mixed_observed")+" med ett og "+count("no_improvement_observed")+" med to balltap. Utfallene viser ikke årsak.";
}

export function completeChoiceMatch(register,matchId) {
  const r=normalizeChoiceRegister(register);
  return valid(matchId)&&!r.completed.includes(matchId)?{...r,completed:[...r.completed,matchId]}:r;
}
export function editChoice(register,key,{optionId,manualOnly}={}) {
  const r=normalizeChoiceRegister(register);
  return {...r,entries:r.entries.map(e=>e.key!==key?e:{
    ...e,optionId:e.options.some(o=>o.id===optionId)?optionId:e.optionId,
    manualOnly:typeof manualOnly==="boolean"?manualOnly:e.manualOnly
  })};
}

// Optional plan decisions use a separate namespace and conservative context.
// No inference from a missing click: keeping a plan must be explicit.
export function planChoiceEvent(session,plans,index) {
  const event=session?.events?.[index];
  const planId=session?.activePlanSnapshot?.id||session?.tacticSnapshot?.id||session?.selectedTacticId;
  const formation=session?.selectedFormationId;
  const styles=session?.opponent?.matchupStyles;
  if(!valid(event?.id)||!valid(planId)||!valid(formation)||!Array.isArray(styles)||
    !styles.length||!styles.every(valid)||!Array.isArray(plans)||!plans.some(p=>p?.id===planId))return null;
  const options=plans.filter(p=>valid(p?.id)&&valid(p?.name)).map(p=>({id:p.id,label:p.id===planId?"Behold "+p.name:p.name}));
  if(!options.some(p=>p.id===planId)||options.length<2)return null;
  const evidence=valid(session.opponent?.id) && session.matchClockVersion===2 && session.autonomousPlanScenario?.returnVersion===1;
  return {...(evidence?{reviewOpponent:session.opponent.id}:{}),id:"plan:"+JSON.stringify([event.id,formation,planId,[...new Set(styles)].sort()]),
    title:"Kampplan · "+(event.title||event.id),options};
}

/** Marking choices use a distinct key tied to the actual defensive context. */
export function markingChoiceEvent(session,systems,index) {
  const event=session?.events?.[index];
  const plan=session?.activePlanSnapshot?.id||session?.tacticSnapshot?.id||session?.selectedTacticId;
  const formation=session?.selectedFormationId, current=session?.markingSystem;
  const styles=session?.opponent?.matchupStyles;
  if(session?.causalDefensiveMarkingSystemVersion!==1||session.phase==="resolved"||
     !valid(event?.id)||!valid(plan)||!valid(formation)||!valid(current)||
     !Array.isArray(styles)||!styles.length||!styles.every(valid)||!Array.isArray(systems))return null;
  const options=systems.filter(o=>valid(o?.id)&&valid(o?.label));
  if(options.length<2||new Set(options.map(o=>o.id)).size!==options.length||
     !options.some(o=>o.id===current))return null;
  return {id:"marking:"+JSON.stringify([event.id,formation,plan,current,[...new Set(styles)].sort()]),
    title:"Markeringsforsvar · "+(event.title||event.id),options};
}

/** Exact-player substitution preference. Caller supplies live eligible, ranked candidates. */
export function substitutionChoiceEvent(session,out,ranked,minute,remaining,index,conditionBands={}) {
  const event=session?.events?.[index];
  const plan=session?.activePlanSnapshot?.id||session?.tacticSnapshot?.id||session?.selectedTacticId;
  const formation=session?.selectedFormationId,styles=session?.opponent?.matchupStyles;
  if(session?.phase==="resolved"||!valid(event?.id)||!valid(plan)||!valid(formation)||
    !valid(out?.playerId)||!valid(out?.slotId)||!valid(out?.roleId)||!valid(out?.position)||
    !Number.isFinite(minute)||minute<=0||minute>=90||!Number.isInteger(remaining)||remaining<=0||
    !Array.isArray(styles)||!styles.length||!styles.every(valid)||!Array.isArray(ranked))return null;
  const choices=ranked.filter(o=>valid(o?.inPlayerId)&&valid(o?.inName)&&o.outPlayerId===out.playerId&&
    o.slotId===out.slotId&&Number.isFinite(o.tiredness)&&Number.isFinite(conditionBands[o.inPlayerId]));
  if(choices.length<2||new Set(choices.map(o=>o.inPlayerId)).size!==choices.length)return null;
  const options=choices.map(o=>({id:o.inPlayerId,label:o.inName}));
  const bands=choices.map(o=>[o.inPlayerId,conditionBands[o.inPlayerId]]).sort((a,b)=>a[0].localeCompare(b[0]));
  return {id:"substitution:"+JSON.stringify([event.id,formation,plan,session.markingSystem||null,
    out.playerId,out.slotId,out.roleId,out.position,minute,remaining,Math.floor(choices[0].tiredness*4),
    [...new Set(styles)].sort(),bands]),title:"Innbytte · "+(out.name||out.playerId)+" · "+minute+" min",options};
}

/** Weekly tactical focus, scoped to documented opponent and current preparation. */
export function trainingFocusChoiceEvent(context,focuses) {
  const {formationId,planId,opponent,programId,weakness,fatigueBand}=context||{};
  const styles=opponent?.matchupStyles;
  if(!valid(formationId)||!valid(planId)||opponent?.isClubProfile!==true||
    !["home","away"].includes(opponent.homeAway)||!Array.isArray(styles)||!styles.length||
    !styles.every(valid)||!Number.isInteger(fatigueBand)||fatigueBand<0||!Array.isArray(focuses))return null;
  const options=focuses.filter(f=>valid(f?.id)&&valid(f?.name)).map(f=>({id:f.id,label:f.name}));
  if(options.length<2||new Set(options.map(o=>o.id)).size!==options.length)return null;
  return {id:"training_focus:"+JSON.stringify([formationId,planId,opponent.homeAway,
    [...new Set(styles)].sort(),programId||null,weakness||null,fatigueBand]),
    title:"Ukens treningsfokus",options};
}

/** First named-marking pilot: only the modelled 4-3-3 central striker,
 * man-oriented defence and two source-backed eligible centre-backs.
 * Before kickoff and at a visible manager pause, not during playback.
 */
export function individualMarkingChoiceEvent(session,index) {
  const identity=readOpponentFixtureIdentity(session);
  const plan=session?.activePlanSnapshot||session?.tacticSnapshot;
  const formation=session?.selectedFormationId,styles=session?.opponent?.matchupStyles;
  const phaseId=index===-1&&session?.phase==="pre_match"?"kickoff":
    Number.isInteger(index)&&index>=0&&session?.phase==="event_"+(index+1)?session.events?.[index]?.id:null;
  if(!identity||identity.formationId!=="4-3-3"||session.markingSystem!=="man_oriented"||
    session.causalRunMarkingSystemVersion!==1||session.opponent?.tacticalBehaviour?.attackingRunPattern!=="coordinated_433_breakthrough"||
    ["defensiveLineCue","runnerHandoffCue","sideShiftCue","markingSystemCue"].some(k=>session.opponent.tacticalBehaviour[k]!=null)||
    !valid(phaseId)||!valid(plan?.id)||!["low","medium_low","medium","medium_high","high"].includes(plan.defensiveLine)||
    !valid(formation)||!Array.isArray(styles)||!styles.length||!styles.every(valid))return null;
  const target=identity.lineup.find(p=>p.position==="ST"&&p.slotId==="st");
  const own=session.lineupSnapshot;
  if(!target||!Array.isArray(own)||own.length<10||own.length>11||
    own.some(p=>!valid(p?.playerId)||!valid(p.roleId)||p.matchFitKnown!==true||!Number.isFinite(p.matchScore)||p.matchScore<0||p.matchScore>100)||
    new Set(own.map(p=>p.playerId)).size!==own.length)return null;
  const best=(positions,n=1)=>own.filter(p=>positions.includes(p.position))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId)).slice(0,n);
  const holding=explicitNamedMarkingHoldingScreen(session);
  const backs=best(["CB"],2),screen=holding?[holding]:best(["DM","CM"]),left=best(["LB","LWB"]),right=best(["RB","RWB"]);
  if(backs.length!==2||!screen.length||!left.length||!right.length||
    [...backs,...screen,...left,...right].some(p=>p.matchScore<55)||
    !backs.every(p=>p.sourcedDefensiveReactionSkills?.includes("marking"))||
    !namedMarkingScreenCompatible(session,screen[0])||
    left[0].roleId!=="support_fullback"||right[0].roleId!=="support_fullback")return null;
  const options=individualMarkingOptions(session).markers.filter(p=>backs.some(b=>b.playerId===p.playerId))
    .map(p=>({id:p.playerId,label:p.name}));
  if(options.length!==2)return null;
  const unit=[...backs,...screen,...left,...right].map(p=>[p.playerId,p.slotId,p.roleId,p.position,Math.floor(p.matchScore/5)]).sort((a,b)=>a[0].localeCompare(b[0]));
  return {id:"individual_marking:"+JSON.stringify([phaseId,identity.clubId,identity.homeAway,formation,plan.id,
    session.markingSystem,target.playerId,target.slotId,[...new Set(styles)].sort(),unit]),
    title:"Individuell markering · "+target.name,options,targetId:target.playerId,targetName:target.name};
}
export function stageIndividualMarkingChoice(session,register,index,standing,markerId,savedKey=null) {
  const event=individualMarkingChoiceEvent(session,index);
  if(!event||!event.options.some(o=>o.id===markerId))return session;
  const action=choiceDecision(register,event,standing);
  if(!action.key||(savedKey&&(action.mode!=="automatic"||action.key!==savedKey||action.optionId!==markerId)))return session;
  const next=applyIndividualMarking(session,{markerId,targetId:event.targetId});
  const assignment=activeIndividualMarking(next);
  if(assignment?.marker.playerId!==markerId||assignment.target.playerId!==event.targetId)return session;
  return {...next,managerIndividualMarkingPreference:{index,standing,key:action.key,markerId,targetId:event.targetId,automatic:Boolean(savedKey)}};
}
export function commitIndividualMarkingChoice(session,register,index,standing) {
  const pending=session?.managerIndividualMarkingPreference;
  if(!pending)return {session,register};
  const {managerIndividualMarkingPreference:discarded,...clean}=session;
  const event=individualMarkingChoiceEvent(clean,index),active=activeIndividualMarking(clean);
  if(!event||pending.index!==index||pending.standing!==standing||choiceKey(event,standing)!==pending.key||
    active?.marker.playerId!==pending.markerId||active?.target.playerId!==pending.targetId||event.targetId!==pending.targetId)
    return {session:clean,register};
  const updated=recordChoice(register,{event,standing,optionId:pending.markerId,matchId:clean.id,
    eventIndex:index===-1?0:index,domain:index===-1?"individual_marking:kickoff":"individual_marking",automatic:pending.automatic===true});
  return {session:clean,register:updated};
}
