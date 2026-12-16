// FM 7.1: explicit simulated playing-time commitments, not inferred promises.
function date(d){return Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d?.week)&&d.week>0&&Number.isSafeInteger(d?.day)&&d.day>=1&&d.day<=7?{season:d.season,week:d.week,day:d.day}:null}
function before(a,b){return Boolean(a&&b&&a.season===b.season&&(a.week<b.week||(a.week===b.week&&a.day<b.day)))}
function validId(s){return typeof s==="string"&&s.trim().length>0}
export function normalizePlayerPromises(value){
  const out=[],ids=new Set();
  for(const p of Array.isArray(value)?value:[]){
    const opened=date(p?.opened);
    if(!opened||!validId(p?.id)||!validId(p.playerId)||!validId(p.playerName)||ids.has(p.id))continue;
    const observations=[],seen=new Set();let last=opened;
    for(const o of Array.isArray(p.observations)?p.observations:[]){
      const d=date(o?.date);
      if(!validId(o?.matchId)||seen.has(o.matchId)||!before(last,d)||!Number.isFinite(o.minutes)||o.minutes<0||o.minutes>120||observations.length>=3)continue;
      observations.push({matchId:o.matchId,date:d,minutes:o.minutes});seen.add(o.matchId);last=d;
      if(observations.reduce((s,x)=>s+x.minutes,0)>=30)break;
    }
    const minutes=observations.reduce((s,x)=>s+x.minutes,0);
    const status=minutes>=30?"fulfilled":observations.length===3?"broken":p.status==="expired"?"expired":"active";
    ids.add(p.id);out.push({id:p.id,playerId:p.playerId,playerName:p.playerName,opened,observations,status});
  }
  return out;
}
export function openPlayerPromise(value,thread,decisionDate){
  const rows=normalizePlayerPromises(value),d=date(decisionDate),delivered=date({season:thread?.deliveredSeason,week:thread?.deliveredWeek,day:thread?.deliveredDay});
  if(!d||!delivered||d.season!==delivered.season||before(d,delivered)||thread?.type!=="assistant"||thread.eventKind!=="unused_regular"||!validId(thread.playerId)||!validId(thread.playerName)||!validId(thread.id)||!thread.id.startsWith("inbox:selection:")||rows.some(p=>p.id===thread.id||p.playerId===thread.playerId&&p.status==="active"&&p.opened.season===d.season))return null;
  return [...rows,{id:thread.id,playerId:thread.playerId,playerName:thread.playerName,opened:d,observations:[],status:"active"}];
}
export function advancePlayerPromises(value,match,matchDate){
  const rows=normalizePlayerPromises(value),d=date(matchDate);
  if(!d)return {promises:rows,settled:[]};
  const selection=match?.selectionSnapshot,appearances=match?.appearances;
  const valid=validId(match?.matchId)&&Array.isArray(selection)&&Array.isArray(appearances)&&appearances.length>0&&appearances.every(a=>validId(a?.playerId)&&Number.isFinite(a.minutes)&&a.minutes>=0&&a.minutes<=120)&&selection.every(a=>validId(a?.playerId)&&typeof a.started==="boolean")&&new Set(selection.map(a=>a.playerId)).size===selection.length&&selection.every(a=>!a.started||appearances.some(b=>b.playerId===a.playerId&&b.minutes>0));
  const settled=[];
  const promises=rows.map(p=>{
    if(p.status!=="active")return p;
    if(d.season>p.opened.season)return {...p,status:"expired"};
    if(!valid||!before(p.observations.at(-1)?.date||p.opened,d)||p.observations.some(o=>o.matchId===match.matchId))return p;
    const player=selection.find(a=>a.playerId===p.playerId);
    if(!player||player.available!==true)return p;
    const minutes=appearances.filter(a=>a.playerId===p.playerId).reduce((s,a)=>s+a.minutes,0);
    if(minutes>120)return p;
    const next=normalizePlayerPromises([{...p,observations:[...p.observations,{matchId:match.matchId,date:d,minutes}]}])[0];
    if(next.status!=="active")settled.push(next);
    return next;
  });
  return {promises,settled};
}
export function promiseTrustAdjustment(value,playerId,asOf,patience=50){
  const d=date(asOf);if(!d)return 0;
  const rows=normalizePlayerPromises(value).filter(p=>p.playerId===playerId&&p.opened.season===d.season&&before(p.observations.at(-1)?.date,d));
  return rows.reduce((s,p)=>s+(p.status==="fulfilled"?3:p.status==="broken"?-(patience<45?8:5):0),0);
}
