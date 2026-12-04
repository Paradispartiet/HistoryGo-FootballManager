# Fotballboka 2.0 – avslutningsduellen i åpent spill

Fagreferanser: v2_keeper_live_command, v2_keeper_duel_read, v2_attacker_keeper_response. Avgrenset eksplisitt kamp-scenario, ikke kontinuerlig posisjonsmotor.

## Kontrakt
finishingScenario erstatter ledig familiehendelse 0/2, aldri analyseforberedt, motstanderens plass eller annen dødball. basis authored_scenario, evidence supported, openPlay true, side for/against; ballControl controlled/loose, angle central/angled, distance near/medium, defenderPressure none/closing/blocking, keeperState set/closing/committed. shotAccess/lobAccess/roundAccess/passAccess/retentionAccess må være eksplisitt open/closed. Egen navngitt avslutter må være aktuell utespiller; ved åpen tverspasning må separat støtte være aktuell. Mot oss identifiseres egen keeper og forsvarer; motstanderaktører er anonyme. Kjente roller og fit kreves for relevante aktører; ingen rollefit-bonus til skuddet, ingen oppdiktet avslutter- eller keeperferdighet.

## Beslutninger
Løs ball: ingen kontroll, ingen skudd. Utrusende keeper med åpen lobb og ingen press: lobb. Keeper forpliktet med åpen runding og ikke blokkert: runding. Ellers åpent skuddrom uten blokk: tidlig skudd. Alternativt pasning på tvers, behold ball, eller ingen kjent utvei. Tverspasning er ikke en bekreftet avslutning og gir derfor ingen xG her. Runding er en avgrenset skuddvei i scenarioet, ikke separat driblemotor. Ingen automatisk spill etter retur, ny pasning eller ny keeperreaksjon.

## Sjanse
Foreløpige, ikke empirisk kalibrerte game priors: 0.28 tidlig skudd, 0.34 lobb, 0.48 runding, justert for avstand, vinkel, forsvarer som lukker og keeper i beredskap (avgrenset 0.05–0.75). En trekning avgjør mål, redning eller bom; restfordelingen avhenger av keeperens tilstand. En separat skuddoppføring med xG nøyaktig én gang, samme regnskap som straffesparket. Vanlige sjanser får periodens ordinære budsjett, ikke skuddets ekstra bidrag. Eget mål krediteres faktisk skytter uten oppdiktet målgivende. Ingen ekstra managereffekt. Andre fase-resolvere utelukkes når duellen aktiveres. Versjonsflagg causalFinishingDuelVersion:1, gamle saves uendret.

## Kontroll
22/22 isolerte tester bestått mot modulen. Integrerte regresjoner skrevet for generator, keeper/forsvarer, målscorer, xG, null ekstra trekning uten skudd, persistence og faseprioritet. Full CI og ordinær ligaaktivering gjenstår. Neste: dynamiske fasestrukturer og eksplisitt overføring av roller/ansvar; kartlegg først eksisterende mekanikk. 
