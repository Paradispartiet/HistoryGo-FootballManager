# Fotballboka 2.0 – defensiv corner
Fagreferanser: v2_corner_trajectory, v2_corner_near_far, v2_corner_short, v2_corner_zonal, v2_corner_man_hybrid, v2_corner_keeper, v2_corner_counter_outlet. Avgrenset til eksisterende opp_set_piece_threat og kildebelagte generelle motstandermønstre. Ingen påstand om historisk leveringsvariant.

## Kontrakt
Nye kamper har causalCornerDefenceVersion:1. Eksplisitt scenario under opponent.tacticalBehaviour.cornerDefence må stemme med periode, hendelse, valgt markingSystem og restart corner. Variant near_post / far_post / short; targetZone near / central / far; anonymt targetSlot. To eksisterende stoppere fordeler forskjellige soner eller løpere: to soner ved sone, to løpere ved mann, én av hver ved hybrid. Løperansvar krever dokumentert marking-ferdighet hos aktuell stopper. Keeper-ID og nedfalls-ID må matche eksisterende roller. KeeperAccess available/unavailable og reboundCover ready/exposed er eksplisitte scenarioforhold, ikke avledet fra spillerposisjoner. To stoppere representerer bare denne ansvarsenheten, ikke alle mulige boksforsvarere.
 
Ved kjent ansvarsgap legges 0.06 til eksisterende første kontakt-sannsynlighet, ved utilgjengelig keeper 0.03. Ved eksponert nedfall legges 0.06 til den eksisterende betingede andreballporten. Dette er foreløpige bounded GAME-parametre, ikke empiriske prosenter eller nye xG-bidrag; de trenger kalibrering. Dekket målområde er ikke garanti for vunnet duell. Kort corner som eksplisitt er stanset før levering har begge porter null og ingen fiktiv bokskontakt. Eksisterende enkelt-trekning og terminalpriser +0.08/+0.04/-0.03 beholdes. Ingen første-kontakt-replay ved allerede klarert dødball. Ukjent/ugyldig cue, manglende markeringsevidens og gamle lagringer beholder tidligere resolver.

## Tester
14/14 isolerte kontroller kjørt mot faktisk cornerhelper og eksisterende set-piece-funksjon, inkludert de tre markeringssystemene, dekning, keeper, nedfall, kort corner, periode, fallback og én terminalpris. Integrerte kampklokketester er skrevet, full CI gjenstår.

## Avgrensning
Ingen ny hendelsesprodusent eller spiller-/ligadata. Offensive cornere krever egen eksplisitt hendelse med egne aktører; ingen gjenbruk av motstanderens dødball som eget angrep. Kontring etter klarering, frispark og regelmotor kommer separat. Ingen automatisk ordinær ligaaktivering bekreftet.
