// Read-only historical selection audit. No quota, no writes, no save migration.
import fs from "node:fs";
import assert from "node:assert/strict";
import { listClubPoolPlayers, isSimulationReadyPlayer, resolveClubSquadAccess } from "../src/football-club-squad.js";
const read = path => JSON.parse(fs.readFileSync(new URL("../" + path, import.meta.url), "utf8"));
const review = read("docs/research/bodo-glimt-historical-selection-v1.json");
const players = read("data/football_players.json").players;
const club = read("data/football_clubs.json").clubs.find(c => c.id === review.clubId);
const pool = listClubPoolPlayers({clubId: review.clubId, players});
const before = JSON.stringify(players);
const byId = new Map(pool.map(p => [p.id, p]));
assert.equal(byId.size, pool.length);
assert.equal(new Set(review.players.map(p => p.playerId)).size, review.players.length);
assert.equal(review.players.length, pool.length, "New or removed affiliation requires review");
const decisions = ["qualifies_in_review", "needs_review", "defer"];
for (const r of review.players) {
  assert.equal(byId.get(r.playerId)?.name, r.name);
  assert.ok(decisions.includes(r.decision));
  assert.ok(typeof r.reason === "string" && r.reason.length > 20);
  if (r.decision === "qualifies_in_review") {
    assert.ok(review.policy.eligible.includes(r.category));
    assert.ok(r.period && r.sources?.length && r.sources.every(s => /^https:\/\//.test(s)));
  }
}
const ids = new Set(review.players.filter(r => r.decision === "qualifies_in_review").map(r => r.playerId));
const selected = pool.filter(p => ids.has(p.id));
const base = resolveClubSquadAccess({club, players:selected, unlockedPlaceIds:[]});
const visited = resolveClubSquadAccess({club, players:selected, unlockedPlaceIds:[club.homePlaceId]});
assert.ok(base.baseSquad.every(id => ids.has(id)));
assert.ok(visited.clubPoolIds.every(id => ids.has(id)));
assert.equal(visited.clubPoolIds.length, selected.filter(isSimulationReadyPlayer).length);
assert.equal(JSON.stringify(players), before);
console.log(JSON.stringify({club:club.id, archive:pool.length, decisions:Object.fromEntries(decisions.map(d => [d,review.players.filter(p=>p.decision===d).length])), playableCandidates:selected.filter(isSimulationReadyPlayer).length, baseMode:base.mode, baseSquad:base.baseSquad, visitedMode:visited.mode, visitedPool:visited.clubPoolIds.length, canonicalDataUnchanged:true, note:"Preview only; no production or save migration."}, null, 2));

// Apply proposed roles only to disposable copies. No changes to catalogue or saves.
const roleReviews = review.players.filter(r => r.positionReview);
const proposals = new Map(roleReviews.map(r => [r.playerId,r.positionReview]));
const slotsByFormation = {
  "4-3-3":["GK","LB","CB","CB","RB","CM","CM","DM","LW","ST","RW"],
  "4-4-2":["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"],
  "4-2-3-1":["GK","LB","CB","CB","RB","DM","CM","LW","AM","RW","ST"],
  "3-5-2":["GK","CB","CB","CB","LB","RB","DM","CM","AM","ST","ST"],
  season:["GK","GK","LB","LB","CB","CB","CB","CB","RB","RB","CM","CM","CM","CM","LW","LW","ST","ST","RW","RW"]
};
for(const r of roleReviews){
  const p=r.positionReview;
  assert.equal(p.status,"preview_only");
  assert.ok(p.reason.length>20 && p.sources.length && p.sources.every(s=>s.startsWith("https://")));
  assert.ok(p.naturalPositions.length && [...p.naturalPositions,...p.usablePositions].every(pos=>Object.values(slotsByFormation).flat().includes(pos)));
}
const corrected = selected.map(p => {
  const r=proposals.get(p.id);
  return r ? {...p,naturalPositions:[...r.naturalPositions],usablePositions:[...r.usablePositions]} : p;
});
function match(players, slots) {
  const owners=Array(slots.length).fill(null);
  function assign(p,seen) {
    const pos=new Set([...p.naturalPositions,...p.usablePositions]);
    for(let i=0;i<slots.length;i++){
      if(seen.has(i)||!pos.has(slots[i]))continue;
      seen.add(i);
      if(!owners[i]||assign(owners[i],seen)){owners[i]=p;return true;}
    }
    return false;
  }
  for(const p of players)assign(p,new Set());
  return {filled:owners.filter(Boolean).length,total:slots.length,missing:slots.filter((_,i)=>!owners[i])};
}
const formationCoverage=Object.fromEntries(Object.entries(slotsByFormation).map(([id,slots])=>[id,{before:match(selected,slots),after:match(corrected,slots)}]));
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_ROLE_PREVIEW "+JSON.stringify({reviewed:roleReviews.length,selectedReviewed:corrected.filter(p=>proposals.has(p.id)).length,formationCoverage,canonicalDataUnchanged:true}));

// Calibration preview: use the real attributes engine with one fixed global
// scale, not invented ratings or a second parallel implementation.
const attributes=await import("../src/football-player-attributes.js");
const baselineEngine=await import("../src/football-player-attributes-base.js");
const catalogue=attributes.normalizeAttributeCatalogue(read("data/football_attributes.json"));
const roles=read("data/football_roles.json").roles;
const roleById=new Map(roles.map(r=>[r.id,r]));
const allCopy=structuredClone(players);
const {scaling}=attributes.derivePlayerAttributeIndex(allCopy,{catalogue,roles});
const effectiveById=new Map(allCopy.map(p=>[p.id,p]));
const roleIds=["classic_ten","free_creator","deep_playmaker","balancing_six","holding_midfielder","box_to_box","pressing_midfielder"];
const keys=["dribbling","vision","final_pass","first_touch","work_rate","positioning","passing_range","game_reading"];
const calibrationRows=review.players.filter(r=>r.calibrationReview).map(r=>{
  const c=r.calibrationReview,p=effectiveById.get(r.playerId);
  assert.ok(ids.has(r.playerId)&&p);
  assert.ok(c.sources.length&&c.sources.every(s=>s.startsWith("https://")));
  assert.ok(c.confirmedStrengths.every(s=>p.strengths.includes(s)),r.playerId+": evidence not reflected in runtime strengths");
  assert.ok(c.roleHypotheses.every(id=>roleById.has(id)));
  const profile=baselineEngine.derivePlayerAttributes(p,{catalogue,roles,scaling});
  const equalClass=baselineEngine.derivePlayerAttributes({...p,classHeight:85},{catalogue,roles,scaling});
  const neutral=baselineEngine.derivePlayerAttributes({...p,classHeight:85,strengths:[],attributeValues:{},attributeSources:{}},{catalogue,roles,scaling});
  const roleFit=q=>Object.fromEntries(roleIds.map(id=>[id,attributes.calculateRoleAttributeFit(q,roleById.get(id),catalogue)]));
  return {id:p.id,name:p.name,existingClass:p.classHeight,confirmedStrengths:c.confirmedStrengths,values:Object.fromEntries(keys.map(k=>[k,{value:profile.values[k],provenance:profile.provenance[k]}])),roleFit:roleFit(profile),equalClassRoleFit:roleFit(equalClass),withoutIndividualStrengths:roleFit(neutral)};
});
assert.equal(new Set(calibrationRows.map(r=>JSON.stringify(r.equalClassRoleFit))).size,calibrationRows.length,"three midfielders must retain distinct tactical profiles at the same class");
const groupMap=new Map();
for(const p of corrected){
  const effective=effectiveById.get(p.id);
  const profile=baselineEngine.derivePlayerAttributes({...effective,naturalPositions:p.naturalPositions,usablePositions:p.usablePositions},{catalogue,roles,scaling});
  const key=JSON.stringify(profile.values);
  const group=groupMap.get(key)||[];
  group.push(p.name);
  groupMap.set(key,group);
}
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_CALIBRATION_PREVIEW "+JSON.stringify({reviewed:calibrationRows.length,distinctEqualClassRoleProfiles:new Set(calibrationRows.map(r=>JSON.stringify(r.equalClassRoleFit))).size,selectedCount:corrected.length,uniqueAttributeProfiles:groupMap.size,identicalProfileGroups:[...groupMap.values()].filter(g=>g.length>1),globalScaleSamples:scaling.sampled,rows:calibrationRows,canonicalDataUnchanged:true}));

// Audit individual evidence, not merely different numbers. A unique vector
// can still arise from class, era or position without a single source claim.
const p1=await import("../src/football-player-source-claims-p1.js");
const p2=await import("../src/football-player-source-claims-p2.js");
const depth=await import("../src/football-player-source-claims-depth.js");
const explicit=new Map();
for(const record of [...p1.P1_NEW_DOCUMENTED,...p1.P1_EXISTING_SUPPLEMENTS,...p2.P2_DOCUMENTED,...depth.SOURCE_DEPTH_DOCUMENTED,...depth.SOURCE_DEPTH_ADDITIONS]){
  const rows=explicit.get(record.playerId)||[];
  rows.push(record);
  explicit.set(record.playerId,rows);
}
const qualityRows=corrected.map(p=>{
  const effective=effectiveById.get(p.id);
  const candidate={...effective,naturalPositions:p.naturalPositions,usablePositions:p.usablePositions};
  const profile=baselineEngine.derivePlayerAttributes(candidate,{catalogue,roles,scaling});
  const neutral=baselineEngine.derivePlayerAttributes({...candidate,strengths:[],attributeValues:{},attributeSources:{}},{catalogue,roles,scaling});
  const pos=new Set([...candidate.naturalPositions,...candidate.usablePositions]);
  const roleScores=roles.filter(r=>r.validPositions.some(k=>pos.has(k))).map(r=>{
    const fit=attributes.calculateRoleAttributeFit(profile,r,catalogue);
    const baseline=attributes.calculateRoleAttributeFit(neutral,r,catalogue);
    return {role:r.id,fit,baseline,delta:fit===null||baseline===null?null:fit-baseline};
  }).filter(r=>r.fit!==null).sort((a,b)=>b.fit-a.fit||a.role.localeCompare(b.role));
  const sources=explicit.get(p.id)||[];
  const reviewedEvidence=review.players.find(r=>r.playerId===p.id)?.strengthReview;
  const verifiedExisting=reviewedEvidence?.status==="existing_strength_evidence"?reviewedEvidence.strengths:[];
  if(verifiedExisting.length){
    assert.ok(reviewedEvidence.sources.length&&reviewedEvidence.sources.every(u=>u.startsWith("https://")));
    assert.ok(verifiedExisting.every(k=>effective.strengths.includes(k)),p.id+": reviewed evidence must match existing strengths");
  }
  const citedTokens=new Set([...sources.flatMap(r=>r.strengths||[]),...verifiedExisting]);
  const effectiveStrengths=effective.strengths||[];
  const supported=effectiveStrengths.filter(k=>citedTokens.has(k));
  return {id:p.id,name:p.name,positions:[...pos],classHeight:p.classHeight,registeredStrengths:effectiveStrengths.length,explicitClaimStrengths:supported.length,rawOrOtherSourceStrengths:effectiveStrengths.filter(k=>!citedTokens.has(k)),evidenceStatus:supported.length?"explicit_claim":effectiveStrengths.length?"registered_untraced_in_overlays":"no_individual_strengths",provenanceCounts:Object.values(profile.provenance).reduce((acc,k)=>(acc[k]=(acc[k]||0)+1,acc),{}),topRoles:roleScores.slice(0,3),largestRoleLift:Math.max(0,...roleScores.map(r=>r.delta||0))};
});
const qualityCounts=Object.fromEntries(["explicit_claim","registered_untraced_in_overlays","no_individual_strengths"].map(k=>[k,qualityRows.filter(r=>r.evidenceStatus===k).length]));
assert.equal(Object.values(qualityCounts).reduce((a,b)=>a+b,0),selected.length);
assert.ok(qualityRows.every(r=>Object.values(r.provenanceCounts).reduce((a,b)=>a+b,0)===catalogue.attributes.length));
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_EVIDENCE_DEPTH "+JSON.stringify({count:qualityRows.length,counts:qualityCounts,rows:qualityRows,note:"Overlay traceability is not a final historical verification; raw strength provenance may exist outside these registers.",canonicalDataUnchanged:true}));

// Rehearse Moe's verified affiliation and explicit pace claim on a copy.
// A large canonical file write failed externally; this does not materialize it.
const moeReview=review.players.find(r=>r.playerId==="brede_moe");
const moe=effectiveById.get("brede_moe");
assert.ok(moe&&ids.has(moe.id)&&moeReview.strengthReview?.strengths.includes("pace"));
const moeAffiliation=moe.clubAffiliations.find(a=>a.clubId===review.clubId);
assert.ok(moeAffiliation&&moeAffiliation.relation==="played_for");
const moeBefore=baselineEngine.derivePlayerAttributes(moe,{catalogue,roles,scaling});
const moeCandidate={...moe,clubAffiliations:moe.clubAffiliations.map(a=>a.clubId===review.clubId?{...a,source:"belagt"}:a),clubStatusSource:{...moe.clubStatusSource,aspmyra_stadion:"belagt"},strengths:[...new Set([...moe.strengths,"pace"])]};
const moeAfter=baselineEngine.derivePlayerAttributes(moeCandidate,{catalogue,roles,scaling});
assert.equal(moeAfter.provenance.pace,"belagt");
assert.ok(moeAfter.values.pace>=moeBefore.values.pace);
assert.equal(moeCandidate.classHeight,moe.classHeight);
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_MOE_PREVIEW "+JSON.stringify({id:moe.id,paceBefore:moeBefore.values.pace,paceAfter:moeAfter.values.pace,provenanceBefore:moeBefore.provenance.pace,provenanceAfter:moeAfter.provenance.pace,classHeight:moe.classHeight,affiliationBefore:moeAffiliation.source,affiliationAfter:"belagt",canonicalDataUnchanged:true}));

// Guarded single-profile migration. Default CI remains read-only.
// Explicit --write-moe may be used on a clean development checkout after review.
const moePath=new URL("../data/football_players.json",import.meta.url);
const originalText=fs.readFileSync(moePath,"utf8");
const rawData=JSON.parse(originalText);
const rawMoe=rawData.players.find(p=>p.id==="brede_moe");
assert.ok(rawMoe && rawData.players.filter(p=>p.id===rawMoe.id).length===1);
assert.equal(moeReview.strengthReview.sources[0],"https://www.glimt.no/nyheter/brede-moe-setter-punktum--vil-prege-meg-som-person-resten-av-livet");
function applyVerifiedMoe(data){
  const next=structuredClone(data);
  const p=next.players.find(p=>p.id==="brede_moe");
  assert.equal(p.classHeight,rawMoe.classHeight);
  const affiliations=p.clubAffiliations.filter(a=>a.clubId===review.clubId);
  assert.equal(affiliations.length,1);
  assert.equal(affiliations[0].relation,"played_for");
  assert.ok(["utledet","belagt"].includes(affiliations[0].source));
  assert.ok(["utledet","belagt"].includes(p.clubStatusSource.aspmyra_stadion));
  assert.ok(p.sourcePlaceIds.includes("aspmyra_stadion"));
  affiliations[0].source="belagt";
  p.clubStatusSource.aspmyra_stadion="belagt";
  p.strengths=[...new Set([...p.strengths,"pace"])];
  return next;
}
const migrated=applyVerifiedMoe(rawData);
assert.deepEqual(applyVerifiedMoe(migrated),migrated,"migration must be idempotent");
const migratedMoe=migrated.players.find(p=>p.id===rawMoe.id);
const changed=rawData.players.filter((p,i)=>JSON.stringify(p)!==JSON.stringify(migrated.players[i])).map(p=>p.id);
assert.deepEqual(changed,JSON.stringify(rawMoe)===JSON.stringify(migratedMoe)?[]:[rawMoe.id]);
assert.deepEqual({...rawData,players:[]},{...migrated,players:[]});
assert.deepEqual({...rawMoe,strengths:migratedMoe.strengths,clubAffiliations:migratedMoe.clubAffiliations,clubStatusSource:migratedMoe.clubStatusSource},migratedMoe);
assert.deepEqual(rawMoe.clubAffiliations.filter(a=>a.clubId!==review.clubId),migratedMoe.clubAffiliations.filter(a=>a.clubId!==review.clubId));
const beforeIndex=attributes.derivePlayerAttributeIndex(structuredClone(rawData.players),{catalogue,roles});
const afterIndex=attributes.derivePlayerAttributeIndex(structuredClone(migrated.players),{catalogue,roles});
for(const p of rawData.players){
  if(p.id!==rawMoe.id)assert.deepEqual(afterIndex.profiles[p.id],beforeIndex.profiles[p.id],p.id+": unrelated effective profile changed");
}
assert.equal(afterIndex.profiles[rawMoe.id].provenance.pace,"belagt");
assert.ok(afterIndex.profiles[rawMoe.id].values.pace>=beforeIndex.profiles[rawMoe.id].values.pace);
const writeMoe=process.argv.includes("--write-moe");
if(writeMoe && changed.length){
  const needle=JSON.stringify(rawMoe,null,2).split("\n").map(l=>"    "+l).join("\n");
  const replacement=JSON.stringify(migratedMoe,null,2).split("\n").map(l=>"    "+l).join("\n");
  assert.equal(originalText.split(needle).length,2,"refusing to rewrite a differently formatted player file");
  const output=originalText.replace(needle,replacement);
  assert.deepEqual(JSON.parse(output),migrated);
  assert.equal(fs.readFileSync(moePath,"utf8"),originalText,"catalogue changed during validation");
  fs.writeFileSync(moePath,output);
} else {
  assert.equal(fs.readFileSync(moePath,"utf8"),originalText);
}
console.log("HISTORICAL_MOE_MIGRATION "+JSON.stringify({mode:writeMoe?"write":"preview",changed,players:rawData.players.length,unrelatedEffectiveProfilesUnchanged:rawData.players.length-1,repeatChanges:0,classHeight:rawMoe.classHeight,paceBefore:beforeIndex.profiles[rawMoe.id].values.pace,paceAfter:afterIndex.profiles[rawMoe.id].values.pace}));

// Test additional career evidence without silently materializing it.
const bentReview=review.players.find(r=>r.playerId==="bent_inge_johnsen");
const bent=effectiveById.get(bentReview.playerId);
assert.ok(bent&&ids.has(bent.id)&&bentReview.strengthReview.status==="pending_affiliation_validation");
assert.deepEqual(bentReview.strengthReview.strengths,["strength","game_reading"]);
const bentBefore=baselineEngine.derivePlayerAttributes(bent,{catalogue,roles,scaling});
const bentCandidate={...bent,strengths:[...new Set([...bent.strengths,...bentReview.strengthReview.strengths])]};
const bentAfter=baselineEngine.derivePlayerAttributes(bentCandidate,{catalogue,roles,scaling});
for(const k of bentReview.strengthReview.strengths)assert.equal(bentAfter.provenance[k],"belagt");
assert.equal(bentCandidate.classHeight,bent.classHeight);
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_BENT_PREVIEW "+JSON.stringify({id:bent.id,classHeight:bent.classHeight,careerContext:"Rosenborg 1998",skills:bentReview.strengthReview.strengths.map(k=>({key:k,before:bentBefore.values[k],after:bentAfter.values[k],provenance:bentAfter.provenance[k]})),canonicalDataUnchanged:true}));

// 3.9: separate the effects of class, era priors and individual strengths.
// Diagnostic counterfactuals only; no new aggregate rating or automatic class correction.
const eraKeys=["historical","modern"];
const neutralCatalogue={...catalogue,eraProfiles:{}};
const mean=xs=>xs.length?Math.round(xs.reduce((a,b)=>a+b,0)/xs.length*100)/100:null;
const classRows=corrected.map(p=>{
  const effective=effectiveById.get(p.id);
  const candidate={...effective,naturalPositions:p.naturalPositions,usablePositions:p.usablePositions};
  assert.ok(Number.isFinite(candidate.classHeight));
  const positions=new Set([...candidate.naturalPositions,...candidate.usablePositions]);
  const validRoles=roles.filter(r=>r.validPositions.some(k=>positions.has(k)));
  assert.ok(validRoles.length,p.id+": no compatible tactical role");
  const derive=(overrides={},cat=catalogue)=>baselineEngine.derivePlayerAttributes({...candidate,...overrides},{catalogue:cat,roles,scaling});
  const actual=derive();
  const neutralEra=derive({},neutralCatalogue);
  const historical=derive({era:"historical",classHeight:85});
  const modern=derive({era:"modern",classHeight:85});
  const commonEra=derive({classHeight:85},neutralCatalogue);
  const lower=derive({classHeight:candidate.classHeight-2});
  const higher=derive({classHeight:candidate.classHeight+2});
  const eraNeutralHistorical=derive({era:"historical",classHeight:85},neutralCatalogue);
  const eraNeutralModern=derive({era:"modern",classHeight:85},neutralCatalogue);
  assert.deepEqual(eraNeutralHistorical.values,eraNeutralModern.values,p.id+": unexpected era dependency outside era priors");
  for(const k of Object.keys(actual.values)){
    assert.ok(lower.values[k]<=actual.values[k]&&actual.values[k]<=higher.values[k],p.id+":"+k+" nonmonotone class response");
    assert.equal(historical.provenance[k],modern.provenance[k],p.id+":"+k+" era must not change evidence status");
  }
  const roleRows=validRoles.map(r=>{
    const fit=q=>attributes.calculateRoleAttributeFit(q,r,catalogue);
    return {role:r.id,actual:fit(actual),neutralEra:fit(neutralEra),historical85:fit(historical),modern85:fit(modern),neutral85:fit(commonEra),classMinus2:fit(lower),classPlus2:fit(higher)};
  }).filter(r=>r.actual!==null);
  const groups=Object.fromEntries(Object.keys(catalogue.groups).map(g=>{
    const keys=catalogue.attributes.filter(a=>a.group===g).map(a=>a.id);
    return [g,{eraDelta:mean(keys.map(k=>modern.values[k]-historical.values[k])),classDelta:mean(keys.map(k=>higher.values[k]-lower.values[k]))}];
  }));
  const top=field=>[...roleRows].sort((a,b)=>b[field]-a[field]||a.role.localeCompare(b.role))[0]?.role;
  return {id:p.id,name:p.name,era:p.era,classHeight:p.classHeight,classSource:p.classSource,period:review.players.find(r=>r.playerId===p.id).period,positions:[...positions],roleRows,groups,bestRoleActual:top("actual"),bestRoleNeutralEra:top("neutralEra"),bestRoleHistorical85:top("historical85"),bestRoleModern85:top("modern85"),maxEraRoleDifference:Math.max(0,...roleRows.map(r=>Math.abs(r.modern85-r.historical85))),maxClassRoleDifference:Math.max(0,...roleRows.map(r=>r.classPlus2-r.classMinus2))};
});
const eraSummary=Object.fromEntries(eraKeys.map(era=>{
  const rows=classRows.filter(r=>r.era===era);
  return [era,{players:rows.length,classMean:mean(rows.map(r=>r.classHeight)),classMin:Math.min(...rows.map(r=>r.classHeight)),classMax:Math.max(...rows.map(r=>r.classHeight)),eraNeutralBestRoleChanges:rows.filter(r=>r.bestRoleActual!==r.bestRoleNeutralEra).length}];
}));
assert.equal(eraKeys.reduce((n,k)=>n+eraSummary[k].players,0),selected.length);
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_ERA_CALIBRATION "+JSON.stringify({players:classRows.length,eraSummary,eraPriors:catalogue.eraProfiles,referenceClass:85,classSensitivityRange:4,eraSwapBestRoleChanges:classRows.filter(r=>r.bestRoleHistorical85!==r.bestRoleModern85).length,largestEraRoleDifference:Math.max(...classRows.map(r=>r.maxEraRoleDifference)),largestClassRoleDifference:Math.max(...classRows.map(r=>r.maxClassRoleDifference)),classMonotonicity:true,neutralEraInvariant:true,canonicalDataUnchanged:true,rows:classRows}));

// 4.0: real match-specific starting XIs, independent of legend eligibility.
// Slot mapping follows reported 4-3-3 order; CM is used for historical central
// midfield slots, not an assertion of modern role terminology. The 2020 DM
// mapping is supported by contemporary tactical reports. No fictitious fillers.
const fixtureXIs=[
  {year:1975,date:"1975-10-26",opponent:"Vard",historicalResult:"2-0",source:"https://www.fotball.no/turneringer/nm-menn/2026/bodoglimts-cuphistorie/",players:[
    ["GK","jon_arne_abrahamsen"],["RB","trond_tidemann"],["CB","einar_kolstad"],["CB","odd_bjorn_kristoffersen"],["LB","tor_eriksen"],["CM","arild_olsen"],["CM","harald_dutte_berg"],["CM","jacob_klette"],["RW","ove_andreassen"],["ST","arne_hanssen"],["LW","terje_morkved"]]},
  {year:1993,date:"1993-10-24",opponent:"Strømsgodset",historicalResult:"2-0",source:"https://www.fotball.no/turneringer/nm-menn/2026/bodoglimts-cuphistorie/",players:[
    ["GK","rohnny_westad"],["RB","ola_haldorsen"],["CB","trond_sollied"],["CB","charles_berstad"],["LB","andreas_evjen"],["CM","runar_berg"],["CM","tom_kare_staurvik"],["CM","tommy_hansen"],["RW","harald_brattbakk"],["ST","bent_inge_johnsen"],["LW","aasmund_bjorkan"]]},
  {year:2020,date:"2020-06-25",opponent:"Rosenborg",source:"https://www.fotball.no/fotballdata/kamp/?fiksId=7587380",formationSource:"https://www.bt.no/sport/i/op4kja/foelg-eliteserien-direkte-rosenborg-moeter-formsterke-bodoe-glimt-i-kampen-treneren-maa-vinne",players:[
    ["GK","nikita_haikin"],["RB","alfons_sampsted"],["CB","brede_moe"],["CB","marius_lode"],["LB","fredrik_andre_bjorkan"],["CM","sondre_fet"],["DM","patrick_berg"],["CM","ulrik_saltnes"],["RW","philip_zinckernagel"],["ST","kasper_junker"],["LW","jens_petter_hauge"]]}
];
const historicalTeamRows=fixtureXIs.map(team=>{
  assert.equal(team.players.length,11);
  assert.equal(new Set(team.players.map(row=>row[1])).size,11);
  assert.ok(team.source.startsWith("https://"));
  const rows=team.players.map(([slot,id])=>{
    const player=effectiveById.get(id);
    assert.ok(player,id+": missing historical identity");
    assert.ok(player.clubAffiliations.some(a=>a.clubId===review.clubId&&a.relation==="played_for"),id+": missing Glimt affiliation");
    const rawCompatible=[...player.naturalPositions,...player.usablePositions].includes(slot);
    const correctedPlayer=corrected.find(p=>p.id===id)||player;
    const compatible=[...correctedPlayer.naturalPositions,...correctedPlayer.usablePositions].includes(slot);
    // A confirmed match assignment is not proof of the player's career-wide
    // natural position; use a separate disposable fixture profile.
    const fixturePlayer={...player,naturalPositions:[slot],usablePositions:[]};
    const scenarios={existingClass:baselineEngine.derivePlayerAttributes(fixturePlayer,{catalogue,roles,scaling}),neutralEra:baselineEngine.derivePlayerAttributes(fixturePlayer,{catalogue:neutralCatalogue,roles,scaling}),equalClassNeutralEra:baselineEngine.derivePlayerAttributes({...fixturePlayer,classHeight:85},{catalogue:neutralCatalogue,roles,scaling})};
    const validRoles=roles.filter(r=>r.validPositions.includes(slot));
    assert.ok(validRoles.length);
    const fits=Object.fromEntries(Object.entries(scenarios).map(([mode,profile])=>[mode,validRoles.map(r=>({id:r.id,fit:attributes.calculateRoleAttributeFit(profile,r,catalogue)})).filter(r=>r.fit!==null).sort((a,b)=>b.fit-a.fit||a.id.localeCompare(b.id))[0]]));
    assert.ok(Object.values(fits).every(Boolean));
    return {id,name:player.name,slot,rawCompatible,compatibleAfterRoleReview:compatible,selectionStatus:review.players.find(r=>r.playerId===id)?.decision||"not_reviewed",classHeight:player.classHeight,hasIndividualStrengths:player.strengths.length>0,fits};
  });
  return {...team,players:rows,identities:rows.length,qualified:rows.filter(r=>r.selectionStatus==="qualifies_in_review").length,rawCompatible:rows.filter(r=>r.rawCompatible).length,compatibleAfterRoleReview:rows.filter(r=>r.compatibleAfterRoleReview).length,unresolvedCareerPositions:rows.filter(r=>!r.compatibleAfterRoleReview).map(r=>({id:r.id,slot:r.slot})),strengthCoverage:rows.filter(r=>r.hasIndividualStrengths).length};
});
assert.equal(new Set(historicalTeamRows.flatMap(t=>t.players.map(p=>p.id))).size,33);
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_TEAM_LINEUPS "+JSON.stringify({teams:historicalTeamRows,identities:33,canonicalDataUnchanged:true,note:"Exact starters, preview-only slot mapping and role-fit diagnostics; no match results simulated yet. Historical squad mode must not silently bypass legend unlock rules."}));

// First tournament pilot uses the existing quick-match engine, not a new
// scoring formula. The engine models one manager XI against an opponent
// summary, so both directions are tested and reported separately.
const {calculateTeamFit}=await import("../src/football-team-fit-engine.js");
const {calculateMatchStrength,simulateMatchday}=await import("../src/football-matchday-engine.js");
const canonical433=read("data/football_formations.json").formations.find(f=>f.id==="4-3-3");
const commonTactic=read("data/football_tactics.json").tactics.find(t=>t.id==="wide_fast_433");
assert.ok(canonical433&&commonTactic);
const matchRoles=roles.map(r=>({...r,requiredSkills:attributes.splitRoleRequirements(catalogue,r).skills}));
const modes=["existingClass","neutralEra","equalClassNeutralEra"];
const setups=Object.fromEntries(modes.map(mode=>[mode,historicalTeamRows.map(team=>{
  // 1975/1993 source gives three midfielders, not an identified modern six.
  // The position is neutral CM in those fixtures; 2020 keeps its known DM.
  const formation={...canonical433,slots:canonical433.slots.map(s=>s.slotId==="dm"&&team.year!==2020?{...s,position:"CM",label:"Sentral midtbane"}:{...s})};
  const pool=team.players.map(row=>{
    const p=effectiveById.get(row.id);
    const fixturePlayer={...p,naturalPositions:[row.slot],usablePositions:[],...(mode==="equalClassNeutralEra"?{classHeight:85}:{})};
    const cat=mode==="existingClass"?catalogue:neutralCatalogue;
    return {...fixturePlayer,attributes:baselineEngine.derivePlayerAttributes(fixturePlayer,{catalogue:cat,roles,scaling})};
  });
  const lineup={},used=new Set();
  for(const slot of formation.slots){
    const p=pool.find(p=>!used.has(p.id)&&p.naturalPositions.includes(slot.position));
    assert.ok(p,team.year+":"+slot.slotId);
    used.add(p.id);
    const row=team.players.find(row=>row.id===p.id);
    const roleId=row.fits[mode].id;
    assert.ok(matchRoles.some(r=>r.id===roleId&&r.validPositions.includes(slot.position)));
    lineup[slot.slotId]={playerId:p.id,roleId};
  }
  const fit=calculateTeamFit({lineup,formation,tactic:commonTactic,players:pool,roles:matchRoles});
  assert.equal(fit.completeCount,11);
  assert.equal(fit.duplicatePlayers.length,0);
  const strength=calculateMatchStrength({teamFit:fit,formation,activeClassifications:[]});
  assert.ok(Number.isFinite(strength.finalStrength));
  // Symmetric adapter: rival qualities come from its real team-fit metrics.
  // No invented historical opposition style or home advantage.
  const m=strength.tacticalProfile;
  const opponent={id:"glimt-"+team.year,name:"Glimt "+team.year,strength:strength.finalStrength,defensiveStructure:m.restDefenseScore,transitionThreat:m.depthScore,pressResistance:m.buildUpScore,chanceConversion:70,matchupStyles:[]};
  assert.ok([opponent.defensiveStructure,opponent.transitionThreat,opponent.pressResistance].every(Number.isFinite));
  return {year:team.year,formation,fit,strength,opponent};
})]));
function seededTrial(seed){
  let state=seed>>>0;
  return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
}
function simulatePair(a,b,seed){
  const originalRandom=Math.random;
  try{
    Math.random=seededTrial(seed);
    const result=simulateMatchday({teamFit:a.fit,formation:a.formation,activeClassifications:[],opponent:b.opponent});
    assert.ok(Number.isInteger(result.score.for)&&Number.isInteger(result.score.against));
    assert.ok(Object.values(result.expectedGoals).every(v=>Number.isFinite(v)&&v>=0));
    return {score:result.score,xg:result.expectedGoals,outcome:result.outcome};
  }finally{Math.random=originalRandom;}
}
const trialsPerDirection=100;
const tournamentRows=[];
for(const mode of modes){
  const teams=setups[mode];
  for(const a of teams)for(const b of teams){
    if(a.year===b.year)continue;
    const totals={win:0,draw:0,loss:0,gf:0,ga:0,xgf:0,xga:0};
    const baseSeed=100000+a.year*31+b.year*17;
    for(let i=0;i<trialsPerDirection;i++){
      const trial=simulatePair(a,b,baseSeed+i*7919);
      totals[trial.outcome]++;
      totals.gf+=trial.score.for;totals.ga+=trial.score.against;
      totals.xgf+=trial.xg.for;totals.xga+=trial.xg.against;
      if(i===0)assert.deepEqual(trial,simulatePair(a,b,baseSeed),"repeat seed differs");
    }
    assert.equal(totals.win+totals.draw+totals.loss,trialsPerDirection);
    tournamentRows.push({mode,manager:a.year,opponent:b.year,trials:trialsPerDirection,wins:totals.win,draws:totals.draw,losses:totals.loss,goalsFor:totals.gf,goalsAgainst:totals.ga,xgFor:Math.round(totals.xgf/trialsPerDirection*100)/100,xgAgainst:Math.round(totals.xga/trialsPerDirection*100)/100});
  }
}
assert.equal(tournamentRows.length,18);
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_TEAM_TOURNAMENT "+JSON.stringify({engine:"simulateMatchday",mode:"manager_vs_derived_opponent_summary",neutralVenue:true,trials:tournamentRows.length*trialsPerDirection,rows:tournamentRows,teamStrengths:Object.fromEntries(modes.map(mode=>[mode,setups[mode].map(t=>({year:t.year,strength:t.strength.finalStrength,metrics:t.strength.tacticalProfile}))])),canonicalDataUnchanged:true,note:"Directed samples are independent; do not combine their scores into one league table. No historical predictive claim or live 90-minute engine validation."}));

// Neutral experimental tournament: reconcile the two directed engine xG
// predictions, then sample ONE score per match. Never change manager runtime.
// Use identical roles in a second control to separate shape from era/class.
const commonRoleBySlot={gk:"line_keeper",lb:"support_fullback",lcb:"duel_centre_back",rcb:"duel_centre_back",rb:"support_fullback",dm:"balancing_six",lcm:"deep_playmaker",rcm:"box_to_box",lw:"wide_dribbler",st:"advanced_forward",rw:"wide_dribbler"};
const controlledSetups=Object.fromEntries(modes.map(mode=>[mode,historicalTeamRows.map(team=>{
  const formation=canonical433;
  const rows=team.players.map(r=>({...r}));
  // This is a formation counterfactual, NOT a historical position correction.
  // Use the first documented CM as the six only when no DM is in the XI.
  if(!rows.some(r=>r.slot==="DM"))rows.find(r=>r.slot==="CM").slot="DM";
  const pool=rows.map(row=>{
    const p=effectiveById.get(row.id);
    const player={...p,naturalPositions:[row.slot],usablePositions:[],...(mode==="equalClassNeutralEra"?{classHeight:85}:{})};
    return {...player,attributes:baselineEngine.derivePlayerAttributes(player,{catalogue:mode==="existingClass"?catalogue:neutralCatalogue,roles,scaling})};
  });
  const lineup={},used=new Set();
  for(const slot of formation.slots){
    const player=pool.find(p=>!used.has(p.id)&&p.naturalPositions.includes(slot.position));
    assert.ok(player,team.year+":"+slot.slotId);
    used.add(player.id);
    const roleId=commonRoleBySlot[slot.slotId];
    assert.ok(matchRoles.some(r=>r.id===roleId&&r.validPositions.includes(slot.position)));
    lineup[slot.slotId]={playerId:player.id,roleId};
  }
  const fit=calculateTeamFit({lineup,formation,tactic:commonTactic,players:pool,roles:matchRoles});
  assert.equal(fit.completeCount,11);
  assert.equal(fit.duplicatePlayers.length,0);
  const strength=calculateMatchStrength({teamFit:fit,formation,activeClassifications:[]});
  const m=strength.tacticalProfile;
  return {year:team.year,formation,fit,strength,opponent:{id:"glimt-"+team.year,name:"Glimt "+team.year,strength:strength.finalStrength,defensiveStructure:m.restDefenseScore,transitionThreat:m.depthScore,pressResistance:m.buildUpScore,chanceConversion:70,matchupStyles:[]}};
})]));
function reciprocalXg(a,b){
  const ab=simulatePair(a,b,12345).xg,ba=simulatePair(b,a,12345).xg;
  return {a:(ab.for+ba.against)/2,b:(ba.for+ab.against)/2,directedBiasA:ab.for-ba.against,directedBiasB:ba.for-ab.against};
}
// Seeded independent goal draws, distinct from the legacy narrow rounding
// distribution. Poisson is an experimental comparator, not a fitted model.
function poissonGoal(lambda,rng){
  assert.ok(Number.isFinite(lambda)&&lambda>=0);
  const limit=Math.exp(-lambda);
  let product=1,k=0;
  do {k++;product*=rng();}while(product>limit);
  return k-1;
}
function neutralScore(a,b,seed){
  const xg=reciprocalXg(a,b);
  const first=a.year<=b.year;
  const rng=seededTrial(seed);
  const low=poissonGoal(first?xg.a:xg.b,rng);
  const high=poissonGoal(first?xg.b:xg.a,rng);
  return first?{a:low,b:high}:{a:high,b:low};
}
const neutralRows=[],neutralTrials=500;
const neutralTables=[];
for(const [policy,variants] of Object.entries({fixtureRoles:setups,commonRoles:controlledSetups})){
  for(const mode of modes){
    const teams=[...variants[mode]].sort((a,b)=>a.year-b.year);
    const table=Object.fromEntries(teams.map(t=>[t.year,{year:t.year,played:0,wins:0,draws:0,losses:0,gf:0,ga:0,points:0}]));
    for(let i=0;i<teams.length;i++)for(let j=i+1;j<teams.length;j++){
      const a=teams[i],b=teams[j],xg=reciprocalXg(a,b),reverse=reciprocalXg(b,a);
      assert.equal(xg.a,reverse.b);assert.equal(xg.b,reverse.a);
      const baseSeed=123456+a.year*997+b.year*127;
      const totals={aWins:0,draws:0,bWins:0,aGoals:0,bGoals:0};
      for(let n=0;n<neutralTrials;n++){
        const seed=(baseSeed+Math.imul(n+1,2654435761))>>>0;
        const rng=seededTrial(seed);
        const score={a:poissonGoal(xg.a,rng),b:poissonGoal(xg.b,rng)};
        if(n===0){
          assert.deepEqual(score,neutralScore(a,b,seed));
          const swapped=neutralScore(b,a,seed);
          assert.deepEqual(score,{a:swapped.b,b:swapped.a});
        }
        const ta=table[a.year],tb=table[b.year];
        ta.played++;tb.played++;ta.gf+=score.a;ta.ga+=score.b;tb.gf+=score.b;tb.ga+=score.a;
        totals.aGoals+=score.a;totals.bGoals+=score.b;
        if(score.a>score.b){totals.aWins++;ta.wins++;tb.losses++;ta.points+=3;}
        else if(score.a<score.b){totals.bWins++;tb.wins++;ta.losses++;tb.points+=3;}
        else {totals.draws++;ta.draws++;tb.draws++;ta.points++;tb.points++;}
      }
      assert.equal(totals.aWins+totals.draws+totals.bWins,neutralTrials);
      neutralRows.push({policy,mode,a:a.year,b:b.year,trials:neutralTrials,xg,...totals});
    }
    const rows=Object.values(table);
    assert.ok(rows.every(r=>r.played===2*neutralTrials&&r.wins+r.draws+r.losses===r.played&&r.points===3*r.wins+r.draws));
    assert.equal(rows.reduce((n,r)=>n+r.gf,0),rows.reduce((n,r)=>n+r.ga,0));
    assert.equal(rows.reduce((n,r)=>n+r.wins,0),rows.reduce((n,r)=>n+r.losses,0));
    neutralTables.push({policy,mode,rows:rows.sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)),strengths:teams.map(t=>({year:t.year,strength:t.strength.finalStrength,balance:t.strength.tacticalProfile.balanceScore,restDefense:t.strength.tacticalProfile.restDefenseScore}))});
  }
}
assert.equal(neutralRows.length,18);
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_NEUTRAL_TOURNAMENT "+JSON.stringify({trials:neutralRows.length*neutralTrials,neutralVenue:true,reciprocalExpectedGoals:true,seededSwapInvariant:true,rows:neutralRows,tables:neutralTables,canonicalDataUnchanged:true,note:"Experimental reciprocal projection and Poisson sampling, not the production match engine or validated historical probabilities. Common role policy is a counterfactual."}));

