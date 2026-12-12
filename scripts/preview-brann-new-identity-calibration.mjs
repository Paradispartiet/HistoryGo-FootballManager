// Read-only identity import sensitivity, no approved levels or canonical writes.
import fs from "node:fs";
import assert from "node:assert/strict";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
import {derivePlayerAttributes} from "../src/football-player-attributes-base.js";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const read=p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const stored=read("data/football_players.json").players;
const research=read("docs/research/brann-new-identity-calibration-2026-12-11.json").records;
const candidateIds=new Set(research.map(r=>r.id));
const imported=stored.filter(p=>candidateIds.has(p.id));
assert.ok(imported.length===0||imported.length===13,"partial identity import");
for(const p of imported){assert.equal(p.name,research.find(r=>r.id===p.id).name);assert.ok(p.clubAffiliations.some(a=>a.clubId==="brann"));}
const raw=stored.filter(p=>!candidateIds.has(p.id));
const storedSnapshot=JSON.stringify(stored);
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const roles=read("data/football_roles.json").roles;
const snapshot=JSON.stringify(raw);
const baseline=derivePlayerAttributeIndex(structuredClone(raw),{catalogue,roles});
const ids=new Set(raw.map(p=>p.id));
assert.equal(ids.size,raw.length);
assert.equal(research.length,13);
assert.equal(new Set(research.map(r=>r.id)).size,13);
const pool=players=>listClubPoolPlayers({clubId:"brann",players});
assert.equal(pool(raw).length,86);
const nationalities={12:"Norge",null:"Nederland",36:"Norge",4:"Ghana",15:"Norge",21:"Nederland",7:"Island",18:"Danmark",19:"Island",25:"Norge",10:"Island",22:"Island",30:"Nigeria"};
const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ø/g,"o").replace(/æ/g,"ae").replace(/ð/g,"d").replace(/[^a-z]/g,"");
for(const r of research){
 assert.ok(!ids.has(r.id),"existing identity "+r.id);
 assert.ok(!raw.some(p=>normalize(p.name)===normalize(r.name)),"duplicate name "+r.name);
 assert.equal(r.classHeight,null);
 assert.equal(r.publicationAllowed,false);
 const [lo,hi]=r.provisionalClassInterval;
 assert.ok(lo>=baseline.scaling.classBand.low&&hi<=baseline.scaling.classBand.high&&lo<=hi);
}
const scenarios=[];
for(const scenario of ["low","mid","high"]){
 const candidates=research.map(r=>{
  const [lo,hi]=r.provisionalClassInterval;
  const classHeight=scenario==="low"?lo:scenario==="high"?hi:Math.round((lo+hi)/2);
  const {supported,conditional}=r.positions;
  // Conditional-only positions are hypotheses, not a declared preferred flank.
  const naturalPositions=supported.length?[...supported]:[...conditional];
  const usablePositions=supported.length?[...conditional]:[];
  return {id:r.id,name:r.name,nationality:nationalities[r.number],era:"modern",eraSource:"belagt",classHeight,classSource:"utledet",naturalPositions,usablePositions,poorFits:[],strengths:[...r.candidateStrengths],preferredRoles:[],needs:[],likesTactics:[],dislikesTactics:[],archetypes:[],archetypeIds:[],warningWhenMisused:"Forskningsprofil; nivå og posisjon må godkjennes.",sourcePlaceIds:[],clubStatus:{},clubStatusSource:{},clubAffiliations:[{clubId:"brann",relation:r.rosterStatus==="reserve_development"?"academy":"played_for",status:"squad_profile",source:"belagt"}]};
 });
 const trial=[...structuredClone(raw),...candidates];
 assert.equal(new Set(trial.map(p=>p.id)).size,raw.length+13);
 assert.equal(pool(trial).length,99);
 assert.equal(pool(trial).filter(isSimulationReadyPlayer).length,99);
 const dynamic=derivePlayerAttributeIndex(trial,{catalogue,roles});
 let dynamicChanged=0,fixedChanged=0,changedValues=0;
 for(const p of trial.slice(0,raw.length)){
  const original=baseline.profiles[p.id];
  const fixed=derivePlayerAttributes(p,{catalogue,roles,scaling:baseline.scaling});
  if(JSON.stringify(original)!==JSON.stringify(fixed))fixedChanged++;
  const next=dynamic.profiles[p.id];
  if(JSON.stringify(original)!==JSON.stringify(next))dynamicChanged++;
  changedValues+=catalogue.attributes.filter(a=>original.values[a.id]!==next.values[a.id]).length;
 }
 assert.equal(fixedChanged,0,"fixed calibration must preserve all original profiles");
 const profiles=candidates.map(p=>{
  const profile=dynamic.profiles[p.id];
  assert.ok(catalogue.attributes.every(a=>Number.isFinite(profile.values[a.id])&&profile.values[a.id]>=1&&profile.values[a.id]<=20));
  return {id:p.id,trialClassHeight:p.classHeight,attributes:Object.keys(profile.values).length};
 });
 scenarios.push({scenario,profiles,baselineScale:baseline.scaling,dynamicScale:dynamic.scaling,existingProfilesChanged:dynamicChanged,existingAttributeValuesChanged:changedValues,fixedCalibrationChanges:fixedChanged,pool:99,publicationAllowed:false});
}
// Isolate each conditional role rather than treating all hypotheses as natural.
const roleSensitivity=[];
for(const r of research){
 const {supported,conditional}=r.positions;
 assert.equal(new Set([...supported,...conditional]).size,supported.length+conditional.length,"duplicate role "+r.id);
 assert.ok(supported.length+conditional.length>0,"missing role hypothesis "+r.id);
 assert.equal(r.approvedNumericRatings,0);
 const [lo,hi]=r.provisionalClassInterval;
 const classHeight=Math.round((lo+hi)/2);
 const variants=[...(supported.length?[{label:"supported_only",naturalPositions:[...supported],usablePositions:[]}]:[]),
 ...conditional.map(position=>({label:"conditional_"+position,naturalPositions:supported.length?[...supported]:[position],usablePositions:supported.length?[position]:[]}))];
 const profiles=variants.map(({label,naturalPositions,usablePositions})=>{
  const player={id:r.id,name:r.name,era:"modern",classHeight,naturalPositions,usablePositions,strengths:[...r.candidateStrengths],preferredRoles:[],archetypes:[],archetypeIds:[],poorFits:[]};
  const result=derivePlayerAttributes(player,{catalogue,roles,scaling:baseline.scaling});
  assert.ok(catalogue.attributes.every(a=>Number.isFinite(result.values[a.id])&&result.values[a.id]>=1&&result.values[a.id]<=20));
  return {label,naturalPositions,usablePositions,values:result.values};
 });
 const reference=profiles[0];
 roleSensitivity.push({id:r.id,variants:profiles.map(p=>({label:p.label,naturalPositions:p.naturalPositions,usablePositions:p.usablePositions,attributes:Object.keys(p.values).length,changedValuesFromFirst:catalogue.attributes.filter(a=>p.values[a.id]!==reference.values[a.id]).length})),publicationAllowed:false});
}
// Test every position in isolation, then measure the effect of each proposed
// individual strength against an otherwise identical position-only profile.
// All values remain synthetic sensitivity results, never approved claims.
const isolatedPositionSensitivity=[];
const individualStrengthSensitivity=[];
for(const r of research){
 const [lo,hi]=r.provisionalClassInterval;
 const classHeight=Math.round((lo+hi)/2);
 const {supported,conditional}=r.positions;
 const positions=[...supported,...conditional];
 const derive=(position,strengths)=>derivePlayerAttributes({
  id:r.id,name:r.name,era:"modern",classHeight,naturalPositions:[position],
  usablePositions:[],strengths,preferredRoles:[],archetypes:[],archetypeIds:[],poorFits:[]
 },{catalogue,roles,scaling:baseline.scaling});
 const validate=p=>assert.ok(catalogue.attributes.every(a=>Number.isFinite(p.values[a.id])&&p.values[a.id]>=1&&p.values[a.id]<=20));
 const baselineByPosition=new Map(positions.map(position=>{
  const p=derive(position,[]);validate(p);return [position,p];
 }));
 const reference=baselineByPosition.get(positions[0]);
 const differences=(a,b)=>catalogue.attributes.filter(x=>a.values[x.id]!==b.values[x.id]).map(x=>({attribute:x.id,before:a.values[x.id],after:b.values[x.id]}));
 isolatedPositionSensitivity.push({id:r.id,variants:positions.map(position=>({
  position,evidence:supported.includes(position)?"supported":"conditional",attributes:catalogue.attributes.length,
  changedValuesFromFirst:differences(reference,baselineByPosition.get(position)).length
 })),publicationAllowed:false});
 const strengths=[...new Set(r.candidateStrengths)];
 assert.equal(strengths.length,r.candidateStrengths.length,"duplicate strength "+r.id);
 for(const strength of strengths){
  const target=catalogue.byId.has(strength)?strength:catalogue.aliases[strength];
  assert.ok(target&&catalogue.byId.has(target),"unknown candidate strength "+strength+" "+r.id);
  const trials=positions.map(position=>{
   const base=baselineByPosition.get(position),withStrength=derive(position,[strength]);validate(withStrength);
   const changed=differences(base,withStrength);
   return {position,evidence:supported.includes(position)?"supported":"conditional",targetBefore:base.values[target],targetAfter:withStrength.values[target],changedValues:changed.length,changes:changed};
  });
  individualStrengthSensitivity.push({id:r.id,strength,target,trials,publicationAllowed:false});
 }
}
// Require preservation for the exact imported trial corpus, not just for fixed scaling.
assert.ok(scenarios.every(s=>s.existingProfilesChanged===0&&s.existingAttributeValuesChanged===0),
 "dynamic calibration changes existing player profiles; import must be reviewed");
assert.equal(JSON.stringify(raw),snapshot);
assert.equal(JSON.stringify(stored),storedSnapshot);
assert.equal(JSON.stringify(read("data/football_players.json").players),storedSnapshot);
console.log(JSON.stringify({researchOnly:true,canonicalWrites:0,approvedNumericRatings:0,scenarios,roleSensitivity,roleVariantCount:roleSensitivity.reduce((sum,r)=>sum+r.variants.length,0),isolatedPositionSensitivity,isolatedPositionCount:isolatedPositionSensitivity.reduce((sum,r)=>sum+r.variants.length,0),individualStrengthSensitivity,strengthHypothesisCount:individualStrengthSensitivity.length,strengthPositionTrialCount:individualStrengthSensitivity.reduce((sum,r)=>sum+r.trials.length,0)},null,2));
