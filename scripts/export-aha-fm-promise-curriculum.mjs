// FM 9.4: promise decision benchmark, not a production inference engine.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {openPlayerPromise,advancePlayerPromises} from "../src/football-player-promises.js";
import {reviewManagerDecisions} from "../src/football-manager-review.js";

const groups={train:48,validation:12,test:12},labels=["fulfilled","broken","active","expired"];
const d=(week,day=6,season=1)=>({season,week,day});
const splits={},ids=new Set();
let n=0;
for(const [split,count] of Object.entries(groups)){
  const pairs=[];
  for(let f=0;f<count;f++){
    const family="promise94-"+split+"-"+(f+1);
    for(let j=0;j<6;j++){
      const serial=n++,playerId="fictional-"+family+"-"+j,name="Øvingsspiller "+family+"-"+(j+1);
      const pairKinds=[[0,1],[1,2],[2,3],[0,3],[0,2],[1,3]][j];
      // Each pair contrasts two statuses with the same available information schema.
      const makeCase=kind=>{
        const thread={id:"inbox:selection:"+playerId,type:"assistant",eventKind:"unused_regular",playerId,playerName:name,
          deliveredSeason:1,deliveredWeek:1,deliveredDay:1,resolvedAt:d(1,2),resolvedChoiceId:"promise_minutes_30",choices:[{id:"promise_minutes_30"}]};
        let promises=openPlayerPromise([],thread,thread.resolvedAt);
        const low=serial%15, short=1+serial%2;
        const played=kind===0?[low,30-low+serial%4,0]:kind===1?[low,serial%7,0]:Array.from({length:short},(_,k)=>(serial+k)%9);
        let week=2;
        const observations=[];
        for(const [i,minutes] of played.entries()){
          if((serial+i)%3===0){
            const matchId=playerId+":unavailable:"+i;
            promises=advancePlayerPromises(promises,{matchId,selectionSnapshot:[{playerId,available:false,started:false},{playerId:"fictional-other",available:true,started:true}],appearances:[{playerId:"fictional-other",minutes:90}]},d(week++)).promises;
            observations.push({matchId,available:false,minutes:0});
          }
          const matchId=playerId+":match:"+i;
          promises=advancePlayerPromises(promises,{matchId,selectionSnapshot:[{playerId,available:true,started:false},{playerId:"fictional-other",available:true,started:true}],appearances:[{playerId:"fictional-other",minutes:90},...(minutes?[{playerId,minutes}]:[])]},d(week++)).promises;
          observations.push({matchId,available:true,minutes});
        }
        const cutoff=kind===3?d(2,1,2):d(week+1,1);
        if(kind===3)promises=advancePlayerPromises(promises,null,d(1,1,2)).promises;
        const review=reviewManagerDecisions({inbox:{threads:[thread],playerPromises:promises},playerId,asOf:cutoff});
        assert.ok(review?.promises?.length===1);
        const p=review.promises[0];assert.equal(p.status,labels[kind]);
        return {facts:{targetMinutes:p.targetMinutes,targetMatches:p.targetMatches,
          observedMinutes:p.actualMinutes,observedMatches:p.observedAvailableMatches,
          openedSeason:p.opened.season,asOfSeason:cutoff.season},
          observations:observations.map(({available,minutes})=>({available,minutes})),
          label:p.status};
      };
      const id=family+":"+j;
      const tasks=pairKinds.map((kind,k)=>{
        const caseId=split+":"+id+":"+k;assert.ok(!ids.has(caseId));ids.add(caseId);
        return {id:caseId,family,...makeCase(kind)};
      });
      assert.notEqual(tasks[0].label,tasks[1].label);
      pairs.push({id,family,tasks});
    }
  }
  splits[split]=pairs;
}
const counts=Object.fromEntries(Object.entries(splits).map(([s,p])=>[s,{pairs:p.length,tasks:p.length*2}]));
assert.deepEqual(counts,{train:{pairs:288,tasks:576},validation:{pairs:72,tasks:144},test:{pairs:72,tasks:144}});
const out=process.argv[2];if(!out||process.argv.length!==3)throw Error("Usage: node scripts/export-aha-fm-promise-curriculum.mjs <output.json>");
const sourceCommit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
writeFileSync(out,JSON.stringify({format:"fm-aha-promise-curriculum.v1",mode:"synthetic-only",sourceCommit,labels,counts,splits},null,2)+"\n",{flag:"wx"});
console.log("FM_AHA_PROMISE_CURRICULUM "+JSON.stringify({sourceCommit,counts}));
