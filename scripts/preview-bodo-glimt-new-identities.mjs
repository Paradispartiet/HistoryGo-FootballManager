// Research-only: sourced identities, provisional class scenarios, no canonical writes.
import fs from "node:fs";
import assert from "node:assert/strict";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex,derivePlayerAttributes} from "../src/football-player-attributes.js";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const read=p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const review=read("docs/research/bodo-glimt-new-identities-2026-12-10.json");
const stored=read("data/football_players.json").players;
const candidateIds=new Set(review.candidates.map(c=>c.id));
const original=stored.filter(p=>!candidateIds.has(p.id));
assert.ok([0,5].includes(stored.length-original.length));
const club=read("data/football_clubs.json").clubs.find(c=>c.id===review.clubId);
const roles=read("data/football_roles.json").roles;
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const valid=new Set(catalogue.attributes.map(a=>a.id));
const normal=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ø/g,"o").replace(/[^a-z]/g,"");
assert.equal(review.candidates.length,5);
assert.equal(new Set(review.candidates.map(p=>p.id)).size,5);
assert.equal(club.playerPoolSize,review.basePool+stored.length-original.length);
assert.equal(listClubPoolPlayers({clubId:club.id,players:original}).length,review.basePool);
for(const c of review.candidates){
  assert.equal(c.classHeight,null);
  assert.equal(c.classStatus,"unrated");
  assert.match(c.source,/^https:\/\//);
  assert.match(c.affiliationEvidence,/^https:\/\//);
  assert.match(c.roleEvidence,/^https:\/\//);
  assert.ok(c.strengthCandidates.every(x=>valid.has(x)));
  assert.ok(!original.some(p=>p.id===c.id||[normal(c.name),normal(c.displayName)].includes(normal(p.name))),"duplicate "+c.id);
}
const baseline=derivePlayerAttributeIndex(structuredClone(original),{catalogue,roles});
const scenarios=[];
for(const c of review.candidates){
  const q=c.calibration;
  assert.ok(q&&q.range.length===2&&q.proposal>=q.range[0]&&q.proposal<=q.range[1]);
  assert.ok(q.refs.length&&q.refs.every(r=>/^https:\/\//.test(r.url)&&r.fact));
  assert.ok(q.comparison&&q.confidence);
}
assert.equal(review.calibrationReview.status,"research_only");
for(const classHeight of [...review.referenceClassScenarios,"individual_proposals"]){
  for(const provisional of [false,true]){
    const additions=review.candidates.map(c=>({id:c.id,name:c.name,nationality:c.nationality,era:"modern",eraSource:"belagt",classHeight:classHeight==="individual_proposals"?c.calibration.proposal:classHeight,classSource:"utledet",naturalPositions:provisional&&c.provisionalPosition?c.provisionalPosition:c.positionEvidence,usablePositions:[],poorFits:[],strengths:c.strengthCandidates,archetypeIds:[],archetypes:[],needs:[],preferredRoles:[],likesTactics:[],dislikesTactics:[],sourcePlaceIds:[],clubStatus:{},clubStatusSource:{},clubAffiliations:[{clubId:club.id,relation:c.academy?"academy":"played_for",status:"squad_profile",source:"belagt"}],warningWhenMisused:"Research fixture; individual class height not approved."}));
    const trial=[...structuredClone(original),...additions];
    assert.equal(new Set(trial.map(p=>p.id)).size,original.length+5);
    const pool=listClubPoolPlayers({clubId:club.id,players:trial});
    assert.equal(pool.length,review.targetPool);
    assert.equal(pool.filter(isSimulationReadyPlayer).length,provisional?99:98);
    const fixed=new Map(trial.map(p=>[p.id,derivePlayerAttributes(p,{catalogue,roles,scaling:baseline.scaling})]));
    for(const p of original)assert.deepEqual(fixed.get(p.id).values,baseline.profiles[p.id].values,p.id+" changed");
    for(const p of additions)assert.ok(Object.values(fixed.get(p.id).values).every(v=>Number.isFinite(v)&&v>=1&&v<=20));
    // Use exactly the same full-catalogue indexing path as the live game.
    // A fixed-scale pass alone is NOT evidence that the actual import is safe.
    const runtime=derivePlayerAttributeIndex(structuredClone(trial),{catalogue,roles});
    let changedPlayers=0, changedValues=0, changedProvenance=0, maxAbsoluteDelta=0;
    const changedExamples=[];
    for(const p of original){
      const old=baseline.profiles[p.id], next=runtime.profiles[p.id];
      let changed=false;
      for(const id of valid){
        const delta=Math.abs(next.values[id]-old.values[id]);
        if(delta){changed=true;changedValues++;maxAbsoluteDelta=Math.max(maxAbsoluteDelta,delta);}
        if(next.provenance[id]!==old.provenance[id])changedProvenance++;
      }
      if(changed){changedPlayers++;if(changedExamples.length<10)changedExamples.push(p.id);}
    }
    const profiles=additions.map(p=>{
      const profile=runtime.profiles[p.id];
      assert.equal(Object.keys(profile.values).length,valid.size);
      assert.ok(Object.values(profile.values).every(v=>Number.isInteger(v)&&v>=1&&v<=20));
      const neutral=derivePlayerAttributes({...p,strengths:[]},{catalogue,roles,scaling:runtime.scaling});
      const strengths=p.strengths.map(id=>({
        id,value:profile.values[id],source:profile.provenance[id],
        neutralValue:neutral.values[id],delta:profile.values[id]-neutral.values[id]
      }));
      for(const st of strengths){assert.equal(st.source,"belagt");assert.ok(st.delta>=0);}
      return {id:p.id,positions:p.naturalPositions,classHeight:p.classHeight,strengths,sourcedCount:profile.sourcedCount,attributeCount:Object.keys(profile.values).length,top:profile.top.slice(0,3)};
    });
    scenarios.push({classHeight,provisionalCM:provisional,registeredPool:pool.length,playablePool:pool.filter(isSimulationReadyPlayer).length,existingAttributeChanges:0,runtime:{scalingBefore:baseline.scaling,scalingAfter:runtime.scaling,changedPlayers,changedValues,changedProvenance,maxAbsoluteDelta,changedExamples,releaseSafe:changedPlayers===0&&changedProvenance===0},profiles});
  }
}
assert.deepEqual(stored,read("data/football_players.json").players);
assert.equal(scenarios.length,8);
const individual=scenarios.filter(s=>s.classHeight==="individual_proposals");
assert.equal(individual.length,2);
console.log(JSON.stringify({candidates:5,unrated:5,canonicalWrites:0,scenarios,releaseBlocked:true,runtimeScaleSafe:individual.every(s=>s.runtime.releaseSafe),reason:"Review individual class calibration, Sanyang role, and live-scale drift before materialization."},null,2));
