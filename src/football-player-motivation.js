// FM 7.2: fictional satisfaction and motivation derived from bounded observed match history.
function date(d){return Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d?.week)&&d.week>0&&Number.isSafeInteger(d?.day)&&d.day>=1&&d.day<=7?{season:d.season,week:d.week,day:d.day}:null}
function before(a,b){return Boolean(a&&b&&a.season===b.season&&(a.week<b.week||(a.week===b.week&&a.day<b.day)))}
function id(x){return typeof x==="string"&&x.trim().length>0}
export function normalizeMotivationHistory(value){
 const seen=new Set(),out=[];
 for(const row of Array.isArray(value)?value:[]){
  const d=date(row?.date);
  if(!d||!id(row?.matchId)||!id(row?.playerId)||!Number.isFinite(row.minutes)||row.minutes<0||row.minutes>120)continue;
  const key=JSON.stringify([d.season,row.matchId,row.playerId]);
  if(seen.has(key))continue;
  seen.add(key);out.push({playerId:row.playerId,matchId:row.matchId,date:d,minutes:row.minutes});
 }
 out.sort((a,b)=>a.date.season-b.date.season||a.date.week-b.date.week||a.date.day-b.date.day||a.matchId.localeCompare(b.matchId)||a.playerId.localeCompare(b.playerId));
 const counts=new Map();
 return out.reverse().filter(row=>{const key=JSON.stringify([row.date.season,row.playerId]);const count=counts.get(key)||0;counts.set(key,count+1);return count<5}).reverse();
}
export function observeMotivationHistory(value,match,matchDate){
 const d=date(matchDate),rows=normalizeMotivationHistory(value);
 if(!d)return rows;
 const latestSeason=rows.at(-1)?.date.season;
 if(latestSeason&&d.season<latestSeason)return rows;
 const history=rows.filter(row=>row.date.season===d.season);
 const selection=match?.selectionSnapshot,appearances=match?.appearances;
 if(!id(match?.matchId)||!Array.isArray(selection)||!Array.isArray(appearances)||!appearances.length||selection.some(p=>!id(p?.playerId)||typeof p.started!=="boolean")||new Set(selection.map(p=>p.playerId)).size!==selection.length||appearances.some(p=>!id(p?.playerId)||!Number.isFinite(p.minutes)||p.minutes<0||p.minutes>120)||selection.some(p=>p.started&&!appearances.some(a=>a.playerId===p.playerId&&a.minutes>0)))return history;
 const latest=history.at(-1)?.date;
 if(latest&&!before(latest,d))return history;
 if(history.some(row=>row.matchId===match.matchId))return history;
 for(const p of selection){
  if(p.available!==true)continue;
  const minutes=appearances.filter(a=>a.playerId===p.playerId).reduce((s,a)=>s+a.minutes,0);
  if(minutes<=120)history.push({playerId:p.playerId,matchId:match.matchId,date:d,minutes});
 }
 return normalizeMotivationHistory(history);
}
export function getPlayerMotivation(value,playerId,asOf,traits,trustScore=50){
 const d=date(asOf);if(!d||!id(playerId))return null;
 const trait=(key)=>Number.isFinite(traits?.[key])?Math.min(100,Math.max(0,traits[key])):50;
 const rows=normalizeMotivationHistory(value).filter(r=>r.playerId===playerId&&r.date.season===d.season&&(before(r.date,d)||r.date.week===d.week&&r.date.day===d.day));
 const clamp=n=>Math.min(100,Math.max(0,Math.round(n)));
 const expected=20+trait("playingTimeNeed")*.6;
 const average=rows.length?rows.reduce((s,r)=>s+r.minutes,0)/rows.length:null;
 const gap=rows.length>=3?(average-expected)*.45*(1.25-trait("patience")/100):0;
 const trust=Number.isFinite(trustScore)?Math.min(100,Math.max(0,trustScore)):50;
 const satisfaction=clamp(50+gap+(trust-50)*.65);
 const motivation=clamp(50+(trait("professionalism")-50)*.35+(trait("ambition")-50)*.2+(satisfaction-50)*(1.1-trait("resilience")/100));
 return {version:1,source:"simulation",observations:rows.length,satisfaction,motivation,band:rows.length<3?"unknown":satisfaction<38?"concerned":satisfaction>=65?"content":"steady"};
}
