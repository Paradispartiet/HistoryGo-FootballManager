// FM 7.4.3: actual selected-squad additions, not inferred transfers or social acceptance.
import { normalizeCompetitionHistory } from "./football-position-competition.js";
function date(d){return Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d?.week)&&d.week>0&&Number.isSafeInteger(d?.day)&&d.day>=1&&d.day<=7?{season:d.season,week:d.week,day:d.day}:null}
function id(s){return typeof s==="string"&&s.trim().length>0}
function cmp(a,b){return a.season-b.season||a.week-b.week||a.day-b.day}
export function normalizeIntegration(value){
 if(!id(value?.key)||!date(value.date)||!Array.isArray(value.squadIds)||!value.squadIds.every(id))return null;
 const squadIds=[...new Set(value.squadIds)].sort(),seen=new Set(),players=[];
 for(const p of Array.isArray(value.players)?value.players:[]){
  const joined=date(p?.joined);
  if(!id(p?.playerId)||!id(p?.name)||!squadIds.includes(p.playerId)||seen.has(p.playerId)||!joined||joined.season!==value.date.season||cmp(joined,value.date)>0)continue;
  seen.add(p.playerId);players.push({playerId:p.playerId,name:p.name,joined});
 }
 return {key:value.key,date:date(value.date),squadIds,players:players.sort((a,b)=>a.playerId.localeCompare(b.playerId))};
}
export function observeIntegration(value,recruitment,asOf){
 const old=normalizeIntegration(value),d=date(asOf);
 if(!d||!id(recruitment?.key)||!Array.isArray(recruitment.squad)||!Array.isArray(recruitment.pool)||!recruitment.squad.every(p=>id(p?.id)&&id(p.name))||!recruitment.pool.every(p=>id(p?.id)&&id(p.name))||new Set(recruitment.squad.map(p=>p.id)).size!==recruitment.squad.length||new Set(recruitment.pool.map(p=>p.id)).size!==recruitment.pool.length)return old;
 const pool=new Set(recruitment.pool.map(p=>p.id));if(recruitment.squad.some(p=>!pool.has(p.id)))return old;
 if(old&&cmp(old.date,d)>0)return old;
 const squadIds=recruitment.squad.map(p=>p.id);
 if(!old||old.key!==recruitment.key||old.date.season!==d.season)return normalizeIntegration({key:recruitment.key,date:d,squadIds,players:[]});
 const players=recruitment.squad.flatMap(p=>{const prior=old.players.find(x=>x.playerId===p.id);return prior?[{...prior,name:p.name}]:!old.squadIds.includes(p.id)?[{playerId:p.id,name:p.name,joined:d}]:[]});
 return normalizeIntegration({key:old.key,date:d,squadIds,players});
}
export function integrationReport(value,history,asOf){
 const s=normalizeIntegration(value),d=date(asOf);
 if(!s||!d||s.date.season!==d.season||cmp(s.date,d)>0)return [];
 const rows=normalizeCompetitionHistory(history).filter(r=>r.date.season===d.season&&cmp(r.date,d)<=0);
 const result=[];
 for(const p of s.players){
  const weeks=d.week-p.joined.week;if(weeks<0||weeks>4)continue;
  const starts=rows.filter(r=>cmp(r.date,p.joined)>0&&r.players.some(x=>x.playerId===p.playerId&&x.started&&x.available)).length;
  const available=rows.filter(r=>cmp(r.date,p.joined)>0&&r.players.some(x=>x.playerId===p.playerId&&x.available)).length;
  result.push({playerId:p.playerId,name:p.name,weeks,starts,available,stage:starts>=3?"repeated-starts":available>=1?"observed-in-squad":"awaiting-evidence"});
 }
 return result.sort((a,b)=>a.weeks-b.weeks||a.playerId.localeCompare(b.playerId));
}
export function integrationLines(report){
 if(!Array.isArray(report)||!report.length)return [];
 return ["Oppfølging av spillere nylig lagt til i valgt tropp: "+report.slice(0,3).map(p=>p.name+" ("+p.starts+" dokumenterte starter etter troppsendringen)").join(", ")+".","Vurder individuell rolleavklaring og samspill. Troppsendringen er ikke i seg selv en dokumentert overgang, og kampdata beviser ikke sosial tilhørighet."];
}
