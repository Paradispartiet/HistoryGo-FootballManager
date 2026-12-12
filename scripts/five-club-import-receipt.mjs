// Research-only reversible record deltas. No repository writes.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {isDeepStrictEqual as eq} from "node:util";
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const digest=v=>createHash("sha256").update(JSON.stringify(canonical(v))).digest("hex");
function index(rows){
 const out=new Map();
 for(const r of rows){assert.ok(typeof r.id==="string"&&r.id&&!out.has(r.id),"invalid or duplicate ID");out.set(r.id,r);}
 return out;
}
export function buildDelta(before,after){
 const a=index(before),b=index(after),changes=[];
 assert.deepEqual(after.slice(0,before.length).map(r=>r.id),before.map(r=>r.id),"existing order changed");
 for(const r of before){
  assert.ok(b.has(r.id),"deletion forbidden");
  const n=b.get(r.id);
  if(!eq(r,n))changes.push({id:r.id,before:structuredClone(r),after:structuredClone(n)});
 }
 for(const r of after)if(!a.has(r.id))changes.push({id:r.id,before:null,after:structuredClone(r)});
 return {baseHash:digest(before),targetHash:digest(after),baseCount:before.length,targetCount:after.length,changes};
}
export function replay(rows,delta,reverse=false){
 assert.equal(digest(rows),reverse?delta.targetHash:delta.baseHash,"stale input");
 assert.equal(rows.length,reverse?delta.targetCount:delta.baseCount);
 const m=index(structuredClone(rows)),seen=new Set();
 for(const c of delta.changes){
  assert.ok(!seen.has(c.id),"duplicate change");seen.add(c.id);
  assert.ok(c.after&&c.after.id===c.id&&(!c.before||c.before.id===c.id),"identity mismatch");
  const expected=reverse?c.after:c.before,next=reverse?c.before:c.after;
  assert.deepEqual(m.get(c.id)??null,expected,"precondition mismatch");
  if(next===null)m.delete(c.id);else m.set(c.id,structuredClone(next));
 }
 const output=[...m.values()];
 assert.equal(output.length,reverse?delta.baseCount:delta.targetCount);
 assert.equal(digest(output),reverse?delta.baseHash:delta.targetHash,"target hash mismatch");
 return output;
}
export function buildReceipt({baseRevision,originalPlayers,finalPlayers,originalClubs,finalClubs,inputs}){
 assert.match(baseRevision,/^[a-f0-9]{40}$/);
 const players=buildDelta(originalPlayers,finalPlayers),clubs=buildDelta(originalClubs,finalClubs);
 for(const c of clubs.changes){
  assert.ok(c.before,"new club forbidden");
  assert.deepEqual({...c.after,playerPoolSize:c.before.playerPoolSize,playablePlayerPoolSize:c.before.playablePlayerPoolSize},c.before,"non-pool club field changed");
 }
 for(const [original,final,delta] of [[originalPlayers,finalPlayers,players],[originalClubs,finalClubs,clubs]]){
  const applied=replay(original,delta);assert.deepEqual(applied,final);
  assert.deepEqual(replay(applied,delta,true),original);
  if(delta.baseHash!==delta.targetHash)assert.throws(()=>replay(applied,delta),/stale input/);
 }
 const receipt={schema:"five-club-research-import-receipt-v1",mode:"research_only",baseRevision,
  inputs:structuredClone(inputs),players,clubs,roundTripVerified:true,canonicalWrite:false,publicationAllowed:false};
 return {...receipt,receiptHash:digest(receipt)};
}
