// FM AI 11.1: coupled, read-only replay of the same validated campaign.
import {buildStrategicManagerAdvice} from "./football-manager-strategic-advisor.js";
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
  if(!rc||!dc||!Array.isArray(rc.conditions)||!Array.isArray(dc.conditions))return fail("Samordnet fysisk grunnlag og treningsgrunnlag kreves.");
  const strategy=buildStrategicManagerAdvice(args);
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
        return {playerId:p.playerId,roleId:p.roleId,status:a.length===1?a[0].fit?.status:null};
      });
      if(usage.some(p=>!statuses.includes(p.status)))return fail("Kampens rollegrunnlag kunne ikke verifiseres.");
      matches.push({match,usage});
    }
  }catch{return fail("Lagmotoren kunne ikke bekrefte kampplanen.");}
  const roles=byId(dc.roles,"id"),initialStore=normalizeRoleFamiliarity(dc.roleFamiliarity);
  const rolePairs=new Map(verified.filter(p=>p.role).map(p=>[p.playerId,new Set([p.role.roleId])]));
  const addRole=(id,role)=>{if(!ids.has(id)||!roles.has(role))return;const set=rolePairs.get(id)??new Set();set.add(role);rolePairs.set(id,set);};
  for(const {usage} of matches)for(const p of usage)addRole(p.playerId,p.roleId);
  for(const a of existing)addRole(a.playerId,a.roleId);
  const {matchIntensity,trainingIntensity}=rc;
  function run(withExtra){
    let conditions=initial,store=initialStore;const weeks=[];let blocked=null;
    for(const {match,usage} of matches){
      const before=byId(conditions,"playerId");
      const unsafe=usage.filter(p=>{const c=before.get(p.playerId);return !c||isInjured(c)||returnToPlayAdvice(c,{intensity:matchIntensity}).recommendedMinutes<90;});
      if(unsafe.length){blocked={round:match.round,playerIds:unsafe.map(p=>p.playerId)};break;}
      conditions=applyMatchLoad(conditions,{played:usage.map(p=>({playerId:p.playerId,minutes:90})),intensity:matchIntensity});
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
        for(const p of candidates){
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
        applied:output.reports.filter(p=>p.applied).map(p=>({playerId:p.playerId,trackId:p.trackId,source:assignments.find(a=>a.playerId===p.playerId).source})),
        skipped:[...skipped,...output.reports.filter(p=>!p.applied).map(p=>({playerId:p.playerId,trackId:p.trackId,source:assignments.find(a=>a.playerId===p.playerId)?.source,reason:"engine_rejected"}))],
        players:verified.map(p=>({playerId:p.playerId,name:p.name,minutes:usage.some(u=>u.playerId===p.playerId)?90:0,
          before:conditionView(before.get(p.playerId)),postMatch:conditionView(postMatch.get(p.playerId)),afterRecovery:conditionView(recovered.get(p.playerId)),
          after:conditionView(after.get(p.playerId)),roles:[...(rolePairs.get(p.playerId)??[])].sort(stable).map(roleId=>({roleId,value:getRoleFamiliarity(store,p.playerId,roleId)}))}))});
    }
    return {weeks,blocked,completedRounds:weeks.length,plannedMinutes:990*weeks.length};
  }
  const reference=run(false),withExtra=run(true),comparableRounds=Math.min(reference.completedRounds,withExtra.completedRounds);
  const comparisons=comparableRounds?reference.weeks[comparableRounds-1].players.map(p=>{
    const other=withExtra.weeks[comparableRounds-1].players.find(x=>x.playerId===p.playerId);
    return {playerId:p.playerId,name:p.name,reference:p.after,withExtra:other.after,loadDelta:round(other.after.load-p.after.load),
      roles:p.roles.map(r=>({roleId:r.roleId,reference:r.value,withExtra:other.roles.find(x=>x.roleId===r.roleId).value}))};
  }):[];
  return {status:"coupled",execution:false,engineAuthority:true,jointEffectsSimulated:true,horizon,capacity,coverage:{known:verified.length,active:active.size},
    selectedProfile:strategy.selectedProfile,reference,withExtra,comparableRounds,comparisons,
    limitation:"Samme eksisterende balanserte kampplan i begge scenarioer, 90 minutter per starter. Hver uke: kamp, lagrestitusjon, individuell trening; også etter siste kamp. Eksisterende tildelinger antas gjentatt, reserverer plass og endres ikke. Ekstra forslag fra opprinnelig vurdering kontrolleres på nytt hver uke; ved endret fysisk status kan andre dokumenterte kandidater få ledig plass. Grense 65 for ekstra belastning eller rolletrening. Et scenario stopper før en kamp som overskrider fysisk veiledning. Ingen ny laguttaksoptimalisering, tilfeldige skader, svakhetstrening, psykologi-, løfte- eller kampresultatprognoser. Nøytral læringsfaktor. Ingen lagring."};
}
