# Fotballboka 2.0 – taktiske frispark

Fagreferanser: v2_free_direct, v2_free_wide, v2_free_indirect, v2_free_defensive_line. Bygger på restart-reglene i #679 og eksisterende spesialistfase.

## Kontrakt
Egen ownFreeKickScenario i createMatchdaySession/generateMatchdayEvents. Kun eksplisitt authored_scenario/supported i familieperiode 0/2, aldri motstanderplass, analyseforberedt hendelse eller eksisterende corner/restart. Alle aktører er forskjellige og kjent i faktisk valgt ellever; to sikringsspillere krever relevante posisjoner. Regelobjekt må gi play_on i eksisterende resolveRestartRule med samme frisparktype og side for. Indirekte frispark kan ikke velge direct_shot. Cross krever separat mottaker; short krever både separat mellomledd og mottaker. Ingen automatisk målregistrering eller ny regelutgave.

## Modell
Direct_shot bruker eksplisitte scenarioopplysninger om avstandsklasse, vinkelklasse, murens dekning og keeperens beredskap. Cross/short bruker leveringsvei og mottakertilgang; keeper- og murdata for direkte skudd skal være null i disse variantene. Kort variant bruker mellomleddets rollefit som spillproxy. Dette er avgrensede scenarier, ikke kontinuerlig banesimulering; ingen presis fysikk, målt frisparkteknikk eller oppdiktede spillerferdigheter. Alle koeffisienter er foreløpige spillheuristikker som må kalibreres. Sannsynligheten beskriver et simulert angrepsvindu, ikke målprosent. Én trekning med ikke-overlappende terminalutfall: direkte skuddvindu +0.06 for, mottaksvindu +0.08 for, kontring +0.08 imot, avverget 0. Ingen parallell fase, ekstra mål eller dobbel xG; knytt forklaringen til høyst én eksisterende sjanse på relevant side. Bekreftelsesvalget gir null effekter. Ukjente/ugyldige data eller eldre lagring aktiverer ikke den nye fasen. Ingen automatiske varianter i ordinære ligakamper ennå.

## Tester
26/26 isolerte kontroller kjørt mot faktisk restart- og frisparkkode. Integrasjonstester skrevet for hendelsesplan, prioritet, managereffekt, kampklokke, xG, persistens og faseeksklusivitet. Full CI gjenstår. Avslutter/keeper-duell, straffespark, eksplisitt andreball etter frispark, og automatisk scenarioaktivering er separate oppgaver.
