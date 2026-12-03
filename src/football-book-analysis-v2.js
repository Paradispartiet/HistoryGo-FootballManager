// Fotballboka 2.0: kampanalyse og treningskobling; faglig syntese uten motorendring.
export const ANALYSIS_V2_CHAPTERS = [
  {
    "id": "v2_match_observation",
    "title": "Kampanalyse – et felles språk for fotballhandlinger",
    "concept": "Analysen skal forklare hvordan spillet utvikler seg, ikke bare registrere sluttresultatet. Et felles begrepsapparat gjør det mulig å beskrive handlinger med og uten ball i forhold til motstanderens struktur. Originalmanusets ni analyseprinsipper beholdes; her videreutvikles måten de omsettes til observerbare hendelser og kontrollspørsmål.",
    "dilemma": "En pasning fremover er lett å telle, men den sier lite om tilgang til farlige rom hvis den ikke setter et ledd ut av spill. En spiller kan gjøre en viktig bevegelse uten å motta ballen.",
    "manager": "Fremtidig motorkobling: registrer kun hendelser som faktisk finnes i simuleringen. Skille hendelse, kontekst og utfall; manglende koordinater eller dekning skal ikke erstattes av oppdiktede observasjoner.",
    "practice": "Velg en kampsekvens med fem pasninger eller færre. Registrer fase, press, tilbud om mottak, gjennombrudd og neste handling. La to observatører kode uavhengig og avklar hva de var uenige om.",
    "principles": [
      "attacking_patterns_need_timing",
      "defensive_block_must_choose_risk_level",
      "defending_uses_first_second_third_defender",
      "short_commands_create_team_speed"
    ],
    "clubs": [
      "rosenborg",
      "brann",
      "tromso"
    ],
    "sourceDetails": [
      {
        "id": "v2_analysis_event_context",
        "title": "Hendelse, kontekst og konsekvens",
        "text": "Beskriv hvem som utfører handlingen, hva som skjer, hvilken fase og banedel situasjonen tilhører, og hva som skjer etterpå. En vellykket pasning kan flytte ballen uten å forbedre situasjonen; en mislykket pasning kan være et rimelig risikovalg. Skille objektivt registrerbare handlinger fra trenerens vurdering av dem. Ved manglende video eller posisjonsdata skal konteksten markeres som ukjent.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Football Language – https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/the-fifa-football-language.php; FIFA – data science and data interpretation – https://www.fifatrainingcentre.com/en/environment/role-insights/fifa/data-science-and-the-role-of-data-interpretation-at-fifa.php"
      },
      {
        "id": "v2_analysis_line_break",
        "title": "Linjebrudd – gjennom, rundt eller over et ledd",
        "text": "Registrer et faktisk passert motstanderledd, hvilken rute som ble brukt, og om mottaket ga kontroll. FIFAs språk skiller mellom gjennombrudd gjennom, rundt og over ledd; også føring kan bryte et ledd. En fremoverpasning som bare går foran presset er ikke nødvendigvis et linjebrudd. Registrer hvilket ledd som ble passert, og unngå å telle samme handling flere ganger uten en tydelig definisjon.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Football Language – https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/the-fifa-football-language.php; FIFA – line breaks – https://www.fifatrainingcentre.com/en/fwc2022/efi-metrics/efi-metric--line-breaks.php"
      },
      {
        "id": "v2_analysis_offball",
        "title": "Tilbud om mottak og bevegelse uten ball",
        "text": "Observer om spilleren faktisk gjør seg tilgjengelig foran, mellom eller bak motstanderens ledd. Et tydelig løp, orientering eller endring av støttevinkel kan skape en utvei uten at ballføreren velger den. Skill mellom tilbud, forsøkt pasning og mottak. En spiller som binder en forsvarer uten å motta kan være taktisk viktig, men det krever observasjon av motstanderens reaksjon.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – movement to receive – https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/movement-to-receive.php; FIFA – receptions behind midfield and defensive lines – https://www.fifatrainingcentre.com/en/fwc2022/efi-metrics/efi-metric--receptions-behind-midfield-and-defensive-lines.php"
      },
      {
        "id": "v2_analysis_defence",
        "title": "Observere press og lagstruktur uten ball",
        "text": "Beskriv presshøyde, blokk, hvem som støter, hvilke pasningsveier som stenges og hvordan resten av laget flytter. Skill aktiv påvirkning av ballfører fra kompakt posisjonering. Et vellykket press kan lede til en ufarlig pasning uten at ballen vinnes. En gjenvinning alene viser ikke hvilken spiller eller hvilket kollektivt grep som skapte den.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – out of possession – https://www.fifatrainingcentre.com/en/resources-tools/football-language/out-of-possession/index.php; FIFA Football Language – https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/the-fifa-football-language.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Et registrerbart linjebrudd",
        "note": "Pasningen passerer et konkret pressledd. Neste mottak og videre handling må registreres separat.",
        "players": [
          [
            20,
            50,
            "Ballfører",
            "a"
          ],
          [
            57,
            48,
            "Mottaker",
            "a"
          ],
          [
            70,
            76,
            "Støtte",
            "a"
          ],
          [
            39,
            32,
            "Press",
            "d"
          ],
          [
            39,
            68,
            "Press",
            "d"
          ],
          [
            80,
            42,
            "Neste ledd",
            "d"
          ]
        ],
        "arrows": [
          [
            20,
            50,
            57,
            48
          ],
          [
            57,
            48,
            70,
            76
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Fra observasjon til kode",
        "note": "Usikker informasjon skal ikke bli en påstått hendelse.",
        "start": "Se en sekvens",
        "decision": "Er hendelsen og dens kontekst faktisk observerbar?",
        "branches": [
          "Ja → registrer handling og neste utfall",
          "Nei → registrer bare det som er kjent"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Football Language",
        "url": "https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/the-fifa-football-language.php"
      },
      {
        "title": "FIFA – line breaks",
        "url": "https://www.fifatrainingcentre.com/en/fwc2022/efi-metrics/efi-metric--line-breaks.php"
      },
      {
        "title": "FIFA – receptions behind midfield and defensive lines",
        "url": "https://www.fifatrainingcentre.com/en/fwc2022/efi-metrics/efi-metric--receptions-behind-midfield-and-defensive-lines.php"
      },
      {
        "title": "FIFA – movement to receive",
        "url": "https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/movement-to-receive.php"
      },
      {
        "title": "FIFA – out of possession",
        "url": "https://www.fifatrainingcentre.com/en/resources-tools/football-language/out-of-possession/index.php"
      },
      {
        "title": "FIFA – data science and data interpretation",
        "url": "https://www.fifatrainingcentre.com/en/environment/role-insights/fifa/data-science-and-the-role-of-data-interpretation-at-fifa.php"
      }
    ]
  },
  {
    "id": "v2_football_metrics",
    "title": "Fotballdata – sjansekvalitet, progresjon og begrensninger",
    "concept": "Statistikk kan gjøre gjentatte mønstre synlige, men målene bygger på definisjoner, datagrunnlag og modellvalg. En analytiker bør kjenne forskjellen mellom en hendelsestelling, en posisjonsbasert måling og et modellestimat. Fotballforståelse krever at tall knyttes tilbake til situasjoner og roller.",
    "dilemma": "To lag kan få samme xG eller pasningsprosent gjennom helt forskjellige kamper. En høy verdi kan være et resultat av spillestil, kampstilling eller motstanderens prioritering, ikke nødvendigvis høyere kvalitet.",
    "manager": "Fremtidig motorarbeid: skill empiriske modeller fra spillets egne heuristikker. Merk simulerte tall og versjon, tell én avslutning én gang, og unngå å legge progresjonsverdi til xG som om det var samme størrelse.",
    "practice": "Sammenlign to kampsekvenser med likt antall pasninger, men forskjellig tilgang til målrom. Beskriv hvilke mål som kan beregnes med hendelsesdata, og hvilke som krever posisjonsdata.",
    "principles": [
      "attacking_patterns_need_timing",
      "defensive_block_must_choose_risk_level",
      "defending_uses_first_second_third_defender",
      "short_commands_create_team_speed"
    ],
    "clubs": [
      "bodo_glimt",
      "molde",
      "stabak"
    ],
    "sourceDetails": [
      {
        "id": "v2_analysis_xg",
        "title": "Expected goals – modellert sjansekvalitet",
        "text": "xG anslår sannsynligheten for mål fra en avslutning gitt modellens informasjon, eksempelvis avstand, vinkel og type avslutning. Ulike modeller kan vurdere samme skudd ulikt fordi de bruker forskjellige variabler. Summert xG beskriver forventet målantall under modellen, ikke en fasit for kampens resultat eller hvem som fortjente å vinne. Et spillinternt estimat skal ikke fremstilles som empirisk kalibrert xG uten dokumentasjon.",
        "source": "Faglig tillegg – redaksjonell syntese. StatsBomb – Upgrading Expected Goals – https://blogarchive.statsbomb.com/articles/soccer/upgrading-expected-goals/; FIFA – data science and data interpretation – https://www.fifatrainingcentre.com/en/environment/role-insights/fifa/data-science-and-the-role-of-data-interpretation-at-fifa.php"
      },
      {
        "id": "v2_analysis_progress_value",
        "title": "Progresjonsmål og forventet angrepstrussel",
        "text": "Linjebrudd, innpass i siste tredjedel og mottak bak ledd kan beskrive ulike deler av fremdriften. Modeller som verdsetter ballhandlinger etter endring i forventet trussel eller besittelsesverdi er avhengige av modellens tilstand og tidshorisont. De må ikke blandes sammen med xG for et konkret skudd. Samme pasning kan ha verdi i flere analyser, men verdiene kan ikke uten videre summeres til ekstra mål.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – line breaks – https://www.fifatrainingcentre.com/en/fwc2022/efi-metrics/efi-metric--line-breaks.php; StatsBomb – Unpacking Ball Progression – https://blogarchive.statsbomb.com/articles/soccer/unpacking-ball-progression/"
      },
      {
        "id": "v2_analysis_tracking",
        "title": "Posisjonsdata, pasningsnettverk og romkontroll",
        "text": "Et pasningsnettverk beskriver observerte forbindelser mellom spillere, men ikke alle mulige pasningsveier. Gjennomsnittsposisjoner kan skjule forskjellige faseformer. Beregning av romkontroll eller pressavstander krever egnet posisjonsinformasjon og en tydelig definert metode. Et stillbilde kan forklare en situasjon, men kan ikke alene fastslå spillernes bevegelseshistorikk eller kontroll av hele kampen.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – data science and data interpretation – https://www.fifatrainingcentre.com/en/environment/role-insights/fifa/data-science-and-the-role-of-data-interpretation-at-fifa.php; FIFA Football Language – https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/the-fifa-football-language.php"
      },
      {
        "id": "v2_analysis_sample",
        "title": "Utvalg, kampkontekst og usikkerhet",
        "text": "Vurder antall relevante situasjoner, motstandernes kvalitet, kampstilling og tidsrom før du sammenligner spillere eller lag. Oppgi både antall forsøk og antall vellykkede handlinger der det er mulig. Et lite utvalg kan gi store tilfeldige utslag. Fravær av registrerte handlinger kan skyldes manglende muligheter eller datadekning, og er ikke automatisk bevis på en manglende ferdighet.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – data science and data interpretation – https://www.fifatrainingcentre.com/en/environment/role-insights/fifa/data-science-and-the-role-of-data-interpretation-at-fifa.php; UEFA – competition analysis – https://www.uefa.com/development/performance-analysis/competition-analysis/"
      }
    ],
    "diagrams": [
      {
        "kind": "flow",
        "title": "Hva måler tallet?",
        "note": "En hendelsestelling og et modellestimat krever forskjellig tolkning.",
        "start": "Velg et analyseproblem",
        "decision": "Finnes data og en operativ definisjon som måler problemet?",
        "branches": [
          "Ja → beregn og sett i kampkontekst",
          "Nei → bruk kvalitativ observasjon eller merk ukjent"
        ]
      },
      {
        "kind": "pitch",
        "title": "To avslutninger med ulik kontekst",
        "note": "Skjematisk eksempel, ingen beregnede xG-tall: sentral avslutning og spiss vinkel må vurderes med forsvar og keeper.",
        "players": [
          [
            77,
            49,
            "Skudd A",
            "a"
          ],
          [
            90,
            15,
            "Skudd B",
            "a"
          ],
          [
            86,
            31,
            "Blokk",
            "d"
          ],
          [
            96,
            51,
            "Keeper",
            "d"
          ]
        ],
        "arrows": [
          [
            77,
            49,
            99,
            47
          ],
          [
            90,
            15,
            99,
            50
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "StatsBomb – Upgrading Expected Goals",
        "url": "https://blogarchive.statsbomb.com/articles/soccer/upgrading-expected-goals/"
      },
      {
        "title": "FIFA – data science and data interpretation",
        "url": "https://www.fifatrainingcentre.com/en/environment/role-insights/fifa/data-science-and-the-role-of-data-interpretation-at-fifa.php"
      },
      {
        "title": "FIFA – line breaks",
        "url": "https://www.fifatrainingcentre.com/en/fwc2022/efi-metrics/efi-metric--line-breaks.php"
      },
      {
        "title": "StatsBomb – Unpacking Ball Progression",
        "url": "https://blogarchive.statsbomb.com/articles/soccer/unpacking-ball-progression/"
      },
      {
        "title": "FIFA Football Language",
        "url": "https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/the-fifa-football-language.php"
      },
      {
        "title": "UEFA – competition analysis",
        "url": "https://www.uefa.com/development/performance-analysis/competition-analysis/"
      }
    ]
  },
  {
    "id": "v2_opponent_analysis",
    "title": "Motstanderanalyse – mønstre, kampplan og etterprøving",
    "concept": "Forberedelser bør konsentreres om observerte handlingsmønstre og hvilke oppgaver de skaper for eget lag. En formasjon eller historisk spillestil er en hypotese, ikke tilstrekkelig bevis for dagens press, pasningsdekning eller individuelle egenskaper. Kampplanen skal inneholde alternativer dersom motstanderen endrer seg.",
    "dilemma": "For mye informasjon kan gjøre spillerne mindre beslutningsdyktige. En for enkel analyse kan overse at motstanderen bruker flere løsninger. Velg få prioriterte problemer og synliggjør hva som er usikkert.",
    "manager": "Fremtidig motorarbeid: motstanderprofiler bør skille dokumentert periode, kilde, observasjon og tolkning. Ukjent atferd må forbli ukjent; historiske mønstre skal ikke uten videre brukes for dagens ellever.",
    "practice": "Analyser flere sekvenser fra en motstander: egen oppbygging, deres press, overgang og dødball. Velg to prioriterte oppgaver for eget lag, med ett alternativ per oppgave dersom motstanderen svarer annerledes.",
    "principles": [
      "attacking_patterns_need_timing",
      "defensive_block_must_choose_risk_level",
      "defending_uses_first_second_third_defender",
      "short_commands_create_team_speed"
    ],
    "clubs": [
      "brann",
      "rosenborg",
      "tromso"
    ],
    "sourceDetails": [
      {
        "id": "v2_opponent_profile",
        "title": "Kartlegg motstanderens fire faser og dødballer",
        "text": "Se hvordan laget etablerer oppbygging, skaper fremdrift, forsvarer rom, reagerer på balltap og utnytter gjenvinning. Registrer også typiske dødballoppgaver og sikring. Skille mellom et mønster som gjentas og en løsning som bare opptrer i én situasjon. Noter stilling, motstander, lagoppstilling og tidsperiode slik at observasjonen ikke generaliseres ukritisk.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – competition analysis – https://www.uefa.com/development/performance-analysis/competition-analysis/; UEFA – technical reports – https://www.uefa.com/development/performance-analysis/technical-reports/; FIFA Football Language – https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/the-fifa-football-language.php"
      },
      {
        "id": "v2_opponent_hypothesis",
        "title": "Fra observert mønster til kampplan",
        "text": "Dersom en motstander ofte presser med to fremre spillere, kan eget lag undersøke keeperstøtte og en fri mottaker bak pressleddet. Dette er en hypotese som må testes mot den faktiske dekningen. Avtal hva laget skal se etter, hvilken handling som kan være riktig, og hvordan det svarer hvis en ekstra motstander støter. Ikke presenter en antatt svakhet som dokumentert egenskap uten grunnlag.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – competition analysis – https://www.uefa.com/development/performance-analysis/competition-analysis/; FIFA Football Language – https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/the-fifa-football-language.php"
      },
      {
        "id": "v2_opponent_communication",
        "title": "Kommuniser få tydelige arbeidsoppgaver",
        "text": "Oversett analysen til konkret spillerinformasjon: hvilket rom som må beskyttes, hvem som tilbyr støtte, og hvilket signal som endrer oppgaven. Bruk korte eksempler og situasjoner spilleren kjenner. En trener kan ha en omfattende analyse, men den enkelte spilleren trenger relevant informasjon for sin oppgave. Kontroller at lagkameratene forstår hvordan deres handlinger henger sammen.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – competition analysis – https://www.uefa.com/development/performance-analysis/competition-analysis/; FIFA – principles of effective session design – https://www.fifatrainingcentre.com/en/practice/training-perspectives/session-design-tool/principles-of-effective-session-design.php"
      },
      {
        "id": "v2_opponent_review",
        "title": "Etter kamp – kontroller kampplanen mot faktiske situasjoner",
        "text": "Sammenlign de planlagte forventningene med det motstanderen faktisk gjorde. Skille mellom en god idé som ble dårlig utført, en feil diagnose, motstanderens motsvar og tilfeldige utfall. Bevar også observasjoner som motsier hypotesen. Oppdater kun profilen der dokumentasjonen støtter det, og bruk gjentatte problemer som grunnlag for treningsarbeidet.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – technical reports – https://www.uefa.com/development/performance-analysis/technical-reports/; FIFA – data science and data interpretation – https://www.fifatrainingcentre.com/en/environment/role-insights/fifa/data-science-and-the-role-of-data-interpretation-at-fifa.php; FIFA – principles of effective session design – https://www.fifatrainingcentre.com/en/practice/training-perspectives/session-design-tool/principles-of-effective-session-design.php"
      }
    ],
    "diagrams": [
      {
        "kind": "flow",
        "title": "Motstanderanalyse før og under kampen",
        "note": "En kampplan må kunne endres når observasjonen ikke stemmer.",
        "start": "Dokumentert mønster",
        "decision": "Viser motstanderen samme atferd i denne kampen?",
        "branches": [
          "Ja → prøv avtalt motgrep og evaluer",
          "Nei → oppdater hypotesen, ikke tving mønsteret"
        ]
      },
      {
        "kind": "pitch",
        "title": "Hypotese: to fremre pressere",
        "note": "Keeper kan gi ekstra vinkel; neste ledd avgjør om den sentrale mottakeren faktisk blir spillbar.",
        "players": [
          [
            10,
            50,
            "Keeper",
            "a"
          ],
          [
            23,
            20,
            "Stopper",
            "a"
          ],
          [
            23,
            80,
            "Stopper",
            "a"
          ],
          [
            56,
            49,
            "Sekser",
            "a"
          ],
          [
            38,
            24,
            "Press",
            "d"
          ],
          [
            38,
            77,
            "Press",
            "d"
          ],
          [
            67,
            48,
            "Skjerm",
            "d"
          ]
        ],
        "arrows": [
          [
            23,
            20,
            10,
            50
          ],
          [
            10,
            50,
            23,
            80
          ],
          [
            23,
            80,
            56,
            49
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "UEFA – competition analysis",
        "url": "https://www.uefa.com/development/performance-analysis/competition-analysis/"
      },
      {
        "title": "UEFA – technical reports",
        "url": "https://www.uefa.com/development/performance-analysis/technical-reports/"
      },
      {
        "title": "FIFA Football Language",
        "url": "https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/the-fifa-football-language.php"
      },
      {
        "title": "FIFA – principles of effective session design",
        "url": "https://www.fifatrainingcentre.com/en/practice/training-perspectives/session-design-tool/principles-of-effective-session-design.php"
      },
      {
        "title": "FIFA – data science and data interpretation",
        "url": "https://www.fifatrainingcentre.com/en/environment/role-insights/fifa/data-science-and-the-role-of-data-interpretation-at-fifa.php"
      }
    ]
  },
  {
    "id": "v2_analysis_training_transfer",
    "title": "Fra kampanalyse til øvelse, læring og ny kamp",
    "concept": "Et taktisk problem bør omsettes til en oppgave som bevarer relevant informasjon, beslutninger og motstand. Treningen kan justere spillerantall, rom, mål og regler for å gjøre ønskede situasjoner hyppigere. Overføring vurderes når spilleren møter en tilsvarende situasjon i friere spill, ikke bare når øvelsen lykkes under strenge begrensninger.",
    "dilemma": "En øvelse kan gi mange repetisjoner av en handling og samtidig fjerne beslutningen som gjorde handlingen relevant i kamp. For mange regler kan føre til at spillerne lærer å oppfylle øvelsens poengsystem fremfor å lese spillet.",
    "manager": "Fremtidig motorarbeid: knytt definert treningsproblem til eksisterende progresjon og relevant utførelse. Skill eksponering, oppgaveløsning, belastning og dokumentert læring. Ikke gi dobbel ferdighetsbonus for samme økt.",
    "practice": "Ta utgangspunkt i mottak under press. Tren først en enkel støtteoppgave, deretter spill med aktiv motstander, og til slutt friere spill. Registrer om spilleren orienterer seg, finner støtte og velger en hensiktsmessig neste handling.",
    "principles": [
      "attacking_patterns_need_timing",
      "defensive_block_must_choose_risk_level",
      "defending_uses_first_second_third_defender",
      "short_commands_create_team_speed"
    ],
    "clubs": [
      "rosenborg",
      "bodo_glimt",
      "brann"
    ],
    "sourceDetails": [
      {
        "id": "v2_training_representative",
        "title": "Spillnær øvelse – behold beslutningsproblemet",
        "text": "Start med en observerbar utfordring fra kamp og bygg en situasjon der spillerne må lese relevante medspillere, motspillere, rom og tid. En isolert teknisk repetisjon kan utvikle utførelsen, men trener ikke nødvendigvis valg av handling. Øvelsen bør gradvis gjeninnføre motstand og uforutsigbarhet slik at ferdigheten får en funksjon i laget.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – principles of effective session design – https://www.fifatrainingcentre.com/en/practice/training-perspectives/session-design-tool/principles-of-effective-session-design.php; FIFA – coaching receiving under pressure – https://www.fifatrainingcentre.com/en/practice/training-perspectives/session-design-tool/receiving-under-pressure.php"
      },
      {
        "id": "v2_training_constraints",
        "title": "Juster spillerantall, rom, mål og regler",
        "text": "Mindre relativt rom kan øke press og krav til orientering, mens større rom kan gi flere muligheter for føring og dybdeløp. Overtall kan gjøre støttealternativer synlige, men også gjøre oppgaven enklere enn i kamp. Retning og mål påvirker hvilke valg som blir relevante. Bruk bare begrensninger som tjener læringsmålet, og fjern dem etter hvert for å teste selvstendig problemløsning.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – the role of player numbers and space – https://www.fifatrainingcentre.com/en/practice/training-perspectives/designing-games-for-development/the-role-of-player-numbers-and-space.php; FIFA – the importance of targets and rules – https://www.fifatrainingcentre.com/en/practice/training-perspectives/designing-games-for-development/the-importance-of-targets-and-rules.php"
      },
      {
        "id": "v2_training_observable",
        "title": "Mål oppgavekvalitet fremfor bare repetisjoner",
        "text": "Registrer om spilleren oppdager det relevante signalet, velger en gjennomførbar handling og utfører den med hensiktsmessig timing. Ved mottak under press kan en sikker støttepasning være et like godt valg som en vending hvis fremoverrommet er stengt. Skille mellom hvor ofte spilleren møter situasjonen, hvor ofte valget er hensiktsmessig og hvor godt handlingen utføres.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – principles of effective session design – https://www.fifatrainingcentre.com/en/practice/training-perspectives/session-design-tool/principles-of-effective-session-design.php; FIFA – coaching receiving under pressure – https://www.fifatrainingcentre.com/en/practice/training-perspectives/session-design-tool/receiving-under-pressure.php"
      },
      {
        "id": "v2_training_transfer_review",
        "title": "Test overføring og juster neste treningsuke",
        "text": "Evaluer om ønsket handling opptrer når øvelsens hjelperegler er fjernet og motstanderen kan velge fritt. Bruk flere relevante observasjoner før du hevder at en ferdighet er forbedret. Ta hensyn til belastning og restitusjon, og skill midlertidig prestasjon fra varig læring. Hvis overføring mangler, undersøk om øvelsen trente feil signal, for lite motstand eller feil relasjon.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – principles of effective session design – https://www.fifatrainingcentre.com/en/practice/training-perspectives/session-design-tool/principles-of-effective-session-design.php; FIFA – the role of player numbers and space – https://www.fifatrainingcentre.com/en/practice/training-perspectives/designing-games-for-development/the-role-of-player-numbers-and-space.php; FIFA – the importance of targets and rules – https://www.fifatrainingcentre.com/en/practice/training-perspectives/designing-games-for-development/the-importance-of-targets-and-rules.php"
      }
    ],
    "diagrams": [
      {
        "kind": "flow",
        "title": "Kamp → øvelse → kamp",
        "note": "Læring vurderes gjennom handlinger i relevante situasjoner, ikke bare øvelsens resultat.",
        "start": "Dokumentert kampoppgave",
        "decision": "Kan øvelsen bevare relevant valg og motstand?",
        "branches": [
          "Ja → tren, varier, test i friere spill",
          "Nei → endre oppgaven eller informasjonsgrunnlaget"
        ]
      },
      {
        "kind": "pitch",
        "title": "Mottak under press – flere løsninger",
        "note": "En mottaker kan vende, legge av eller finne ny vinkel avhengig av presset.",
        "players": [
          [
            24,
            48,
            "Ballfører",
            "a"
          ],
          [
            49,
            48,
            "Mottaker",
            "a"
          ],
          [
            42,
            77,
            "Støtte",
            "a"
          ],
          [
            77,
            26,
            "Dybde",
            "a"
          ],
          [
            59,
            46,
            "Press",
            "d"
          ],
          [
            70,
            69,
            "Sikring",
            "d"
          ]
        ],
        "arrows": [
          [
            24,
            48,
            49,
            48
          ],
          [
            49,
            48,
            42,
            77
          ],
          [
            49,
            48,
            77,
            26
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA – principles of effective session design",
        "url": "https://www.fifatrainingcentre.com/en/practice/training-perspectives/session-design-tool/principles-of-effective-session-design.php"
      },
      {
        "title": "FIFA – the role of player numbers and space",
        "url": "https://www.fifatrainingcentre.com/en/practice/training-perspectives/designing-games-for-development/the-role-of-player-numbers-and-space.php"
      },
      {
        "title": "FIFA – the importance of targets and rules",
        "url": "https://www.fifatrainingcentre.com/en/practice/training-perspectives/designing-games-for-development/the-importance-of-targets-and-rules.php"
      },
      {
        "title": "FIFA – coaching receiving under pressure",
        "url": "https://www.fifatrainingcentre.com/en/practice/training-perspectives/session-design-tool/receiving-under-pressure.php"
      }
    ]
  }
];
