// FM 7.5: correlate an explicit role-development plan with applied training evidence.
function date(d) {
  const season=typeof d?.season==="string"&&/^[1-9][0-9]*$/.test(d.season)?Number(d.season):d?.season;
  return Number.isSafeInteger(season)&&season>0&&Number.isSafeInteger(d?.week)&&d.week>0&&Number.isSafeInteger(d?.day)&&d.day>=1&&d.day<=7?{season,week:d.week,day:d.day}:null;
}
function before(a,b){return Boolean(a&&b&&a.season===b.season&&(a.week<b.week||a.week===b.week&&a.day<b.day))}
function id(s){return typeof s==="string"&&s.trim().length>0}
export function normalizeDevelopmentTarget(t){
  return id(t?.roleId)&&id(t?.roleName)?{roleId:t.roleId,roleName:t.roleName}:null;
}
export function completedDevelopmentPlans(threads,event){
  const d=date(event);
  if(!d||event?.kind!=="training_completed"||!id(event.scope)||!Array.isArray(event.milestones)||!Array.isArray(threads))return [];
  const done=new Set(threads.flatMap(t=>Array.isArray(t?.sourceSignals)?t.sourceSignals:[]).filter(s=>typeof s==="string"&&s.startsWith("development-plan:")));
  const result=[],used=new Set();
  for(const m of event.milestones){
    if(m?.type!=="role"||!id(m.playerId)||!id(m.targetId)||!Number.isFinite(m.before)||!Number.isFinite(m.after)||m.before<0||m.after>100||m.after<=m.before)continue;
    const plans=threads.filter(t=>{
      const target=normalizeDevelopmentTarget(t?.developmentTarget),answered=date(t?.resolvedAt);
      const delivered=date({season:t?.deliveredSeason,week:t?.deliveredWeek,day:t?.deliveredDay});
      return t?.type==="assistant"&&t.eventKind==="role_changed"&&id(t.id)&&t.id.startsWith("inbox:selection:")&&t.playerId===m.playerId&&id(t.playerName)&&target?.roleId===m.targetId&&t.resolvedChoiceId==="plan_role_training"&&Array.isArray(t.choices)&&t.choices.some(c=>c.id==="plan_role_training")&&delivered&&answered&&delivered.season===answered.season&&!before(answered,delivered)&&before(answered,d)&&!done.has("development-plan:"+t.id);
    }).sort((a,b)=>b.resolvedAt.week-a.resolvedAt.week||b.resolvedAt.day-a.resolvedAt.day);
    const p=plans[0];
    if(!p||plans.slice(1).some(t=>t.resolvedAt.week===p.resolvedAt.week&&t.resolvedAt.day===p.resolvedAt.day)||used.has(p.id))continue;
    used.add(p.id);
    result.push({planId:p.id,playerId:p.playerId,playerName:p.playerName,roleId:m.targetId,roleName:p.developmentTarget.roleName,before:m.before,after:m.after,date:d});
  }
  return result;
}
