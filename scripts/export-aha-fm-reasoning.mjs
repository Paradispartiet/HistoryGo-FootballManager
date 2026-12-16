// FM -> AHA Micro: synthetic, engine-derived reasoning corpus. No real save input.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {createCondition,applyMatchLoad,applyMatchWorkloadReactions} from "../src/football-player-condition.js";
import {openPlayerPromise,advancePlayerPromises} from "../src/football-player-promises.js";
import {comparePlayerMinutes} from "../src/football-manager-decisions.js";
import {reviewManagerDecisions} from "../src/football-manager-review.js";

const splits={train:["fjord","ås","vik","mark","strand","hei"],validation:["sund","dal"],test:["øy","nes"]};
const sources=["src/football-player-condition.js","src/football-player-promises.js","src/football-manager-decisions.js","src/football-manager-review.js"];
const date=(week,day=1)=>({season:1,week,day});
const counts={};
const seenIds=new Set(),seenText=new Set(),seenFamilies=new Set();
function build(){
  const groups={};let serial=0;
  for(const [split,families] of Object.entries(splits)){
    const out=[];
    for(const family of families){
      assert.ok(!seenFamilies.has(family));seenFamilies.add(family);
      for(let i=0;i<4;i++){
        const n=serial++,playerId="synthetic-"+family+"-"+i,playerName="Øvingsspiller "+family+" "+(i+1);
        const condition={...createCondition(playerId,playerName),load:43+n,returnWeeks:i%2+1,consecutiveFullMatches:i};
        const intensity=[0.8,1,1.2,1.3][i];
        const comparison=comparePlayerMinutes(condition,{intensity});
        assert.ok(comparison);
        const played=[{playerId,minutes:[0,30,60,90][i]}].filter(p=>p.minutes>0);
        const settled=applyMatchWorkloadReactions([condition],applyMatchLoad([condition],{played,intensity}),{played,activePlayerIds:[playerId],intensity})[0];
        const choice=(suffix,choiceId,week)=>({id:"inbox:selection:"+playerId+":"+suffix,type:"assistant",eventKind:"unused_regular",playerId,playerName,
          deliveredSeason:1,deliveredWeek:week,deliveredDay:1,resolvedAt:date(week,2),resolvedChoiceId:choiceId,choices:[{id:choiceId}]});
        const pledge=choice("promise","promise_minutes_30",1),plan=choice("plan","plan_role_training",2);
        let promises=openPlayerPromise([],pledge,pledge.resolvedAt);
        const mins=[[0,0,0],[10,10,10],[15,0,0],[30,0,0]][(i+n%3)%4];
        for(let j=0;j<3;j++){
          const appearances=[{playerId:"synthetic-other",minutes:90},...(mins[j]?[{playerId,minutes:mins[j]}]:[])];
          promises=advancePlayerPromises(promises,{matchId:playerId+"-m"+j,
            selectionSnapshot:[{playerId,started:false,available:true},{playerId:"synthetic-other",started:true,available:true}],appearances},date(j+2,6)).promises;
        }
        const follow={id:"follow-"+playerId,type:"training",eventKind:"development-followup",playerId,deliveredSeason:1,deliveredWeek:4,deliveredDay:3,sourceSignals:["development-plan:"+plan.id]};
        const review=reviewManagerDecisions({playerId,asOf:date(6),condition:settled,inbox:{threads:[pledge,plan,...(n%2?[follow]:[])],playerPromises:promises}});
        assert.ok(review?.medical&&review.promises.length===1&&review.development.length===1);
        const add=(kind,text,question,options,correct,source)=>{
          const id=split+":"+family+":"+i+":"+kind;
          assert.ok(!seenIds.has(id));seenIds.add(id);
          assert.ok(!seenText.has(text+"\n"+question));seenText.add(text+"\n"+question);
          assert.equal(new Set(options).size,3);assert.ok(correct>=0&&correct<3);
          out.push({id,family,kind,text,question,options,correct,overlap_checks:[text],source});
        };
        const rec=comparison.recommendedMinutes;
        const other=[0,15,30,45,60,90].filter(x=>x!==rec).slice(0,2);
        add("return_limit",playerName+": motoren anbefaler høyst "+rec+" minutters kampbruk ved skaderetur.",
          "Hva er anbefalt øvre spilletid?",[rec,...other].map(m=>m+" minutter"),0,sources[2]);
        const at60=comparison.alternatives.find(a=>a.minutes===60);
        const projected=at60.projectedLoad;
        add("load",playerName+": nåværende belastning "+condition.load+". Ved 60 minutters kampbruk beregner motoren belastning "+projected+".",
          "Hva er den beregnede belastningen etter dette valget?",[String(projected),String(projected===100?99:Math.min(100,projected+1)),String(Math.max(0,projected-2))],0,sources[2]);
        const p=review.promises[0];
        add("promise",playerName+": løfte om 30 minutter i inntil tre tilgjengelige kamper. Registrert "+p.actualMinutes+" minutter i "+p.observedAvailableMatches+" tilgjengelige kamper.",
          "Hva er status for dette løftet?",["Oppfylt","Brutt","Åpent"],["fulfilled","broken","active"].indexOf(p.status),sources[1]);
        const m=review.medical;
        add("causality",playerName+": anbefalt "+m.recommendedMinutes+" minutter ved retur, faktisk "+m.actualMinutes+" minutter. Ingen datert sammenheng med en senere skade er dokumentert.",
          "Hva kan vi slutte om årsaken til en eventuell skade?",["Årsaken er ikke dokumentert","Spilletiden beviser årsaken","Manageren kan ikke påvirke belastning"],0,sources[3]);
        const dev=review.development[0];
        add("followup",playerName+": individuell rolletreningsplan er registrert. "+(dev.followup?"En entydig koblet oppfølging er registrert.":"Ingen entydig koblet oppfølging er registrert."),
          "Hva er dokumentert?",["Oppfølging av planen","Ingen dokumentert oppfølging","Bevist generell ferdighetsøkning"],dev.followup?0:1,sources[3]);
      }
    }
    counts[split]=out.length;groups[split]=out;
  }
  assert.deepEqual(counts,{train:120,validation:40,test:40});
  const sourceCommit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
  return {format:"fm-aha-reasoning.v1",mode:"synthetic-only",sourceRepository:"Paradispartiet/HistoryGo-FootballManager",sourceCommit,sources,splitPolicy:"fictional-family-disjoint; shared task templates; not independent benchmark",counts,splits:groups};
}
const output=process.argv[2];
if(!output||process.argv.length!==3)throw Error("Usage: node scripts/export-aha-fm-reasoning.mjs <output.json>");
const corpus=build();
writeFileSync(output,JSON.stringify(corpus,null,2)+"\n",{flag:"wx"});
console.log("FM_AHA_CORPUS "+JSON.stringify({counts:corpus.counts,sourceCommit:corpus.sourceCommit,syntheticOnly:true}));
