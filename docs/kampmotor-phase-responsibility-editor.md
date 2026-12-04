# Taktikkmeny – faseansvar

Avgrenset editor i eksisterende taktikkbrett, sammenleggbar og én fase om gangen. Tre oppgaver per fase; spillerlisten kommer fra createLineupSnapshot(getTeamFit()), ikke fra den illustrative banegrafikken. Valgt rolle og slotId beholdes; ingen ny spiller-, fit- eller posisjonsmodell. Lagre krever fire komplette og gyldige faser, tre forskjellige aktører i hver, aktuell formasjon og kampplan. Bruk automatisk fjerner planen. Under en aktiv kamp er editoren låst; faseansvaret i kampsesjonen er allerede et eget snapshot.

phaseResponsibilitySelection inngår i eksisterende mode session envelope og nullstilles ved opprettelse av sekundærmodus. Ingen ny localStorage-nøkkel. Ved kampstart sendes bare validert plan til createMatchdaySession, som validerer på nytt. Byttet formasjon, kampplan eller uforenlige roller gjør planen inaktiv; ingen skjult gjetning. En ny spiller på samme gyldige plass/rolle kan overta. Motoren bruker planansvar i de kompatible overgangs- og pressmekanismene fra #684–685. Andre mekanismer beholder sine eksisterende valg.

12/12 isolerte kontroller kjørt mot faktisk editor-, ansvars- og lagringskode (bygge plan, duplikat, manglende XI, keeper, rolle, formasjon, plan, innbytter og modus). Integrasjonstester skrevet med faktiske klubbregistrerte spillere, 4-3-3, ordinær createMatchdaySession/advanceMatchClock, modusisolasjon og mobilbrowser. De nye integrasjonstestene er ikke kjørt eller bekreftet grønne her. Nettleser/iPad-kontroll gjenstår. Valget kan ikke brukes i livekamp fra denne menyen; ikke full dynamisk posisjonsmotor. Ingen endringer i xG eller spilleferdigheter.

Avhengig av #684–685; ved konflikt med allerede merget avslutningsmotor må de integreres uten å miste endringene fra #681 og #683.
