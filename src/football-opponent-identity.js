// Deterministic, read-only opponent identity prerequisite. No current/historical XI claim, skill estimate, match effect or player unlock.
// Only explicit sourced played-for affiliations and catalogue positions; broad group-only positions are excluded.
export function buildSimulatedOpponentXI({clubId,formation,players}={}) {
  const valid=v=>typeof v==="string"&&v.trim().length>0;
  const arr=v=>Array.isArray(v)?v:[];
  const slots=formation?.slots;
  if(!valid(clubId)||!valid(formation?.id)||!Array.isArray(slots)||slots.length!==11||
     slots.some(s=>!valid(s?.slotId)||!valid(s?.position))||new Set(slots.map(s=>s.slotId)).size!==11||
     slots.filter(s=>s.position==="GK").length!==1||!Array.isArray(players))return null;
  const counts=new Map();
  for(const p of players)if(valid(p?.id))counts.set(p.id,(counts.get(p.id)||0)+1);
  const eligible=players.filter(p=>valid(p?.id)&&counts.get(p.id)===1&&valid(p.name)&&p.positionSource!=="gruppe"&&
    arr(p.clubAffiliations).some(a=>a?.clubId===clubId&&a.relation==="played_for"&&a.source==="belagt"));
  const choices=new Map(slots.map(s=>[s.slotId,eligible.filter(p=>!arr(p.poorFits).includes(s.position)&&
    (arr(p.naturalPositions).includes(s.position)||arr(p.usablePositions).includes(s.position)))
    .sort((a,b)=>Number(arr(b.naturalPositions).includes(s.position))-Number(arr(a.naturalPositions).includes(s.position))||
      (a.id<b.id?-1:a.id>b.id?1:0))]));
  const assigned=new Map(),owner=new Map();
  function match(slot,seen){
    for(const p of choices.get(slot.slotId)){
      if(seen.has(p.id))continue;
      seen.add(p.id);
      if(!owner.has(p.id)||match(owner.get(p.id),seen)){
        assigned.set(slot.slotId,p);owner.set(p.id,slot);return true;
      }
    }
    return false;
  }
  const order=[...slots].sort((a,b)=>choices.get(a.slotId).length-choices.get(b.slotId).length||
    (a.slotId<b.slotId?-1:a.slotId>b.slotId?1:0));
  if(!order.every(s=>match(s,new Set())))return null;
  return {version:1,basis:"simulated_catalogue_xi_not_historical_lineup",clubId,formationId:formation.id,
    lineup:slots.map(s=>{const p=assigned.get(s.slotId);return {slotId:s.slotId,position:s.position,playerId:p.id,name:p.name,
      fit:arr(p.naturalPositions).includes(s.position)?"natural":"usable",affiliationSource:"belagt"};})};
}

/** Freeze a simulated XI only for an identified ordinary league fixture.
 * A leading formation token is a simulation input from the style description,
 * not proof of the club's current or historical lineup. Unsupported shapes
 * fail closed rather than substituting a generic 4-3-3.
 */
export function createOpponentFixtureIdentity({opponent,formations,players,ownPlayerIds=[]}={}) {
  const valid=v=>typeof v==="string"&&v.trim().length>0;
  if(opponent?.isClubProfile!==true||opponent.isPlayoff||
    !valid(opponent.id)||!valid(opponent.matchId)||
    !["home","away"].includes(opponent.homeAway)||
    !Number.isInteger(opponent.round)||opponent.round<1||
    !Array.isArray(formations)||!Array.isArray(players)||!Array.isArray(ownPlayerIds))return null;
  const shape=typeof opponent.inPossessionShape==="string"
    ?opponent.inPossessionShape.trim().match(/^(\d-\d-\d(?:-\d)?)(?=\s|$)/)?.[1]:null;
  const matching=formations.filter(f=>f?.id===shape);
  if(!shape||matching.length!==1)return null;
  const excluded=new Set(ownPlayerIds);
  const xi=buildSimulatedOpponentXI({clubId:opponent.id,formation:matching[0],
    players:players.filter(p=>!excluded.has(p?.id))});
  return xi?{...xi,fixtureId:opponent.matchId,homeAway:opponent.homeAway,round:opponent.round,
    formationBasis:"leading_token_in_club_style_description"}:null;
}

/** Validate stored identity structurally, without recomputing a played fixture. */
export function readOpponentFixtureIdentity(session) {
  const x=session?.opponentIdentity,o=session?.opponent;
  const valid=v=>typeof v==="string"&&v.trim().length>0;
  if(x?.version!==1||x.basis!=="simulated_catalogue_xi_not_historical_lineup"||
     x.formationBasis!=="leading_token_in_club_style_description"||
     o?.isClubProfile!==true||o.isPlayoff||!valid(x.clubId)||x.clubId!==o.id||
     !valid(x.fixtureId)||x.fixtureId!==o.matchId||
     !["home","away"].includes(x.homeAway)||x.homeAway!==o.homeAway||
     !Number.isInteger(x.round)||x.round<1||x.round!==o.round||
     !valid(x.formationId)||!Array.isArray(x.lineup)||x.lineup.length!==11||
     x.lineup.some(p=>!valid(p?.playerId)||!valid(p.name)||!valid(p.slotId)||!valid(p.position)||
       p.affiliationSource!=="belagt"||!["natural","usable"].includes(p.fit))||
     new Set(x.lineup.map(p=>p.playerId)).size!==11||new Set(x.lineup.map(p=>p.slotId)).size!==11||
     x.lineup.filter(p=>p.position==="GK").length!==1)return null;
  const own=new Set([...(Array.isArray(session.lineupSnapshot)?session.lineupSnapshot:[]),
    ...(Array.isArray(session.benchSnapshot)?session.benchSnapshot:[])].map(p=>p?.playerId));
  return x.lineup.some(p=>own.has(p.playerId))?null:x;
}
