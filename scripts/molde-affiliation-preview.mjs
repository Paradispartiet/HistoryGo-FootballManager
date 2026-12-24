// Shared read-only research helper. Published affiliations are accepted only on an exact match.
import assert from "node:assert/strict";
const canonical = {clubId:"molde",relation:"played_for",status:"squad_profile",source:"belagt"};
export function reconcileMoldeAffiliation(player, record, seen) {
  assert.ok(player && player.id === record.playerId && player.name === record.name, "identity mismatch");
  assert.ok(!seen.has(player.id), "duplicate Molde research record");
  assert.deepEqual(record.affiliation, canonical);
  const found = player.clubAffiliations.filter(a => a.clubId === "molde");
  if (found.length) {
    assert.deepEqual(found, [canonical], "conflicting existing Molde affiliation");
    seen.add(player.id);
    return false;
  }
  player.clubAffiliations.push({...canonical});
  player.clubAffiliations.sort((a,b) => a.clubId < b.clubId ? -1 : a.clubId > b.clubId ? 1 : 0);
  seen.add(player.id);
  return true;
}
