// Read-only five-club integration audit derived from the passed #821 snapshot. No canonical writes.
// Usage: node scripts/audit-combined-club-register.mjs clubId=commit [clubId=commit ...]
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,realpathSync} from "node:fs";
import {dirname,resolve,relative,isAbsolute} from "node:path";
import {buildReceipt} from "./five-club-import-receipt.mjs";
import {isDeepStrictEqual as eq} from "node:util";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
import {derivePlayerAttributes} from "../src/football-player-attributes-base.js";
import {previewVikingIdentityMatchImpact} from "./preview-viking-new-identity-match-impact.mjs";
const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:64*1024*1024}).trim();
const read=(ref,path)=>JSON.parse(git("show",ref+":"+path));
const path="data/football_players.json", clubsPath="data/football_clubs.json";
const head=git("rev-parse","HEAD");
const original=read(head,path), originalClubs=read(head,clubsPath);
const map=rows=>{const out=new Map(); for(const row of rows){assert.ok(row.id);assert.ok(!out.has(row.id),"duplicate ID "+row.id);out.set(row.id,row);}return out;};
const baseline=map(original.players), result=map(structuredClone(original.players));
const norm=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ø/g,"o").replace(/æ/g,"ae").replace(/ð/g,"d").replace(/[^a-z0-9]/g,"");
const names=new Map();
for(const p of original.players){const n=norm(p.name);if(!names.has(n))names.set(n,new Set());names.get(n).add(p.id);}
const touched=new Set(), added=new Set(), summaries=[];
function mergeValue(base,current,incoming,label){
 if(eq(incoming,base)||eq(incoming,current))return current;
 if(eq(current,base))return structuredClone(incoming);
 if(base&&current&&incoming&&[base,current,incoming].every(v=>typeof v==="object"&&!Array.isArray(v))){
  const out={};for(const key of new Set([...Object.keys(base),...Object.keys(current),...Object.keys(incoming)])){
   const value=mergeValue(base[key],current[key],incoming[key],label+"."+key);if(value!==undefined)out[key]=value;
  }return out;
 }
 throw Error("Conflicting concurrent change: "+label);
}
function mergeAffiliations(base=[],current=[],incoming=[],label){
 const index=a=>{const m=new Map(a.map(v=>[v.clubId,v]));assert.equal(m.size,a.length,label+" duplicate affiliation");return m;};
 const b=index(base),c=index(current),i=index(incoming),out=[];
 for(const key of b.keys())assert.ok(i.has(key),label+" removes historical affiliation "+key);
 for(const key of new Set([...c.keys(),...i.keys(),...b.keys()])){
  const value=mergeValue(b.get(key),c.get(key),i.get(key),label+"."+key);
  if(value!==undefined)out.push(value);
 }
 return out.sort((a,b)=>a.clubId<b.clubId?-1:a.clubId>b.clubId?1:0);
}
// Independent guard checks: disjoint edits combine, same-field divergence fails.
assert.deepEqual(mergeValue({a:1,b:1},{a:2,b:1},{a:1,b:3},"fixture"),{a:2,b:3});
assert.throws(()=>mergeValue(1,2,3,"fixture"),/Conflicting/);
assert.equal(mergeAffiliations([],[{clubId:"a"}],[{clubId:"b"}],"fixture").length,2);
assert.throws(()=>mergeAffiliations([{clubId:"a"}],[{clubId:"a"}],[],"fixture"),/removes/);
const expected={};
const args=process.argv.slice(2);
const vifArg=args.find(a=>a.startsWith("valerenga-preview="));
for(const arg of args.filter(a=>a!==vifArg)){
 const [clubId,ref]=arg.split("=");assert.ok(clubId&&/^[a-f0-9]{40}$/.test(ref));
 assert.ok(!expected[clubId],"duplicate club input");
 const baseRef=git("merge-base",head,ref);
 const old=map(read(baseRef,path).players), incoming=map(read(ref,path).players);
 let newCount=0,changed=0;
 for(const id of old.keys())assert.ok(incoming.has(id),"branch deletes identity "+id);
 for(const [id,p] of incoming){
  const before=old.get(id);
  if(!before){
   if(result.has(id)){assert.deepEqual(result.get(id),p,"same new identity has conflicting records "+id);continue;}
   const n=norm(p.name);assert.ok(n&&!names.has(n),"new name collision "+p.name);
   names.set(n,new Set([id]));result.set(id,structuredClone(p));added.add(id);newCount++;continue;
  }
  if(eq(before,p))continue;
  assert.ok(result.has(id),"base identity missing "+id);
  const cur=result.get(id),out={};
  for(const key of new Set([...Object.keys(before),...Object.keys(cur),...Object.keys(p)])){
   const value=key==="clubAffiliations"?mergeAffiliations(before[key],cur[key],p[key],id+"."+key):mergeValue(before[key],cur[key],p[key],id+"."+key);
   if(value!==undefined)out[key]=value;
  }
  if(!eq(cur,out)){result.set(id,out);touched.add(id);changed++;}
 }
 const c=read(ref,clubsPath).clubs.find(c=>c.id===clubId);assert.ok(c);
 expected[clubId]=[c.playerPoolSize,c.playablePlayerPoolSize];
 summaries.push({clubId,ref,baseRef,newCount,changed,expected:expected[clubId]});
}
assert.ok(summaries.length>=2,"supply at least two club snapshots");
const threeClubPlayers=structuredClone([...result.values()]);
let vifReport=null;
if(vifArg){
 const ref=vifArg.split("=")[1];assert.match(ref,/^[a-f0-9]{40}$/);
 const load=name=>read(ref,"docs/research/"+name+"-2026-12-12.json");
 const review=load("valerenga-new-identity-evidence"), calibration=load("valerenga-class-calibration"), aff=load("valerenga-existing-affiliation-evidence"), roster=load("valerenga-roster-review");
 const levels=new Map(calibration.calibration.map(c=>[c.id,c]));
 assert.equal(review.records.length,17);assert.equal(aff.records.length,7);
 for(const rec of aff.records){
  const p=result.get(rec.playerId);assert.ok(p,rec.playerId);
  const existing=p.clubAffiliations.find(a=>a.clubId==="valerenga");
  assert.ok(!existing||eq(existing,rec.affiliation),"conflicting VIF affiliation");
  if(!existing){p.clubAffiliations.push(rec.affiliation);p.clubAffiliations.sort((a,b)=>a.clubId<b.clubId?-1:a.clubId>b.clubId?1:0);touched.add(p.id);}
 }
 for(const c of review.records){
  assert.equal(c.publicationAllowed,false);assert.equal(c.classHeight,null);
  const q=levels.get(c.id);assert.ok(q&&q.approval==="research_only");
  const entry=roster.records.find(p=>p.name===c.name);assert.ok(entry);
  assert.ok(!result.has(c.id)&&![c.name,...entry.aliases].some(n=>names.has(norm(n))),"VIF identity collision "+c.id);
  const p={id:c.id,name:c.name,nationality:c.nationality,era:"modern",eraSource:"belagt",classHeight:q.proposal,classSource:"utledet",naturalPositions:c.positionStatus==="source_supported_candidate"?c.naturalPositions:[],usablePositions:c.id==="petter_dahle_strand"?["RB"]:[],poorFits:[],strengths:c.strengthCandidates,archetypeIds:[],archetypes:[],needs:[],preferredRoles:[],likesTactics:[],dislikesTactics:[],sourcePlaceIds:[],clubStatus:{},clubStatusSource:{},clubAffiliations:[{clubId:"valerenga",relation:c.affiliationStatus==="played_for"?"played_for":c.affiliationStatus==="academy_first_team_squad"?"academy":c.affiliationStatus==="loaned_to"?"loaned_to":"contracted_to",status:"squad_profile",source:"belagt"}]};
  result.set(p.id,p);added.add(p.id);for(const n of [p.name,...entry.aliases])names.set(norm(n),new Set([p.id]));
 }
 expected.valerenga=[150,147];
 vifReport={ref,mode:"strict research fixtures",newIdentities:17,affiliationEvidence:7,provisionalPositionsExcluded:2,publicationAllowed:false};
}
const fourClubPlayers=structuredClone([...result.values()]);
assert.ok(vifReport,"Vålerenga preview required");
const vikingReview=JSON.parse(readFileSync("docs/research/viking-existing-affiliation-evidence-2026-12-12.json","utf8"));
assert.equal(vikingReview.schema,"viking-existing-affiliation-evidence-v1");
assert.equal(vikingReview.publicationAllowed,false);
const vikingBefore=listClubPoolPlayers({clubId:"viking",players:fourClubPlayers});
const seenViking=new Set();
for(const rec of vikingReview.records){
 assert.ok(!seenViking.has(rec.playerId),"duplicate Viking candidate");
 seenViking.add(rec.playerId);
 assert.equal(rec.approval,"research_only");assert.equal(rec.publicationAllowed,false);
 assert.ok(rec.evidence&&rec.source.startsWith("https://www.vikingfotball.no/"));
 assert.deepEqual(rec.affiliation,{clubId:"viking",relation:"played_for",status:"squad_profile",source:"belagt"});
 const p=result.get(rec.playerId);
 assert.ok(p&&p.name===rec.name,"Viking identity mismatch "+rec.playerId);
 assert.ok(!p.clubAffiliations.some(a=>a.clubId==="viking"),"Viking already affiliated "+rec.playerId);
 p.clubAffiliations.push(structuredClone(rec.affiliation));
 p.clubAffiliations.sort((a,b)=>a.clubId<b.clubId?-1:a.clubId>b.clubId?1:0);
 touched.add(p.id);
}
const players=[...result.values()];
// New identity candidates remain in a separate research register; no
// simulation-ready player is created until class calibration is reviewed.
const identityReview=JSON.parse(readFileSync("docs/research/viking-new-identity-evidence-2026-12-12.json","utf8"));
assert.equal(identityReview.schema,"viking-new-identity-evidence-v1");
assert.equal(identityReview.publicationAllowed,false);
const knownNames=new Set(players.flatMap(p=>[norm(p.name),norm(p.id)]));
const candidateNames=new Set(),candidateIds=new Set();
const allowedPositions=new Set(["GK","CB","LB","RB","DM","CM","AM","LW","RW","ST"]);
const attrs=new Set(JSON.parse(readFileSync("data/football_attributes.json","utf8")).attributes.map(a=>a.id));
for(const r of identityReview.records){
 assert.ok(!result.has(r.id)&&!candidateIds.has(r.id),"duplicate candidate identity "+r.id);
 candidateIds.add(r.id);
 const aliases=new Set([r.name,r.id,...r.aliases].map(norm));
 for(const n of aliases){
  assert.ok(n&&!knownNames.has(n)&&!candidateNames.has(n),"candidate alias collision "+r.name);
  candidateNames.add(n);
 }
 assert.equal(r.classHeight,null);assert.equal(r.publicationAllowed,false);
 assert.equal(r.approval,"research_only");
 assert.ok(r.clubEvidence&&r.claim&&r.source.startsWith("https://www.vikingfotball.no/"));
 assert.ok(r.supportingSources.every(s=>s.startsWith("https://www.vikingfotball.no/")));
 assert.ok([...r.naturalPositions,...r.usablePositions].every(p=>allowedPositions.has(p)));
 assert.ok(r.strengthCandidates.every(a=>attrs.has(a)));
 assert.equal(r.positionStatus,r.naturalPositions.length?"source_supported_candidate":"broad_position_only");
}
const vikingIdentityReport={candidates:identityReview.records.length,
 positionsSupported:identityReview.records.filter(r=>r.naturalPositions.length).length,
 broadPositions:identityReview.records.filter(r=>!r.naturalPositions.length).length,
 strengthCandidates:identityReview.records.filter(r=>r.strengthCandidates.length).length,
 traitTokens:identityReview.records.reduce((n,r)=>n+r.strengthCandidates.length,0),
 classCalibrated:0,materialized:0,publicationAllowed:false};
