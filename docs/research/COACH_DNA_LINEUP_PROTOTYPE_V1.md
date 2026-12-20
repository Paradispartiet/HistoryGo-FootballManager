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

Neste: motstandertilpasset trenerintelligens, deretter en app-state-adapter
for det eksisterende kamp- og klubbukeløpet. Forslag må valideres på nytt
før lovlige handlinger, og brukerens pause og manuelle valg har forrang.
