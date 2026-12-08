import { TRANSITIONS_V2_CHAPTERS } from "./football-book-transitions-v2.js";

// Only resolved defensive transitions. No inference of physical formation,
// player tracking, numerical advantage or new match effect.
const EVENTS = new Set(["opp_counter_threat", "opp_counter_second_wave", "modern_transition_threat",
  "rest_counter_test", "rest_counterpress_gap", "press_space_behind"]);
export function getRestDefenceReading(chain) {
  if (chain?.kind !== "defend_counter" || !EVENTS.has(chain.eventId) ||
      chain.scoring !== "existing_decision_only" ||
      !["successful", "broken"].includes(chain.outcome) ||
      chain.side !== (chain.outcome === "successful" ? "for" : "against") ||
      !Array.isArray(chain.steps) || chain.steps.length !== 4 ||
      !chain.steps.every((step, i) => step?.order === i + 1 &&
        typeof step.action === "string" && step.action.trim() &&
        step.result === (chain.outcome === "broken" && i >= 2 ? "countered" : "played")) ||
      !Number.isFinite(chain.existingXgEffect?.for) || !Number.isFinite(chain.existingXgEffect?.against)) return null;
  const detail = TRANSITIONS_V2_CHAPTERS.find(c => c.id === "v2_rest_defence_structures")
    ?.sourceDetails.find(d => d.id === "v2_rest_offensive_marking");
  if (!detail) return null;
  return {
    detail,
    observation: chain.outcome === "successful"
      ? "I den simulerte sekvensen ble kontringen avverget. Første vertikale pasning og rommet bak sikringen er viktige kontrollpunkter."
      : "I den simulerte sekvensen spilte motstanderen forbi sikringen og fikk en farligere angrepssituasjon. Undersøk første pasningsbane og dekning av dybden."
  };
}
