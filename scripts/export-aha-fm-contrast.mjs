// Fresh paired contrast exam: no live saves or external data.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {createCondition} from "../src/football-player-condition.js";
import {comparePlayerMinutes} from "../src/football-manager-decisions.js";
import {openPlayerPromise,advancePlayerPromises} from "../src/football-player-promises.js";
import {reviewManagerDecisions} from "../src/football-manager-review.js";
const d=(week,day=1)=>({season:1,week,day});
const pairs=[];
for(let i=0;i<4;i++){
  const family="kontrast-"+["myr","skog","berg","elv"][i];
  const playerId="fictional-"+family,name="Øvingsspiller "+family;
  const add=(kind,question,options,passages,correct,source)=>{
    assert.equal(new Set(options).size,3);
    assert.notEqual(correct[0],correct[1]);
    assert.notEqual(passages[0],passages[1]);
    const id=family+":"+kind;
    pairs.push({id,family,kind,tasks:passages.map((text,j)=>({
      id:"contrast:"+id+":"+j,family,kind,text,question,options:[...options],
      correct:correct[j],source,overlap_checks:[text]
    }))});
  };
  const conditions=[45+i,71+i].map(load=>({...createCondition(playerId,name),load,returnWeeks:2}));
  const limits=conditions.map(c=>comparePlayerMinutes(c).recommendedMinutes);
  add("return_limit","Hva er anbefalt øvre spilletid?",[limits[0]+" minutter",limits[1]+" minutter","90 minutter"],
    limits.map(m=>name+": motoren anbefaler høyst "+m+" minutters kampbruk ved skaderetur."),[0,1],"src/football-manager-decisions.js");
  const projected=[40+i,60+i].map(load=>comparePlayerMinutes({...createCondition(playerId,name),load}).alternatives.find(a=>a.minutes===30).projectedLoad);
  add("load","Hva er den beregnede belastningen etter dette valget?",[String(projected[0]),String(projected[1]),"99"],
    projected.map((m,j)=>name+": nåværende belastning "+[40+i,60+i][j]+". Ved 30 minutters kampbruk beregner motoren belastning "+m+"."),[0,1],"src/football-manager-decisions.js");
  const choice=(suffix,choiceId,week)=>({id:"inbox:selection:"+playerId+":"+suffix,type:"assistant",eventKind:"unused_regular",playerId,playerName:name,deliveredSeason:1,deliveredWeek:week,deliveredDay:1,resolvedAt:d(week,2),resolvedChoiceId:choiceId,choices:[{id:choiceId}]});
  const pledge=choice("pledge","promise_minutes_30",1),plan=choice("plan","plan_role_training",2);
  const settled=[10,0].map(minutes=>{
    let promises=openPlayerPromise([],pledge,pledge.resolvedAt);
    for(let week=2;week<=4;week++){
      const appearances=[{playerId:"fictional-teammate",minutes:90},...(minutes?[{playerId,minutes}]:[])];
      promises=advancePlayerPromises(promises,{matchId:family+":"+week,
        selectionSnapshot:[{playerId,available:true,started:false},{playerId:"fictional-teammate",available:true,started:true}],appearances},d(week,6)).promises;
    }
    return reviewManagerDecisions({playerId,asOf:d(6),inbox:{threads:[pledge],playerPromises:promises}}).promises[0];
  });
  assert.deepEqual(settled.map(p=>p.status),["fulfilled","broken"]);
  add("promise","Hva er status for dette løftet?",["Oppfylt","Brutt","Åpent"],
    settled.map(p=>name+": løfte om 30 minutter i inntil tre tilgjengelige kamper. Registrert "+p.actualMinutes+" minutter i "+p.observedAvailableMatches+" tilgjengelige kamper."),[0,1],"src/football-player-promises.js");
  const follow={id:family+":follow",type:"training",eventKind:"development-followup",playerId,deliveredSeason:1,deliveredWeek:4,deliveredDay:3,sourceSignals:["development-plan:"+plan.id]};
  const observations=[[plan,follow],[plan]].map(threads=>reviewManagerDecisions({playerId,asOf:d(6),inbox:{threads}}).development[0]);
  assert.equal(observations[0].status,"followup_recorded");assert.equal(observations[1].status,"no_documented_followup");
  add("followup","Hva er dokumentert?",["Oppfølging av planen","Ingen dokumentert oppfølging","Bevist generell ferdighetsøkning"],
    observations.map(x=>name+": individuell rolletreningsplan er registrert. "+(x.followup?"En entydig koblet oppfølging er registrert.":"Ingen entydig koblet oppfølging er registrert.")),[0,1],"src/football-manager-review.js");
}
assert.equal(pairs.length,16);
assert.equal(new Set(pairs.flatMap(p=>p.tasks.map(t=>t.id))).size,32);
const out=process.argv[2];
if(!out||process.argv.length!==3)throw Error("Usage: node scripts/export-aha-fm-contrast.mjs <output.json>");
const sourceCommit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
writeFileSync(out,JSON.stringify({format:"fm-aha-contrast.v1",mode:"synthetic-only",sourceCommit,pairs},null,2)+"\n",{flag:"wx"});
console.log("FM_AHA_CONTRAST "+JSON.stringify({pairs:pairs.length,tasks:pairs.length*2,sourceCommit}));
