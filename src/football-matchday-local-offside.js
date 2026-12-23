import {localCapacity} from "./football-matchday-local-capacity.js";
// V87: a deliberately conservative full-shape onside witness. The caller
// knows its own intended receiving runs but observes opponents only at scan.
// A speed-cap envelope bounds how far each defender can retreat before kick;
// an independent check at actual release rejects invalid configurations.
export function witnessFullShapeOnside(space,config,state,receiverId,release,carrierAtRelease){
 const side=state?.control,scan=state?.seconds,direction=side==="for"?1:-1;
 if(!["for","against"].includes(side)||!Number.isFinite(scan)||!Number.isFinite(release)||
   release<=scan||release-scan>.5+1e-8||!Array.isArray(config?.players)||
   config.players.length!==22||new Set(config.players.map(p=>p.id)).size!==22||
   config.players.filter(p=>p.side===side).length!==11||
   config.players.filter(p=>p.side!==side&&["for","against"].includes(p.side)).length!==11||
   receiverId===state.playerId||!config.players.some(p=>p.id===receiverId&&p.side===side)||
   !config.players.some(p=>p.id===state.playerId&&p.side===side))return null;
 const inside=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&p.x>=0&&p.x<=config.width&&p.y>=0&&p.y<=config.length;
 const project=p=>direction*p.y,second=rows=>rows.sort((a,b)=>b-a)[1];
 const ball=space.pos(state.playerId,scan),receiver=space.pos(receiverId,scan),atRelease=space.pos(receiverId,release);
 if(![ball,receiver,atRelease,carrierAtRelease].every(inside))return null;
 const opponents=config.players.filter(p=>p.side!==side),observed=[],guaranteed=[],actual=[];
 for(const p of opponents){
   const at=space.pos(p.id,scan),cap=localCapacity(config,p.id);
   if(!inside(at)||!cap||!Number.isFinite(cap.speed)||cap.speed<=0)return null;
   observed.push(project(at));
   guaranteed.push(project(at)-cap.speed*(release-scan));
 }
 const observedLine=Math.max(project(ball),second(observed),direction*config.length/2);
 const guaranteedLine=Math.max(project(carrierAtRelease),second(guaranteed),direction*config.length/2);
 if(project(receiver)>observedLine+1e-8||project(atRelease)>guaranteedLine+1e-8)return null;
 // Actual release is a separate physical validation, not a planning cue.
 for(const p of opponents){const at=space.pos(p.id,release);if(!inside(at))return null;actual.push(project(at));}
 const actualLine=Math.max(project(carrierAtRelease),second(actual),direction*config.length/2);
 if(project(atRelease)>actualLine+1e-8)return null;
 return {basis:"nominal_full_shape_onside_envelope",side,scanSeconds:scan,releaseSeconds:release,
   receiverId,receiverAtScan:receiver,receiverAtRelease:atRelease,observedLine,guaranteedLine,
   actualLine,margin:guaranteedLine-project(atRelease),direction,opponentCount:opponents.length};
}
