// FM 10.1: explicit local AHA request. Never changes career state.
import {assessManagerConsultation} from "./football-manager-consultation.js";
export const LOCAL_AHA_URL="http://127.0.0.1:8766/api/fm/consultation";
export const validLocalAhaToken=value=>typeof value==="string"&&/^[a-f0-9]{64}$/.test(value);
const statusLabels=["fulfilled","broken","active","expired"];
const diagnosticStates=["not_loaded","outside_model_scope","agreement","disagreement"];
const keys=(v,names)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k));
function sameFinding(a,b){return a?.code===b?.code&&a?.source===b?.source;}
function safeReply(packet,reply){
  const local=assessManagerConsultation(packet);
  if(!local||reply?.version!=="aha-fm-consultation-result.v1"||reply.mode!=="offline_read_only"||reply.engine_authority!==true||reply.execution!==false||
    reply.status!==local.status||typeof reply.neural_specialist_loaded!=="boolean"||
    !Array.isArray(reply.findings)||reply.findings.length!==local.findings.length||!reply.findings.every((f,i)=>sameFinding(f,local.findings[i])))
    throw Error("AHA response does not match engine evidence");
  const promises=packet.history?.promises??[],diag=reply.promise_model_diagnostics;
  if(!Array.isArray(diag)||diag.length!==promises.length)throw Error("AHA diagnostics mismatch");
  const records=diag.map((d,i)=>{
    if(d?.record!==i+1||d.engineStatus!==promises[i].engineStatus||!diagnosticStates.includes(d.modelStatus))throw Error("Invalid model diagnostic");
    const inferred=["agreement","disagreement"].includes(d.modelStatus);
    if(inferred){
      if(!reply.neural_specialist_loaded||!keys(d,["record","engineStatus","modelStatus","prediction","confidence"])||
        !statusLabels.includes(d.prediction)||!Number.isFinite(d.confidence)||d.confidence<0||d.confidence>1||
        (d.modelStatus==="agreement")!==(d.prediction===d.engineStatus))throw Error("Invalid neural inference");
      return {record:d.record,engineStatus:d.engineStatus,modelStatus:d.modelStatus,prediction:d.prediction,confidence:d.confidence};
    }
    if(!keys(d,["record","engineStatus","modelStatus"])||(d.modelStatus==="not_loaded")===reply.neural_specialist_loaded)throw Error("Invalid model availability");
    return {record:d.record,engineStatus:d.engineStatus,modelStatus:d.modelStatus};
  });
  // Do not render arbitrary server text or let its model replace local findings.
  return {status:local.status,engineAuthority:true,execution:false,modelLoaded:reply.neural_specialist_loaded,records};
}
export async function requestLocalAhaConsultation(packet,token,{fetchImpl=globalThis.fetch,signal}={}){
  if(!packet||packet.version!=="fm-aha-consultation.v1"||packet.mode!=="read_only_simulation"||!assessManagerConsultation(packet))throw Error("Invalid local consultation");
  if(!validLocalAhaToken(token))throw Error("Invalid temporary access token");
  if(signal?.aborted)throw Error("Consultation cancelled");
  const body=JSON.stringify(packet);
  if(new TextEncoder().encode(body).length>128000)throw Error("Consultation too large");
  const response=await fetchImpl(LOCAL_AHA_URL,{method:"POST",mode:"cors",credentials:"omit",redirect:"error",cache:"no-store",referrerPolicy:"no-referrer",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body,signal});
  if(!response.ok||!response.headers?.get("content-type")?.toLowerCase().startsWith("application/json"))throw Error("Local AHA unavailable");
  const declared=response.headers.get("content-length");
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>256000))throw Error("AHA response too large");
  const raw=await response.text();
  if(new TextEncoder().encode(raw).length>256000||signal?.aborted)throw Error("AHA response unavailable");
  return safeReply(packet,JSON.parse(raw));
}
