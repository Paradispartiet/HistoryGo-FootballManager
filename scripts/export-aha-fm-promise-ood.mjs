// FM 9.5: exhaustive unseen promise aggregates, from actual FM engines.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {openPlayerPromise,advancePlayerPromises} from "../src/football-player-promises.js";
import {reviewManagerDecisions} from "../src/football-manager-review.js";

const [priorPath,out]=process.argv.slice(2);
if(!priorPath||!out||process.argv.length!==4)throw Error("Usage: node scripts/export-aha-fm-promise-ood.mjs <prior-corpus.json> <output.json>");
const raw=readFileSync(priorPath),prior=JSON.parse(raw);
assert.equal(prior.format,"fm-aha-promise-curriculum.v1");
assert.equal(prior.mode,"synthetic-only");
assert.equal(prior.sourceCommit,"9ccec38ee72acfe50ff98f91ee3bb9138a6ebb37");
const fields=["targetMinutes","targetMatches","observedMinutes","observedMatches","openedSeason","asOfSeason"];
const key=f=>JSON.stringify(fields.map(k=>f[k]));
const seen=new Set(Object.values(prior.splits).flatMap(ps=>ps.flatMap(p=>p.tasks.map(t=>key(t.facts)))));
const rows=[],novel=new Set(),counts={fulfilled:0,broken:0,active:0,expired:0};
let excluded=0,enumerated=0,engineChecks=0;
const date=(season,week,day=6)=>({season,week,day});
for(const openedSeason of [1,7,33,78]){
  for(const age of [0,1,4]){
    const asOfSeason=openedSeason+age;
    for(let matches=0;matches<=3;matches++){
      // Early fulfillment ends observation. Earlier matches together may have
      // at most 29 minutes; the final match may contribute up to 120.
      const max=matches===0?0:matches===1?120:149;
      for(let minutes=0;minutes<=max;minutes++){
        enumerated++;
        const facts={targetMinutes:30,targetMatches:3,observedMinutes:minutes,observedMatches:matches,openedSeason,asOfSeason};
        const k=key(facts);
        if(seen.has(k)){excluded++;continue;}
        assert.ok(!novel.has(k));novel.add(k);
        const id="ood:"+openedSeason+":"+age+":"+matches+":"+minutes;
        const playerId="fictional-"+id,playerName="Øvingsspiller "+id;
        const thread={id:"inbox:selection:"+playerId,type:"assistant",eventKind:"unused_regular",playerId,playerName,
          deliveredSeason:openedSeason,deliveredWeek:1,deliveredDay:1,resolvedAt:date(openedSeason,1,2),
          resolvedChoiceId:"promise_minutes_30",choices:[{id:"promise_minutes_30"}]};
        let promises=openPlayerPromise([],thread,thread.resolvedAt);
        assert.ok(promises);
        const played=Array(matches).fill(0);
        if(matches){const early=Math.max(0,minutes-120);if(matches>1)played[0]=early;played[matches-1]=minutes-early;}
        let week=2;
        const observations=[];
        // A documented unavailable match must not use one of the promise's three opportunities.
        function observe(available,m){
          const matchId=id+":match:"+week;
          const appearances=[{playerId:"fictional-other",minutes:90},...(m?[{playerId,minutes:m}]:[])];
          promises=advancePlayerPromises(promises,{matchId,
            selectionSnapshot:[{playerId,available,started:false},{playerId:"fictional-other",available:true,started:true}],appearances},
            date(openedSeason,week++)).promises;
          observations.push({available,minutes:m});
        }
        observe(false,0);
        for(const m of played)observe(true,m);
        if(age)promises=advancePlayerPromises(promises,null,date(asOfSeason,1,1)).promises;
        const asOf=age?date(asOfSeason,2,1):date(openedSeason,week+1,1);
        const review=reviewManagerDecisions({inbox:{threads:[thread],playerPromises:promises},playerId,asOf});
        assert.equal(review?.promises?.length,1);
        const p=review.promises[0];
        assert.equal(p.actualMinutes,minutes);
        assert.equal(p.observedAvailableMatches,matches);
        assert.equal(p.opened.season,openedSeason);
        assert.equal(p.targetMinutes,30);
        assert.equal(p.targetMatches,3);
        const expected=minutes>=30?"fulfilled":matches===3?"broken":age>0?"expired":"active";
        assert.equal(p.status,expected);engineChecks+=6;
        counts[p.status]++;
        rows.push({id,facts,observations,label:p.status,group:openedSeason===1?"original_opening_season":"new_opening_season",
          boundary:Math.abs(minutes-30)<=1||matches===0,seasonGap:age});
      }
    }
  }
}
assert.equal(enumerated,5064);
assert.equal(rows.length+excluded,enumerated);
assert.ok(Object.values(counts).every(n=>n>0));
const sourceCommit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
const priorSha256=createHash("sha256").update(raw).digest("hex");
writeFileSync(out,JSON.stringify({format:"fm-aha-promise-ood.v1",mode:"synthetic-only",sourceCommit,priorSourceCommit:prior.sourceCommit,priorSha256,enumerated,excluded,engineChecks,counts,rows},null,2)+"\n",{flag:"wx"});
console.log("FM_PROMISE_OOD "+JSON.stringify({enumerated,excluded,tasks:rows.length,engineChecks,counts,sourceCommit,priorSha256}));
