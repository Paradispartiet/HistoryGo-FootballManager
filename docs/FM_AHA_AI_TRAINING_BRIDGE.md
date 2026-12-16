# FM AI 9.0 — AHA Micro training bridge

Produces fictional, engine-derived reasoning cases in the Academy multiple-choice schema (id, text, question, options, correct, overlap_checks). The script reads no game saves, roster, accounts or personal records. It executes the existing FM condition, promise, minutes comparison and retrospective review engines. Every row has a source path. The ten fictional families are partitioned before generation into 6 train, 2 validation and 2 test families; templates remain shared, so this is a controlled transfer diagnostic, not an independent benchmark.

Run from repository root:

```sh
node scripts/export-aha-fm-reasoning.mjs /tmp/fm-aha-corpus.json
```

Expected inventory: 120 train, 40 validation, 40 held-out test cases, five task types. The AHA pilot must use only training prompts for tokenizer learning and weights, validation for checkpoint choice, and test cases for final reporting. It must pin the FM commit, verify source and split metadata, score all answer order permutations and label results synthetic. No production model, deployed endpoint or save-data transfer is authorized by this package.
