# FM AI 8.0 — evidence adapter

First increment, not a trained model or user-facing assistant. Reads caller-supplied game snapshots and reuses existing engines. No storage, model API, gameplay changes or automatic decisions. Explicitly separates simulation from real player assessments.

- Physical: source engine minutes, overload/relapse risk and reasons; missing/duplicate records abstain. Contact injuries are not predicted by this risk value.
- Psychology: minimum three prior match observations; excludes same-day and future matches; uses existing trust, personality, motivation and promise logic.
- Career: prior-season memory only, not current trust.
- Tactics: complete measured lineup, engine-derived strength and lowest measured dimension; no universal optimal tactic claimed.
- Recommendations: priority orders physical eligibility ahead of psychology and tactics. Evidence is structured for later AHA AI integration, with explicit limitations. No new game mechanics.

Run `npm run sim:manager-evidence`. Next increment: integrate live game snapshots and a read-only manager UI, then connect AHA AI with validated structured answers and manager confirmation for any action.

## 8.1 office integration

The active league office now supplies the current roster, conditions, inbox, club-week date and tactical fit. Advice is an expandable, read-only briefing. Missing physical records are counted separately. No advice is rendered outside the active league season. The existing office simulation adds 12 checks for the briefing model. Browser verification of the new panel is still required.

## 8.2 interactive questions

The active inbox now hosts the expandable briefing instead of the hidden legacy office. Topic and player selectors filter the same evidence snapshot without side effects. Tactics remains a team question. Missing evidence and unsupported queries are explicit. 12 additional model checks and a browser scenario are included. No free-text model inference yet.

## 8.3 Norwegian free-text pilot

A bounded question interpreter maps Norwegian text to existing evidence queries. Full names and unambiguous aliases, explicit player selection, one-step pronoun follow-up, multiple topics and refusal on unknown/ambiguous scope are supported. No LLM, action execution or forecasting. Follow-up scope lives only inside the currently rendered panel. Twenty-five parser checks and a browser interaction test are included. This is a stacked development branch so 8.2 can complete CI independently.

## 8.4 minute counterfactuals

Read-only alternatives for zero, 30, 60, 90 and engine-recommended minutes. Calls the existing match-load, return-to-play, injury-risk and workload-trust engines, not parallel formulas. No injury draw, real-person assessment, match outcome or recovery claim. Ineligible injured-player options never receive projected performance. Adds 22 unit assertions and a browser scenario. Also disambiguates 8.3's two live regions with dedicated selectors; leaves unrelated matchday tests untouched.

## 8.5 retrospective evidence review

Reads the last recorded return-to-play exposure, explicitly linked and dated playing-time promises, and role-training followups. Promise outcomes are recomputed from only observations before the review date. Duplicate or mismatched IDs are rejected. Undated physical exposure is explicitly undated; no claim about causing an injury or an assistant recommendation being seen. Missing followup is not proof of failure. No save writes, gameplay changes, or language-model training. Adds 27 unit checks plus a browser scenario. Stacked separately while 8.3–8.4 CI runs.