const vikingAfter=listClubPoolPlayers({clubId:"viking",players});
const expectedVikingPlayable=vikingBefore.filter(isSimulationReadyPlayer).length+
 vikingReview.records.filter(r=>isSimulationReadyPlayer(result.get(r.playerId))).length;
expected.viking=[vikingBefore.length+seenViking.size,expectedVikingPlayable];
assert.equal(vikingAfter.length,expected.viking[0]);
assert.equal(players.length,fourClubPlayers.length,"affiliation preview must not create identities");
let vikingUnchanged=0;
for(const prior of fourClubPlayers){
 const next=result.get(prior.id);
 assert.ok(next);
 if(seenViking.has(prior.id)){
  assert.deepEqual({...next,clubAffiliations:next.clubAffiliations.filter(a=>a.clubId!=="viking")},prior,"non-affiliation change");
 }else assert.deepEqual(next,prior);
 vikingUnchanged++;
}
const vikingReport={before:vikingBefore.length,after:vikingAfter.length,
 addedAffiliations:seenViking.size,newIdentities:0,
 existingProfilesChecked:vikingUnchanged,publicationAllowed:false};

for(const [id,p] of baseline){
 const next=result.get(id);assert.ok(next,"missing old player "+id);
 for(const a of p.clubAffiliations??[])assert.ok(next.clubAffiliations?.some(x=>x.clubId===a.clubId),"lost affiliation "+id+" "+a.clubId);
 if(!touched.has(id))assert.deepEqual(next,p);
}
const counts=originalClubs.clubs.map(c=>{
 const pool=listClubPoolPlayers({clubId:c.id,players});
 const before=listClubPoolPlayers({clubId:c.id,players:original.players});
 const actual=[pool.length,pool.filter(isSimulationReadyPlayer).length];
 if(expected[c.id])assert.deepEqual(actual,expected[c.id],c.id+" integrated pool mismatch");
 return {clubId:c.id,registered:actual[0],playable:actual[1],delta:actual[0]-before.length};
});
const catalogue=normalizeAttributeCatalogue(JSON.parse(readFileSync("data/football_attributes.json","utf8")));
const roles=JSON.parse(readFileSync("data/football_roles.json","utf8")).roles;
const originalIndex=derivePlayerAttributeIndex(structuredClone(original.players),{catalogue,roles});
const combinedIndex=derivePlayerAttributeIndex(structuredClone(players),{catalogue,roles});
const fourClubIndex=derivePlayerAttributeIndex(structuredClone(fourClubPlayers),{catalogue,roles});
for(const p of fourClubPlayers)assert.deepEqual(combinedIndex.profiles[p.id],fourClubIndex.profiles[p.id],"Viking affiliation caused attribute drift "+p.id);
vikingReport.attributeProfilesChecked=fourClubPlayers.length;
vikingReport.changedAttributeProfiles=0;
if(vifReport){
 const three=derivePlayerAttributeIndex(structuredClone(threeClubPlayers),{catalogue,roles});
 let changed=0,changedValues=0,changedProvenance=0;
 for(const p of threeClubPlayers){
  const a=three.profiles[p.id],b=fourClubIndex.profiles[p.id];assert.ok(a&&b);
  let drift=false;
  for(const k of Object.keys(a.values)){if(a.values[k]!==b.values[k]){drift=true;changedValues++;}if(a.provenance[k]!==b.provenance[k])changedProvenance++;}
  if(drift)changed++;
 }
 Object.assign(vifReport,{existingThreeClubProfilesChecked:threeClubPlayers.length,changedPlayers:changed,changedValues,changedProvenance});
 assert.equal(changed,0,"VIF changes three-club values");assert.equal(changedProvenance,0,"VIF changes provenance");
 for(const c of players.filter(p=>!threeClubPlayers.some(q=>q.id===p.id)))assert.ok(Object.values(combinedIndex.profiles[c.id].values).every(v=>Number.isInteger(v)&&v>=1&&v<=20));
}
let checked=0;
for(const id of baseline.keys())if(!touched.has(id)){assert.deepEqual(combinedIndex.profiles[id],originalIndex.profiles[id],"unrelated profile drift "+id);checked++;}
// Keep the previously verified affiliation-only result separate. New identity
// materialization is a separate, entirely in-memory class-sensitivity scenario.
const cal=JSON.parse(readFileSync("docs/research/viking-class-calibration-2026-12-12.json","utf8"));
assert.equal(cal.schema,"viking-class-calibration-v1");
assert.equal(cal.publicationAllowed,false);
const levelMap=new Map(cal.records.map(r=>[r.id,r]));
assert.equal(levelMap.size,cal.records.length);
assert.equal(levelMap.size,identityReview.records.length);
const priorIds=new Set(players.map(p=>p.id));
const make=(r,level)=>({id:r.id,name:r.name,nationality:r.nationality,era:"modern",eraSource:"utledet",
 classHeight:level,classSource:"utledet",naturalPositions:[...r.naturalPositions],usablePositions:[...r.usablePositions],
 poorFits:[],strengths:[...r.strengthCandidates],archetypeIds:[],archetypes:[],needs:[],preferredRoles:[],
 likesTactics:[],dislikesTactics:[],sourcePlaceIds:[],clubStatus:{},clubStatusSource:{},
 clubAffiliations:[{clubId:"viking",relation:"played_for",status:"squad_profile",source:"belagt"}]});
