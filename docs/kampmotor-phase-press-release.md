# Fotballboka 2.0 – faseansvar i press og angrepsutløp

Videreføring av #684. Ingen nye posisjonsdata, spillerferdigheter eller faser.

- Ved front_press og midfield_trap leses ansvar fra out_of_possession. Ved recovery_press brukes defensive_transition.
- Førstepress, midtbaneskjerm og dybdesikring fyller de eksisterende rollegruppene i pressmotoren. Eventuell fjerde spiller velges blant gjenværende kvalifiserte aktører. Ingen dobbeltbruk. Valget påvirker eksisterende gjennomsnitt/fit og dermed eksisterende press- og sikringsporter, uten nye koeffisienter.
- Ved kontrollert gjenvinning under motstanderens ballnære motpress brukes offensive_transition: skjerm og fremre utløp fyller den eksisterende støtteportens sentrale og fremre gruppe. Breddeleddet velges fra gjenværende kvalifiserte spillere. Dette kobler ansvaret til eksisterende releaseProbability, ikke en ny trekning eller pasning.
- Uforenlige rollegrupper, ukjente aktører, eldre saves og ugyldig aktiv kampplan beholder tidligere valg. Eksplisitt scenario for press/timing har prioritet. Eksplisitt offensiv overgang med andre navngitte aktører beholder eksisterende støtteutvalg. Ingen overstyring av lokale kontringsscenarioer.
- 13/13 isolerte selektortester bestått; integrerte kontroller skrevet for tre pressruter, gjenvinningsstøtte, forskjell mot automatisk utvalg, innbytte, konflikt, fallback, kampklokke og xG. Full CI gjenstår. Managerens taktikkmeny og automatisk ligaaktivering er ikke koblet ennå.

Neste arbeid: koble ansvarskartet til managerens valgte ellever og taktikkvalg, med eksplisitt bekreftelse og faktisk ligatest. Ikke inferer roller fra den illustrative fasevisningen.
