// Read-only presentation of actual sender metadata and frozen report evidence.
const clean = value => typeof value === "string" ? value.trim() : "";
const list = value => Array.isArray(value) ? value : [];
export function buildMailSenderProfile(sender={}) {
  const name=clean(sender.name)||"Klubbkontoret";
  const role=clean(sender.role)||"Klubbkommunikasjon";
  const staffId=clean(sender.staffId)||null;
  return {name,role,staffId,kind:staffId?"staff":"department",expertise:staffId?[...new Set(list(sender.expertise).map(clean).filter(Boolean))]:[],voice:staffId&&clean(sender.voice?.style)&&clean(sender.voice?.focus)?{style:clean(sender.voice.style),focus:clean(sender.voice.focus)}:null};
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
  const type=TYPES[trigger.kind]||eventType||(trigger.kind==="decision_followup"?["followup","Oppfølgingsrapport"]:null);
  if(!type || !clean(message.id))return [];
  const facts=list(message.facts).map(f=>({label:clean(f?.label),value:clean(f?.value)})).filter(f=>f.label&&f.value);
  const body=list(message.body).map(clean).filter(Boolean);
  if(!facts.length&&!body.length)return [];
  return [{id:message.id+":report",type:type[0],title:type[1],subject:clean(message.subject),facts,body,
    reference:{matchId:clean(trigger.matchId)||null,playerId:clean(trigger.playerId)||null,opponentId:clean(trigger.opponentId)||null},
    links:list(message.links).filter(l=>clean(l?.target)&&clean(l?.label)).map(l=>({label:clean(l.label),target:clean(l.target),focusId:clean(l.focusId)}))}];
}
