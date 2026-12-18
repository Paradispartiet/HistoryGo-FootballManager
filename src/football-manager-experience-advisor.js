// FM AI 11.5: explicitly retained, bounded observational memory, not model training.
import {evaluateCareerCheckpoint,readCareerCheckpoints} from "./football-manager-career-review.js";
import {buildAdaptiveCampaignAdvice} from "./football-manager-coupled-campaign.js";
const id=x=>typeof x==="string"&&x.trim().length>0&&x.length<=300;
const date=d=>Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d.week)&&d.week>0&&Number.isSafeInteger(d.day)&&d.day>=1&&d.day<=7;
const ordinal=d=>d.week*7+d.day;
const unique=a=>new Set(a).size===a.length;
const stable=(a,b)=>a<b?-1:a>b?1:0;
export const EXPERIENCE_LIMIT=8;
export const EXPERIENCE_MAX_ROUNDS_OLD=6;
export function experienceStorageKey(careerId){return id(careerId)?"fm-ai-experience.v1:"+encodeURIComponent(careerId):null;}
const fail=reason=>({status:"unavailable",execution:false,reason});
function valid(e){
  return e?.version==="fm-ai-experience.v1"&&id(e.careerId)&&id(e.seasonKey)&&id(e.checkpointKey)&&date(e.asOf)&&
    Array.isArray(e.fixtures)&&e.fixtures.length>=2&&e.fixtures.length<=3&&unique(e.fixtures.map(f=>f?.fixtureId))&&
    e.fixtures.every((f,i)=>id(f.fixtureId)&&Number.isSafeInteger(f.round)&&f.round>0&&(!i||f.round===e.fixtures[i-1].round+1))&&
    Array.isArray(e.matchIds)&&e.matchIds.every(id)&&unique(e.matchIds)&&e.matchIds.length>=e.fixtures.length&&
    Array.isArray(e.players)&&e.players.length>0&&e.players.length<=300&&unique(e.players.map(p=>p?.playerId))&&
    e.players.every(p=>id(p.playerId)&&Number.isFinite(p.plannedMinutes)&&p.plannedMinutes>=0&&p.plannedMinutes<=90*e.fixtures.length&&
      Number.isFinite(p.actualMinutes)&&p.actualMinutes>=0&&p.actualMinutes<=120*e.fixtures.length);
}
export function createCareerExperience(record,context){
  const r=evaluateCareerCheckpoint(record,context);
  if(r.status!=="review")return fail(r.reason??"Kampperioden må være gjennomført og evaluert først.");
  const e={version:"fm-ai-experience.v1",careerId:record.careerId,seasonKey:record.seasonKey,checkpointKey:record.key,
    asOf:{...context.asOf},fixtures:record.fixtures.map(f=>({...f})),matchIds:[...context.matchIds],
    players:r.players.map(p=>({playerId:p.playerId,plannedMinutes:p.plannedMinutes,actualMinutes:p.actualMinutes}))};
  return valid(e)?{status:"experience",experience:e,execution:false}:fail("Erfaringen kunne ikke valideres.");
}
export function readCareerExperiences(storage,careerId){
  const key=experienceStorageKey(careerId);if(!key)return [];
  try{const value=JSON.parse(storage.getItem(key)??"[]");return Array.isArray(value)?value.filter(e=>valid(e)&&e.careerId===careerId).slice(0,EXPERIENCE_LIMIT):[];}catch{return [];}
}
export function saveCareerExperience(storage,{record,context}={}){
  try{
    // Do not accept arbitrary, detached observations: re-evaluate an actual stored checkpoint.
    const stored=readCareerCheckpoints(storage,context?.careerId).find(r=>r.key===record?.key&&r.seasonKey===record?.seasonKey);
    if(!stored)return fail("Et lagret kontrollpunkt kreves.");
    const built=createCareerExperience(stored,context);if(built.status!=="experience")return built;
    const e=built.experience,current=readCareerExperiences(storage,e.careerId);
    if(current.some(x=>x.seasonKey===e.seasonKey&&x.fixtures.some(f=>e.fixtures.some(y=>y.fixtureId===f.fixtureId))))
      return fail("En erfaring dekker allerede minst én av disse kampene. Overlapp telles ikke dobbelt.");
    if(current.length>=EXPERIENCE_LIMIT)return fail("Åtte erfaringer er lagret. Fjern en tidligere erfaring først.");
    storage.setItem(experienceStorageKey(e.careerId),JSON.stringify([...current,e]));return {status:"saved"};
  }catch{return fail("Lokal lagring er ikke tilgjengelig.");}
}
export function removeCareerExperience(storage,careerId,seasonKey,checkpointKey){
  try{const key=experienceStorageKey(careerId);if(!key)return false;const current=readCareerExperiences(storage,careerId);
    const next=current.filter(e=>e.seasonKey!==seasonKey||e.checkpointKey!==checkpointKey);
    if(next.length===current.length)return false;
    if(next.length)storage.setItem(key,JSON.stringify(next));else storage.removeItem(key);
    return true;
  }catch{return false;}
}
export function buildExperiencePriorities(experiences,context){
  if(!id(context?.careerId)||!id(context?.seasonKey)||!date(context.asOf)||!Array.isArray(context.fixtures)||!Array.isArray(context.matchIds)||
    !Array.isArray(context.conditions)||!context.fixtures.every(f=>id(f?.fixtureId)&&Number.isSafeInteger(f.round)&&f.round>0)||
    !unique(context.fixtures.map(f=>f.fixtureId))||!unique(context.fixtures.map(f=>f.round))||!context.matchIds.every(id)||!unique(context.matchIds))
    return fail("Gyldig aktiv karriere kreves.");
  const fixtures=new Map(context.fixtures.map(f=>[f.fixtureId,f]));
  const currentRound=Math.max(0,...context.fixtures.filter(f=>f.status==="completed").map(f=>f.round));
  const validExperiences=(Array.isArray(experiences)?experiences:[]).filter(e=>valid(e)&&e.careerId===context.careerId&&e.seasonKey===context.seasonKey&&
    e.asOf.season===context.asOf.season&&ordinal(e.asOf)<=ordinal(context.asOf)&&
    e.matchIds.every((x,i)=>context.matchIds[i]===x)&&e.fixtures.every(f=>fixtures.get(f.fixtureId)?.round===f.round&&fixtures.get(f.fixtureId)?.status==="completed"&&fixtures.get(f.fixtureId)?.played===true)&&
    currentRound-e.fixtures.at(-1).round<=EXPERIENCE_MAX_ROUNDS_OLD).sort((a,b)=>b.fixtures.at(-1).round-a.fixtures.at(-1).round||ordinal(b.asOf)-ordinal(a.asOf)||stable(a.checkpointKey,b.checkpointKey)).slice(0,EXPERIENCE_LIMIT);
  const seen=new Set(),used=[],observations=new Map();
  for(const e of validExperiences){
    if(e.fixtures.some(f=>seen.has(f.fixtureId)))continue;
    for(const f of e.fixtures)seen.add(f.fixtureId);
    used.push(e);
    // Most recent comparable observation per player, not a repeated sum of the same minutes.
    for(const p of e.players)if(!observations.has(p.playerId))observations.set(p.playerId,{...p,checkpointKey:e.checkpointKey});
  }
  const physical=new Map(context.conditions.filter(c=>id(c?.playerId)&&Number.isFinite(c.load)&&c.load>=0&&c.load<=100).map(c=>[c.playerId,c]));
  const signals=[...observations.values()].filter(p=>p.actualMinutes-p.plannedMinutes>=90&&physical.get(p.playerId)?.load>=65)
    .map(p=>({...p,load:physical.get(p.playerId).load,minuteDelta:p.actualMinutes-p.plannedMinutes})).sort((a,b)=>stable(a.playerId,b.playerId));
  return {status:"priorities",execution:false,usedExperiences:used.length,observedPlayers:observations.size,signals,
    priorityPlayerIds:signals.map(p=>p.playerId),sourceCheckpointKeys:used.map(e=>e.checkpointKey),
    limitation:"Registrert bruk over minst én kamps plan, sammen med nåværende belastning på minst 65, gir et ekstra vurderingssignal. Ikke bevis på feilbruk, skade eller at rådet var riktig. Bare samme sesong og de siste seks rundene; nyeste erfaring per spiller."};
}
export function buildExperienceCampaignAdvice({experiences,context,...args}={}){
  const priorities=buildExperiencePriorities(experiences,context);
  if(priorities.status!=="priorities")return priorities;
  if(!priorities.usedExperiences)return {status:"no_experience",execution:false,priorities,reason:"Ingen sammenlignbar lagret erfaring i denne karrieren."};
  const asOf=args.snapshot?.asOf;
  if(!date(asOf)||asOf.season!==context.asOf.season||asOf.week!==context.asOf.week||asOf.day!==context.asOf.day)
    return fail("Karrieregrunnlaget er endret. Åpne rådgiveren på nytt.");
  const reference=buildAdaptiveCampaignAdvice({...args,experiencePriorityIds:[]});
  if(reference.status!=="adaptive")return reference;
  const revised=priorities.priorityPlayerIds.length?buildAdaptiveCampaignAdvice({...args,experiencePriorityIds:priorities.priorityPlayerIds}):reference;
  if(revised.status!=="adaptive")return revised;
  const a=reference.revised,b=revised.revised;
  const comparableRounds=Math.min(a.completedRounds,b.completedRounds);
  return {status:"experience_advice",execution:false,priorities,reference:a,revised:b,comparableRounds,
    changedRounds:b.weeks.slice(0,comparableRounds).filter((w,i)=>w.selection.key!==a.weeks[i].selection.key).length,
    limitation:"Erfaring brukes bare før første kamp, som ekstra hvileprioritering blant lag med høyeste rollefortrolighet innen ett poeng av beste sportslige/fysiske balanse. Samme fysiske adgangskrav, kandidatpool og treningsregler. Ingen nye spillerverdier, modellvekter eller automatiske handlinger."};
}
