// FM AI 11.8 — explicit long-term career archive, separate from live workload evidence.
import {readCareerExperiences} from "./football-manager-experience-advisor.js";
import {CLUB_PRIORITIES} from "./football-manager-club-strategy.js";
const id=x=>typeof x==="string"&&x.trim().length>0&&x.length<=300;
const positive=x=>Number.isSafeInteger(x)&&x>0;
const date=d=>positive(d?.season)&&positive(d?.week)&&positive(d?.day)&&d.day<=7;
const day=d=>d.week*7+d.day;
const copyDate=d=>({season:d.season,week:d.week,day:d.day});
const unique=a=>new Set(a).size===a.length;
const stable=(a,b)=>a<b?-1:a>b?1:0;
const matchIds=a=>Array.isArray(a)&&a.length<=300&&a.every(id)&&unique(a);
const sameDate=(a,b)=>date(a)&&date(b)&&a.season===b.season&&a.week===b.week&&a.day===b.day;
const fail=reason=>({status:"unavailable",execution:false,reason});
const bounded=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
export const CAREER_MEMORY_LIMIT=32;
export function careerMemoryStorageKey(careerId){return id(careerId)?"fm-ai-career-memory.v1:"+encodeURIComponent(careerId):null;}
function contextValid(c){
  return id(c?.careerId)&&id(c?.seasonKey)&&date(c.asOf)&&matchIds(c.matchIds)&&Array.isArray(c.fixtures)&&
    c.fixtures.every(f=>id(f?.fixtureId)&&positive(f.round)&&["scheduled","completed"].includes(f.status)&&typeof f.played==="boolean"&&(!f.played||f.status==="completed"))&&
    unique(c.fixtures.map(f=>f.fixtureId))&&unique(c.fixtures.map(f=>f.round));
}
function validEntry(e){
  if(e?.version!=="fm-ai-career-memory.v1"||!id(e.careerId)||!id(e.seasonKey)||!id(e.key)||!date(e.asOf)||!matchIds(e.matchIds))return false;
  if(e.kind==="preference")return e.key===String(e.asOf.week)&&CLUB_PRIORITIES.includes(e.priority)&&
    bounded(e.horizon,9)&&e.horizon>=4&&positive(e.comparableRounds)&&e.comparableRounds<=e.horizon&&id(e.fixtureId)&&positive(e.round);
  if(e.kind!=="experience"||!Array.isArray(e.fixtures)||e.fixtures.length<2||e.fixtures.length>3||
    !unique(e.fixtures.map(f=>f?.fixtureId))||!e.fixtures.every((f,i)=>id(f.fixtureId)&&positive(f.round)&&(!i||f.round===e.fixtures[i-1].round+1))||
    e.matchIds.length<e.fixtures.length||!Array.isArray(e.players)||!e.players.length||e.players.length>300||!unique(e.players.map(p=>p?.playerId)))return false;
  return e.players.every(p=>id(p.playerId)&&Number.isFinite(p.plannedMinutes)&&p.plannedMinutes>=0&&p.plannedMinutes<=90*e.fixtures.length&&
    Number.isFinite(p.actualMinutes)&&p.actualMinutes>=0&&p.actualMinutes<=120*e.fixtures.length);
}
function conflicts(a,b){
  if(a.careerId!==b.careerId||a.seasonKey!==b.seasonKey||a.kind!==b.kind)return false;
  return a.kind==="preference"?a.key===b.key:a.key===b.key||a.fixtures.some(f=>b.fixtures.some(g=>g.fixtureId===f.fixtureId));
}
function clean(entries,careerId){
  const result=[];
  for(const e of Array.isArray(entries)?entries:[]){
    if(validEntry(e)&&e.careerId===careerId&&!result.some(x=>conflicts(x,e)))result.push(e);
    if(result.length>=CAREER_MEMORY_LIMIT)break;
  }
  return result;
}
export function readCareerMemory(storage,careerId){
  const key=careerMemoryStorageKey(careerId);if(!key)return [];
  try{return clean(JSON.parse(storage.getItem(key)??"[]"),careerId);}catch{return [];}
}
function append(storage,e){
  if(!validEntry(e))return fail("Ugyldig historisk oppføring.");
  const records=readCareerMemory(storage,e.careerId);
  if(records.some(x=>conflicts(x,e)))return fail("Denne uken eller kampperioden er allerede arkivert.");
  if(records.length>=CAREER_MEMORY_LIMIT)return fail("32 oppføringer er lagret. Fjern en oppføring før du arkiverer flere.");
  storage.setItem(careerMemoryStorageKey(e.careerId),JSON.stringify([...records,e]));return {status:"saved",execution:false};
}
export function archiveCareerExperience(storage,{context,seasonKey,checkpointKey}={}){
  if(!contextValid(context)||seasonKey!==context.seasonKey)return fail("Arkiver erfaringen mens den tilhører den aktive sesongen.");
  try{
    const source=readCareerExperiences(storage,context.careerId).find(e=>e.seasonKey===seasonKey&&e.checkpointKey===checkpointKey);
    if(!source||source.asOf.season!==context.asOf.season||day(source.asOf)>day(context.asOf)||
      !source.matchIds.every((x,i)=>context.matchIds[i]===x)||
      !source.fixtures.every(f=>context.fixtures.some(x=>x.fixtureId===f.fixtureId&&x.round===f.round&&x.status==="completed"&&x.played===true)))
      return fail("Den beholdte erfaringen kan ikke bekreftes mot kampregisteret.");
    return append(storage,{version:"fm-ai-career-memory.v1",kind:"experience",careerId:source.careerId,seasonKey:source.seasonKey,
      key:source.checkpointKey,asOf:copyDate(source.asOf),matchIds:[...source.matchIds],fixtures:source.fixtures.map(f=>({...f})),
      players:source.players.map(p=>({playerId:p.playerId,plannedMinutes:p.plannedMinutes,actualMinutes:p.actualMinutes}))});
  }catch{return fail("Lokal lagring er ikke tilgjengelig.");}
}
export function rememberClubPreference(storage,{context,snapshot,advice,fixtureId}={}){
  if(!contextValid(context)||!sameDate(context.asOf,snapshot?.asOf)||advice?.status!=="club_strategy"||
    advice.execution!==false||!CLUB_PRIORITIES.includes(advice.priority)||!positive(advice.comparableRounds)||
    !bounded(advice.horizon,9)||advice.horizon<4||advice.comparableRounds>advice.horizon)
    return fail("Beregn klubbstrategien på nytt med den aktive karrierens grunnlag.");
  const fixture=context.fixtures.filter(f=>f.status==="scheduled").sort((a,b)=>a.round-b.round)[0];
  if(!fixture||fixture.fixtureId!==fixtureId||advice.periods?.[0]?.firstRound!==fixture.round)
    return fail("Den beregnede strategien samsvarer ikke med neste ligakamp.");
  try{return append(storage,{version:"fm-ai-career-memory.v1",kind:"preference",careerId:context.careerId,seasonKey:context.seasonKey,
    key:String(context.asOf.week),asOf:copyDate(context.asOf),matchIds:[...context.matchIds],fixtureId:fixture.fixtureId,round:fixture.round,
    priority:advice.priority,horizon:advice.horizon,comparableRounds:advice.comparableRounds});}
  catch{return fail("Lokal lagring er ikke tilgjengelig.");}
}
export function removeCareerMemory(storage,careerId,seasonKey,kind,key){
  try{
    const storageKey=careerMemoryStorageKey(careerId);if(!storageKey)return false;
    const entries=readCareerMemory(storage,careerId),next=entries.filter(e=>e.seasonKey!==seasonKey||e.kind!==kind||e.key!==key);
    if(next.length===entries.length)return false;
    if(next.length)storage.setItem(storageKey,JSON.stringify(next));else storage.removeItem(storageKey);
    return true;
  }catch{return false;}
}
export function summarizeCareerMemory(entries,context){
  if(!contextValid(context))return fail("Aktiv karriere kreves.");
  const all=clean(entries,context.careerId),visible=[],excluded=[];
  for(const e of all){
    if(e.asOf.season<context.asOf.season){visible.push({...e,historical:true});continue;}
    const current=e.asOf.season===context.asOf.season&&e.seasonKey===context.seasonKey&&day(e.asOf)<=day(context.asOf)&&
      e.matchIds.every((x,i)=>context.matchIds[i]===x)&&
      (e.kind==="experience"?e.fixtures.every(f=>context.fixtures.some(x=>x.fixtureId===f.fixtureId&&x.round===f.round&&x.status==="completed"&&x.played===true)):
        context.fixtures.some(f=>f.fixtureId===e.fixtureId&&f.round===e.round));
    if(current)visible.push({...e,historical:false});else excluded.push(e);
  }
  const groups=new Map(),counts=Object.fromEntries(CLUB_PRIORITIES.map(p=>[p,0]));
  for(const e of visible){
    const key=JSON.stringify([e.asOf.season,e.seasonKey]);
    const g=groups.get(key)??{season:e.asOf.season,seasonKey:e.seasonKey,historical:e.historical,preferences:[],experiences:[]};
    if(e.kind==="preference"){g.preferences.push(e);counts[e.priority]++;}
    else g.experiences.push({...e,coveredPlayers:e.players.length,plannedMinutes:e.players.reduce((n,p)=>n+p.plannedMinutes,0),
      actualMinutes:e.players.reduce((n,p)=>n+p.actualMinutes,0),largeDeviations:e.players.filter(p=>Math.abs(p.actualMinutes-p.plannedMinutes)>=90).length});
    groups.set(key,g);
  }
  const ranking=CLUB_PRIORITIES.slice().sort((a,b)=>counts[b]-counts[a]||stable(a,b));
  const preferred=counts[ranking[0]]>=2&&counts[ranking[0]]>counts[ranking[1]]?ranking[0]:null;
  return {status:"memory",execution:false,total:all.length,visibleCount:visible.length,excludedCount:excluded.length,excluded,
    seasons:[...groups.values()].sort((a,b)=>b.season-a.season||stable(a.seasonKey,b.seasonKey)),
    preferenceCounts:counts,suggestedPriority:preferred,
    limitation:"Historisk arkiv av eksplisitt valgte strategiprofiler og beholdte kampbruksevalueringer. Tidligere sesonger kan ikke etterprøves mot dagens kampregister. Valg er preferanser, ikke bevis på gjennomført taktikk eller sportslig suksess. Et unikt mest valgt alternativ med minst to registreringer kan foreslås i strategivelgeren. Arkivet påvirker aldri dagens fysiske vurderinger, spillerverdier eller laguttak automatisk."};
}
