# Fotballboka 2.0 – lokale kontringsovertall

Bokreferanser: `v2_counter_3v3`, `v2_counter_4v2`, `v2_counter_runs`, `v2_counter_recovering`. Oppfølging av #674, ikke en ny kampfase.

`resolveLocalCounterOverload` brukes kun etter at den eksisterende overgangsbeslutningen har valgt fremoverhandling. Nytt versjonsflagg `causalLocalCounterOverloadVersion:1`. Under `opponent.tacticalBehaviour.ownRegainTransition.localCounter` kreves en uttrykkelig simulert scenarioangivelse med basis authored_scenario og evidence supported, mønster 3v3 eller 4v2, aktuelle egne spiller-ID-er, oppgaver (carrier, support, runner), korridorer og åpne/stengte pasningsbaner til løperne. 3v3 har én fremre løper, 4v2 har to. Dette er en avgrenset modell, ikke alle tenkelige løpsfordelinger.

Forsvarere er anonyme scenarioslots, med markering av navngitt egen spiller eller dybdeoppgave, samt initial, before_next_action eller after_next_action. Nøyaktig tre/to initiale motstandere kreves. Bare forsvarere som har nådd frem før neste handling påvirker mottakeren. Dybdeoppgavens pasningsdekning må allerede være uttrykt i scenarioets passLane; den utledes ikke fra formasjon. Samme korridor er ikke automatisk stengt. Blant tilgjengelige løpere prioriteres annen korridor, deretter opprinnelig mottaker. Dersom ingen kan nås, og støtte er uttrykkelig tilgjengelig og udekket, velges retain. Ugyldig eller ukjent scenario beholder #674-logikk; markert sikker støtte utløser også fallback, ikke oppdiktet kontroll.

Ingen nye spillerverdier, ingen nye sannsynligheter, ingen ekstra trekning eller xG. Eksisterende fremoverbidrag beholdes når en løper er tilgjengelig; ellers fjernes det ved kontroll, med uendret defensiv effekt. Ikke empirisk målt sjansekvalitet. Ingen nye ligaprofiler eller automatisk posisjonsdata.

## Kontroller
Seks isolerte kontroller er kjørt mot selve resolverens kildekode: alternativ mottaker, tidlig og sen innhenting, ukjent evidens, ugyldig tallforhold og udekket støttekrav. Alle seks bestod. Eksisterende regresjonsskript er utvidet med 3v3, 4v2, korridorvalg, ukjente data, én trekning, ordinær kampklokke og persistens. Integrert CI gjenstår, samt faktisk ligaaktivering med dokumenterte situasjonsdata.

Neste: defensiv overgang – eksisterende balltap/pressfaser, avbrudd og returløp. Sjekk først om relevant dekning allerede finnes.
