// FM AI 11.4: explicit local checkpoints of recommendations, never implicit career writes.
const rows=x=>Array.isArray(x)?x:[];
const id=x=>typeof x==="string"&&x.trim().length>0&&x.length<=300;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const score=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=100;
const round=x=>Math.round(x*100)/100;
const unique=(a,key)=>new Set(a.map(key)).size===a.length;
const validDate=d=>int(d?.season)&&d.season>0&&int(d.week)&&d.week>0&&int(d.day)&&d.day>=1&&d.day<=7;
const dayIndex=d=>d.week*7+d.day;
const copyDate=d=>({season:d.season,week:d.week,day:d.day});
const fail=reason=>({status:"unavailable",reason,execution:false});
const MAX_CHECKPOINTS=8;
export const CAREER_REVIEW_LIMIT=MAX_CHECKPOINTS;
export function careerReviewStorageKey(careerId){return id(careerId)?"fm-ai-career-review.v1:"+encodeURIComponent(careerId):null;}
function readContext(c){
  if(!id(c?.careerId)||!id(c?.seasonKey)||!validDate(c.asOf)||!Array.isArray(c.fixtures)||!Array.isArray(c.matchIds)||!Array.isArray(c.conditions)||
    !c.fixtures.every(f=>id(f?.fixtureId)&&int(f.round)&&f.round>0&&["scheduled","completed"].includes(f.status)&&typeof f.played==="boolean"&&(!f.played||f.status==="completed"))||
    !unique(c.fixtures,f=>f.fixtureId)||!unique(c.fixtures,f=>f.round)||!c.matchIds.every(id)||!unique(c.matchIds,x=>x))return null;
  const conditions=new Map();
  for(const p of c.conditions){
    if(!id(p?.playerId)||conditions.has(p.playerId))return null;
    if(int(p.matchesPlayed)&&typeof p.minutesPlayed==="number"&&Number.isFinite(p.minutesPlayed)&&p.minutesPlayed>=0&&score(p.load))
      conditions.set(p.playerId,p);
  }
  return {...c,conditions};
}
function validRecord(r){
  return r?.version==="fm-ai-career-checkpoint.v1"&&id(r.careerId)&&id(r.seasonKey)&&validDate(r.asOf)&&id(r.key)&&
    Array.isArray(r.fixtures)&&r.fixtures.length>=2&&r.fixtures.length<=3&&unique(r.fixtures,f=>f.fixtureId)&&
    r.fixtures.every((f,i)=>id(f?.fixtureId)&&int(f.round)&&f.round>0&&(!i||f.round===r.fixtures[i-1].round+1))&&
    Array.isArray(r.completedBefore)&&r.completedBefore.every(id)&&unique(r.completedBefore,x=>x)&&
    Array.isArray(r.matchIdsBefore)&&r.matchIdsBefore.every(id)&&unique(r.matchIdsBefore,x=>x)&&
    Array.isArray(r.players)&&r.players.length>=11&&r.players.length<=300&&unique(r.players,p=>p.playerId)&&
    r.players.every(p=>id(p.playerId)&&typeof p.name==="string"&&typeof p.baselineMinutes==="number"&&Number.isFinite(p.baselineMinutes)&&p.baselineMinutes>=0&&
      int(p.baselineMatches)&&int(p.plannedMinutes)&&p.plannedMinutes<=90*r.fixtures.length&&score(p.baselineLoad)&&
      score(p.projectedLoad))&&r.players.reduce((n,p)=>n+p.plannedMinutes,0)===990*r.fixtures.length;
}
export function createCareerCheckpoint({advice,context}={}){
  const c=readContext(context);
  const arm=advice?.revised;
  if(!c||!["adaptive","season"].includes(advice?.status)||advice.execution!==false||!Array.isArray(arm?.weeks)||arm.weeks.length<2)
    return fail("En gyldig, gjennomførbar revidert kampplan og aktiv karriere kreves.");
  const weeks=arm.weeks.slice(0,3);
  const pending=c.fixtures.filter(f=>f.status==="scheduled").sort((a,b)=>a.round-b.round);
  if(weeks.some((w,i)=>w.fixtureId!==pending[i]?.fixtureId||w.round!==pending[i]?.round||
    !Array.isArray(w.players)||!unique(w.players,p=>p.playerId)||w.players.reduce((n,p)=>n+p.minutes,0)!==990||
    w.players.some(p=>!id(p.playerId)||![0,90].includes(p.minutes)||!score(p.after?.load))))return fail("Kampplanen samsvarer ikke med de neste registrerte serierundene.");
  const last=weeks.at(-1),players=[];
  for(const p of last.players){
    const baseline=c.conditions.get(p.playerId);
    const entries=weeks.map(w=>w.players.find(x=>x.playerId===p.playerId));
    if(!baseline||entries.some(x=>!x)||entries[0].before?.load!==baseline.load)return fail("Spillergrunnlaget er endret. Beregn planen på nytt.");
    players.push({playerId:p.playerId,name:typeof p.name==="string"?p.name:p.playerId,baselineMinutes:baseline.minutesPlayed,
      baselineMatches:baseline.matchesPlayed,baselineLoad:baseline.load,plannedMinutes:entries.reduce((n,x)=>n+x.minutes,0),projectedLoad:p.after.load});
  }
  if(weeks.some(w=>w.players.length!==players.length||w.players.some(p=>!players.some(x=>x.playerId===p.playerId))))return fail("Ulik spillerdekning mellom rundene.");
  const record={version:"fm-ai-career-checkpoint.v1",careerId:c.careerId,seasonKey:c.seasonKey,asOf:copyDate(c.asOf),
    key:[c.asOf.season,c.asOf.week,c.asOf.day,weeks[0].round,weeks.length].join(":"),
    fixtures:weeks.map(w=>({fixtureId:w.fixtureId,round:w.round})),completedBefore:c.fixtures.filter(f=>f.status==="completed").map(f=>f.fixtureId),
    matchIdsBefore:[...c.matchIds],players};
  return validRecord(record)?{status:"checkpoint",record,execution:false}:fail("Kontrollpunktet kunne ikke valideres.");
}
export function evaluateCareerCheckpoint(record,context){
  const c=readContext(context);
  if(!validRecord(record)||!c||record.careerId!==c.careerId||record.seasonKey!==c.seasonKey||record.asOf.season!==c.asOf.season)
    return fail("Kontrollpunktet tilhører ikke denne aktive sesongen og karrieren.");
  if(dayIndex(c.asOf)<dayIndex(record.asOf))return fail("Karrieren er rullet tilbake før kontrollpunktet.");
  const current=new Map(c.fixtures.map(f=>[f.fixtureId,f]));
  const completed=new Set(c.fixtures.filter(f=>f.status==="completed").map(f=>f.fixtureId));
  const planned=new Set(record.fixtures.map(f=>f.fixtureId)),before=new Set(record.completedBefore);
  if(record.completedBefore.some(x=>!completed.has(x))||record.fixtures.some(f=>current.get(f.fixtureId)?.round!==f.round))return fail("Terminlisten eller tidligere resultater er endret.");
  const played=record.fixtures.filter(f=>current.get(f.fixtureId)?.played);
  if(record.fixtures.some(f=>completed.has(f.fixtureId)&&!current.get(f.fixtureId)?.played))return fail("En planlagt kamp ble administrativt avgjort eller mangler dokumentert spill.");
  if([...completed].some(x=>!before.has(x)&&!planned.has(x)))return fail("Flere seriekamper er spilt enn kontrollpunktet dekker; kampminuttene kan ikke isoleres.");
  if(record.matchIdsBefore.some((x,i)=>c.matchIds[i]!==x))return fail("Kampregisteret er nullstilt eller endret.");
  if(played.length!==record.fixtures.length)return {status:"pending",played:played.length,requested:record.fixtures.length,execution:false};
  if(c.matchIds.length-record.matchIdsBefore.length!==played.length)return fail("Kampregisterets nye registreringer samsvarer ikke i antall med de planlagte serierundene.");
  const players=[],unknown=[];
  for(const p of record.players){
    const actual=c.conditions.get(p.playerId),matches=actual?actual.matchesPlayed-p.baselineMatches:null,minutes=actual?actual.minutesPlayed-p.baselineMinutes:null;
    if(!actual||matches<0||matches>played.length||minutes<0||minutes>120*matches||(matches===0&&minutes!==0)){unknown.push(p.playerId);continue;}
    players.push({playerId:p.playerId,name:p.name,plannedMinutes:p.plannedMinutes,actualMinutes:minutes,minuteDelta:round(minutes-p.plannedMinutes),
      baselineLoad:p.baselineLoad,projectedLoad:p.projectedLoad,currentLoad:actual.load});
  }
  const coveredPlanned=players.reduce((n,p)=>n+p.plannedMinutes,0),coveredActual=players.reduce((n,p)=>n+p.actualMinutes,0);
  const lessons=[];
  const differences=players.filter(p=>Math.abs(p.minuteDelta)>=90);
  if(differences.length)lessons.push({code:"reconsider_usage",text:"Minst én kamps forskjell i planlagt og registrert kampbruk for "+differences.length+" spillere. Vurder neste laguttak med oppdatert fysisk grunnlag."});
  if(unknown.length)lessons.push({code:"missing_evidence",text:"Manglende eller endret spillergrunnlag: ikke tolk det som null kampbruk."});
  if(!differences.length&&players.length)lessons.push({code:"small_observed_gap",text:"Ingen målte spillere avviker med 90 minutter eller mer. Dette bekrefter ikke at rådet var årsaken til kampbruken eller at det var optimalt."});
  return {status:players.length?"review":"unavailable",execution:false,played:played.length,requested:record.fixtures.length,coverage:{known:players.length,total:record.players.length},
    players,unknown,coveredPlanned,coveredActual,lessons,reason:players.length?null:"Ingen spillere har sammenlignbare registreringer.",
    limitation:"Registrerte kampminutter fra tilstandsmotorens kumulative tellere; kontrollert mot uendret tidligere kampregister og antall nye registreringer samt gjennomførte terminlistekamper. Registeret knytter ikke alle spillerminutter til enkeltkamper her. Nåværende belastning vises separat fordi treningstidspunkt og faktiske kamphendelser kan avvike. Ingen årsaksvurdering, resultatprognose, automatisk læring eller karriereendring."};
}
export function readCareerCheckpoints(storage,careerId){
  const key=careerReviewStorageKey(careerId);if(!key)return [];
  try{const raw=JSON.parse(storage.getItem(key)??"[]");return Array.isArray(raw)?raw.filter(r=>validRecord(r)&&r.careerId===careerId).slice(0,MAX_CHECKPOINTS):[];}catch{return [];}
}
export function saveCareerCheckpoint(storage,record){
  if(!validRecord(record))return fail("Ugyldig kontrollpunkt.");
  try{
    const key=careerReviewStorageKey(record.careerId),current=readCareerCheckpoints(storage,record.careerId);
    if(current.some(r=>r.key===record.key&&r.seasonKey===record.seasonKey))return fail("Et kontrollpunkt fra samme karrieretidspunkt finnes allerede.");
    if(current.length>=MAX_CHECKPOINTS)return fail("Åtte kontrollpunkter er lagret. Fjern et gammelt kontrollpunkt først.");
    storage.setItem(key,JSON.stringify([...current,record]));return {status:"saved"};
  }catch{return fail("Lokal lagring er ikke tilgjengelig.");}
}
export function removeCareerCheckpoint(storage,careerId,seasonKey,checkpointKey){
  try{
    const key=careerReviewStorageKey(careerId);if(!key)return false;
    const current=readCareerCheckpoints(storage,careerId),next=current.filter(r=>r.seasonKey!==seasonKey||r.key!==checkpointKey);
    if(next.length===current.length)return false;
    if(next.length)storage.setItem(key,JSON.stringify(next));else storage.removeItem(key);
    return true;
  }catch{return false;}
}
