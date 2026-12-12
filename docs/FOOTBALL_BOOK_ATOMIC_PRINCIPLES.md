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

## Bolk 2 – pasningsvalg, bevegelse og relasjonisme

22 nye fagavsnitt, 65 nye delprinsipper. Samlet 119 fra 41 avsnitt. Blant annet åtte separate løpsprinsipper fra run_patterns; bevegelse, forsvarsreaksjon og pasningstidspunkt vurderes sammen. 12 prinsipper er foreløpig kartlagt mot konkret kode på main 3fc493d43abb77b4a454a9329554a9d49c3cb1f3. Status mapped angir delvis mekanismestøtte med eksplisitte begrensninger, ikke full testgodkjenning eller ordinær aktivering. Avhengigheter knytter sammen sju prinsipper. Ingen nye motorregler. Videre: originalens teknikk/keeper, dødballer, forsvarsrelasjoner og treningsmetodikk, og kildekontroll av utledninger.

## Bolk 3 – individuell teknikk, keeper, forsvar og dødball

104 nye delprinsipper fra 36 fagavsnitt. Samlet 223 delprinsipper fra 77 publiserte avsnitt. Skiller teknisk utførelse, persepsjon, forsvarerreaksjon og neste handling. Keeperredning er ikke nødvendigvis kontrollert ball; heading krever timing og tilgjengelig satsrom, ikke bare spenst. Dødballer skilles etter levering, førstekontakt, nedfall, kontroll og kontringssikring. Ingen nye fysiologiske spillerverdier, empiriske sannsynligheter, teknikk- eller navnbonuser. 9 nye foreløpige motorkoblinger dokumentert mot main dd9d232472ddd7338185c0dfa3b6004246f4136c; 14 nye avhengighetskoblinger. V2 full CI 48956304501 bestod med 119/41, ikke bevis for V3 eller full fagdekning. Originalmanus og eksterne kilder gjenstår. Ingen runtimeendring.

## Bolk 4 – kollektivt forsvar, overganger, treningsmetodikk og dødball

117 nye delprinsipper fra 54 fagavsnitt, totalt 340/131. Alle 16 publiserte avsnitt i defence-v2 er nå gjennomgått på delprinsippnivå. Skiller presshøyde fra blokk, pressignal fra faktisk koordinert handling, og markeringsbytte fra romovertakelse. Gjenvinning vurderes før kontring; konkrete 3v3-/4v2-mønstre er situasjonskontrakter, ikke universelle bonuser. Treningsmetodikk får egne observasjons- og overføringskrav; ingen målt læringsrate, fiktiv fysiologi eller nye medisinske terskler. 17 nye foreløpige motorkoblinger mot dd9d232472ddd7338185c0dfa3b6004246f4136c; 20 nye avhengighetskoblinger. Eksisterende motor og spillerdata uendret. Originalmanus og eksterne kilder fortsatt ikke fullstendig kontrollert. V3 CI var kølagt ved oppstart; ny kjøring må kontrollere denne versjonen.

## Bolk 5 – formasjoner, rollefordeling og kampstyring

100 nye delprinsipper fra 46 fagavsnitt, totalt 440/177. Alle 16 formation-v2- og 16 match-management-v2-avsnitt, samt 14 konkrete rolleavsnitt gjennomgått. 12 nye foreløpige kodekoblinger og 25 nye avhengigheter. Skiller nominell formasjon fra faktisk oppgave og tilgang, og kampresultat fra kausal diagnose.

### Restliste

177/409 ID-er i eksisterende taktisk dekningsregister gjennomgått på delprinsippnivå. 232 står igjen i dette registeret; 0 gjennomgåtte avsnitt utenfor det. Maskinlesbar restliste per kapittel. Dette er avsnittsdekning, ikke motordekning eller full bokdekning. Klubbkapitler genereres fra klubbprofiler og må vurderes separat sammen med grunntekst, rollebeskrivelser, diagramnotater, 16 grunnprinsipper og umergede utvidelser. Originalmanuset Fotballdokumentet v1.pdf er lokalisert i brukerens filbibliotek, ikke gjennomgått systematisk. Ingen runtime- eller spillerdataendring.

## Bolk 6 – spillerutvikling, psykologi, fotballskoler og spillerportretter

87 nye delprinsipper fra 62 fagavsnitt; totalt 527/239. 239/409 av eksisterende avsnittsregister gjennomgått, 170 gjenstår. 27 nye eksplisitte avhengigheter til eksisterende prinsipper; disse viser faglige sammenhenger, ikke ferdig deduplisering. Skiller oppgavekohesjon fra sosial tilhørighet, prosessmål fra resultatmål, utforskning fra målrettet presisjonstrening, dokumenterte spillerferdigheter fra navnebaserte bonuser. Ingen nye spillerverdier, psykologiske diagnoser, fysiologiske målinger eller runtimeendringer. Ingen nye prinsipper oppgradert til mapped uten kodenær kontroll.

### Avgrenset originalmanuskontroll

