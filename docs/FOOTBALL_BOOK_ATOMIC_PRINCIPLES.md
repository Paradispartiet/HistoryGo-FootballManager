# Fotballboka – atomiske prinsipper og motorbevis

[Register](football-book-atomic-principles.json) er en underinndeling av [avsnittsregisteret](football-book-tactical-coverage.json), ikke en erstatning. #669–#672 beskriver bredere redaksjonelle arbeidsprinsipper; behold dem og knytt referanser etter integrering. Originalmanuset (inkludert basistekst, korte merknader og personcase) må kontrolleres separat. Første bolk leser 19 publiserte avsnitt og utleder 54 testbare eller pedagogiske delprinsipper. Utledningen er redaksjonell; eksterne kilder og motorstatus er ikke verifisert i denne bolken.

## Arbeidskontrakt

- Bevar kildeavsnittets ID, tekst, kildeangivelse og opprinnelig status. Endret boktekst utløser ny faglig vurdering, ikke automatisk tap av prinsipp.
- Hvert delprinsipp må ha egen betingelse, handling, konsekvens og negativ/sammenlignende test. Skille eksplisitte instruksjoner fra redaksjonell utledning. Ikke anta individuell ferdighet eller fysisk tracking.
- Før implementering: spor eksisterende symbol, eierskap til kampfase, lagringsgrense, eksisterende test og åpne PR-er. Oppgrader bare reell mangel. Ukjent grunnlag beholdes som ukjent. Ingen parallelle xG-beregninger eller ekstra generiske bonuser.
- Etter implementering: samme inngang og endret relevant betingelse, negativ kontroll, gamle lagringer, JSON-gjenopptak, faktisk ordinær aktivering og rapportbevis; full CI og merge/deploy før verified. Pedagogiske prinsipper trenger en eksplisitt begrunnelse, ikke nødvendigvis en motorregel.
- Integrer treningssløyfen kun via eksisterende autoritative treningseffekt. Ingen automatisk ferdighetsøkning fra øvelsesvalg.

## Neste pakke

Utvid de valgte avsnittene ved behov; kartlegg prinsippene mot nåværende motor og #710–#717/#810 før kodeendring. Deretter fortsett systematisk gjennom resten av bokas avsnitt, basistekst, klubbkapitler, de 16 originale strukturerte prinsippene og originalmanuset. Ikke tell antall utledninger som ferdiggrad. Audit: `npm run audit:football-book-knowledge` kontrollerer kildeintegritet, unike ID-er, sporbarhet og statusfelt.
