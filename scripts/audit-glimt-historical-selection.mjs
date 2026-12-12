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
