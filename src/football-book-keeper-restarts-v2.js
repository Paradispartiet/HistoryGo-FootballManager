// Redaksjonell fordypning etter kvalitetskontroll. Ingen nye motorregler.
export const KEEPER_RESTARTS_V2_CHAPTERS = [
  {
    "id": "v2_keeper_live_play",
    "title": "Keeperens taktiske samspill og avslutningsduellen",
    "concept": "Originalboka beskriver keeperteknikk, distribusjon og avslutterens valgmuligheter. Denne fordypningen kobler oppgavene sammen: keeperens posisjon avhenger av forsvarerens reelle kontroll, ballens bane og angriperens neste mulige handling. Keeper og utespillere skal dele ansvar før, under og etter avslutningen.",
    "dilemma": "En tidlig utrusning kan redusere rommet, men åpne lobb eller pasning. En avventende keeper kan bevare reaksjonsmuligheten, men gi angriperen større målrom. Angriperen må lese akkurat dette valget, ikke følge en fast skuddliste.",
    "manager": "Fremtidig motorarbeid: skill kontroll fra forsvarspress, keeperens posisjon, angriperens valg og skuddets utfall. Bare bruk observerte eller eksplisitt modellerte tilstander. Ikke gi to separate xG-effekter for samme duell.",
    "practice": "Tren med en angriper, én innhentende forsvarer og keeper. Varier pasningsbane, startavstand og førsteberøring. Deretter tilføyes en støtteangriper. Evaluer beslutning, samhandling og utførelse separat.",
    "principles": [
      "defending_uses_first_second_third_defender",
      "attacking_patterns_need_timing",
      "technical_skill_must_survive_pressure"
    ],
    "clubs": [
      "rosenborg",
      "tromso",
      "brann"
    ],
    "sourceDetails": [
      {
        "id": "v2_keeper_live_command",
        "title": "Keeperens organisering før gjennomspillet",
        "text": "Keeperen kan se deler av bakrommet som utespillerne har ryggen mot. Meld om en løper er på vei, hvem som har dybdeansvar, og om keeperen vil angripe ballbanen. Hvis en stopper fortsatt kan presse avslutteren, bør keeperen normalt tilpasse seg forsvarerens styring fremfor å overta duellen automatisk. Når ballen passerer forsvarslinjen, vurder rekkevidde, fart og angriperens kontroll før utrusning. Utenfor eget straffefelt gjelder ordinære regler for håndbruk.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – keeperens posisjonering med og uten ball – https://www.fifatrainingcentre.com/en/practice/elite-sessions/goalkeeper/in_and_out_of_possession.php; FIFA – forsvare rommet – https://www.fifatrainingcentre.com/en/game/tournaments/fifa-womens-world-cup/2023/post-tournament-analysis/defending-the-space.php; IFAB – regel 12, keeperens ballkontroll – https://www.theifab.com/laws/latest/fouls-and-misconduct/"
      },
      {
        "id": "v2_keeper_distribution_live",
        "title": "Keeper som støtte og igangsetter i levende spill",
        "text": "Keeperen kan tilby en ny pasningsvinkel når en stopper presses. Skill å spille rundt presset, gjennom et ledd eller direkte mot en høy mottaker. Etter en redning vurderes hurtig kast eller spark mot faktisk kontringsmulighet; ellers organiseres en trygg utvei. Ved håndkontroll i eget straffefelt gjelder åttesekundersregelen: dommeren avgjør når kontroll oppstår og viser nedtelling for de siste fem sekundene. Overskridelse gir motstanderen corner fra nærmeste side. Dette er ikke den separate nedtellingen ved forsinket målspark. Et bevisst tilbakespill sparket fra medspiller eller direkte mottak fra medspillers innkast kan som hovedregel ikke tas med hendene.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – støtte, mottak og pasning – https://www.fifatrainingcentre.com/en/practice/elite-sessions/goalkeeper/goalkeepersbuildup.php; FIFA – distribusjonsvalg – https://www.fifatrainingcentre.com/en/resources-tools/football-language/goalkeeping/in-possession/distribution-style/index.php; IFAB – regel 12, keeperens ballkontroll – https://www.theifab.com/laws/latest/fouls-and-misconduct/"
      },
      {
        "id": "v2_keeper_duel_read",
        "title": "Avslutningsduellen – lese, lukke, bli klar, avvente, gripe inn",
        "text": "FIFAs 2026-analyse organiserer keeperens valg rundt å lese angrepet, redusere målrommet, komme i beredskap, avvente og gripe inn. Dette er en situasjonsmodell, ikke fem obligatoriske bevegelser i hver duell. En tung berøring kan gi tid til et lovlig inngrep; tett ballkontroll kan kreve at keeperen bremser og står klar. Hvis en forsvarer fortsatt påvirker skuddet, kan keeperen beskytte målrommet fremfor å gå inn i samme duell. Etter en parering må keeper og forsvarere fordele returansvaret.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – keeperens 1v1-beslutninger, U20-VM 2026 – https://www.fifatrainingcentre.com/en/game/tournaments/fu20wwc/2026/goalkeeper-1v1s-the-read-close-set-wait-attack-framework.php; FIFA – nærskudd og forsvarerstøtte – https://www.fifatrainingcentre.com/en/game/tournaments/fcwc/2025/team-analyses/goalkeeping-making-close-range-saves.php"
      },
      {
        "id": "v2_attacker_keeper_response",
        "title": "Avslutterens motvalg – skudd, medtak, lobb, runding eller pasning",
        "text": "Angriperen vurderer keeperens avstand og bevegelsesretning, innhentende forsvarer, målrom og støtte. En tidlig avslutning kan utnytte at keeperen ikke er i beredskap; ekstra berøring kan åpne vinkel hvis forsvareren ikke rekker inn. Lobb krever rom over keeperen, runding krever at angriperen kan beholde ballen, og en pasning på tvers krever en faktisk tilgjengelig medspiller. Nærskudd mot keeper i balanse har andre forutsetninger enn en avslutning før keeperen er klar. Evaluer valget ved sparket, ikke bare om det ble mål.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA – avslutninger 1v1 til 3v3 – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/finishing-from-1v1-to-3v3.php; FIFA – keeperens 1v1-beslutninger, U20-VM 2026 – https://www.fifatrainingcentre.com/en/game/tournaments/fu20wwc/2026/goalkeeper-1v1s-the-read-close-set-wait-attack-framework.php; FIFA – nærskudd og forsvarerstøtte – https://www.fifatrainingcentre.com/en/game/tournaments/fcwc/2025/team-analyses/goalkeeping-making-close-range-saves.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Forsvarer og keeper fordeler rom",
        "note": "Forsvarer styrer angriperen; keeper leser ballen og beholder mulighet for skuddreaksjon.",
        "players": [
          [
            62,
            49,
            "Angriper",
            "a"
          ],
          [
            52,
            67,
            "Støtte",
            "a"
          ],
          [
            72,
            37,
            "Forsvarer",
            "d"
          ],
          [
            91,
            50,
            "Keeper",
            "d"
          ]
        ],
        "arrows": [
          [
            72,
            37,
            67,
            45
          ],
          [
            91,
            50,
            83,
            50
          ],
          [
            62,
            49,
            76,
            58
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Keeper og avslutter velger under samme betingelser",
        "note": "En mulig utrusning avhenger av ballkontroll, avstand og øvrig forsvar.",
        "start": "Gjennomspill mot mål",
        "decision": "Kan keeperen nå ballen forsvarlig før angriperen?",
        "branches": [
          "Ja → angrip ballbanen; forsvarer dekker målrom",
          "Nei → juster vinkel, bli klar og les avslutning eller pasning"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA – keeperens posisjonering med og uten ball",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/goalkeeper/in_and_out_of_possession.php"
      },
      {
        "title": "FIFA – forsvare rommet",
        "url": "https://www.fifatrainingcentre.com/en/game/tournaments/fifa-womens-world-cup/2023/post-tournament-analysis/defending-the-space.php"
      },
      {
        "title": "FIFA – støtte, mottak og pasning",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/goalkeeper/goalkeepersbuildup.php"
      },
      {
        "title": "FIFA – distribusjonsvalg",
        "url": "https://www.fifatrainingcentre.com/en/resources-tools/football-language/goalkeeping/in-possession/distribution-style/index.php"
      },
      {
        "title": "IFAB – regel 12, keeperens ballkontroll",
        "url": "https://www.theifab.com/laws/latest/fouls-and-misconduct/"
      },
      {
        "title": "FIFA – keeperens 1v1-beslutninger, U20-VM 2026",
        "url": "https://www.fifatrainingcentre.com/en/game/tournaments/fu20wwc/2026/goalkeeper-1v1s-the-read-close-set-wait-attack-framework.php"
      },
      {
        "title": "FIFA – nærskudd og forsvarerstøtte",
        "url": "https://www.fifatrainingcentre.com/en/game/tournaments/fcwc/2025/team-analyses/goalkeeping-making-close-range-saves.php"
      },
      {
        "title": "FIFA – avslutninger 1v1 til 3v3",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/create-and-finish/finishing-from-1v1-to-3v3.php"
      }
    ]
  },
  {
    "id": "v2_kickoff_dropped_ball",
    "title": "Avspark og droppball – regler, første handling og organisering",
    "concept": "Avspark er en avtalt start fra midtmerket. Droppball er en dommerstyrt gjenopptakelse ved bestemte avbrudd, ikke en ny omstridt luftduell. I begge tilfeller må laget skille regelmessig igangsetting fra første taktiske valg og deretter ordinært spill.",
    "dilemma": "En direkte avsparkvariant kan vinne terreng, men miste kontroll. Ved droppball kan laget ha en kortvarig fordel i avstand, men motstanderen får presse når ballen er i spill. Laget må beholde sikring og følge dommerens beslutning.",
    "manager": "Fremtidig motorarbeid: regelmotoren avgjør berettiget lag, posisjon, ball i spill og eventuelle sanksjoner; deretter vurderes ordinære handlingsvalg. Ingen automatisk sjanse eller fast pasningsrute ved avspark eller droppball.",
    "practice": "Øv lovlig avspark med kort støtte og direkte alternativ. Gjennomfør deretter dommerstyrt droppball i midtbane og eget straffefelt. Motstanderen får reagere når ballen er i spill. Evaluer mottak, støtte og balanse.",
    "principles": [
      "attacking_patterns_need_timing",
      "defensive_block_must_choose_risk_level"
    ],
    "clubs": [
      "rosenborg",
      "tromso",
      "brann"
    ],
    "sourceDetails": [
      {
        "id": "v2_kickoff_law",
        "title": "Avspark – lovlig start og første ballkontakt",
        "text": "Avspark brukes ved starten av omgangene og etter scoring; etter mål starter laget som slapp inn målet. Ballen ligger i ro på midtmerket. Med unntak av sparkeren skal spillerne stå på egen halvdel, og motstanderne må holde minst 9,15 meter til ballen er i spill. Dommeren gir signal; ballen er i spill når den sparkes og tydelig beveger seg. Mål kan scores direkte i motstanderens mål; direkte i eget mål gir corner til motstanderen. Sparkeren kan ikke berøre ballen igjen før en annen spiller har berørt den.",
        "source": "Faglig tillegg – redaksjonell syntese. IFAB – regel 8, avspark og droppball – https://www.theifab.com/laws/latest/the-start-and-restart-of-play/"
      },
      {
        "id": "v2_kickoff_patterns",
        "title": "Avspark – kort oppbygging, direkte spill og pressberedskap",
        "text": "En kort pasning kan gi kontroll og mulighet for å trekke første presser frem. Et direkte spill etter avspark kan søke en mottaker eller andreball i et bestemt område, men krever faktisk støtte og sikring. Motstanderens spillere må respektere startavstanden, men kan presse etter igangsetting. Velg variant ut fra den faktiske tilgjengelige pasningsbanen og spillernes roller. Et avspark kan ikke forutsettes å gi et gjennombrudd, og innøvde bevegelser må tilpasses offsidereglene og motstanderens reaksjon.",
        "source": "Faglig tillegg – redaksjonell syntese. IFAB – regel 8, avspark og droppball – https://www.theifab.com/laws/latest/the-start-and-restart-of-play/; FIFA – distribusjonsvalg – https://www.fifatrainingcentre.com/en/resources-tools/football-language/goalkeeping/in-possession/distribution-style/index.php"
      },
      {
        "id": "v2_dropped_ball_law",
        "title": "Droppball – hvilket lag og hvor ballen settes i spill",
        "text": "Når droppball er riktig gjenopptakelse, avgjøres mottaker og sted etter regel 8. Var ballen i et straffefelt ved avbruddet, droppes den til det forsvarende lagets keeper i feltet. Utenfor feltet tildeles den laget som hadde eller ville ha beholdt eller fått ballen, dersom dommeren kan avgjøre dette; ellers laget som sist berørte den. Stedet er normalt ballens posisjon ved avbruddet, men ved kontakt med dommer eller utenforstående brukes kontaktstedet. Alle andre spillere holder minst fire meter avstand frem til ballen treffer bakken.",
        "source": "Faglig tillegg – redaksjonell syntese. IFAB – regel 8, avspark og droppball – https://www.theifab.com/laws/latest/the-start-and-restart-of-play/"
      },
      {
        "id": "v2_dropped_ball_next",
        "title": "Droppball – kontroll, ny fase og direkte mål",
        "text": "Når ballen treffer bakken, er den i spill og motspillere kan reagere. Laget bør gi mottakeren støtte, men må først overholde avstandskravet. Ballen droppes på nytt hvis den treffer en spiller før bakken, eller går ut etter bakkekontakt uten spillerberøring. Dersom den går i mål uten å ha berørt minst to spillere, blir det målspark ved motstanderens mål eller corner ved eget mål. Flere berøringer av samme spiller oppfyller ikke kravet. Skill dommerens tildeling fra kontrollert mottak og neste ordinære handling.",
        "source": "Faglig tillegg – redaksjonell syntese. IFAB – regel 8, avspark og droppball – https://www.theifab.com/laws/latest/the-start-and-restart-of-play/"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Avspark – to mulige førstevalg",
        "note": "Skjematisk: alle andre spillere starter på egen halvdel og motstanderen holder påkrevd avstand.",
        "players": [
          [
            50,
            50,
            "Sparker",
            "a"
          ],
          [
            39,
            39,
            "Støtte",
            "a"
          ],
          [
            24,
            68,
            "Dyp",
            "a"
          ],
          [
            43,
            85,
            "Kant",
            "a"
          ],
          [
            62,
            49,
            "Presser",
            "d"
          ],
          [
            75,
            24,
            "Back",
            "d"
          ],
          [
            75,
            76,
            "Back",
            "d"
          ]
        ],
        "arrows": [
          [
            50,
            50,
            39,
            39
          ],
          [
            50,
            50,
            73,
            86
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Droppballens tildeling",
        "note": "Dommerens regelvalg kommer før taktiske valg.",
        "start": "Spillet stoppes og droppball er riktig restart",
        "decision": "Var ballen i et straffefelt ved avbruddet?",
        "branches": [
          "Ja → keeper på forsvarende lag i feltet",
          "Nei → laget som ville hatt ballen, ellers siste berøring"
        ]
      }
    ],
    "sources": [
      {
        "title": "IFAB – regel 8, avspark og droppball",
        "url": "https://www.theifab.com/laws/latest/the-start-and-restart-of-play/"
      },
      {
        "title": "FIFA – distribusjonsvalg",
        "url": "https://www.fifatrainingcentre.com/en/resources-tools/football-language/goalkeeping/in-possession/distribution-style/index.php"
      }
    ]
  }
];
