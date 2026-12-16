import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadPortablePromiseModel,readPortablePromiseModel,predictPortablePromise,diagnosePortablePromises,portablePromiseFeatures,PORTABLE_WEIGHT_COUNT} from "../src/football-manager-portable-model.js";
const template={format:"aha-fm-promise-portable.v1",mode:"synthetic-only",sourceCommit:"9ccec38ee72acfe50ff98f91ee3bb9138a6ebb37",arm:"relations",seed:42,steps:240,labels:["fulfilled","broken","active","expired"],architecture:[12,48,32,4],encoding:"float32-le-base64",parameters:PORTABLE_WEIGHT_COUNT};
const bytes=Buffer.alloc(PORTABLE_WEIGHT_COUNT*4);bytes.writeFloatLE(1,bytes.length-16);
const fixture={...template,weights:bytes.toString("base64")};
let checks=0;const check=(name,fn)=>{fn();checks++;console.log("OK "+name);};
const m=loadPortablePromiseModel(fixture),p={targetMinutes:30,targetMatches:3,observedMinutes:0,observedMatches:0,openedSeason:1,asOfSeason:1,engineStatus:"active"};
check("parameter count",()=>assert.equal(PORTABLE_WEIGHT_COUNT,2324));
check("fixed test weights reproduce output",()=>assert.deepEqual(predictPortablePromise(m,p).logits,[1,0,0,0]));
check("softmax probability",()=>assert.ok(Math.abs(predictPortablePromise(m,p).confidence-Math.E/(Math.E+3))<1e-9));
check("relative season invariant",()=>assert.deepEqual(portablePromiseFeatures({...p,openedSeason:78,asOfSeason:82}),portablePromiseFeatures({...p,asOfSeason:2})));
check("reject invalid feature facts",()=>assert.equal(portablePromiseFeatures({...p,observedMinutes:30}),null));
check("model is data only",()=>assert.throws(()=>loadPortablePromiseModel({...fixture,script:"alert(1)"})));
check("invalid provenance",()=>assert.throws(()=>loadPortablePromiseModel({...fixture,sourceCommit:"unknown"})));
check("bad shape",()=>assert.throws(()=>loadPortablePromiseModel({...fixture,architecture:[6,48,32,4]})));
check("wrong byte count",()=>assert.throws(()=>loadPortablePromiseModel({...fixture,weights:"AAAA"})));
check("invalid base64",()=>assert.throws(()=>loadPortablePromiseModel({...fixture,weights:"!".repeat(fixture.weights.length)})));
check("nonfinite weights rejected",()=>{const b=Buffer.from(bytes);b.writeFloatLE(NaN,0);assert.throws(()=>loadPortablePromiseModel({...fixture,weights:b.toString("base64")}));});
check("oversize model rejected",()=>assert.throws(()=>readPortablePromiseModel(" ".repeat(24001))));
check("valid JSON file",()=>assert.equal(readPortablePromiseModel(JSON.stringify(fixture)).parameters,2324));
check("uncompiled model rejected",()=>assert.throws(()=>predictPortablePromise({},p)));
check("no input mutation",()=>{const s=JSON.stringify(p);predictPortablePromise(m,p);assert.equal(JSON.stringify(p),s);});
check("explicit disagreement",()=>{const d=diagnosePortablePromises(m,{history:{promises:[p]}})[0];assert.equal(d.engineStatus,"active");assert.equal(d.modelStatus,"disagreement");});
check("past active not reclassified",()=>assert.equal(diagnosePortablePromises(m,{history:{promises:[{...p,asOfSeason:2}]}})[0].modelStatus,"outside_model_scope"));
check("empty records",()=>assert.deepEqual(diagnosePortablePromises(m,{history:null}),[]));
console.log("FM AI portable model checks: "+checks+"/"+checks);
if(process.argv.length===4){
  const model=readPortablePromiseModel(readFileSync(process.argv[2],"utf8")),data=JSON.parse(readFileSync(process.argv[3],"utf8"));
  assert.equal(data.format,"aha-fm-portable-parity.v1");assert.equal(data.rows.length,5165);
  let maxLogitError=0,maxConfidenceError=0,correct=0;
  for(const row of data.rows){
    const out=predictPortablePromise(model,row.facts);assert.ok(out);
    assert.equal(out.prediction,row.prediction,"Python/JS prediction mismatch "+row.id);
    const error=Math.max(...out.logits.map((v,i)=>Math.abs(v-row.logits[i])));
    const confidenceError=Math.abs(out.confidence-row.confidence);
    assert.ok(error<0.0002&&confidenceError<0.00002,"Numerical parity failure "+row.id);
    maxLogitError=Math.max(maxLogitError,error);maxConfidenceError=Math.max(maxConfidenceError,confidenceError);
    if(out.prediction===row.engineStatus)correct++;
  }
  console.log("FM_AHA_PORTABLE_PARITY "+JSON.stringify({rows:data.rows.length,predictionsMatched:data.rows.length,correct,maxLogitError,maxConfidenceError,parameters:model.parameters}));
}
