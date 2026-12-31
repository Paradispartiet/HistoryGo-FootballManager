// Experimental, read-only coach policy. Not wired into runtime.
// Claim references: docs/research/coach-dna-pilots-v1.json.
// Priorities are hand-authored hypotheses, not measured or learned coach behaviour.
export function analyseCoach(profileId, input) {
  const policies = {
    "knutsen-glimt": {
      "build-up": {claims:["K02"],weights:{buildUp:3},why:"Kontrollert oppbygging før gjennombrudd."},
      "wide-combinations": {claims:["K03"],weights:{width:3,relationships:1},why:"Samhandling og støtte rundt kantspilleren."},
      "collective-press": {claims:["K04"],weights:{press:3,relationships:1},why:"Koordinert press med støtte."},
      "transition": {claims:["K05"],weights:{depth:2},why:"Hurtig framdrift når gjenvinningsrommet tillater det."}
    },
    "eggen-rbk-1990s": {
      "transition": {claims:["E02","E03"],weights:{depth:3,relationships:1},why:"Gjennombrudd og koordinerte bevegelser."},
      "role-repetition": {claims:["E03","E05"],weights:{relationships:3,depth:1},why:"Repetisjon av samhandlingsmønstre."},
      "complementary-roles": {claims:["E04"],weights:{balance:3,relationships:1},why:"Komplementære ferdigheter i laget."}
    }
  };
  if (!Object.hasOwn(policies,profileId)) throw new RangeError("Unknown coach profile");
  if (!input || !Number.isInteger(input.revision) || input.revision < 0 || !Array.isArray(input.allowedActions)) throw new TypeError("Missing revision or allowed actions");
  const signals=input.signals;
  const required=["buildUp","width","relationships","press","depth","balance","load"];
  if (!signals || required.some(k=>!Number.isFinite(signals[k])||signals[k]<0||signals[k]>100)) return {profileId,revision:input.revision,status:"insufficient-evidence",recommendation:null,alternatives:[]};
  const locked=new Set(input.lockedActions||[]);
  const allowed=new Set(input.allowedActions);
  const alternatives=Object.entries(policies[profileId]).filter(([id])=>allowed.has(id)&&!locked.has(id)).filter(([id])=>signals.load<80||id!=="collective-press").map(([id,p])=>{
    const contributions=Object.entries(p.weights).map(([key,weight])=>({signal:key,observed:signals[key],priority:weight,contribution:(100-signals[key])*weight}));
    return {actionId:id,claimIds:[...p.claims],explanation:p.why,contributions,priorityScore:contributions.reduce((sum,x)=>sum+x.contribution,0)};
  }).sort((a,b)=>b.priorityScore-a.priorityScore|| (a.actionId<b.actionId?-1:1));
  const recommendation=alternatives[0]?.priorityScore>0?alternatives[0]:null;
  return {profileId,revision:input.revision,status:recommendation?"proposal":"no-proposal",recommendation,alternatives,limitations:"Prototype: manually authored priorities and load guard, not learned weights or verified motor commands; claims refer to provisional research. No action executed."};
}
