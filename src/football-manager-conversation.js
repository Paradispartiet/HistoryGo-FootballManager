// Career-scoped, read-only conversation. All advice is recomputed from current evidence.
import {interpretManagerQuestion} from "./football-manager-question.js";
import {createManagerConsultation,assessManagerConsultation} from "./football-manager-consultation.js";
import {diagnosePortablePromises} from "./football-manager-portable-model.js";
const rows=x=>Array.isArray(x)?x:[];
const valid=d=>Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d.week)&&d.week>0&&Number.isSafeInteger(d.day)&&d.day>=1&&d.day<=7;
const earlier=(a,b)=>a.season<b.season||a.season===b.season&&(a.week<b.week||a.week===b.week&&a.day<b.day);
const normalize=x=>String(x??"").normalize("NFC").toLocaleLowerCase("nb-NO").trim();
const labels={all:"Helhetlig vurdering",physical:"Fysisk tilstand",psychology:"Motivasjon og trivsel",career:"Beslutninger og løfter",tactics:"Lagets taktiske grunnlag"};
const statuses={fulfilled:"Oppfylt",broken:"Brutt",active:"Åpent",expired:"Utløpt"};
const actions={exclude_from_selection:"physical",limit_minutes:"physical",consider_rotation:"physical",discuss_role:"psychology",review_previous_promises:"career",review_tactical_dimension:"tactics"};
const follow=/^(?:og |men )?(?:hva med |også )?(?:\d{1,3}(?:\s+(?:eller|og)\s+\d{1,3})?\s*(?:minutter|min)|motivasjonen|belastningen|skaden|løftet|løftene|tilliten|historikken|taktikken|spilletiden)\s*[?.!]*$/u;
const pronoun=/\b(han|ham|hans|hun|henne|hennes|vedkommende|samme spiller)\b/u;
const selectedTopic=/^(?:(?:hvordan er|hva med|vis)\s+)?(?:motivasjon(?:en)?|belastning(?:en)?|skader?|historikk(?:en)?|løfter|spilletid(?:en)?|alle råd)\s*[?.!]*$/u;
const line=(text,source=null,kind="fact")=>({text,source,kind});
function parseMinutes(q){
  if(!/\b(?:minutt(?:er)?|min)\b/u.test(q))return {values:[],invalid:false};
  if(/\d\s*[.,]\s*\d|\d\s*[-–—]\s*\d|\b\d+\s+til\s+\d+|[-–—]\s*\d+\s*(?:minutter|min)\b/u.test(q))return {values:[],invalid:true};
  const found=[];
  for(const match of q.matchAll(/((?:\d+\s+(?:eller|og)\s+)*\d+)\s*(?:minutt(?:er)?|min)\b/gu)){
    found.push(...match[1].match(/\d+/gu).map(Number));
  }
  const values=[...new Set(found)].sort((a,b)=>a-b);
  return {values,invalid:values.length>2||values.some(n=>!Number.isSafeInteger(n)||n<0||n>90)};
}
function individual(snapshot,parsed,minutes,model){
  const row=rows(snapshot.evidence).find(r=>r.playerId===parsed.playerId);
  if(!row)return [];
  const topics=new Set(parsed.queries.map(q=>q.topic)),all=topics.has("all"),sections=[];
  const p=createManagerConsultation(snapshot,row.playerId);
  if(!p)return [{title:"Uavklart",lines:[line("For lite dokumentert grunnlag.",null,"unknown")]}];
  const add=(title,lines)=>sections.push({title,lines});
  if(all||topics.has("physical")||minutes.length){
    const c=p.physical;
    add(labels.physical,c?[line(c.injured?"Registrert skadet; motorens anbefalte kampbruk er 0 minutter.":"Motoren anbefaler opptil "+c.recommendedMinutes+" minutter. Belastning nå: "+c.currentLoad+"/100.","football-player-condition")]:[line("Fysisk grunnlag mangler. Kampklarhet er uavklart.",null,"unknown")]);
  }
  if(all||topics.has("psychology")){
    const psy=p.psychology;
    add(labels.psychology,psy?[line("Motivasjon "+psy.motivation+"/100, tilfredshet "+psy.satisfaction+"/100, basert på "+psy.observations+" dokumenterte kampobservasjoner.","football-player-motivation"),line("Dette er simulerte signaler.",null,"limitation")]:[line("For få dokumenterte motivasjonsobservasjoner. Ingen konklusjon om trivsel.",null,"unknown")]);
  }
  if(all||topics.has("career")){
    const h=p.history,body=[];
    if(!h)body.push(line("Ingen validert beslutningshistorikk tilgjengelig.",null,"unknown"));
    else{
      if(!h.promises.length)body.push(line("Ingen dokumenterte spilletidsløfter i grunnlaget.","football-manager-review"));
      for(const v of h.promises.slice(0,12))body.push(line(statuses[v.engineStatus]+": "+v.observedMinutes+"/"+v.targetMinutes+" minutter i "+v.observedMatches+"/"+v.targetMatches+" tilgjengelige kamper (sesong "+v.openedSeason+").","football-player-promises"));
      if(h.promises.length>12)body.push(line("Viser 12 av "+h.promises.length+" dokumenterte løfter. Se beslutningshistorikken for resten.",null,"limitation"));
      if(h.developmentPlans)body.push(line(h.developmentFollowups+"/"+h.developmentPlans+" rolletreningsplaner har dokumentert oppfølging.","football-manager-review"));
      if(model&&h.promises.length){
        try{const d=diagnosePortablePromises(model,p);body.push(line("Lokal nevral spesialist: "+d.filter(x=>x.modelStatus==="agreement").length+" samsvar, "+d.filter(x=>x.modelStatus==="disagreement").length+" avvik, "+d.filter(x=>x.modelStatus==="outside_model_scope").length+" utenfor modellgrunnlaget. Motorstatus beholdes.","AHA FM 10.3","diagnostic"));}
        catch{body.push(line("Nevral diagnose utilgjengelig. Motorstatus beholdes.",null,"limitation"));}
      }
    }
    const m=row.careerMemory;
    if(m)body.push(line(m.decisions+" managersvar fra tidligere sesonger; "+m.fulfilled+" oppfylte, "+m.broken+" brutte og "+m.expired+" utløpte løfter. Historikk, ikke nåværende form.","football-career-memory"));
    add(labels.career,body);
  }
  for(const m of minutes){
    const packet=createManagerConsultation(snapshot,row.playerId,m),r=assessManagerConsultation(packet);
    const body=[];
    if(!r)body.push(line("For lite dokumentert grunnlag.",null,"unknown"));
    else{
      const titles={blocked:"Registrert skade – ingen positiv kampdose anbefales.",over_guidance:"Over motorens anbefalte kampdose.",insufficient_evidence:"Ufullstendig konsekvensberegning.",review:"Til manuell vurdering; ikke en kampgodkjenning."};
      body.push(line(titles[r.status],null,"assessment"));
      for(const f of r.findings)if(["projected_load","promise_physical_conflict","hypothetical_promise","open_promise","motivation"].includes(f.code))body.push(line(f.text,f.source,"assessment"));
      if(packet.physical?.alternative?.eligible)body.push(line("Simulert belastnings-/tilbakefallsrisiko: "+(packet.physical.alternative.overloadRelapseRisk*100).toFixed(2)+" %. Ikke total skaderisiko eller et forutsagt skadeutfall.","football-player-condition","limitation"));
      if(r.unknown.length)body.push(line("Mangler: "+r.unknown.join(", ")+".",null,"unknown"));
    }
    add("Hypotetisk kampbruk · "+m+" minutter",body);
  }
  if((all||topics.size>1)&&!minutes.length){
    const r=assessManagerConsultation(p);
    const relevant=new Set(all?["promise_physical_conflict","open_promise","motivation","training_followup","broken_history","team_tactics"]:
      [...(topics.has("physical")&&topics.has("career")?["promise_physical_conflict","open_promise"]:[]),
       ...(topics.has("psychology")?["motivation"]:[]),...(topics.has("career")?["training_followup","broken_history"]:[])]);
    const f=r.findings.filter(x=>relevant.has(x.code));
    if(f.length)add("Samlet beslutningsvurdering",f.map(x=>line(x.text,x.source,"assessment")));
  }
  return sections;
}
function group(snapshot,queries){
  const roster=rows(snapshot.evidence),names=new Map(roster.map(r=>[r.playerId,r.name]));
  return queries.map(({topic})=>{
    const body=[],advice=rows(snapshot.recommendations).filter(r=>r.action!=="verify_condition"&&(topic==="all"||actions[r.action]===topic));
    for(const r of advice.slice(0,12))body.push(line((r.playerId?(names.get(r.playerId)||"Spiller")+": ":"")+r.reason,r.source,"assessment"));
    if(advice.length>12)body.push(line("Viser 12 av "+advice.length+" råd. Bruk rådgivningsfilteret for resten.",null,"limitation"));
    const counts={physical:roster.filter(r=>r.condition).length,psychology:roster.filter(r=>r.psychology).length,career:roster.filter(r=>r.decisionReview||r.careerMemory).length};
    for(const k of Object.keys(counts))if(topic===k||topic==="all")body.push(line(labels[k]+": "+counts[k]+"/"+roster.length+" spillere med dokumentert grunnlag.",null,counts[k]===roster.length?"fact":"unknown"));
    if((topic==="tactics"||topic==="all")&&!snapshot.tactics)body.push(line("Taktisk laggrunnlag mangler.",null,"unknown"));
    if(!advice.length)body.push(line("Ingen konkrete råd fra tilgjengelig grunnlag; fravær av råd betyr ikke at alle spillere er kampklare.",null,"limitation"));
    return {title:labels[topic],lines:body};
  });
}
export function createManagerConversation(){
  let scope=null,date=null,signature=null,snapshot=null,revision=0,focus="",turns=[],serial=0;
  function reset(){scope=null;date=null;signature=null;snapshot=null;revision=0;focus="";turns=[];serial=0;}
  function clear(){focus="";turns=[];}
  function sync(next,careerId){
    if(next?.version!=="fm-ai-evidence.v1"||next.mode!=="read_only_simulation"||!valid(next.asOf)){reset();return;}
    const id=typeof careerId==="string"&&careerId.trim()?careerId:null;
    if(!id||scope!==id||date&&earlier(next.asOf,date))reset();
    const sig=JSON.stringify(next);
    if(sig!==signature){revision++;signature=sig;}
    scope=id;date={...next.asOf};snapshot=next;
    if(!rows(next.evidence).some(p=>p.playerId===focus))focus="";
  }
  function view(){
    return {active:!!snapshot,revision,focusPlayerId:focus,turns:turns.map(t=>({...t,asOf:{...t.asOf},stale:t.revision!==revision,sections:t.sections.map(s=>({...s,lines:s.lines.map(l=>({...l}))}))}))};
  }
  function ask(question,{selectedPlayerId="",model=null}={}){
    if(!snapshot)return {status:"insufficient_evidence",message:"Ingen aktiv karriereoversikt.",sections:[]};
    const q=typeof question==="string"?question.trim():"",text=normalize(q);
    const context=follow.test(text)||pronoun.test(text);
    const selected=context?(focus||selectedPlayerId):selectedTopic.test(text)?selectedPlayerId:"";
    const parsed=interpretManagerQuestion(snapshot,q.replace(/(\d+)\s*min\b/giu,"$1 minutter"),{selectedPlayerId:selected,previousPlayerId:focus});
    const m=parseMinutes(text);let status=parsed.status,message=parsed.message,sections=[];
    if(status==="ok"&&m.invalid){status="invalid_question";message="Bruk én eller to hele kampdoser fra 0 til 90 minutter.";}
    if(status==="ok"&&m.values.length&&!parsed.playerId){status="clarify_player";message="Velg én spiller for å sammenligne kampdoser.";}
    if(status==="ok"){
      focus=parsed.playerId||"";sections=focus?individual(snapshot,parsed,m.values,model):group(snapshot,parsed.queries);
    }else{focus="";if(parsed.candidates?.length)message+=" "+parsed.candidates.map(p=>p.name).join(", ")+".";}
    const t={id:++serial,question:q.slice(0,300),asOf:{...date},revision,status,message,subject:focus?rows(snapshot.evidence).find(r=>r.playerId===focus)?.name||null:null,sections};
    turns=[...turns,t].slice(-8);
    return view().turns.at(-1);
  }
  return Object.freeze({reset,clear,sync,view,ask});
}
