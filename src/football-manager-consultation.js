// FM AI 10.0: local, pseudonymous evidence contract and cross-domain decision briefing.
const rows=x=>Array.isArray(x)?x:[];
const num=(x,min,max)=>typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;
const int=(x,min,max)=>Number.isSafeInteger(x)&&num(x,min,max);
const validDate=d=>int(d?.season,1,10000)&&int(d?.week,1,10000)&&int(d?.day,1,7);
const sameDate=(a,b)=>validDate(a)&&validDate(b)&&a.season===b.season&&a.week===b.week&&a.day===b.day;
const statuses=["fulfilled","broken","active","expired"];
const dimensions=["balanceScore","widthScore","depthScore","buildUpScore","pressScore","restDefenseScore"];
const sourceNames={physical:"football-player-condition",psychology:"football-player-motivation",history:"football-manager-review",tactics:"football-matchday-engine"};
function physicalFacts(row,minutes){
  const c=row.condition,cmp=row.minuteComparison;
  if(c?.source!==sourceNames.physical||typeof c.injured!=="boolean"||!num(c.load,0,100)||!int(c.recommendedMinutes,0,90)||
      (c.injured&&c.recommendedMinutes!==0))return null;
  const result={injured:c.injured,currentLoad:c.load,recommendedMinutes:c.recommendedMinutes,alternative:null};
  if(minutes===null)return result;
  if(cmp?.playerId!==row.playerId||cmp.source!==sourceNames.physical||cmp.recommendedMinutes!==c.recommendedMinutes||cmp.currentLoad!==c.load)return result;
  const choices=rows(cmp.alternatives).filter(a=>a?.minutes===minutes);
  if(choices.length!==1)return result;
  const a=choices[0];
  if(a.eligible===false&&c.injured&&minutes>0)result.alternative={eligible:false};
  if(a.eligible===true&&!(c.injured&&minutes>0)&&typeof a.withinReturnGuidance==="boolean"&&a.withinReturnGuidance===(minutes<=c.recommendedMinutes)&&
      num(a.projectedLoad,0,100)&&num(a.simulatedOverloadAndRelapseRisk,0,1)&&num(a.workloadTrust,0,100)){
    result.alternative={eligible:true,projectedLoad:a.projectedLoad,overloadRelapseRisk:a.simulatedOverloadAndRelapseRisk,workloadTrust:a.workloadTrust};
  }
  return result;
}
function psychologyFacts(row){
  const p=row.psychology;
  return p?.source===sourceNames.psychology&&int(p.observations,3,10000)&&num(p.satisfaction,0,100)&&num(p.motivation,0,100)&&["concerned","steady","content"].includes(p.band)
    ?{observations:p.observations,satisfaction:p.satisfaction,motivation:p.motivation,band:p.band}:null;
}
function historyFacts(row,date){
  const h=row.decisionReview;
  if(h?.playerId!==row.playerId||!sameDate(h.asOf,date))return null;
  const raw=rows(h.promises);
  if(raw.length>64)return null;
  const ids=new Set(),promises=[];
  for(const p of raw){
    if(p?.source!=="football-player-promises"||typeof p.id!=="string"||!p.id||ids.has(p.id)||!validDate(p.opened)||
       p.opened.season>date.season||p.targetMinutes!==30||p.targetMatches!==3||
       !num(p.actualMinutes,0,149)||!int(p.observedAvailableMatches,0,3)||
       (p.observedAvailableMatches===0&&p.actualMinutes!==0)||!statuses.includes(p.status))return null;
    const expected=p.actualMinutes>=30?"fulfilled":p.observedAvailableMatches===3?"broken":null;
    // Expiry is explicitly recorded by FM; an older active promise is not
    // silently inferred to be expired just because a season has elapsed.
    if(expected?expected!==p.status:!["active","expired"].includes(p.status)||p.status==="expired"&&p.opened.season>=date.season)return null;
    ids.add(p.id);
    promises.push({targetMinutes:30,targetMatches:3,observedMinutes:p.actualMinutes,observedMatches:p.observedAvailableMatches,
      openedSeason:p.opened.season,asOfSeason:date.season,engineStatus:p.status});
  }
  const development=rows(h.development);
  if(development.length>10000||!development.every(p=>["followup_recorded","no_documented_followup"].includes(p?.status)))return null;
  const counts=Object.fromEntries(statuses.map(k=>[k,promises.filter(p=>p.engineStatus===k).length]));
  return {promises,counts,developmentPlans:development.length,developmentFollowups:development.filter(p=>p.status==="followup_recorded").length};
}
export function createManagerConsultation(snapshot,playerId,minutes=null){
  if(snapshot?.version!=="fm-ai-evidence.v1"||snapshot.mode!=="read_only_simulation"||!validDate(snapshot.asOf)||
    typeof playerId!=="string"||!playerId||(minutes!==null&&!int(minutes,0,90)))return null;
  const selected=rows(snapshot.evidence).filter(r=>r?.playerId===playerId);
  if(selected.length!==1)return null;
  const row=selected[0],date=snapshot.asOf,w=snapshot.tactics?.weakest;
  const tactics=snapshot.tactics?.source===sourceNames.tactics&&dimensions.includes(w?.key)&&num(w.value,0,100)?{dimension:w.key,value:w.value}:null;
  // Explicit scalar allowlist: no name, player/club IDs, mail, text, or whole save.
  return {version:"fm-aha-consultation.v1",mode:"read_only_simulation",asOf:{season:date.season,week:date.week,day:date.day},
    proposedMinutes:minutes,physical:physicalFacts(row,minutes),psychology:psychologyFacts(row),
    history:historyFacts(row,date),teamTactics:tactics};
}
export function assessManagerConsultation(packet){
  if(packet?.version!=="fm-aha-consultation.v1"||packet.mode!=="read_only_simulation")return null;
  const p=packet.physical,m=packet.proposedMinutes,h=packet.history,psy=packet.psychology;
  const findings=[];
  const add=(code,severity,source,text)=>findings.push({code,severity,source,text});
  const unknown=[];
  let status="review";
  if(!p){status="insufficient_evidence";unknown.push("Fysisk tilstand");add("missing_physical","warning",sourceNames.physical,"Fysisk grunnlag mangler. Ikke tolk det som kampklarhet.");}
  else if(p.injured){status="blocked";add("injury","critical",sourceNames.physical,"Spilleren er registrert skadet. Ingen positiv kampdose anbefales.");}
  else if(m!==null&&m>p.recommendedMinutes){status="over_guidance";add("above_return_limit","warning",sourceNames.physical,"Forslaget overskrider motorens anbefaling på "+p.recommendedMinutes+" minutter.");}
  if(p&&m!==null&&!p.alternative&&!p.injured){if(status==="review")status="insufficient_evidence";unknown.push("Konsekvensberegning for valgt kampdose");}
  if(p?.alternative?.eligible)add("projected_load","info",sourceNames.physical,"Beregnet belastning etter kampbruk: "+p.alternative.projectedLoad+"/100. Dette er en simulert konsekvens, ikke et skadeutfall.");
  if(!h)unknown.push("Dokumentert beslutningshistorikk");
  if(!psy)unknown.push("Motivasjonsobservasjoner");
  if(psy?.band==="concerned")add("motivation","warning",sourceNames.psychology,"Simulert misnøye er dokumentert over "+psy.observations+" kamper. Vurder dialog, ikke et nytt spilletidsløfte.");
  const active=rows(h?.promises).filter(x=>x.engineStatus==="active"&&x.openedSeason===x.asOfSeason);
  for(const x of active){
    const remaining=x.targetMinutes-x.observedMinutes;
    add("open_promise","info","football-player-promises","Åpent løfte: "+remaining+" minutter gjenstår, med "+(x.targetMatches-x.observedMatches)+" tilgjengelige kampmuligheter igjen.");
    if(p&&(p.injured||remaining>p.recommendedMinutes))add("promise_physical_conflict","warning","football-player-condition + football-player-promises","Hele det gjenstående løftet kan ikke dekkes innenfor motorens anbefalte kampdose i denne kampen. Ikke overskrid anbefalingen for å oppfylle løftet.");
    if(m!==null&&p?.alternative?.eligible&&m<=p.recommendedMinutes&&m>=remaining)
      add("hypothetical_promise","info","football-player-promises","Valgt kampdose kan dekke gjenstående minutter dersom kampen faktisk spilles og er tilgjengelig. Løftet er fortsatt ikke oppfylt.");
  }
  if(h?.counts.broken)add("broken_history","info",sourceNames.history,h.counts.broken+" tidligere registrerte brudd på spilletidsløfter. Vurder realistiske avtaler.");
  if(h&&h.developmentPlans>h.developmentFollowups)add("training_followup","info",sourceNames.history,"Rolletreningsplaner mangler dokumentert oppfølging. Det er ikke bevis på at treningen uteble.");
  if(packet.teamTactics)add("team_tactics","info",sourceNames.tactics,"Lagets laveste observerte taktiske metrikk er "+packet.teamTactics.dimension+" ("+packet.teamTactics.value+"/100). Ikke en individuell årsaksdiagnose.");
  else unknown.push("Taktisk laggrunnlag");
  return {status,findings,unknown,engineAuthority:true,execution:false,limitation:"Lesebasert, regelstyrt analyse av simulert karriere. Ingen automatisk lagoppstilling, årsaksslutning eller språkmodell her."};
}
