# Coach AI 2.1 – trainer-specific training proposals

Research branch for issues #1006 and #1008. Not connected to play/pause or a
persisted career yet. These are fallible simulations of documented approaches,
not the real coaches' choices, endorsements, or learned model weights.

## Reuse, not replacement

`src/football-coach-dna-training-prototype.js` calls the existing program,
weekly-focus, intensity, exercise-design, readiness, player-condition and
individual-training engines. It neither computes new training effects nor
changes the catalogue. The output is a proposal, not an executed week.

- The canonical engine first ranks all legal program/focus pairs. The coach
  policy chooses only among candidates no more than 8 ranking points from
  the best. The 8-point margin and profile preference order are authored
  experimental parameters, not measurements of either coach.
- Under high fatigue/wear/injury risk (>= 0.7 on a normalized 0–1 risk scale),
  recommend the existing recovery program or request manual review. This is
  a conservative prototype choice, not a medical rule or a new injury model.
- Program/focus locks are honored. If conflicting with each other or the
  load guard, do not propose a change.
- Four existing sessions retain the exact engine duration, intensity and
  fatigueLoad. Hypotheses use the canonical exercise design controls.
  Coach-inspired arrangements are interpretations of the cited principles;
  specific area, direction, and touch settings are not asserted as actual
  historical training routines.
- Individual proposals respect catalogue, staff capacity, existing
  assignments, player locks, injury/return observations, role and
  caller-supplied role-relevant weaknesses. The relative preference for
  role/weakness work is an authored policy, not an observed ranking.
- Missing/ambiguous inputs return a review or insufficient-evidence result.
  Every proposal carries save ID, week and revision; the eventual
  application must enforce all three, pause/lock state, and legal choices
  again before applying via existing commands.

## Reproduce

```sh
node scripts/simulate-coach-dna-policy-prototype.mjs
node scripts/simulate-coach-dna-training-prototype.mjs
```

The test fixture is synthetic. The new script uses the actual repository
programs and training catalogue. In the neutral test, Knutsen chooses
Pressuke (19 canonical load units, intensity 1.57); Eggen chooses
Formasjonstilvenning (12, intensity 1.07). Against high press both choose
the buildup program, and at high squad load both choose recovery.
No games or training sessions were executed.

Next: canonical app-state adapter for actual match fixture and player data,
an atomic proposal/apply checkpoint, round report and browser CI. Keep
evidence about the coaches distinct from coach-inspired game heuristics.
