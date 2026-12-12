import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";

export function buildQueue(report) {
  const club=report.clubs.find(c=>c.clubId==="viking");
  assert.ok(club,"Viking missing");
  const rows=report.players.filter(p=>p.clubId==="viking");
  assert.equal(rows.length,club.documentedPool);
  assert.equal(new Set(rows.map(p=>p.playerId)).size,rows.length,"duplicate Viking identity");
  const queue=[];
  let withStrengths=0,withSource=0,baseWithStrengths=0,baseCount=0;
  for(const p of rows){
    assert.ok(typeof p.playerId==="string"&&p.playerId&&typeof p.playerName==="string"&&p.playerName);
    assert.ok(Array.isArray(p.effectiveStrengths)&&Array.isArray(p.naturalPositions)&&Array.isArray(p.usablePositions));
    assert.equal(typeof p.inNoVisitBaseSquad,"boolean");
    assert.equal(typeof p.playable,"boolean");
    const strength=p.effectiveStrengths.length>0;
    const source=Boolean(p.sourceUrl);
    withStrengths+=Number(strength);
    withSource+=Number(source);
    baseCount+=Number(p.inNoVisitBaseSquad);
    baseWithStrengths+=Number(strength&&p.inNoVisitBaseSquad);
    if(strength&&source)continue;
    const priority=!strength?(p.inNoVisitBaseSquad?1:p.playable?2:3):4;
    queue.push({
      playerId:p.playerId,name:p.playerName,era:p.era??null,
      priority,reason:!strength?"missing_individual_strength":"existing_strength_needs_explicit_claim",
      naturalPositions:p.naturalPositions,usablePositions:p.usablePositions,
      existingStrengths:p.effectiveStrengths,clubAffiliationSource:p.clubAffiliationSource??null,
      existingEventSource:p.eventSourceUrl??null,researchLane:p.researchLane??null,
      requiredEvidence:!strength?["identity_and_club","individual_playing_trait","exact_source_locator"]:["individual_playing_trait","exact_source_locator"],
      status:"research_required",publicationAllowed:false
    });
  }
  assert.equal(withStrengths,club.withStrengths);
  assert.equal(withSource,club.withExplicitSourceClaim);
  assert.equal(baseWithStrengths,club.baseWithStrengths);
  assert.equal(baseCount,club.noVisitBaseSquad);
  queue.sort((a,b)=>a.priority-b.priority||(a.playerId<b.playerId?-1:a.playerId>b.playerId?1:0));
  const missing=queue.filter(p=>p.reason==="missing_individual_strength");
  assert.equal(missing.length,club.withoutStrengths);
  return {schema:"viking-evidence-queue-v1",mode:"read-only",registered:rows.length,
    playable:club.playablePool,withStrengths,withExplicitSourceClaim:withSource,
    baseSquad:baseCount,baseWithStrengths,missingStrengths:missing.length,
    missingBaseStrengths:missing.filter(p=>p.priority===1).length,
    existingStrengthsWithoutExplicitClaim:queue.filter(p=>p.priority===4).length,
    queue,canonicalWrite:false,ratingsApproved:false,publicationAllowed:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const source=JSON.parse(execFileSync(process.execPath,["scripts/audit-eliteserien-player-strength-coverage.mjs","--json"],{encoding:"utf8",maxBuffer:32*1024*1024}));
  console.log(JSON.stringify(buildQueue(source),null,2));
}