// Trace class/era sensitivity through each rounding boundary, with the same
// XI and roles. Equality is an audit finding, not a forced regression result.
const sensitivityRows=controlledSetups.existingClass.map(a=>{
  const b=controlledSetups.equalClassNeutralEra.find(t=>t.year===a.year);
  const e=controlledSetups.neutralEra.find(t=>t.year===a.year);
  const diff=(x,y)=>{
    const rows=x.fit.assignments.map(row=>{
      const other=y.fit.assignments.find(r=>r.slot.slotId===row.slot.slotId);
      assert.equal(row.player.id,other.player.id);
      assert.equal(row.role.id,other.role.id);
      const ids=row.role.requiredSkills;
      assert.ok(ids.length&&ids.every(k=>Number.isFinite(row.player.attributes.values[k])&&Number.isFinite(other.player.attributes.values[k])));
      return {id:row.player.id,role:row.role.id,attributeChanges:Object.keys(row.player.attributes.values).filter(k=>row.player.attributes.values[k]!==other.player.attributes.values[k]).length,roleBonusDelta:Math.round((other.fit.roleClassBonus-row.fit.roleClassBonus)*100)/100,matchScoreDelta:other.fit.matchScore-row.fit.matchScore};
    });
    return {playersWithAttributeChanges:rows.filter(r=>r.attributeChanges>0).length,playersWithBonusChanges:rows.filter(r=>r.roleBonusDelta!==0).length,playersWithMatchScoreChanges:rows.filter(r=>r.matchScoreDelta!==0).length,individualFitBefore:x.fit.metrics.individualFitAverage,individualFitAfter:y.fit.metrics.individualFitAverage,teamScoreBefore:x.fit.teamScore,teamScoreAfter:y.fit.teamScore,strengthBefore:x.strength.finalStrength,strengthAfter:y.strength.finalStrength,rows};
  };
  return {year:a.year,eraOnly:diff(a,e),eraAndClass:diff(a,b)};
});
console.log("HISTORICAL_SENSITIVITY_TRACE "+JSON.stringify({rows:sensitivityRows,canonicalDataUnchanged:true}));

