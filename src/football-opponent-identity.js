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
