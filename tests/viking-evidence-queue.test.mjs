import test from "node:test";
import assert from "node:assert/strict";
import {buildQueue} from "../scripts/audit-viking-evidence-queue.mjs";
const row=(id,options={})=>({clubId:"viking",playerId:id,playerName:id,era:"modern",effectiveStrengths:[],naturalPositions:["CB"],usablePositions:[],playable:true,inNoVisitBaseSquad:false,sourceUrl:null,...options});
const fixture=()=>({clubs:[{clubId:"viking",documentedPool:5,playablePool:4,withStrengths:2,withoutStrengths:3,withExplicitSourceClaim:1,baseWithStrengths:0,noVisitBaseSquad:1}],
players:[row("base",{inNoVisitBaseSquad:true}),row("pool",{eventSourceUrl:"https://example.test/match"}),row("position",{playable:false,naturalPositions:[]}),row("raw",{effectiveStrengths:["duels"]}),row("covered",{effectiveStrengths:["duels"],sourceUrl:"https://example.test/claim"}),row("other",{clubId:"brann"})]});
test("separate all three missing-strength priorities and existing raw strengths",()=>{const r=buildQueue(fixture());assert.deepEqual(r.queue.map(x=>[x.playerId,x.priority]),[["base",1],["pool",2],["position",3],["raw",4]]);assert.equal(r.missingBaseStrengths,1);assert.equal(r.existingStrengthsWithoutExplicitClaim,1);});
test("match evidence is not an individual trait claim",()=>{const r=buildQueue(fixture());assert.equal(r.queue[1].reason,"missing_individual_strength");assert.ok(r.queue[1].existingEventSource);});
test("no mutation or publication",()=>{const f=fixture(),before=JSON.stringify(f),r=buildQueue(f);assert.equal(JSON.stringify(f),before);assert.equal(r.canonicalWrite,false);assert.equal(r.ratingsApproved,false);assert.ok(r.queue.every(x=>x.publicationAllowed===false));});
test("duplicate identity fails",()=>{const f=fixture();f.players[1].playerId="base";assert.throws(()=>buildQueue(f),/duplicate Viking identity/);});
test("coverage mismatch fails",()=>{const f=fixture();f.clubs[0].withStrengths=3;assert.throws(()=>buildQueue(f));});
test("missing club fails",()=>{const f=fixture();f.clubs=[];assert.throws(()=>buildQueue(f),/Viking missing/);});
