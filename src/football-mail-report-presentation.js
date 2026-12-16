// Read-only presentation of actual sender metadata and frozen report evidence.
const clean = value => typeof value === "string" ? value.trim() : "";
const list = value => Array.isArray(value) ? value : [];
export function buildMailSenderProfile(sender={}) {
  const name=clean(sender.name)||"Klubbkontoret";
  const role=clean(sender.role)||"Klubbkommunikasjon";
  const staffId=clean(sender.staffId)||null;
  return {name,role,staffId,kind:staffId?"staff":"department",expertise:staffId?[...new Set(list(sender.expertise).map(clean).filter(Boolean))]:[]};
}
const TYPES = {
  previous_match:["match","Kampanalyse"], completed_match:["match","Kamprapport"],
  injury:["medical","Skaderapport"], player_load:["medical","Belastningsrapport"],
  selected_training_plan:["training","Treningsrapport"], missing_training_plan:["training","Treningsstatus"],
  saved_opponent_plan:["opponent","Motstanderrapport"], missing_opponent_plan:["opponent","Status for motstanderplan"]
};
export function buildMailReportAttachments(message={}) {
  const trigger=message.trigger||{};
  const eventType=trigger.kind==="inbox_event" && trigger.type==="medical" ? ["medical","Medisinsk hendelsesrapport"] : null;
  const type=TYPES[trigger.kind]||eventType;
  if(!type || !clean(message.id))return [];
  const facts=list(message.facts).map(f=>({label:clean(f?.label),value:clean(f?.value)})).filter(f=>f.label&&f.value);
  const body=list(message.body).map(clean).filter(Boolean);
  if(!facts.length&&!body.length)return [];
  return [{id:message.id+":report",type:type[0],title:type[1],subject:clean(message.subject),facts,body,
    reference:{matchId:clean(trigger.matchId)||null,playerId:clean(trigger.playerId)||null,opponentId:clean(trigger.opponentId)||null},
    links:list(message.links).filter(l=>clean(l?.target)&&clean(l?.label)).map(l=>({label:clean(l.label),target:clean(l.target),focusId:clean(l.focusId)}))}];
}

// Context is evidence, not new dialogue. Require a known earlier delivery date
// in the same season and conversation; same-day ordering is not inferred.
export function buildPriorMailContext(message={}, candidates=[]) {
  const thread=clean(message.threadId), kind=clean(message.source?.kind);
  const validDate=m=>Number.isSafeInteger(m.season)&&m.season>0&&Number.isSafeInteger(m.deliveredWeek)&&m.deliveredWeek>0&&Number.isSafeInteger(m.dayIndex)&&m.dayIndex>=1&&m.dayIndex<=7;
  if(!thread||!kind||!validDate(message))return [];
  const seen=new Set();
  return list(candidates).filter(m=>{
    if(!m||!clean(m.id)||m.id===message.id||seen.has(m.id)||m.threadId!==thread||m.source?.kind!==kind||!validDate(m)||m.season!==message.season)return false;
    if(m.deliveredWeek>message.deliveredWeek||(m.deliveredWeek===message.deliveredWeek&&m.dayIndex>=message.dayIndex))return false;
    seen.add(m.id);return true;
  }).sort((a,b)=>b.deliveredWeek-a.deliveredWeek||b.dayIndex-a.dayIndex||a.id.localeCompare(b.id))
    .slice(0,5).map(m=>({id:m.id,subject:clean(m.subject),sender:clean(m.sender?.name),week:m.deliveredWeek,day:m.dayIndex,
      preview:clean(m.preview)||list(m.body).map(clean).find(Boolean)||"",
      reply:m.reply&&(clean(m.reply.title)||clean(m.reply.body))?{title:clean(m.reply.title),body:clean(m.reply.body)}:null}));
}
