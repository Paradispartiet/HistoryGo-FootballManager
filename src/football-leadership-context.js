// FM 7.4.1: documented captain identity when supplied, and experienced contact candidates.
import { normalizeRelationHistory } from "./football-player-relations.js";

export function getLeadershipContext(history,asOf,captainId=null){
 const d=asOf;if(!Number.isSafeInteger(d?.season)||d.season<1||!Number.isSafeInteger(d?.week)||d.week<1||!Number.isSafeInteger(d?.day)||d.day<1||d.day>7)return null;
 const rows=normalizeRelationHistory(history).filter(r=>r.date.season===d.season&&(r.date.week<d.week||r.date.week===d.week&&r.date.day<=d.day)&&r.starters.length===11);
 if(rows.length<3)return null;
 const last=rows.at(-1),members=last.starters.map(p=>({...p,starts:rows.filter(r=>r.starters.some(x=>x.playerId===p.playerId)).length}));
 const captain=typeof captainId==="string"?members.find(p=>p.playerId===captainId)||null:null;
 const candidates=members.filter(p=>p.playerId!==captain?.playerId&&p.starts>=Math.max(3,Math.ceil(rows.length*.6))).sort((a,b)=>b.starts-a.starts||a.playerId.localeCompare(b.playerId)).slice(0,3);
 return {observations:rows.length,captain,candidates};
}

export function leadershipReport(profile){
 if(!profile)return [];
 const lines=[];
 if(profile.captain)lines.push("Registrert kaptein i siste startellever: "+profile.captain.name+".");
 if(profile.candidates.length)lines.push("Mulige samtalepartnere med gjentatt kamperfaring i startelleveren: "+profile.candidates.map(p=>p.name).join(", ")+".");
 if(lines.length)lines.push("Dette er grunnlag for å velge hvem du vil snakke med, ikke dokumentasjon på sosial autoritet eller uformelt lederskap.");
 return lines;
}
