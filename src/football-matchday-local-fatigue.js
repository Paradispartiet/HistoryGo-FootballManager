import {validateLocalCapacity} from "./football-matchday-local-capacity.js";
// V35: bounded displacement-based workload, not physiological calibration.
// The observed distance between completed action endpoints is a lower
// bound, not a measured total running distance or acceleration history.
const finite=Number.isFinite,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function validFatiguePolicy(c){
 return c?.fatiguePolicy==="action_displacement_load_v1"&&
  c.penaltyPolicy==="law14_ground_penalty_v1"&&c.continuationPolicy==="resumable_live_play_v1"&&
  validateLocalCapacity(c);
}
export function initialFatigue(c){
 if(!validFatiguePolicy(c))return null;
 const initial=c.players.map(p=>({id:p.id,baseReadiness:p.capacity.readiness}));
 const fresh=fromInitial(initial);
 if(c.halftimeCarryover===undefined)return fresh;
 // V63: second-half seed is derived from the separately audited first half.
 // Keep the original readiness baseline, cumulative distance and load.
 const prior=c.halftimeCarryover;
 if(c.fullMatchPolicy!=="audited_half_prefix_v1"||!fresh||
   prior?.basis!==fresh.basis||JSON.stringify(prior.initial)!==JSON.stringify(fresh.initial)||
   !Array.isArray(prior.players)||prior.players.length!==initial.length||
   prior.players.some((p,i)=>p?.id!==initial[i].id||
     !finite(p.meters)||p.meters<0||p.meters>2700*13+1e-7||
     !finite(p.knownSeconds)||p.knownSeconds<0||!finite(p.unknownSeconds)||p.unknownSeconds<0||
     Math.abs(p.knownSeconds+p.unknownSeconds-2700)>1e-7||
     !finite(p.load)||p.load<0||p.load>.5||
     p.readiness!==Math.max(.5,initial[i].baseReadiness*(1-p.load))))return null;
 return JSON.parse(JSON.stringify(prior));
}
function fromInitial(initial){
 if(!Array.isArray(initial)||initial.length<3||initial.length>22||
  new Set(initial.map(p=>p?.id)).size!==initial.length||
  initial.some(p=>typeof p?.id!=="string"||!p.id||!finite(p.baseReadiness)||p.baseReadiness<.5||p.baseReadiness>1))return null;
 return {basis:"nominal_action_displacement_workload",initial,
  players:initial.map(p=>({id:p.id,meters:0,knownSeconds:0,unknownSeconds:0,load:0,readiness:p.baseReadiness}))};
}
export function fatigueStep(ledger,meters,seconds){
 if(!ledger||!finite(seconds)||seconds<0||!Array.isArray(meters)||meters.length!==ledger.players.length)return null;
 const players=ledger.players.map((p,i)=>{
  const row=meters[i],base=ledger.initial[i].baseReadiness;
  if(row?.id!==p.id||!(row.meters===null||finite(row.meters)&&row.meters>=0&&row.meters<=seconds*13+1e-7))return null;
  if(row.meters===null)return {...p,unknownSeconds:p.unknownSeconds+seconds};
  const d=row.meters,speed=seconds>0?d/seconds:0;
  // Nominal displacement/intensity cost and limited low-intensity recovery.
  const work=d*.00012*(1+Math.max(0,speed-2)*.65);
  const recovery=seconds*.00025*Math.max(0,1-speed/2);
  const load=clamp(p.load+work-recovery,0,.5);
  return {...p,meters:p.meters+d,knownSeconds:p.knownSeconds+seconds,load,
   readiness:Math.max(.5,base*(1-load))};
 });
 return players.some(p=>!p)?null:{...ledger,players};
}
export function fatigueMeters(c,from,to,seconds){
 return c.players.map(p=>{
  const a=from?.find(x=>x.id===p.id),b=to?.find(x=>x.id===p.id);
  const d=finite(a?.x)&&finite(a?.y)&&finite(b?.x)&&finite(b?.y)?Math.hypot(b.x-a.x,b.y-a.y):null;
  return {id:p.id,meters:d!==null&&d<=seconds*13+1e-7?d:null};
 });
}
export function fatigueSnapshot(c,space,seconds){
 return c.players.map(p=>{
  const q=space?.pos(p.id,seconds);
  return {id:p.id,x:finite(q?.x)?q.x:null,y:finite(q?.y)?q.y:null};
 });
}
export function applyFatigue(c,ledger){
 if(!ledger)return c;
 return {...c,players:c.players.map((p,i)=>({...p,capacity:{...p.capacity,readiness:ledger.players[i].readiness}}))};
}
export function validateFatigueSummary(summary,actions,initialSeconds,terminalSeconds,c=null){
 if(summary?.basis!=="nominal_action_displacement_workload"||!Array.isArray(actions)||
  !finite(initialSeconds)||!finite(terminalSeconds)||terminalSeconds<initialSeconds)return false;
 let ledger=c?initialFatigue(c):fromInitial(summary.initial);
 if(!ledger||JSON.stringify(ledger.initial)!==JSON.stringify(summary.initial))return false;
 let t=initialSeconds;
 for(const a of actions){
  if(a.before?.seconds!==t||!finite(a.after?.seconds)||a.after.seconds<t)return false;
  ledger=fatigueStep(ledger,a.fatigueMeters,a.after.seconds-t);
  if(!ledger)return false;
  t=a.after.seconds;
 }
 return t===terminalSeconds&&JSON.stringify(ledger)===JSON.stringify(summary);
}
