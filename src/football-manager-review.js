// FM AI 8.5: review recorded decisions, not causal attribution or model training.
import {normalizePlayerPromises} from "./football-player-promises.js";
const rows=x=>Array.isArray(x)?x:[];
const id=x=>typeof x==="string"&&x.trim().length>0;
const date=d=>Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d?.week)&&d.week>0&&Number.isSafeInteger(d?.day)&&d.day>=1&&d.day<=7;
const before=(a,b)=>date(a)&&date(b)&&(a.season<b.season||a.season===b.season&&(a.week<b.week||a.week===b.week&&a.day<b.day));
const equalDate=(a,b)=>date(a)&&date(b)&&a.season===b.season&&a.week===b.week&&a.day===b.day;
const delivered=t=>({season:t?.deliveredSeason,week:t?.deliveredWeek,day:t?.deliveredDay});
const copyDate=d=>({season:d.season,week:d.week,day:d.day});
function uniqueById(value){
  const map=new Map(),duplicate=new Set();
  for(const item of rows(value)){
    if(!id(item?.id))continue;
    if(map.has(item.id))duplicate.add(item.id);else map.set(item.id,item);
  }
  for(const key of duplicate)map.delete(key);
  return map;
}
function recordedChoice(t,playerId,cutoff,choice){
  return t?.type==="assistant"&&t.playerId===playerId&&id(t.id)&&t.id.startsWith("inbox:selection:")&&
    ["unused_regular","playing_return","role_changed"].includes(t.eventKind)&&
    t.resolvedChoiceId===choice&&rows(t.choices).some(c=>c?.id===choice)&&
    date(delivered(t))&&date(t.resolvedAt)&&delivered(t).season===t.resolvedAt.season&&
    (before(delivered(t),t.resolvedAt)||equalDate(delivered(t),t.resolvedAt))&&before(t.resolvedAt,cutoff);
}
function returnReview(c,playerId){
  const x=c?.lastReturnExposure;
  if(c?.playerId!==playerId||!x||!["limited_return","progressive_return"].includes(x.stage)||
    !Number.isFinite(x.recommendedMinutes)||x.recommendedMinutes<0||x.recommendedMinutes>(x.stage==="limited_return"?30:60)||
    !Number.isFinite(x.actualMinutes)||x.actualMinutes<0||x.actualMinutes>120||
    typeof x.exceeded!=="boolean"||x.exceeded!==(x.actualMinutes>x.recommendedMinutes))return null;
  return {source:"football-player-condition",stage:x.stage,recommendedMinutes:x.recommendedMinutes,
    actualMinutes:x.actualMinutes,exceeded:x.exceeded,overMinutes:Math.max(0,x.actualMinutes-x.recommendedMinutes),
    date:null,limitation:"Siste registrerte retureksponering i tilstandsmotoren er udaterert. Den dokumenterer kampbruk, ikke årsaken til en eventuell skade."};
}
export function reviewManagerDecisions({inbox={},condition=null,playerId,asOf}={}){
  if(!id(playerId)||!date(asOf))return null;
  const threads=uniqueById(inbox?.threads), promises=uniqueById(inbox?.playerPromises);
  const promiseReviews=[];
  for(const [key,p] of promises){
    const t=threads.get(key);
    if(p.playerId!==playerId||!recordedChoice(t,playerId,asOf,"promise_minutes_30")||t.eventKind!=="unused_regular"||
      !equalDate(p.opened,t.resolvedAt))continue;
    // Recalculate from only observations known before the review cutoff.
    const observationRows=rows(p.observations).filter(o=>before(o?.date,asOf));
    const normalized=normalizePlayerPromises([{...p,observations:observationRows,
      status:p.status==="expired"&&p.opened.season<asOf.season?"expired":"active"}])[0];
    if(!normalized)continue;
    promiseReviews.push({source:"football-player-promises",id:key,opened:copyDate(normalized.opened),
      actualMinutes:normalized.observations.reduce((sum,o)=>sum+o.minutes,0),targetMinutes:30,
      observedAvailableMatches:normalized.observations.length,targetMatches:3,status:normalized.status,
      matchIds:normalized.observations.map(o=>o.matchId)});
  }
  promiseReviews.sort((a,b)=>a.opened.season-b.opened.season||a.opened.week-b.opened.week||a.opened.day-b.opened.day||a.id.localeCompare(b.id));
  const development=[];
  for(const [key,t] of threads){
    if(!recordedChoice(t,playerId,asOf,"plan_role_training"))continue;
    const followups=[...threads.values()].filter(f=>{
      if(f.playerId!==playerId||f.type!=="training"||f.eventKind!=="development-followup"||
        !date(delivered(f))||delivered(f).season!==t.resolvedAt.season||
        !before(t.resolvedAt,delivered(f))||!before(delivered(f),asOf))return false;
      const refs=[...new Set(rows(f.sourceSignals).filter(s=>typeof s==="string"&&s.startsWith("development-plan:")))];
      return refs.length===1&&refs[0]==="development-plan:"+key;
    }).sort((a,b)=>a.deliveredWeek-b.deliveredWeek||a.deliveredDay-b.deliveredDay||a.id.localeCompare(b.id));
    development.push({source:"football-inbox-events",id:key,opened:copyDate(t.resolvedAt),
      status:followups.length?"followup_recorded":"no_documented_followup",
      followup:followups.length?{id:followups[0].id,date:delivered(followups[0])}:null});
  }
  development.sort((a,b)=>a.opened.season-b.opened.season||a.opened.week-b.opened.week||a.opened.day-b.opened.day||a.id.localeCompare(b.id));
  const medical=returnReview(condition,playerId);
  if(!medical&&!promiseReviews.length&&!development.length)return null;
  const counts={fulfilled:0,broken:0,active:0,expired:0};
  for(const p of promiseReviews)counts[p.status]++;
  return {playerId,asOf:copyDate(asOf),medical,promises:promiseReviews,development,
    counts,developmentFollowups:development.filter(p=>p.status==="followup_recorded").length,
    lessons:[...(medical?.exceeded?["Sammenlign faktisk kampbruk med motorens anbefalte returdose før neste laguttak."]:[]),
      ...(counts.broken?["Tidligere spilletidsløfter ble ikke innfridd. Vurder realistisk kampbruk før nye løfter."]:[]),
      ...(development.some(p=>p.status==="no_documented_followup")?["Noen rolletreningsplaner mangler dokumentert oppfølging. Undersøk treningshistorikken."]:[])],
    limitation:"Registrert historikk, ikke bevis på årsak, skadeutfall eller læring i en språkmodell. Manglende oppfølging er ikke dokumentert svikt."};
}
