import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {calculateTeamFit} from "../src/football-team-fit-engine.js";
import {buildManagerEvidence} from "../src/football-manager-evidence.js";
import {createCondition,applyMatchForm,applyMatchLoad,applyWeeklyRecovery,applyMatchToConditions,applyIndividualTrainingEffects,returnToPlayAdvice} from "../src/football-player-condition.js";
import {planCoachTraining} from "../src/football-coach-dna-training-prototype.js";
import {normalizeIndividualTrainingCatalogue,resolveIndividualTrainingWeek} from "../src/football-individual-training.js";
import {getTrainingProgramCompositionIds} from "../src/football-training-program-compositions.js";
import {TRAINING_FOCUSES} from "../src/football-training-week.js";
import {createLeagueSeason,completeLeagueRound,getNextLeagueOpponent,createLeagueTable} from "../src/football-league-season.js";
import {coachCareerSelection,proposeCoachCareerStep,validateCoachCareerStep,recordCoachCareerStep} from "../src/football-coach-dna-career.js";
import {createManagerConsultation} from "../src/football-manager-consultation.js";
import {planCoachLineup} from "../src/football-coach-dna-lineup-prototype.js";
const read=name=>JSON.parse(readFileSync(new URL("../"+name,import.meta.url),"utf8"));
const formation=read("data/football_formations.json").formations.find(f=>f.id==="4-3-3");
const roles=read("data/football_roles.json").roles;
const tactic=read("data/football_tactics.json").tactics.find(x=>x.id==="wide_fast_433");
const research=read("docs/research/coach-dna-pilots-v1.json");
const preferred={GK:"sweeperkeeper",LB:"support_fullback",RB:"support_fullback",CB:"ball_playing_centre_back",DM:"balancing_six",CM:"box_to_box",LW:"wide_dribbler",RW:"inverted_winger",ST:"channel_runner"};
const makePlayer=(id,position,skills=[])=>({id,name:"Testspiller "+id,naturalPositions:[position],usablePositions:[],poorFits:[],preferredRoles:[],needs:[],likesTactics:[],dislikesTactics:[],archetypes:[],strengths:skills,classHeight:85,warningWhenMisused:"",attributes:{values:{},provenance:Object.fromEntries(skills.map(k=>[k,"belagt"]))}});
const players=formation.slots.map(s=>makePlayer("p-"+s.slotId,s.position));
players.push(makePlayer("press-reserve","CM",["pressing","work_rate","stamina","anticipation"]),
 makePlayer("regular-reserve","CM"),makePlayer("injured","CM",["pressing","work_rate","stamina","anticipation"]),
 makePlayer("returning","CM"),makePlayer("unknown","CM"),makePlayer("overloaded","CM"),makePlayer("wrong","GK"));
