// Clock V2.3 candidate open-play opportunity sampler. Not a live engine.
// Match-wide model assumption: three opportunities per expected goal.
// Stochastic rounding avoids forcing one shot in every five-minute period.
// Sampled shot xG is distinct from the ex-ante opportunity budget.
export function openPlayChanceBudget(xg, range, countRoll) {
  if (!Number.isFinite(xg) || xg<0 || xg>4 ||
      !Number.isInteger(range?.from) || !Number.isInteger(range?.to) ||
      range.from<1 || range.to>90 || range.from>range.to ||
      !Number.isFinite(countRoll) || countRoll<0 || countRoll>=1) return null;
  const expectedCount=3*xg;
  const base=Math.floor(expectedCount);
  const count=base+(countRoll<expectedCount-base?1:0);
  return {budgetXg:xg,expectedCount,count,sampledXg:count/3,
    chances:Array.from({length:count},(_,i)=>({
      minute:range.from+Math.floor((range.to-range.from+1)*(i+.5)/count),
      quality:1/3
    }))};
}

// Dedicated chances remain distinct from the open-play sampler. A scheduled
// specialist shot belongs to exactly one microperiod and must not be copied.
export function dedicatedShotPeriod(schedule, minute) {
  if (!Array.isArray(schedule) || !Number.isInteger(minute) || minute<1 || minute>90) return null;
  const matches=schedule.filter(p=>p?.range?.from<=minute && minute<=p?.range?.to);
  return matches.length===1?matches[0].segment:null;
}
