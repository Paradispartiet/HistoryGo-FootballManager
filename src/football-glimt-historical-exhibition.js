// Isolated exhibition match. No league, unlock, storage or progression writes.
import {GLIMT_HISTORICAL_FIXTURES} from "./football-glimt-historical-preview-data.js";
import {calculateTeamFit} from "./football-team-fit-engine.js";
import {derivePlayerAttributes,calculateRoleAttributeFit,splitRoleRequirements} from "./football-player-attributes-base.js";
import {calculateMatchStrength,createMatchdaySession,advanceMatchClockBlock,currentMatchMinute,resolveMatchdayDecision,logMatchMoment,applyOpponentAdaptation,finalizeMatchdaySession} from "./football-matchday-engine.js";

export const historicalSlotOrder=year=>["GK","RB","CB","CB","LB","CM",year===2020?"DM":"CM","CM","RW","ST","LW"];

export function buildHistoricalExhibition({model,managerYear,opponentYear,players,formations,tactics,roles,catalogue,scaling,tacticId="wide_fast_433"}={}){
  if(managerYear===opponentYear||!catalogue||!scaling)return null;
  const tactic=tactics?.find(t=>t.id===tacticId);
  const shape=formations?.find(f=>f.id==="4-3-3");
  if(!tactic||!shape||shape.slots?.length!==11)return null;
  const roleData=roles.map(r=>({...r,requiredSkills:splitRoleRequirements(catalogue,r).skills}));
  function setup(year){
    const fixture=GLIMT_HISTORICAL_FIXTURES.find(f=>f.year===year);
    const access=model?.fixtures?.find(f=>f.year===year);
    if(!fixture||!access?.ready||JSON.stringify(access.playerIds)!==JSON.stringify(fixture.players.map(p=>p.id)))return null;
    const positions=historicalSlotOrder(year);
    const formation={...shape,slots:shape.slots.map(s=>s.position==="DM"&&year!==2020?{...s,position:"CM",label:"Sentral midtbane"}:{...s})};
    const pool=fixture.players.map((row,i)=>{
      const original=players.find(p=>p.id===row.id);
      if(!original)return null;
      const p={...original,naturalPositions:[positions[i]],usablePositions:[]};
      return {...p,attributes:derivePlayerAttributes(p,{catalogue,roles:roleData,scaling})};
    });
    if(pool.some(p=>!p?.attributes))return null;
    const used=new Set(),lineup={};
    for(const slot of formation.slots){
      const p=pool.find(p=>!used.has(p.id)&&p.naturalPositions.includes(slot.position));
      if(!p)return null;
      used.add(p.id);
      const best=roleData.filter(r=>r.validPositions.includes(slot.position))
        .map(r=>({id:r.id,fit:calculateRoleAttributeFit(p.attributes,r,catalogue)}))
        .filter(r=>Number.isFinite(r.fit)).sort((a,b)=>b.fit-a.fit||a.id.localeCompare(b.id))[0];
      if(!best)return null;
      lineup[slot.slotId]={playerId:p.id,roleId:best.id};
    }
    const fit=calculateTeamFit({lineup,formation,tactic,players:pool,roles:roleData});
    if(fit.completeCount!==11||fit.duplicatePlayers.length)return null;
    const strength=calculateMatchStrength({teamFit:fit,formation,activeClassifications:[]});
    const m=strength.tacticalProfile;
    const opponent={id:"glimt-"+year,name:"Glimt "+year,strength:strength.finalStrength,defensiveStructure:m.restDefenseScore,transitionThreat:m.depthScore,pressResistance:m.buildUpScore,chanceConversion:70,matchupStyles:[]};
    return {year,formation,fit,opponent};
  }
  const a=setup(managerYear),b=setup(opponentYear);
  if(!a||!b)return null;
  const kickoff=createMatchdaySession({teamFit:a.fit,formation:a.formation,tactic,opponent:{...b.opponent,historicalExhibitionDecision:true},roles:roleData,activeClassifications:[]});
  if(kickoff.events.length!==3||kickoff.lineupSnapshot.length!==11)return null;
  return {managerYear,opponentYear,tacticId,session:{...kickoff,phase:"event_1",liveMinute:0,matchClockVersion:2},result:null,awaitingDecision:false};
}

// Advance exactly one block, or submit one of the engine's actual choices.
export function stepHistoricalExhibition(game,optionId=null){
  if(!game||game.result)return game;
  let s=game.session;
  if(game.awaitingDecision){
    const event=s.events[s.decisions.length];
    const option=event?.options.find(o=>o.id===optionId);
    if(!option)return game;
    const resolution=resolveMatchdayDecision({event,option,tacticalProfile:s.teamFitSnapshot?.tacticalProfile,matchEngineEffects:s.matchEngineEffects,coachSnapshot:s.coachSnapshot,trainingFocus:s.trainingFocus});
    if(!resolution)return game;
    s=logMatchMoment(s,{type:"decision",side:"for",detail:option.label});
    s={...s,decisions:[...s.decisions,{eventId:event.id,eventTitle:event.title,optionId:option.id,optionLabel:option.label,tone:resolution.tone,effects:resolution.effects,feedback:resolution.feedback}],phase:"event_"+Math.min(s.decisions.length+2,3)};
    s=applyOpponentAdaptation(s);
    return {...game,session:s,awaitingDecision:false};
  }
  if(optionId!==null)return game;
  const advanced=advanceMatchClockBlock(s);
  if(advanced===s)return game;
  s={...advanced,liveMinute:currentMatchMinute(advanced)};
  if(s.liveMinute===90){
    const result=finalizeMatchdaySession(s);
    return {...game,session:s,result,awaitingDecision:false,failed:!result};
  }
  return {...game,session:s,awaitingDecision:true};
}
