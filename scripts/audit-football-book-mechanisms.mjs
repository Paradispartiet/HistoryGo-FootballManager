// Validate consolidation without running or altering the match engine.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
export function auditFootballBookMechanisms(root, atomic, errors) {
  const p=join(root,"docs/football-book-mechanism-contracts.json");
  let reg;try{reg=JSON.parse(readFileSync(p,"utf8"));}catch(e){errors.push("mechanisms: "+e.message);return;}
  if(reg.schema!=="historygo-football-manager.football-book-mechanism-contracts.v1")errors.push("mechanisms: schema");
  const entries=new Map((atomic.entries||[]).map(e=>[e.id,e])),seen=new Map(),mids=new Set(),owner=new Map();
  for(const m of reg.contracts||[]){
    if(!/^[a-z][a-z0-9_]*$/.test(m.id)||mids.has(m.id))errors.push("mechanisms: duplicate/invalid id "+m.id);
    mids.add(m.id);
    if(!["match","training","pedagogy"].includes(m.kind)||m.status!=="proposed_contract_not_runtime_verified")errors.push("mechanisms: invalid stage "+m.id);
    for(const k of ["title","inputs","decision","output","acceptanceContrast","nonDuplicationGuard"])if(typeof m[k]!=="string"||!m[k].trim())errors.push("mechanisms: empty "+k+" "+m.id);
    if(!Array.isArray(m.principleIds)||!m.principleIds.length)errors.push("mechanisms: empty principles "+m.id);
    for(const id of m.principleIds||[]){const e=entries.get(id);if(!e||e.kind!==m.kind||seen.has(id))errors.push("mechanisms: unknown, wrong kind or duplicate "+id);seen.set(id,m.id);owner.set(id,m.id);}
    for(const path of [...(m.candidatePaths||[]),...(m.candidateRegressionScripts||[])])if(!/^(src|scripts)\/[a-zA-Z0-9_.-]+$/.test(path)||!existsSync(join(root,path)))errors.push("mechanisms: missing candidate "+path);
    for(const path of m.mainOnlyRegressionScripts||[])if(!/^scripts\/[a-zA-Z0-9_.-]+$/.test(path)||m.candidateRegressionScripts.includes(path))errors.push("mechanisms: invalid main-only candidate "+path);
    const expected=(m.principleIds||[]).flatMap(id=>(entries.get(id)?.implementationEvidence||[]).map(ev=>({principleId:id,...ev})));
    if(JSON.stringify(m.existingEvidence)!==JSON.stringify(expected))errors.push("mechanisms: evidence drift "+m.id);
  }
  for(const id of entries.keys())if(!seen.has(id))errors.push("mechanisms: missing principle "+id);
  for(const m of reg.contracts||[]){const links=[...new Set((m.principleIds||[]).flatMap(id=>(entries.get(id)?.dependencies||[]).map(d=>owner.get(d))).filter(x=>x!==m.id))].sort();if(JSON.stringify(links)!==JSON.stringify(m.crossMechanismDependencies))errors.push("mechanisms: dependency drift "+m.id);}
  const visiting=new Set(),visited=new Set();function visit(id){if(visited.has(id))return;if(visiting.has(id)){errors.push("atomic: cycle "+id);return;}visiting.add(id);for(const d of entries.get(id)?.dependencies||[])if(entries.has(d))visit(d);visiting.delete(id);visited.add(id);}for(const id of entries.keys())visit(id);
  const cov=JSON.parse(readFileSync(join(root,"docs/football-book-tactical-coverage.json"),"utf8"));
  const reviewed=new Set((atomic.passages||[]).map(p=>p.id)),remaining=cov.entries.filter(e=>!reviewed.has(e.id));
  if(atomic.inventory?.total!==cov.entries.length||atomic.inventory?.reviewed!==cov.entries.length-remaining.length||atomic.inventory?.remaining!==remaining.length)errors.push("atomic: stale inventory totals");
  const rest=(atomic.inventory?.remainingByChapter||[]).flatMap(x=>x.ids).sort();if(JSON.stringify(rest)!==JSON.stringify(remaining.map(e=>e.id).sort()))errors.push("atomic: stale inventory remaining IDs");
  console.log("Mechanism contracts:",mids.size,"primary assignments:",seen.size,"no runtime coverage claim");
}
