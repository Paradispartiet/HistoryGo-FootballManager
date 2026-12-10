// Clock V2 accounting foundation: normalized open-play xG only.
// The existing tactical deltas are calibrated per one of four periods.
// Dedicated shots (penalties/duels) are deliberately outside this budget.
// No rounding per microperiod: retain precision until reporting.
const validPair = value => value && ["for","against"].every(side=>Number.isFinite(value[side]));
export function allocateOpenPlayXg(durationMinutes, baselineRate, tacticalDelta) {
  if (!Number.isInteger(durationMinutes) || durationMinutes<1 || durationMinutes>90 ||
      !validPair(baselineRate) || !validPair(tacticalDelta) ||
      ["for","against"].some(side=>baselineRate[side]<0)) return null;
  const share=durationMinutes/90;
  const baseline={},requestedDelta={},expectedGoals={},appliedDelta={};
  for(const side of ["for","against"]) {
    baseline[side]=baselineRate[side]*share;
    requestedDelta[side]=tacticalDelta[side]*4*share;
    // A defensive reduction cannot remove more xG than exists.
    expectedGoals[side]=Math.max(0,baseline[side]+requestedDelta[side]);
    appliedDelta[side]=expectedGoals[side]-baseline[side];
  }
  return {durationMinutes,baseline,requestedDelta,expectedGoals,appliedDelta};
}

// Reporting precision: round cumulative xG, not each independent slice.
// Difference of cumulative rounded totals makes the printed ledger additive.
export function reportClockXg(periods) {
  if (!Array.isArray(periods) || periods.some(p=>!validPair(p?.expectedGoals) ||
      ["for","against"].some(side=>p.expectedGoals[side]<0))) return null;
  const exact={for:0,against:0},previous={for:0,against:0};
  const entries=periods.map(p=>{
    const entry={};
    for(const side of ["for","against"]) {
      exact[side]+=p.expectedGoals[side];
      const cents=Math.round(exact[side]*100);
      entry[side]=(cents-previous[side])/100;
      previous[side]=cents;
    }
    return entry;
  });
  return {entries,total:{for:previous.for/100,against:previous.against/100}};
}
