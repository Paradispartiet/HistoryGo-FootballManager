# Fotballboka 2.0 – offensive cornere

Fagreferanser: v2_corner_trajectory, v2_corner_near_far, v2_corner_short, v2_corner_edge, v2_corner_counter_outlet, v2_rest_offensive_marking. Ny egen dødballhendelse, ikke en omvendt motstanderdødball.

## Aktivering
En eksplisitt ownCornerScenario kan leveres til createMatchdaySession og generateMatchdayEvents. I en kamp med tre ordinære hendelser erstattes bare en ikke-analyseforberedt familiehendelse (periode 0 eller 2); motstanderhendelsen og totalantallet beholdes. Ingen beregnet cornerfrekvens, ingen nye ligaprofiler. createMatchdaySession validerer scenario mot faktisk valgt ellever; resolver validerer på nytt ved igangsetting. Ugyldige eller manglende opplysninger aktiverer ikke cornerfasen. Nye kamper har causalOwnCornerVersion:1. Gamle kamper beholder tidligere modell.

Cue: basis authored_scenario, evidence supported, restart corner, period, variant near_post/far_post/flick_on/short, targetZone near/central/far, runPattern direct/crossing, deliveryAccess open/blocked, targetAccess open/contested/closed, reboundAccess open/closed, counterOutlet open/closed, restDefence ready/exposed. Egne faktiske ID-er for takerPlayerId, targetPlayerId, reboundPlayerId, to safetyPlayerIds og linkPlayerId (kun stuss eller kort variant, ellers null). Alle må være ulike og kjent i elleveren. Sikring og nedfall krever relevante posisjoner. RunPattern er scenarioopplysning, ingen automatisk effekt av kryssende løp; konsekvensen må være uttrykt gjennom targetAccess.

## Mekanikk
Fire varianter har eksplisitt leveringsmål. Stuss og kort variant krever et ekstra, separat mellomledd. Rollefit er en begrenset spillproxy, ikke dokumentert cornerteknikk eller målt duellferdighet. Levering, måltilgang, nedfall og eventuell kontringsrisiko danner ikke-overlappende terminalintervaller av én trekning. Ingen bokskontakt/nedfall ved eksplisitt blokkert levering. Kun ett utfall får bidra til eksisterende periodexG: første kontakt +0.08 for, nedfall +0.04 for, kontring +0.08 imot, avverget 0. Dette er nye foreløpige SPILLPARAMETRE som må kalibreres, ikke empiriske konverteringsrater. Én spesialistfase, ingen dobbel statisk planfordel, ingen generert ekstra skuddhendelse; annotering knyttes til høyst én faktisk generert sjanse. Kampklokkas eksisterende sjanseproduksjon beholdes.

Den avtalte varianten velges i scenariodata, ikke via en ny managermeny. Hendelsens eneste bekreftelsesvalg har null effekter (og ingen ekstra trenings-/besittelsesbonus). Ingen ordinær ligaaktivering før et legitimt scenario-/hendelsesgrunnlag leveres fra appen. Det er ikke en full regelmotor eller kontinuerlig posisjonssimulering.

## Kontroll
19/19 isolerte kontroller kjørt mot resolver og annotering, herunder fire varianter, første kontakt, nedfall, kontring, blokkert levering, sikring, ukjent evidens, ugyldige ID-er, gammel save, én trekning og annotering. Utvidet eksisterende integrasjonstest med hendelsesplan, null effekt på bekreftelse, kampklokke, xG og persistens. Full CI gjenstår.

Neste: frispark og regelstyrte igangsettinger. Før ordinær ligaaktivering bør det etableres faktisk hendelsesprodusent og avklarte, testbare scenarioer for valgte spillere; ingen oppdiktede ferdigheter eller historiske hendelser.
