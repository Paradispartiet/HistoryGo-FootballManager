// Fotballboka 2.0: redaksjonell fordypning i siste tredjedel.
export const FINAL_THIRD_V2_CHAPTERS = [
  {
    "id": "v2_low_block_attack",
    "title": "Bryte ned lav blokk – flytte, binde og penetrere",
    "concept": "En lav blokk beskytter først og fremst målet og de sentrale avslutningsrommene. Angrepslaget må skape et valg som forsvarerne ikke kan løse samtidig: dekke bredde eller sentrum, støte på mottaker eller beskytte dybde. Et høyt antall pasninger er ikke i seg selv et tegn på at blokken er under press.",
    "dilemma": "Å spille raskt i et trangt rom kan gi gjennombrudd, men også et farlig balltap. Bred sirkulasjon kan strekke blokken, men blir steril dersom ingen truer neste rom.",
    "manager": "Fremtidig motorkobling: skill blokkens faktiske dekning, tilgjengelig inngang, kontrollert mottak og sjanse. Ikke gi automatisk bonus for ballbesittelse eller antall angripere.",
    "practice": "Spill 8 mot 7 pluss keeper mot kompakt blokk. Forsvarerne får kontre mot to små mål. Observer om angrepet skaper et reelt valg for forsvareren, og hvordan sikringen fungerer ved tap.",
    "principles": [
      "combination_game_beats_isolated_dribbling",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "rosenborg",
      "bodo_glimt",
      "stabak"
    ],
    "sourceDetails": [
      {
        "id": "v2_low_block_width",
        "title": "Strekk blokken uten å miste sentral trussel",
        "text": "Hold bredde med spillere som faktisk kan motta, samtidig som en spiss eller indreløper truer rommet bak eller mellom stopperne. Dersom begge kantene møter lavt, kan blokken flytte frem uten frykt for dybdeløp. Bredde er nyttig når den gjør en forsvarer usikker på hvilken pasningslinje som skal stenges. Når blokken forskyver seg, undersøk sentral utvei og motsatt side på nytt.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Breaking down a low block – https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/boothroyd-breaking-down-a-low-block.php"
      },
      {
        "id": "v2_low_block_tempo",
        "title": "Rytmeskifte – fra sirkulasjon til akselerasjon",
        "text": "Flytt ballen mens motstanderen er kompakt, og øk tempoet når en forsvarer er på vei ut av posisjon. En pasning i mellomrom bør gjerne følges av neste handling før blokken rekker å lukke rommet. Det betyr ikke alltid ett touch: en kontrollert førsteberøring eller skjerming kan bevare fordelen når støtten ikke er klar. Motgrepet er samordnet støt og sikring.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Solutions in the final third – https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/nils-nielsen-solutions-in-the-final-third.php"
      },
      {
        "id": "v2_low_block_entry",
        "title": "Inngang i boksen gjennom sentral eller diagonal pasning",
        "text": "En spiss som møter, kan åpne en diagonal kanal bak en stopper. Hvis stopperen holder linjen, kan spissen i stedet motta og kombinere. Et underlappende løp kan true gapet mellom back og stopper, men krever at ballføreren kan se og nå løpet. Skill mottak foran boksen fra gjennombrudd inne i boksen, og unngå å tvinge en pasning inn i tett dekning.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Combination play in the final third – https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/combination-play-in-the-final-third.php"
      },
      {
        "id": "v2_low_block_shot",
        "title": "Skuddtrusselen som taktisk virkemiddel",
        "text": "En spiller med tid og relevant skuddferdighet kan true fra kanten av feltet. Når en forsvarer støter for å blokkere, kan en annen spiller bruke det frigjorte rommet. Skuddvalget avhenger av avstand, vinkel, blokkering, keeperposisjon og alternativer. Ikke anta at mange distanseskudd bryter ned blokken; et dårlig skudd kan avslutte et ellers lovende angrep.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Feinting and finishing – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/11finishing-exercise-feinting-and-finishing.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Bredde, mellomrom og bakrom samtidig",
        "note": "Kanten holder bredden, indreløperen tilbyr et diagonalt mottak, spissen binder stopperleddet.",
        "players": [
          [
            42,
            10,
            "Kant",
            "a"
          ],
          [
            50,
            35,
            "Indreløper",
            "a"
          ],
          [
            66,
            50,
            "Spiss",
            "a"
          ],
          [
            42,
            90,
            "Kant",
            "a"
          ],
          [
            25,
            48,
            "Ballfører",
            "a"
          ],
          [
            64,
            18,
            "Back",
            "d"
          ],
          [
            68,
            39,
            "Stopper",
            "d"
          ],
          [
            68,
            63,
            "Stopper",
            "d"
          ],
          [
            64,
            83,
            "Back",
            "d"
          ],
          [
            49,
            51,
            "Skjerm",
            "d"
          ]
        ],
        "arrows": [
          [
            25,
            48,
            42,
            10
          ],
          [
            42,
            10,
            50,
            35
          ],
          [
            50,
            35,
            81,
            37
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Når kan blokken penetreres?",
        "note": "En åpen inngang må kobles til mottak og neste handling.",
        "start": "Blokken er i bevegelse",
        "decision": "Er inngangen spillbar, med støtte og dybdetrussel?",
        "branches": [
          "Ja → akselerer gjennom rommet",
          "Nei → flytt blokken, endre vinkel eller behold ballen"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Breaking down a low block",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/boothroyd-breaking-down-a-low-block.php"
      },
      {
        "title": "FIFA Training Centre – Solutions in the final third",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/nils-nielsen-solutions-in-the-final-third.php"
      },
      {
        "title": "FIFA Training Centre – Combination play in the final third",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/combination-play-in-the-final-third.php"
      },
      {
        "title": "FIFA Training Centre – Feinting and finishing",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/11finishing-exercise-feinting-and-finishing.php"
      }
    ]
  },
  {
    "id": "v2_wide_penetration",
    "title": "Kantangrep – isolering, overlapp og underlapp",
    "concept": "Et kantangrep kan utnytte en individuell duell, et lokalt overtall eller rommet mellom back og stopper. Den brede spilleren må lese forsvarerens kroppsstilling, sikringen og hvor medspillerne er. Det samme løpet kan være mottaksalternativ eller avledning.",
    "dilemma": "En offensiv back kan skape overtall, men bringer en spiller bort fra restforsvaret. Et isolert én mot én-angrep kan gi plass til dribling, men blir mindre attraktivt hvis en ekstra forsvarer allerede er på vei.",
    "manager": "Fremtidig motorkobling: sammenlign isolert duell, overlappløp og underlappløp ut fra aktuell tilgang og forsvarerrespons; ikke tell alle som samtidige gevinster.",
    "practice": "Spill 3 mot 2 i en ytre korridor med tilgang til boksen. Forsvarerne velger å støtte backen eller dekke innvendig. Angriperne kan drible, kombinere eller vende spillet. Registrer inngang og kvalitet på neste pasning.",
    "principles": [
      "combination_game_beats_isolated_dribbling",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "viking",
      "stromsgodset",
      "stabak"
    ],
    "sourceDetails": [
      {
        "id": "v2_wing_isolation",
        "title": "Isolering av kant – skape en ønsket én mot én",
        "text": "Samle motspillere på motsatt side, eller bind nærmeste sikringsspiller med et innvendig løp før ballen kommer ut til kanten. Kantspilleren må ha plass til å utfordre, ikke bare motta ved sidelinjen. Hvis forsvareren får dobbel dekning, kan et avlegg eller en rask ny vending være bedre. En individuell fordel er betinget av rom, tempo og støtte.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Attacking in wide areas – https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/gygax-attacking-in-wide-areas.php"
      },
      {
        "id": "v2_wing_choice",
        "title": "Overlapp eller underlapp – velg etter forsvareren",
        "text": "Et løp utenfor ballføreren kan åpne innvendig rom når backen følger. Et løp innenfor kan utnytte gapet mot stopperen når backen går bredt. Hvis begge løpene okkuperer samme rom som ballfører, forsvinner fordelen. Vurder også om løpet skal få ballen eller bare binde en forsvarer; motstanderen kan overlevere ansvaret.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Attacking in wide areas – https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/gygax-attacking-in-wide-areas.php"
      },
      {
        "id": "v2_blindside_final",
        "title": "Blindside og diagonale løp mellom forsvarere",
        "text": "Start utenfor forsvarerens umiddelbare synsfelt og beveg deg idet han orienterer seg mot ballen. Et diagonalt løp kan krysse ansvarsgrensen mellom back og stopper. Pasningen må tilpasses løpets fart og offsidelinjen. Forsvaret kan svare med åpen kroppsstilling, kommunikasjon, dybde eller press på pasningsspilleren.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Movement to attack the space in behind – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/sessions/movement-to-attack-the-space-in-behind.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Isoler kant på motsatt side",
        "note": "Ballside binder flere forsvarere før en vending frigjør kanten.",
        "players": [
          [
            32,
            15,
            "Ballfører",
            "a"
          ],
          [
            44,
            25,
            "Støtte",
            "a"
          ],
          [
            40,
            52,
            "Vender",
            "a"
          ],
          [
            61,
            87,
            "Kant",
            "a"
          ],
          [
            63,
            62,
            "Spiss",
            "a"
          ],
          [
            49,
            15,
            "Back",
            "d"
          ],
          [
            56,
            34,
            "Skjerm",
            "d"
          ],
          [
            74,
            65,
            "Stopper",
            "d"
          ],
          [
            76,
            87,
            "Back",
            "d"
          ]
        ],
        "arrows": [
          [
            32,
            15,
            40,
            52
          ],
          [
            40,
            52,
            61,
            87
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "Overlapp og underlapp som alternativer",
        "note": "En bred ballfører kan velge løpet utvendig eller innvendig etter hvordan back og stopper dekker.",
        "players": [
          [
            55,
            15,
            "Kant",
            "a"
          ],
          [
            32,
            8,
            "Back",
            "a"
          ],
          [
            38,
            40,
            "Indreløper",
            "a"
          ],
          [
            68,
            21,
            "Back",
            "d"
          ],
          [
            72,
            47,
            "Stopper",
            "d"
          ]
        ],
        "arrows": [
          [
            32,
            8,
            83,
            8
          ],
          [
            38,
            40,
            82,
            34
          ],
          [
            55,
            15,
            82,
            34
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Attacking in wide areas",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/gygax-attacking-in-wide-areas.php"
      },
      {
        "title": "FIFA Training Centre – Movement to attack the space in behind",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/sessions/movement-to-attack-the-space-in-behind.php"
      }
    ]
  },
  {
    "id": "v2_delivery_and_box",
    "title": "Innlegg, cutbacks og samordnet boksokkupasjon",
    "concept": "Leveringen må passe til mottakernes bevegelser og forsvarernes plassering. Et tidlig innlegg kan angripe rom før blokken er satt; et lavt innlegg kan gå mellom keeper og forsvar; en cutback går tilbake fra en fremskutt posisjon mot et ledig avslutningsrom. Boksokkupasjon betyr å fordele komplementære løp, ikke bare å fylle boksen med flest mulig.",
    "dilemma": "Mange løp nær målet kan binde forsvarerne, men etterlate returrom og sikring tomme. En cutback er ikke automatisk bedre enn et innlegg: returområdet kan allerede være skjermet.",
    "manager": "Fremtidig motorkobling: skill tilgang til leveringsrom, leveringsbane, mottakerens løp, første kontakt og kontrollert avslutning. Første kontakt er ikke identisk med skudd eller mål.",
    "practice": "Tren angrep fra to forskjellige leveringshøyder med tre avslutningsspillere og én returspiller. Forsvarerne får endre boksorganisering. Vurder valg av levering og hvilken sone som faktisk er tilgjengelig.",
    "principles": [
      "combination_game_beats_isolated_dribbling",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "stromsgodset",
      "viking",
      "rosenborg"
    ],
    "sourceDetails": [
      {
        "id": "v2_early_cross",
        "title": "Tidlig innlegg før forsvarslinjen er satt",
        "text": "Et innlegg fra dypere posisjon kan angripe rommet bak forsvarerne mens de løper mot eget mål. Krever en leveringsvinkel uten effektiv blokkering og løpere som kan nå ballen før stopper eller keeper. Dersom mottakerne står stille og forsvarerne er rettvendt mot ballen, kan det være klokere å kombinere seg nærmere. Tidlig levering er en mulighet, ikke et krav.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Breaking down a low block – https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/boothroyd-breaking-down-a-low-block.php"
      },
      {
        "id": "v2_byline_cutback",
        "title": "Cutback – angrip rommet bak forsvarernes løpsretning",
        "text": "Når ballføreren kommer nær mållinjen, vil noen forsvarere beskytte målet og de fremste løpene. Et kontrollert tilbakespill kan finne en spiller som kommer senere inn i feltet. Den sene mottakeren må holde seg tilgjengelig utenfor første duell og lese skjermen ved straffemerket. Dersom returlinjen er stengt, kan ballfører velge lav ball foran mål, skjerming eller retur til støtte.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Scales of the game – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      },
      {
        "id": "v2_box_runs",
        "title": "Nærstolpe, bakstolpe og sent ankomne løpere",
        "text": "Fordel angrepet i ulike dybder og korridorer. En nærstolpeløper kan binde eller passere første forsvarer, en bakstolpeløper dekker motsatt sone, og en tredje kan komme inn sent sentralt. Løpene må koordineres med leveringen; for tidlig ankomst gjør spillere lettere å markere. En løper kan bevisst åpne rom for en annen uten selv å motta.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Attacking in wide areas – https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/gygax-attacking-in-wide-areas.php"
      },
      {
        "id": "v2_delivery_selection",
        "title": "Levering etter faktisk mottaker og forsvarsrom",
        "text": "Skill lav hard pasning, løftet ball, tidlig innlegg og tilbakespill. Velg etter mottakernes fart, styrker, forsvarerens blokkering og keeperens rekkevidde. En godt levert ball til en tom sone er ikke nødvendigvis en god taktisk handling. Forsvaret kan dekke nærstolpe og samtidig lokke frem en vanskelig levering mot en sterk stopper; angriperne må kunne avbryte og velge på nytt.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Breaking down a low block – https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/boothroyd-breaking-down-a-low-block.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Fire avslutningsoppgaver",
        "note": "Nærstolpe, bakstolpe, sentralt sent løp og returrom er ulike oppgaver; ikke fire obligatoriske løp.",
        "players": [
          [
            90,
            12,
            "Ballfører",
            "a"
          ],
          [
            67,
            24,
            "Nærløp",
            "a"
          ],
          [
            65,
            79,
            "Bakløp",
            "a"
          ],
          [
            53,
            49,
            "Sent løp",
            "a"
          ],
          [
            38,
            67,
            "Retur",
            "a"
          ],
          [
            82,
            30,
            "Stopper",
            "d"
          ],
          [
            83,
            64,
            "Stopper",
            "d"
          ],
          [
            72,
            51,
            "Skjerm",
            "d"
          ],
          [
            96,
            50,
            "Keeper",
            "d"
          ]
        ],
        "arrows": [
          [
            67,
            24,
            91,
            39
          ],
          [
            65,
            79,
            90,
            67
          ],
          [
            53,
            49,
            76,
            50
          ],
          [
            90,
            12,
            76,
            50
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "Cutback eller ball foran mål",
        "note": "Ballfører leser skjermen ved straffemerket og løpene nær målet før valg av levering.",
        "players": [
          [
            94,
            20,
            "Ballfører",
            "a"
          ],
          [
            80,
            44,
            "Nærløp",
            "a"
          ],
          [
            80,
            77,
            "Bakløp",
            "a"
          ],
          [
            62,
            53,
            "Sent løp",
            "a"
          ],
          [
            86,
            35,
            "Forsvar",
            "d"
          ],
          [
            86,
            65,
            "Forsvar",
            "d"
          ],
          [
            72,
            45,
            "Skjerm",
            "d"
          ]
        ],
        "arrows": [
          [
            94,
            20,
            80,
            44
          ],
          [
            94,
            20,
            62,
            53
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Breaking down a low block",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/boothroyd-breaking-down-a-low-block.php"
      },
      {
        "title": "FIFA Training Centre – Attacking in wide areas",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/gygax-attacking-in-wide-areas.php"
      },
      {
        "title": "FIFA Training Centre – Scales of the game",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      }
    ]
  },
  {
    "id": "v2_second_waves",
    "title": "Avslutningsvalg, returer og nye angrepsbølger",
    "concept": "Angrepet er ikke nødvendigvis slutt når et skudd blokkeres eller et innlegg klareres. Laget kan vinne nedfallet, skape en ny leveringsvinkel eller bygge på nytt. Spillere som er klare til avslutning, retur og kontringssikring må ha ulike arbeidsoppgaver.",
    "dilemma": "Å skyte igjen umiddelbart kan utnytte at forsvarerne er feilvendte, men hvis skuddlinjen er stengt, kan en ny pasning skape en bedre sjanse. Å jage alle returer kan eksponere bakrommet.",
    "manager": "Fremtidig motorkobling: skille blokk, keeperretur, klarering, kontrollert andreball og tap. En ny sjanse krever en faktisk ny ballhandling, ikke dobbel xG fra samme hendelse.",
    "practice": "Spill 7 mot 6 med keeper. Angrepet fortsetter etter blokkering og klarering så lenge ballen er i spill. Forsvarerne kan kontre. Evaluer avslutningsvalg, nedfallskontroll og balanse.",
    "principles": [
      "combination_game_beats_isolated_dribbling",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "lillestrom",
      "bodo_glimt",
      "stromsgodset"
    ],
    "sourceDetails": [
      {
        "id": "v2_finishing_decision",
        "title": "Avslutning eller ekstra pasning",
        "text": "Vurder mål- og skuddvinkel, press, ballens kvalitet og keeperens plassering. En rask avslutning kan være riktig før blokken rekker å justere; en ekstra pasning kan åpne målrommet dersom en medspiller faktisk er fri. Ved tett press kan førsteberøring bort fra blokkerende forsvarer være nødvendig. Skill en god beslutning fra et heldig eller uheldig utfall.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Feinting and finishing – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/11finishing-exercise-feinting-and-finishing.php"
      },
      {
        "id": "v2_second_wave_control",
        "title": "Returrom og andreball – angrepet etter første forsøk",
        "text": "En spiller utenfor den første avslutningssonen kan være klar til å kontrollere klarering, blokkering eller retur. Ved kontrollert nedfall vurderes skudd, pasning inn igjen eller ny sirkulasjon. Ikke alle returer kan vinnes: ballbanen, motstanderens nærhet og orientering avgjør. Bakre spillere må fortsatt kunne hindre første kontringspasning.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Combination play in the final third – https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/combination-play-in-the-final-third.php"
      },
      {
        "id": "v2_repeat_attack",
        "title": "Gjentatt angrepsbølge eller reorganisering",
        "text": "Et forsvar som har klarert kan være i ferd med å flytte ut, og en ny pasning kan utnytte overgangsrommet. Men hvis eget lag er strukket eller mottakerne står i offside, kan kontrollert reorganisering være bedre. Flytt ballen til en ny vinkel og gjenopprett bredde, støtte og sikring før neste forsøk. Gjentakelse har verdi når situasjonen faktisk endres.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Solutions in the final third – https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/nils-nielsen-solutions-in-the-final-third.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Returspiller og separat sikring",
        "note": "Returspilleren er nær neste ball; dypere sikring beskytter mot kontring. De er ikke samme oppgave.",
        "players": [
          [
            87,
            17,
            "Kant",
            "a"
          ],
          [
            80,
            41,
            "Spiss",
            "a"
          ],
          [
            79,
            71,
            "Løper",
            "a"
          ],
          [
            57,
            52,
            "Retur",
            "a"
          ],
          [
            34,
            34,
            "Sikring",
            "a"
          ],
          [
            34,
            72,
            "Sikring",
            "a"
          ],
          [
            86,
            40,
            "Stopper",
            "d"
          ],
          [
            86,
            67,
            "Stopper",
            "d"
          ],
          [
            51,
            77,
            "Kontring",
            "d"
          ]
        ],
        "arrows": [
          [
            86,
            40,
            57,
            52
          ],
          [
            57,
            52,
            79,
            71
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Etter klareringen",
        "note": "Neste handling avhenger av kontroll og lagets balanse.",
        "start": "Første angrep avverget",
        "decision": "Har laget kontrollert nedfall og tilstrekkelig sikring?",
        "branches": [
          "Ja → velg ny avslutning, pasning eller levering",
          "Nei → forsink motangrep eller reorganiser"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Feinting and finishing",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/11finishing-exercise-feinting-and-finishing.php"
      },
      {
        "title": "FIFA Training Centre – Combination play in the final third",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/combination-play-in-the-final-third.php"
      },
      {
        "title": "FIFA Training Centre – Solutions in the final third",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/in-possession/nils-nielsen-solutions-in-the-final-third.php"
      }
    ]
  }
];
