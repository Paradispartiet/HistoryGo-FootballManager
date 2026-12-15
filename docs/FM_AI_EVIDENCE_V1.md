# FM AI 8.0 — evidence adapter

First increment, not a trained model or user-facing assistant. Reads caller-supplied game snapshots and reuses existing engines. No storage, model API, gameplay changes or automatic decisions. Explicitly separates simulation from real player assessments.

- Physical: source engine minutes, overload/relapse risk and reasons; missing/duplicate records abstain. Contact injuries are not predicted by this risk value.
- Psychology: minimum three prior match observations; excludes same-day and future matches; uses existing trust, personality, motivation and promise logic.
- Career: prior-season memory only, not current trust.
- Tactics: complete measured lineup, engine-derived strength and lowest measured dimension; no universal optimal tactic claimed.
- Recommendations: priority orders physical eligibility ahead of psychology and tactics. Evidence is structured for later AHA AI integration, with explicit limitations. No new game mechanics.

Run `npm run sim:manager-evidence`. Next increment: integrate live game snapshots and a read-only manager UI, then connect AHA AI with validated structured answers and manager confirmation for any action.
