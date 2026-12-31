import {validateFatigueSummary} from "./football-matchday-local-fatigue.js";
// V28: resumable controlled-play contract. Pauses only at completed
// action boundaries. No inferred restart or fictitious elapsed play.
// Checksum detects accidental corruption; it is not a security signature.
const finite=Number.isFinite;
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;};
const clone=x=>JSON.parse(JSON.stringify(x));
// V36: a long diagnostic chain may preserve the same absolute clock,
 // deterministic shot sequence and load journal past the local pilot caps.
export function continuityLimits(config){
 return config?.fullMatchPolicy==="audited_half_prefix_v1"?
  {steps:4096,shots:128,actions:20480}:{steps:120,shots:4,actions:360};
}
export function continuityKey(config,xi,initial,end,context){
 if(config?.continuationPolicy!=="resumable_live_play_v1"||
   config.organizationPolicy!=="complementary_targets_v1"||
   config.shotLedgerPolicy!=="ordered_local_shots_v1"||
   !finite(initial?.seconds)||!finite(end)||end<=initial.seconds||end>5400||
   (config.halftimeCarryover!==undefined&&(initial.seconds!==2700||end!==5400||context.period!==1))||
   typeof context.continuitySeed!=="string"||!context.continuitySeed||context.continuitySeed.length>256)return null;
 const parts=[config,xi,initial,end,context.continuitySeed,context.planId??null,context.eventId??null,context.period??null];
 if(context.pairedRecyclePressureRolls===true)parts.push("paired_recycle_pressure_rolls_v1");
 if(context.mixedShotRolls===true)parts.push("mixed_shot_rolls_v1");
 if(context.keeperShapeRecovery===true)parts.push("keeper_shape_recovery_v1");
 if(context.pressShapeAudit===true)parts.push("press_shape_audit_v1");
 if(context.collectivePressTriggers===true)parts.push("collective_press_triggers_v1");
 if(context.defenceTriangle===true)parts.push("defence_triangle_v1");
 if(context.boxScreenRecovery===true)parts.push("box_screen_recovery_v1");
 if(context.distanceWeightedShots===true)parts.push("distance_weighted_shots_v1");
 return JSON.stringify(parts);
}
// V72: keep the checkpoint bound to the complete policy, while the
// experimental shot stream excludes the two experimental policy switches.
export function continuousShotKey(config,xi,initial,end,context){
 // Read-only diagnostics bind the checkpoint, never the shot stream.
 if(context.pairedRecyclePressureRolls!==true)return continuityKey(config,xi,initial,end,{...context,pressShapeAudit:false});
 const {recyclePressurePolicy,escapeCarryPolicy,cornerRestartPolicy,contestEscapePolicy,passWindowPolicy,keeperOutletPolicy,keeperRecoveryPolicy,contestSelectionPolicy,touchlineContestPolicy,shotSelectionPolicy,...baseline}=config;
 return continuityKey(baseline,xi,initial,end,{...context,pairedRecyclePressureRolls:false,keeperShapeRecovery:false,distanceWeightedShots:false,boxScreenRecovery:false,defenceTriangle:false,collectivePressTriggers:false,pressShapeAudit:false});
}
export function continuousShotRoll(key,ordinal,mixed=false){
 if(!mixed)return hash(key+":shot:"+ordinal)/4294967296;
 // Counter-based Mulberry32. Adjacent decimal suffixes in the legacy
 // hash produce clustered rolls. No mutable RNG state across pauses.
 let t=(hash(key+":shot")+Math.imul(ordinal,0x6D2B79F5))|0;
 t=Math.imul(t^(t>>>15),t|1);
 t^=t+Math.imul(t^(t>>>7),t|61);
 return ((t^(t>>>14))>>>0)/4294967296;
}
export function sealCheckpoint(key,data){
 const payload=clone(data);return {version:1,key,checksum:hash(JSON.stringify(payload)),...payload};
}
export function readCheckpoint(key,checkpoint,config,initial,end){
 if(!checkpoint||checkpoint.version!==1||checkpoint.key!==key)return null;
 const {version,key:ignored,checksum,...c}=checkpoint;
 const limits=continuityLimits(config);
 if(hash(JSON.stringify(c))!==checksum||!Number.isInteger(c.steps)||c.steps<1||c.steps>=limits.steps||
   !Array.isArray(c.actions)||!c.actions.length||c.actions.length>limits.actions||
   !Array.isArray(c.shots)||c.shots.length>limits.shots||!Array.isArray(c.transitions)||
   !["for","against"].includes(c.state?.control)||c.lastControlledSide!==c.state.control||
   !finite(c.state.seconds)||c.state.seconds<=initial.seconds||c.state.seconds>=end||
   !Array.isArray(c.positions)||c.positions.length!==config.players.length||
   new Set(c.positions.map(p=>p.id)).size!==config.players.length||
   !c.positions.every(p=>config.players.some(x=>x.id===p.id)&&finite(p.x)&&finite(p.y)&&p.x>=0&&p.x<=config.width&&p.y>=0&&p.y<=config.length)||
   !config.players.some(p=>p.id===c.state.playerId&&p.side===c.state.control))return null;
 let prior=initial;
 for(const a of c.actions){
   if(a.before?.seconds!==prior.seconds||a.before?.control!==prior.control||a.before?.playerId!==prior.playerId||
     !finite(a.after?.seconds)||a.after.seconds<prior.seconds||a.after.seconds>end)return null;
   prior=a.after;
 }
 if(prior.seconds!==c.state.seconds||prior.control!==c.state.control||prior.playerId!==c.state.playerId||
   c.shots.length!==c.actions.filter(a=>a.kind==="finish").length||
   c.shots.some((f,i)=>f.localShotOrdinal!==i+1||!f.evidence?.duelShot))return null;
 if(config.fatiguePolicy!==undefined?!validateFatigueSummary(c.fatigue,c.actions,initial.seconds,c.state.seconds,config):c.fatigue!==undefined)return null;
 if(c.loss&&(!finite(c.loss.seconds)||c.loss.seconds>c.state.seconds||c.loss.winner!==c.state.control))return null;
 return clone(c);
}