const lineup=Object.fromEntries(formation.slots.map(s=>[s.slotId,{playerId:"p-"+s.slotId,roleId:preferred[s.position]}]));
const conditions=players.filter(p=>p.id!=="unknown").map(p=>({...createCondition(p.id,p.name),...(p.id==="injured"?{injury:{weeksOut:2,reason:"test"}}:p.id==="returning"?{returnWeeks:2}:p.id==="overloaded"?{load:95}:{load:10})}));
const asOf={season:1,week:4,day:6};
const evaluate=next=>calculateTeamFit({lineup:next,formation,tactic,players,roles});
const teamFit=evaluate(lineup);
const snapshotFor=(c=conditions)=>buildManagerEvidence({players:players.map(p=>({playerId:p.id,name:p.name})),conditions:c,asOf,matchInput:{teamFit,formation}});
const snapshot=snapshotFor();
const allowedPlayerIdsBySlot=Object.fromEntries(formation.slots.map(s=>[s.slotId,s.slotId==="lcm"?["p-lcm","press-reserve","regular-reserve","injured","returning","unknown","overloaded"]:["p-"+s.slotId]]));
const roleFamiliarity=Object.fromEntries(formation.slots.map(s=>["p-"+s.slotId+"::"+preferred[s.position],80]));
const base={saveId:"test-save",fixtureId:"test-fixture",revision:7,asOf,snapshot,teamFit,evaluate,allowedPlayerIdsBySlot,lockedSlotIds:[],roleFamiliarity,maxEvaluations:120};
const K="knutsen-glimt",E="eggen-rbk-1990s";
const plan=(id,patch={})=>planCoachLineup(id,{...base,...patch});
const k=plan(K),e=plan(E);
console.log("Fixture results",JSON.stringify({k:{status:k.status,reason:k.reason,choice:k.proposal?.lineup?.lcm,metrics:k.proposal?.canonicalMetrics,search:k.search},e:{status:e.status,reason:e.reason,choice:e.proposal?.lineup?.lcm,metrics:e.proposal?.canonicalMetrics,search:e.search},base:teamFit.metrics}));
let n=0;const check=(name,fn)=>{fn();n++;console.log("OK "+name)};
check("both coaches return a verified XI",()=>{assert.equal(k.status,"proposal");assert.equal(e.status,"proposal")});
check("same fixture distinct coach choices",()=>{assert.equal(k.proposal.lineup.lcm.playerId,"press-reserve");assert.equal(e.proposal.lineup.lcm.playerId,"p-lcm")});
for(const [id,result] of [[K,k],[E,e]]) {
 const p=result.proposal;
 const engine=evaluate(p.lineup);
 check(id+" complete XI and canonical score",()=>{assert.equal(engine.completeCount,11);assert.equal(engine.duplicatePlayers.length,0);assert.equal(engine.teamScore,p.canonicalTeamScore)});
 check(id+" exact canonical tactical metrics",()=>{for(const [key,v] of Object.entries(p.canonicalMetrics)){if(key in engine.metrics)assert.equal(v,engine.metrics[key]);}});
 check(id+" preserved role and legal slot",()=>{for(const [slot,x] of Object.entries(p.lineup)){assert.equal(x.roleId,lineup[slot].roleId);assert.ok(allowedPlayerIdsBySlot[slot].includes(x.playerId))}});
 check(id+" no injured, returning, overloaded or unknown starter",()=>assert.ok(p.players.every(x=>!["injured","returning","overloaded","unknown","wrong"].includes(x.playerId))));
 check(id+" real load projections and 990 minutes",()=>{assert.equal(p.plannedMinutes,990);for(const x of p.players){const m=createManagerConsultation(snapshot,x.playerId,90).physical;assert.equal(x.projectedLoad,m.alternative.projectedLoad);assert.equal(x.plannedMinutes,90);assert.ok(m.recommendedMinutes>=90)}});
 check(id+" claim IDs belong to research profile",()=>{const ids=new Set(research.profiles.find(x=>x.researchId===id).principles.map(x=>x.id));assert.ok(p.claimIds.length&&p.claimIds.every(x=>ids.has(x)))});
 check(id+" bounded canonical fit preference",()=>assert.ok(result.search.bestTeamScore-p.canonicalTeamScore<=result.search.fitWindow));
 check(id+" bounded search, no execution",()=>{assert.equal(result.execution,false);assert.ok(result.search.evaluations<=120&&result.search.canonicalEngineCalls<=120&&result.search.exhaustive===false)});
}
check("coach adapts to injured regular",()=>{const c=conditions.map(x=>x.playerId==="p-lcm"?{...x,injury:{weeksOut:2}}:x);assert.notEqual(plan(E,{snapshot:snapshotFor(c)}).proposal.lineup.lcm.playerId,"p-lcm")});
check("two unsafe starters repaired within supported two-change search",()=>{
 const c=conditions.map(x=>["p-lcm","p-rcm"].includes(x.playerId)?{...x,injury:{weeksOut:2}}:x);
 const r=plan(K,{snapshot:snapshotFor(c),allowedPlayerIdsBySlot:{...allowedPlayerIdsBySlot,lcm:["p-lcm","press-reserve","regular-reserve"],rcm:["p-rcm","press-reserve","regular-reserve"]}});
 assert.equal(r.status,"proposal");assert.equal(r.proposal.changes.length,2);
 assert.deepEqual(new Set([r.proposal.lineup.lcm.playerId,r.proposal.lineup.rcm.playerId]),new Set(["press-reserve","regular-reserve"]));
});
check("coach respects manually locked slot",()=>assert.equal(plan(K,{lockedSlotIds:["lcm"]}).proposal.lineup.lcm.playerId,"p-lcm"));
check("injured locked player requests review",()=>{const c=conditions.map(x=>x.playerId==="p-lcm"?{...x,injury:{weeksOut:2}}:x);assert.equal(plan(K,{snapshot:snapshotFor(c),lockedSlotIds:["lcm"]}).status,"manual-review")});
check("forbidden stronger reserve excluded",()=>assert.notEqual(plan(K,{allowedPlayerIdsBySlot:{...allowedPlayerIdsBySlot,lcm:["p-lcm","regular-reserve"]}}).proposal.lineup.lcm.playerId,"press-reserve"));
check("all candidates forbidden returns review",()=>assert.equal(plan(E,{allowedPlayerIdsBySlot:{...allowedPlayerIdsBySlot,lcm:[]}}).status,"manual-review"));
check("missing slot allowlist fails closed",()=>{const {lcm,...rest}=allowedPlayerIdsBySlot;assert.equal(plan(K,{allowedPlayerIdsBySlot:rest}).status,"insufficient-evidence")});
check("unknown lock fails closed",()=>assert.equal(plan(K,{lockedSlotIds:["no-slot"]}).status,"insufficient-evidence"));
check("duplicate player evidence rejected",()=>assert.equal(plan(K,{snapshot:{...snapshot,evidence:[...snapshot.evidence,snapshot.evidence[0]]}}).status,"insufficient-evidence"));
check("stale date rejected",()=>assert.equal(plan(K,{asOf:{...asOf,day:5}}).status,"insufficient-evidence"));
check("stale baseline rejected",()=>assert.equal(plan(K,{evaluate:l=>({...evaluate(l),teamScore:teamFit.teamScore===100?99:teamFit.teamScore+1})}).status,"manual-review"));
check("stale relationship evidence rejected",()=>assert.equal(plan(K,{teamFit:{...teamFit,relationships:{...teamFit.relationships,relationshipScore:teamFit.relationships.relationshipScore===100?99:100}}}).status,"manual-review"));
check("malformed role familiarity rejected",()=>assert.equal(plan(E,{roleFamiliarity:{"p-lcm::box_to_box":101}}).status,"insufficient-evidence"));
check("role mismatch from evaluator fails closed",()=>{const r=plan(K,{evaluate:l=>{const result=evaluate(l);return {...result,assignments:result.assignments.map(a=>a.player.id==="press-reserve"?{...a,role:{...a.role,validPositions:["GK"]}}:a)};}});assert.equal(r.status,"proposal");assert.notEqual(r.proposal.lineup.lcm.playerId,"press-reserve")});
check("misused role from evaluator withheld",()=>{const r=plan(K,{evaluate:l=>{const result=evaluate(l);return {...result,assignments:result.assignments.map(a=>a.player.id==="press-reserve"?{...a,fit:{...a.fit,status:"feilbrukt"}}:a)};}});assert.equal(r.status,"proposal");assert.notEqual(r.proposal.lineup.lcm.playerId,"press-reserve")});
check("out-of-range search budget rejected",()=>assert.equal(plan(E,{maxEvaluations:181}).status,"manual-review"));
check("no physical evidence cannot advance",()=>{const r=plan(K,{snapshot:{...snapshot,evidence:snapshot.evidence.map(row=>row.playerId==="p-lcm"?{...row,condition:null,minuteComparison:null}:row)},allowedPlayerIdsBySlot:{...allowedPlayerIdsBySlot,lcm:["p-lcm"]}});assert.equal(r.status,"manual-review")});
check("unknown coach rejected",()=>assert.throws(()=>plan("unknown"),RangeError));
check("fixture and revision preserved",()=>{assert.equal(k.fixtureId,base.fixtureId);assert.equal(k.revision,7);assert.deepEqual(k.asOf,asOf)});
check("new save does not change other save",()=>{assert.equal(plan(K,{saveId:"other-save"}).saveId,"other-save");assert.equal(plan(K).saveId,"test-save")});
check("determinism and input not mutated",()=>{const before=JSON.stringify({players,conditions,base,lineup});assert.deepEqual(k,plan(K));plan(E);assert.equal(JSON.stringify({players,conditions,base,lineup}),before)});
// 3.3: current form is supplied by the canonical player-condition engine.
const formConditions=(regular,reserve)=>conditions.map(x=>x.playerId==="p-lcm"?{...x,form:regular}:x.playerId==="press-reserve"?{...x,form:reserve}:x);
check("neutral form retains coach identity",()=>{assert.equal(k.proposal.formEvidence.status,"comparable");assert.equal(k.proposal.formEvidence.bestTotal,0);assert.equal(e.proposal.formEvidence.chosenTotal,0)});
check("Eggen can promote in-form reserve within canonical fit window",()=>{
 const r=plan(E,{snapshot:snapshotFor(formConditions(-3,3))});assert.equal(r.status,"proposal");assert.equal(r.proposal.lineup.lcm.playerId,"press-reserve");assert.equal(r.proposal.formEvidence.chosenTotal,3);assert.ok(r.search.bestTeamScore-r.proposal.canonicalTeamScore<=4);
});
check("Knutsen can retain an in-form regular despite specialist tactical preference",()=>{
 const r=plan(K,{snapshot:snapshotFor(formConditions(3,-3))});assert.equal(r.status,"proposal");assert.equal(r.proposal.lineup.lcm.playerId,"p-lcm");assert.equal(r.proposal.formEvidence.chosenTotal,3);
});
check("form cannot override physical exclusion",()=>{
 const r=plan(E,{snapshot:snapshotFor(formConditions(-3,3).map(x=>x.playerId==="press-reserve"?{...x,injury:{weeksOut:2}}:x))});assert.equal(r.status,"proposal");assert.notEqual(r.proposal.lineup.lcm.playerId,"press-reserve");
});
check("form cannot override slot lock",()=>{const r=plan(K,{snapshot:snapshotFor(formConditions(-3,3)),lockedSlotIds:["lcm"]});assert.equal(r.proposal.lineup.lcm.playerId,"p-lcm")});
for(const invalid of [undefined,null,NaN,4,-4,"3"]){
 check("missing or invalid form falls back to coach policy: "+String(invalid),()=>{
  const r=plan(E,{snapshot:snapshotFor(formConditions(-3,3).map(x=>x.playerId==="p-lcm"?{...x,form:invalid}:x))});
  assert.equal(r.proposal.formEvidence.status,"insufficient-evidence");assert.deepEqual(r.proposal.lineup,e.proposal.lineup);
 });
}
check("canonical match form changes future evidence without altering inputs",()=>{
 let cs=conditions;const before=JSON.stringify(cs);
 for(let week=1;week<=8;week++)cs=applyMatchForm(cs,{played:[{playerId:"press-reserve",minutes:90},{playerId:"p-lcm",minutes:90}],goals:[{scorerId:"press-reserve"}],outcome:"loss"});
 assert.ok(cs.find(x=>x.playerId==="press-reserve").form>cs.find(x=>x.playerId==="p-lcm").form);
 const r=plan(E,{snapshot:snapshotFor(cs)});assert.equal(r.proposal.lineup.lcm.playerId,"press-reserve");assert.equal(JSON.stringify(conditions),before);
});
console.log("Coach DNA lineup prototype: "+n+"/"+n);

