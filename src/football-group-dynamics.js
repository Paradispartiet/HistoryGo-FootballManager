// FM 7.4: observed lineup continuity, not a measure of friendship or leadership.
import { normalizeRelationHistory } from "./football-player-relations.js";

export function getGroupDynamics(history,asOf){
 const valid=d=>Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d?.week)&&d.week>0&&Number.isSafeInteger(d?.day)&&d.day>=1&&d.day<=7;
 if(!valid(asOf))return null;
 const rows=normalizeRelationHistory(history).filter(r=>r.date.season===asOf.season&&(r.date.week<asOf.week||r.date.week===asOf.week&&r.date.day<=asOf.day)&&r.starters.length===11);
 if(rows.length<3)return null;
 const latest=rows.at(-1),previous=rows.slice(0,-1),players=latest.starters;
 const appearances=new Map(players.map(p=>[p.playerId,previous.filter(r=>r.starters.some(x=>x.playerId===p.playerId)).length]));
 const established=players.filter(p=>appearances.get(p.playerId)>=Math.ceil(previous.length*.6)).length;
 const newToLineup=players.filter(p=>appearances.get(p.playerId)===0).length;
 let familiarPairs=0,pairs=0;
 for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++){
  pairs++;
  const a=players[i].playerId,b=players[j].playerId;
  if(rows.filter(r=>r.starters.some(p=>p.playerId===a)&&r.starters.some(p=>p.playerId===b)).length>=3)familiarPairs++;
 }
 return {version:1,observations:rows.length,established,newToLineup,familiarPairs,pairs,band:familiarPairs>=44?"stable":familiarPairs>=22?"mixed":"changing"};
}

export function groupReport(profile){
 if(!profile)return [];
 const lines=["I de siste "+profile.observations+" registrerte komplette startelleverne har "+profile.established+" av spillerne i siste startellever også startet i flertallet av de tidligere kampene i utvalget."];
 if(profile.newToLineup)lines.push(profile.newToLineup+" av spillerne i siste startellever har ingen tidligere starter i dette utvalget. De er ikke nødvendigvis nye i klubben.");
 lines.push(profile.band==="stable"?"Mange spillerpar har gjentatt felles kamperfaring.":profile.band==="mixed"?"Startelleveren kombinerer gjentatt felles kamperfaring med mindre innarbeidede kombinasjoner.":"Mange kombinasjoner i startelleveren har begrenset felles kamperfaring i utvalget.");
 lines.push("Dette beskriver laguttak, ikke vennskap, konflikt eller hvem som leder garderoben.");
 return lines;
}