// Use the real 18-period clock and actual manager-decision API. Opponent is
// still a derived summary, not a second simultaneously controlled XI.
const live=await import("../src/football-matchday-engine.js");
function playHistoricalClock(a,b,seed,restore=false){
  const oldRandom=Math.random;
  try{
    Math.random=seededTrial(seed);
    const kickoff=live.createMatchdaySession({teamFit:a.fit,formation:a.formation,tactic:commonTactic,opponent:{...b.opponent,historicalExhibitionDecision:true},roles:matchRoles,activeClassifications:[]});
    assert.equal(kickoff.events.length,3,"ordinary three-decision match required");
    assert.equal(kickoff.events[1].id,"opp_exhibition_balance");
    const legacyKickoff=live.createMatchdaySession({teamFit:a.fit,formation:a.formation,tactic:commonTactic,opponent:b.opponent,roles:matchRoles,activeClassifications:[]});
    assert.equal(legacyKickoff.events.length,2,"opt-in must preserve unflagged behaviour");
    assert.equal(kickoff.lineupSnapshot.length,11);
    assert.ok(kickoff.lineupSnapshot.every(p=>p.matchFitKnown===true));
    const original=JSON.stringify(kickoff);
    let session={...JSON.parse(original),id:"glimt-live-"+a.year+"-"+b.year+"-"+seed,phase:"event_1",liveMinute:0,matchClockVersion:2};
    for(let block=0;block<4;block++){
      const previous=JSON.stringify(session.timeline);
      const n=session.timeline.length;
      session=live.advanceMatchClockBlock(session);
      assert.equal(JSON.stringify(session.timeline.slice(0,n)),previous);
      assert.equal(session.timeline.length,[4,9,14,18][block]);
      const minute=live.currentMatchMinute(session);
      assert.equal(minute,[20,45,70,90][block]);
      session={...session,liveMinute:minute};
      assert.equal(live.advanceMatchClockBlock(session),session);
      if(restore)session=JSON.parse(JSON.stringify(session));
      if(block===3)break;
      const event=session.events[block],option=event.options[0];
      assert.ok(option,"missing manager choice");
      const resolution=live.resolveMatchdayDecision({event,option,tacticalProfile:session.teamFitSnapshot?.tacticalProfile,matchEngineEffects:session.matchEngineEffects,coachSnapshot:session.coachSnapshot,trainingFocus:session.trainingFocus});
      assert.ok(resolution);
      session=live.logMatchMoment(session,{type:"decision",side:"for",detail:option.label});
      session={...session,decisions:[...session.decisions,{eventId:event.id,eventTitle:event.title,optionId:option.id,optionLabel:option.label,tone:resolution.tone,effects:resolution.effects,feedback:resolution.feedback}],phase:"event_"+Math.min(block+2,3)};
      session=live.applyOpponentAdaptation(session);
    }
    const result=live.finalizeMatchdaySession(session);
    assert.ok(result,"90-minute finalization failed");
    assert.equal(session.decisions.length,3);
    const running={for:0,against:0};
    let lastMinute=0;
    for(const entry of session.minuteLog){
      assert.ok(entry.minute>=lastMinute&&entry.minute<=90);
      lastMinute=entry.minute;
      if(entry.type==="goal")running[entry.side]++;
      assert.deepEqual(entry.scoreAfter,running);
    }
    assert.deepEqual(result.score,running);
    for(const side of ["for","against"]){
      assert.ok(Math.abs(result.expectedGoals[side]-session.timeline.reduce((n,p)=>n+p.expectedGoals[side],0))<.006);
    }
    assert.equal(JSON.stringify(kickoff),original);
    return {score:result.score,xg:result.expectedGoals,outcome:result.outcome,periods:session.timeline.length,decisions:session.decisions.map(d=>d.optionId)};
  }finally{Math.random=oldRandom;}
}
const liveRows=[],liveTrials=10;
for(const [policy,variants] of Object.entries({fixtureRoles:setups,commonRoles:controlledSetups})){
  for(const mode of modes)for(const a of variants[mode])for(const b of variants[mode]){
    if(a.year===b.year)continue;
    const totals={win:0,draw:0,loss:0,gf:0,ga:0,xgf:0,xga:0,periods:0,reloads:0};
    for(let n=0;n<liveTrials;n++){
      const seed=17239+a.year*31+b.year*17+n*7919;
      const trial=playHistoricalClock(a,b,seed);
      if(n===0){assert.deepEqual(trial,playHistoricalClock(a,b,seed,true),"JSON reload changed result");totals.reloads++;}
      totals[trial.outcome]++;
      totals.gf+=trial.score.for;totals.ga+=trial.score.against;
      totals.xgf+=trial.xg.for;totals.xga+=trial.xg.against;totals.periods+=trial.periods;
    }
    assert.equal(totals.win+totals.draw+totals.loss,liveTrials);
    assert.equal(totals.periods,18*liveTrials);
    liveRows.push({policy,mode,manager:a.year,opponent:b.year,trials:liveTrials,...totals});
  }
}
assert.equal(liveRows.length,36);
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_LIVE_CLOCK "+JSON.stringify({matches:liveRows.length*liveTrials,periods:liveRows.reduce((n,r)=>n+r.periods,0),reloadChecks:liveRows.reduce((n,r)=>n+r.reloads,0),rows:liveRows,canonicalDataUnchanged:true,note:"Directed 90-minute simulation using real clock and decisions; first available option is a fixed control, not optimal strategy or human browser play. Do not treat directed results as a reciprocal league table."}));

