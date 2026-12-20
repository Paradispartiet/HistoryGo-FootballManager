# Coach AI 2.2 — trenerinspirert laguttak

Tillegg til forskningsgrenen for #1006 og #1008. Ikke koblet til live
manageruke eller Play/Pause. Dette er en regelbasert faglig tolkning,
ikke en måling av hva de virkelige trenerne ville valgt.

## Eksisterende motorer

`planCoachLineup(profileId, input)` bruker `buildLineupPortfolio`, den
eksisterende FM-rådgiveren. Alle ellevere beregnes med callerens canonical
`calculateTeamFit`-adapter. Belastning og anbefalte kampminutter leses
fra `createManagerConsultation`; rollefortrolighet fra
`summarizeLineupFamiliarity`. Ingen ny rating, kampbonus eller utvikling.

- Input krever save-ID, fixture-ID, revisjon, karrieredato og et
  FM-evidenssnapshot for samme dato, komplett eksisterende ellever, lovlige
  spillere for hver posisjon, låste posisjoner og karrierens rollefortrolighet.
  App-adapteren må senere verifisere save, fixture og revisjon atomisk.
- Faste formasjoner og roller. Søk fra eksisterende ellever med maksimalt
  to spillerbytter (ikke uttømmende, begrenset av eksisterende budsjett).
  Ufullstendige reparasjoner kan være søkesteg, men aldri endelig forslag.
- Forslag krever elleve forskjellige spillere, tillatt spiller per posisjon,
  gyldig rolleposisjon, ikke feilbrukt, ingen registrerte skader eller ukjent
  fysisk status, og 90 minutter innen motorens anbefaling. Projisert
  belastning over 95/100 avvises som en konservativ, manuelt valgt
  prototypegrense, ikke som et nytt skaderisikoestimat.
- En låst spiller endres ikke; dersom låsen hindrer et forsvarlig forslag,
  returneres manuell gjennomgang. Ingen spiller legges automatisk til troppen.
- Velg bare blant kandidater innen fire eksisterende lagfit-poeng fra beste
  lovlige alternativ. Knutsen rangerer deretter press, oppbygging og bredde.
  Eggen rangerer rollefortrolighet, relasjoner og dybde. Ingen samlet ny
  trener- eller spillerscore. Prioritet, rekkefølge og margin på fire poeng
  er forfatterhypoteser knyttet til forsknings-ID-ene; de er ikke lærte vekter.
- Returnerer foreslått ellever, endringer, før/etter-metrikker, belastning
  for hver starter og søkebegrensninger. Utfører ingenting. En 90-minutters
  hypotese er ikke kampgodkjenning, faktisk laguttak eller kampresultat.

## Test

```sh
node scripts/simulate-coach-dna-lineup-prototype.mjs
node scripts/simulate-coach-dna-policy-prototype.mjs
node scripts/simulate-coach-dna-training-prototype.mjs
```

Den syntetiske 4-3-3-fixturen bruker reelle formasjons-, rolle- og
taktikkdata samt faktiske motorer. Knutsen velger pressreserven: press 74,
fortrolighet 73. Eggen beholder den etablerte indreløperen: press 70,
fortrolighet 80. Begge har lagfit 68. Dette viser ulik rangering av
likeverdige alternativer, ikke bevist historisk treneratferd. Testene
omfatter også reparasjon av to skadde startere, manuelle låser,
rollefeil, ukjent fysisk status, datokonflikt og determinisme.

## Coach AI 2.3 — motstandertilpasset kampforberedelse

`planCoachOpponent(profileId, input)` bruker den eksisterende
`prepareOpponentAdvice`, `evaluatePlanForGameState`, den kanoniske lagfit-adapteren
og analysearbeidsrommet (`createOpponentAnalysisWorkspace` / `createOpponentAnalysisPlan`).

- Krever aktiv fixture med klubbprofil, spillbare elleve, fersk FM-evidens,
  save-ID, fixture-ID, revisjon og dato, lovlig taktikkliste og eksplisitt
  intensitetstak fra adapteren. Faste roller og formasjon. Samme 90-minutters
  belastningsvern som 2.2. Låst plan beholdes eller sendes til manuell gjennomgang.
- Avviser planer for feil formasjon/kampbilde, planer over intensitetstaket,
  uverifisert lagfit og ukjent motstanderevidens. Kun før kamp (jevnt kampbilde).
- Innen fire kanoniske lagfit-poeng av beste lovlige plan prioriteres motorens
  matchup-edge, deretter mindre eksponering for overgang ved lik edge, og
  så trenerens forfatterdefinerte preferanser. Knutsen prioriterer posisjonsspill,
  Eggen bredt/hurtig gjennombruddsspill ved likeverdige valg. Ingen ny kampbonus.
- Returnerer plan-ID, konkrete taktikkakser, kanoniske metrikker og matchup,
  motstanderprofilens signaler, alternative planer og analysearbeidsrommets
  spørsmål, hypotese, motgrep, risiko og observasjonspunkt. Et fokus uten
  utløsende profilsignal merkes eksplisitt som generelt.
- Klubbprofilene er stiliserte historiske klubbtradisjoner, ikke observert dagens
  startellever. Kilde-ID-ene dokumenterer kun grunnprinsippene; taktiske enum-valg,
  rangering, intensitetstak og tie-break er eksperimentelle simuleringsvalg.
  Støtter verified club profiles; generiske og ikke-validerte opponenttyper avvises.
- Adapteren må kontrollere at den kanoniske evaluatoren faktisk bruker valgt
  taktikk, og at save-ID, fixture, revisjon og dato er aktuelle før anvendelse.
  All output er forslag, ikke gjennomført kamp, trening eller save-endring.

Reproduser: `node scripts/simulate-coach-dna-opponent-prototype.mjs`.
Testen bruker syntetisk XI med faktiske lag- og matchup-motorer, fem syntetiske
motstandertyper, alle 60 klubbprofilene og begge trenerprofiler. Den kontrollerer
også låser, intensitet, ufullstendig data, skade, identitet og determinisme.

Neste: 2.4 kampledelse med eksisterende hendelses- og planbyttemotor; deretter
app-state-adapter for klubbuken og Play/Pause. Forslag må valideres på nytt
før lovlige handlinger, og brukerens pause og manuelle valg har forrang.
