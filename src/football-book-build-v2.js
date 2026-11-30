// Fotballboka 2.0: oppbygging og progresjon, fagstoff uten nye motorregler.
export const BUILD_V2_CHAPTERS = [
  {
    "id": "v2_build_structure",
    "title": "Oppbygging – første ledd, keeper og balanse",
    "concept": "Oppbygging etablerer kontroll og tilgang til rom lenger fremme. Skille mellom uforstyrret oppbygging, der laget kan føre eller flytte ballen, og oppbygging under aktivt press. Keeper, stoppere og dype midtbanespillere fordeler ansvar for å skape en fri spiller og en sikker utvei. Det er motstanderens faktiske pressledd, ikke bare startformasjonen, som bestemmer hvilken struktur som er hensiktsmessig.",
    "dilemma": "En ekstra spiller i første ledd gir bedre kontroll der, men kan fjerne en mottaker foran presset. Et stort overtall nær eget mål er lite verdt dersom neste pasning er stengt.",
    "manager": "Fremtidig motorarbeid: representer antall tilgjengelige oppspillsspillere, neste mottaker, pressdekning og sikring i samme situasjon. Skill uforstyrret fremdrift fra pressutspill; ikke legg til bonus bare fordi keeperen deltar.",
    "practice": "Spill 7 mot 5 fra keeper mot to små mål. Varier antall fremste pressere og la forsvarerne skjerme sentralt eller stenge retur. Observer om laget tilpasser støtte og neste ledd før pasningen.",
    "principles": [
      "combination_game_beats_isolated_dribbling",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "tromso",
      "bodo_glimt",
      "rosenborg"
    ],
    "sourceDetails": [
      {
        "id": "v2_build_phases",
        "title": "Oppbygging, progresjon og sjanseskaping",
        "text": "Oppbygging skaper en kontrollert vei ut fra bakre ledd, progresjon bringer ballen inn i mer truende rom, og sjanseskaping omsetter fordelen i en avslutningsmulighet. Grensene følger situasjonen; en lang pasning fra keeper kan passere flere ledd samtidig. Ikke vurder oppbygging bare etter antall pasninger eller ballbesittelse, men etter hvor godt neste handling er forberedt.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: FIFAs analysespråk – https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/the-fifa-football-language.php"
      },
      {
        "id": "v2_keeper_plus_one",
        "title": "Keeper som ekstra oppspillsspiller",
        "text": "Keeperen kan skape tre mot to sammen med to stoppere, eller gi en ny pasningsvinkel når en stopper er låst. Dersom presset går på keeperen, må en annen spiller bli fri og ha en åpen vei fremover. Keeperens pasningskvalitet, pressmestring og avstand til eget mål påvirker risikoen. Ved tap må laget fortsatt beskytte målet; den ekstra spilleren er ikke risikofri.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Keeperens rolle i oppbygging – https://www.fifatrainingcentre.com/en/game/tournaments/olympic-football-tournament/moft/role-of-the-goalkeeper.php"
      },
      {
        "id": "v2_build_asymmetry",
        "title": "Asymmetrisk oppbygging – ulik høyde på backer og midtbane",
        "text": "En back kan bli igjen sammen med stopperne mens den andre flytter frem eller inn i banen. En slik skjevhet kan gi tre spillere i første ledd og to foran, men bare dersom de fyller ulike pasningsvinkler. Bredden på den høye siden må bevares av en annen spiller. Motstanderen kan svare ved å låse den lave siden eller angripe rommet bak den høye backen ved balltap.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Gjennom banens tredjedeler – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/progressing-through-the-thirds.php"
      },
      {
        "id": "v2_build_pivot",
        "title": "Sekserens valg – møte, holde høyden eller flytte sideveis",
        "text": "Sekseren bør ikke automatisk falle ned mellom stopperne. Dersom stopperne allerede er fri, kan en høyere posisjon gi mottak bak pressleddet. Ved tett personorientering kan sekseren trekke markøren bort og frigjøre en annen mottaker. En sideveis bevegelse kan åpne en diagonal pasning, men det må fortsatt finnes støtte og dekning ved balltap.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Spille fremover mot press – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/4v4-plus-2-possession-game-playing-forward-as-a-priority.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Keeper og to stoppere mot to pressere",
        "note": "Keeperen er et alternativ når en stopper presses. Sekseren holder en separat høyde.",
        "players": [
          [
            9,
            50,
            "Keeper",
            "a"
          ],
          [
            23,
            24,
            "Stopper",
            "a"
          ],
          [
            23,
            76,
            "Stopper",
            "a"
          ],
          [
            54,
            50,
            "Sekser",
            "a"
          ],
          [
            37,
            31,
            "Press",
            "d"
          ],
          [
            37,
            68,
            "Press",
            "d"
          ]
        ],
        "arrows": [
          [
            23,
            24,
            9,
            50
          ],
          [
            9,
            50,
            23,
            76
          ],
          [
            23,
            76,
            54,
            50
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "Asymmetrisk første og andre ledd",
        "note": "Lav back støtter to stoppere; høy back gir bredde, og sekser og indreløper tilbyr ulike vinkler.",
        "players": [
          [
            18,
            22,
            "Lav back",
            "a"
          ],
          [
            18,
            50,
            "Stopper",
            "a"
          ],
          [
            18,
            78,
            "Stopper",
            "a"
          ],
          [
            44,
            35,
            "Sekser",
            "a"
          ],
          [
            44,
            64,
            "Indreløper",
            "a"
          ],
          [
            70,
            89,
            "Høy back",
            "a"
          ],
          [
            70,
            10,
            "Kant",
            "a"
          ],
          [
            32,
            36,
            "Press",
            "d"
          ],
          [
            32,
            66,
            "Press",
            "d"
          ]
        ],
        "arrows": [
          [
            18,
            78,
            44,
            64
          ],
          [
            44,
            64,
            70,
            89
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – FIFAs analysespråk",
        "url": "https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/the-fifa-football-language.php"
      },
      {
        "title": "FIFA Training Centre – Keeperens rolle i oppbygging",
        "url": "https://www.fifatrainingcentre.com/en/game/tournaments/olympic-football-tournament/moft/role-of-the-goalkeeper.php"
      },
      {
        "title": "FIFA Training Centre – Gjennom banens tredjedeler",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/progressing-through-the-thirds.php"
      },
      {
        "title": "FIFA Training Centre – Spille fremover mot press",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/4v4-plus-2-possession-game-playing-forward-as-a-priority.php"
      }
    ]
  },
  {
    "id": "v2_press_matchups",
    "title": "Oppspill mot forskjellige pressstrukturer",
    "concept": "Mot en eller to sentrale pressere kan laget ofte skape frihet ved å endre vinkelen i første ledd. Mot tre høye pressere kreves ofte keeperstøtte, en ekstra lav spiller eller en direkte pasning til rommet presset forlater. Mot personorientert press må laget kombinere bevegelser som skaper nye ansvarsspørsmål. Skissene er hypotetiske, ikke oppskrifter bundet til formasjonstall.",
    "dilemma": "Å lokke en presser ut kan frigjøre en spiller, men hvis neste ledd følger raskt, kan den tilsynelatende åpningen være en felle. Oppbyggingslaget må beholde alternativer både på ballside og motsatt side.",
    "manager": "Fremtidig motorarbeid: skill faktisk frontpress, skjerm og oppfølgingsledd. Test alternative oppspill mot samme pressoppsett; en formasjon alene skal ikke fastslå pasningsdekningen.",
    "practice": "Bruk samme oppspill mot én, to og tre pressere. La presslaget velge sentral skjerm eller sidestyring. Sammenlign hvordan mottak og støtte endres fremfor å instruere en bestemt pasningssekvens.",
    "principles": [
      "combination_game_beats_isolated_dribbling",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "brann",
      "rosenborg",
      "tromso"
    ],
    "sourceDetails": [
      {
        "id": "v2_press_one",
        "title": "Mot én fremste presser",
        "text": "To stoppere kan ofte skape en fri spiller mot én spiss. Den frie stopperen kan føre frem til en ny motstander må velge mellom å støte og å skjerme midtbanen. Dersom spissen styrer spillet til én side og neste ledd låser returen, kan keeper eller motsatt back bli nødvendig. Fri stopper betyr ikke automatisk fri sentral mottaker.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Press og defensiv struktur – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/press-and-regain/4v4-plus-4-small-sided-game-pressing-and-defensive-shape.php"
      },
      {
        "id": "v2_press_two",
        "title": "Mot to fremste pressere",
        "text": "To pressere kan stenge stopperne og samtidig forsøke å skjerme sekseren. Keeper kan skape en tredje oppspillsspiller; en back kan falle eller en midtbanespiller tilby en diagonal vinkel. Hvis motstanderen flytter en tredje spiller opp, undersøkes rommet bak ham. Spillevending må utføres før presset rekker å låse den nye siden.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Spille fremover mot press – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/4v4-plus-2-possession-game-playing-forward-as-a-priority.php"
      },
      {
        "id": "v2_press_three",
        "title": "Mot tre fremste pressere",
        "text": "Tre høye pressere kan stenge en bakre treer, men laget kan endre bredden, bruke keeper som støtte eller finne en mottaker bak frontleddet. Når det neste leddet stiger samtidig, kan en løftet pasning til mellomrom eller dybde være bedre enn en tvunget kortpasning. Oppspilleren må ha tid, og mottakerne må ha støtte ved en eventuell duell.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Keeperens lange igangsetting – https://www.fifatrainingcentre.com/en/game/individual-qualities/goalkeeping/distribution-opportunities-from-a-long-goal-kick.php"
      },
      {
        "id": "v2_press_personal",
        "title": "Mot personorientert press og pressfeller",
        "text": "Motsatte bevegelser kan gjøre det vanskelig å følge alle markeringer samtidig. En spiller kan møte og trekke sin markør bort, mens en annen bruker det frigjorte rommet. En direkte pasning kan også passere flere markører, men krever mottaks- og andreballstøtte. Dersom markørene overleverer spillere effektivt, må laget finne en annen vinkel eller beholde ballen.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Press og defensiv struktur – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/press-and-regain/4v4-plus-4-small-sided-game-pressing-and-defensive-shape.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "To pressere: tre oppspillsspillere",
        "note": "Keeper tilbyr en tredje pasningsvinkel. Motstanderen må velge om en midtbanespiller skal støte.",
        "players": [
          [
            10,
            50,
            "Keeper",
            "a"
          ],
          [
            25,
            20,
            "Stopper",
            "a"
          ],
          [
            25,
            80,
            "Stopper",
            "a"
          ],
          [
            53,
            50,
            "Sekser",
            "a"
          ],
          [
            38,
            25,
            "Press",
            "d"
          ],
          [
            38,
            75,
            "Press",
            "d"
          ],
          [
            65,
            50,
            "Skjerm",
            "d"
          ]
        ],
        "arrows": [
          [
            25,
            20,
            10,
            50
          ],
          [
            10,
            50,
            25,
            80
          ],
          [
            25,
            80,
            53,
            50
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "Tre pressere: rom bak frontleddet",
        "note": "Hvis korte veier stenges, vurder en pasning over frontleddet til en mottaker med støtte.",
        "players": [
          [
            12,
            50,
            "Keeper",
            "a"
          ],
          [
            24,
            18,
            "Stopper",
            "a"
          ],
          [
            24,
            82,
            "Stopper",
            "a"
          ],
          [
            56,
            48,
            "Mottaker",
            "a"
          ],
          [
            64,
            76,
            "Støtte",
            "a"
          ],
          [
            38,
            20,
            "Press",
            "d"
          ],
          [
            38,
            50,
            "Press",
            "d"
          ],
          [
            38,
            80,
            "Press",
            "d"
          ],
          [
            72,
            42,
            "Skjerm",
            "d"
          ]
        ],
        "arrows": [
          [
            12,
            50,
            56,
            48
          ],
          [
            56,
            48,
            64,
            76
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Press og defensiv struktur",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/press-and-regain/4v4-plus-4-small-sided-game-pressing-and-defensive-shape.php"
      },
      {
        "title": "FIFA Training Centre – Spille fremover mot press",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/4v4-plus-2-possession-game-playing-forward-as-a-priority.php"
      },
      {
        "title": "FIFA Training Centre – Keeperens lange igangsetting",
        "url": "https://www.fifatrainingcentre.com/en/game/individual-qualities/goalkeeping/distribution-opportunities-from-a-long-goal-kick.php"
      }
    ]
  },
  {
    "id": "v2_build_routes",
    "title": "Gjennom, rundt eller over presset",
    "concept": "Et gjennombrudd kan komme via en pasning mellom pressere, en bred vei rundt leddet eller en pasning over det. Disse alternativene har ulike krav til pasningsvinkel, mottak, støtte og sikring. En direkte pasning er derfor ikke nødvendigvis en nødløsning, og korte pasninger er ikke nødvendigvis tryggere.",
    "dilemma": "Et lag som låser seg til én rute blir lettere å forsvare mot. Lange pasninger uten støtte gir ofte bort kontroll; korte pasninger uten fremdrift kan gjøre motstanderens press sterkere.",
    "manager": "Fremtidig motorarbeid: sammenlign dokumenterte tilgjengelige ruter og betinget kontroll etter mottak i samme fase, ikke separate kumulative xG-effekter.",
    "practice": "Spill fra keeper i et felt med tre utganger. Forsvaret kan endre pressretning etter første pasning. Angriperne må gjenkjenne hvilken utgang som er åpen, og beholde kontroll etter passering.",
    "principles": [
      "combination_game_beats_isolated_dribbling",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "lillestrom",
      "valerenga",
      "bodo_glimt"
    ],
    "sourceDetails": [
      {
        "id": "v2_route_through",
        "title": "Spille gjennom – bryte linjen med kontroll",
        "text": "En sentral pasning kan ta flere pressere ut av situasjonen dersom mottakeren står utenfor deres dekningsskygger og neste handling er tilgjengelig. Avlegg til en tredjemann kan være riktig ved press i ryggen. Forsvaret kan invitere pasningen for å stenge mottakeren fra flere sider; oppspilleren må derfor også lese støtte og neste ledd.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Gjennombruddshandling – https://www.fifatrainingcentre.com/en/resources-tools/football-language/in-possession/penetrative-action/index.php"
      },
      {
        "id": "v2_route_around",
        "title": "Spille rundt – fra ytre korridor til neste ledd",
        "text": "Når sentrum er stengt, kan laget flytte ballen utenfor presset. Back og kant må tilby ulike høyder og innvendig støtte, ellers kan sidelinjen bli en ekstra begrensning. Å komme rundt det første leddet er først verdifullt når laget også kan føre, kombinere inn eller spille videre i dybden. Motsatt side kan bli fri dersom blokken forskyver seg.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Gjennom banens tredjedeler – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/progressing-through-the-thirds.php"
      },
      {
        "id": "v2_route_over",
        "title": "Spille over – mottak mellom ledd eller i bakrom",
        "text": "Skill løftet pasning over første pressledd til en mellomromsspiller fra lang pasning bak siste forsvarslinje. Første type krever kontrollert mottak og støtte; andre krever presisjon, løpstiming og vurdering av keeperrommet. En målrettet lang pasning mot en duell kan fungere hvis laget er organisert for stuss eller nedfall. Ikke forveksle klarering med kontrollert direkte oppspill.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Keeperens lange igangsetting – https://www.fifatrainingcentre.com/en/game/individual-qualities/goalkeeping/distribution-opportunities-from-a-long-goal-kick.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Tre alternative gjennombruddsruter",
        "note": "Gjennom sentrum, rundt via kanten eller over leddet. Pilene er alternative valg, ikke tre samtidige pasninger.",
        "players": [
          [
            16,
            50,
            "Ballfører",
            "a"
          ],
          [
            54,
            50,
            "Sentral",
            "a"
          ],
          [
            48,
            10,
            "Kant",
            "a"
          ],
          [
            82,
            71,
            "Dybde",
            "a"
          ],
          [
            38,
            29,
            "Press",
            "d"
          ],
          [
            38,
            67,
            "Press",
            "d"
          ],
          [
            70,
            48,
            "Skjerm",
            "d"
          ]
        ],
        "arrows": [
          [
            16,
            50,
            54,
            50
          ],
          [
            16,
            50,
            48,
            10
          ],
          [
            16,
            50,
            82,
            71
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Velg oppspillsrute",
        "note": "Velg blant faktiske muligheter. Hvis ingen er tilgjengelig, flytt presset eller behold ballen.",
        "start": "Les press og neste ledd",
        "decision": "Finnes en mottaker med kontroll og støtte?",
        "branches": [
          "Ja → velg gjennom, rundt eller over etter dekningen",
          "Nei → skap ny vinkel, før frem eller resirkuler"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Gjennombruddshandling",
        "url": "https://www.fifatrainingcentre.com/en/resources-tools/football-language/in-possession/penetrative-action/index.php"
      },
      {
        "title": "FIFA Training Centre – Gjennom banens tredjedeler",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/progressing-through-the-thirds.php"
      },
      {
        "title": "FIFA Training Centre – Keeperens lange igangsetting",
        "url": "https://www.fifatrainingcentre.com/en/game/individual-qualities/goalkeeping/distribution-opportunities-from-a-long-goal-kick.php"
      }
    ]
  },
  {
    "id": "v2_progression",
    "title": "Progresjon – fra brutt press til kontrollert fremdrift",
    "concept": "Et brutt pressledd gir et midlertidig handlingsrom. Laget må utnytte ubalansen uten å gi fra seg ballen før støttespillere er klare. Progresjon handler derfor om å koble første gjennombrudd til neste linje, enten ved føring, pasning, avlegg eller ny orientering.",
    "dilemma": "Høy fart kan utnytte en uorganisert motstander, men for tidlig pasning fremover kan isolere mottakeren. Å bremse kan være riktig dersom laget mangler tilgang til neste rom; det kan også gi motstanderen tid til å reorganisere.",
    "manager": "Fremtidig motorarbeid: skill passert ledd, beholdt kontroll og ny gjennombruddsmulighet. Føring og pasning skal konkurrere som alternative handlinger når relevant situasjonsgrunnlag finnes.",
    "practice": "Spill 6 mot 6 med to støttepillere og tre soner. Etter et linjebrudd kan laget angripe neste sone eller spille tilbake. Registrer om mottaket gir kontroll og om neste rom er tilgjengelig, ikke bare om ballen krysser en linje.",
    "principles": [
      "combination_game_beats_isolated_dribbling",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "rosenborg",
      "stabak",
      "bodo_glimt"
    ],
    "sourceDetails": [
      {
        "id": "v2_progress_carry",
        "title": "Føre frem for å binde neste forsvarer",
        "text": "Når en stopper eller midtbanespiller har åpent rom foran seg, kan han føre frem til en forsvarer må forlate sin oppgave. Da kan en pasning til den frigjorte spilleren bli bedre enn den opprinnelige pasningen. Føringen må avsluttes før forsvareren kan vinne ballen eller stenge den nye linjen. Spillere bak og rundt ballfører må tilby støtte og sikring.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Føring forbi motstanderledd – https://www.fifatrainingcentre.com/en/resources-tools/football-language/in-possession/distributing-the-ball/ball-progression/step-in/index.php"
      },
      {
        "id": "v2_progress_next",
        "title": "Passere ledd og gjøre neste handling mulig",
        "text": "En pasning bak første pressledd gir ikke nødvendigvis et gjennombrudd gjennom hele blokken. Mottakeren må lese om neste forsvarer støter, faller eller holder sin skjerm. Ved tid kan han vende; ved tett press kan et avlegg eller bred utvei bevare fordelen. Dybdeløperen bør tilpasse starten til mottakerens mulighet til å spille videre.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Bryte ledd – https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/breaking-lines.php"
      },
      {
        "id": "v2_progress_reset",
        "title": "Resirkulering – når fremdriften må avbrytes",
        "text": "Spill tilbake eller på tvers når neste rom er stengt, støtten mangler eller risikoen ved tap er for høy. Bruk ny vinkel og nye bevegelser til å forsøke gjennombrudd på nytt. Resirkulering er ikke passivitet dersom den endrer motstanderens struktur; men gjentatte pasninger uten ny tilgang er ikke i seg selv fremgang.",
        "source": "Faglig tillegg – redaksjonell syntese med FIFA Training Centre: Spille fremover mot press – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/4v4-plus-2-possession-game-playing-forward-as-a-priority.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Føring frigjør en mottaker",
        "note": "Ballfører truer fremover, midtbaneforsvarer støter, og en annen angriper kan bli fri.",
        "players": [
          [
            24,
            48,
            "Ballfører",
            "a"
          ],
          [
            58,
            28,
            "Mottaker",
            "a"
          ],
          [
            44,
            76,
            "Støtte",
            "a"
          ],
          [
            49,
            48,
            "Forsvarer",
            "d"
          ],
          [
            78,
            55,
            "Sikring",
            "d"
          ]
        ],
        "arrows": [
          [
            24,
            48,
            42,
            48
          ],
          [
            49,
            48,
            43,
            48
          ],
          [
            42,
            48,
            58,
            28
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Fortsett eller reorganiser",
        "note": "Et linjebrudd må kobles til kontroll og et neste valg.",
        "start": "Første ledd passert",
        "decision": "Finnes kontrollert fremdrift før neste ledd rekker å stenge?",
        "branches": [
          "Ja → før, vend eller spill til neste løp",
          "Nei → behold ballen og gjenskap støtte"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Føring forbi motstanderledd",
        "url": "https://www.fifatrainingcentre.com/en/resources-tools/football-language/in-possession/distributing-the-ball/ball-progression/step-in/index.php"
      },
      {
        "title": "FIFA Training Centre – Bryte ledd",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/breaking-lines.php"
      },
      {
        "title": "FIFA Training Centre – Spille fremover mot press",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/4v4-plus-2-possession-game-playing-forward-as-a-priority.php"
      }
    ]
  }
];
