// FM 6.9: deterministic fictional personality; never a historical source.
const TRAITS=Object.freeze(["ambition","professionalism","patience","confidence","loyalty","playingTimeNeed","criticismTolerance","resilience"]);

export function getSimulatedPersonality(playerId) {
  if(typeof playerId!=="string"||!playerId.trim())return null;
  // Stable, fictional game values; not an assessment of the actual person.
  const traits=Object.fromEntries(TRAITS.map(key=>{
    let h=2166136261;
    for(const ch of "fm-personality-v1:"+key+":"+playerId) {
      h=Math.imul(h^ch.codePointAt(0),16777619)>>>0;
    }
    h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;
    return [key,25+(h>>>0)%51];
  }));
  return {version:1,source:"simulation",traits};
}

export function personalityDialogue(playerId,kind) {
  const p=getSimulatedPersonality(playerId);
  if(!p)return null;
  const t=p.traits;
  if(kind==="unused_regular")return t.playingTimeNeed>=60&&t.patience<50?
    {opening:"Jeg ønsker å konkurrere om flere minutter.",response:"Jeg vil gjerne vite hva jeg konkret kan arbeide med."}:
    t.patience>=60?{opening:"Jeg vil forstå planen over tid.",response:"Jeg er innstilt på å vurdere dette over flere kamper."}:
    {opening:"Jeg vil gjerne ha tydelige forventninger.",response:"Det er nyttig å få en tydelig plan."};
  if(kind==="role_changed")return t.confidence>=60?
    {opening:"Jeg ønsker å prøve meg i den nye rollen.",response:"Jeg vil gjerne få konkrete tilbakemeldinger på oppgavene."}:
    {opening:"Jeg vil gjerne forstå de nye arbeidsoppgavene.",response:"La oss bruke kampobservasjonene til å avklare oppgavene."};
  if(kind==="playing_return")return t.resilience>=60?
    {opening:"Jeg ønsker å bygge videre på denne kampen.",response:"Jeg vil fortsette å arbeide med formen."}:
    {opening:"Jeg vil gjerne vite hva planen er fremover.",response:"Det er nyttig å vurdere utviklingen steg for steg."};
  return null;
}
