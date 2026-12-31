import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planCoachTraining } from "../src/football-coach-dna-training-prototype.js";
import { getTrainingProgramCompositionIds, getTrainingProgramCompositionById } from "../src/football-training-program-compositions.js";
import { calculateWeeklyTrainingIntensity, getProgramWeeklyLoad } from "../src/football-training-plan.js";
import { TRAINING_FOCUSES, getWeaknessRelevantFocusId } from "../src/football-training-week.js";
import {createCondition,applyMatchLoad,applyWeeklyRecovery,applyMatchForm,applyIndividualTrainingEffects} from "../src/football-player-condition.js";
import {normalizeIndividualTrainingCatalogue,resolveIndividualTrainingWeek} from "../src/football-individual-training.js";
import {applyTrainingRoleGrowth,getRoleFamiliarity} from "../src/football-role-familiarity-engine.js";
import { EXERCISE_DESIGN_CONTROLS, createDefaultExerciseDesign } from "../src/football-training-exercise-design.js";
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const catalogue=read("../data/football_individual_training.json");
const research=read("../docs/research/coach-dna-pilots-v1.json");
const K="knutsen-glimt", E="eggen-rbk-1990s";
const players=[
 {id:"p1",name:"Testspiller 1",roleId:"winger",roleFamiliarity:35,weaknesses:[{attributeId:"passing",roleRelevant:true}]},
 {id:"p2",name:"Testspiller 2",roleId:"midfielder",roleFamiliarity:30},
 {id:"p3",name:"Testspiller 3",roleId:"defender",roleFamiliarity:80},
 {id:"p4",name:"Testspiller 4",roleId:"striker",roleFamiliarity:75},
 {id:"p5",name:"Testspiller 5",roleId:"keeper",roleFamiliarity:90},
];
const base={saveId:"test-save",week:4,revision:7,players,
 conditions:players.map(p=>({playerId:p.id,load:10,injury:null,returnWeeks:0})),
 context:{teamFit:{metrics:{balanceScore:65,widthScore:65,depthScore:65,buildUpScore:65,pressScore:61,restDefenseScore:65,roleFitAverage:65}},wearRisk:0.1,injuryRisk:0.1},
 allowedProgramIds:getTrainingProgramCompositionIds(),allowedFocusIds:TRAINING_FOCUSES.map(f=>f.id),
 individualCatalogue:catalogue,staffCategories:[],existingAssignments:[],lockedPlayerIds:[],allowedIndividualTrackIds:catalogue.tracks.map(t=>t.id)};
