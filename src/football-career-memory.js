// FM 7.8: previous-season evidence, not a carry-over of current form or trust.
import { normalizePlayerPromises } from "./football-player-promises.js";

function validDate(d){return Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d?.week)&&d.week>0&&Number.isSafeInteger(d?.day)&&d.day>=1&&d.day<=7}
function delivered(t){return {season:t?.deliveredSeason,week:t?.deliveredWeek,day:t?.deliveredDay}}
function selection(t){return t?.type==="assistant"&&typeof t.id==="string"&&t.id.startsWith("inbox:selection:")&&["unused_regular","playing_return","role_changed"].includes(t.eventKind)}
function answered(t){const d=delivered(t),r=t.resolvedAt;return validDate(d)&&validDate(r)&&d.season===r.season&&(r.week>d.week||r.week===d.week&&r.day>=d.day)&&typeof t.resolvedChoiceId==="string"&&Array.isArray(t.choices)&&t.choices.some(c=>c?.id===t.resolvedChoiceId)}
export function obsoletePlayerChoices(threads,asOf){
  if(!validDate(asOf))return [];
  return [...new Set((Array.isArray(threads)?threads:[]).filter(t=>selection(t)&&typeof t.playerId==="string"&&t.playerId&&validDate(delivered(t))&&t.deliveredSeason<asOf.season&&!t.resolvedChoiceId&&["read","unread"].includes(t.status)&&Array.isArray(t.choices)&&t.choices.length).map(t=>t.id))];
}
export function playerCareerMemory(threads,promises,playerId,asOf){
  if(!validDate(asOf)||typeof playerId!=="string"||!playerId.trim())return null;
  const rows=Array.isArray(threads)?threads:[],ids=new Map(),duplicate=new Set();
  for(const t of rows){if(typeof t?.id!=="string")continue;if(ids.has(t.id))duplicate.add(t.id);else ids.set(t.id,t)}
  const decisions=[...ids.values()].filter(t=>!duplicate.has(t.id)&&selection(t)&&t.playerId===playerId&&answered(t)&&t.resolvedAt.season<asOf.season);
  const plans=new Set(decisions.filter(t=>t.resolvedChoiceId==="plan_role_training").map(t=>t.id));
  const completed=new Set();
  for(const t of ids.values()){
    if(duplicate.has(t.id)||t.playerId!==playerId||t.type!=="training"||t.eventKind!=="development-followup"||!validDate(delivered(t))||t.deliveredSeason>=asOf.season)continue;
    const refs=[...new Set((Array.isArray(t.sourceSignals)?t.sourceSignals:[]).filter(s=>typeof s==="string"&&s.startsWith("development-plan:")))];
    if(refs.length!==1)continue;
    const key=refs[0].slice("development-plan:".length),p=ids.get(key);
    if(plans.has(key)&&p.resolvedAt.season===t.deliveredSeason&&(p.resolvedAt.week<t.deliveredWeek||p.resolvedAt.week===t.deliveredWeek&&p.resolvedAt.day<t.deliveredDay))completed.add(key);
  }
  const pledgeIds=new Set(decisions.filter(t=>t.resolvedChoiceId==="promise_minutes_30").map(t=>t.id));
  const pledges=normalizePlayerPromises(promises).filter(p=>pledgeIds.has(p.id)&&p.playerId===playerId&&p.opened.season===ids.get(p.id).resolvedAt.season&&p.opened.week===ids.get(p.id).resolvedAt.week&&p.opened.day===ids.get(p.id).resolvedAt.day);
  const fulfilled=pledges.filter(p=>p.status==="fulfilled").length,broken=pledges.filter(p=>p.status==="broken").length,expired=pledges.filter(p=>p.status==="expired").length;
  if(!decisions.length)return null;
  return {decisions:decisions.length,seasons:[...new Set(decisions.map(t=>t.resolvedAt.season))].sort((a,b)=>a-b),fulfilled,broken,expired,developmentCompleted:completed.size};
}
export function careerMemoryLines(memory){
  if(!memory)return [];
  const lines=["Karrierehistorikk: "+memory.decisions+" registrerte managersvar fra tidligere sesonger ("+memory.seasons.join(", ")+")."];
  if(memory.fulfilled||memory.broken||memory.expired)lines.push("Tidligere spilletidsløfter: "+memory.fulfilled+" oppfylt, "+memory.broken+" brutt og "+memory.expired+" utløpt uten avgjørelse.");
  if(memory.developmentCompleted)lines.push("Tidligere utviklingsmål fulgt opp med dokumentert trening: "+memory.developmentCompleted+".");
  lines.push("Historikken beskriver tidligere hendelser, ikke spillerens nåværende form eller tillit.");
  return lines;
}
