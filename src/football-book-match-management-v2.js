// Fotballboka 2.0: kampstyring, redaksjonell fordypning uten nye motorregler.
export const MATCH_MANAGEMENT_V2_CHAPTERS = [
  {
    "id": "v2_match_diagnosis",
    "title": "Lese kampbildet – fra observasjon til taktisk diagnose",
    "concept": "Kampstyring begynner med å skille resultat fra prestasjon og symptom fra årsak. Treneren undersøker gjentatte situasjoner i hver kampfase, hvilke oppgaver som er avtalt, hvordan motstanderen svarer og om spillerne har tid og ferdigheter til å gjennomføre. En god diagnose kan også være at det foreløpig ikke finnes tilstrekkelig informasjon.",
    "dilemma": "Et baklengsmål kan skyldes feil valg, teknisk utførelse, motstanderens kvalitet eller et uvanlig utfall. En for rask systemendring kan fjerne en fordel som fortsatt virker.",
    "manager": "Fremtidig motorkobling: bruk registrerte hendelser, faseutfall, rolleoppgaver og kjent dekning som diagnosegrunnlag; skill observert årsak fra hypotese. Ikke generer usette løp eller årsaker.",
    "practice": "Spill to korte kampperioder med samme lag. Trenergruppen noterer gjentatte problemer og formulerer én testbar hypotese. Endre én oppgave og observer neste sammenlignbare situasjon.",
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
        "id": "v2_diagnosis_signal",
        "title": "Symptom, årsak og gjentakelse",
        "text": "En spiss med få berøringer kan være isolert fordi pasningsbanen er stengt, fordi han ikke møter i riktig øyeblikk, eller fordi laget bevisst bruker ham til å binde stoppere. Undersøk om problemet gjentar seg og hva som skjer før og etter den synlige hendelsen. Ikke trekk konklusjon fra én scoring eller en enkelt mislykket pasning. Beskriv hvilke observasjoner som støtter diagnosen og hvilke som fortsatt mangler.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – Performance analysis – https://www.uefa.com/development/performance-analysis/; FIFA – Scales of the game – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      },
      {
        "id": "v2_diagnosis_phase",
        "title": "Diagnose etter fase og banedel",
        "text": "Skill mellom oppbygging, progresjon, avslutning, etablert forsvar og overgang. Et lag kan passere første pressledd, men mangle tilgang til neste mottaker. Det problemet krever et annet tiltak enn et mislykket første oppspill. Ved baklengsmål etter eget angrep bør treneren undersøke både tapssituasjon, gjenvinningspress og restforsvar før forsvarslinjen får skylden.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – Core principles of play – https://www.fifatrainingcentre.com/en/game/game-analysis/landing-page-core-principles.php; FIFA – Scales of the game – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      },
      {
        "id": "v2_diagnosis_outcome",
        "title": "Resultat, sjansekvalitet og kontroll",
        "text": "Ballbesittelse, skudd og mål gir ulike typer informasjon. Mange skudd kan komme fra dårlig vinkel, mens få angrep kan gi store sjanser. Kontroll bør også vurderes ut fra tilgang til farlige rom og evnen til å begrense motstanderens overganger. Modellerte xG-verdier er estimater, ikke bevis for hvilken taktisk handling som forårsaket utfallet. Suppler tall med konkrete kampsekvenser.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – Performance analysis – https://www.uefa.com/development/performance-analysis/"
      },
      {
        "id": "v2_diagnosis_hypothesis",
        "title": "Fra hypotese til kontrollert justering",
        "text": "Formuler et problem, en mulig årsak, én konkret endring og et observerbart forventet svar. Eksempel: hvis sekseren er skjermet, kan en stopper føre frem for å binde presseren; deretter undersøkes om en ny sentral pasningsvei faktisk åpnes. Hvis motstanderen tilpasser seg, registreres dette som en ny situasjon. Endre ikke flere uavhengige oppgaver samtidig uten å avklare hva man forsøker å løse.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – Impact of in-game changes – https://www.uefa.com/uefachampionsleague/news/02a1-1fc81c307d81-55bfc5158e70-1000--champions-league-performance-insights-impact-of-in-game-ch/; UEFA – Slots justering mot Real Madrid – https://www.uefa.com/uefachampionsleague/news/0294-1c79b72fe1f7-4b0db84ca9ea-1000--champions-league-performance-insights-how-liverpool-coach-/"
      }
    ],
    "diagrams": [
      {
        "kind": "flow",
        "title": "Diagnose før tiltak",
        "note": "Skille mellom observasjon og forklaring.",
        "start": "Gjentatt kampproblem",
        "decision": "Er årsaken tilstrekkelig belyst?",
        "branches": [
          "Ja → velg avgrenset motgrep og observer effekten",
          "Nei → samle flere sammenlignbare situasjoner"
        ]
      },
      {
        "kind": "pitch",
        "title": "Skjermet sekser – to mulige årsaker",
        "note": "Stopperens føring kan binde presseren, men neste ledd kan fortsatt stenge mottakeren.",
        "players": [
          [
            23,
            48,
            "Stopper",
            "a"
          ],
          [
            50,
            48,
            "Sekser",
            "a"
          ],
          [
            59,
            78,
            "Støtte",
            "a"
          ],
          [
            39,
            48,
            "Skjerm",
            "d"
          ],
          [
            68,
            43,
            "Midtbane",
            "d"
          ]
        ],
        "arrows": [
          [
            23,
            48,
            32,
            31
          ],
          [
            32,
            31,
            50,
            48
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "UEFA – Performance analysis",
        "url": "https://www.uefa.com/development/performance-analysis/"
      },
      {
        "title": "FIFA – Scales of the game",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      },
      {
        "title": "FIFA – Core principles of play",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/landing-page-core-principles.php"
      },
      {
        "title": "UEFA – Impact of in-game changes",
        "url": "https://www.uefa.com/uefachampionsleague/news/02a1-1fc81c307d81-55bfc5158e70-1000--champions-league-performance-insights-impact-of-in-game-ch/"
      },
      {
        "title": "UEFA – Slots justering mot Real Madrid",
        "url": "https://www.uefa.com/uefachampionsleague/news/0294-1c79b72fe1f7-4b0db84ca9ea-1000--champions-league-performance-insights-how-liverpool-coach-/"
      }
    ]
  },
  {
    "id": "v2_match_countermeasures",
    "title": "Taktiske motgrep – endre oppgave, relasjon eller struktur",
    "concept": "Et motgrep skal løse et identifisert problem og bevare nødvendige funksjoner i andre faser. Det kan være en liten endring i pressretning, en ny støttevinkel, en rolleoverføring eller et større strukturskifte. Treneren trenger ikke alltid endre formasjon når motstanderen finner en fordel.",
    "dilemma": "Flere offensive spillere kan øke trusselen, men samtidig svekke balltilgang og sikring. Å endre presshøyde kan flytte problemet dersom neste ledd fortsatt er for langt unna.",
    "manager": "Fremtidig motorarbeid: gi manageren valg med eksplisitt problem, relevant forutsetning, motstanderrespons og kompromiss. Ingen automatisk forbedring fordi en instruksjon er ny.",
    "practice": "Spill 11 mot 11 med en trener på hver side. Hver trener kan endre én avtalt oppgave mellom periodene. Motstanderen får svare. Evaluer om den opprinnelige fordelen fortsatt eksisterer.",
    "principles": [
      "attacking_patterns_need_timing",
      "defensive_block_must_choose_risk_level",
      "defending_uses_first_second_third_defender",
      "short_commands_create_team_speed"
    ],
    "clubs": [
      "brann",
      "bodo_glimt",
      "tromso"
    ],
    "sourceDetails": [
      {
        "id": "v2_countermeasure_buildup",
        "title": "Motgrep ved låst oppspill",
        "text": "Hvis motstanderen stenger den dype midtbanen, undersøk om keeper, lav back eller en førende stopper kan skape en ny vinkel. Dersom frontpresset følger opp, kan rommet bak det neste leddet bli tilgjengelig. Et direkte oppspill krever mottaker og andreballstøtte. Velg den ruten som faktisk er åpen; ikke legg inn flere korte pasninger bare fordi planen heter ballbesittelse.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – Core principles of play – https://www.fifatrainingcentre.com/en/game/game-analysis/landing-page-core-principles.php; UEFA – Impact of in-game changes – https://www.uefa.com/uefachampionsleague/news/02a1-1fc81c307d81-55bfc5158e70-1000--champions-league-performance-insights-impact-of-in-game-ch/"
      },
      {
        "id": "v2_countermeasure_low_block",
        "title": "Motgrep mot lav blokk og sviktende sjanseskaping",
        "text": "Hvis laget kommer bredt uten å finne mottakere i boksen, kan et sent løp eller underlapp gi en ny avslutningsvinkel. Hvis sentrale kombinasjoner er stengt, kan bredde eller spillvending tvinge forsvaret til å flytte. Avklar om problemet er tilgang, levering eller avslutningsvalg. Ekstra angriper er ikke nødvendigvis riktig dersom laget ikke får ballen frem.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – Core principles of play – https://www.fifatrainingcentre.com/en/game/game-analysis/landing-page-core-principles.php; UEFA – Lausanne-Sports diamant og Sigmas motgrep – https://www.uefa.com/uefaconferenceleague/news/02a2-1ff8c0b73c0b-8ef646d40c9b-1000--conference-league-tactical-analysis-lausanne-sport-s-diamon/"
      },
      {
        "id": "v2_countermeasure_press",
        "title": "Motgrep ved brutt press og åpne mellomrom",
        "text": "Hvis første pressledd blir passert gjentatte ganger, kan laget endre skjermretning, vente i en kompakt blokk eller flytte en støtte nærmere. Kontroller om siste linje må justere dybden når pasningsspilleren får mer tid. Et lavere press kan beskytte rom, men også gi motstanderen mer tid til å bygge. Treneren må observere både oppspill og defensiv overgang etter endringen.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – Slots justering mot Real Madrid – https://www.uefa.com/uefachampionsleague/news/0294-1c79b72fe1f7-4b0db84ca9ea-1000--champions-league-performance-insights-how-liverpool-coach-/; UEFA – Manchester Citys justeringer mot Dortmund – https://www.uefa.com/uefachampionsleague/news/029f-1f4746896125-bc1318b86591-1000--champions-league-performance-insights-how-tactical-tweak/"
      },
      {
        "id": "v2_countermeasure_opponent",
        "title": "Motstanderens motsvar og reversering",
        "text": "Et vellykket grep kan bli nøytralisert når motstanderen flytter en spiller, bytter pressretning eller endrer utgangsposisjon. Vurder den nye strukturen på nytt i stedet for å anta at første løsning fortsatt er best. Treneren kan bevare en endring, justere en detalj eller reversere den. Registrer hvilke oppgaver som må gjenopprettes ved reversering.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – Impact of in-game changes – https://www.uefa.com/uefachampionsleague/news/02a1-1fc81c307d81-55bfc5158e70-1000--champions-league-performance-insights-impact-of-in-game-ch/; UEFA – Thinking on your feet at EURO 2020 – https://www.uefa.com/news/026e-1379ebfd7b24-893cdb5efd84-1000--thinking-on-your-feet-at-uefaeuro2020/; UEFA – Lausanne-Sports diamant og Sigmas motgrep – https://www.uefa.com/uefaconferenceleague/news/02a2-1ff8c0b73c0b-8ef646d40c9b-1000--conference-league-tactical-analysis-lausanne-sport-s-diamon/"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Stengt sentral utvei – endre støttevinkel",
        "note": "Lav back tilbyr en ny oppspillsvei; en spiller må fortsatt være tilgjengelig bak presset.",
        "players": [
          [
            20,
            40,
            "Stopper",
            "a"
          ],
          [
            18,
            80,
            "Lav back",
            "a"
          ],
          [
            51,
            48,
            "Sekser",
            "a"
          ],
          [
            58,
            78,
            "Støtte",
            "a"
          ],
          [
            37,
            47,
            "Press",
            "d"
          ],
          [
            65,
            46,
            "Skjerm",
            "d"
          ]
        ],
        "arrows": [
          [
            20,
            40,
            18,
            80
          ],
          [
            18,
            80,
            58,
            78
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Motgrep er et forsøk, ikke en garanti",
        "note": "Motstanderen kan endre både oppgaver og faseform.",
        "start": "Avgrenset taktisk endring",
        "decision": "Er det opprinnelige problemet redusert uten uakseptabel ny risiko?",
        "branches": [
          "Ja → behold og følg med på motstandersvar",
          "Nei → korriger, reverser eller velg ny løsning"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA – Core principles of play",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/landing-page-core-principles.php"
      },
      {
        "title": "UEFA – Impact of in-game changes",
        "url": "https://www.uefa.com/uefachampionsleague/news/02a1-1fc81c307d81-55bfc5158e70-1000--champions-league-performance-insights-impact-of-in-game-ch/"
      },
      {
        "title": "UEFA – Slots justering mot Real Madrid",
        "url": "https://www.uefa.com/uefachampionsleague/news/0294-1c79b72fe1f7-4b0db84ca9ea-1000--champions-league-performance-insights-how-liverpool-coach-/"
      },
      {
        "title": "UEFA – Manchester Citys justeringer mot Dortmund",
        "url": "https://www.uefa.com/uefachampionsleague/news/029f-1f4746896125-bc1318b86591-1000--champions-league-performance-insights-how-tactical-tweak/"
      },
      {
        "title": "UEFA – Lausanne-Sports diamant og Sigmas motgrep",
        "url": "https://www.uefa.com/uefaconferenceleague/news/02a2-1ff8c0b73c0b-8ef646d40c9b-1000--conference-league-tactical-analysis-lausanne-sport-s-diamon/"
      },
      {
        "title": "UEFA – Thinking on your feet at EURO 2020",
        "url": "https://www.uefa.com/news/026e-1379ebfd7b24-893cdb5efd84-1000--thinking-on-your-feet-at-uefaeuro2020/"
      }
    ]
  },
  {
    "id": "v2_scoreline_risk",
    "title": "Stillingsstyring – ledelse, uavgjort, jag og kampens tid",
    "concept": "Kampens stilling og gjenværende tid påvirker hva laget ønsker å oppnå, men bestemmer ikke alene hvordan det bør spille. Kampkontroll handler om å redusere farlige motstanderhandlinger samtidig som eget lag beholder hensiktsmessige utveier. Risikonivå kan justeres i ballprogresjon, press, fremre løp og restforsvar.",
    "dilemma": "Å trekke seg dypt ved ledelse kan beskytte bakrom, men gi fra seg kontroll over returrom og nye angrep. Å jage mål med alle spillere kan skape større risiko for baklengsmål uten å øke sjansekvaliteten.",
    "manager": "Fremtidig motorarbeid: knytt valgene til stilling, tid, kampkontekst, kapasitet og relevante alternative handlinger. Skill målsetting fra simulert utførelse; ingen fast siste-minutt-bonus.",
    "practice": "Spill korte perioder med forskjellige utgangsstillinger og gjenstående tid. Lagene får selv velge risikonivå og må forklare hva de ønsker å beskytte eller skape. Vurder sjansekvalitet og overgangssikkerhet.",
    "principles": [
      "attacking_patterns_need_timing",
      "defensive_block_must_choose_risk_level",
      "defending_uses_first_second_third_defender",
      "short_commands_create_team_speed"
    ],
    "clubs": [
      "tromso",
      "molde",
      "rosenborg"
    ],
    "sourceDetails": [
      {
        "id": "v2_protect_lead",
        "title": "Lede kampen – kontroll uten automatisk tilbaketrekning",
        "text": "Et lag som leder kan prioritere trygg ballbesittelse, færre isolerte gjennomspill og bedre balanse ved tap, samtidig som det beholder dybdetrussel og en realistisk angrepsutgang. Hvis motstanderen øker presset, kan en direkte utvei være tryggere enn kortspill nær eget mål. Blokkhøyde velges etter trusselen; en lavere blokk er ikke automatisk den beste måten å beskytte en ledelse på.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – Manchester Citys justeringer mot Dortmund – https://www.uefa.com/uefachampionsleague/news/029f-1f4746896125-bc1318b86591-1000--champions-league-performance-insights-how-tactical-tweak/; FIFA – Scales of the game – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      },
      {
        "id": "v2_chase_goal",
        "title": "Jage mål – øke angrepstrusselen med en plan for tap",
        "text": "Når laget trenger scoring, kan det øke antall løpere i siste tredjedel, gi backer høyere posisjoner eller velge mer direkte progresjon. Endringen bør løse den faktiske flaskehalsen: tilgang til feltet, mottak eller avslutning. Avtal hvem som beskytter første kontringspasning og dybden. En ekstra angriper uten leveringsmulighet gir ikke nødvendigvis bedre sjanser.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – Impact of in-game changes – https://www.uefa.com/uefachampionsleague/news/02a1-1fc81c307d81-55bfc5158e70-1000--champions-league-performance-insights-impact-of-in-game-ch/; FIFA – Core principles of play – https://www.fifatrainingcentre.com/en/game/game-analysis/landing-page-core-principles.php"
      },
      {
        "id": "v2_draw_objective",
        "title": "Uavgjort, turneringssituasjon og kampmål",
        "text": "Uavgjort kan ha ulik verdi i serie, cup eller en kamp over to oppgjør. Treneren må kjenne konkurransens regler og lagets faktiske mål før risikoen endres. Et lag kan ønske å vinne og likevel beholde tålmodighet når kampbildet gir gode muligheter senere. Valg av risiko må bygge på relevant kontekst, ikke en universell instruks om å angripe ved uavgjort.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – Thinking on your feet at EURO 2020 – https://www.uefa.com/news/026e-1379ebfd7b24-893cdb5efd84-1000--thinking-on-your-feet-at-uefaeuro2020/; UEFA – Impact of in-game changes – https://www.uefa.com/uefachampionsleague/news/02a1-1fc81c307d81-55bfc5158e70-1000--champions-league-performance-insights-impact-of-in-game-ch/"
      },
      {
        "id": "v2_tempo_fatigue",
        "title": "Tid, tempo og kapasitet – når intensiteten må endres",
        "text": "Et lag kan variere intensitet mellom pressperioder og kontrollert organisering. Vurder om spillerne faktisk rekker å opprettholde avstander og støtte; tretthet påvirker ikke alle oppgaver likt. Øk tempo ved tilgjengelig gjennombrudd og behold kontroll dersom laget ikke kan følge etter. Bruk observerte handlingsproblemer, belastning og tilgjengelige bytter fremfor å anta at et bestemt minutt alltid krever samme grep.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – Scales of the game – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php; UEFA – Thinking on your feet at EURO 2020 – https://www.uefa.com/news/026e-1379ebfd7b24-893cdb5efd84-1000--thinking-on-your-feet-at-uefaeuro2020/"
      }
    ],
    "diagrams": [
      {
        "kind": "flow",
        "title": "Risikovalg ved ledelse",
        "note": "Ledelse endrer målsetting, ikke automatisk formasjon.",
        "start": "Laget leder",
        "decision": "Har laget kontroll og trygge utveier?",
        "branches": [
          "Ja → behold hensiktsmessig press, støtte og dybde",
          "Nei → juster risiko, sikre og skap en utvei"
        ]
      },
      {
        "kind": "pitch",
        "title": "Jage mål med bevart restforsvar",
        "note": "En ekstra løper går frem; de dype spillerne beholder ansvar for kontringsrom.",
        "players": [
          [
            27,
            35,
            "Sikring",
            "a"
          ],
          [
            27,
            67,
            "Sikring",
            "a"
          ],
          [
            47,
            49,
            "Skjerm",
            "a"
          ],
          [
            60,
            18,
            "Kant",
            "a"
          ],
          [
            64,
            46,
            "Sent løp",
            "a"
          ],
          [
            76,
            68,
            "Spiss",
            "a"
          ],
          [
            81,
            36,
            "Stopper",
            "d"
          ],
          [
            81,
            66,
            "Stopper",
            "d"
          ],
          [
            36,
            83,
            "Utspiller",
            "d"
          ]
        ],
        "arrows": [
          [
            64,
            46,
            88,
            47
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "UEFA – Manchester Citys justeringer mot Dortmund",
        "url": "https://www.uefa.com/uefachampionsleague/news/029f-1f4746896125-bc1318b86591-1000--champions-league-performance-insights-how-tactical-tweak/"
      },
      {
        "title": "FIFA – Scales of the game",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      },
      {
        "title": "UEFA – Impact of in-game changes",
        "url": "https://www.uefa.com/uefachampionsleague/news/02a1-1fc81c307d81-55bfc5158e70-1000--champions-league-performance-insights-impact-of-in-game-ch/"
      },
      {
        "title": "FIFA – Core principles of play",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/landing-page-core-principles.php"
      },
      {
        "title": "UEFA – Thinking on your feet at EURO 2020",
        "url": "https://www.uefa.com/news/026e-1379ebfd7b24-893cdb5efd84-1000--thinking-on-your-feet-at-uefaeuro2020/"
      }
    ]
  },
  {
    "id": "v2_substitutions_numbers",
    "title": "Spillerbytter, rolleendring og numerisk ubalanse",
    "concept": "Et bytte kan endre kapasitet, arbeidsoppgave og relasjoner. Treneren må vurdere både hva den nye spilleren tilfører og hvilke funksjoner som forsvinner. Ved permanent utvisning må laget fordele ansvar med færre spillere; i overtall må det gjøre den ekstra spilleren tilgjengelig i en relevant situasjon.",
    "dilemma": "Et offensivt bytte kan svekke oppspill eller sikring, og et defensivt bytte kan fjerne en nødvendig utvei. I undertall er det ofte nødvendig å prioritere hvilke rom som skal beskyttes; forsøk på å dekke alt kan åpne større hull.",
    "manager": "Fremtidig motorarbeid: oppdater lovlig ellever/spillerantall, rollefit, samhandling og faseansvar etter bytte eller utvisning. Bruk konkurranseregler for bytter. Ikke opprett kunstige lagbonuser.",
    "practice": "Spill 10 mot 10 og innfør en simulert permanent utvisning. Trenerne organiserer begge lag på nytt; bytt deretter én rolle. Observer hvem som overtar ledig ansvar og om overtallet faktisk fører til spillbarhet.",
    "principles": [
      "attacking_patterns_need_timing",
      "defensive_block_must_choose_risk_level",
      "defending_uses_first_second_third_defender",
      "short_commands_create_team_speed"
    ],
    "clubs": [
      "lillestrom",
      "brann",
      "valerenga"
    ],
    "sourceDetails": [
      {
        "id": "v2_substitution_function",
        "title": "Spillerbytte – funksjon før posisjonsnavn",
        "text": "En frisk kant kan gi fart og press, men laget må vurdere om den erstattede spilleren også ga innvendig støtte eller dekket backen. Et rollelikt bytte kan bevare strukturen; et rolleendret bytte krever nye arbeidsoppgaver for flere spillere. Velg ut fra kampproblem og tilgjengelig kapasitet, ikke bare nominell posisjon eller generell spillerverdi. Antall bytter og byttemuligheter følger konkurransens regler.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – Thinking on your feet at EURO 2020 – https://www.uefa.com/news/026e-1379ebfd7b24-893cdb5efd84-1000--thinking-on-your-feet-at-uefaeuro2020/; UEFA – Impact of in-game changes – https://www.uefa.com/uefachampionsleague/news/02a1-1fc81c307d81-55bfc5158e70-1000--champions-league-performance-insights-impact-of-in-game-ch/; IFAB – Regel 3: spillerne – https://www.theifab.com/laws/latest/the-players/"
      },
      {
        "id": "v2_substitution_timing",
        "title": "Tidspunkt, byttevindu og kommunikasjon",
        "text": "Et tidlig bytte kan gi mer tid til å påvirke kampen, mens et senere bytte kan svare på motstanderens endring eller fallende kapasitet. Ta hensyn til risiko for skade, tilgjengelige reserver og gjenværende lovlige byttemuligheter. Kommuniser hvilke oppgaver som endres med og uten ball. Når flere bytter gjøres samtidig, bør treneren avklare den samlede rollefordelingen fremfor å vurdere hvert bytte isolert.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA – Thinking on your feet at EURO 2020 – https://www.uefa.com/news/026e-1379ebfd7b24-893cdb5efd84-1000--thinking-on-your-feet-at-uefaeuro2020/; UEFA – Manchester Citys justeringer mot Dortmund – https://www.uefa.com/uefachampionsleague/news/029f-1f4746896125-bc1318b86591-1000--champions-league-performance-insights-how-tactical-tweak/; IFAB – Regel 3: spillerne – https://www.theifab.com/laws/latest/the-players/"
      },
      {
        "id": "v2_red_card_underload",
        "title": "Permanent utvisning – omorganisering med ti spillere",
        "text": "En spiller som utvises etter avspark kan ikke erstattes. Laget må avgjøre hvilke oppgaver som skal beholdes, hvem som overtar ansvar og hvilke mindre farlige rom motstanderen kan få. En 4–4–1 eller 5–3–1 kan være mulige rammer med ni utespillere, men valget avhenger av hvem som er utvist og kampmålet. Behold keeper og en realistisk utvei ved ballvinning. Ikke forveksle permanent utvisning med midlertidige fravær.",
        "source": "Faglig tillegg – redaksjonell syntese. IFAB – Regel 3: spillerne – https://www.theifab.com/laws/latest/the-players/; FIFA – The role of player numbers and space – https://www.fifatrainingcentre.com/en/practice/training-perspectives/designing-games-for-development/the-role-of-player-numbers-and-space.php; FIFA – Pressing when outnumbered – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/block-and-prevent/3v3-plus-2-possession-game-pressing-when-outnumbered.php"
      },
      {
        "id": "v2_man_advantage",
        "title": "Spille i overtall – gjøre den ekstra spilleren relevant",
        "text": "Numerisk overtall gir ikke automatisk gjennombrudd dersom motstanderen samler seg i farlige rom. Flytt ballen og bruk bredde eller en fri spiller mellom ledd for å tvinge frem et valg. Dersom en spiller går ut av blokken for å presse, undersøk rommet bak ham. Ved eget tap må laget fortsatt dekke kontringsmottakere; overmodig fremrykning kan gi motstanderen en farlig overgang.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – The role of player numbers and space – https://www.fifatrainingcentre.com/en/practice/training-perspectives/designing-games-for-development/the-role-of-player-numbers-and-space.php; FIFA – Recognising opportunities for attacking transitions – https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/recognising-opportunities-for-attacking-transitions.php; FIFA – Pressing when outnumbered – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/block-and-prevent/3v3-plus-2-possession-game-pressing-when-outnumbered.php"
      }
    ],
    "diagrams": [
      {
        "kind": "flow",
        "title": "Bytte med ny rollefordeling",
        "note": "Taktisk effekt må vurderes gjennom faktiske oppgaver.",
        "start": "Velg spiller og ønsket funksjon",
        "decision": "Kan laget dekke funksjonene som forsvinner?",
        "branches": [
          "Ja → avtal nye relasjoner og observer utførelse",
          "Nei → velg annet bytte eller juster strukturen"
        ]
      },
      {
        "kind": "pitch",
        "title": "4–4–1 etter permanent utvisning",
        "note": "Ni utespillere og keeper: to ledd beskytter sentrum, spissen gir en mulig utvei.",
        "players": [
          [
            8,
            50,
            "K",
            "d"
          ],
          [
            28,
            18,
            "VB",
            "d"
          ],
          [
            28,
            39,
            "VS",
            "d"
          ],
          [
            28,
            61,
            "HS",
            "d"
          ],
          [
            28,
            82,
            "HB",
            "d"
          ],
          [
            49,
            18,
            "VM",
            "d"
          ],
          [
            49,
            39,
            "SM",
            "d"
          ],
          [
            49,
            61,
            "SM",
            "d"
          ],
          [
            49,
            82,
            "HM",
            "d"
          ],
          [
            75,
            50,
            "9",
            "d"
          ],
          [
            64,
            35,
            "Ballfører",
            "a"
          ],
          [
            64,
            66,
            "Støtte",
            "a"
          ]
        ],
        "arrows": [
          [
            49,
            39,
            56,
            37
          ],
          [
            49,
            61,
            53,
            58
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "UEFA – Thinking on your feet at EURO 2020",
        "url": "https://www.uefa.com/news/026e-1379ebfd7b24-893cdb5efd84-1000--thinking-on-your-feet-at-uefaeuro2020/"
      },
      {
        "title": "UEFA – Impact of in-game changes",
        "url": "https://www.uefa.com/uefachampionsleague/news/02a1-1fc81c307d81-55bfc5158e70-1000--champions-league-performance-insights-impact-of-in-game-ch/"
      },
      {
        "title": "UEFA – Manchester Citys justeringer mot Dortmund",
        "url": "https://www.uefa.com/uefachampionsleague/news/029f-1f4746896125-bc1318b86591-1000--champions-league-performance-insights-how-tactical-tweak/"
      },
      {
        "title": "IFAB – Regel 3: spillerne",
        "url": "https://www.theifab.com/laws/latest/the-players/"
      },
      {
        "title": "FIFA – The role of player numbers and space",
        "url": "https://www.fifatrainingcentre.com/en/practice/training-perspectives/designing-games-for-development/the-role-of-player-numbers-and-space.php"
      },
      {
        "title": "FIFA – Pressing when outnumbered",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/block-and-prevent/3v3-plus-2-possession-game-pressing-when-outnumbered.php"
      },
      {
        "title": "FIFA – Recognising opportunities for attacking transitions",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/recognising-opportunities-for-attacking-transitions.php"
      }
    ]
  }
];

// Contextual reading only: a recorded opponent response is not proof that
// our own build-up or press has failed. Unknown responses receive no advice.
export function getOpponentResponseReading(adjustment) {
  const detailId = new Map([
    ["push_up", "v2_countermeasure_buildup"],
    ["sit_back", "v2_countermeasure_low_block"],
    ["vary_attack_route", "v2_countermeasure_opponent"]
  ]).get(adjustment?.id);
  if (!detailId) return null;
  return MATCH_MANAGEMENT_V2_CHAPTERS
    .find(chapter => chapter.id === "v2_match_countermeasures")?.sourceDetails
    .find(detail => detail.id === detailId) ?? null;
}

export function getScorelineReading(gameState) {
  const score = gameState?.score;
  if (gameState?.scoreKnown !== true || !Number.isInteger(score?.for) ||
      !Number.isInteger(score?.against) || score.for < 0 || score.against < 0) return null;
  const detailId = score.for > score.against ? "v2_protect_lead"
    : score.for < score.against ? "v2_chase_goal" : "v2_draw_objective";
  return MATCH_MANAGEMENT_V2_CHAPTERS
    .find(chapter => chapter.id === "v2_scoreline_risk")?.sourceDetails
    .find(detail => detail.id === detailId) ?? null;
}

export function getCapacityReading(period, visibleMinute) {
  const phase = period?.tacticalPhase;
  const fatigue = phase?.evidence?.fatigue;
  if (!Number.isFinite(visibleMinute) || !Number.isFinite(period?.range?.to) ||
      period.range.to > visibleMinute ||
      phase?.situation !== "opponent_coordinated_runs" ||
      fatigue?.basis !== "simulated_repeat_workload_and_existing_match_tiredness" ||
      !Number.isFinite(fatigue.minute) || fatigue.minute < 0 ||
      fatigue.minute > period.range.to) return null;
  const ownLoad = fatigue.defendingEvidence === "known" &&
    Number.isFinite(fatigue.defendingFatigue) && fatigue.defendingFatigue > 0 &&
    Array.isArray(fatigue.supportingPlayers) && fatigue.supportingPlayers.length > 0;
  const opponentLoad = Number.isFinite(fatigue.opponentRunLoad) && fatigue.opponentRunLoad > 0;
  if (!ownLoad && !opponentLoad) return null;
  const reading = MATCH_MANAGEMENT_V2_CHAPTERS
    .find(chapter => chapter.id === "v2_scoreline_risk")?.sourceDetails
    .find(detail => detail.id === "v2_tempo_fatigue");
  return reading ? { reading, ownLoad, opponentLoad } : null;
}

export function getLocalNumbersReading(period, visibleMinute) {
  const evaluation = period?.spaceEvaluation;
  if (!Number.isFinite(visibleMinute) || !Number.isFinite(period?.range?.to) ||
      period.range.to > visibleMinute || evaluation?.version !== 1 ||
      evaluation.basis !== "validated_current_scenario_advice_not_tracking" ||
      evaluation.segment !== period.segment ||
      !Number.isInteger(period.segment) || !Array.isArray(evaluation.corridors)) return null;
  const candidates = evaluation.corridors.filter(c => ["left_wide", "right_wide"].includes(c?.id) &&
    ["attack_candidate", "covered", "not_ready", "contested"].includes(c.state) &&
    Number.isInteger(c.scenarioAttackers) && c.scenarioAttackers >= 0 && c.scenarioAttackers <= 3 &&
    Number.isInteger(c.scenarioDefenders) && c.scenarioDefenders >= 0 && c.scenarioDefenders <= 4 &&
    Number.isFinite(c.deadlineSeconds) && c.deadlineSeconds > 0 && c.deadlineSeconds <= 20);
  if (candidates.length !== 1) return null;
  const corridor = candidates[0];
  const diff = corridor.scenarioAttackers - corridor.scenarioDefenders;
  const balance = diff > 0 ? "overload" : diff < 0 ? "underload" : "balanced";
  if (corridor.numericalState !== balance || (corridor.state === "attack_candidate" && diff <= 0)) return null;
  const chapterId = diff > 0 ? "v2_substitutions_numbers" : "v2_match_diagnosis";
  const detailId = diff > 0 ? "v2_man_advantage" : "v2_diagnosis_phase";
  const reading = MATCH_MANAGEMENT_V2_CHAPTERS.find(chapter => chapter.id === chapterId)
    ?.sourceDetails.find(detail => detail.id === detailId);
  return reading ? { reading, corridor: corridor.id, balance,
    attackers: corridor.scenarioAttackers, defenders: corridor.scenarioDefenders,
    state: corridor.state } : null;
}

// The press engine supplies this evidence only after an executed escape.
// This is contextual reading, not an extra tactical effect or diagnosis.
export function getPressCounterReading(options) {
  const known = new Set(["third_man", "switch_play", "direct"]);
  if (!Number.isInteger(options?.sourceSegment) || !known.has(options.observedRoute) ||
      !Array.isArray(options.routes) || !options.routes.length ||
      options.routes.some(route => !known.has(route))) return null;
  return MATCH_MANAGEMENT_V2_CHAPTERS
    .find(chapter => chapter.id === "v2_match_countermeasures")?.sourceDetails
    .find(detail => detail.id === "v2_countermeasure_press") ?? null;
}
