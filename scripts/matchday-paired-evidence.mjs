import { appendFileSync } from "node:fs";
import assert from "node:assert/strict";
// V86: compact, complete evidence independent of the oversized CI job log.
// The report is sourced from the already-audited paired runs, never a new clock.
export function pairedEvidenceSummary(rows) {
  const expected = [82,83,84,85,87,88].flatMap(v=>["main","v69-variation-a","v69-variation-b"].map(name=>v+":"+name));
  assert.deepEqual(rows.map(r=>r.version+":"+r.name).sort(),expected.sort());
  const cell=v=>String(v??"—").replaceAll("|","\\|").replaceAll("\n"," ");
  const time=s=>Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0");
  const lines=["## Paired match audit V82–V88","","These are audited prefixes, not estimated match times. CI status is separate.",
    "","| Version | Match | Played | Seconds | Actions | Shots | Complete | Blocker | Longest reciprocal run (s) | Total reciprocal time (s) | Unplayed (s) |",
    "|---|---|---:|---:|---:|---:|---|---|---:|---:|---:|"];
  for(const r of rows){
    const q=r.report.quality,s=q.coveredSeconds;
    assert.ok(Number.isFinite(s)&&s>=0&&s<=5400);
    assert.ok(Number.isInteger(q.actions)&&q.actions>=0);
    assert.ok(Number.isInteger(q.shots)&&q.shots>=0);
    assert.equal(Boolean(r.report.complete),s===5400);
    const longest=q.longestReciprocalRun?.durationSeconds??0;
    assert.ok(Number.isFinite(longest)&&longest>=0);
    assert.ok(Number.isFinite(q.reciprocalSeconds)&&q.reciprocalSeconds>=longest&&q.reciprocalSeconds<=s+1e-8);
    lines.push("| V"+r.version+" | "+cell(r.name)+" | "+time(s)+" | "+s.toFixed(6)+" | "+q.actions+" | "+q.shots+" | "+(s===5400?"yes":"no")+" | "+cell(r.report.blocker)+" | "+longest.toFixed(6)+" | "+q.reciprocalSeconds.toFixed(6)+" | "+(5400-s).toFixed(6)+" |");
  }
  lines.push("","### Combined V88 coverage","");
  const latest=rows.filter(r=>r.version===88);
  const total=latest.reduce((n,r)=>n+r.report.quality.coveredSeconds,0);
  lines.push("**"+time(total)+" / 270:00** ("+total.toFixed(6)+" / 16200 seconds)","","### V88 terminal diagnostics","");
  for(const r of latest){
    const {terminal,positions,tail,blocker,quality,fullShapeWindows,supportReplans}=r.report;
    const diagnostic=JSON.stringify({name:r.name,blocker,terminal,positions,tail,quality,fullShapeWindows,supportReplans});
    // Preserve detailed physical witnesses when within GitHub's 1 MiB summary
    // limit; never silently claim a shortened diagnostic is complete.
    const bounded=Buffer.byteLength(diagnostic,"utf8")<=220000?diagnostic:JSON.stringify({name:r.name,blocker,terminal,positions,quality,fullShapeWindows,supportReplans,tailOmitted:"oversize; full original console report retained"});
    lines.push("<details><summary>"+r.name+"</summary>","","```json",bounded,"```","","</details>","");
  }
  return lines.join("\n")+"\n";
}
export function publishPairedEvidence(rows,summaryPath=process.env.GITHUB_STEP_SUMMARY) {
  const summary=pairedEvidenceSummary(rows);
  if(summaryPath){
    appendFileSync(summaryPath,summary,"utf8");
    for(const r of rows.filter(r=>r.version===88)){
      const sec=r.report.quality.coveredSeconds,blocker=String(r.report.blocker??"none");
      const escape=s=>String(s).replaceAll("%","%25").replaceAll("\r","%0D").replaceAll("\n","%0A");
      console.log("::notice title=V88 "+r.name+"::"+escape(sec.toFixed(6)+" / 5400 seconds; blocker="+blocker+"; actions="+r.report.quality.actions+"; shots="+r.report.quality.shots));
    }
  }
  return summary;
}
