import { MATCH_MANAGEMENT_V2_CHAPTERS } from "./football-book-match-management-v2.js";

// A completed swap keeps the slot and assigned role, but changes the player.
// Role-fit is not evidence of a position change or a specific lost skill.
export function getSubstitutionReading(entry) {
  if (!entry || !Number.isFinite(entry.minute) || entry.minute < 0 ||
      ![entry.slotId, entry.outPlayerId, entry.inPlayerId, entry.position].every(v => typeof v === "string" && v.trim()) ||
      entry.outPlayerId === entry.inPlayerId || !Number.isFinite(entry.fitDelta) ||
      !["positive", "negative", "neutral"].includes(entry.tone) ||
      !Array.isArray(entry.reasons) || !entry.reasons.length ||
      !Number.isFinite(entry.effects?.xgDeltaFor) || !Number.isFinite(entry.effects?.xgDeltaAgainst)) return null;
  const detail = MATCH_MANAGEMENT_V2_CHAPTERS.find(c => c.id === "v2_substitutions_numbers")
    ?.sourceDetails.find(d => d.id === "v2_substitution_function");
  if (!detail) return null;
  const observation = entry.fitDelta >= 4 ? "Innbytteren har bedre beregnet passform i den eksisterende rollen."
    : entry.fitDelta <= -4 ? "Innbytteren har svakere beregnet passform i den eksisterende rollen."
    : "Byttet har omtrent lik beregnet passform i den eksisterende rollen.";
  return { detail, observation: observation + " Undersøk hvilke funksjoner som må bevares; passform alene avgjør ikke utfallet." };
}
