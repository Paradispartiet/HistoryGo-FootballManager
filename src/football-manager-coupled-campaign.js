import {prepareSeasonPlanCatalogue,chooseOpponentPlan} from "./football-manager-opponent-plan-selection.js";
// FM AI 11.1: coupled, read-only replay of the same validated campaign.
import {buildStrategicManagerAdvice} from "./football-manager-strategic-advisor.js";
import {buildLineupPortfolio} from "./football-manager-lineup-advisor.js";
import {prepareOpponentAdvice} from "./football-manager-opponent-advisor.js";
import {adaptiveLineupKey,adaptiveCandidateLimit,chooseAdaptiveLineup} from "./football-manager-adaptive-lineup.js";
import {buildPlayerDevelopmentAdvice} from "./football-manager-development-advisor.js";
import {getIndividualTrack,calculateIndividualCapacity,resolveIndividualTrainingWeek} from "./football-individual-training.js";
import {applyMatchLoad,applyWeeklyRecovery,applyIndividualTrainingEffects,isInjured,returnToPlayAdvice} from "./football-player-condition.js";
import {recordMatchRoleUsage,applyTrainingRoleGrowth,getRoleFamiliarity,normalizeRoleFamiliarity} from "./football-role-familiarity-engine.js";
const rows=x=>Array.isArray(x)?x:[];
const statuses=["perfekt","god","brukbar","feilbrukt"];
const stable=(a,b)=>a<b?-1:a>b?1:0;
const round=x=>Math.round(x*100)/100;
const byId=(list,key)=>new Map(rows(list).map(x=>[x?.[key],x]));
const shape=c=>JSON.stringify([c?.load,c?.form,c?.returnWeeks,c?.matchesPlayed,c?.minutesPlayed,c?.consecutiveFullMatches,c?.injury?.weeksOut??null]);
const conditionView=c=>({load:c.load,returnWeeks:c.returnWeeks,injuryWeeks:c.injury?.weeksOut??0,form:c.form});
const trainingThreshold=65;

