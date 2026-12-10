import { buildMatchClockSchedule, nextMatchClockBlock } from "./football-match-clock-schedule.js";

// Authored scenarios still name a manager event, not a microperiod.
// Resolve exactly once, immediately before its manager decision.
// The scenario itself and its period are never rewritten.
export function currentScheduledMatchEvent(session) {
  const timeline=Array.isArray(session?.timeline)?session.timeline:[];
  const simulationPeriod=timeline.length;
  if(session?.matchClockVersion!==2) {
    return {event:session?.events?.[simulationPeriod],authoredPeriod:simulationPeriod,simulationPeriod};
  }
  if(!Array.isArray(session.timeline)||!Array.isArray(session.events))return null;
  const schedule=buildMatchClockSchedule(session.events.length,2);
  const period=nextMatchClockBlock(schedule,timeline)?.[0];
  if(!period || period.managerEventIndex===null)return null;
  if(session.phase!==`event_${period.block+1}` ||
     !Array.isArray(session.decisions)||session.decisions.length!==period.block)return null;
  return {event:session.events[period.managerEventIndex],
    authoredPeriod:period.managerEventIndex,simulationPeriod,minute:period.range.to};
}
