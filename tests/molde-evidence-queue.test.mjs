import test from "node:test";
import assert from "node:assert/strict";
import {buildQueue} from "../scripts/audit-molde-evidence-queue.mjs";
const row=(id,options={})=>({clubId:"molde",playerId:id,playerName:id,era:"modern",effectiveStrengths:[],naturalPositions:["CB"],usablePositions:[],playable:true,inNoVisitBaseSquad:false,sourceUrl:null,...options});
const fixture=()=>({clubs:[{clubId:"molde",documentedPool:5,playablePool:4,withStrengths:2,withoutStrengths:3,withExplicitSourceClaim:1,baseWithStrengths:0,noVisitBaseSquad:1}],
players:[row("base",{inNoVisitBaseSquad:true}),row("pool",{eventSourceUrl:"https://example.test/match"}),row("position",{playable:false,naturalPositions:[]}),row("raw",{effectiveStrengths:["duels"]}),row("covered",{effectiveStrengths:["duels"],sourceUrl:"https://example.test/claim"}),row("other",{clubId:"brann"})]});
test("separate all three missing-strength priorities and existing raw strengths",()=>{const r=buildQueue(fixture());assert.deepEqual(r.queue.map(x=>[x.playerId,x.priority]),[["base",1],["pool",2],["position",3],["raw",4]]);assert.equal(r.missingBaseStrengths,1);assert.equal(r.existingStrengthsWithoutExplicitClaim,1);});
test("match evidence is not an individual trait claim",()=>{const r=buildQueue(fixture());assert.equal(r.queue[1].reason,"missing_individual_strength");assert.ok(r.queue[1].existingEventSource);});
test("no mutation or publication",()=>{const f=fixture(),before=JSON.stringify(f),r=buildQueue(f);assert.equal(JSON.stringify(f),before);assert.equal(r.canonicalWrite,false);assert.equal(r.ratingsApproved,false);assert.ok(r.queue.every(x=>x.publicationAllowed===false));});
test("duplicate identity fails",()=>{const f=fixture();f.players[1].playerId="base";assert.throws(()=>buildQueue(f),/duplicate Molde identity/);});
test("coverage mismatch fails",()=>{const f=fixture();f.clubs[0].withStrengths=3;assert.throws(()=>buildQueue(f));});
test("missing club fails",()=>{const f=fixture();f.clubs=[];assert.throws(()=>buildQueue(f),/Molde missing/);});

import {reconcileMoldeAffiliation} from "../scripts/molde-affiliation-preview.mjs";
const verifiedAffiliation={clubId:"molde",relation:"played_for",status:"squad_profile",source:"belagt"};
const playerFixture=(id="test")=>({id,name:id,clubAffiliations:[{clubId:"brann",relation:"played_for",status:"club_profile",source:"belagt"}]});
const recordFixture=(id="test")=>({playerId:id,name:id,affiliation:{...verifiedAffiliation}});
test("new verified affiliation is added once; unrelated affiliation preserved",()=>{const p=playerFixture();const old={...p.clubAffiliations[0]};assert.equal(reconcileMoldeAffiliation(p,recordFixture(),new Set()),true);assert.deepEqual(p.clubAffiliations,[old,verifiedAffiliation]);});
test("exact previously published affiliation is not duplicated or mutated",()=>{const p=playerFixture();p.clubAffiliations.push({...verifiedAffiliation});const before=JSON.stringify(p),seen=new Set();assert.equal(reconcileMoldeAffiliation(p,recordFixture(),seen),false);assert.equal(JSON.stringify(p),before);assert.equal(seen.size,1);});
test("mixed published and pending records only add missing affiliations",()=>{const a=playerFixture("a"),b=playerFixture("b"),seen=new Set();a.clubAffiliations.push({...verifiedAffiliation});assert.equal([reconcileMoldeAffiliation(a,recordFixture("a"),seen),reconcileMoldeAffiliation(b,recordFixture("b"),seen)].filter(Boolean).length,1);assert.equal(seen.size,2);});
test("conflicting or duplicate existing affiliations fail closed",()=>{const p=playerFixture();p.clubAffiliations.push({...verifiedAffiliation,source:"utledet"});assert.throws(()=>reconcileMoldeAffiliation(p,recordFixture(),new Set()),/conflicting existing/);p.clubAffiliations=[verifiedAffiliation,verifiedAffiliation];assert.throws(()=>reconcileMoldeAffiliation(p,recordFixture(),new Set()),/conflicting existing/);});
test("duplicate research records and identity mismatches fail closed",()=>{const p=playerFixture(),seen=new Set();reconcileMoldeAffiliation(p,recordFixture(),seen);assert.throws(()=>reconcileMoldeAffiliation(p,recordFixture(),seen),/duplicate Molde research/);assert.throws(()=>reconcileMoldeAffiliation(p,recordFixture("other"),new Set()),/identity mismatch/);});