const plan=(id,patch={})=>planCoachTraining(id,{...base,...patch});
const k=plan(K),e=plan(E);
let n=0;
const check=(name,fn)=>{fn();n++;console.log("OK "+name);};
check("distinct program preferences in same neutral fixture",()=>{assert.equal(k.proposal.programId,"press_week");assert.equal(e.proposal.programId,"formation_familiarisation");});
check("distinct individual training tracks",()=>{assert.equal(k.proposal.individual.proposals[0].trackId,"weakness_work");assert.equal(e.proposal.individual.proposals[0].trackId,"role_drills");});
for(const [id,result] of [[K,k],[E,e]]) {
 const p=result.proposal;
 const engine=getTrainingProgramCompositionById(p.programId,{...base.context,fatigueRisk:p.readiness.fatigueRisk});
 check(id+" canonical program",()=>{assert.equal(p.engineProgramScore,engine.scoring.totalScore);assert.equal(p.weeklyLoad,getProgramWeeklyLoad(engine));assert.equal(p.intensity,calculateWeeklyTrainingIntensity({program:engine,focusId:p.focusId}));assert.ok(engine.relatedTrainingFocusIds.includes(p.focusId));});
 check(id+" four existing exercises not executed",()=>{assert.equal(p.sessions.length,4);for(const [i,s] of p.sessions.entries()){assert.equal(s.title,engine.sessions[i].title);assert.equal(s.fatigueLoad,engine.sessions[i].fatigueLoad);assert.equal(s.status,"planned-not-executed");for(const [key,value] of Object.entries(s.hypothesis.config))assert.ok(EXERCISE_DESIGN_CONTROLS[key].some(x=>x.id===value));}});
 check(id+" claims belong to coach",()=>{const ids=new Set(research.profiles.find(x=>x.researchId===id).principles.map(x=>x.id));assert.ok([...p.claimIds,...p.sessions.flatMap(x=>x.claimIds),...p.individual.proposals.flatMap(x=>x.claimIds)].every(x=>ids.has(x)));});
 check(id+" preference bounded by canonical engine",()=>assert.ok(p.engineBestProgramScore-p.engineProgramScore<=8));
 check(id+" authored exercise proposals",()=>assert.ok(p.sessions.some((s,i)=>s.designStatus==="coach-inspired-hypothesis"&&JSON.stringify(s.hypothesis.config)!==JSON.stringify(createDefaultExerciseDesign(engine.sessions[i]).config))));
}
const strongPress={...base.context,opponent:{id:"high_press_opponent",name:"Testmotstander",matchupStyles:["high_press"]}};
check("coach adapts to high press",()=>{for(const id of [K,E])assert.equal(plan(id,{context:strongPress}).proposal.programId,"buildup_vs_press");});
const highLoad=base.conditions.map(c=>({...c,load:82}));
check("both coaches respect high workload",()=>{for(const id of [K,E]){const p=plan(id,{conditions:highLoad}).proposal;assert.equal(p.programId,"recovery_prevention");assert.equal(p.individual.proposals[0].trackId,"recovery");}});
check("existing hard program locked under high load => review",()=>assert.equal(plan(K,{conditions:highLoad,lockedProgramId:"press_week"}).status,"manual-review"));
check("locked safe program retained",()=>assert.equal(plan(K,{lockedProgramId:"balanced_learning"}).proposal.programId,"balanced_learning"));
check("locked focus restricts program",()=>assert.equal(plan(E,{lockedFocusId:"build_up"}).proposal.focusId,"build_up"));
check("conflicting locks => review",()=>assert.equal(plan(K,{lockedFocusId:"build_up",lockedProgramId:"press_week"}).status,"manual-review"));
check("empty legal programs => review",()=>assert.equal(plan(K,{allowedProgramIds:[]}).status,"manual-review"));
check("unknown allowed IDs not invented",()=>assert.equal(plan(K,{allowedProgramIds:["not_a_program"]}).status,"manual-review"));
check("missing condition => no proposal",()=>assert.equal(plan(K,{conditions:base.conditions.slice(1)}).status,"insufficient-evidence"));
check("duplicate roster ID => no proposal",()=>assert.equal(plan(K,{players:[...players.slice(0,4),players[0]]}).status,"insufficient-evidence"));
check("unknown load => no proposal",()=>assert.equal(plan(E,{conditions:base.conditions.map(c=>({...c,load:null}))}).status,"insufficient-evidence"));
check("unknown injury => no proposal",()=>assert.equal(plan(K,{conditions:base.conditions.map(c=>({...c,injury:undefined}))}).status,"insufficient-evidence"));
check("unknown return state => no proposal",()=>assert.equal(plan(E,{conditions:base.conditions.map(c=>({...c,returnWeeks:undefined}))}).status,"insufficient-evidence"));
check("missing risk => no proposal",()=>assert.equal(plan(K,{context:{...base.context,wearRisk:null}}).status,"insufficient-evidence"));
check("injury prioritised",()=>assert.equal(plan(E,{conditions:base.conditions.map(c=>c.playerId==="p3"?{...c,injury:{weeksOut:3}}:c)}).proposal.individual.proposals[0].trackId,"rehab"));
check("returning player prioritised for recovery",()=>assert.equal(plan(K,{conditions:base.conditions.map(c=>c.playerId==="p3"?{...c,returnWeeks:2}:c)}).proposal.individual.proposals[0].trackId,"recovery"));
check("manual assignment reserves capacity",()=>assert.equal(plan(E,{existingAssignments:[{playerId:"p1",trackId:"role_drills",roleId:"winger"}]}).proposal.individual.proposals.length,0));
check("oversubscribed assignments require review",()=>assert.equal(plan(E,{existingAssignments:[{playerId:"p1",trackId:"role_drills"},{playerId:"p2",trackId:"role_drills"}]}).proposal.individual.status,"manual-review"));
check("malformed manual assignment requires review",()=>assert.equal(plan(K,{existingAssignments:[null]}).proposal.individual.status,"manual-review"));
check("manual player lock",()=>assert.ok(plan(K,{lockedPlayerIds:["p1"]}).proposal.individual.proposals.every(p=>p.playerId!=="p1")));
check("staff capacity respected",()=>{const x=plan(K,{staffCategories:["assistant_coach"]}).proposal.individual;assert.equal(x.capacity,2);assert.equal(x.proposals.length,2);});
check("forbidden track omitted",()=>assert.ok(plan(K,{allowedIndividualTrackIds:["role_drills"]}).proposal.individual.proposals.every(x=>x.trackId==="role_drills")));
check("unknown coach throws",()=>assert.throws(()=>plan("unlisted"),RangeError));
check("save/week/revision preserved",()=>{assert.equal(k.saveId,base.saveId);assert.equal(k.week,base.week);assert.equal(k.revision,base.revision);});
check("deterministic, no mutation",()=>{const before=JSON.stringify(base);assert.deepEqual(k,plan(K));plan(E);assert.equal(JSON.stringify(base),before);});
check("separate save input yields isolated output",()=>{assert.equal(plan(K,{saveId:"other-save"}).saveId,"other-save");assert.equal(plan(K).saveId,"test-save");});
console.log(JSON.stringify({knutsen:{program:k.proposal.programTitle,focus:k.proposal.focusId,load:k.proposal.weeklyLoad,intensity:k.proposal.intensity,individual:k.proposal.individual.proposals[0].trackId},eggen:{program:e.proposal.programTitle,focus:e.proposal.focusId,load:e.proposal.weeklyLoad,intensity:e.proposal.intensity,individual:e.proposal.individual.proposals[0].trackId}}));
// 3.4a: explicit observed match weakness, never an invented result.
const weaknessKeys=["restDefenseScore","buildUpScore","pressScore","depthScore","roleFitAverage"];
for(const id of [K,E]){
  check(id+" neutral context preserves original style",()=>{assert.equal(plan(id).proposal.adaptation.applied,false);assert.equal(plan(id).proposal.adaptation.source,"none")});
  for(const metric of weaknessKeys){
    const ctx={...base.context,lastMatchWeaknessMetric:metric};
    check(id+" responds to "+metric+" only inside canonical shortlist",()=>{
      const r=plan(id,{context:ctx}).proposal;
      const focus=getWeaknessRelevantFocusId(metric);
      const compatible=r.alternatives.filter(a=>a.focusId===focus&&a.engineScore>=r.engineBestProgramScore-8);
      assert.equal(r.adaptation.source,"last-match");assert.deepEqual(r.adaptation.targetFocusIds,[focus]);
      assert.equal(r.adaptation.applied,compatible.length>0);
      if(compatible.length)assert.equal(r.focusId,focus);
      assert.ok(r.engineBestProgramScore-r.engineProgramScore<=8);
    });
  }
  check(id+" manual locks take precedence over match feedback",()=>{
    const p=plan(id,{context:{...base.context,lastMatchWeaknessMetric:"pressScore"},lockedProgramId:"balanced_learning"}).proposal;
    assert.equal(p.programId,"balanced_learning");assert.equal(p.adaptation.reason,"manual-lock");assert.equal(p.adaptation.applied,false);
  });
  check(id+" load protection overrides match feedback",()=>{
    const p=plan(id,{conditions:highLoad,context:{...base.context,lastMatchWeaknessMetric:"pressScore"}}).proposal;
    assert.equal(p.programId,"recovery_prevention");assert.equal(p.adaptation.reason,"load-protection");assert.equal(p.adaptation.applied,false);
  });
  check(id+" unsupported weakness is not invented evidence",()=>{
    const p=plan(id,{context:{...base.context,lastMatchWeaknessMetric:"unknown-metric"}}).proposal;
    assert.equal(p.adaptation.source,"none");assert.equal(p.adaptation.applied,false);
  });
}
// Controlled season training feedback. A small synthetic group with fixed
// match minutes and scripted analysis signals; no game results or exercises
// are fabricated as executed. Canonical recovery consumes proposed intensity.
const seasonStart=n;
for(const id of [K,E]){
  let cs=players.map(p=>({...createCondition(p.id,p.name),load:10}));
  let recent=[],protectedWeeks=0,adaptedWeeks=0;
  const programs=new Set();
  for(let week=1;week<=30;week++){
    const metric=week===1?null:weaknessKeys[(week-2)%weaknessKeys.length];
    const ctx={...base.context,lastMatchWeaknessMetric:metric,recentTrainingFocusIds:recent.slice(-4)};
    const args={...base,saveId:"training-season-"+id,week,revision:week,context:ctx,conditions:cs};
    const before=JSON.stringify(args);
    const result=planCoachTraining(id,args),p=result.proposal;
    check(id+" week "+week+" legal training and unchanged input",()=>{
      assert.equal(result.status,"proposal");assert.equal(result.week,week);assert.equal(JSON.stringify(args),before);
      assert.ok(base.allowedProgramIds.includes(p.programId));assert.ok(base.allowedFocusIds.includes(p.focusId));
      assert.ok(p.engineBestProgramScore-p.engineProgramScore<=8);
    });
    check(id+" week "+week+" canonical weekly load and intensity",()=>{
      const engine=getTrainingProgramCompositionById(p.programId,{...ctx,fatigueRisk:p.readiness.fatigueRisk});
      assert.equal(p.weeklyLoad,getProgramWeeklyLoad(engine));assert.equal(p.intensity,calculateWeeklyTrainingIntensity({program:engine,focusId:p.focusId}));
      if(p.protectLoad)assert.equal(p.programId,"recovery_prevention");
      if(p.adaptation.applied)assert.ok(p.adaptation.targetFocusIds.includes(p.focusId));
    });
    if(p.protectLoad)protectedWeeks++;
    if(p.adaptation.applied)adaptedWeeks++;
    programs.add(p.programId);recent.push(p.programId);
    const played=players.map(x=>({playerId:x.id,minutes:90}));
    cs=applyWeeklyRecovery(applyMatchLoad(cs,{played,intensity:1}),{trainingIntensity:p.intensity});
    check(id+" week "+week+" recovery and actual minutes carried forward",()=>{
      assert.ok(cs.every(c=>c.load>=0&&c.load<=100&&c.minutesPlayed===week*90));
    });
  }
  check(id+" season minute accounting",()=>assert.equal(cs.reduce((sum,c)=>sum+c.minutesPlayed,0),30*90*players.length));
  console.log("Coach adaptive training season",JSON.stringify({profile:id,weeks:30,protectedWeeks,adaptedWeeks,programs:[...programs],finalLoads:cs.map(c=>c.load)}));
}
console.log("Coach AI 30-week training feedback: "+(n-seasonStart)+"/"+(n-seasonStart));
// 3.4b: apply individual training using the same engines and order as the app.
const individualStart=n;
const normalizedCatalogue=normalizeIndividualTrainingCatalogue(catalogue);
const poorForm=base.conditions.map(c=>({...createCondition(c.playerId),...c,form:c.playerId==="p4"?-2:0}));
const trackFor=(id,cs,patch={})=>plan(id,{conditions:cs,...patch}).proposal.individual.proposals;
function resolveWeek(assignments,roster,cs,staffCategories=[]){
  return resolveIndividualTrainingWeek({catalogue:normalizedCatalogue,assignments,
    playersById:Object.fromEntries(roster.map(p=>[p.id,p])),
    conditionsById:Object.fromEntries(cs.map(c=>[c.playerId,c])),
    staffCategories,playsRoleThisWeek:Object.fromEntries(roster.map(p=>[p.id,p.roleId])),
    weaknessesByPlayerId:Object.fromEntries(roster.map(p=>[p.id,(p.weaknesses||[]).map(w=>({...w,label:w.label||w.attributeId}))]))});
}
for(const id of [K,E]){
  check(id+" rested poor form prioritizes sharpness",()=>{
    const p=trackFor(id,poorForm)[0];assert.equal(p.playerId,"p4");assert.equal(p.trackId,"sharpness");assert.equal(p.observedForm,-2);
  });
  check(id+" sharpness feeds canonical condition effect",()=>{
    const before=JSON.stringify(poorForm),resolved=resolveWeek(trackFor(id,poorForm),players,poorForm);
    const next=applyIndividualTrainingEffects(poorForm,resolved),old=poorForm.find(c=>c.playerId==="p4"),p=next.find(c=>c.playerId==="p4");
    assert.equal(resolved.reports[0].applied,true);assert.ok(p.form>old.form);assert.ok(p.load>old.load);
    assert.equal(JSON.stringify(poorForm),before);
    for(const c of next.filter(c=>c.playerId!=="p4"))assert.deepEqual(c,poorForm.find(x=>x.playerId===c.playerId));
  });
  for(const [label,patch] of [["above ceiling",{load:36}],["high load",{load:75}],["returning",{returnWeeks:2}],["injured",{injury:{weeksOut:3}}],["invalid form",{form:-4}],["unknown form",{form:null}]]){
    check(id+" excludes sharpness: "+label,()=>assert.ok(trackFor(id,poorForm.map(c=>c.playerId==="p4"?{...c,...patch}:c)).every(p=>p.trackId!=="sharpness")));
  }
  check(id+" sharpness obeys squad protection",()=>assert.ok(trackFor(id,poorForm,{context:{...base.context,wearRisk:0.8}}).every(p=>p.trackId!=="sharpness")));
  check(id+" sharpness obeys legal tracks",()=>assert.ok(trackFor(id,poorForm,{allowedIndividualTrackIds:["role_drills"]}).every(p=>p.trackId!=="sharpness")));
  check(id+" sharpness obeys locked players",()=>assert.ok(trackFor(id,poorForm,{lockedPlayerIds:["p4"]}).every(p=>p.playerId!=="p4")));
  check(id+" manual assignment keeps capacity",()=>assert.equal(trackFor(id,poorForm,{existingAssignments:[{playerId:"p1",trackId:"role_drills",roleId:"winger"}]}).length,0));
  let cs=structuredClone(poorForm);
  let familiarity=Object.fromEntries(players.map(p=>[p.id+"::"+p.roleId,p.roleFamiliarity]));
  let appliedWeeks=0,sharpnessWeeks=0,roleWeeks=0;
  const staffCategories=["assistant_coach"];
  for(let week=1;week<=30;week++){
    const roster=players.map(p=>({...p,roleFamiliarity:getRoleFamiliarity(familiarity,p.id,p.roleId)}));
    const result=planCoachTraining(id,{...base,week,revision:week,players:roster,conditions:cs,staffCategories}),p=result.proposal;
    check(id+" individual week "+week+" respects capacity and unique players",()=>{
      assert.equal(result.status,"proposal");assert.equal(p.individual.status,"proposal");
      assert.ok(p.individual.proposals.length<=p.individual.capacity);
      assert.equal(new Set(p.individual.proposals.map(a=>a.playerId)).size,p.individual.proposals.length);
    });
    const played=roster.map(x=>({playerId:x.id,minutes:45}));
    const recovered=applyWeeklyRecovery(applyMatchForm(applyMatchLoad(cs,{played,intensity:1}),{played,outcome:week%3===0?"win":"loss"}),{trainingIntensity:p.intensity});
    const effects=resolveWeek(p.individual.proposals,roster,recovered,staffCategories);
    const next=applyIndividualTrainingEffects(recovered,effects);
    const nextFamiliarity=applyTrainingRoleGrowth(familiarity,effects.familiarityGains);
    check(id+" individual week "+week+" canonical effects stay bounded and isolated",()=>{
      assert.ok(next.every(c=>c.form>=-3&&c.form<=3&&c.load>=0&&c.load<=100&&c.minutesPlayed===week*45));
      assert.ok(Object.values(nextFamiliarity).every(v=>v>=0&&v<=100));
      const assigned=new Set(p.individual.proposals.map(a=>a.playerId));
      for(const c of next.filter(c=>!assigned.has(c.playerId)))assert.deepEqual(c,recovered.find(x=>x.playerId===c.playerId));
    });
    if(effects.reports.some(r=>r.applied))appliedWeeks++;
    if(effects.reports.some(r=>r.applied&&r.trackId==="sharpness"))sharpnessWeeks++;
    if(effects.familiarityGains.length)roleWeeks++;
    cs=next;familiarity=nextFamiliarity;
  }
  check(id+" individual season applies canonical training and accounts minutes",()=>{
    assert.ok(appliedWeeks>0&&sharpnessWeeks>0);assert.equal(cs.reduce((sum,c)=>sum+c.minutesPlayed,0),30*45*players.length);
  });
  console.log("Coach individual training season",JSON.stringify({profile:id,weeks:30,appliedWeeks,sharpnessWeeks,roleWeeks,minutes:cs.reduce((sum,c)=>sum+c.minutesPlayed,0)}));
}
console.log("Coach AI individual training feedback: "+(n-individualStart)+"/"+(n-individualStart));
console.log("Coach DNA training prototype: "+n+"/"+n);
