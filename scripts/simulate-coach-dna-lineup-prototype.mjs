import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {calculateTeamFit} from "../src/football-team-fit-engine.js";
import {buildManagerEvidence} from "../src/football-manager-evidence.js";
import {createCondition,applyMatchForm} from "../src/football-player-condition.js";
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