Fotballdokumentet v1.pdf, versjon 1, 645658 byte, tilgjengelig i brukerens filbibliotek. Tekstuttrekk kontrollert i linje 4055–4119 og 785–811 (uttrekkets linjenummer, ikke sidetall). Første område bekrefter at lek og målrettet trening, Constraints-Led Approach, guided discovery, spillnær periodisering og perseptuell-kognitiv teknikk er temaer i manus. Andre område bekrefter mental disposisjon, blant annet å utvikle menneske/spiller, motivasjon, fokus, lytting, oppgaveforståelse, relativ suksess og forskjell på hard og maksimal innsats. Disposisjonen er ikke en ferdig metodebeskrivelse. Manusets statistiske påstander og litteraturhenvisninger er ikke uavhengig kontrollert; ingen skanningsfrekvens eller restitusjonsterskel overført til motoren. Dette er avgrenset tematisk bekreftelse, ikke en komplett originalmanusrevisjon eller bevis for at fagstoff har falt ut. V5 CI 48968353560 grønn; V6 må kontrolleres separat.

## Bolk 7 – rom, overtall, angrepsrelasjoner, oppbygging, overganger og dødballer

123 nye delprinsipper fra 61 fagavsnitt; totalt 650/300. 300/409 av eksisterende avsnittsregister gjennomgått, 109 gjenstår. Fullført gjenværende avsnitt i space-v2, build-v2, final-third-v2, transitions-v2 og setplays-v2. Samtlige åtte nyere V2-kapitler og kampstyring er dermed gjennomgått på avsnittsnivå, ikke verifisert motorimplementering. 41 nye avhengigheter; overlapp med tidligere prinsipper beholdes eksplisitt til konsolidering. Skiller numerisk, posisjonell, kvalitativ og dynamisk overlegenhet, teller bare faktisk tilgjengelige deltakere, og skiller ballens passasje fra kontrollert neste handling. Nye regelrelaterte oppføringer er pedagogiske kildekandidater, ikke uavhengig verifiserte gjeldende spilleregler. Ingen motor- eller spillerdataendringer, ingen nye mapped-status. V6 CI får fullføre før V7 flyttes inn på PR-grenen dersom fortsatt aktiv.

## Bolk 8 – fullført førstegangs gjennomgang av avsnittsregisteret

113 nye delprinsipper fra 109 gjenstående fagavsnitt; totalt 763/409. Alle 409 ID-er i eksisterende taktisk dekningsregister er nå representert med minst ett delprinsipp og ordrett publisert kildeavsnitt. Ingen ID-er utenfor dette avgrensede registeret er med i telleren. 46 nye avhengigheter. Historie, kultur, filosofi, pedagogiske refleksjoner og ufullstendige kildepekere holdes atskilt fra kampmekanismer. Ingen nye spillerverdier, simulert tracking, xT, skadeprognoser eller mentale bonuser. Ingen ny runtimeendring eller oppgradering av mapped-status. Overlapp er ikke ferdig konsolidert: flere delprinsipper kan ha samme mekanisme. Videre arbeid: gjennomgang av klubbkapitler, kanoniske grunntekster/illustrasjoner, originalmanus og umergede redaksjonelle tillegg; gruppering i gjenbrukbare mekanismekontrakter med eksplisitte kontrasttester, kontroll mot gjeldende main og faktisk ligaaktivering. V7 full CI 48997961568 godkjent før endring; V8 må testes separat.

## Bolk 9 – mekanismekonsolidering V1

Alle 763 delprinsipper er tildelt én primær faglig ansvarskontrakt i `docs/football-book-mechanism-contracts.json`. 41 kontrakter: 32 kamp, 5 trening, 4 pedagogikk. Hver kontrakt har inngangsgrunnlag, beslutning, resultat, kontrasttest og vern mot dobbelttelling. Krysslenker følger eksisterende avhengigheter, ikke en påstand om kjøreklar motor. Eksisterende 50 foreløpige prinsippkoblinger er bevart ordrett. Fil- og testkandidater er kontrollert mot main 6ebdf8fbbbbf8a8af01b61bb0cb1bafb9f0821c0, ikke nye implementeringsbevis. Nye auditer kontrollerer entydig tildeling, fagkategori, evidensparitet, krysslenker, registerinventar og sykluser i delprinsippavhengigheter. Ingen runtime-, spillerdata- eller lagringsendring. V8 CI 49004270071 godkjent. Neste: ettergå de konkrete kontrastene mot motorens aktive faseeier og koordiner #820/#823 før runtimeendring.

V9.1: én regresjonsfil finnes i kontrollert main, men ikke på eldre PR-head. Den refereres derfor som `mainOnlyRegressionScripts` i de relevante kontraktene; branch-audit skal ikke kreve en main-only fil før integrasjon. Ingen testkrav fjernet. Katalogens `mainInspected` angir koden den ble kartlagt mot.

## Bolk 10 – statisk motorgjennomgang

Ny `docs/football-book-mechanism-motor-review.json`: alle 32 kampkontrakter, 568 kampdelprinsipper. 24 avgrenset kausal spesialiststøtte, 6 delvis kode/proxy, 2 ikke etablert ved gjennomgangen. Symboler og leste testassertioner knyttet til main 6ebdf8fbbbbf8a8af01b61bb0cb1bafb9f0821c0. Ingen full kontrakt eller ligaaktivering erklært verifisert. Eksisterende 50 prinsippkoblinger uendret. Neste: kausale kontrasttester og avstemming med #820/#823/#813 før runtimeendring. Ingen endring i motor, lagring eller spillerdata.
