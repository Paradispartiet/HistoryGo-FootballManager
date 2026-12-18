# FM AI 10.5 — one-swap team consultation

Manually select one starting slot and an unused active-squad player. Retain the formation, role and tactic. Recalculate both baseline and alternative using the existing team-fit engine (TypeScript if already loaded, otherwise legacy), check exact assignment identity and reject a changed baseline. Compare team-fit score, six tactical metrics, and the existing individual role-fit score. No predicted match result.

Assume 90 minutes per starter and zero for the two hypothetical nonstarters, no substitutions or extra time. Use existing condition projections to count injuries, above-guidance and unknown cases separately. Suppress the XI mean if any projection is unavailable; never aggregate individual injury probabilities. Show documented active promises and observed motivation for swapped players without changing status or assuming match availability. This is a read-only comparison, not a lineup optimizer, neural model or automatic decision. The current game readiness rules remain authoritative.

35 automated checks using real canonical formation/roles/tactic and fictional player profiles; browser scenario tests controls and no save writes. Run `npm run sim:manager-lineup-advisor`. No existing game engine files changed. Stacked with the conversation and portable specialist package to avoid touching parallel game-engine work.
