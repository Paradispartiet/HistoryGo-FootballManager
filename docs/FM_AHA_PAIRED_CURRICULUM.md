# FM–AHA 9.2 paired curriculum

Engine-derived fictional pairs covering return advice, projected load, promises (fulfilled/broken/active) and training followups. Each pair holds question and answer options fixed but changes the engine evidence and correct answer. Partitioned by 24 fictional families before generation: 192 train pairs, 48 validation pairs, 48 test pairs. Test passages and questions use a distinct wording template. This is still an authored synthetic test, not an independent benchmark. No prior 9.1 contrast exam questions are used in training. No live save or production game changes.

Run `node scripts/export-aha-fm-paired-curriculum.mjs /tmp/fm-paired.json`.