export function buildCoupledCampaignAdvice(args={}){
  const fail=reason=>({status:"unavailable",reason,execution:false});
  const {snapshot,teamFit,evaluate,rotationContext:rc,developmentContext:dc,horizon=3}=args;
  const adaptive=args.adaptive===true;
  const seasonPlanning=adaptive&&args.seasonPlanning===true;
  const clubPriority=seasonPlanning?args.clubPriority??null:null;
  const opponentCatalogue=seasonPlanning&&args.opponentPlanContext?prepareSeasonPlanCatalogue({...args.opponentPlanContext,currentPlan:rc?.plan,matchIntensity:rc?.matchIntensity}):null;
  if(seasonPlanning&&args.opponentPlanContext&&!opponentCatalogue)return fail("Gyldig kampplankatalog kreves.");
  if(clubPriority!==null&&!["sports","sustainability","development"].includes(clubPriority))return fail("Ukjent klubbprioritering.");
  if(!rc||!dc||!Array.isArray(rc.conditions)||!Array.isArray(dc.conditions))return fail("Samordnet fysisk grunnlag og treningsgrunnlag kreves.");
  let seasonFixtures=null;
  if(seasonPlanning){
    if(!Number.isSafeInteger(horizon)||horizon<4||horizon>9||!Array.isArray(rc.fixtures)||rc.fixtures.length<horizon)
      return fail("Fire til ni dokumenterte, sammenhengende serierunder kreves.");
    seasonFixtures=rc.fixtures.slice(0,horizon);
    const first=seasonFixtures[0],seen=new Set();
    for(const [i,f] of seasonFixtures.entries()){
      if(typeof f?.fixtureId!=="string"||!f.fixtureId||seen.has(f.fixtureId)||
        !Number.isSafeInteger(f.round)||f.round<1||f.round!==first.round+i||f.isCurrent!==(i===0)||
        !["home","away"].includes(f.homeAway)||typeof f.opponent?.id!=="string"||!f.opponent.id||
        typeof f.opponent?.name!=="string"||!f.opponent.name||
        (first.competitionLabel??null)!==(f.competitionLabel??null))
        return fail("Terminlisten må ha unike, sammenhengende kamper i samme konkurranse.");
      seen.add(f.fixtureId);
    }
  }
  // Seed with the validated short rotation plan; never invent future fixtures.
  const strategy=buildStrategicManagerAdvice(seasonPlanning?{...args,horizon:3}:args);
  if(strategy.status!=="strategic"||!strategy.plan||!strategy.sharedIntensityAssumptions)return fail("En fullstendig strategisk kampplan med samme intensiteter kreves.");
  const development=buildPlayerDevelopmentAdvice({...dc,snapshot,teamFit});
  if(development.status!=="development")return fail(development.reason);
  const active=byId(snapshot.evidence,"playerId"),people=byId(dc.players,"id"),known=byId(dc.conditions,"playerId"),rotation=byId(rc.conditions,"playerId");
  const verified=development.players.filter(p=>p.physicalKnown&&rotation.has(p.playerId)&&
    rc.conditions.filter(c=>c?.playerId===p.playerId).length===1&&shape(known.get(p.playerId))===shape(rotation.get(p.playerId)));
  const ids=new Set(verified.map(p=>p.playerId));
  const initial=verified.map(p=>({...known.get(p.playerId),injury:known.get(p.playerId).injury?{...known.get(p.playerId).injury}:null}));
  const capacity=calculateIndividualCapacity(dc.catalogue,{staffCategories:dc.staffCategories});
  const existing=rows(dc.assignments);
  if(existing.length>capacity||new Set(existing.map(a=>a?.playerId)).size!==existing.length||
    existing.some(a=>!active.has(a?.playerId)||!getIndividualTrack(dc.catalogue,a?.trackId)))return fail("Eksisterende treningstildelinger er ugyldige eller overskrider kapasiteten; ingen tildeling endres.");
  const reserved=new Set(existing.map(a=>a.playerId));
  const candidates=verified.filter(p=>p.proposal&&!reserved.has(p.playerId)).sort((a,b)=>a.priority-b.priority||
    (b.history.pending??0)-(a.history.pending??0)||(b.load??0)-(a.load??0)||
    (a.role?.familiarity.value??101)-(b.role?.familiarity.value??101)||stable(a.playerId,b.playerId));
  const matches=[];
  try{
    for(const match of strategy.plan.matches){
      if(match.lineup.length!==11||match.lineup.some(p=>!ids.has(p.playerId)||p.minutes!==90))return fail("Kampplanen mangler samsvarende fysisk grunnlag.");
      const fit=evaluate(Object.fromEntries(match.lineup.map(p=>[p.slotId,{playerId:p.playerId,roleId:p.roleId}])));
      const assignments=rows(fit.assignments).filter(a=>a?.isComplete===true);
      if(fit.completeCount!==11||fit.teamScore!==match.teamScore||assignments.length!==11)return fail("Kampens rollegrunnlag kunne ikke verifiseres.");
      const usage=match.lineup.map(p=>{
        const a=assignments.filter(a=>a.slot?.slotId===p.slotId&&a.player?.id===p.playerId&&a.role?.id===p.roleId);
        return {slotId:p.slotId,position:p.position,playerId:p.playerId,roleId:p.roleId,status:a.length===1?a[0].fit?.status:null};
      });
      if(usage.some(p=>!statuses.includes(p.status)))return fail("Kampens rollegrunnlag kunne ikke verifiseres.");
      matches.push({match,usage,teamScore:fit.teamScore,fit});
    }
  }catch{return fail("Lagmotoren kunne ikke bekrefte kampplanen.");}
  if(seasonPlanning){
    const seed=matches.slice();
    if(seed.length!==3)return fail("En verifisert tre-kampers referanse kreves.");
    for(let i=seed.length;i<horizon;i++){
      const original=seed[i%seed.length],fixture=seasonFixtures[i];
      matches.push({...original,match:{...original.match,fixtureId:fixture.fixtureId,round:fixture.round,
        opponentId:fixture.opponent.id,opponentName:fixture.opponent.name,homeAway:fixture.homeAway}});
    }
  }
  const roles=byId(dc.roles,"id"),initialStore=normalizeRoleFamiliarity(dc.roleFamiliarity);
  const pool=new Map();let extraEvaluations=0;
  const remember=(usage,fit)=>{
    if(usage.length!==11||new Set(usage.map(p=>p.playerId)).size!==11||new Set(usage.map(p=>p.slotId)).size!==11||
      usage.some(p=>!ids.has(p.playerId)||!roles.has(p.roleId)||!statuses.includes(p.status))||
      typeof fit.teamScore!=="number"||!Number.isFinite(fit.teamScore)||fit.teamScore<0||fit.teamScore>100)return;
    const key=adaptiveLineupKey(usage);if(!pool.has(key)&&pool.size<adaptiveCandidateLimit)pool.set(key,{key,usage,teamScore:fit.teamScore,fit});
  };
  if(adaptive){
    for(const m of matches)remember(m.usage,m.fit);
    function verify(lineup,expected=null){
      try{
        if(lineup.length!==11||lineup.some(p=>!ids.has(p.playerId)))return;
        const fit=evaluate(Object.fromEntries(lineup.map(p=>[p.slotId,{playerId:p.playerId,roleId:p.roleId}])));
        if(fit.completeCount!==11||expected!==null&&fit.teamScore!==expected)return;
        const a=rows(fit.assignments).filter(p=>p?.isComplete===true);
        if(a.length!==11)return;
        const usage=lineup.map(p=>{
          const hit=a.filter(x=>x.slot?.slotId===p.slotId&&x.player?.id===p.playerId&&x.role?.id===p.roleId);
          return {...p,status:hit.length===1?hit[0].fit?.status:null};
        });
        remember(usage,fit);
      }catch{/* A failed candidate is not ranked. */}
    }
    const portfolio=buildLineupPortfolio({snapshot,teamFit,evaluate,maxEvaluations:72,includeRotationCandidates:true,
      opponentContext:{fixture:rc.fixtures?.[0],plan:rc.plan}});
    if(portfolio.status==="portfolio")for(const c of portfolio.rotationCandidates)verify(c.lineup,c.teamScore);
    // Include a bounded set of position-compatible players currently absent from the first XI,
    // even if initial physical guidance excluded them. Each round rechecks their availability.
    const template=matches[0].usage,used=new Set(template.map(p=>p.playerId));
    const reserves=verified.filter(p=>!used.has(p.playerId)).sort((a,b)=>stable(a.playerId,b.playerId));
    outer:for(const p of reserves)for(const slot of template){
      if(extraEvaluations>=48||pool.size>=adaptiveCandidateLimit)break outer;
      const player=people.get(p.playerId);
      if(![...rows(player?.naturalPositions),...rows(player?.usablePositions)].includes(slot.position))continue;
      const lineup=template.map(x=>x.slotId===slot.slotId?{...x,playerId:p.playerId}:x);
      if(pool.has(adaptiveLineupKey(lineup)))continue;
      extraEvaluations++;verify(lineup);
    }
    if(!pool.size)return fail("Ingen verifiserte lagalternativer å revurdere.");
  }
  const rolePairs=new Map(verified.filter(p=>p.role).map(p=>[p.playerId,new Set([p.role.roleId])]));
  const addRole=(id,role)=>{if(!ids.has(id)||!roles.has(role))return;const set=rolePairs.get(id)??new Set();set.add(role);rolePairs.set(id,set);};
  for(const {usage} of matches)for(const p of usage)addRole(p.playerId,p.roleId);
  for(const {usage} of pool.values())for(const p of usage)addRole(p.playerId,p.roleId);
  for(const a of existing)addRole(a.playerId,a.roleId);
  const {matchIntensity,trainingIntensity}=rc;
  const rehabTrack=dc.catalogue.tracks.find(t=>t.requires==="injured"&&t.rehabWeeks>0);
  const recoveryTrack=dc.catalogue.tracks.find(t=>t.requires==="none"&&t.loadDelta<0&&t.rehabWeeks===0);
  const roleTrack=dc.catalogue.tracks.find(t=>t.requires==="role"&&t.familiarityGrowth>0);
  function seasonalCandidates(recovered,usage,store){
    const current=byId(usage,"playerId"),out=[];
    for(const p of verified){
      if(reserved.has(p.playerId))continue;
      const c=recovered.get(p.playerId),u=current.get(p.playerId);
      if(!c)continue;
      let track=null,roleId=null,priority=9,familiarity=100;
      if(isInjured(c)){track=rehabTrack;priority=0;}
      else if(c.returnWeeks>0||c.load>=trainingThreshold){track=recoveryTrack;priority=1;}
      else{
        const role=u?u.status==="feilbrukt"?null:u.roleId:p.starter?.status==="feilbrukt"?null:p.role?.roleId;
        if(role&&roles.has(role)&&roleTrack){
          familiarity=getRoleFamiliarity(store,p.playerId,role);
          if(familiarity<100){track=roleTrack;roleId=role;priority=p.history.pending>0?2:3;}
        }
      }
      if(track)out.push({playerId:p.playerId,trackId:track.id,roleId,attributeId:null,priority,
        pending:p.history.pending??0,load:c.load,familiarity});
    }
    return out.sort((a,b)=>a.priority-b.priority||b.pending-a.pending||b.load-a.load||a.familiarity-b.familiarity||stable(a.playerId,b.playerId));
  }
  function run(withExtra,revise=false){
    let conditions=initial,store=initialStore;const weeks=[];let blocked=null;
    const periodMinutes=Object.create(null);
    for(const original of matches){
      const {match}=original;
      const before=byId(conditions,"playerId");
      let choice=adaptive?chooseAdaptiveLineup({candidates:revise?[...pool.values()]:[original],conditions,roleFamiliarity:store,matchIntensity,experiencePriorityIds:revise&&weeks.length===0?args.experiencePriorityIds:[],clubPriority:revise?clubPriority:null,periodMinutes}):null;
      if(adaptive&&!choice){blocked={round:match.round,playerIds:[],reason:"no_eligible_lineup"};break;}
      let roundIntensity=matchIntensity,planPick=null;
      if(revise&&opponentCatalogue&&choice){
        const fixture=rows(rc.fixtures).find(f=>f.fixtureId===match.fixtureId);
        planPick=chooseOpponentPlan({catalogue:opponentCatalogue,fixture,choice,conditions,roleFamiliarity:store,matchIntensity,coachPreference:weeks.length===0?args.coachPlanPreference:null});
        if(planPick){
          const initialChoice=choice;
          choice={...planPick.choice,eligibleCandidates:initialChoice.eligibleCandidates,evaluatedCandidates:initialChoice.evaluatedCandidates,
            bestBalanceValue:initialChoice.bestBalanceValue};
          roundIntensity=planPick.intensity;
        }
      }
      const usage=choice?.candidate.usage??original.usage;
      let selection=null;
      if(choice){
        let opponentEdge=null;
        try{const fixture=rows(rc.fixtures).find(f=>f.fixtureId===match.fixtureId);opponentEdge=prepareOpponentAdvice({fixture,plan:rc.plan,allowFuture:fixture?.isCurrent===false})?.assess(choice.candidate.fit)?.edge??null;}catch{/* No unsupported opponent claim. */}
        if(planPick)opponentEdge=planPick.assessment?.edge??null;
        selection={key:choice.key,teamScore:choice.teamScore,meanPostMatchLoad:choice.meanPostMatchLoad,peakPostMatchLoad:choice.peakPostMatchLoad,
          familiarity:choice.familiarity,balanceValue:choice.balanceValue,bestBalanceValue:choice.bestBalanceValue,eligibleCandidates:choice.eligibleCandidates,
          evaluatedCandidates:choice.evaluatedCandidates,experienceReviewStarters:choice.experienceReviewStarters,
          ...(planPick?{opponentPlan:planPick.report,matchIntensity:roundIntensity}:{}),
          ...(clubPriority&&revise?{clubPriority,periodStarterMinutes:choice.periodStarterMinutes??null}:{}),opponentEdge,changes:usage.filter(p=>!original.usage.some(x=>x.slotId===p.slotId&&x.playerId===p.playerId)).length,
          lineup:usage.map(p=>({...p,name:active.get(p.playerId).name}))};
      }
      const unsafe=usage.filter(p=>{const c=before.get(p.playerId);return !c||isInjured(c)||returnToPlayAdvice(c,{intensity:roundIntensity}).recommendedMinutes<90;});
      if(unsafe.length){blocked={round:match.round,playerIds:unsafe.map(p=>p.playerId)};break;}
      for(const p of usage)periodMinutes[p.playerId]=(periodMinutes[p.playerId]??0)+90;
      conditions=applyMatchLoad(conditions,{played:usage.map(p=>({playerId:p.playerId,minutes:90})),intensity:roundIntensity});
      store=recordMatchRoleUsage(store,usage);
      const postMatch=byId(conditions,"playerId");
      conditions=applyWeeklyRecovery(conditions,{trainingIntensity});
      const recovered=byId(conditions,"playerId"),recoveredLookup=Object.fromEntries(recovered);
      const assignments=[],skipped=[];
      function consider(a,source){
        const c=recovered.get(a.playerId),track=getIndividualTrack(dc.catalogue,a.trackId);
        let reason=null;
        if(!c||!people.has(a.playerId)||!track)reason="missing_evidence";
        else if(track.requires==="weakness")reason="weakness_not_simulated";
        else if(track.requires==="role"&&!roles.has(a.roleId))reason="unknown_role";
        else if(isInjured(c)!==(track.requires==="injured"))reason="injury_state_changed";
        else if((track.requires==="role"||track.loadDelta>0)&&(c.returnWeeks>0||c.load>=trainingThreshold))reason="recovery_priority";
        if(reason){skipped.push({playerId:a.playerId,trackId:a.trackId,source,reason});return false;}
        assignments.push({...a,source});return true;
      }
      // Both arms reserve all existing slots. Repeating the assignments is an explicit scenario, not a save change.
      for(const a of existing)consider(a,"existing");
      if(withExtra){
        let added=0;
        if(seasonPlanning){
          for(const a of seasonalCandidates(recovered,usage,store)){
            if(added>=capacity-existing.length)break;
            if(consider({playerId:a.playerId,trackId:a.trackId,roleId:a.roleId,attributeId:a.attributeId},"extra"))added++;
          }
        }else for(const p of candidates){
          if(added>=capacity-existing.length)break;
          if(consider({playerId:p.playerId,trackId:p.proposal.trackId,roleId:p.proposal.roleId,attributeId:null},"extra"))added++;
        }
      }
      const output=resolveIndividualTrainingWeek({catalogue:dc.catalogue,assignments,playersById:Object.fromEntries(people),
        conditionsById:recoveredLookup,staffCategories:dc.staffCategories,
        playsRoleThisWeek:Object.fromEntries(usage.map(p=>[p.playerId,p.roleId]))});
      conditions=applyIndividualTrainingEffects(conditions,output);
      store=applyTrainingRoleGrowth(store,output.familiarityGains);
      const after=byId(conditions,"playerId");
      weeks.push({round:match.round,fixtureId:match.fixtureId,plannedMinutes:990,usedSlots:assignments.length,reservedSlots:existing.length,
        ...(adaptive?{selection}:{}),
        applied:output.reports.filter(p=>p.applied).map(p=>({playerId:p.playerId,trackId:p.trackId,source:assignments.find(a=>a.playerId===p.playerId).source})),
        skipped:[...skipped,...output.reports.filter(p=>!p.applied).map(p=>({playerId:p.playerId,trackId:p.trackId,source:assignments.find(a=>a.playerId===p.playerId)?.source,reason:"engine_rejected"}))],
        players:verified.map(p=>({playerId:p.playerId,name:p.name,minutes:usage.some(u=>u.playerId===p.playerId)?90:0,
          before:conditionView(before.get(p.playerId)),postMatch:conditionView(postMatch.get(p.playerId)),afterRecovery:conditionView(recovered.get(p.playerId)),
          after:conditionView(after.get(p.playerId)),roles:[...(rolePairs.get(p.playerId)??[])].sort(stable).map(roleId=>({roleId,value:getRoleFamiliarity(store,p.playerId,roleId)}))}))});
    }
    return {weeks,blocked,completedRounds:weeks.length,plannedMinutes:990*weeks.length};
  }
  const reference=run(adaptive),withExtra=run(true,adaptive),comparableRounds=Math.min(reference.completedRounds,withExtra.completedRounds);
  const comparisons=comparableRounds?reference.weeks[comparableRounds-1].players.map(p=>{
    const other=withExtra.weeks[comparableRounds-1].players.find(x=>x.playerId===p.playerId);
    return {playerId:p.playerId,name:p.name,reference:p.after,withExtra:other.after,loadDelta:round(other.after.load-p.after.load),
      roles:p.roles.map(r=>({roleId:r.roleId,reference:r.value,withExtra:other.roles.find(x=>x.roleId===r.roleId).value}))};
  }):[];
  if(adaptive)return {status:"adaptive",execution:false,engineAuthority:true,jointEffectsSimulated:true,horizon,capacity,
    coverage:{known:verified.length,active:active.size},candidatePool:pool.size,extraEvaluations,reference,revised:withExtra,comparableRounds,comparisons,
    ...(seasonPlanning?{seasonPlanning:true,fixtures:seasonFixtures.map(f=>({fixtureId:f.fixtureId,round:f.round,opponentName:f.opponent.name,homeAway:f.homeAway})),referenceSeedRounds:3}:{}),
    limitation:seasonPlanning?"Fire til ni dokumenterte serierunder med én uke mellom kampene. Referansen gjentar den verifiserte tre-kampers uttakssekvensen, men bruker faktisk terminliste; revidert plan vurderer samme avgrensede kandidatpool på nytt. Begge revurderer ekstra individuell trening ut fra simulert fysisk tilstand og dokumentert rolle, med samme prioriteringsregler. Eksisterende trening reserverer plass. Opptrening før restitusjon før rolletrening. Lagfit er dagens motorverdi; ingen nye skader, kampresultater, overganger, tabell, løfteutfall eller endrede klubbmål simuleres. Ikke en full sesongprognose. Ingen lagring.":"Begge scenarioer bruker samme regel for eksisterende og ekstra individuell trening. Referansen beholder opprinnelig kampplan; revidert scenario velger ny XI før hver kamp blant avgrensede, motorverifiserte alternativer. 55 % lagfit og 45 % lav beregnet belastning etter kamp. Blant alternativer innen ett poeng av beste balanse prioriteres faktisk beregnet rollefortrolighet. Motstanderfordel vises, men styrer ikke rangeringen. Fast formasjon, roller per posisjon og kampplan; inntil 48 ekstra posisjonskompatible enkeltbytter fra første planlagte XI. Ikke uttømmende søk, ingen nye kampskader, resultater, svakhetseffekter eller løfteutfall. Lagfit evalueres med dagens spillerdata, rollefortrolighet og belastning oppdateres i simuleringen. Ingen lagring."};
  return {status:"coupled",execution:false,engineAuthority:true,jointEffectsSimulated:true,horizon,capacity,coverage:{known:verified.length,active:active.size},
    selectedProfile:strategy.selectedProfile,reference,withExtra,comparableRounds,comparisons,
    limitation:"Samme eksisterende balanserte kampplan i begge scenarioer, 90 minutter per starter. Hver uke: kamp, lagrestitusjon, individuell trening; også etter siste kamp. Eksisterende tildelinger antas gjentatt, reserverer plass og endres ikke. Ekstra forslag fra opprinnelig vurdering kontrolleres på nytt hver uke; ved endret fysisk status kan andre dokumenterte kandidater få ledig plass. Grense 65 for ekstra belastning eller rolletrening. Et scenario stopper før en kamp som overskrider fysisk veiledning. Ingen ny laguttaksoptimalisering, tilfeldige skader, svakhetstrening, psykologi-, løfte- eller kampresultatprognoser. Nøytral læringsfaktor. Ingen lagring."};
}

export function buildAdaptiveCampaignAdvice(args={}){return buildCoupledCampaignAdvice({...args,adaptive:true});}
