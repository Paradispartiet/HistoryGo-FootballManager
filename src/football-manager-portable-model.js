// AHA FM 10.2: fixed architecture, data-only portable weights, no network.
const FORMAT="aha-fm-promise-portable.v1";
const SOURCE="9ccec38ee72acfe50ff98f91ee3bb9138a6ebb37";
const labels=["fulfilled","broken","active","expired"];
const shapes=[[12,48],[48,32],[32,4]];
const weightCount=shapes.reduce((s,[a,b])=>s+a*b+b,0);
export const PORTABLE_WEIGHT_COUNT=weightCount;
const keys=(o,ks)=>!!o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const fail=message=>{throw Error(message);};
const compiled=new WeakMap();
export function loadPortablePromiseModel(data){
  if(!keys(data,["format","mode","sourceCommit","arm","seed","steps","labels","architecture","encoding","weights","parameters"])||
    data.format!==FORMAT||data.mode!=="synthetic-only"||data.sourceCommit!==SOURCE||data.arm!=="relations"||![42,73].includes(data.seed)||data.steps!==240||
    JSON.stringify(data.labels)!==JSON.stringify(labels)||JSON.stringify(data.architecture)!==JSON.stringify([12,48,32,4])||
    data.encoding!=="float32-le-base64"||data.parameters!==weightCount||typeof data.weights!=="string"||
    data.weights.length!==4*Math.ceil(weightCount*4/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(data.weights))fail("Ugyldig modellformat");
  const raw=atob(data.weights);
  if(raw.length!==weightCount*4||btoa(raw)!==data.weights)fail("Ugyldig modellkoding");
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer);
  const weights=Array.from({length:weightCount},(_,i)=>view.getFloat32(i*4,true));
  if(!weights.every(w=>Number.isFinite(w)&&Math.abs(w)<=100))fail("Ugyldige modellvekter");
  const model=Object.freeze({format:FORMAT,sourceCommit:SOURCE,seed:data.seed,parameters:weightCount,mode:"experimental_diagnostic"});
  compiled.set(model,weights);
  return model;
}
export function readPortablePromiseModel(text){
  if(typeof text!=="string"||text.length>24000)fail("Modellfilen er for stor");
  return loadPortablePromiseModel(JSON.parse(text));
}
export function portablePromiseFeatures(f){
  if(!f||f.targetMinutes!==30||f.targetMatches!==3||!int(f.observedMinutes,0,149)||!int(f.observedMatches,0,3)||
    !int(f.openedSeason,1,10000)||!int(f.asOfSeason,f.openedSeason,10000)||(!f.observedMatches&&f.observedMinutes))return null;
  // Relative season normalization matches the audited Python inference path.
  const m=f.observedMinutes,n=f.observedMatches,g=Number(f.asOfSeason>f.openedSeason);
  return [30/120,1,m/120,n/3,1/100,(1+g)/100,(m-30)/120,(n-3)/3,g/100,Number(m>=30),Number(n>=3),g].map(Math.fround);
}
function erf(x){
  // Abramowitz-Stegun approximation; validated against actual PyTorch logits in CI.
  const sign=x<0?-1:1,a=Math.abs(x),t=1/(1+0.3275911*a);
  return sign*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-a*a));
}
const gelu=x=>Math.fround(0.5*x*(1+erf(x/Math.SQRT2)));
export function predictPortablePromise(model,facts){
  const weights=compiled.get(model);
  if(!weights)fail("Modellen er ikke lastet");
  let x=portablePromiseFeatures(facts);
  if(!x)return null;
  let offset=0;
  for(const [layer,[input,output]] of shapes.entries()){
    const start=offset,bias=start+input*output;
    const out=Array.from({length:output},(_,j)=>{
      let value=weights[bias+j];
      for(let i=0;i<input;i++)value+=weights[start+j*input+i]*x[i];
      value=Math.fround(value);return layer<2?gelu(value):value;
    });
    offset=bias+output;x=out;
  }
  if(!x.every(Number.isFinite))fail("Ugyldig inferens");
  const max=Math.max(...x),exp=x.map(v=>Math.exp(v-max)),sum=exp.reduce((a,b)=>a+b,0),index=x.indexOf(max);
  return {prediction:labels[index],confidence:exp[index]/sum,logits:x};
}
export function diagnosePortablePromises(model,packet){
  const rows=packet?.history?.promises;
  if(!Array.isArray(rows)||rows.length>64)return [];
  return rows.map((p,i)=>{
    const engineStatus=p.engineStatus;
    if(!labels.includes(engineStatus))fail("Ukjent motorstatus");
    const inferred=engineStatus==="active"&&p.openedSeason<p.asOfSeason?null:predictPortablePromise(model,p);
    return {record:i+1,engineStatus,modelStatus:!inferred?"outside_model_scope":inferred.prediction===engineStatus?"agreement":"disagreement",
      ...(inferred?{prediction:inferred.prediction,confidence:inferred.confidence}:{})};
  });
}
