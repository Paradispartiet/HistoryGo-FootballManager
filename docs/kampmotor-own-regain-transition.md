# Fotballboka 2.0 – første handling etter egen gjenvinning

Bokreferanser: `v2_regain_control`, `v2_transition_window`, `v2_transition_abort` og `principle_transition_first_action` (kartlegging #672). Avgrenset første versjon, ikke generell overgangsmotor.

## Funksjon

`resolveOwnRegainTransition` velger mellom fremoverhandling og ballkontroll inne i den eksisterende `resolveOwnPressAgainstOpponent`-fasen. Ingen ny spesialistfase eller ekstra trekning. Bare nye kamper har `causalOwnRegainTransitionVersion: 1`. For en allerede løst gjenvinning med utløst motpress kreves bekreftet `released` fra eksisterende `resolveRegainCounterpress`. Et nytt balltap kan aldri aktivere valget.

Scenarioformat (testdata, ikke historiske spillerobservasjoner):

```json
{
  "basis": "authored_scenario",
  "evidence": "supported",
  "route": "front_press",
  "period": 0,
  "forwardAccess": "open",
  "forwardSupport": "available",
  "retentionAccess": "available",
  "supportPlayerId": "<selected midfielder or back id>",
  "runnerPlayerId": "<selected attacking player id>"
}
```

Opplysningene ligger i `opponent.tacticalBehaviour.ownRegainTransition` som eksplisitt scenariokontekst. De gjelder bare angitt fase og kampperiode. Alle elleve spillerne må ha kjent rollefit og unike ID-er, de to navngitte må være forskjellige og faktisk på banen i relevante posisjoner. Åpent fremoverrom og tilgjengelig støtte gir fremoverforsøk med **samme** eksisterende xG som før; stengt fremoverrom eller blokkert fremre støtte gir kontroll dersom sikker støtte er uttrykkelig tilgjengelig. Kontroll fjerner den gamle angrepsbonusen, beholder eksisterende defensiv effekt, og setter `side: null` slik at ingen ordinær sjanse får feilaktig gjenvinningsannotasjon. Selve gjenvinningen er fortsatt registrert. Dette er ikke en påstand om at fremoverforsøket nødvendigvis blir en scoring.

Ukjente, ufullstendige eller utdaterte cues, byttet spiller, manglende rollefit, eldre saves, mislykket press og tapt gjenvinning beholder tidligere logikk. Ingen nye spillerverdier. Ingen ligaprofil er gitt oppdiktet romdekning; derfor er faktisk ordinær ligaaktivering ennå ikke dokumentert. Senere må motoren selv produsere tilstrekkelig presis situasjonsinformasjon før bredere aktivering.

## Kontroller

Utvidet `scripts/simulate-own-press-v6.mjs` med samme trekning og ulike scenariocues, åpent/stengt rom, blokkert støtte, ukjent fallback, gamle saves, tapt gjenvinning, bevart defensiv effekt, ordinær kampklokke, én xG-attribusjon og persistens. Testene er skrevet, ikke verifisert grønne før CI.

Neste: kontroller scenarioaktivering med faktisk valgte spillere, deretter etabler lokale 3v3/4v2-situasjoner med eksplisitte aktører og kjent dekning. Ikke utled posisjonsdata fra formasjonstall alene.
