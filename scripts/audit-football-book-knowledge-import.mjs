// scripts/audit-football-book-knowledge-import.mjs
// Validates the split Fotballboka knowledge import without touching the tactics engine.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { auditFootballBookMechanisms } from "./audit-football-book-mechanisms.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const indexPath = join(root, "data", "football_book_knowledge_principles.json");
const expectedIndexSchema = "historygo-football-manager.football-book-knowledge-index.v1";
const expectedChunkSchema = "historygo-football-manager.football-book-knowledge-principles.v1";
const validCategories = new Set(["keeper", "forsvar", "press", "bredde", "dybde", "oppbygging", "midtbanekontroll", "angrepsstruktur", "restforsvar", "rolleforståelse", "kampanalyse", "treningsmetodikk"]);
const validPhases = new Set(["attack", "defence", "transition", "set_piece", "general"]);
const requiredFields = ["id", "title", "category", "phase", "summary", "appliesToWeakPoints", "appliesToTrainingAreas", "relatedTags", "coachAdvice", "trainingSession", "tooltipText", "assistantText", "trainingText", "matchReportText", "handbookText"];
const gameTextFields = ["tooltipText", "assistantText", "trainingText", "matchReportText", "handbookText"];
const errors = [];

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    errors.push(`${path}: ${error.message}`);
    return null;
  }
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validatePrinciple(principle, sourceFile, seenIds) {
  const id = principle && principle.id ? principle.id : "<missing id>";
  for (const field of requiredFields) {
    if (!(field in principle)) errors.push(`${sourceFile}:${id}: mangler ${field}`);
  }
  if (!/^[a-z][a-z0-9_]*$/.test(id)) errors.push(`${sourceFile}:${id}: ugyldig id-format`);
  if (seenIds.has(id)) errors.push(`${sourceFile}:${id}: duplikat id`);
  seenIds.add(id);
  if (!validCategories.has(principle.category)) errors.push(`${sourceFile}:${id}: ugyldig category ${principle.category}`);
  if (!validPhases.has(principle.phase)) errors.push(`${sourceFile}:${id}: ugyldig phase ${principle.phase}`);
  for (const field of ["title", "summary", "coachAdvice", "trainingSession", ...gameTextFields]) {
    if (!isNonEmptyString(principle[field])) errors.push(`${sourceFile}:${id}: ${field} må være tekst`);
  }
  if (isNonEmptyString(principle.tooltipText) && principle.tooltipText.split(/[.!?]+/).filter(Boolean).length > 2) {
    errors.push(`${sourceFile}:${id}: tooltipText skal være 1-2 korte setninger`);
  }
  for (const field of ["appliesToWeakPoints", "appliesToTrainingAreas", "relatedTags"]) {
    if (!Array.isArray(principle[field])) errors.push(`${sourceFile}:${id}: ${field} må være array`);
  }
}

const index = readJson(indexPath);
const seenIds = new Set();
let principleCount = 0;

if (index) {
  if (index.schema !== expectedIndexSchema) errors.push(`index: feil schema ${index.schema}`);
  if (!Array.isArray(index.files)) errors.push("index: files må være array");
  for (const file of index.files || []) {
    const chunk = readJson(join(root, file));
    if (!chunk) continue;
    if (chunk.schema !== expectedChunkSchema) errors.push(`${file}: feil schema ${chunk.schema}`);
    if (!Array.isArray(chunk.principles)) errors.push(`${file}: principles må være array`);
    for (const principle of chunk.principles || []) {
      principleCount += 1;
      validatePrinciple(principle, file, seenIds);
    }
  }
  if (principleCount !== index.principlesCount) {
    errors.push(`index: principlesCount=${index.principlesCount}, faktisk=${principleCount}`);
  }
}

// Validate atomic principle provenance and distinguish extraction from motor evidence.
const atomic = readJson(join(root, "docs/football-book-atomic-principles.json"));
if (atomic) {
  if (atomic.schema !== "historygo-football-manager.atomic-football-principles.v1") errors.push("atomic: schema");
  const sourceIds = new Map(), principleIds = new Set(), declared = new Map();
  for (const p of atomic.passages || []) {
    if (!/^(src\/football-book-[a-z0-9-]+\.js)$/.test(p.path) || !/^[a-z][a-z0-9_]*$/.test(p.id)) { errors.push("atomic: invalid source " + p.id); continue; }
    if (sourceIds.has(p.id)) errors.push("atomic: duplicate passage " + p.id);
    sourceIds.set(p.id,p);
    let source;
    try { source = readFileSync(join(root,p.path),"utf8"); } catch { errors.push("atomic: missing file " + p.path); continue; }
    const rx = /"id"\s*:\s*"([^"]+)"\s*,\s*"title"\s*:\s*("(?:[^"\\]|\\.)*")\s*,\s*"text"\s*:\s*("(?:[^"\\]|\\.)*")\s*,\s*"source"\s*:\s*("(?:[^"\\]|\\.)*")/g;
    const found = [...source.matchAll(rx)].filter(m=>m[1]===p.id);
    if (found.length!==1 || JSON.parse(found[0][2])!==p.title || JSON.parse(found[0][3])!==p.text || JSON.parse(found[0][4])!==p.source) errors.push("atomic: changed source; re-review " + p.id);
    if (!Array.isArray(p.principleIds) || p.principleIds.length===0) errors.push("atomic: empty passage " + p.id);
    for (const id of p.principleIds || []) {
      if (declared.has(id)) errors.push("atomic: duplicate source link "+id);
      declared.set(id,p.id);
    }
  }
  for (const p of atomic.entries || []) {
    if (!/^[a-z][a-z0-9_]*$/.test(p.id)||principleIds.has(p.id)) errors.push("atomic: invalid/duplicate principle "+p.id);
    principleIds.add(p.id);
    if (!sourceIds.has(p.sourceId)||declared.get(p.id)!==p.sourceId) errors.push("atomic: missing source link "+p.id);
    for (const k of ["title","topic","condition","action","consequence","acceptanceContrast","note"]) if (!isNonEmptyString(p[k])) errors.push("atomic: missing "+k+" "+p.id);
    if (!["match","training","pedagogy"].includes(p.kind)) errors.push("atomic: kind "+p.id);
    if (!Object.hasOwn(atomic.statusDefinitions||{},p.status)) errors.push("atomic: status "+p.id);
    if (!Array.isArray(p.implementationEvidence)||!Array.isArray(p.dependencies)) errors.push("atomic: evidence fields "+p.id);
    if (p.status==="extracted"&&p.implementationEvidence?.length) errors.push("atomic: extracted principle cannot claim implementation "+p.id);
    if (p.status!=="extracted"&&!p.implementationEvidence?.length) errors.push("atomic: missing stage evidence "+p.id);
  }
  for (const id of declared.keys()) if (!principleIds.has(id)) errors.push("atomic: dangling principle "+id);
  for (const p of atomic.entries || []) for (const id of p.dependencies || []) if (id===p.id||!principleIds.has(id)) errors.push("atomic: invalid dependency "+p.id+" -> "+id);
  auditFootballBookMechanisms(root, atomic, errors);
  console.log("Atomic football principles:", principleIds.size, "from", sourceIds.size, "published passages; no motor coverage claim");
}

console.log("Fotballboka Knowledge Import Audit");
console.log(`Principles: ${principleCount}`);

if (errors.length) {
  console.error("Errors:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log("OK");
