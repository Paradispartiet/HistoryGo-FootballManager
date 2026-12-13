// FM 7.0: fictional trust proxy based on completed, dated communication cycles.
// Not a historical personality assessment or proof of fulfilled promises.
function dateKey(d){return Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d?.week)&&d.week>0&&Number.isSafeInteger(d?.day)&&d.day>=1&&d.day<=7?{season:d.season,week:d.week,day:d.day}:null}
function delivered(t){return dateKey({season:t?.deliveredSeason,week:t?.deliveredWeek,day:t?.deliveredDay})}
function before(a,b){return Boolean(a&&b&&a.season===b.season&&(a.week<b.week||(a.week===b.week&&a.day<b.day)))}
function answered(t){const d=delivered(t),r=dateKey(t?.resolvedAt);return Boolean(d&&r&&d.season===r.season&&!before(r,d)&&t.resolvedChoiceId&&Array.isArray(t.choices)&&t.choices.some(c=>c?.id===t.resolvedChoiceId))}
function selection(t,id){return typeof t?.id==="string"&&t.id.startsWith("inbox:selection:")&&t.type==="assistant"&&t.playerId===id&&typeof t.conversationId==="string"&&t.conversationId.length>0}
export function getPlayerTrust(threads,playerId,asOf){
  const cutoff=dateKey(asOf);
  if(!cutoff||typeof playerId!=="string"||!playerId.trim())return null;
  const rows=Array.isArray(threads)?threads.filter(t=>selection(t,playerId)):[],byId=new Map(),duplicate=new Set();
  for(const t of rows){if(byId.has(t.id))duplicate.add(t.id);else byId.set(t.id,t)}
  const completed=new Set();
  for(const t of rows){
    if(duplicate.has(t.id)||!answered(t)||!before(dateKey(t.resolvedAt),cutoff)||!["playing_return","role_changed"].includes(t.eventKind))continue;
    const refs=[...new Set((Array.isArray(t.sourceSignals)?t.sourceSignals:[]).filter(s=>typeof s==="string"&&s.startsWith("prior-decision:")))];
    if(refs.length!==1)continue;
    const id=refs[0].slice("prior-decision:".length),prior=byId.get(id);
    if(!prior||duplicate.has(id)||prior.id===t.id||prior.conversationId!==t.conversationId||!answered(prior)||!before(dateKey(prior.resolvedAt),delivered(t)))continue;
    if(prior.eventKind!==(t.eventKind==="playing_return"?"unused_regular":"role_changed"))continue;
    completed.add(id);
  }
  const count=completed.size;
  return {version:1,source:"simulation",completed:count,score:Math.min(80,50+count*5),band:count>=3?"established":count>=1?"developing":"neutral"};
}
