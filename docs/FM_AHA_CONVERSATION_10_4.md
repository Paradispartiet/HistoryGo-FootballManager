# FM AI 10.4 — career-scoped conversation

Eight-turn ephemeral conversation tied to the active league save ID. Narrow follow-ups and pronouns retain the last successful subject; explicit names win, group questions and failed/ambiguous questions clear focus. New answers derive from current engine evidence; changes mark prior answers historical. Save changes, backwards dates, inactive league and missing save identity reset context. No network, persistence, free-text generation or automatic gameplay.

Answers combine physical condition, motivation, documented promises and training history, previous-season memory, and team tactics. Explicit minute comparisons use existing engine projections. The bundled trained promise specialist contributes diagnostic agreement/disagreement only; exact motor status remains authoritative. Other domains are deterministic, not newly trained models.

Run `npm run sim:manager-conversation` (42 assertions) and manager-office browser tests. No changes to existing game engines. Real iPad testing and production deployment remain separate requirements.

10.4.1 hardening: parses complete connected minute lists before rejecting more than two proposals, does not confuse Norwegian possessive 'min' with a time unit, combines evidence conflicts for multi-domain questions, and caps per-answer promise detail at twelve records (full history remains available).
