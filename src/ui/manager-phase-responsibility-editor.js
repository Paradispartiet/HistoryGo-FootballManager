import { PHASE_DUTIES, eligiblePhaseDutyPlayers, resolvePhaseResponsibilities } from "../football-matchday-phase-responsibilities.js";

const phaseLabels={in_possession:"Med ball",defensive_transition:"Defensiv overgang",
  out_of_possession:"Uten ball",offensive_transition:"Offensiv overgang"};
const dutyLabels={depth_cover:"Dybdesikring",screen:"Midtbaneskjerm",first_pressure:"Førsteforsvarer",forward_outlet:"Fremre utløp"};
export function activePhaseSelection(selection,{formationId,planId,lineup}={}){
  return formationId&&selection?.formationId===formationId&&
    resolvePhaseResponsibilities(selection.plan,lineup,planId)?selection.plan:null;
}
export function buildPhaseSelection({formationId,planId,lineup,choices}={}){
  if(!formationId||!planId)return null;
  const phases={};
  for(const [phase,duties] of Object.entries(PHASE_DUTIES)){
    phases[phase]={};
    for(const duty of duties){
      const p=eligiblePhaseDutyPlayers(lineup,duty).find(p=>p.slotId===choices?.[phase]?.[duty]);
      if(!p)return null;
      phases[phase][duty]={slotId:p.slotId,roleId:p.roleId};
    }
  }
  const plan={basis:"authored_phase_plan",evidence:"supported",planId,phases};
  return resolvePhaseResponsibilities(plan,lineup,planId)?{formationId,plan}:null;
}
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
let editorState=null;
export function renderPhaseResponsibilityEditor(host,context,onSave){
  if(!host)return;
  const {formationId,planId,lineup,selection,locked,mode}=context;
  const active=activePhaseSelection(selection,context);
  const signature=JSON.stringify([mode,formationId,planId,lineup,selection,Boolean(locked)]);
  let details=host.querySelector("#phaseResponsibilityEditor");
  if(details&&editorState?.signature===signature){editorState.onSave=onSave;return;}
  const wasOpen=details?.open||false;
  if(details)details.remove();
  details=el("details");
  details.id="phaseResponsibilityEditor";
  details.className="phase-responsibility-editor";
  details.open=wasOpen;
  const summary=el("summary",active?"Faseansvar · valgt":"Faseansvar · automatisk");
  details.append(summary);
  const body=el("div");body.className="phase-responsibility-body";details.append(body);
  host.append(details);
  if(!document.getElementById("phaseResponsibilityStyle")){
    const link=el("link");link.id="phaseResponsibilityStyle";link.rel="stylesheet";
    link.href=new URL("./manager-phase-responsibility-editor.css",import.meta.url).href;document.head.append(link);
  }
  const choices=Object.fromEntries(Object.entries(PHASE_DUTIES).map(([phase,duties])=>[phase,
    Object.fromEntries(duties.map(duty=>[duty,active?.phases[phase][duty].slotId||""]))]));
  editorState={signature,onSave};
  const note=el("p",locked?"Oppgavene for denne kampen er låst. Endre før neste kamp.":
    lineup?.length!==11?"Sett en komplett startellever først.":selection&&!active?
    "Lagret plan passer ikke lenger til formasjonen, rollene eller kampplanen. Velg oppgavene på nytt.":
    "Velg tre forskjellige spillere per fase. Lagre alle fire faser for å bruke avtalt ansvar.");
  body.append(note);
  const phaseSelect=el("select");phaseSelect.id="phaseResponsibilityPhase";phaseSelect.setAttribute("aria-label","Velg kampfase");
  for(const [key,label] of Object.entries(phaseLabels)){const o=el("option",label);o.value=key;phaseSelect.append(o);}
  const fields=el("div");fields.className="phase-responsibility-fields";
  const status=el("p");status.setAttribute("role","status");
  const save=el("button","Lagre faseansvar");save.type="button";save.id="savePhaseResponsibilities";
  const clear=el("button","Bruk automatisk");clear.type="button";clear.id="clearPhaseResponsibilities";clear.disabled=Boolean(locked)||!selection;
  const actions=el("div");actions.className="phase-responsibility-actions";actions.append(save,clear);
  const update=()=>{
    const valid=buildPhaseSelection({formationId,planId,lineup,choices});
    const complete=Object.values(choices).filter(d=>Object.values(d).every(Boolean)&&new Set(Object.values(d)).size===3).length;
    save.disabled=Boolean(locked)||!valid;
    status.textContent=valid?"Alle fire faser klare til lagring.":complete+" av 4 faser utfylt. Ugyldige eller doble oppgaver må rettes.";
  };
  const renderFields=()=>{
    fields.replaceChildren();
    const phase=phaseSelect.value;
    for(const duty of PHASE_DUTIES[phase]){
      const label=el("label",dutyLabels[duty]);const select=el("select");
      select.dataset.phaseDuty=duty;select.setAttribute("aria-label",dutyLabels[duty]);select.disabled=Boolean(locked)||lineup?.length!==11;
      const placeholder=el("option","Velg spiller");placeholder.value="";select.append(placeholder);
      for(const p of eligiblePhaseDutyPlayers(lineup,duty)){const o=el("option",p.name+" · "+p.position);o.value=p.slotId;select.append(o);}
      select.value=choices[phase][duty];
      select.addEventListener("change",()=>{choices[phase][duty]=select.value;update();});
      label.append(select);fields.append(label);
    }
    update();
  };
  phaseSelect.addEventListener("change",renderFields);
  save.addEventListener("click",()=>{
    const selected=buildPhaseSelection({formationId,planId,lineup,choices});
    if(selected&&!locked)editorState.onSave(selected);
  });
  clear.addEventListener("click",()=>{if(!locked)editorState.onSave(null);});
  body.append(phaseSelect,fields,status,actions);renderFields();
}
