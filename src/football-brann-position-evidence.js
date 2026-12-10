// Generic research-only role filter. Data is injected by the rehearsal.
// Never modifies historical profiles or grants production position permission.
export function createPositionEvidenceFilter(records) {
  if (!Array.isArray(records)) throw new TypeError("Position evidence records required");
  const evidence=records.map(row=>Object.freeze({...row,supported:Object.freeze([...row.supported]),conditional:Object.freeze([...row.conditional]),sources:Object.freeze([...row.sources])}));
  const byId=new Map(evidence.map(row=>[row.id,row]));
  if (byId.size!==evidence.length) throw new Error("Duplicate position evidence identity");
  function classify(playerId,role,position) {
    const record=byId.get(playerId);
    if (!record || !Array.isArray(role?.validPositions) || !role.validPositions.includes(position)) return "excluded";
    if (record.supported.includes(position)) return "supported_research";
    if (record.conditional.includes(position)) return "conditional_research";
    return "excluded";
  }
  function list(playerId,roles,{includeConditional=false}={}) {
    const record=byId.get(playerId);
    if (!record) return [];
    const positions=includeConditional?[...record.supported,...record.conditional]:record.supported;
    return roles.flatMap(role=>positions.filter(position=>classify(playerId,role,position)!=="excluded").map(position=>({roleId:role.id,position,evidence:classify(playerId,role,position),publicationAllowed:false})));
  }
  return Object.freeze({records:Object.freeze(evidence),classify,list});
}
