// FM AI 11.9 — audit recommendation adherence, not sporting outcomes or causation.
import {summarizeCareerMemory} from "./football-manager-career-memory.js";
const round=x=>Math.round(x*100)/100;
const stable=(a,b)=>a<b?-1:a>b?1:0;
export const REVIEW_MINUTE_THRESHOLD=90;
function summarizePeriods(entries){
  const periods=[],players=new Map();let planned=0,actual=0,absolute=0,over=0,under=0,large=0,observations=0,playerRounds=0;
  for(const e of entries){
    let pMinutes=0,aMinutes=0,abs=0,largeCount=0,overCount=0,underCount=0;
    for(const p of e.players){
      const d=p.actualMinutes-p.plannedMinutes,ad=Math.abs(d);
      pMinutes+=p.plannedMinutes;aMinutes+=p.actualMinutes;abs+=ad;
      if(d>=REVIEW_MINUTE_THRESHOLD)overCount++;
      if(d<=-REVIEW_MINUTE_THRESHOLD)underCount++;
      if(ad>=REVIEW_MINUTE_THRESHOLD)largeCount++;
      const row=players.get(p.playerId)??{playerId:p.playerId,periods:0,overPeriods:0,underPeriods:0,plannedMinutes:0,actualMinutes:0,absoluteMinutes:0};
      row.periods++;row.overPeriods+=Number(d>=REVIEW_MINUTE_THRESHOLD);row.underPeriods+=Number(d<=-REVIEW_MINUTE_THRESHOLD);
      row.plannedMinutes+=p.plannedMinutes;row.actualMinutes+=p.actualMinutes;row.absoluteMinutes+=ad;players.set(p.playerId,row);
    }
    periods.push({season:e.asOf.season,seasonKey:e.seasonKey,key:e.key,firstRound:e.fixtures[0].round,lastRound:e.fixtures.at(-1).round,
      rounds:e.fixtures.length,coveredPlayers:e.players.length,plannedMinutes:pMinutes,actualMinutes:aMinutes,
      signedDelta:round(aMinutes-pMinutes),absoluteDelta:round(abs),meanAbsoluteMinutesPerPlayerRound:round(abs/(e.players.length*e.fixtures.length)),
      overCount,underCount,largeCount});
    planned+=pMinutes;actual+=aMinutes;absolute+=abs;over+=overCount;under+=underCount;large+=largeCount;observations+=e.players.length;playerRounds+=e.players.length*e.fixtures.length;
  }
  periods.sort((a,b)=>b.season-a.season||b.lastRound-a.lastRound||stable(a.key,b.key));
  const repeated=[...players.values()].filter(p=>p.overPeriods>=2||p.underPeriods>=2).map(p=>({...p,
    direction:p.overPeriods>=2&&p.underPeriods===0?"over":p.underPeriods>=2&&p.overPeriods===0?"under":"mixed"}))
    .sort((a,b)=>b.absoluteMinutes-a.absoluteMinutes||stable(a.playerId,b.playerId));
  return {periods,periodCount:periods.length,coveredObservations:observations,uniquePlayers:players.size,playerRounds,
    plannedMinutes:round(planned),actualMinutes:round(actual),signedDelta:round(actual-planned),absoluteDelta:round(absolute),
    meanAbsoluteMinutesPerPlayerRound:playerRounds?round(absolute/playerRounds):null,
    overObservations:over,underObservations:under,largeObservations:large,
    periodsWithLargeDeviation:periods.filter(p=>p.largeCount>0).length,repeated};
}
export function buildStrategicSelfReview(entries,context){
  const archive=summarizeCareerMemory(entries,context);
  if(archive.status!=="memory")return archive;
  const current=summarizePeriods(archive.seasons.filter(s=>!s.historical).flatMap(s=>s.experiences));
  const historical=archive.seasons.filter(s=>s.historical&&s.experiences.length).map(s=>({season:s.season,seasonKey:s.seasonKey,...summarizePeriods(s.experiences)}));
  // Historical evidence is not used to set current review cadence.
  const shorten=current.periodsWithLargeDeviation>=2;
  const cadence={suggestedRounds:shorten?2:3,reason:shorten?"repeated_period_deviations":current.periodCount<2?"insufficient_current_periods":"standard_review",
    basisPeriods:current.periodsWithLargeDeviation};
  return {status:"self_review",execution:false,current,historical,excludedCount:archive.excludedCount,cadence,
    limitation:"Måler samsvar mellom planlagt og registrert samlet kampbruk for de arkiverte spillerne. Absolutte avvik summeres før gjennomsnitt; motsatte avvik kan ikke utligne hverandre. Gjennomsnitt per spiller-runde er total absolutt periodeforskjell delt på antall observerte spiller-runder, ikke avvik for hver enkelt kamp. Uregistrerte spillere og kamper inngår ikke. Historiske sesonger vises separat og kan ikke valideres på nytt. Arkivet inneholder ikke kontrafaktiske kampresultater, og gir ikke bevis på rådenes sportslige kvalitet. To aktive, ikke-overlappende perioder med minst ett avvik på 90 minutter gir forslag om kontroll etter to kamper i stedet for tre. Dette er en valgt kontrollregel, ikke modelltrening eller automatisk lagendring."};
}
