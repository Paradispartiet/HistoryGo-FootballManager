// Optional historical selection policy, initially exercised only in research CI.
// Never changes canonical players, club counts, History Go unlocks or saves.
import {resolveClubSquadAccess,listClubPoolPlayers} from "./football-club-squad.js";

export const HISTORICAL_SELECTION_VERSION="historygo-football-manager.historical-selection.v1";

export function resolveHistoricalSelection({club,players=[],review,unlockedPlaceIds=[],candidateIds=null,squadSize=15,existingSave=false}={}){
  const access=resolveClubSquadAccess({club,players,unlockedPlaceIds,candidateIds,squadSize});
  if(!access)return null;
  const archive=listClubPoolPlayers({clubId:club.id,players});
  const fullIds=new Set(archive.map(p=>p.id));
  const ordinaryAvailable=access.mode==="heritage"?access.clubPoolIds:access.baseSquad;
  const records=Array.isArray(review?.players)?review.players:[];
  const decisionIds=new Set(records.map(r=>r.playerId));
  const validReview=review?.clubId===club.id&&decisionIds.size===records.length&&
    records.length===archive.length&&records.every(r=>fullIds.has(r.playerId)&&["qualifies_in_review","needs_review","defer"].includes(r.decision));
  const base={version:HISTORICAL_SELECTION_VERSION,clubId:club.id,archiveIds:[...fullIds],ordinaryAccess:access,ordinaryAvailableIds:[...ordinaryAvailable]};
  const fallback=reason=>({...base,mode:"ordinary",reason,availableIds:[...ordinaryAvailable],selectionAccess:null});
  // A saved season keeps the existing canonical access contract even if the
  // review is complete. An opt-in new historical mode is a separate policy.
  if(existingSave)return fallback("preserve_existing_save");
  if(!validReview)return fallback("review_missing_or_stale");
  const eligible=new Set(records.filter(r=>r.decision==="qualifies_in_review").map(r=>r.playerId));
  const selected=archive.filter(p=>eligible.has(p.id));
  const selectionAccess=resolveClubSquadAccess({club,players:selected,unlockedPlaceIds,candidateIds,squadSize});
  if(selectionAccess.mode==="unavailable")return fallback("insufficient_playable_selection");
  const selectedAvailable=selectionAccess.mode==="heritage"?selectionAccess.clubPoolIds:selectionAccess.baseSquad;
  // New, opt-in selection must not bypass the ordinary stadium lock. A
  // pre-visit curated roster is merely the intersection of two allowed pools.
  const ordinarySet=new Set(ordinaryAvailable);
  const availableIds=selectedAvailable.filter(id=>ordinarySet.has(id));
  // Never replace a playable ordinary starter squad with an incomplete one.
  // Before visiting, expose the curated preview only if its available set
  // covers the entire selected base squad, otherwise retain ordinary access.
  if(selectionAccess.mode==="base"&&availableIds.length!==selectedAvailable.length)
    return {...fallback("visit_required_for_curated_roster"),eligibleIds:[...eligible],previewAvailableIds:availableIds};
  return {...base,mode:"historical",reason:null,eligibleIds:[...eligible],availableIds,selectionAccess};
}

export function resolveHistoricalFixtureAccess({selection,fixture}={}){
  const rows=Array.isArray(fixture?.players)?fixture.players:[];
  const ids=rows.map(r=>Array.isArray(r)?r[1]:r?.id);
  const valid=ids.length===11&&ids.every(id=>typeof id==="string"&&id.length>0)&&new Set(ids).size===11;
  if(!selection||!valid)return {ready:false,reason:"invalid_fixture",missingIds:[]};
  const archive=new Set(selection.archiveIds);
  const outside=ids.filter(id=>!archive.has(id));
  if(outside.length)return {ready:false,reason:"fixture_identity_missing",missingIds:outside};
  // Match-specific XIs can include ordinary historical squad players excluded
  // from the legends shortlist, but never grant them to ordinary club saves.
  // Their eligibility is governed by canonical club access, not legend status.
  const ordinary=new Set(selection.ordinaryAvailableIds);
  const missingIds=ids.filter(id=>!ordinary.has(id));
  return {ready:missingIds.length===0,reason:missingIds.length?"stadium_access_required":null,missingIds,playerIds:ids};
}