// 3.3b: a controlled 30-round form-feedback regression, not a browser career.
// Results are deliberately scripted; the real condition, XI, career and
// competition engines own all form, load, selection and registration effects.
const seasonStart=n;
const seasonRoster=players.filter(p=>!["injured","returning","unknown","overloaded","wrong"].includes(p.id));
const seasonIds=new Set(seasonRoster.map(p=>p.id));
const seasonAllowed=Object.fromEntries(Object.entries(allowedPlayerIdsBySlot).map(([slot,ids])=>[slot,ids.filter(id=>seasonIds.has(id))]));
const clubs=Array.from({length:16},(_,i)=>({id:"form-club-"+i,name:"Formklubb "+i,strength:78+i}));
const seasonTier={id:"form-regression",name:"Formtest",level:1,groupSize:16,clubCount:16};
for(const profile of [K,E]){
  const saveId="form-season-"+profile;
  let career=coachCareerSelection(null,saveId,profile);
  let league=createLeagueSeason({managerClub:clubs[0],opponents:clubs.slice(1),tier:seasonTier,seed:profile,seasonNumber:1});
  let cs=seasonRoster.map(p=>({...createCondition(p.id,p.name),load:10}));
  let xi=structuredClone(lineup),previous=null,previousInputs=null,changes=0,formEffects=0;
  const seen=new Set(),appearances=new Map(seasonRoster.map(p=>[p.id,0]));
  for(let round=1;round<=30;round++){
    const opponent=getNextLeagueOpponent(league),fixtureId=opponent.matchId;
    const fixture={isCurrent:true,fixtureId,opponent:{...opponent,isClubProfile:true}};
    const date={season:1,week:round,day:5};
    const context={active:true,mode:"league",saveId,fixtureId,fixture,season:1,week:round,phase:"match_prep"};
    const currentFit=evaluate(xi);
    const evidenceFor=conditions=>buildManagerEvidence({players:seasonRoster.map(p=>({playerId:p.id,name:p.name})),conditions,asOf:date,matchInput:{teamFit:currentFit,formation}});
    const snapshot=evidenceFor(cs);
    const inputs={lineup:{...base,teamFit:currentFit,snapshot,allowedPlayerIdsBySlot:seasonAllowed}};
    const before=JSON.stringify({cs,career,league,xi});
    const proposal=proposeCoachCareerStep(career,context,"lineup",inputs);
    check(profile+" round "+round+" current fixture receives a complete form-aware XI",()=>{
      assert.equal(opponent.round,round);assert.ok(!seen.has(fixtureId));assert.equal(proposal?.status,"proposal");
      assert.equal(proposal.summary.formEvidence.status,"comparable");assert.equal(proposal.fixtureId,fixtureId);
    });
    const action=validateCoachCareerStep(career,context,proposal,inputs);
    check(profile+" round "+round+" fresh confirmation is read-only",()=>{
      assert.deepEqual(action,proposal.action);assert.equal(JSON.stringify({cs,career,league,xi}),before);
      if(previous)assert.equal(validateCoachCareerStep(career,context,previous,previousInputs),null);
    });
    const nextXI=action.lineup,selected=Object.values(nextXI).map(x=>x.playerId);
    const canonicalFit=evaluate(nextXI);
    check(profile+" round "+round+" legal canonical lineup and physical coverage",()=>{
      assert.equal(selected.length,11);assert.equal(new Set(selected).size,11);assert.equal(canonicalFit.teamScore,proposal.summary.teamScore);
      for(const [slot,x] of Object.entries(nextXI)){
        assert.ok(seasonAllowed[slot].includes(x.playerId));assert.equal(x.roleId,xi[slot].roleId);
        const p=createManagerConsultation(snapshot,x.playerId,90).physical;
        assert.equal(p.injured,false);assert.ok(p.recommendedMinutes>=90);assert.ok(p.alternative.projectedLoad<=95);
      }
    });
    const neutral=proposeCoachCareerStep(career,context,"lineup",{lineup:{...inputs.lineup,snapshot:evidenceFor(cs.map(c=>({...c,form:0})))}});
    check(profile+" round "+round+" selected form within authored tolerance",()=>{
      const f=proposal.summary.formEvidence;
      assert.ok(f.chosenTotal>=f.bestTotal-f.window);assert.equal(neutral.status,"proposal");
    });
    if(neutral.action.lineup.lcm.playerId!==nextXI.lcm.playerId)formEffects++;
    if(xi.lcm.playerId!==nextXI.lcm.playerId)changes++;
    const oldCareer=career;
    career=recordCoachCareerStep(career,context,proposal);
    check(profile+" round "+round+" career records selection exactly once",()=>{
      assert.equal(career.revision,oldCareer.revision+1);assert.equal(recordCoachCareerStep(career,context,proposal),career);
    });
    // A losing run, a winning run, then a second losing run. A fixed healthy
    // recovery programme isolates form; no injuries or live decisions sampled.
    const win=round>=11&&round<=20,score={for:win?1:0,against:win?0:1};
    const report={score,leagueContext:{fixtureId,round}};
    const nextLeague=completeLeagueRound(league,report);
    check(profile+" round "+round+" registers one result, never replaying it",()=>{
      assert.notEqual(nextLeague,league);assert.equal(completeLeagueRound(nextLeague,report),nextLeague);
      assert.equal(createLeagueTable(nextLeague).find(x=>x.isManager).played,round);
    });
    seen.add(fixtureId);league=nextLeague;
    const played=selected.map(playerId=>({playerId,minutes:90}));
    const striker=Object.entries(nextXI).find(([slot])=>formation.slots.find(s=>s.slotId===slot)?.position==="ST")?.[1]?.playerId;
    const oldConditions=cs;
    for(const id of selected)appearances.set(id,appearances.get(id)+1);
    cs=applyWeeklyRecovery(applyMatchForm(applyMatchLoad(cs,{played,intensity:1}),{played,goals:win&&striker?[{scorerId:striker}]:[],outcome:win?"win":"loss"}),{trainingIntensity:0.5});
    check(profile+" round "+round+" canonical form and minutes persist",()=>{
      for(const row of cs){
        assert.ok(Number.isFinite(row.form)&&row.form>=-3&&row.form<=3);
        assert.equal(row.minutesPlayed,appearances.get(row.playerId)*90);
        assert.ok(row.load>=0&&row.load<=100);
        if(!selected.includes(row.playerId))assert.equal(row.form,oldConditions.find(c=>c.playerId===row.playerId).form);
      }
    });
    xi=nextXI;previous=proposal;previousInputs=inputs;
  }
  check(profile+" completes thirty unique fixtures",()=>{assert.equal(seen.size,30);assert.equal(league.status,"completed");assert.equal(getNextLeagueOpponent(league),null)});
  check(profile+" season accounts for exactly 29700 player minutes",()=>assert.equal(cs.reduce((sum,c)=>sum+c.minutesPlayed,0),29700));
  check(profile+" form influences actual selection versus neutral counterfactual",()=>{assert.ok(formEffects>0);assert.ok(changes>0)});
  console.log("Coach adaptive form season",JSON.stringify({profile,rounds:seen.size,changes,formEffects,minutes:cs.reduce((sum,c)=>sum+c.minutesPlayed,0)}));
}
console.log("Coach AI 30-round form feedback: "+(n-seasonStart)+"/"+(n-seasonStart));

