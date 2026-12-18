// FM 9.3: paired structured evidence curriculum. All players and decisions are fictional.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {createCondition} from "../src/football-player-condition.js";
import {comparePlayerMinutes} from "../src/football-manager-decisions.js";
import {openPlayerPromise,advancePlayerPromises} from "../src/football-player-promises.js";
import {reviewManagerDecisions} from "../src/football-manager-review.js";

const groups={train:24,validation:6,test:6};
const d=(week,day=1)=>({season:1,week,day});
const sources=["src/football-manager-decisions.js","src/football-player-promises.js","src/football-manager-review.js"];
const splits={},seen=new Set(),texts=new Set();
let ordinal=0;
for(const [split,size] of Object.entries(groups)){
  const pairs=[];
  for(let f=0;f<size;f++){
    const family="structured93-"+split+"-"+String(f+1).padStart(2,"0");
    for(let j=0;j<3;j++){
      const n=ordinal++, playerId="fictional-"+family+"-"+j,name="Øvingsspiller "+family+"-"+(j+1);
      const style=split==="test"?2:split==="validation"?1:n%2;
      function add(kind,question,options,passages,correct,source,facts){
        assert.equal(facts.length,2);
        assert.notDeepEqual(facts[0],facts[1]);
        for(const row of facts)assert.ok(Object.values(row).every(Number.isFinite));
        assert.equal(new Set(options).size,3);
        assert.notEqual(correct[0],correct[1]);assert.notEqual(passages[0],passages[1]);
        const id=family+":"+j+":"+kind;
        assert.ok(!seen.has(id));seen.add(id);
        // Cycle the canonical ordering; the model never sees answer letters.
        const order=[0,1,2].map(x=>(x+n)%3);
        const tasks=passages.map((text,k)=>{
          assert.ok(!texts.has(text+"\n"+question));texts.add(text+"\n"+question);
          return {id:split+":"+id+":"+k,family,kind,text,question,options:order.map(i=>options[i]),
            correct:order.indexOf(correct[k]),source,facts:{...facts[k]},overlap_checks:[text]};
        });
        pairs.push({id,family,kind,tasks});
      }
      const base=createCondition(playerId,name),intensity=[0.8,1,1.2,1.3][n%4];
      const stage=n%2+1,low=9+(n*7)%25,high=73+(n*11)%15;
      const limits=[low,high].map(load=>comparePlayerMinutes({...base,load,returnWeeks:stage},{intensity}).recommendedMinutes);
      assert.notEqual(limits[0],limits[1]);
      const other=[0,5,10,15,20,25,30,35,40,45,50,55,60,90].filter(x=>!limits.includes(x));
      const third=other[n%other.length];
      const returnText=(m,k)=>[
        name+": motorens anbefalte maksimale spilletid ved skaderetur er "+m+" minutter. Belastningen før kamp er "+[low,high][k]+".",
        name+": etter rehabilitering anbefales høyst "+m+" minutter i neste kamp. Nåværende belastning er "+[low,high][k]+".",
        name+": rapport om skaderetur. Belastning "+[low,high][k]+"/100; øvre anbefalte kampdose "+m+" min."
      ][style];
      add("return_limit",["Hvor lenge anbefaler motoren at spilleren maksimalt spiller?","Hva er øvre anbefalte spilletid?","Hvilken kampdose anbefales ved retur?"][style],
        [...limits,third].map(m=>m+" minutter"),limits.map(returnText),[0,1],sources[0],limits.map((recommendedMinutes,k)=>({loadBefore:[low,high][k],returnWeeks:stage,intensity,recommendedMinutes})));

      const loads=[8+(n*7)%34,45+(n*13)%24],minutes=[30,60,90][n%3];
      // Existing comparator supplies its ordinary supported choices.
      const actualMinutes=minutes;
      const projected=loads.map(load=>comparePlayerMinutes({...base,load},{intensity}).alternatives.find(a=>a.minutes===actualMinutes).projectedLoad);
      assert.notEqual(projected[0],projected[1]);
      const distractor=[17,37,57,77,97].find(v=>!projected.includes(v));
      const loadText=(m,k)=>[
        name+": belastning før kamp "+loads[k]+". Ved "+actualMinutes+" minutters spill viser motoren "+m+" etter kampen.",
        name+": ved "+actualMinutes+" minutters spilletid blir beregnet belastning "+m+"; den var "+loads[k]+" på forhånd.",
        name+": kampbruk "+actualMinutes+" min. Belastning før: "+loads[k]+". Belastning etter simulert kampbruk: "+m+"."
      ][style];
      add("load",["Hva er belastningen etter kampbruk?","Hvilken belastning beregnes etter kampen?","Hva er beregnet sluttbelastning?"][style],
        [...projected,distractor].map(String),projected.map(loadText),[0,1],sources[0],projected.map((loadAfter,k)=>({loadBefore:loads[k],matchMinutes:actualMinutes,intensity,loadAfter})));

      const choice=(suffix,choiceId,week)=>({id:"inbox:selection:"+playerId+":"+suffix,type:"assistant",eventKind:"unused_regular",playerId,playerName:name,deliveredSeason:1,deliveredWeek:week,deliveredDay:1,resolvedAt:d(week,2),resolvedChoiceId:choiceId,choices:[{id:choiceId}]});
      const pledge=choice("pledge","promise_minutes_30",1),plan=choice("plan","plan_role_training",2);
      const cases=[
        {status:"fulfilled",minutes:[10+n%6,20-n%6,0]},
        {status:"broken",minutes:[n%8,5,0]},
        {status:"active",minutes:[n%10]}
      ];
      function promiseCase(c){
        let promises=openPlayerPromise([],pledge,pledge.resolvedAt);
        for(const [i,min] of c.minutes.entries()){
          const appearances=[{playerId:"fictional-other",minutes:90},...(min?[{playerId,minutes:min}]:[])];
          promises=advancePlayerPromises(promises,{matchId:playerId+":"+i,selectionSnapshot:[{playerId,available:true,started:false},{playerId:"fictional-other",available:true,started:true}],appearances},d(i+2,6)).promises;
        }
        const p=reviewManagerDecisions({playerId,asOf:d(6),inbox:{threads:[pledge],playerPromises:promises}}).promises[0];
        assert.equal(p.status,c.status);return p;
      }
      const indexes=[[0,1],[1,2],[2,0]][n%3];
      const outcomes=indexes.map(i=>promiseCase(cases[i]));
      const promiseText=p=>[
        name+": løfte om 30 minutter totalt i inntil tre tilgjengelige kamper. Til nå "+p.actualMinutes+" minutter i "+p.observedAvailableMatches+" slike kamper.",
        name+": avtalen gjelder minst 30 minutter i løpet av tre tilgjengelige kamper. Registrert spilletid "+p.actualMinutes+" min; tilgjengelige kamper registrert: "+p.observedAvailableMatches+".",
        name+": lovet minst 30 min innen tre tilgjengelige oppgjør. Statusgrunnlag: "+p.observedAvailableMatches+" oppgjør, "+p.actualMinutes+" min totalt."
      ][style];
      add("promise",["Er spilletidsløftet oppfylt, brutt eller fortsatt åpent?","Hva er registrert status for avtalen?","Hvordan skal spilletidsløftet klassifiseres?"][style],
        ["Oppfylt","Brutt","Åpent"],outcomes.map(promiseText),indexes,sources[1],outcomes.map(p=>({promiseTargetMinutes:p.targetMinutes,promiseTargetMatches:p.targetMatches,observedMinutes:p.actualMinutes,observedMatches:p.observedAvailableMatches})));

      const follow={id:playerId+":follow",type:"training",eventKind:"development-followup",playerId,deliveredSeason:1,deliveredWeek:4,deliveredDay:3,sourceSignals:["development-plan:"+plan.id]};
      const observations=[[plan,follow],[plan]].map(threads=>reviewManagerDecisions({playerId,asOf:d(6),inbox:{threads}}).development[0]);
      assert.deepEqual(observations.map(x=>x.status),["followup_recorded","no_documented_followup"]);
      const followText=p=>[
        name+": rolletreningsplanen er registrert. "+(p.followup?"En koblet oppfølgingshendelse finnes.":"Ingen koblet oppfølgingshendelse finnes."),
        name+": individuell rolletrening ble avtalt. "+(p.followup?"Registeret inneholder dokumentert oppfølging av nettopp denne planen.":"Registeret mangler dokumentert oppfølging av nettopp denne planen."),
        name+": plan for rolletrening finnes. "+(p.followup?"Treningslogg: oppfølging knyttet til planen registrert.":"Treningslogg: ingen registrert oppfølging knyttet til planen.")
      ][style];
      add("followup",["Hva dokumenterer treningsregisteret?","Hva er dokumentert om planen?","Hva kan fastslås om oppfølgingen?"][style],
        ["Oppfølging dokumentert","Ingen dokumentert oppfølging","Generell ferdighetsøkning bevist"],observations.map(followText),[0,1],sources[2],observations.map(p=>({linkedFollowups:p.followup?1:0,registeredPlans:1})));
    }
  }
  assert.equal(pairs.length,size*12);splits[split]=pairs;
}
const counts=Object.fromEntries(Object.entries(splits).map(([k,v])=>[k,{pairs:v.length,tasks:v.length*2}]));
assert.deepEqual(counts,{train:{pairs:288,tasks:576},validation:{pairs:72,tasks:144},test:{pairs:72,tasks:144}});
const output=process.argv[2];if(!output||process.argv.length!==3)throw Error("Usage: node scripts/export-aha-fm-structured-curriculum.mjs <output.json>");
const sourceCommit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
writeFileSync(output,JSON.stringify({format:"fm-aha-structured-curriculum.v1",mode:"synthetic-only",sourceCommit,sources,counts,splits},null,2)+"\n",{flag:"wx"});
console.log("FM_AHA_STRUCTURED_CURRICULUM "+JSON.stringify({counts,sourceCommit}));
