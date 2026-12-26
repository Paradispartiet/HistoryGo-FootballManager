// AHA FM AI 12.0 — a shared advisory decision, not a second match engine.
import {buildSeasonPlanningAdvice} from "./football-manager-season-planning.js";
import {buildStrategicManagerAdvice} from "./football-manager-strategic-advisor.js";
import {buildExperiencePriorities} from "./football-manager-experience-advisor.js";
import {summarizeCareerMemory} from "./football-manager-career-memory.js";
import {buildStrategicSelfReview} from "./football-manager-strategic-self-review.js";
import {CLUB_PRIORITIES} from "./football-manager-club-strategy.js";
import {coachProfile,COACH_PROFILES} from "./football-coach-dna-app-adapter.js";
import {validCoachCareerContext,coachCareerSteps,proposeCoachCareerStep,coachCareerHistory} from "./football-coach-dna-career.js";
const fail=reason=>({status:"unavailable",reason,execution:false});
const sameDate=(a,b)=>a&&b&&a.season===b.season&&a.week===b.week&&a.day===b.day;
const phaseDay={analysis:1,inbox:2,training:3,match_prep:5,matchday:6};
function readCoach(bridge,context,fixture){
  const career=bridge?.career,c=bridge?.context;
  const profileId=career?.saveId===context.careerId?coachProfile(career.profileId):null;
  if(!profileId)return {status:"manual",profileId:null,proposals:[],history:[],conflicts:[]};
  const header={profileId,name:COACH_PROFILES[profileId],proposals:[],history:[],conflicts:[]};
  if(!validCoachCareerContext(c)||c.saveId!==context.careerId||c.fixtureId!==fixture.fixtureId||
    c.season!==context.asOf.season||c.week!==context.asOf.week||phaseDay[c.phase]!==context.asOf.day||
    typeof bridge.getInputs!=="function")return {...header,status:"unavailable",reason:"Trenerprofilen er valgt, men aktiv forberedelsesfase kan ikke bekreftes."};
  const steps=coachCareerSteps(c,career),proposals=[];let strategyPreference=null;
  for(const kind of steps){
    try{
      const inputs=bridge.getInputs(kind);
      const p=proposeCoachCareerStep(career,c,kind,inputs);
      if(p)proposals.push(p);
      if(kind==="strategy"&&p?.status==="proposal"&&inputs?.strategy?.lineup){
        strategyPreference={profileId,fixtureId:fixture.fixtureId,planId:p.action.planId,
          lineup:Object.fromEntries(Object.entries(inputs.strategy.lineup).map(([slot,x])=>[slot,{playerId:x.playerId,roleId:x.roleId}]))};
      }
    }catch{proposals.push({kind,status:"manual-review",reason:"Trenerforslaget kunne ikke beregnes."});}
  }
  return {...header,status:"ready",proposals,history:coachCareerHistory(career,c),strategyPreference};
}
function coachConflicts(coach,week){
  const conflicts=[];
  for(const p of coach.proposals.filter(p=>p.status==="proposal")){
    if(p.kind==="strategy"){
      const expected=week.selection.opponentPlan?.planId;
      if(expected&&p.action.planId!==expected)conflicts.push({kind:"strategy",coach:p.action.planId,scenario:expected});
    }else if(p.kind==="lineup"){
      const differences=week.selection.lineup.filter(x=>p.action.lineup?.[x.slotId]?.playerId!==x.playerId||p.action.lineup?.[x.slotId]?.roleId!==x.roleId);
      if(differences.length)conflicts.push({kind:"lineup",slots:differences.map(x=>x.slotId)});
    }else if(p.kind==="individual"){
      const different=p.action.assignments.filter(x=>!week.applied.some(a=>a.playerId===x.playerId&&a.trackId===x.trackId));
      if(different.length)conflicts.push({kind:"individual",playerIds:different.map(x=>x.playerId)});
    }
  }
  return conflicts;
}
export function buildUnifiedManagerAdvice({context,memories=[],experiences=[],coachBridge=null,clubContext,priority=null,...args}={}){
  if(!context||!sameDate(context.asOf,args.snapshot?.asOf)||clubContext?.season!==context.asOf.season)return fail("Oppdatert klubb- og karrieregrunnlag kreves.");
  const history=summarizeCareerMemory(memories,context);
  const audit=buildStrategicSelfReview(memories,context);
  const experience=buildExperiencePriorities(experiences,context);
  if(history.status!=="memory"||audit.status!=="self_review"||experience.status!=="priorities")return fail("Karrieregrunnlaget kunne ikke valideres.");
  if(priority!==null&&!CLUB_PRIORITIES.includes(priority))return fail("Ukjent klubbprioritering.");
  const selected=priority??history.suggestedPriority??null;
  const future=context.fixtures.filter(f=>f.status==="scheduled").sort((a,b)=>a.round-b.round);
  const horizon=args.horizon??6,fixtures=args.rotationContext?.fixtures;
  if(!Number.isSafeInteger(horizon)||horizon<4||horizon>9||!Array.isArray(fixtures)||fixtures.length<horizon||
    fixtures.slice(0,horizon).some((f,i)=>f.fixtureId!==future[i]?.fixtureId||f.round!==future[i]?.round))return fail("Fire til ni kommende ligakamper med samsvarende terminliste kreves.");
  if(!args.opponentPlanContext)return fail("Kampplankatalogen mangler.");
  const strategic=buildStrategicManagerAdvice({...args,horizon:3});
  if(strategic.status!=="strategic")return fail(strategic.reason??"Samordnet fysisk og taktisk grunnlag mangler.");
  const coach=readCoach(coachBridge,context,fixtures[0]);
  const scenario=buildSeasonPlanningAdvice({...args,horizon,clubPriority:selected,experiencePriorityIds:experience.priorityPlayerIds,coachPlanPreference:coach.strategyPreference??null});
  if(scenario.status!=="season"||!scenario.revised.weeks.length)return fail(scenario.reason??"Ingen gjennomførbar strategisk kampplan.");
  const first=scenario.revised.weeks[0];
  coach.conflicts=coachConflicts(coach,first);
  coach.simulationPreference=first.selection.opponentPlan?.coachPreference??null;
  const checkpointRounds=Math.min(audit.cadence.suggestedRounds,scenario.revised.completedRounds);
  const checkpointAdvice=checkpointRounds>=2?{status:"season",execution:false,revised:{weeks:scenario.revised.weeks.slice(0,checkpointRounds)}}:null;
  const warnings=[...strategic.warnings];
  if(coach.conflicts.length)warnings.push("Trenerens aktuelle forslag avviker fra sesongscenarioet. Avklar valgene i Coach DNA før gjennomføring.");
  if(coach.proposals.some(p=>p.status==="proposal"&&["program","focus","individual"].includes(p.kind)))warnings.push("Trenerens treningsforslag er separate: scenarioet simulerer eksisterende intensitet og individuelle oppgaver, ikke et nytt Coach DNA-program.");
  return {status:"unified",execution:false,engineAuthority:true,priority:selected,prioritySource:priority!==null?"explicit":selected?"remembered":"balanced",
    club:{name:clubContext.clubName,boardExpectation:clubContext.boardExpectation??null,seasonObjective:clubContext.seasonObjective??null},
    scenario,coach,coverage:strategic.coverage,playerReview:strategic.players.filter(p=>p.reviewReasons.length),
    experience:{used:experience.usedExperiences,signals:experience.signals},memory:{visible:history.visibleCount,suggestedPriority:history.suggestedPriority},
    cadence:audit.cadence,checkpointRounds,checkpointAdvice,warnings,
    limitation:"Én samordnet sesongsimulering bruker eksisterende klubbprioritet, ferske kampbrukssignaler, motstanderplaner, fysisk tilstand og individuell trening. Et fasegyldig Coach DNA-kampplanforslag kan inngå i første simulerte kamp ved identisk XI, verifisert fysisk adgang, minst samme motstanderfordel som opprinnelig plan og innenfor eksisterende balansevindu. Senere kamper bruker ordinær motstanderstrategi. Andre trenerforslag vises separat og markerer avvik; de erstatter ikke lag eller trening i scenarioet. Psykologi og løfter er dokumenterte oppfølgingsbehov, ikke prognoser. Gjennomføring skjer fortsatt gjennom eksisterende Coach DNA- og managerkontroller. Ingen nye modellvekter, databaseendringer eller automatiske handlinger."};
}
