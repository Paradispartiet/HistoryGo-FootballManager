// Permanent source-depth audit.
//
// Dette laget skal aldri bli en bakdør for modellerte spillerattributter.
// Hver post må være en eksisterende profil uten P1/P2-eierskap, med tom rå
// styrkeliste og en eksplisitt sitert ferdighetsbeskrivelse fra en navngitt
// kilde. Overlayet får bare endre `strengths`.
import assert from "node:assert/strict";
import fs from "node:fs";
import { derivePlayerAttributeIndex, normalizeAttributeCatalogue } from "../src/football-player-attributes.js";
import { sourcedDefensiveReactionSkillsForPlayer } from "../src/football-player-stats.js";
import {
  SOURCE_DEPTH_DOCUMENTED,
  SOURCE_DEPTH_ADDITIONS,
  applySourceDepthAdditionsToPlayer,
  applySourceDepthClaims,
  applySourceDepthClaimsToPlayer
} from "../src/football-player-source-claims-depth.js";
import {
  applyP1SourceClaims,
  getP1HeritageForPlayer
} from "../src/football-player-source-claims-p1.js";
import {
  applyP2SourceClaims,
  getP2SourceRecord
} from "../src/football-player-source-claims-p2.js";

const read = (file) => JSON.parse(fs.readFileSync(new URL(`../data/${file}`, import.meta.url), "utf8"));
const players = read("football_players.json").players;
const validStrengths = new Set(read("football_attributes.json").attributes.map((entry) => entry.id));
const byId = new Map(players.map((player) => [player.id, player]));
const validResearchAttribute = (id, value, source) =>
  validStrengths.has(id) && Number.isInteger(value) && value >= 4 && value <= 20
  && /^https:\/\//.test(source?.evidenceUrl || "")
  && /^https:\/\//.test(source?.comparisonUrl || "")
  && typeof source?.period === "string" && source.period.length > 3
  && typeof source?.rationale === "string" && source.rationale.length >= 20;
const allowedSourceKinds = new Set(["club", "press", "football_editorial", "encyclopedia"]);

let checks = 0;
const ok = (condition, message) => {
  checks += 1;
  assert.ok(condition, message);
};

ok(SOURCE_DEPTH_DOCUMENTED.length > 0, "source-depth-registeret er tomt");
ok(
  new Set(SOURCE_DEPTH_DOCUMENTED.map((entry) => entry.playerId)).size === SOURCE_DEPTH_DOCUMENTED.length,
  "samme spiller står flere ganger i source-depth-registeret"
);

