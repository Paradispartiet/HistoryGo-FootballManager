# FM–AHA 9.3 structured evidence curriculum

A fresh, fictional synthetic curriculum: 432 pairs (864 tasks), split by 36 fictional families. Train: 288 pairs; validation/test: 72 each. Test phrasing remains held out. Each example contains both Norwegian prose and typed measurements emitted by the existing game engines, with no answer index, correctness flag or classification status inside the facts object. The separate supervised label remains in the outer task.

Numerical fields include actual engine recommendations and projected load. Numeric equality is intentionally an information-retrieval task, not a claim that a neural network has learned the game formula. Promise facts include observed and target minutes/matches; role followup facts include linked record counts. No live saves, accounts or production changes. Values are simulated.

Run `node scripts/export-aha-fm-structured-curriculum.mjs /tmp/fm-structured.json`.

This is a separate experiment. The 9.2 generator and its pinned corpus remain unchanged. Test families and parameter sequences are new relative to the old corpus; shared synthetic templates and repeated numeric values prevent treating it as an independent general-language benchmark.