// 4.1: keep the optional legends selection separate from archive and saved
// seasons. Verify canonical access both before and after a stadium visit.
const selectionEngine=await import("../src/football-historical-selection.js");
const accessEngine=await import("../src/football-club-squad.js");
const unlocked=[club.homePlaceId];
const accessCases=[];
for(const visits of [[],unlocked]){
  const ordinary=resolveClubSquadAccess({club,players,unlockedPlaceIds:visits});
  const input={club,players,review,unlockedPlaceIds:visits};
  const next=selectionEngine.resolveHistoricalSelection(input);
  const legacy=selectionEngine.resolveHistoricalSelection({...input,existingSave:true});
  assert.deepEqual(next.ordinaryAccess,ordinary);
  assert.deepEqual(legacy.ordinaryAccess,ordinary);
  assert.deepEqual(legacy.availableIds,legacy.ordinaryAvailableIds);
  assert.equal(legacy.reason,"preserve_existing_save");
  assert.equal(next.archiveIds.length,pool.length);
  assert.ok(next.availableIds.every(id=>next.ordinaryAvailableIds.includes(id)));
  if(visits.length){
    assert.equal(next.mode,"historical");
    assert.equal(next.availableIds.length,selected.filter(isSimulationReadyPlayer).length);
    assert.ok(next.availableIds.every(id=>ids.has(id)));
  }
  const stale=selectionEngine.resolveHistoricalSelection({...input,review:{...review,players:review.players.slice(1)}});
  assert.equal(stale.reason,"review_missing_or_stale");
  assert.deepEqual(stale.availableIds,legacy.availableIds);
  const duplicate=selectionEngine.resolveHistoricalSelection({...input,review:{...review,players:[...review.players.slice(1),review.players[1]]}});
  assert.equal(duplicate.reason,"review_missing_or_stale");
  const fixtureAccess=fixtureXIs.map(fixture=>{
    const result=selectionEngine.resolveHistoricalFixtureAccess({selection:next,fixture});
    assert.ok(result.missingIds.every(id=>!next.ordinaryAvailableIds.includes(id)));
    if(visits.length)assert.equal(result.ready,true);
    return {year:fixture.year,ready:result.ready,missing:result.missingIds.length};
  });
  const malformed=selectionEngine.resolveHistoricalFixtureAccess({selection:next,fixture:{players:Array(11).fill(fixtureXIs[0].players[0])}});
  assert.equal(malformed.reason,"invalid_fixture");
  const oldSave={enabled:true,source:"auto_squad",clubId:club.id,poolVersion:ordinary.version,generatedFrom:"club_pool",playerIds:[...ordinary.baseSquad],customNote:"preserve"};
  assert.deepEqual(accessEngine.reconcileClubBaseSquadSave({localStart:oldSave,access:legacy.ordinaryAccess}),accessEngine.reconcileClubBaseSquadSave({localStart:oldSave,access:ordinary}));
  accessCases.push({visited:visits.length>0,mode:next.mode,reason:next.reason,ordinary:legacy.availableIds.length,curated:next.availableIds.length,eligible:next.eligibleIds?.length||0,preview:next.previewAvailableIds?.length||0,archive:next.archiveIds.length,fixtureAccess});
}
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_SELECTION_ACCESS "+JSON.stringify({cases:accessCases,existingSaveAccessUnchanged:true,staleReviewFallback:true,duplicateReviewFallback:true,canonicalDataUnchanged:true,note:"Opt-in pure policy module only; not connected to UI or persistent saves."}));