for (const record of SOURCE_DEPTH_DOCUMENTED) {
  const player = byId.get(record.playerId);
  ok(Boolean(player), `${record.playerId}: finnes ikke i canonical spillerkatalog`);
  ok(!getP1HeritageForPlayer(player), `${record.playerId}: tilhører P1 og skal ikke ligge i source-depth`);
  ok(!getP2SourceRecord(player), `${record.playerId}: har P2-post og skal ikke dupliseres i source-depth`);
  ok((player.strengths || []).length === 0, `${record.playerId}: rå styrkeliste må være tom før source-depth`);

  ok(Array.isArray(record.strengths) && record.strengths.length > 0,
    `${record.playerId}: dokumentert post må ha minst én styrke`);
  ok(new Set(record.strengths).size === record.strengths.length,
    `${record.playerId}: duplisert styrketoken`);
  for (const strength of record.strengths) {
    ok(validStrengths.has(strength), `${record.playerId}: ukjent styrketoken ${strength}`);
  }

  ok(/^https:\/\//.test(record.source || ""), `${record.playerId}: kilden må være https`);
  ok(allowedSourceKinds.has(record.sourceKind),
    `${record.playerId}: ukjent sourceKind ${JSON.stringify(record.sourceKind)}`);
  ok(typeof record.claim === "string" && record.claim.length >= 12,
    `${record.playerId}: claim er for kort`);
  ok(/[«"]/.test(record.claim), `${record.playerId}: claim må sitere kilden direkte`);
  ok(typeof record.clubId === "string" && record.clubId.length > 0,
    `${record.playerId}: source-depth-posten må navngi klubben den fordyper`);
  ok(player.clubAffiliations?.some((entry) =>
    entry.clubId === record.clubId && entry.source === "belagt"
  ), `${record.playerId}: mangler kildebelagt klubbtilknytning til ${record.clubId}`);

  const after = applySourceDepthClaimsToPlayer(player);
  for (const [id, value] of Object.entries(record.attributeValues || {})) {
    ok(validResearchAttribute(id, value, record.attributeSources?.[id]),
      `${record.playerId}: tallfestet ferdighet ${id} mangler gyldig verdi eller kilder`);
  }
  if (record.attributeValues) {
    ok(Object.keys(record.attributeSources || {}).length === Object.keys(record.attributeValues).length,
      `${record.playerId}: kildekoblinger og tallverdier er ikke 1:1`);
  }
  assert.deepEqual(after.attributeValues || {}, record.attributeValues || {},
    `${record.playerId}: tallverdiene kom ikke gjennom`);
  
  assert.deepEqual(
    { ...after, strengths: null, attributeValues: null, attributeSources: null },
    { ...player, strengths: null, attributeValues: null, attributeSources: null },
    `${record.playerId}: source-depth endret identitet eller andre spillerfelt`
  );
  assert.deepEqual(after.strengths, [...record.strengths],
    `${record.playerId}: source-depth-styrkene kom ikke gjennom`);
}

// Precedence: eldre canonical claims vinner. Source-depth fyller bare reelle hull.
const beforeDepth = applyP2SourceClaims(applyP1SourceClaims(players));
const afterDepth = applySourceDepthClaims(beforeDepth);
const beforeCount = beforeDepth.filter((player) => (player.strengths || []).length > 0).length;
const afterCount = afterDepth.filter((player) => (player.strengths || []).length > 0).length;
ok(afterCount === beforeCount + SOURCE_DEPTH_DOCUMENTED.length,
  `source-depth skulle øke dokumenterte profiler ${beforeCount} -> ${beforeCount + SOURCE_DEPTH_DOCUMENTED.length}, fikk ${afterCount}`);

const clubsDeepened = [...new Set(SOURCE_DEPTH_DOCUMENTED.map((record) => record.clubId))].sort();

console.log(JSON.stringify({
  ok: true,
  checks,
  documented: SOURCE_DEPTH_DOCUMENTED.length,
  beforeCount,
  afterCount,
  clubsDeepened
}, null, 2));

const copy=JSON.parse(JSON.stringify(players));
const {profiles}=derivePlayerAttributeIndex(copy,{
  catalogue:normalizeAttributeCatalogue(read("football_attributes.json")),roles:read("football_roles.json").roles
});
const effectiveById=new Map(copy.map(p=>[p.id,p]));
ok(new Set(SOURCE_DEPTH_ADDITIONS.map(r=>r.playerId)).size===SOURCE_DEPTH_ADDITIONS.length,"duplicate additions");
for(const record of SOURCE_DEPTH_ADDITIONS){
  const player=byId.get(record.playerId);
  ok(Boolean(player)&&player.strengths.length>0,"addition must target populated existing profile");
  ok(record.strengths.every(k=>validStrengths.has(k)),"valid addition tokens");
  ok(/^https:\/\//.test(record.source)&&allowedSourceKinds.has(record.sourceKind)&&record.claim.includes("«")&&record.careerContext.length>0,"documented addition");
  const after=applySourceDepthAdditionsToPlayer(player);
  assert.deepEqual(after.strengths,[...new Set([...player.strengths,...record.strengths])]);
  assert.deepEqual({...after,strengths:null},{...player,strengths:null});
  assert.deepEqual(applySourceDepthAdditionsToPlayer(after),after);
  for(const skill of record.strengths)assert.equal(profiles[player.id].provenance[skill],"belagt");
  // Defensive reaction verification applies to documented marking claims;
  // non-defensive additions still pass the same provenance and identity guards.
  if (record.strengths.includes("marking")) {
    assert.ok(sourcedDefensiveReactionSkillsForPlayer({...effectiveById.get(player.id),attributes:profiles[player.id]}).includes("marking"));
  }
  for (const skill of record.strengths) {
    assert.ok(effectiveById.get(player.id).strengths.includes(skill), "effective strength missing: "+record.playerId+"/"+skill);
  }
}
console.log("DOCUMENTED_SOURCE_ADDITIONS "+JSON.stringify(SOURCE_DEPTH_ADDITIONS.map(r=>({playerId:r.playerId,skills:r.strengths}))));
