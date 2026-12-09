import { MATCH_MANAGEMENT_V2_CHAPTERS } from "./football-book-match-management-v2.js";

// Interpret only a recorded, resolved open-play second-ball sequence.
// The explanation is not tracking data and never modifies match effects.
const OPEN_PLAY_EVENTS = new Set(["opp_press_second_balls", "cat_second_ball_pressure", "pyramid_second_ball"]);
export function getSecondBallReading(chain) {
  if (chain?.kind !== "second_ball" || !OPEN_PLAY_EVENTS.has(chain.eventId) ||
      chain.scoring !== "existing_decision_only" ||
      !["successful", "broken"].includes(chain.outcome) ||
      chain.side !== (chain.outcome === "successful" ? "for" : "against") ||
      !Array.isArray(chain.steps) || chain.steps.length !== 4 ||
      !chain.steps.every((step, i) => step?.order === i + 1 &&
        typeof step.action === "string" && step.action.trim() &&
        step.result === (chain.outcome === "broken" && i >= 2 ? "countered" : "played")) ||
      !Number.isFinite(chain.existingXgEffect?.for) || !Number.isFinite(chain.existingXgEffect?.against)) return null;
  const detail = MATCH_MANAGEMENT_V2_CHAPTERS.find(c => c.id === "v2_match_countermeasures")
    ?.sourceDetails.find(d => d.id === "v2_countermeasure_buildup");
  if (!detail) return null;
  return {
    detail,
    observation: chain.outcome === "successful"
      ? "I den simulerte sekvensen sikret laget andreballen. En vunnet duell alene er ikke nok til å sikre neste fase."
      : "I den simulerte sekvensen fikk motstanderen andreballen. Undersøk mottaker, støtte rundt nedfallsrommet og sikring ved tap."
  };
}
