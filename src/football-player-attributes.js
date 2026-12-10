import * as base from "./football-player-attributes-base.js";
import {
  applyP1SourceClaims,
  applyP1SourceClaimsToPlayer,
  P1_EXISTING_ROLE_CORRECTIONS,
  P1_ROLE_FIELDS
} from "./football-player-source-claims-p1.js";
import {
  applyP2SourceClaims,
  applyP2SourceClaimsToPlayer
} from "./football-player-source-claims-p2.js";
import {
  applySourceDepthClaims,
  applySourceDepthClaimsToPlayer,
  applySourceDepthAdditions,
  applySourceDepthAdditionsToPlayer
} from "./football-player-source-claims-depth.js";

// Precedence er provenance, ikke kvalitetsscore: P1 først, så P2, så senere
// source-depth fyller tomme styrkelister; eksplisitte tillegg kan kun
// utvide en eksisterende styrkeliste, aldri overstyre tidligere claims.
const applySourceClaims = (players) =>
  applySourceDepthAdditions(applySourceDepthClaims(applyP2SourceClaims(applyP1SourceClaims(players))));
const applySourceClaimsToPlayer = (player) =>
  applySourceDepthAdditionsToPlayer(applySourceDepthClaimsToPlayer(applyP2SourceClaimsToPlayer(applyP1SourceClaimsToPlayer(player))));

export const PLAYER_ATTRIBUTES_VERSION = base.PLAYER_ATTRIBUTES_VERSION;
export const ATTRIBUTE_SCALE = base.ATTRIBUTE_SCALE;
export const normalizeAttributeCatalogue = base.normalizeAttributeCatalogue;
export const resolveAttributeToken = base.resolveAttributeToken;
export const splitRoleRequirements = base.splitRoleRequirements;
export const classCeilingFactor = base.classCeilingFactor;
export const describePositionDemands = base.describePositionDemands;
export const calculateRoleAttributeFit = base.calculateRoleAttributeFit;

function synchronizeSourceClaims(players) {
  if (!Array.isArray(players)) return [];
  const effective = applySourceClaims(players);
  for (let index = 0; index < players.length; index += 1) {
    const sourceStrengths = effective[index]?.strengths;
    if (!Array.isArray(sourceStrengths)) continue;
    const currentStrengths = Array.isArray(players[index]?.strengths) ? players[index].strengths : [];
    if (JSON.stringify(currentStrengths) !== JSON.stringify(sourceStrengths)) {
      players[index].strengths = [...sourceStrengths];
    }
    // Correct two source-verified P1 roles in the in-memory runtime index.
    // The raw catalog remains untouched; do not infer skills from the roles.
    if (P1_EXISTING_ROLE_CORRECTIONS.some((record) => record.playerId === players[index]?.id)) {
      for (const field of P1_ROLE_FIELDS) players[index][field] = effective[index][field];
    }
    // As for strengths, reuse the existing P1/P2/depth precedence instead of
    // building another source layer. The original catalogue stays untouched.
    if (effective[index]?.attributeValues) {
      players[index].attributeValues = { ...effective[index].attributeValues };
      players[index].attributeSources = { ...effective[index].attributeSources };
    }
  }
  return players;
}

export function derivePlayerAttributes(player, options = {}) {
  return base.derivePlayerAttributes(applySourceClaimsToPlayer(player), options);
}

export function buildAttributeScaling(players, options = {}) {
  return base.buildAttributeScaling(applySourceClaims(players), options);
}

export function derivePlayerAttributeIndex(players, options = {}) {
  return base.derivePlayerAttributeIndex(synchronizeSourceClaims(players), options);
}


// Explicit, non-publishing import rehearsal. Keep the existing public runtime
// derivation unchanged until a versioned calibration and evidence are approved.
// Accept only raw identity/affiliation inputs; normal source precedence runs
// first, and candidate additions may extend (never replace) the effective list.
export function previewPlayerAttributeImport(players, {
  catalogue, roles = [], referenceScaling, candidateAdditions = new Map()
} = {}) {
  if (!Array.isArray(players) || !catalogue) throw new TypeError("Missing preview inputs");
  if (!(candidateAdditions instanceof Map)) throw new TypeError("Candidate additions must be a Map");
  if (!Number.isFinite(referenceScaling?.low) || !Number.isFinite(referenceScaling?.high)
    || referenceScaling.high <= referenceScaling.low
    || !Number.isFinite(referenceScaling.classBand?.low)
    || !Number.isFinite(referenceScaling.classBand?.high)
    || referenceScaling.classBand.high < referenceScaling.classBand.low) {
    throw new TypeError("A valid explicit reference calibration is required");
  }
  const effective = synchronizeSourceClaims(structuredClone(players));
  const byId = new Map(effective.map(p => [p.id, p]));
  if (byId.size !== effective.length) throw new Error("Duplicate preview identity");
  for (const [id, strengths] of candidateAdditions) {
    const player = byId.get(id);
    if (!player || !Array.isArray(strengths) || strengths.some(s => !base.resolveAttributeToken(catalogue, s))) {
      throw new Error("Invalid candidate addition: " + id);
    }
    player.strengths = [...new Set([...(player.strengths || []), ...strengths])];
  }
  const profiles = Object.fromEntries(effective.map(player => [
    player.id, base.derivePlayerAttributes(player, { catalogue, roles, scaling: referenceScaling })
  ]));
  return { mode: "research-preview", publicationAllowed: false, players: effective, profiles };
}
