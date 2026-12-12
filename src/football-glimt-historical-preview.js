import {buildHistoricalExhibition,stepHistoricalExhibition} from "./football-glimt-historical-exhibition.js";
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
export function renderGlimtHistoricalPreview(container,model,context=null){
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
  if(context)renderExhibition(details,model,context);
  container.append(details);
}

function renderExhibition(container,model,context){
  const ready=model.fixtures.filter(f=>f.ready);
  if(ready.length<2)return;
  const doc=container.ownerDocument;
  const gameBox=doc.createElement("section");
  const heading=doc.createElement("h3");heading.textContent="Spill historisk treningskamp";
  const note=doc.createElement("p");note.textContent="Frivillig testkamp uten lagring eller sesongkonsekvenser. Motstanderen bruker en beregnet lagprofil.";
  const manager=doc.createElement("select"),opponent=doc.createElement("select"),tactics=doc.createElement("select");
  function label(text,control){const el=doc.createElement("label");el.textContent=text+" ";control.setAttribute("aria-label",text);el.append(control);return el;}
  for(const f of ready)for(const select of [manager,opponent]){const opt=doc.createElement("option");opt.value=String(f.year);opt.textContent="Glimt "+f.year;select.append(opt);}
  manager.value=String(ready[0].year);opponent.value=String(ready[1].year);
  for(const t of context.tactics.filter(t=>["wide_fast_433","patient_build_up","direct_second_balls"].includes(t.id))){const opt=doc.createElement("option");opt.value=t.id;opt.textContent=t.name||t.id;tactics.append(opt);}
  tactics.value="wide_fast_433";
  const controls=doc.createElement("div"),output=doc.createElement("div");
  output.setAttribute("aria-live","polite");
  const start=doc.createElement("button");start.type="button";start.textContent="Start kamp";
  controls.append(label("Ditt lag",manager),label("Motstander",opponent),label("Kampplan",tactics),start);
  let game=null;
  function draw(){
    output.textContent="";
    if(!game){output.textContent="Velg to forskjellige tilgjengelige lag og en gyldig kampplan.";return;}
    const s=game.session;
    const score=doc.createElement("h3");
    score.textContent=game.managerYear+" "+s.score.for+" – "+s.score.against+" "+game.opponentYear+" · "+s.liveMinute+" min";
    output.append(score);
    if(game.result){
      const result=doc.createElement("p");result.textContent="Full tid · xG "+game.result.expectedGoals.for+" – "+game.result.expectedGoals.against;
      output.append(result);return;
    }
    if(game.failed){output.append("Kampen kunne ikke sluttføres. Start en ny treningskamp.");return;}
    if(game.awaitingDecision){
      const event=s.events[s.decisions.length];
      const question=doc.createElement("p");question.textContent=event.title;output.append(question);
      for(const option of event.options){
        const button=doc.createElement("button");button.type="button";button.textContent=option.label;
        button.addEventListener("click",()=>{game=stepHistoricalExhibition(game,option.id);draw();});
        output.append(button);
      }
    }else{
      const button=doc.createElement("button");button.type="button";button.textContent="Spill neste periode";
      button.addEventListener("click",()=>{const next=stepHistoricalExhibition(game);if(next===game){game={...game,failed:true};}else game=next;draw();});
      output.append(button);
    }
  }
  start.addEventListener("click",()=>{game=buildHistoricalExhibition({...context,model,managerYear:Number(manager.value),opponentYear:Number(opponent.value),tacticId:tactics.value});draw();});
  gameBox.append(heading,note,controls,output);container.append(gameBox);
}
