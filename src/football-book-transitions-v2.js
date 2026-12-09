// Fotballboka 2.0: overgangsspill og restforsvar; redaksjonelt fagstoff.
export const TRANSITIONS_V2_CHAPTERS = [
  {
    "id": "v2_transition_first_action",
    "title": "Offensiv overgang – første handling og gjennombruddsvindu",
    "concept": "Ballvinningen endrer spillernes oppgaver, men ikke automatisk deres posisjoner. Laget må lese om motstanderen er i ubalanse, om den nye ballføreren har kontroll og om det finnes en realistisk vei til mål. Overgangen kan bli et hurtig gjennombrudd eller en kontrollert etablering av eget angrep.",
    "dilemma": "En tidlig pasning kan utnytte et kortvarig rom, men også gi bort ballen når mottakeren står feilvendt eller isolert. Å beholde ballen kan være riktig selv om det finnes plass fremover, dersom støtten eller pasningsvinkelen mangler.",
    "manager": "Fremtidig motorarbeid: skill kontrollert ballvinning, løst nedfall og første handling. Les kjent motstanderdekning, tilgjengelige medspillere og press; sammenlign gjennombrudd og kontroll i samme situasjon, uten ny automatisk xG-bonus.",
    "practice": "Spill 5 mot 5 med to mål. Ved ballvinning kan laget angripe direkte eller beholde ballen. Stans ved første beslutning og vurder hva spilleren så, om pasningen var mulig og om neste mottaker hadde støtte.",
    "principles": [
      "defending_uses_first_second_third_defender",
      "defensive_block_must_choose_risk_level",
      "attacking_patterns_need_timing",
      "combination_game_beats_isolated_dribbling"
    ],
    "clubs": [
      "tromso",
      "molde",
      "rosenborg"
    ],
    "sourceDetails": [
      {
        "id": "v2_regain_control",
        "title": "Ballvinning – kontroll før akselerasjon",
        "text": "Skill mellom en kontrollert avskjæring, en takling som etterlater ballen løs, og en keeperredning som gir sikker kontroll. Første spiller kan føre eller spille frem hvis han har oversikt og rom, men en berøring bort fra press eller støttepasning kan være nødvendig. Medspillere må raskt bytte fra forsvarsoppgaver til spillbarhet uten å anta at ballen allerede er vunnet.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Recognising opportunities for attacking transitions – https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/recognising-opportunities-for-attacking-transitions.php"
      },
      {
        "id": "v2_first_touch_transition",
        "title": "Førsteberøring – framover når rommet finnes",
        "text": "En fremoverrettet førsteberøring kan gi fart inn i et åpent rom før forsvareren rekker å snu. Dersom presset kommer fra siden eller ryggen, kan berøring mot en trygg støttevinkel være mer effektiv. Vurder hvilken neste handling berøringen åpner, ikke bare om den går i retning mål. Løpere må tilpasse seg ballførerens faktiske kontroll.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Counter-attacking – https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/counter-attacking.php"
      },
      {
        "id": "v2_transition_window",
        "title": "Gjennombruddsvindu – rom, tid og motstanderens balanse",
        "text": "Et gjennombruddsvindu oppstår når motstanderens posisjoner eller bevegelsesretninger gjør en farlig pasning eller føring mulig før dekningen gjenopprettes. Vurder både nærmeste forsvarer, neste ledd og keeperrom. En tidlig pasning er særlig nyttig når mottakeren kan gå videre i fart; hvis mottakeren må stoppe og kjempe alene, kan vinduet allerede være lukket.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Opening space on the counter-attack – https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/opening-space-on-the-counter-attack.php"
      },
      {
        "id": "v2_transition_abort",
        "title": "Avbryte kontringen – fra overgang til etablert angrep",
        "text": "Hvis forsvarerne rekker å falle, pasningsbanen stenges eller angriperne mister støtte, kan laget holde ballen og skape ny bredde og dybde. Ballfører bør ha en trygg utvei før han binder seg til et trangt gjennombrudd. Å avbryte er et aktivt risikovalg, ikke en mislykket kontring i seg selv. Laget må samtidig gjenopprette restforsvaret.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Recognising opportunities for attacking transitions – https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/recognising-opportunities-for-attacking-transitions.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Ballvinning med to utveier",
        "note": "Fremoverrettet førsteberøring kan gi tilgang til en løper; støttepasning er alternativ når banen stenges.",
        "players": [
          [
            36,
            48,
            "Ballvinner",
            "a"
          ],
          [
            23,
            76,
            "Støtte",
            "a"
          ],
          [
            64,
            27,
            "Løper",
            "a"
          ],
          [
            51,
            48,
            "Press",
            "d"
          ],
          [
            72,
            56,
            "Stopper",
            "d"
          ]
        ],
        "arrows": [
          [
            36,
            48,
            64,
            27
          ],
          [
            36,
            48,
            23,
            76
          ],
          [
            64,
            27,
            87,
            20
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Første valg etter ballvinning",
        "note": "Kontroll og gjennombruddsvindu må vurderes før tempoet økes.",
        "start": "Ballvinning",
        "decision": "Finnes kontroll, fremoverrom og tilgjengelig støtte?",
        "branches": [
          "Ja → utnytt vinduet med pasning eller føring",
          "Nei → sikre ballen, skap ny vinkel og organiser laget"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Counter-attacking",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/counter-attacking.php"
      },
      {
        "title": "FIFA Training Centre – Recognising opportunities for attacking transitions",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/recognising-opportunities-for-attacking-transitions.php"
      },
      {
        "title": "FIFA Training Centre – Opening space on the counter-attack",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/opening-space-on-the-counter-attack.php"
      }
    ]
  },
  {
    "id": "v2_counter_attack_patterns",
    "title": "Kontringens geometri – 3 mot 3, 4 mot 2 og løp i bølger",
    "concept": "En kontring skal omsette en midlertidig fordel i en farlig handling. Ballfører kan binde en forsvarer, mens andre gir bredde, dybde eller en sen støtte. Tallforholdet er bare et utgangspunkt: en forsvarer som rekker å komme tilbake kan endre et 4 mot 2 til en mer balansert situasjon.",
    "dilemma": "Spillere som løper i samme korridor gir færre alternativer. For stor spredning kan derimot isolere ballføreren og gjøre pasningene langsomme eller risikable. Avstander må tilpasses ballhastighet og motspillerens rekkevidde.",
    "manager": "Fremtidig motorarbeid: modeller lokale tilgjengelige spillere, løpsretning, forsvarerens valg og innhenting som alternative handlingsforløp. Ikke bruk et fast sjansetillegg for tallforhold alene.",
    "practice": "Tren bølger med 3 mot 3 og 4 mot 2, med én forsvarer som kan hente inn fra bakre posisjon. La angriperne velge mellom føring, tidlig pasning og sen støtte. Evaluer om ballfører faktisk binder en forsvarer.",
    "principles": [
      "defending_uses_first_second_third_defender",
      "defensive_block_must_choose_risk_level",
      "attacking_patterns_need_timing",
      "combination_game_beats_isolated_dribbling"
    ],
    "clubs": [
      "rosenborg",
      "lillestrom",
      "molde"
    ],
    "sourceDetails": [
      {
        "id": "v2_counter_3v3",
        "title": "Tre mot tre – skape et midlertidig lokalt overtall",
        "text": "I et tallmessig balansert angrep kan ballfører trekke én forsvarer ut, mens en løper truer rommet bak ham og en annen tilbyr en diagonal støtte. Dersom forsvarerne holder en samlet linje, kan et avlegg eller et temposkifte endre hvem som er fri. Målet er å skape et lokalt handlingsproblem, ikke å slå en bestemt pasning i hvert 3 mot 3-angrep.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Opening space on the counter-attack – https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/opening-space-on-the-counter-attack.php"
      },
      {
        "id": "v2_counter_4v2",
        "title": "Fire mot to – fordel i flere korridorer",
        "text": "Når fire angripere møter to forsvarere, bør de true ulike rom slik at forsvarerne ikke kan dekke alle samtidig. Ballfører kan føre til en forsvarer må velge, og spille til en medspiller før sikringen rekker å flytte. En ekstra spiller kan tilby sikker støtte i stedet for å løpe inn i samme avslutningssone. Ta hensyn til forsvarere som er på vei tilbake.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Counter-attacking – https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/counter-attacking.php"
      },
      {
        "id": "v2_counter_runs",
        "title": "Løpsfordeling – første, andre og sene bølge",
        "text": "Én spiller kan true dybden for å holde siste linje nede, en annen gi bredde eller et diagonalt alternativ, mens en spiller bak ballen kan fylle returrommet. En sen løper kan angripe et rom forsvarerne har forlatt under returløpet. Løp må samordnes med ballførerens kontroll og pasningstidspunkt; et tidlig løp uten mulig levering kan bli bortkastet.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Recognising opportunities for attacking transitions – https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/recognising-opportunities-for-attacking-transitions.php"
      },
      {
        "id": "v2_counter_recovering",
        "title": "Angripe før forsvarerne henter inn",
        "text": "Vurder hvilken forsvarer som kan nå ballfører, neste mottaker eller målrom først. Et angrep kan være farlig selv med få spillere dersom forsvarerne er feilvendte, men fordelen kan forsvinne raskt når de kommer på målsiden. Velg avslutning eller ny pasning etter faktisk skuddrom og støtte. Hvis overtallet forsvinner, er kontrollert etablering et legitimt alternativ.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Attack vs defence: From 5v3 to 5v5 – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/attack-vs-defence-from-5v3-to-5v5.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "3 mot 3 – bind én forsvarer",
        "note": "Ballfører utfordrer midtstopperen; løperne truer hver sin korridor og skaper pasningsvalg.",
        "players": [
          [
            35,
            48,
            "Ballfører",
            "a"
          ],
          [
            43,
            16,
            "Løper",
            "a"
          ],
          [
            47,
            82,
            "Løper",
            "a"
          ],
          [
            61,
            19,
            "Forsvar",
            "d"
          ],
          [
            60,
            48,
            "Forsvar",
            "d"
          ],
          [
            62,
            79,
            "Forsvar",
            "d"
          ]
        ],
        "arrows": [
          [
            35,
            48,
            54,
            48
          ],
          [
            43,
            16,
            79,
            28
          ],
          [
            47,
            82,
            83,
            76
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "4 mot 2 med innhentende forsvarer",
        "note": "Tre fremre alternativer og en separat støtte. En forsvarer henter inn fra bakre posisjon.",
        "players": [
          [
            36,
            49,
            "Ballfører",
            "a"
          ],
          [
            47,
            15,
            "Bredde",
            "a"
          ],
          [
            50,
            84,
            "Bredde",
            "a"
          ],
          [
            24,
            61,
            "Støtte",
            "a"
          ],
          [
            66,
            33,
            "Forsvar",
            "d"
          ],
          [
            66,
            69,
            "Forsvar",
            "d"
          ],
          [
            16,
            22,
            "Returløp",
            "d"
          ]
        ],
        "arrows": [
          [
            36,
            49,
            54,
            49
          ],
          [
            54,
            49,
            72,
            15
          ],
          [
            50,
            84,
            84,
            74
          ],
          [
            16,
            22,
            54,
            30
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Counter-attacking",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/counter-attacking.php"
      },
      {
        "title": "FIFA Training Centre – Opening space on the counter-attack",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/opening-space-on-the-counter-attack.php"
      },
      {
        "title": "FIFA Training Centre – Recognising opportunities for attacking transitions",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-attacking/recognising-opportunities-for-attacking-transitions.php"
      },
      {
        "title": "FIFA Training Centre – Attack vs defence: From 5v3 to 5v5",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/attack-vs-defence-from-5v3-to-5v5.php"
      }
    ]
  },
  {
    "id": "v2_defensive_transition",
    "title": "Defensiv overgang – gjenvinn, forsink eller fall",
    "concept": "Ved balltap må laget straks beskytte de farligste utveiene. Nærmeste spiller kan presse ballen dersom han kan påvirke handlingen, mens andre skjermer sentrale pasninger og dybde. Hvis gjenvinning ikke er realistisk, må laget forsinke og gjenopprette en kollektiv ramme. De to løsningene kan avløse hverandre i samme overgang.",
    "dilemma": "Alle som løper mot ballen kan åpne neste rom. Alle som faller uten å påvirke ballfører kan gi motstanderen tid til presis gjennomspill. Valget bestemmes av avstand, kontroll, støtte og trusselen mot eget mål, ikke av en universell tidsregel.",
    "manager": "Fremtidig motorarbeid: modeller balltapets situasjon, første pressmulighet, sikring og kriterier for avbrudd. Skill gjenvinning med kontroll fra en ny løs ball; behold ett terminalt utfall per hendelse.",
    "practice": "Spill 6 mot 6 med to små mål på hver side. Ved tap kan laget forsøke gjenvinning eller falle. Varier avstanden mellom spillerne før tapet og evaluer valget, ikke bare om ballen ble vunnet.",
    "principles": [
      "defending_uses_first_second_third_defender",
      "defensive_block_must_choose_risk_level",
      "attacking_patterns_need_timing",
      "combination_game_beats_isolated_dribbling"
    ],
    "clubs": [
      "brann",
      "bodo_glimt",
      "tromso"
    ],
    "sourceDetails": [
      {
        "id": "v2_counterpress_roles",
        "title": "Gjenvinningspress – ball, nærmeste utveier og dybde",
        "text": "Den nærmeste spilleren forsøker å begrense den nye ballførerens tid, en annen stenger den mest truende støttepasningen, og en tredje beskytter rommet bak presset. Oppgavene må fordeles etter hvem som faktisk er nær nok. En gjenvinning er mest nyttig når laget også kan kontrollere ballen etterpå; en blokkert pasning er ikke nødvendigvis ballvinning.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Counter-pressing – https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-defending/counter-pressing.php"
      },
      {
        "id": "v2_counterpress_abort",
        "title": "Avbruddssignal – når gjenvinningspress ikke lenger er mulig",
        "text": "Hvis motstanderen spiller ut av pressrommet, vender opp med kontroll eller kan nå et udekket bakrom, må laget vurdere å avslutte den første jakten. Ny førsteforsvarer forsinker mens andre faller og dekker sentrale utveier. En avtalt tidsramme kan være en pedagogisk påminnelse, men situasjonen avgjør når presset faktisk bør avbrytes.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Defensive transitions – https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-defending/defensive-transitions.php"
      },
      {
        "id": "v2_recovery_runs",
        "title": "Returløp – innside, målside og ny rollefordeling",
        "text": "Spillere som er passert må prioritere å komme mellom motstanderen og eget mål eller overta en konkret pasningsbane. Det betyr ikke at alle skal løpe rett mot egen boks: én spiller kan skjerme en støttepasning, en annen dekke dybde. Nærmeste egnede forsvarer forsinker slik at laget får tid til å gjenopprette avstandene.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Defensive transitions – https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-defending/defensive-transitions.php"
      },
      {
        "id": "v2_defend_counter_overload",
        "title": "Forsvare undertall i overgang",
        "text": "I 2 mot 3 eller 2 mot 4 må forsvarerne beskytte den mest direkte veien til mål og kjøpe tid for innhentende spillere. Én kan forsinke ballfører med kontrollert avstand, mens den andre dekker pasning eller gjennombrudd i dybden. Et for tidlig støt kan åpne en enkel pasning forbi begge. Når flere kommer tilbake, oppdateres press- og markeringsansvaret.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Attack vs defence: From 5v3 to 5v5 – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/attack-vs-defence-from-5v3-to-5v5.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Gjenvinningspress med separat dybdesikring",
        "note": "Nærmeste spillere stenger ball og utveier; bakre spiller beskytter neste rom.",
        "players": [
          [
            51,
            48,
            "Ny ballfører",
            "a"
          ],
          [
            66,
            20,
            "Støtte",
            "a"
          ],
          [
            69,
            76,
            "Løper",
            "a"
          ],
          [
            44,
            32,
            "1F",
            "d"
          ],
          [
            53,
            69,
            "2F",
            "d"
          ],
          [
            77,
            49,
            "Sikring",
            "d"
          ]
        ],
        "arrows": [
          [
            44,
            32,
            49,
            43
          ],
          [
            53,
            69,
            61,
            65
          ],
          [
            77,
            49,
            83,
            53
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Gjenvinne eller falle?",
        "note": "Vurder det konkrete gjennombruddsbildet, ikke bare tid siden tapet.",
        "start": "Balltap",
        "decision": "Kan ballfører påvirkes, og er neste farlige rom dekket?",
        "branches": [
          "Ja → samordnet gjenvinningspress",
          "Nei → forsink, løp hjem og gjenopprett struktur"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Counter-pressing",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-defending/counter-pressing.php"
      },
      {
        "title": "FIFA Training Centre – Defensive transitions",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/transition-to-defending/defensive-transitions.php"
      },
      {
        "title": "FIFA Training Centre – Attack vs defence: From 5v3 to 5v5",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/attack-vs-defence-from-5v3-to-5v5.php"
      }
    ]
  },
  {
    "id": "v2_rest_defence_structures",
    "title": "Restforsvar – dynamisk balanse og kontring mot kontring",
    "concept": "Restforsvar er den defensive organiseringen laget opprettholder mens det selv har ballen. Det skal gjøre angrep mulig uten at et balltap straks åpner farlige rom. Strukturer som 2–3 og 3–2 kan være nyttige beskrivelser, men må tilpasses motstanderens utspillere, hvor ballen er og hvilke egne spillere som har forlatt bakre ledd.",
    "dilemma": "For mange spillere i sikring kan redusere angrepets evne til å skape gjennombrudd. For få, eller dårlig fordelte spillere, kan gjøre en enkelt pasning nok til å skape en kontring. Restforsvar handler om posisjonell og dynamisk balanse, ikke bare antall bak ballen.",
    "manager": "Fremtidig motorarbeid: skill antall, tilgang til første kontringsmottaker, dybde og bredde. Vurder endret restforsvar når back eller midtbane går frem. Ved nytt balltap etter gjenvinning skal ny situasjon vurderes, ikke gjenbruk gammel bonus.",
    "practice": "Spill 8 mot 8 med keeper. Angrepslaget kan veksle mellom to og tre i bakre sikringsledd. Motstanderen lar én eller to spillere bli igjen som utspillere. Evaluer første kontringspasning og hvordan laget endrer sikringen når ballen flyttes.",
    "principles": [
      "defending_uses_first_second_third_defender",
      "defensive_block_must_choose_risk_level",
      "attacking_patterns_need_timing",
      "combination_game_beats_isolated_dribbling"
    ],
    "clubs": [
      "bodo_glimt",
      "tromso",
      "stromsgodset"
    ],
    "sourceDetails": [
      {
        "id": "v2_rest_23_32",
        "title": "2–3 og 3–2 som dynamiske restforsvarsstrukturer",
        "text": "Med to dype og tre spillere foran kan laget kontrollere flere pasningsvinkler rundt midtbanen, men må beskytte rom bak de to dype. Med tre dype og to foran kan bakre bredde og dybde fordeles annerledes, mens de to foran må dekke relevante sentrale utveier. Begge organiseringer må justeres etter motstanderens utspillere og ballside; ingen struktur er alltid sikrest.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Rest defence – https://www.fifatrainingcentre.com/en/game/tournaments/olympic-football-tournament/moft/rest-defence.php"
      },
      {
        "id": "v2_rest_offensive_marking",
        "title": "Offensiv markering – kontroll av motstanderens utspillere",
        "text": "Mens eget lag angriper, kan en forsvarer posisjonere seg slik at en mulig kontringsmottaker ikke får vende eller løpe uhindret ved balltap. En annen må dekke rommet bak denne forsvareren. For tett markering kan gjøre det lett å trekke sikringsspilleren bort; for stor avstand kan gi mottakeren tid til å vende. Vurder også pasningsbanen til utspilleren og hvem som kan stenge den.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Rest defence – https://www.fifatrainingcentre.com/en/game/tournaments/olympic-football-tournament/moft/rest-defence.php"
      },
      {
        "id": "v2_rest_ball_side",
        "title": "Ballside og motsatt side – sikre når angrepet flyttes",
        "text": "Når angrepet flytter ut mot kanten, kan en sikringsspiller støtte bak ballen, mens andre beskytter sentrum og motsatt bakrom. Ved spillvending må sikringen forskyves slik at tidligere ballside ikke blir stående utenfor neste handling. Hvis en back går frem, må en annen spiller overta det mest utsatte rommet. Det er overtakelsen som betyr noe, ikke spillerens nominelle posisjon.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Regaining possession high up the pitch – https://www.fifatrainingcentre.com/en/game/game-analysis/transition-to-defending/regaining-possession-high-up-the-pitch.php"
      },
      {
        "id": "v2_double_transition",
        "title": "Kontring mot kontring – nytt balltap etter egen gjenvinning",
        "text": "Et lag som nettopp har vunnet ballen kan være i ferd med å spre seg for angrep og samtidig miste den på nytt. Da kan de tidligere sikringsrollene være oppløst. Vurder den nye ballførerens tilgang, hvilke medspillere som kan stenge fremoverpasningen og hvem som dekker dybden. Gjenvinning og nytt tap er to forskjellige tilstandsendringer; en vellykket første overgang garanterer ikke kontroll i den neste.",
        "source": "Faglig tillegg – redaksjonell syntese. UEFA U21 EURO group stage analysis – https://www.uefa.com/under21/news/029a-1e0bc5d47a99-1db6b584df63-1000--2025-u21-euro-group-stage-analysis/"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "2–3 i restforsvar",
        "note": "To dype sikrere og tre foran. De lyse utspillerne avgjør hvilke rom som faktisk må dekkes.",
        "players": [
          [
            20,
            34,
            "Dyp",
            "a"
          ],
          [
            20,
            67,
            "Dyp",
            "a"
          ],
          [
            41,
            18,
            "Skjerm",
            "a"
          ],
          [
            41,
            50,
            "Skjerm",
            "a"
          ],
          [
            41,
            82,
            "Skjerm",
            "a"
          ],
          [
            68,
            20,
            "Angrep",
            "a"
          ],
          [
            72,
            50,
            "Angrep",
            "a"
          ],
          [
            68,
            80,
            "Angrep",
            "a"
          ],
          [
            32,
            38,
            "Utspiller",
            "d"
          ],
          [
            33,
            72,
            "Utspiller",
            "d"
          ]
        ],
        "arrows": [
          [
            41,
            18,
            34,
            30
          ],
          [
            41,
            50,
            34,
            47
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "3–2 i restforsvar",
        "note": "Tre dype sikrere fordeler bredde; to foran skjermer neste pasning. Figuren er en hypotese, ikke et fast system.",
        "players": [
          [
            20,
            18,
            "Dyp",
            "a"
          ],
          [
            20,
            50,
            "Dyp",
            "a"
          ],
          [
            20,
            82,
            "Dyp",
            "a"
          ],
          [
            41,
            35,
            "Skjerm",
            "a"
          ],
          [
            41,
            65,
            "Skjerm",
            "a"
          ],
          [
            71,
            20,
            "Angrep",
            "a"
          ],
          [
            72,
            50,
            "Angrep",
            "a"
          ],
          [
            71,
            80,
            "Angrep",
            "a"
          ],
          [
            31,
            50,
            "Utspiller",
            "d"
          ],
          [
            49,
            75,
            "Utspiller",
            "d"
          ]
        ],
        "arrows": [
          [
            41,
            35,
            33,
            44
          ],
          [
            41,
            65,
            47,
            71
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Rest defence",
        "url": "https://www.fifatrainingcentre.com/en/game/tournaments/olympic-football-tournament/moft/rest-defence.php"
      },
      {
        "title": "FIFA Training Centre – Regaining possession high up the pitch",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/transition-to-defending/regaining-possession-high-up-the-pitch.php"
      },
      {
        "title": "UEFA U21 EURO group stage analysis",
        "url": "https://www.uefa.com/under21/news/029a-1e0bc5d47a99-1db6b584df63-1000--2025-u21-euro-group-stage-analysis/"
      }
    ]
  }
];

// Explain only a completed simulated transition, never a predicted outcome.
export function getTransitionReading(period, visibleMinute) {
  if (!Number.isFinite(visibleMinute) || !Number.isFinite(period?.range?.to) ||
      period.range.to > visibleMinute || !Number.isInteger(period.segment)) return null;
  const phase = period.tacticalPhase;
  let detailId, context;
  if (phase?.situation === "high_press_vs_build_up" && phase.status === "turnover") {
    const transition = phase.transition;
    if (transition?.situation !== "turnover_to_defensive_transition" ||
        transition.trigger !== phase.situation || transition.status !== transition.outcome ||
        !Array.isArray(transition.steps) || !transition.steps.length) return null;
    // The regain-specific lesson belongs to the separate recovery integration.
    if (transition.outcome === "contained") {
      detailId = "v2_recovery_runs";
      context = "Motstanderen passerte første press, men restforsvaret stanset kontringen.";
    } else if (transition.outcome === "counterattack") {
      detailId = "v2_counterpress_abort";
      context = "Motstanderen fikk et kontringsvindu etter balltapet.";
    } else return null;
  } else if (phase?.situation === "our_press_vs_opponent_build_up" && phase.status === "regain") {
    const transition = phase.evidence?.ownRegainTransition;
    if (transition?.basis !== "authored_scenario_simulated_regain_not_observed" ||
        transition.period !== period.segment || transition.route !== phase.route ||
        transition.eventCount !== 1) return null;
    if (transition.decision === "counterattack" && transition.step?.result === "simulated_available") {
      detailId = "v2_transition_window";
      context = "En fremoverhandling var tilgjengelig etter kontrollert ballvinning; gjennombrudd er ikke garantert.";
    } else if (transition.decision === "retain" && transition.step?.result === "retained") {
      detailId = "v2_transition_abort";
      context = "Laget valgte å beholde ballen fremfor å tvinge frem kontringen.";
    } else return null;
  } else if (phase?.situation === "our_press_vs_opponent_build_up" && phase.status === "regain_lost" &&
      phase.evidence?.regainCounterpress?.status === "regain_lost") {
    detailId = "v2_double_transition";
    context = "Laget vant ballen, men mistet den igjen under motstanderens gjenvinningspress.";
  } else return null;
  const reading = TRANSITIONS_V2_CHAPTERS.flatMap(chapter => chapter.sourceDetails)
    .find(detail => detail.id === detailId);
  return reading ? { reading, context } : null;
}

// Recovery advice is based on the resolved press outcome, not a generic
// pressure rating. Failed recovery and successful retention are distinct.
export function getRecoveryReading(period, visibleMinute) {
  const phase = period?.tacticalPhase;
  if (!Number.isFinite(visibleMinute) || !Number.isFinite(period?.range?.to) ||
      period.range.to > visibleMinute || !Number.isInteger(period.segment)) return null;
  let detailId, context;
  if (phase?.situation === "high_press_vs_build_up" && phase.status === "turnover" &&
      phase.transition?.situation === "turnover_to_defensive_transition" &&
      phase.transition.trigger === phase.situation &&
      phase.transition.status === "regained" && phase.transition.outcome === "regained" &&
      Array.isArray(phase.transition.steps) &&
      phase.transition.steps.some(step => step.result === "regained")) {
    detailId = "v2_counterpress_roles";
    context = "Gjenvinningspresset stanset første fremoverpasning etter eget balltap.";
  } else if (phase?.situation === "our_press_vs_opponent_build_up" && phase.status === "regain" &&
      !phase.evidence?.ownRegainTransition &&
      Array.isArray(phase.steps) && phase.steps.length > 0 &&
      phase.steps.every(step => step.result === "completed")) {
    detailId = "v2_regain_control";
    context = "Laget vant ballen gjennom den simulerte pressfasen. Neste handling må sikre kontroll.";
  } else return null;
  const reading = TRANSITIONS_V2_CHAPTERS.flatMap(chapter => chapter.sourceDetails)
    .find(detail => detail.id === detailId);
  return reading ? { reading, context } : null;
}