// Verify the browser projection and the exact candidate filter used by the app.
const previewData=await import("../src/football-glimt-historical-preview-data.js");
const previewUI=await import("../src/football-glimt-historical-preview.js");
assert.deepEqual(previewData.GLIMT_HISTORICAL_REVIEW,{clubId:review.clubId,players:review.players.map(r=>({playerId:r.playerId,decision:r.decision}))});
assert.deepEqual(previewData.GLIMT_HISTORICAL_FIXTURES,fixtureXIs.map(t=>({year:t.year,players:t.players.map(r=>({id:r[1]}))})));
const unlockCatalogue=read("data/football_unlocks.json");
const previewCandidates=new Set(unlockCatalogue.placeUnlocks.filter(p=>!String(p.placeRole).includes("national")).flatMap(p=>(p.unlocks||[]).filter(u=>typeof u.targetId==="string").map(u=>u.targetId)));
const previewResults=[];
for(const visits of [[],[club.homePlaceId]]){
  const args={club,players,unlockedPlaceIds:visits,candidateIds:previewCandidates,squadSize:15};
  const ordinaryAccess=resolveClubSquadAccess(args);
  const model=previewUI.buildGlimtHistoricalPreview({...args,ordinaryAccess});
  assert.ok(model);
  assert.equal(model.archive,pool.length);
  assert.equal(model.fixtures.length,3);
  if(visits.length)assert.ok(model.fixtures.every(f=>f.ready));
  assert.equal(previewUI.buildGlimtHistoricalPreview({...args,ordinaryAccess:{...ordinaryAccess,baseSquad:[],clubPoolIds:[]}}),null);
  assert.equal(previewUI.buildGlimtHistoricalPreview({...args,club:{...club,id:"another_club"},ordinaryAccess}),null);
  const doc={createElement(tag){return {tag,dataset:{},children:[],textContent:"",append(...nodes){this.children.push(...nodes);}};}};
  const root={ownerDocument:doc,children:[],append(node){this.children.push(node);}};
  previewUI.renderGlimtHistoricalPreview(root,model);
  assert.equal(root.children.length,1);
  assert.equal(root.children[0].tag,"details");
  assert.equal(root.children[0].children[2].children.length,3);
  previewResults.push({visited:visits.length>0,archive:model.archive,eligible:model.eligible,fixtures:model.fixtures.map(f=>({year:f.year,ready:f.ready,missing:f.missingIds.length}))});
}
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_BROWSER_PREVIEW "+JSON.stringify({cases:previewResults,projectionParity:true,canonicalAccessGuard:true,domSmoke:true,canonicalDataUnchanged:true,note:"Mock DOM smoke test; not an actual browser run."}));