const sensitivity=[];
const newPlayers=[];
for(const r of identityReview.records){
 const c=levelMap.get(r.id);assert.ok(c&&c.approval==="research_only"&&c.publicationAllowed===false);
 assert.equal(c.classSource,"utledet");
 const [low,high]=c.range;
 assert.ok([low,c.proposal,high].every(x=>Number.isInteger(x)&&x>=75&&x<=99));
 assert.ok(low<=c.proposal&&c.proposal<=high&&c.reason&&c.referenceProfiles.length);
 for(const a of c.referenceProfiles){
  const p=result.get(a.id);assert.ok(p,"missing class reference "+a.id);
  assert.equal(p.classHeight,a.classHeight,"stale class reference "+a.id);
 }
 assert.ok(!priorIds.has(r.id));
 if(r.positionEvidence)assert.ok(r.positionEvidence.length&&r.positionEvidence.every(s=>s.startsWith("https://")));
 const p=make(r,c.proposal);newPlayers.push(p);
 const variants=[low,c.proposal,high].map(level=>{
  const a=derivePlayerAttributes(make(r,level),{catalogue,roles,scaling:combinedIndex.scaling});
  const values=Object.values(a.values);
  assert.ok(values.length&&values.every(v=>Number.isInteger(v)&&v>=1&&v<=20));
  return {level,values:a.values};
 });
 const changed=Object.keys(variants[0].values).filter(k=>variants[0].values[k]!==variants[2].values[k]);
 sensitivity.push({id:r.id,range:c.range,proposal:c.proposal,playable:isSimulationReadyPlayer(p),
  comparedAttributes:Object.keys(variants[0].values).length,changedAttributes:changed.length});
}
const expanded=[...players,...newPlayers];
assert.equal(new Set(expanded.map(p=>p.id)).size,expanded.length);
const expandedIndex=derivePlayerAttributeIndex(structuredClone(expanded),{catalogue,roles});
let driftProfiles=0,driftValues=0,driftProvenance=0;
for(const p of players){
 const a=combinedIndex.profiles[p.id],b=expandedIndex.profiles[p.id];assert.ok(a&&b);
 if(!eq(a,b))driftProfiles++;
 for(const k of Object.keys(a.values)){
  if(a.values[k]!==b.values[k])driftValues++;
  if(a.provenance[k]!==b.provenance[k])driftProvenance++;
 }
}
for(const p of newPlayers){
 const values=Object.values(expandedIndex.profiles[p.id].values);
 assert.ok(values.length&&values.every(v=>Number.isInteger(v)&&v>=1&&v<=20));
}
const expandedPool=listClubPoolPlayers({clubId:"viking",players:expanded});
assert.equal(expandedPool.length,vikingAfter.length+newPlayers.length);
assert.equal(expandedPool.filter(isSimulationReadyPlayer).length,expectedVikingPlayable+newPlayers.filter(isSimulationReadyPlayer).length);
const vikingClassPreview={mode:"research_only",totalIdentities:expanded.length,registered:expandedPool.length,
 playable:expandedPool.filter(isSimulationReadyPlayer).length,materializedInMemory:newPlayers.length,
 classScenarios:sensitivity.length*3,existingProfilesChecked:players.length,driftProfiles,driftValues,driftProvenance,
 preservationPassed:driftProfiles===0,publicationAllowed:false,sensitivity};
