import {GLIMT_HISTORICAL_REVIEW,GLIMT_HISTORICAL_FIXTURES} from "./football-glimt-historical-preview-data.js";
import {resolveHistoricalSelection,resolveHistoricalFixtureAccess} from "./football-historical-selection.js";

// Pure view model: the app's actual canonical access is the authority.
export function buildGlimtHistoricalPreview({club,players,unlockedPlaceIds,candidateIds,squadSize,ordinaryAccess}={}){
  if(club?.id!==GLIMT_HISTORICAL_REVIEW.clubId||!ordinaryAccess)return null;
  const selection=resolveHistoricalSelection({club,players,review:GLIMT_HISTORICAL_REVIEW,unlockedPlaceIds,candidateIds,squadSize});
  if(!selection||selection.reason==="review_missing_or_stale")return null;
  const actual=ordinaryAccess.mode==="heritage"?ordinaryAccess.clubPoolIds:ordinaryAccess.baseSquad;
  if(JSON.stringify(actual)!==JSON.stringify(selection.ordinaryAvailableIds))return null;
  return {archive:selection.archiveIds.length,eligible:selection.eligibleIds?.length||0,
    fixtures:GLIMT_HISTORICAL_FIXTURES.map(f=>({year:f.year,...resolveHistoricalFixtureAccess({selection,fixture:f})}))};
}
export function renderGlimtHistoricalPreview(container,model){
  if(!container||!model)return;
  const doc=container.ownerDocument;
  const details=doc.createElement("details");
  details.dataset.historicalPreview="glimt";
  const title=doc.createElement("summary");
  title.textContent="Historiske lag – forhåndsvisning";
  details.append(title);
  const info=doc.createElement("p");
  info.textContent=model.eligible+" historisk kvalifiserte spillere i et arkiv på "+model.archive+". Dette er en forhåndsvisning; klubbvalget og den ordinære sesongen er uendret.";
  details.append(info);
  const list=doc.createElement("ul");
  for(const fixture of model.fixtures){
    const li=doc.createElement("li");
    li.textContent="Glimt "+fixture.year+" – "+(fixture.ready?"alle 11 spillerne tilgjengelige":fixture.missingIds.length+" spillere krever tilgang");
    list.append(li);
  }
  details.append(list);
  container.append(details);
}
