// Clock V2 foundation. Pure schedule only; does not run or activate any
// tactical engine. Keep manager phases independent from simulation periods.
// Legacy saved games retain their existing four-period schedule.
export function buildMatchClockSchedule(eventCount, version = 1) {
  if (!Number.isInteger(eventCount) || eventCount < 0 || eventCount > 3) return null;
  if (version !== 1 && version !== 2) return null;
  // Only the standard three-decision match is eligible for the pilot.
  if (version === 2 && eventCount !== 3) return null;
  const pauses = version === 2 ? [20, 45, 70, 90]
    : Array.from({length:eventCount+1}, (_,i)=>Math.round((i+1)*90/(eventCount+1)));
  const ends = version === 2 ? Array.from({length:18},(_,i)=>(i+1)*5) : pauses;
  return ends.map((to, segment) => {
    const from = segment===0 ? 1 : ends[segment-1]+1;
    const block = pauses.findIndex(end=>to<=end);
    const boundary = to===pauses[block];
    return {segment,range:{from,to},block,
      managerEventIndex:boundary && block<eventCount ? block : null,
      endsBlock:boundary, fullTime:to===90,
      durationMinutes:to-from+1,
      // Time share is a scheduling fact, NOT an instruction to re-roll
      // fixed tactical xG deltas or specialist scenarios 18 times.
      durationShare:(to-from+1)/90};
  });
}

// Return the next unfinished manager block. Validate the played prefix
// before deriving the cursor so malformed saves cannot skip a decision.
export function nextMatchClockBlock(schedule,timeline) {
  if (!Array.isArray(schedule) || !schedule.length || !Array.isArray(timeline) ||
      timeline.length>schedule.length) return null;
  if (!timeline.every((entry,i)=>entry?.segment===schedule[i].segment &&
      entry.range?.from===schedule[i].range.from && entry.range?.to===schedule[i].range.to)) return null;
  const next=schedule[timeline.length];
  if (!next) return null;
  return schedule.slice(timeline.length).filter(period=>period.block===next.block);
}