console.log("VIKING_CLASS_PREVIEW",JSON.stringify(vikingClassPreview));
assert.equal(driftProfiles,0,"Viking expansion must preserve all existing profiles");
assert.equal(driftValues,0);assert.equal(driftProvenance,0);
const vikingMatchPreview=previewVikingIdentityMatchImpact({players,newPlayers,levelMap,catalogue,roles,index:combinedIndex});
console.log("VIKING_IDENTITY_MATCH_PREVIEW",JSON.stringify(vikingMatchPreview));
// Final combined Viking research scenario: compose the verified identity
// expansion, proposed individual traits and the separately tested Aase role.
// Never change ratings, affiliations or positions on unrelated identities.
const traitReview=JSON.parse(readFileSync("docs/research/viking-player-trait-evidence-2026-12-12.json","utf8"));
const positionReview=JSON.parse(readFileSync("docs/research/viking-position-verification-2026-12-12.json","utf8"));
const finalPlayers=structuredClone(expanded),finalById=new Map(finalPlayers.map(p=>[p.id,p]));
const targeted=new Set();
for(const r of traitReview.records){
 const p=finalById.get(r.playerId);
 assert.ok(p&&p.name===r.name&&p.strengths.length===0);
 assert.equal(r.publicationAllowed,false);assert.equal(r.approval,"research_only");
 assert.ok(r.strengthCandidates.length&&r.strengthCandidates.every(x=>attrs.has(x)));
 assert.ok(p.clubAffiliations.some(a=>a.clubId==="viking"));
 assert.ok(!targeted.has(p.id));targeted.add(p.id);
 p.strengths=[...r.strengthCandidates];
}
const roleChanges=[];
for(const r of positionReview.records){
 if(r.status!=="explicit_position_preview")continue;
 const p=finalById.get(r.playerId);assert.ok(p);
 assert.equal(r.publicationAllowed,false);assert.deepEqual(p.naturalPositions,r.currentPositions);
 assert.ok(r.previewPositions.length&&r.previewPositions.every(x=>allowedPositions.has(x)));
 assert.ok(r.sources.length&&r.sources.every(s=>s.startsWith("https://")));
 p.naturalPositions=[...r.previewPositions];
 p.usablePositions=p.usablePositions.filter(x=>!r.previewPositions.includes(x));
 targeted.add(p.id);roleChanges.push(p.id);
}
const finalIndex=derivePlayerAttributeIndex(structuredClone(finalPlayers),{catalogue,roles});
let unchanged=0,changedTargetProfiles=0,changedTargetValues=0;
for(const p of expanded){
 const next=finalById.get(p.id),a=expandedIndex.profiles[p.id],b=finalIndex.profiles[p.id];
 assert.ok(next&&a&&b);
 if(!targeted.has(p.id)){
  assert.deepEqual(next,p,"unrelated record changed "+p.id);
  assert.deepEqual(a,b,"unrelated profile changed "+p.id);unchanged++;
 }else{
  assert.deepEqual({...next,strengths:p.strengths,naturalPositions:p.naturalPositions,usablePositions:p.usablePositions},p,"non-research field changed "+p.id);
  if(!eq(a,b))changedTargetProfiles++;
  for(const k of Object.keys(a.values)){
   assert.ok(Number.isInteger(b.values[k])&&b.values[k]>=1&&b.values[k]<=20);
   if(a.values[k]!==b.values[k])changedTargetValues++;
  }
 }
}
assert.equal(finalPlayers.length,expanded.length);
const finalClubs=originalClubs.clubs.filter(c=>expected[c.id]).map(c=>{
 const pool=listClubPoolPlayers({clubId:c.id,players:finalPlayers});
 const before=listClubPoolPlayers({clubId:c.id,players:expanded});
 assert.equal(pool.length,before.length,"unexpected affiliation change "+c.id);
 return {clubId:c.id,registered:pool.length,playable:pool.filter(isSimulationReadyPlayer).length};
});
const finalViking=finalClubs.find(c=>c.clubId==="viking");
assert.ok(finalViking);
assert.equal(finalViking.registered,expandedPool.length);
assert.equal(finalViking.playable,expandedPool.filter(isSimulationReadyPlayer).length);
const finalReview={mode:"research_only",totalIdentities:finalPlayers.length,clubs:finalClubs,
 targetedProfiles:targeted.size,unchangedProfiles:unchanged,changedTargetProfiles,changedTargetValues,
 traitProposals:traitReview.records.length,positionChanges:roleChanges,
 allNewCandidatesPlayable:newPlayers.every(isSimulationReadyPlayer),
 canonicalWrite:false,publicationAllowed:false};
