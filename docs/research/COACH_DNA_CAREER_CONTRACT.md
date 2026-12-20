# Coach AI career integration contract

Coach profiles are deterministic, source-inspired **authored hypotheses**, not learned weights or exact reproductions of real coaches. Existing football engines own all effects.

- The manager opts into a career trainer in the office or matchday workspace. Selection is tied to the active league save. Secondary modes never inherit it.
- A preparation proposal is bound to the current ordinary league fixture, season, week, phase, selected profile and revision. It uses current unlocked squad, conditions and existing canonical analysis/training/fit models. Unknown conditions are not interpreted as healthy.
- Analysis, training and match preparation expose only their legal actions. Existing analysis, training program, focus and individual assignments are not overwritten. XI selection retains formation and assigned roles, and the canonical portfolio bounds search to two player changes. Strategy uses the current plan's intensity ceiling; only the explicit modern 4-3-3 catalogue alias is adapted.
- Proposals do not write game state. The app verifies the unchanged save snapshot, recomputes the proposal, and applies one approved action via existing handlers or canonical state setters. Existing week progression and effects still run; no phase skipping or parallel reward calculation. The stale-tab check is best effort, not a transaction lock.
- Accepted choices are recorded once per fixture and preparation category (bounded history, 60 entries), frozen into that fixture's match session and retained in its report. AI-selected training focus must not train the human choice register.
- A selected career trainer carries into the live adviser only if the existing fine-clock pilot validates. Manual control may resume at any supported pause.
- The pilot is an assisted workflow, not automatic management of the calendar, physical training execution, recruitment, finance or a self-learning model. Exercise design proposals remain read-only.
