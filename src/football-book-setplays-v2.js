// Fotballboka 2.0: redaksjonell fordypning i dødballspillet.
export const SETPLAYS_V2_CHAPTERS = [
  {
    "id": "v2_corner_attack_variants",
    "title": "Offensive cornere – leveringsbane, løpskoreografi og nedfall",
    "concept": "En corner er en avtalt igangsetting med ulike muligheter for første kontakt, direkte avslutning eller en ny pasning. Angrepet må tilpasses sone-, mann- eller hybridforsvar, keeperens utgangsposisjon og egne ferdigheter. Det er ikke nok å tegne en løpsrute: levering, timing, lovlig plassering og neste handling må fungere sammen.",
    "dilemma": "Et stort antall løpere kan true flere soner, men også skape trengsel og svekke kontringssikringen. En kort variant kan åpne en bedre vinkel, men gir motstanderen tid til å reorganisere seg.",
    "manager": "Fremtidig motorarbeid: knytt valg av variant til leveringskvalitet, faktisk sone- eller mannsansvar, første kontakt og andreball. Ikke gi automatisk xG for en innøvd variant.",
    "practice": "Tren nærstolpe, bakstolpe og kort corner mot samme forsvar. Bytt forsvarsorganisering underveis. Registrer levering, første kontakt, avslutningskvalitet og sikring ved tap.",
    "principles": [
      "attacking_patterns_need_timing",
      "combination_game_beats_isolated_dribbling",
      "defensive_block_must_choose_risk_level",
      "defending_uses_first_second_third_defender"
    ],
    "clubs": [
      "lillestrom",
      "viking",
      "rosenborg"
    ],
    "sourceDetails": [
      {
        "id": "v2_corner_trajectory",
        "title": "Innskrudd, utskrudd og flat levering",
        "text": "En innskrudd ball beveger seg mot målet og kan utfordre keeperens beslutning om å komme ut. En utskrudd levering kan gi løpere en annen angrepsvinkel. En flat, rask ball mot nærstolpen kan gi en stuss eller direkte avslutning, men krever presisjon. Valget bestemmes av forsvarsoppstilling, spillerens sparkefot og tilgjengelige målsoner, ikke av én universell rangering.",
        "source": "Faglig tillegg – redaksjonell syntese. Attacking the near post against zonal defences – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/attacking-corners-cameroon.php; Targeting the front post against player-to-player marking systems – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/targeting-the-front-post.php"
      },
      {
        "id": "v2_corner_near_far",
        "title": "Nærstolpe, bakstolpe og kryssende løp",
        "text": "Et tidlig løp mot nærstolpen kan skape første kontakt eller trekke forsvarere bort fra et senere løp. En bakre mottaker kan angripe rom som oppstår etter at ball og forsvarere har flyttet seg. Spillere bør starte i ulike dybder og koordinere ankomst med ballbanen. De kan ta lovlige posisjoner, men skal ikke holde eller ulovlig hindre en motspiller.",
        "source": "Faglig tillegg – redaksjonell syntese. Targeting the front post against player-to-player marking systems – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/targeting-the-front-post.php; Attacking the near post against zonal defences – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/attacking-corners-cameroon.php; IFAB regel 12 – forseelser – https://www.theifab.com/laws/latest/fouls-and-misconduct/"
      },
      {
        "id": "v2_corner_short",
        "title": "Kort corner – ny vinkel og valg ved press",
        "text": "To spillere kan tilby en kort igangsetting og tvinge en forsvarer til å forlate boksen. Deretter kan laget slå innlegg fra ny vinkel, kombinere langs mållinjen eller spille tilbake. Dersom forsvaret allerede har to spillere ute og dekker innvendig, kan den direkte leveringen være bedre. Etter den første cornerkontakten gjelder ordinær offsidevurdering ved neste pasning.",
        "source": "Faglig tillegg – redaksjonell syntese. Freeing the edge for attempts at goal – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/attacking-corners.php; IFAB regel 17 – corner – https://www.theifab.com/laws/latest/the-corner-kick/"
      },
      {
        "id": "v2_corner_edge",
        "title": "Avslutningsrom utenfor første duell",
        "text": "Løp mot mål kan trekke forsvarere inn og frigjøre en spiller ved feltets kant. Denne spilleren kan motta en avtalt pasning eller kontrollere klareringen. Vurder skuddlinje, ballkontroll og mulig returpasning; et tvunget skudd fra skjermet rom kan åpne en kontring. Returoppgaven bør skilles fra de dypere sikringsoppgavene.",
        "source": "Faglig tillegg – redaksjonell syntese. Freeing the edge for attempts at goal – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/attacking-corners.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Nærstolpe og bakre løp",
        "note": "To løpere angriper ulike soner; en tredje er klar for nedfall. Pilene er alternativer.",
        "players": [
          [
            98,
            7,
            "Corner",
            "a"
          ],
          [
            67,
            25,
            "Nær",
            "a"
          ],
          [
            65,
            75,
            "Bakre",
            "a"
          ],
          [
            53,
            48,
            "Sent løp",
            "a"
          ],
          [
            43,
            65,
            "Retur",
            "a"
          ],
          [
            84,
            27,
            "Sone",
            "d"
          ],
          [
            82,
            53,
            "Stopper",
            "d"
          ],
          [
            83,
            75,
            "Sone",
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
            98,
            7,
            87,
            32
          ],
          [
            67,
            25,
            87,
            32
          ],
          [
            65,
            75,
            89,
            69
          ],
          [
            53,
            48,
            77,
            52
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "Kort corner åpner ny vinkel",
        "note": "En kort mottaker kan trekke ut en forsvarer; deretter velges direkte innlegg eller en annen pasning.",
        "players": [
          [
            98,
            8,
            "Corner",
            "a"
          ],
          [
            83,
            15,
            "Støtte",
            "a"
          ],
          [
            71,
            38,
            "Innside",
            "a"
          ],
          [
            62,
            61,
            "Retur",
            "a"
          ],
          [
            86,
            25,
            "Press",
            "d"
          ],
          [
            88,
            47,
            "Stopper",
            "d"
          ],
          [
            87,
            72,
            "Stopper",
            "d"
          ]
        ],
        "arrows": [
          [
            98,
            8,
            83,
            15
          ],
          [
            83,
            15,
            71,
            38
          ],
          [
            71,
            38,
            85,
            68
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "Attacking the near post against zonal defences",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/attacking-corners-cameroon.php"
      },
      {
        "title": "Targeting the front post against player-to-player marking systems",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/targeting-the-front-post.php"
      },
      {
        "title": "Freeing the edge for attempts at goal",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/attacking-corners.php"
      },
      {
        "title": "IFAB regel 12 – forseelser",
        "url": "https://www.theifab.com/laws/latest/fouls-and-misconduct/"
      },
      {
        "title": "IFAB regel 17 – corner",
        "url": "https://www.theifab.com/laws/latest/the-corner-kick/"
      }
    ]
  },
  {
    "id": "v2_corner_defence_roles",
    "title": "Defensive cornere – sone, mann, hybrid og keeperens rom",
    "concept": "Forsvaret må fordele ansvaret for farlige leveringssoner, individuelle løpere, korte varianter og området utenfor feltet. En soneforsvarer angriper ballen i sitt rom; en mannsorientert spiller følger en motstanders bevegelse. Kombinerte systemer må klargjøre hvem som overtar dersom ansvarsområdene overlapper.",
    "dilemma": "Soneforsvar kan beskytte sentrale rom, men en løper kan angripe en grense mellom sonene. Mannsorientering kan forstyrre løp, men åpne rom dersom forsvarere trekkes bort. Ingen organisering løser alle cornerleveringer.",
    "manager": "Fremtidig motorarbeid: registrer tildelt sone eller spiller, leveringsbane, keeperens mulige inngrep, utfallet av første kontakt og kontroll av neste ball. Skill organisering fra ferdighet.",
    "practice": "Spill samme cornervarianter mot sone, mann og hybrid. Avtal hvem som tar kort corner, returrom og eventuell kontring. Evaluer ansvar før levering og neste handling etter klarering.",
    "principles": [
      "attacking_patterns_need_timing",
      "combination_game_beats_isolated_dribbling",
      "defensive_block_must_choose_risk_level",
      "defending_uses_first_second_third_defender"
    ],
    "clubs": [
      "tromso",
      "lillestrom",
      "hodd"
    ],
    "sourceDetails": [
      {
        "id": "v2_corner_zonal",
        "title": "Sonemarkering – ansvar for ball og rom",
        "text": "Soneforsvarere fordeler de viktigste områdene foran mål. De må orientere seg før leveringen og møte ballen, ikke bare vente på den. Når flere angripere løper inn i samme sone, må forsvarerne vurdere hvem som utfordrer første kontakt og hvem som dekker neste. En sone er et ansvar, ikke et krav om å stå urørlig.",
        "source": "Faglig tillegg – redaksjonell syntese. Defending corner strategies – https://www.fifatrainingcentre.com/en/game/tournaments/fcwc/2025/team-analyses/set-plays-defending-corner-strategies.php; Attacking the near post against zonal defences – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/attacking-corners-cameroon.php"
      },
      {
        "id": "v2_corner_man_hybrid",
        "title": "Mannsorientering og blandet forsvar",
        "text": "En individuell markør må lese løperens start og ballbane uten ulovlig kontakt. En blandet modell kan bruke frie soneforsvarere foran mål og personorienterte spillere mot bestemte løpere. Avklar hvem som har prioritet når en løper krysser en sone. Uklar overlevering kan gi fri første kontakt selv med mange forsvarere i boksen.",
        "source": "Faglig tillegg – redaksjonell syntese. Defending corner strategies – https://www.fifatrainingcentre.com/en/game/tournaments/fcwc/2025/team-analyses/set-plays-defending-corner-strategies.php; Targeting the front post against player-to-player marking systems – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/targeting-the-front-post.php"
      },
      {
        "id": "v2_corner_keeper",
        "title": "Keeperens beslutning – gå, bli eller styre klareringen",
        "text": "Keeperen organiserer rommet foran mål og vurderer ballbane, trafikk, rekkevidde og tidspunkt før han velger å angripe ballen. Når et sikkert inngrep ikke er tilgjengelig, kan han holde en posisjon for neste avslutning. Stopperne må vite hvem som angriper ballen og hvem som beskytter rommet rundt keeperen. Ingen fast utgangsposisjon passer alle leveringer.",
        "source": "Faglig tillegg – redaksjonell syntese. Defending corner strategies – https://www.fifatrainingcentre.com/en/game/tournaments/fcwc/2025/team-analyses/set-plays-defending-corner-strategies.php"
      },
      {
        "id": "v2_corner_counter_outlet",
        "title": "Klarering mot angrepsutgang og motsvar",
        "text": "Et lag kan ha en mottaker høyt eller bruke en løper fra boksen som første kontringsalternativ. En målrettet klarering er annerledes enn en ren avverging, men førsteprioriteten er å beskytte målet. Angrepslaget må fordele spillere som kan stenge første fremoverpasning og dekke dybde. Dersom nedfallet ikke er kontrollert, skal forsvarslaget ikke forlate boksen samlet.",
        "source": "Faglig tillegg – redaksjonell syntese. Defensive corners: Exploiting attacking outlets – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/set-play-routines/defensive-corners-exploiting-attacking-outlets.php; Defensive corners: Changing the narrative – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/set-play-routines/defensive-corners-changing-the-narrative.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Blandet markeringssystem",
        "note": "Soneforsvarere beskytter målrommet, markører følger løpere, og en skjerm dekker feltets kant.",
        "players": [
          [
            98,
            7,
            "Corner",
            "a"
          ],
          [
            68,
            27,
            "Løper",
            "a"
          ],
          [
            68,
            70,
            "Løper",
            "a"
          ],
          [
            72,
            30,
            "Markør",
            "d"
          ],
          [
            72,
            69,
            "Markør",
            "d"
          ],
          [
            85,
            25,
            "Sone",
            "d"
          ],
          [
            85,
            52,
            "Sone",
            "d"
          ],
          [
            85,
            77,
            "Sone",
            "d"
          ],
          [
            61,
            49,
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
            98,
            7,
            86,
            32
          ],
          [
            68,
            27,
            84,
            32
          ],
          [
            68,
            70,
            88,
            68
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Etter første kontakt",
        "note": "Forsvar og angrep vurderer faktisk nedfall før neste valg.",
        "start": "Corner avverget",
        "decision": "Har forsvarslaget kontroll eller tilgang til en sikker utspiller?",
        "branches": [
          "Ja → kontrollert kontring eller oppbygging",
          "Nei → beskytt returrom og mål, gjenopprett ansvar"
        ]
      }
    ],
    "sources": [
      {
        "title": "Defending corner strategies",
        "url": "https://www.fifatrainingcentre.com/en/game/tournaments/fcwc/2025/team-analyses/set-plays-defending-corner-strategies.php"
      },
      {
        "title": "Attacking the near post against zonal defences",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/attacking-corners-cameroon.php"
      },
      {
        "title": "Targeting the front post against player-to-player marking systems",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/corners/targeting-the-front-post.php"
      },
      {
        "title": "Defensive corners: Exploiting attacking outlets",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/set-play-routines/defensive-corners-exploiting-attacking-outlets.php"
      },
      {
        "title": "Defensive corners: Changing the narrative",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/set-play-routines/defensive-corners-changing-the-narrative.php"
      }
    ]
  },
  {
    "id": "v2_free_kick_variants",
    "title": "Frispark – skudd, innlegg, mur og forsvarslinje",
    "concept": "Frisparkets plassering bestemmer hvilke avslutnings- eller pasningsvinkler som finnes. Direkte skudd, innspill bak linjen, kort igangsetting og andreball krever forskjellige arbeidsoppgaver. Forsvaret må vurdere både murens plassering, keeperens sikt og løp inn i målrommet.",
    "dilemma": "En større mur kan beskytte én vinkel, men bruke spillere som ellers kunne dekket løp. Et høyt forsvarsledd kan skape offside, men åpne dybde. Angrepslaget må velge en realistisk leveringsbane og bevare sikring.",
    "manager": "Fremtidig motorarbeid: skille direkte og indirekte frispark, skudd og innlegg, mur, linje, keeper og andreball; sjansens kvalitet skal følge faktisk valgt handling.",
    "practice": "Tren frispark fra sentral og bred posisjon. Varier mur og linjehøyde. La laget velge skudd, innlegg eller kort variant. Evaluer hvordan valget endres når vinkelen og dekningen endres.",
    "principles": [
      "attacking_patterns_need_timing",
      "combination_game_beats_isolated_dribbling",
      "defensive_block_must_choose_risk_level",
      "defending_uses_first_second_third_defender"
    ],
    "clubs": [
      "rosenborg",
      "stromsgodset",
      "viking"
    ],
    "sourceDetails": [
      {
        "id": "v2_free_direct",
        "title": "Direkte frispark – vinkel, mur og keeper",
        "text": "Et direkte frispark kan scores på første spark. Avstand og vinkel bestemmer om ballen kan føres rundt eller over muren med tilstrekkelig fart og presisjon. Keeperen må koordinere murens ansvar og egen posisjon og være klar for ulike ballbaner. Dersom tre eller flere forsvarere danner mur, må angripere holde minst én meters avstand til muren til ballen er i spill.",
        "source": "Faglig tillegg – redaksjonell syntese. Direct free kicks: Why mid-range means maximum threat – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/set-play-routines/direct-free-kicks-why-mid-range-means-maximum-threat.php; Goalkeeping: Decision-making when defending free kicks – https://www.fifatrainingcentre.com/en/game/tournaments/olympic-football-tournament/2024/men/goalkeeper-decision-making-when-defending-free-kicks.php; IFAB regel 13 – frispark – https://www.theifab.com/laws/latest/free-kicks/"
      },
      {
        "id": "v2_free_wide",
        "title": "Brede frispark – angripe rommet foran eller bak linjen",
        "text": "En bred levering kan rettes mellom keeper og forsvar, mot bakre sone eller mot en mottaker som kommer foran linjen. Angriperens løp må times mot ballkontakten og den faktiske offsideposisjonen. Forsvaret kan holde høy linje med keeperdekning eller falle for å redusere rommet bak. En kort variant er mulig dersom den endrer leveringsvinkelen på en hensiktsmessig måte.",
        "source": "Faglig tillegg – redaksjonell syntese. Wide free kicks: Blocking the last defender in the line – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/set-play-routines/wide-free-kicks-blocking-the-last-defender-in-the-line.php; Goalkeeping: Decision-making when defending free kicks – https://www.fifatrainingcentre.com/en/game/tournaments/olympic-football-tournament/2024/men/goalkeeper-decision-making-when-defending-free-kicks.php"
      },
      {
        "id": "v2_free_indirect",
        "title": "Indirekte frispark og rask igangsetting",
        "text": "Ved indirekte frispark kan det ikke scores direkte uten at ballen berører en annen spiller. En kort pasning kan endre skuddvinkel, men forsvarerne kan støte når ballen er i spill. Ved rask igangsetting må laget forholde seg til dommerens signaler og reglene for avstand; ikke anta at enhver situasjon kan startes straks. Prioriter en lovlig igangsetting med faktisk fordel.",
        "source": "Faglig tillegg – redaksjonell syntese. IFAB regel 13 – frispark – https://www.theifab.com/laws/latest/free-kicks/"
      },
      {
        "id": "v2_free_defensive_line",
        "title": "Defensivt frispark – mur, dybde og keeperens oppgave",
        "text": "Keeperen vurderer først om skudd på første ballkontakt er mulig, eller om innleggsrommet er hovedtrusselen. Forsvarerne fordeler mur, løpsansvar og dekning av bakrom. Hvis linjen støter opp før sparket, må steget være samordnet og ikke etterlate lovlige løpere fri. Spillere ved feltets kant må kunne reagere på en blokkert ball eller klarering.",
        "source": "Faglig tillegg – redaksjonell syntese. Goalkeeping: Decision-making when defending free kicks – https://www.fifatrainingcentre.com/en/game/tournaments/olympic-football-tournament/2024/men/goalkeeper-decision-making-when-defending-free-kicks.php; Wide free kicks: Blocking the last defender in the line – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/set-play-routines/wide-free-kicks-blocking-the-last-defender-in-the-line.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Direkte frispark – mur og målrom",
        "note": "Muren dekker deler av skuddvinkelen, keeperen posisjonerer seg etter sikt og mulige ballbaner.",
        "players": [
          [
            66,
            50,
            "Ball",
            "a"
          ],
          [
            76,
            39,
            "Mur",
            "d"
          ],
          [
            76,
            46,
            "Mur",
            "d"
          ],
          [
            76,
            53,
            "Mur",
            "d"
          ],
          [
            76,
            60,
            "Mur",
            "d"
          ],
          [
            96,
            61,
            "Keeper",
            "d"
          ]
        ],
        "arrows": [
          [
            66,
            50,
            83,
            29
          ],
          [
            83,
            29,
            98,
            42
          ],
          [
            66,
            50,
            98,
            67
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "Bredt frispark – linje og løp",
        "note": "Løpere starter på lovlig side av linjen og angriper forskjellige soner; keeperen leser leveringsbanen.",
        "players": [
          [
            61,
            10,
            "Frispark",
            "a"
          ],
          [
            62,
            38,
            "Løper",
            "a"
          ],
          [
            62,
            62,
            "Løper",
            "a"
          ],
          [
            58,
            80,
            "Sent løp",
            "a"
          ],
          [
            73,
            24,
            "Back",
            "d"
          ],
          [
            73,
            42,
            "Stopper",
            "d"
          ],
          [
            73,
            61,
            "Stopper",
            "d"
          ],
          [
            73,
            80,
            "Back",
            "d"
          ],
          [
            95,
            50,
            "Keeper",
            "d"
          ]
        ],
        "arrows": [
          [
            61,
            10,
            86,
            69
          ],
          [
            62,
            38,
            85,
            38
          ],
          [
            62,
            62,
            86,
            69
          ],
          [
            58,
            80,
            80,
            82
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "Direct free kicks: Why mid-range means maximum threat",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/set-play-routines/direct-free-kicks-why-mid-range-means-maximum-threat.php"
      },
      {
        "title": "Goalkeeping: Decision-making when defending free kicks",
        "url": "https://www.fifatrainingcentre.com/en/game/tournaments/olympic-football-tournament/2024/men/goalkeeper-decision-making-when-defending-free-kicks.php"
      },
      {
        "title": "Wide free kicks: Blocking the last defender in the line",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/set-play-routines/wide-free-kicks-blocking-the-last-defender-in-the-line.php"
      },
      {
        "title": "IFAB regel 13 – frispark",
        "url": "https://www.theifab.com/laws/latest/free-kicks/"
      }
    ]
  },
  {
    "id": "v2_restarts_penalty",
    "title": "Innkast, målspark og straffespark – spesifikke igangsettingsproblemer",
    "concept": "Innkast og målspark kan starte kontrollert oppbygging eller et direkte angrep. Straffespark er en egen avslutningssituasjon med klart avgrensede roller og regler. Alle tre krever valg før ballen settes i spill, men også en plan for neste handling når ordinært spill fortsetter.",
    "dilemma": "En innøvd igangsetting kan bli forutsigbar dersom alle løp er låst. Et langt kast eller målspark kan gi terreng, men ikke kontroll. Ved straffespark må utføreren og keeperen ta selvstendige valg; laget må skille ordinært straffespark fra straffesparkkonkurranse.",
    "manager": "Fremtidig motorarbeid: skill igangsettingstype, regelvilkår, mottak og ny spillfase; straffespark skal ha egen terminal behandling uten dobbelt skudd eller automatisk retur.",
    "practice": "Tren korte og lange innkast med ulike mottakere, målspark mot skiftende press og straffespark med og uten videre spill. Registrer første kontakt og kontroll, og skill teknisk utførelse fra tilfeldig resultat.",
    "principles": [
      "attacking_patterns_need_timing",
      "combination_game_beats_isolated_dribbling",
      "defensive_block_must_choose_risk_level",
      "defending_uses_first_second_third_defender"
    ],
    "clubs": [
      "lillestrom",
      "tromso",
      "valerenga"
    ],
    "sourceDetails": [
      {
        "id": "v2_throw_triangle",
        "title": "Innkast – støttetrekant, rotasjon og sidebytte",
        "text": "En møtende spiller, en innvendig støtte og et dybdeløp gir kasteren flere ulike valg. Dersom forsvarerne låser ballside, kan en kort kombinasjon frigjøre en pasning til motsatt side. Direkte mottak fra innkast gir ikke offsideforseelse, men neste pasning følger vanlige offsideregler. Det kan ikke scores direkte fra innkast. Motstandere skal holde minst to meters avstand til stedet der kastet tas. Ved bevisst forsinkelse kan dommeren etter 2026/27-reglene signalisere en femsekunders nedtelling; dersom igangsettingen ikke er utført innen fristen etter protokollen, tildeles innkast til motstanderen. Nedtellingen starter ikke automatisk når ballen går ut.",
        "source": "Faglig tillegg – redaksjonell syntese. Throw-ins: Generating attempts at goal in the attacking half – https://www.fifatrainingcentre.com/en/game/tournaments/fu17wwcfu17wwc/2026/throw-ins-generating-attempts-at-goal-in-the-attacking-half.php; IFAB regel 15 – innkast – https://www.theifab.com/laws/latest/the-throw-in/; IFAB – https://www.theifab.com/laws/latest/throw-in-and-goal-kick-countdown-protocol/"
      },
      {
        "id": "v2_throw_long",
        "title": "Langt innkast – duell, nedfall og kontringssikring",
        "text": "Et langt kast inn i feltet krever en spiller med relevant rekkevidde, mottakere som angriper ulike soner, og spillere klare til nedfall. En stuss kan forlenge ballbanen, men må ha en konkret mottaker. Forsvaret må beskytte første kontakt og andreball, mens angrepslaget må ha sikring bak. Vurder kort variant dersom målsonen er godt dekket.",
        "source": "Faglig tillegg – redaksjonell syntese. Long throw-ins direct to the penalty area – https://www.fifatrainingcentre.com/en/game/tournaments/fu17wc/2025/long-throw-ins-direct-to-the-penalty-area.php; IFAB regel 15 – innkast – https://www.theifab.com/laws/latest/the-throw-in/"
      },
      {
        "id": "v2_goal_kick_restart",
        "title": "Målspark – kort oppbygging eller målrettet direkte spill",
        "text": "Et målspark kan spilles til medspiller inne i eget straffefelt når ballen er i spill etter et spark der den tydelig beveger seg. Motstanderne skal i utgangspunktet være utenfor straffefeltet til ballen er i spill. Keeper og stoppere kan lokke press for å frigjøre en mottaker, eller velge en direkte pasning med planlagt duell- og andreballstøtte. Direkte mottak fra målspark gir ikke offsideforseelse. Ved bevisst forsinkelse kan dommeren etter 2026/27-reglene signalisere en femsekunders nedtelling; dersom igangsettingen ikke er utført innen fristen etter protokollen, tildeles corner til motstanderen. Nedtellingen starter ikke automatisk når ballen går ut.",
        "source": "Faglig tillegg – redaksjonell syntese. Building from goal kicks – https://www.fifatrainingcentre.com/en/game/game-insights/building-from-goal-kicks.php; IFAB regel 16 – målspark – https://www.theifab.com/laws/latest/the-goal-kick/; IFAB – https://www.theifab.com/laws/latest/throw-in-and-goal-kick-countdown-protocol/"
      },
      {
        "id": "v2_penalty_decisions",
        "title": "Straffespark – avslutningsstrategi, keeper og retur",
        "text": "Sparkeren kan velge en planlagt plassering eller lese keeperens bevegelse innenfor lovlige rammer. Keeperen kan velge side eller vente, og må ved sparket ha minst en del av én fot i kontakt med, på linje med eller bak mållinjen. Ved ordinært straffespark skal øvrige spillere holde lovlig posisjon til sparket, deretter kan de reagere på en spillbar retur. Sparkeren kan ikke bevisst spille ballen på nytt før en annen spiller har berørt den. Etter 2026/27-reglene gir utilsiktet umiddelbar dobbeltberøring nytt spark dersom ballen går i mål; ellers indirekte frispark (i straffesparkkonkurranse registreres sparket som bom). I straffesparkkonkurranse finnes ikke ordinært returspill.",
        "source": "Faglig tillegg – redaksjonell syntese. Messi’s penalties at the FIFA World Cup 2022 – https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/set-play-routines/messi-penalties-at-the-fifa-world-cup-2022-seven-steps-to-immortality.php; IFAB regel 14 – straffespark – https://www.theifab.com/laws/latest/the-penalty-kick/; IFAB 2026/27 – https://www.theifab.com/law-changes/latest/"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Innkast med tre forskjellige utveier",
        "note": "Mottaker møter, støtte gir innvendig vinkel og løper truer dybden.",
        "players": [
          [
            42,
            1,
            "Kaster",
            "a"
          ],
          [
            38,
            24,
            "Møter",
            "a"
          ],
          [
            55,
            45,
            "Støtte",
            "a"
          ],
          [
            70,
            17,
            "Dybde",
            "a"
          ],
          [
            47,
            28,
            "Markør",
            "d"
          ],
          [
            61,
            30,
            "Skjerm",
            "d"
          ]
        ],
        "arrows": [
          [
            42,
            1,
            38,
            24
          ],
          [
            38,
            24,
            55,
            45
          ],
          [
            55,
            45,
            76,
            18
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "Straffespark – keeper, sparker og returansvar",
        "note": "Ved ordinært straffespark venter øvrige spillere lovlig utenfor feltet og buen, bak merket. Skjematisk plassering av ball og sparkere; ikke målsatt.",
        "players": [
          [
            89.5,
            50,
            "Sparker",
            "a"
          ],
          [
            100,
            50,
            "Keeper",
            "d"
          ],
          [
            59,
            15,
            "Retur",
            "a"
          ],
          [
            56,
            74,
            "Retur",
            "a"
          ],
          [
            55,
            30,
            "Forsvar",
            "d"
          ],
          [
            55,
            61,
            "Forsvar",
            "d"
          ]
        ],
        "arrows": [
          [
            89.5,
            50,
            100,
            34
          ],
          [
            89.5,
            50,
            100,
            66
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "Throw-ins: Generating attempts at goal in the attacking half",
        "url": "https://www.fifatrainingcentre.com/en/game/tournaments/fu17wwcfu17wwc/2026/throw-ins-generating-attempts-at-goal-in-the-attacking-half.php"
      },
      {
        "title": "Long throw-ins direct to the penalty area",
        "url": "https://www.fifatrainingcentre.com/en/game/tournaments/fu17wc/2025/long-throw-ins-direct-to-the-penalty-area.php"
      },
      {
        "title": "Building from goal kicks",
        "url": "https://www.fifatrainingcentre.com/en/game/game-insights/building-from-goal-kicks.php"
      },
      {
        "title": "Messi’s penalties at the FIFA World Cup 2022",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/set-plays/set-play-routines/messi-penalties-at-the-fifa-world-cup-2022-seven-steps-to-immortality.php"
      },
      {
        "title": "IFAB regel 15 – innkast",
        "url": "https://www.theifab.com/laws/latest/the-throw-in/"
      },
      {
        "title": "IFAB regel 16 – målspark",
        "url": "https://www.theifab.com/laws/latest/the-goal-kick/"
      },
      {
        "title": "IFAB regel 14 – straffespark",
        "url": "https://www.theifab.com/laws/latest/the-penalty-kick/"
      },
      {
        "title": "IFAB – nedtellingsprotokoll ved innkast og målspark",
        "url": "https://www.theifab.com/laws/latest/throw-in-and-goal-kick-countdown-protocol/"
      },
      {
        "title": "IFAB – regelendringer 2026/27",
        "url": "https://www.theifab.com/law-changes/latest/"
      }
    ]
  }
];
