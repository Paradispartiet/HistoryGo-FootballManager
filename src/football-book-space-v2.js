// Fotballboka 2.0: original redaksjonell fordypning, ingen nye motorregler.
export const SPACE_V2_CHAPTERS = [
  {
    "id": "v2_space_geometry",
    "title": "Romforståelse – korridorer, ledd og tilgjengelige rom",
    "concept": "Rom er ikke bare et tomt område på banen. Et rom har taktisk verdi når en spiller kan nå det, motta eller føre ballen der og få tid til en hensiktsmessig neste handling. Banens faste geometri er et kart; motstanderens bevegelige ledd og pasningsmuligheter bestemmer hvilke rom som faktisk finnes.",
    "dilemma": "Å okkupere alle korridorer kan strekke blokken, men også spre laget så mye at støtten rundt ballen forsvinner. Å samle spillere gir kortere forbindelser, men kan gjøre det lettere å stenge flere samtidig.",
    "manager": "Fremtidig motorkobling: skill fast banekorridor fra relativt rom, tilgjengelig pasningsbane og mottakerens orientering. Ikke gi automatisk bonus for en koordinat eller antatt romkontroll.",
    "practice": "Spill 6 mot 6 med to nøytrale. Marker fem lengdekorridorer som observasjonshjelp, ikke som obligatoriske plasser. Stans ved et linjebrudd og spør hvilke neste handlinger som var tilgjengelige. Gjenta uten markering og se om spillerne finner de samme rommene.",
    "principles": [
      "combination_game_beats_isolated_dribbling",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "rosenborg",
      "bodo_glimt",
      "tromso"
    ],
    "sourceDetails": [
      {
        "id": "v2_five_lanes",
        "title": "Fem lengdekorridorer og relativ bredde",
        "text": "Del banen pedagogisk i to ytre korridorer, to halvrom og sentrum. Halvrommet kan gi diagonale forbindelser til både kant og sentrum, men er ikke alltid mindre bevoktet. En bred spiller kan binde en back, mens en annen spiller tilbyr en indre vinkel. Bredde må avpasses etter pasningslengde, press og evnen til å sikre et eventuelt balltap. Korridorene er analytiske hjelpemidler, ikke en plikt til å fylle fem steder samtidig.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Spillets skalaer – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      },
      {
        "id": "v2_relative_spaces",
        "title": "Framrom, mellomrom, bakrom og siderom",
        "text": "Framrom ligger foran det aktuelle motstanderleddet; mellomrom oppstår mellom ledd; bakrom ligger bak den siste relevante linjen. Siderom kan åpnes når blokken forskyves inn mot ballen. Begrepene er relative til motstanderens aktuelle organisering, ikke faste banetredjedeler. Et mottak bak første pressledd er ikke automatisk bakrom bak forsvarslinjen. Undersøk hvilken linje som faktisk er passert og om neste ledd kan støte.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Progresjon gjennom ledd – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/progressing-through-the-thirds.php"
      },
      {
        "id": "v2_accessible_space",
        "title": "Fra ledig areal til spillbart rom",
        "text": "En spiller kan stå alene og likevel være utilgjengelig fordi pasningsbanen er stengt, ballføreren er under press eller pasningen ankommer for sent. Vurder ballførerens vinkel, pasningens reisetid, mottakerens bevegelse og forsvarerens mulighet til å gripe inn. Et spillbart rom har en gjennomførbar vei inn og helst en utvei videre. Hvis rommet bare kan nås med en risikabel pasning, sammenlign med en sikrere støttehandling.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Bevegelser for å motta – https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/movement-to-receive.php"
      },
      {
        "id": "v2_space_layers",
        "title": "Rom på ball-, ledd- og lagnivå",
        "text": "Analyser først den lokale duellen rundt ballen, deretter neste ledd og til slutt resten av laget. En indreløper kan bli fri fordi spissen holder stopperlinjen dyp, selv om spissen aldri får ballen. Når laget flytter spillere for å åpne mellomrom, må andre opprettholde pasningsstøtte og dekke rom ved tap. Det lokale bildet kan derfor ikke vurderes uten lagets øvrige struktur.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Spillets skalaer – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Fem korridorer og tre ulike dybder",
        "note": "Fem blå spillere viser bredde og halvrom; den sentrale mottakeren kan være fri mellom de lyse leddene. Skissen er ikke en fast formasjon.",
        "players": [
          [
            33,
            8,
            "Kant",
            "a"
          ],
          [
            42,
            28,
            "Halvrom",
            "a"
          ],
          [
            54,
            50,
            "Mellomrom",
            "a"
          ],
          [
            41,
            73,
            "Halvrom",
            "a"
          ],
          [
            33,
            92,
            "Kant",
            "a"
          ],
          [
            18,
            50,
            "Ballfører",
            "a"
          ],
          [
            43,
            42,
            "Press",
            "d"
          ],
          [
            43,
            61,
            "Press",
            "d"
          ],
          [
            72,
            25,
            "Stopp",
            "d"
          ],
          [
            72,
            48,
            "Stopp",
            "d"
          ],
          [
            72,
            75,
            "Stopp",
            "d"
          ]
        ],
        "arrows": [
          [
            18,
            50,
            54,
            50
          ],
          [
            54,
            50,
            81,
            68
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Er rommet brukbart?",
        "note": "Et ledig område er bare første observasjon; valget avhenger av tilgang og neste handling.",
        "start": "Oppdag et ledig rom",
        "decision": "Kan ballen og mottakeren nå rommet før forsvareren?",
        "branches": [
          "Ja → vurder vending, føring eller neste pasning",
          "Nei → endre vinkel, trekk press eller behold ballen"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Spillets skalaer",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      },
      {
        "title": "FIFA Training Centre – Progresjon gjennom ledd",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/progressing-through-the-thirds.php"
      },
      {
        "title": "FIFA Training Centre – Bevegelser for å motta",
        "url": "https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/movement-to-receive.php"
      }
    ]
  },
  {
    "id": "v2_superiority",
    "title": "Overtall – fire måter å skape en fordel",
    "concept": "Overtall handler om å skape et handlingsproblem for motstanderen. Fire nyttige analyseperspektiver er numerisk, posisjonelt, kvalitativt og dynamisk overtall. De kan opptre samtidig, men må ikke forveksles med fire faste statistiske bonuser.",
    "dilemma": "Et 3 mot 2 bak ballen kan være bortkastet hvis ingen er spillbar foran presset. Et 1 mot 1 kan være ønskelig dersom angriperen har en relevant fordel, men det krever også en plan for balltap.",
    "manager": "Fremtidig motorkobling: vurder lokale aktører, faktisk tilgang og motgrep separat. Kvalitativ fordel må bygge på relevante dokumenterte ferdigheter, ikke navn eller en generell rating. Ingen automatisk xG-bonus for hvert overtall.",
    "practice": "Tren 3 mot 2 mot mål. La forsvarerne velge om de støter eller faller. Observer når ballfører binder én, om støttespilleren holder avstand, og hvilken handling som faktisk åpner neste rom. Veksle med 2 mot 2 der én angriper kommer i fart.",
    "principles": [
      "combination_game_beats_isolated_dribbling",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "molde",
      "bodo_glimt",
      "stabak"
    ],
    "sourceDetails": [
      {
        "id": "v2_numerical_superiority",
        "title": "Numerisk overtall – flere tilgjengelige aktører",
        "text": "Tell spillere som kan delta i den aktuelle situasjonen, ikke alle som tilfeldigvis står i sonen. I 2 mot 1 kan ballføreren trekke forsvareren mot seg og spille til støtten, eller føre videre når forsvareren beskytter pasningen. Den frie spilleren må holde en vinkel som forsvareren ikke kan dekke samtidig. Overtall blir først en fordel når ballfører tvinger frem et valg.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: 3 mot 2 – utnytt overtall – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/3v2-attack-vs-defence-exploiting-the-overload.php"
      },
      {
        "id": "v2_positional_superiority",
        "title": "Posisjonelt overtall – frihet uten flere spillere",
        "text": "En mottaker bak pressleddet kan være spillbar selv i en situasjon med like mange spillere. Forsvareren må velge om han forlater sin linje for å støte eller lar mottakeren vende. Støtte i forskjellig høyde og korridor gjør det vanskeligere å stenge to alternativer med samme forsvarer. Motgrepet er å skjule pasningsbanen eller overlevere ansvaret til neste ledd.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Sentrale midtbanespillere i kampfasene – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/position-specific-training/game-phases-developing-central-midfielders.php"
      },
      {
        "id": "v2_qualitative_superiority",
        "title": "Kvalitativt overtall – en relevant individuell fordel",
        "text": "Et lag kan isolere en driblesterk kant mot en back eller sette en sterk mottaker opp i en bestemt duell. Fordelen er situasjonsavhengig: en rask angriper trenger ikke ha samme fordel feilvendt uten rom. Hjelp fra en ekstra forsvarer kan oppheve duellen og samtidig frigjøre en medspiller. Analyser dermed både individuell kapasitet og støtte rundt duellen.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: 3 mot 2 – utnytt overtall – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/3v2-attack-vs-defence-exploiting-the-overload.php"
      },
      {
        "id": "v2_dynamic_superiority",
        "title": "Dynamisk overtall – komme i fart mot et ledd i bevegelse",
        "text": "En spiller som mottar fremovervendt i fart kan ha et tidsmessig forsprang mot en forsvarer som må snu. Et sent løp kan være farligere enn å vente i det samme rommet. Fordelen forsvinner dersom pasningen kommer for tidlig, sent eller i feil retning. Forsvaret kan redusere den ved å falle tidligere eller presse pasningsspilleren.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Bevegelser for å motta – https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/movement-to-receive.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "To mot én: forsvarerens valg",
        "note": "Ballføreren utfordrer forsvareren; støtte holder en annen korridor. Ingen av pilene er obligatorisk.",
        "players": [
          [
            35,
            35,
            "Ballfører",
            "a"
          ],
          [
            49,
            77,
            "Støtte",
            "a"
          ],
          [
            61,
            48,
            "Forsvarer",
            "d"
          ]
        ],
        "arrows": [
          [
            35,
            35,
            55,
            35
          ],
          [
            35,
            35,
            49,
            77
          ],
          [
            49,
            77,
            87,
            70
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "Posisjonell fordel uten numerisk overtall",
        "note": "En mottaker mellom leddene kan vende dersom neste ledd ikke støter; bred støtte gir alternativ.",
        "players": [
          [
            16,
            47,
            "Ballfører",
            "a"
          ],
          [
            46,
            53,
            "Mottaker",
            "a"
          ],
          [
            35,
            87,
            "Bredde",
            "a"
          ],
          [
            28,
            42,
            "Press",
            "d"
          ],
          [
            65,
            47,
            "Stopper",
            "d"
          ],
          [
            65,
            80,
            "Back",
            "d"
          ]
        ],
        "arrows": [
          [
            16,
            47,
            46,
            53
          ],
          [
            46,
            53,
            83,
            54
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – 3 mot 2 – utnytt overtall",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/3v2-attack-vs-defence-exploiting-the-overload.php"
      },
      {
        "title": "FIFA Training Centre – Sentrale midtbanespillere i kampfasene",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/position-specific-training/game-phases-developing-central-midfielders.php"
      },
      {
        "title": "FIFA Training Centre – Bevegelser for å motta",
        "url": "https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/movement-to-receive.php"
      }
    ]
  },
  {
    "id": "v2_passing_access",
    "title": "Pasningsskygge, orientering og handlingsrom",
    "concept": "Spillbarhet er en relasjon mellom ballfører, mottaker, press og neste rom. En pasningsskygge er et område bak en forsvarer sett fra ballførerens aktuelle posisjon. Når ballen eller forsvareren flyttes, endres skyggen. Orientering før mottak gjør spilleren bedre i stand til å velge mellom å vende, legge av og beskytte ballen.",
    "dilemma": "En rettvendt mottaker er verdifull, men en feilvendt spiller med sikker støtte kan være et bedre alternativ enn et tvunget gjennomspill. Forsvaret kan la en pasning se åpen ut for å presse mottakeren.",
    "manager": "Fremtidig motorkobling: skille pasningstilgang, mottaksvalg og videre handling. Registrer eksplisitt om dekning og orientering er kjent; ikke utled skanning eller kroppsvinkel fra en generell ferdighet.",
    "practice": "Spill 4 mot 4 med tre nøytrale. Oppgaven er å spille forbi et ledd og beholde kontroll. Gi forsvarerne frihet til å skjerme eller støte. Observer endringer i støttevinkler og om mottakeren kan spille videre.",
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
        "id": "v2_cover_shadow",
        "title": "Pasningsskyggen – flytt ball eller mottaker",
        "text": "En forsvarer kan stenge en pasningslinje uten å stå tett på mottakeren. Mottakeren kan tre ut av skyggen diagonalt eller vente på at ballfører flytter seg. En støttepasning kan endre innfallsvinkelen slik at en tidligere skjult mottaker blir spillbar. Forsvareren kan svare ved å forskyve seg med ballen og la neste spiller kontrollere den nye vinkelen.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Tredjemannskombinasjoner – https://www.fifatrainingcentre.com/en/game/game-analysis/in-possession/third-player-combinations.php"
      },
      {
        "id": "v2_body_orientation",
        "title": "Orientering før mottak og neste handling",
        "text": "Spilleren undersøker press fra ryggen, støtte og rom fremover før pasningen kommer. En åpnere kroppsstilling kan legge til rette for å vende når rommet tillater det. Ved tett press kan førsteberøring bort fra forsvareren eller avlegg være sikrere. Vurder om mottaket faktisk skaper en bedre handlingsmulighet fremfor å telle vendinger i seg selv.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Kombiner for å skape progresjon – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/possession-game-combine-to-progress-play.php"
      },
      {
        "id": "v2_receiving_timing",
        "title": "Timing – møt sent eller vent i riktig rom",
        "text": "Et løp mot ballen kan frigjøre rom bak spilleren, men kan også føre forsvareren direkte inn i pasningsbanen. En mottaker som starter etter at forsvareren har orientert seg mot ballen kan få et bedre øyeblikk. Forsvaret kan overlevere eller falle av. Ballføreren må avpasse pasningsøyeblikket til både mottakerens fart og motstanderens mulighet til å gripe inn.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Bevegelser for å motta – https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/movement-to-receive.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Ny pasningsvinkel uten tvunget gjennomspill",
        "note": "Direkte linje er skjermet; en støttepasning endrer vinkelen til mottakeren.",
        "players": [
          [
            15,
            48,
            "Ballfører",
            "a"
          ],
          [
            33,
            83,
            "Støtte",
            "a"
          ],
          [
            64,
            48,
            "Mottaker",
            "a"
          ],
          [
            39,
            48,
            "Skjerm",
            "d"
          ],
          [
            76,
            74,
            "Sikring",
            "d"
          ]
        ],
        "arrows": [
          [
            15,
            48,
            33,
            83
          ],
          [
            33,
            83,
            64,
            48
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Mottakerens valg",
        "note": "Fremoverrettet handling er ønskelig når den er mulig, ikke uansett press.",
        "start": "Pasning på vei",
        "decision": "Er neste rom åpent og presset håndterbart?",
        "branches": [
          "Ja → vend eller før frem",
          "Nei → skjerm, legg av eller spill tilbake"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Tredjemannskombinasjoner",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/in-possession/third-player-combinations.php"
      },
      {
        "title": "FIFA Training Centre – Kombiner for å skape progresjon",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/build-and-progress/possession-game-combine-to-progress-play.php"
      },
      {
        "title": "FIFA Training Centre – Bevegelser for å motta",
        "url": "https://www.fifatrainingcentre.com/en/game/performance-analysis/football-language-analysis/movement-to-receive.php"
      }
    ]
  },
  {
    "id": "v2_coordinated_space",
    "title": "Skape, frigjøre og angripe rom sammen",
    "concept": "En spiller kan skape rom for en annen ved å binde, trekke eller passere en forsvarer. Angrepet må samordne den som skaper rommet, den som bruker det, og spillerne som bevarer støtte og sikring. Et mønster er et koordinert handlingsforslag som må kunne avbrytes når motstanderen svarer.",
    "dilemma": "Å lokke press på én side kan frigjøre motsatt korridor, men uten en åpen pasningsvei og mottakerstøtte blir vendingen risikabel. Hvis motstanderen ikke forskyver seg, kan det være bedre å angripe der ballen er.",
    "manager": "Fremtidig motorkobling: modeller romskaper, mottaker og motstanderrespons som ulike oppgaver i én eksisterende fase. En fjerde spiller kan være neste mottaker eller sikring; ikke opprett en ny bonus for hvert løp.",
    "practice": "Spill 7 mot 7 med mål. Be laget søke fremdrift gjennom et avlegg eller lokke press før vending. Forsvaret velger selv å følge eller overlevere løpere. Observer om laget oppdager et alternativ når det planlagte rommet blir stengt.",
    "principles": [
      "combination_game_beats_isolated_dribbling",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "rosenborg",
      "viking",
      "bodo_glimt"
    ],
    "sourceDetails": [
      {
        "id": "v2_pin_and_release",
        "title": "Binde, trekke og frigjøre",
        "text": "En angriper kan holde en stopper dypt ved å true bakrommet, mens en medspiller blir spillbar mellom leddene. Et møtende løp kan også trekke en forsvarer ut og åpne rom bak. Dersom forsvareren blir stående, kan den møtende spilleren selv bli fri. Bevegelsens funksjon avhenger derfor av motstanderens reaksjon, ikke bare løpets retning.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Spillets skalaer – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      },
      {
        "id": "v2_fourth_player",
        "title": "Tredjemann og fjerdemann – neste forbindelse",
        "text": "En tredjemannskombinasjon når en spiller som ikke var direkte spillbar fra den første ballføreren. En fjerde spiller kan deretter true dybden eller gi en ny støttevinkel, eksempelvis stopper til spiss, avlegg til indreløper, gjennomspill til kant. Fjerdemann brukes her som pedagogisk betegnelse på neste forbindelse, ikke et universelt standardisert mønster. Hvert ledd må vurdere om den planlagte utveien fortsatt er åpen.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Tredjemannskombinasjoner – https://www.fifatrainingcentre.com/en/game/game-analysis/in-possession/third-player-combinations.php"
      },
      {
        "id": "v2_attract_switch",
        "title": "Lokke, forskyve og vende spillet",
        "text": "Korte forbindelser på ballside kan trekke motstanderen sammen og åpne motsatt side. Vendingen bør komme når den nye mottakeren har tid eller en støttespiller kan skape lokal fordel. Pasningsspilleren må ha vinkel og tid; hvis forsvareren rekker å forskyve seg før mottaket, kan effekten forsvinne. Bevar sikring bak ballen og velg ny angrepsretning hvis vendingen er stengt.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Spillvending – https://www.fifatrainingcentre.com/en/game/game-analysis/in-possession/switch-of-play.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Møte og strekke med fire forbindelser",
        "note": "Stoppere og pressspillere reagerer ulikt. A spiller B, B legger av til C og C finner D dersom rommet bak åpnes.",
        "players": [
          [
            16,
            48,
            "A",
            "a"
          ],
          [
            48,
            40,
            "B",
            "a"
          ],
          [
            34,
            64,
            "C",
            "a"
          ],
          [
            66,
            80,
            "D",
            "a"
          ],
          [
            36,
            42,
            "Press",
            "d"
          ],
          [
            61,
            40,
            "Stopper",
            "d"
          ],
          [
            73,
            64,
            "Stopper",
            "d"
          ]
        ],
        "arrows": [
          [
            16,
            48,
            48,
            40
          ],
          [
            48,
            40,
            34,
            64
          ],
          [
            34,
            64,
            85,
            80
          ],
          [
            66,
            80,
            85,
            80
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "Trekk mot ballside, angrip motsatt",
        "note": "Korte pasningsalternativer binder forsvarere på én side; den brede mottakeren trenger støtte etter vendingen.",
        "players": [
          [
            24,
            17,
            "Ballfører",
            "a"
          ],
          [
            39,
            22,
            "Støtte",
            "a"
          ],
          [
            42,
            9,
            "Kant",
            "a"
          ],
          [
            34,
            55,
            "Vender",
            "a"
          ],
          [
            58,
            88,
            "Mottaker",
            "a"
          ],
          [
            40,
            76,
            "Støtte",
            "a"
          ],
          [
            43,
            35,
            "Press",
            "d"
          ],
          [
            55,
            17,
            "Back",
            "d"
          ],
          [
            58,
            42,
            "Midtbane",
            "d"
          ]
        ],
        "arrows": [
          [
            24,
            17,
            34,
            55
          ],
          [
            34,
            55,
            58,
            88
          ],
          [
            40,
            76,
            68,
            78
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Spillets skalaer",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/training-framework/scales-of-the-game.php"
      },
      {
        "title": "FIFA Training Centre – Tredjemannskombinasjoner",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/in-possession/third-player-combinations.php"
      },
      {
        "title": "FIFA Training Centre – Spillvending",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/in-possession/switch-of-play.php"
      }
    ]
  }
];