// Test the same public controller the browser uses, independent of league saves.
const exhibition=await import("../src/football-glimt-historical-exhibition.js");
for(const team of fixtureXIs)assert.deepEqual(exhibition.historicalSlotOrder(team.year),team.players.map(r=>r[0]));
const exhibitionContext={players:allCopy,formations:read("data/football_formations.json").formations,tactics:read("data/football_tactics.json").tactics,roles:matchRoles,catalogue,scaling};
const exhibitionBefore=JSON.stringify(allCopy);
const exhibitionModel=previewUI.buildGlimtHistoricalPreview({club,players,unlockedPlaceIds:[club.homePlaceId],ordinaryAccess:resolveClubSquadAccess({club,players,unlockedPlaceIds:[club.homePlaceId]})});
assert.ok(exhibitionModel.fixtures.every(f=>f.ready));
const exhibitionRows=[];
for(const managerYear of [1975,1993,2020])for(const opponentYear of [1975,1993,2020]){
  if(managerYear===opponentYear)continue;
  for(const tacticId of ["wide_fast_433","patient_build_up","direct_second_balls"]){
    const args={...exhibitionContext,model:exhibitionModel,managerYear,opponentYear,tacticId};
    const initial=exhibition.buildHistoricalExhibition(args);
    assert.ok(initial,managerYear+"/"+opponentYear+"/"+tacticId);
    const initialSnapshot=JSON.stringify(initial);
    let game=initial;
    assert.equal(exhibition.stepHistoricalExhibition(game,"invalid"),game);
    for(let block=0;block<4;block++){
      game=exhibition.stepHistoricalExhibition(game);
      assert.equal(game.session.liveMinute,[20,45,70,90][block]);
      assert.equal(game.session.timeline.length,[4,9,14,18][block]);
      if(block<3){
        assert.equal(game.awaitingDecision,true);
        assert.equal(exhibition.stepHistoricalExhibition(game),game);
        assert.equal(exhibition.stepHistoricalExhibition(game,"invalid"),game);
        game=exhibition.stepHistoricalExhibition(game,game.session.events[block].options[0].id);
        assert.equal(game.awaitingDecision,false);
      }
    }
    assert.ok(game.result);
    assert.equal(game.session.decisions.length,3);
    assert.equal(exhibition.stepHistoricalExhibition(game),game);
    assert.equal(JSON.stringify(initial),initialSnapshot);
    assert.equal(exhibition.buildHistoricalExhibition({...args,opponentYear:managerYear}),null);
    assert.equal(exhibition.buildHistoricalExhibition({...args,model:{...exhibitionModel,fixtures:exhibitionModel.fixtures.map(f=>f.year===managerYear?{...f,ready:false}:f)}}),null);
    exhibitionRows.push({managerYear,opponentYear,tacticId,minutes:game.session.liveMinute,score:game.result.score,xg:game.result.expectedGoals});
  }
}
assert.equal(exhibitionRows.length,18);
assert.equal(JSON.stringify(allCopy),exhibitionBefore);
assert.equal(JSON.stringify(players),before);
console.log("HISTORICAL_EXHIBITION_CONTROLLER "+JSON.stringify({matches:exhibitionRows.length,decisions:exhibitionRows.length*3,minutes:exhibitionRows.length*90,invalidChoiceGuard:true,accessGuard:true,canonicalDataUnchanged:true,rows:exhibitionRows}));