console.log("VIKING_COMBINED_RESEARCH_PREVIEW",JSON.stringify(finalReview));
// Optional research artifact, exclusively outside checkout. Never materialize
// these unapproved records into the canonical data files.
if(process.env.FIVE_CLUB_RECEIPT_OUTPUT){
 const output=resolve(process.env.FIVE_CLUB_RECEIPT_OUTPUT);
 const root=realpathSync(git("rev-parse","--show-toplevel"));
 const dest=resolve(realpathSync(dirname(output)),output.split("/").at(-1));
 const rel=relative(root,dest);
 assert.ok(rel.startsWith(".."+"/")||isAbsolute(rel),"receipt cannot be written inside checkout");
 const recounted=originalClubs.clubs.map(c=>{
  const old=listClubPoolPlayers({clubId:c.id,players:original.players});
  const next=listClubPoolPlayers({clubId:c.id,players:finalPlayers});
  const oldPlayable=old.filter(isSimulationReadyPlayer).length,nextPlayable=next.filter(isSimulationReadyPlayer).length;
  assert.equal(c.playerPoolSize,old.length,"stale original pool count "+c.id);
  assert.equal(c.playablePlayerPoolSize,oldPlayable,"stale original playable count "+c.id);
  return {...c,playerPoolSize:next.length,playablePlayerPoolSize:nextPlayable};
 });
 const receipt=buildReceipt({baseRevision:head,originalPlayers:original.players,finalPlayers,
  originalClubs:originalClubs.clubs,finalClubs:recounted,inputs:{snapshots:summaries,vif:vifReport.ref,
  researchFiles:["viking-existing-affiliation-evidence","viking-new-identity-evidence","viking-class-calibration","viking-player-trait-evidence","viking-position-verification"]}});
 writeFileSync(dest,JSON.stringify(receipt,null,2)+"\n",{flag:"wx"});
 console.log("FIVE_CLUB_IMPORT_RECEIPT",JSON.stringify({baseRevision:head,receiptHash:receipt.receiptHash,
  playerChanges:receipt.players.changes.length,newIdentities:receipt.players.targetCount-receipt.players.baseCount,
  changedClubs:receipt.clubs.changes.map(c=>c.id),baseCount:receipt.players.baseCount,targetCount:receipt.players.targetCount,
  roundTripVerified:receipt.roundTripVerified,publicationAllowed:false}));
}
assert.equal(git("status","--porcelain"),"","audit must not modify checkout");
console.log(JSON.stringify({mode:"read-only",base:head,baseline:baseline.size,total:players.length,newIdentities:added.size,updatedExisting:touched.size,unchangedProfilesChecked:checked,inputs:summaries,vifReport,vikingReport,vikingIdentityReport,clubs:counts.filter(c=>expected[c.clubId]||c.delta!==0||c.clubId==="valerenga"),provisional:true},null,2));
