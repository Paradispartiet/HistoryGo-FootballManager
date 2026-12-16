// FM 7.4.4: collective simulated motivation, with explicit coverage and no new gameplay effects.
import { getSimulatedPersonality } from "./football-player-personality.js";
import { getPlayerTrust } from "./football-player-trust.js";
import { promiseTrustAdjustment } from "./football-player-promises.js";
import { getPlayerMotivation } from "./football-player-motivation.js";

export function summarizeCollectiveMotivation(squad, history, threads, promises, date) {
  if (!Array.isArray(squad) || !squad.length || squad.some(p => typeof p?.id !== "string" || !p.id.trim()) ||
      new Set(squad.map(p => p.id)).size !== squad.length) return null;
  const observed = [];
  for (const p of squad) {
    const profile = getSimulatedPersonality(p.id);
    const trust = getPlayerTrust(threads,p.id,date);
    if (!profile || !trust) continue;
    const score = trust.score + promiseTrustAdjustment(promises,p.id,date,profile.traits.patience);
    const state = getPlayerMotivation(history,p.id,date,profile.traits,score);
    if (state && state.observations >= 3) observed.push(state);
  }
  if (observed.length < 5 || observed.length * 2 < squad.length) return null;
  const concerned = observed.filter(p => p.band === "concerned").length;
  const motivated = observed.filter(p => p.motivation >= 60).length;
  const band = concerned * 3 >= observed.length ? "role-pressure" :
    concerned > 0 ? "mixed" : motivated * 2 >= observed.length ? "motivated" : "steady";
  return {version:1,source:"simulation",squadSize:squad.length,observed:observed.length,concerned,motivated,band};
}

export function collectiveReport(profile) {
  if (!profile) return [];
  const lines = ["Individuell oppfølging har tilstrekkelig kampgrunnlag for "+profile.observed+" av "+profile.squadSize+" spillere i valgt tropp."];
  if (profile.band === "role-pressure") lines.push("Den simulerte modellen gir signal om flere uavklarte spillersituasjoner. Vurder private samtaler om roller og forventninger før en felles beskjed.");
  else if (profile.band === "mixed") lines.push("Modellen gir ulike signaler i spillergruppen. Vurder individuelle avklaringer fremfor å behandle alle likt.");
  else if (profile.band === "motivated") lines.push("Modellen gir signal om god arbeidsmotivasjon hos flere av de observerte spillerne.");
  else lines.push("Modellen gir ikke noe tydelig felles motivasjonssignal i det observerte utvalget.");
  lines.push("Dette er simulerte signaler, ikke bevis på konflikt eller faktiske følelser.");
  return lines;
}
