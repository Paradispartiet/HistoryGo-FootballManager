// FM 7.3: observed shared starts, not evidence of friendship or conflict.
function date(d){return Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d?.week)&&d.week>0&&Number.isSafeInteger(d?.day)&&d.day>=1&&d.day<=7?{season:d.season,week:d.week,day:d.day}:null}
function id(s){return typeof s==="string"&&s.trim().length>0}
function compare(a,b){return a.season-b.season||a.week-b.week||a.day-b.day}
export function normalizeRelationHistory(value){
 const seen=new Set(),out=[];
 for(const r of Array.isArray(value)?value:[]){
  const d=date(r?.date);
  if(!d||!id(r?.matchId)||!Array.isArray(r.starters)||r.starters.length<1||r.starters.length>11||r.starters.some(p=>!id(p?.playerId)||!id(p?.name))||new Set(r.starters.map(p=>p.playerId)).size!==r.starters.length)continue;
  const key=JSON.stringify([d.season,r.matchId]);
  if(seen.has(key))continue;seen.add(key);
  out.push({matchId:r.matchId,date:d,starters:r.starters.map(p=>({playerId:p.playerId,name:p.name})).sort((a,b)=>a.playerId.localeCompare(b.playerId))});
 }
 out.sort((a,b)=>compare(a.date,b.date)||a.matchId.localeCompare(b.matchId));
 const season=out.at(-1)?.date.season;
 return out.filter(r=>r.date.season===season).slice(-10);
}
export function observeRelationHistory(value,match,matchDate){
 const rows=normalizeRelationHistory(value),d=date(matchDate);
 if(!d)return rows;
 const last=rows.at(-1)?.date;
 if(last&&compare(last,d)>0)return rows;
 const current=rows.filter(r=>r.date.season===d.season);
 const selection=match?.selectionSnapshot,appearances=match?.appearances;
 if(!id(match?.matchId)||!Array.isArray(selection)||!Array.isArray(appearances)||!appearances.length||selection.some(p=>!id(p?.playerId)||typeof p.started!=="boolean")||new Set(selection.map(p=>p.playerId)).size!==selection.length||appearances.some(p=>!id(p?.playerId)||!Number.isFinite(p.minutes)||p.minutes<0||p.minutes>120))return current;
 if(current.some(r=>r.matchId===match.matchId)||current.length&&compare(current.at(-1).date,d)>=0)return current;
 const starters=selection.filter(p=>p.started);
 if(!starters.length||starters.length>11||starters.some(p=>p.available!==true||!id(p.name)||!appearances.some(a=>a.playerId===p.playerId&&a.minutes>0)))return current;
 return normalizeRelationHistory([...current,{matchId:match.matchId,date:d,starters}]);
}
export function getPlayerRelations(value,playerId,asOf){
 const d=date(asOf);
 if(!d||!id(playerId))return [];
 const rows=normalizeRelationHistory(value).filter(r=>r.date.season===d.season&&compare(r.date,d)<=0);
 const partners=new Map();
 for(const r of rows){
  if(!r.starters.some(p=>p.playerId===playerId))continue;
  for(const p of r.starters){
   if(p.playerId===playerId)continue;
   const count=(partners.get(p.playerId)?.sharedStarts||0)+1;
   partners.set(p.playerId,{playerId:p.playerId,name:p.name,sharedStarts:count});
  }
 }
 return [...partners.values()].map(p=>({...p,band:p.sharedStarts>=6?"established":p.sharedStarts>=3?"familiar":"limited"})).sort((a,b)=>b.sharedStarts-a.sharedStarts||a.playerId.localeCompare(b.playerId));
}
export function normalizeRelationContext(value){
 if(!id(value?.playerId)||!id(value?.name)||!Number.isSafeInteger(value.sharedStarts)||value.sharedStarts<3||value.sharedStarts>10)return null;
 return {playerId:value.playerId,name:value.name,sharedStarts:value.sharedStarts};
}
export function getRelationContext(value,playerId,asOf){
 const partners=getPlayerRelations(value,playerId,asOf);
 return normalizeRelationContext(partners[0]);
}