// 3.5b: scripted contact injury events, actual condition/rehab/lineup engines.
// Full-dose XI policy rests returning players until eligible for 90 minutes.
// Partial-dose bench use is covered by the separate 3.5a live regression.
const medicalStart=n;
const medicalCatalogue=normalizeIndividualTrainingCatalogue(read("data/football_individual_training.json"));
for(const profile of [K,E]){
  const saveId="medical-season-"+profile;
  let league=createLeagueSeason({managerClub:clubs[0],opponents:clubs.slice(1),tier:seasonTier,seed:profile,seasonNumber:1});
  let cs=seasonRoster.map(p=>({...createCondition(p.id,p.name),load:10}));
  let xi=structuredClone(lineup),injuries=0,rehabSessions=0,medicalRotations=0,returnStages=0;
  const seen=new Set(),minutes=new Map(seasonRoster.map(p=>[p.id,0]));
  for(let round=1;round<=30;round++){
    const opponent=getNextLeagueOpponent(league),fixtureId=opponent.matchId;
    const date={season:1,week:round,day:5},currentFit=evaluate(xi);
    const snapshot=buildManagerEvidence({players:seasonRoster.map(p=>({playerId:p.id,name:p.name})),conditions:cs,asOf:date,matchInput:{teamFit:currentFit,formation}});
    const proposal=planCoachLineup(profile,{...base,saveId,fixtureId,revision:round,asOf:date,snapshot,teamFit:currentFit,allowedPlayerIdsBySlot:seasonAllowed});
    const oldIds=Object.values(xi).map(x=>x.playerId);
    check(profile+" medical round "+round+" legal XI excludes injured and restricted return",()=>{
      assert.equal(proposal.status,"proposal");assert.equal(proposal.execution,false);
      const ids=Object.values(proposal.proposal.lineup).map(x=>x.playerId);
      assert.equal(new Set(ids).size,11);
      for(const id of ids){const p=createManagerConsultation(snapshot,id,90).physical;assert.equal(p.injured,false);assert.equal(p.recommendedMinutes,90);assert.ok(p.alternative.projectedLoad<=95);}
    });
    xi=proposal.proposal.lineup;
    const selected=Object.values(xi).map(x=>x.playerId);
    if(cs.some(c=>oldIds.includes(c.playerId)&&returnToPlayAdvice(c).recommendedMinutes<90&&!selected.includes(c.playerId)))medicalRotations++;
    const restricted=cs.filter(c=>c.returnWeeks>0);
    returnStages+=restricted.length;
    check(profile+" medical round "+round+" return guidance preserved",()=>{
      for(const row of restricted){assert.ok([30,60].includes(returnToPlayAdvice(row).stageLimit));assert.ok(!selected.includes(row.playerId));}
    });
    const training=planCoachTraining(profile,{saveId,week:round,revision:round,players:seasonRoster,conditions:cs,
      context:{teamFit:currentFit,wearRisk:0.1,injuryRisk:0.1},allowedProgramIds:getTrainingProgramCompositionIds(),
      allowedFocusIds:TRAINING_FOCUSES.map(f=>f.id),individualCatalogue:medicalCatalogue,staffCategories:[],
      existingAssignments:[],lockedPlayerIds:[],allowedIndividualTrackIds:["rehab"]});
    const injuredBefore=cs.filter(c=>c.injury);
    check(profile+" medical round "+round+" rehab assigned only to injured players",()=>{
      assert.equal(training.status,"proposal");assert.equal(training.proposal.individual.status,"proposal");
      const assignments=training.proposal.individual.proposals;
      assert.equal(assignments.length,Math.min(1,injuredBefore.length));
      assert.ok(assignments.every(x=>x.trackId==="rehab"&&injuredBefore.some(c=>c.playerId===x.playerId)));
    });
    const played=selected.map(playerId=>({playerId,minutes:90}));
    for(const id of selected)minutes.set(id,minutes.get(id)+90);
    const contact=[4,14,24].includes(round)?[{playerId:xi.lcm.playerId,injury:{weeksOut:3,kind:"contact",reason:"Controlled test injury"}}]:[];
    const afterMatch=applyMatchToConditions(cs,{played,goals:[],outcome:"draw",intensity:1,rng:()=>1,postMatchContactInjuries:contact,activePlayerIds:selected});
    check(profile+" medical round "+round+" canonical contact injury recorded once",()=>{
      assert.equal(afterMatch.reduce((s,c)=>s+c.injuryCount,0),injuries+contact.length);
      for(const event of contact){const row=afterMatch.find(c=>c.playerId===event.playerId);assert.equal(row.injury.weeksOut,3);assert.equal(row.injuryHistory.at(-1).source,"post-match-contact");}
    });
    injuries+=contact.length;
    // Deliberately generous fixed team recovery isolates medical progression.
    const recovered=applyWeeklyRecovery(afterMatch,{trainingIntensity:0.5});
    const effects=resolveIndividualTrainingWeek({catalogue:medicalCatalogue,assignments:training.proposal.individual.proposals,
      playersById:Object.fromEntries(seasonRoster.map(p=>[p.id,p])),
      conditionsById:Object.fromEntries(recovered.map(c=>[c.playerId,c]))});
    const next=applyIndividualTrainingEffects(recovered,effects);
    rehabSessions+=effects.reports.filter(x=>x.applied&&x.trackId==="rehab").length;
    check(profile+" medical round "+round+" rehab effects and minutes persist",()=>{
      for(const row of next){assert.equal(row.minutesPlayed,minutes.get(row.playerId));assert.ok(row.load>=0&&row.load<=100);assert.ok(row.form>=-3&&row.form<=3);}
      for(const id of Object.keys(effects.rehabWeeks)){const row=next.find(c=>c.playerId===id);assert.equal(row.injury,null);assert.equal(row.returnWeeks,2);}
    });
    cs=next;
    const report={score:{for:0,against:0},leagueContext:{fixtureId,round}};
    const nextLeague=completeLeagueRound(league,report);
    check(profile+" medical round "+round+" one canonical league result",()=>{
      assert.ok(!seen.has(fixtureId));assert.notEqual(nextLeague,league);assert.equal(completeLeagueRound(nextLeague,report),nextLeague);
      assert.equal(createLeagueTable(nextLeague).find(x=>x.isManager).played,round);
    });
    league=nextLeague;seen.add(fixtureId);
  }
  check(profile+" medical season has three injury and rehabilitation cycles",()=>{assert.equal(injuries,3);assert.equal(rehabSessions,3);assert.equal(returnStages,6);assert.ok(medicalRotations>=3);});
  check(profile+" medical season completes all rounds and minutes",()=>{assert.equal(league.status,"completed");assert.equal(seen.size,30);assert.equal(cs.reduce((s,c)=>s+c.minutesPlayed,0),29700);assert.ok(cs.every(c=>!c.injury&&!c.returnWeeks));});
  console.log("Coach medical season",JSON.stringify({profile,rounds:seen.size,injuries,rehabSessions,medicalRotations,returnStages,minutes:cs.reduce((s,c)=>s+c.minutesPlayed,0)}));
}
console.log("Coach AI 30-round medical feedback: "+(n-medicalStart)+"/"+(n-medicalStart));
