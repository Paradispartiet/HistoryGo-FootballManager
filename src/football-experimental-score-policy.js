// Experimental, opt-in score policy. No club-specific bonus and no implicit RNG.
// The live matchday engine is deliberately not changed by this module.
export const SCORE_POLICY_VERSION="poisson-venue-preview.v1";
function finiteXg(x){
  if(!Number.isFinite(x)||x<0||x>6)throw new RangeError("Expected goals must be within 0..6");
  return x;
}
export function adjustVenueXg(xg,{venue="neutral",edge=0}={}){
  const gf=finiteXg(xg?.for),ga=finiteXg(xg?.against);
  if(!["home","away","neutral"].includes(venue)||!Number.isFinite(edge)||edge<0||edge>0.3)
    throw new RangeError("Invalid experimental venue policy");
  const sign=venue==="home"?1:venue==="away"?-1:0;
  // Paired transfer, clipped to keep both rates non-negative without
  // changing total expected goals. No estimated club advantage asserted.
  const shift=sign>0?Math.min(edge,ga,6-gf):sign<0?-Math.min(edge,gf,6-ga):0;
  return {for:gf+shift,against:ga-shift};
}
export function scoreFromUniform(xg,u){
  const rate=finiteXg(xg);
  if(!Number.isFinite(u)||u<0||u>=1)throw new RangeError("Uniform draw must be within [0,1)");
  if(rate===0)return 0;
  let mass=Math.exp(-rate),cdf=mass;
  for(let k=0;k<40;k++){
    if(u<cdf)return k;
    mass*=rate/(k+1);
    cdf+=mass;
  }
  return 40; // negligible floating-point tail; explicit bound
}
export function seededMatchUniforms(seed){
  if(typeof seed!=="string"||!seed)throw new TypeError("Nonempty reproducible seed required");
  let state=2166136261;
  for(let i=0;i<seed.length;i++)state=Math.imul(state^seed.charCodeAt(i),16777619)>>>0;
  const next=()=>{
    state=(state+0x6D2B79F5)>>>0;
    let t=state;
    t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
  return {for:next(),against:next()};
}
export function sampleExperimentalScore(xg,{venue="neutral",edge=0,seed}={}){
  const expectedGoals=adjustVenueXg(xg,{venue,edge});
  const u=seededMatchUniforms(seed);
  const score={for:scoreFromUniform(expectedGoals.for,u.for),against:scoreFromUniform(expectedGoals.against,u.against)};
  return {version:SCORE_POLICY_VERSION,expectedGoals,score,outcome:score.for>score.against?"win":score.for===score.against?"draw":"loss"};
}
