// FM AI 8.3: bounded Norwegian question interpretation, not a language model.
const normalize = value => String(value??"").normalize("NFC").toLocaleLowerCase("nb-NO").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const words = value => normalize(value).split(" ").filter(Boolean);
const has = (text, phrase) => (" "+text+" ").includes(" "+phrase+" ");
const rows = value => Array.isArray(value)?value:[];
const topics = {
  physical:/^(skad|hvile|restitus|belast|sliten|slitne|frisk|rotas|roter|spilleminutt|kampminutt|minutt|tilbakefall|rehab|spilletid)/u,
  psychology:/^(motivas|misfornøy|fornøy|tilfreds|tillit|moral|spillersamtal|samtal)/u,
  career:/^(løft|lovet|karrierehistor|historikk|avtale)/u,
  tactics:/^(takt|formasjon|bredde|press|oppbygg|sikringsspill|dybde|lagstyrke|balanse)/u
};
const aliasStop = new Set(["lag","laget","tropp","troppen","press","moral","tillit","skade","hvile","balanse","ukjent"]);
function resolveNames(roster,text) {
  const entries=roster.filter(p=>typeof p?.playerId==="string"&&p.playerId&&normalize(p.name));
  const full=entries.filter(p=>has(text,normalize(p.name)));
  // A longer full name wins over a contained short name, but equal names remain ambiguous.
  const maximal=full.filter(p=>!full.some(q=>q!==p&&normalize(q.name)!==normalize(p.name)&&has(normalize(q.name),normalize(p.name))));
  if(maximal.length)return maximal;
  return entries.filter(p=>{
    const tokens=words(p.name);
    return [tokens[0],tokens.at(-1)].some(t=>t&&t.length>=3&&!aliasStop.has(t)&&has(text,t));
  });
}
export function interpretManagerQuestion(snapshot,question,{selectedPlayerId="",previousPlayerId=""}={}) {
  const fail=(status,message)=>({status,message,queries:[],playerId:""});
  if(snapshot?.version!=="fm-ai-evidence.v1")return fail("insufficient_evidence","Ingen aktiv rådgivningsoversikt.");
  if(typeof question!=="string"||!question.trim()||question.length>300)return fail("invalid_question","Skriv et spørsmål på 1–300 tegn.");
  const text=normalize(question),tokens=words(text),roster=rows(snapshot.evidence);
  if(!text)return fail("invalid_question","Skriv et spørsmål med ord.");
  // No execution commands, forecasts, transfer advice or invented training plans.
  if(/^(kjøp|selg|bytt|benk|start|sett|lov|endre|velg|fjern|signer)\b/u.test(text)||
    /\b(vinner vi|hva blir resultatet|garanter|overgangssum|markedsverdi|treningsprogram|treningsplan)\b/u.test(text))
    return fail("unsupported","Jeg kan forklare dokumenterte råd, men ikke utføre handlinger, forutsi resultater eller lage treningsplaner ennå.");
  const matches=resolveNames(roster,text);
  if(new Set(matches.map(p=>p.playerId)).size>1)
    return {...fail("ambiguous_player","Flere spillere passer. Velg én spiller eller skriv fullt navn."),candidates:matches.map(p=>({playerId:p.playerId,name:p.name}))};
  const group=/\b(hvem|hvilke spillere|troppen|hele laget|laget|alle|skadesituasjonen)\b/u.test(text);
  const pronoun=/\b(han|ham|hans|hun|henne|hennes|vedkommende|samme spiller)\b/u.test(text);
  const explicit=question.match(/spiller\s*:\s*([^?;,\n]+)/iu);
  const explicitMatch=explicit?resolveNames(roster,normalize(explicit[1])):[];
  if(explicit&&!explicitMatch.length)return fail("unknown_player","Spilleren finnes ikke i den aktive troppen.");
  const validId=value=>typeof value==="string"&&roster.some(p=>p.playerId===value);
  let playerId=matches[0]?.playerId||(!group&&validId(selectedPlayerId)?selectedPlayerId:"")||(!group&&pronoun&&validId(previousPlayerId)?previousPlayerId:"");
  if(pronoun&&!playerId&&!group)return fail("clarify_player","Hvilken spiller mener du? Velg spilleren først.");
  const wanted=Object.keys(topics).filter(key=>tokens.some(t=>topics[key].test(t)));
  if(/\b(snakke med|prate med)\b/u.test(text)&&!wanted.includes("psychology"))wanted.push("psychology");
  if(/\b(alle råd|hva bør jeg gjøre|hva bør jeg prioritere|hva med laget)\b/u.test(text)&&!wanted.length)wanted.push("all");
  if(!wanted.length)return fail("unsupported","Spør om skader, belastning, motivasjon, tidligere løfter eller taktikk.");
  // An unidentified individual must not silently become a squad assessment.
  if(!playerId&&!group&&wanted.some(t=>["physical","psychology","career"].includes(t))&&
      /^(kan|bør|skal|må|er|har|hvordan går det med|hva med)\b/u.test(text))
    return fail("clarify_player","Velg spilleren du spør om, eller spør om hele troppen.");
  const warnings=[];
  const queries=wanted.flatMap(topic=>{
    if(topic==="tactics"&&playerId&&!group){warnings.push("Taktiske data gjelder laget, ikke en individuell spiller.");return [];}
    return [{topic,playerId:topic==="tactics"?"":playerId}];
  });
  if(!queries.length)return fail("unsupported",warnings.join(" ")||"Spørsmålet støttes ikke.");
  return {status:"ok",message:warnings.join(" "),queries,playerId};
}
