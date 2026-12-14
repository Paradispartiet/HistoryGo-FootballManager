// FM 7.4.2: observed role alternatives, not inferred social rivalry.
function date(d){return Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d?.week)&&d.week>0&&Number.isSafeInteger(d?.day)&&d.day>=1&&d.day<=7?{season:d.season,week:d.week,day:d.day}:null}
function cmp(a,b){return a.season-b.season||a.week-b.week||a.day-b.day}
function id(s){return typeof s==="string"&&s.trim().length>0}
export function normalizeCompetitionHistory(value){
 const out=[],seen=new Set();
 for(const r of Array.isArray(value)?value:[]){
  const d=date(r?.date);
  if(!d||!id(r?.matchId)||!Array.isArray(r.players)||!r.players.length||r.players.length>40||r.players.some(p=>!id(p?.playerId)||!id(p.name)||typeof p.started!=="boolean"||typeof p.available!=="boolean")||new Set(r.players.map(p=>p.playerId)).size!==r.players.length)continue;
  const key=JSON.stringify([d.season,r.matchId]);if(seen.has(key))continue;seen.add(key);
  out.push({matchId:r.matchId,date:d,players:r.players.map(p=>({playerId:p.playerId,name:p.name,started:p.started,available:p.available,roleId:p.started&&id(p.roleId)?p.roleId:null,roleName:p.started&&id(p.roleName)?p.roleName:null})).sort((a,b)=>a.playerId.localeCompare(b.playerId))});
 }
 out.sort((a,b)=>cmp(a.date,b.date)||a.matchId.localeCompare(b.matchId));const season=out.at(-1)?.date.season;
 return out.filter(r=>r.date.season===season).slice(-10);
}
export function observeCompetitionHistory(value,match,asOf){
 const rows=normalizeCompetitionHistory(value),d=date(asOf);
 if(!d||rows.length&&cmp(rows.at(-1).date,d)>0)return rows;
 const current=rows.filter(r=>r.date.season===d.season),s=match?.selectionSnapshot,a=match?.appearances;
 if(!id(match?.matchId)||!Array.isArray(s)||!Array.isArray(a)||!a.length||s.some(p=>!id(p?.playerId)||!id(p.name)||typeof p.available!=="boolean"||typeof p.started!=="boolean")||new Set(s.map(p=>p.playerId)).size!==s.length||a.some(p=>!id(p?.playerId)||!Number.isFinite(p.minutes)||p.minutes<0||p.minutes>120)||s.some(p=>p.started&&!a.some(x=>x.playerId===p.playerId&&x.minutes>0)))return current;
 if(current.some(r=>r.matchId===match.matchId)||current.length&&cmp(current.at(-1).date,d)>=0)return current;
 return normalizeCompetitionHistory([...current,{matchId:match.matchId,date:d,players:s}]);
}
export function getPositionCompetition(history,playerId,asOf){
 const d=date(asOf);if(!d||!id(playerId))return null;
 const rows=normalizeCompetitionHistory(history).filter(r=>r.date.season===d.season&&cmp(r.date,d)<=0);
 const prior=rows.flatMap(r=>r.players.filter(p=>p.playerId===playerId&&p.started&&p.available&&p.roleId&&p.roleName&&r.players.filter(x=>x.started&&x.roleId===p.roleId).length===1));
 const role=prior.at(-1);if(!role)return null;
 let ownStarts=0;const rivals=new Map();
 for(const r of rows){
  const own=r.players.find(p=>p.playerId===playerId);
  const occupants=r.players.filter(p=>p.started&&p.roleId===role.roleId);
  if(!own?.available||occupants.length!==1||!occupants[0].available)continue;
  const occupant=occupants[0];
  if(occupant.playerId===playerId){ownStarts++;continue;}
  if(own.started)continue;
  const old=rivals.get(occupant.playerId);rivals.set(occupant.playerId,{playerId:occupant.playerId,name:occupant.name,starts:(old?.starts||0)+1});
 }
 const rival=[...rivals.values()].sort((a,b)=>b.starts-a.starts||a.playerId.localeCompare(b.playerId))[0];
 if(ownStarts<2||!rival||rival.starts<2)return null;
 return {roleId:role.roleId,roleName:role.roleName,ownStarts,rival};
}
export function competitionReport(p){
 if(!p)return [];
 return ["I det siste registrerte kamputvalget startet spilleren "+p.ownStarts+" ganger i rollen "+p.roleName+". "+p.rival.name+" startet "+p.rival.starts+" ganger i samme entydige rolle mens spilleren var tilgjengelig på benken.","Dette viser et mulig sportslig alternativ, ikke personlig rivalisering eller årsaken til laguttaket."];
}
