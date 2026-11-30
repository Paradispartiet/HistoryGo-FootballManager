// Fotballboka 2.0: kollektivt forsvar, redaksjonelt fagstoff uten nye motorregler.
export const DEFENCE_V2_CHAPTERS = [
  {
    "id": "v2_defensive_blocks",
    "title": "Presshøyde, blokkhøyde og kollektiv kompakthet",
    "concept": "Press er aktiv bevegelse for å begrense ballførerens handlinger; blokk er lagets organiserte struktur uten ball. Begge kan opptre høyt, middels eller lavt. FIFA skiller disse seks fasene fra defensiv overgang, gjenvinningspress og recovery. En høy blokk er derfor ikke nødvendigvis et kontinuerlig høyt press. Lagets bredde, lengde, leddavstand og dybde må tilpasses ballens posisjon og trusselen bak linjen.",
    "dilemma": "Et høyt forsvar kan redusere motstanderens handlingsrom, men dersom presset på ballfører svikter, blir bakrommet sårbart. En lav blokk beskytter dybde, men kan gi motstanderen tid til å bygge gjentatte angrep.",
    "manager": "Fremtidig motorarbeid: skill pressaktivitet, blokkens høyde og siste linjes høyde. Krev faktisk situasjonsgrunnlag for romdekning; ingen bonus for en bestemt høyde i seg selv.",
    "practice": "Spill 9 mot 9 med tre banetredjedeler. Avtal vekselvis høy, middels og lav blokk, og la laget selv identifisere når det skal støte. Observer om leddene forblir forbundet når ballen flyttes.",
    "principles": [
      "defending_uses_first_second_third_defender",
      "defensive_block_must_choose_risk_level",
      "short_commands_create_team_speed"
    ],
    "clubs": [
      "brann",
      "tromso",
      "rosenborg"
    ],
    "sourceDetails": [
      {
        "id": "v2_six_defensive_modes",
        "title": "Seks kombinasjoner av press og blokk",
        "text": "Høyt, middels og lavt press beskriver hvor laget aktivt forsøker å påvirke ballfører; høy, middels og lav blokk beskriver hvor laget organiserer seg. Laget kan holde en høy blokk for å stenge progresjon og først akselerere når signalet kommer. En lav blokk kan også støte aktivt nær eget mål. Klassifiser handlingen og organiseringen separat fremfor å lese pressintensitet fra baneposisjon alene.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: The mid-block and compactness – https://www.fifatrainingcentre.com/en/fwc2022/technical-and-tactical-analysis/controlling-the-game-without-the-ball--the-mid-block-and-compactness.php"
      },
      {
        "id": "v2_compact_dimensions",
        "title": "Vertikal og horisontal kompakthet",
        "text": "Reduser avstanden mellom leddene slik at en mottaker mellom dem ikke får tid til å vende. Ballside skal ha tilstrekkelig nærhet til press og sikring, men motsatt side må kunne håndtere en vending. Kompakthet er ikke minst mulig areal: laget må fortsatt dekke relevante pasningsbaner, dybde og bredde. Avstanden justeres med fart, ballpress og tilgjengelig støtte.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Team organisation out of possession – https://www.fifatrainingcentre.com/en/game/game-analysis/out-of-possession/team-organisation--out-of-possession-.php"
      },
      {
        "id": "v2_midblock_control",
        "title": "Midtblokk – styre fremdrift og velge pressøyeblikk",
        "text": "En midtblokk kan skjerme sentrale utveier og la stopperne sirkulere ballen foran laget. Fremste ledd styrer retningen; neste ledd er klart til å støte hvis en mottaker eksponeres. Dersom motstanderen spiller tilbake, kan laget gjenopprette rammen eller flytte høyere samlet. En enkelt presser skal ikke etterlate et udekket mellomrom.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: The mid-block and compactness – https://www.fifatrainingcentre.com/en/fwc2022/technical-and-tactical-analysis/controlling-the-game-without-the-ball--the-mid-block-and-compactness.php"
      },
      {
        "id": "v2_lowblock_control",
        "title": "Lav blokk – beskytte mål uten å bli passiv",
        "text": "Beskytt sentrale avslutningsrom, hold kontakt mellom forsvar og midtbane, og fordel ansvar ved innlegg og retur. Lav blokk er ikke lik å stå stille: spillere kan støte mot ballen når det finnes dekning, og laget kan flytte ut etter en kontrollert klarering. Behold en realistisk utvei ved ballvinning, slik at motstanderen ikke kan angripe uten sikring.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Collective ball recovery in a low block – https://www.fifatrainingcentre.com/en/practice/elite-sessions/out-of-possession/collective-ball-recovery-in-a-low-block.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Midtblokk med sentral skjerm",
        "note": "De lyse forsvarerne beskytter sentrale korridorer mens de blå kan sirkulere foran dem.",
        "players": [
          [
            25,
            22,
            "Stopper",
            "a"
          ],
          [
            25,
            75,
            "Stopper",
            "a"
          ],
          [
            48,
            50,
            "Mottaker",
            "a"
          ],
          [
            42,
            20,
            "Press",
            "d"
          ],
          [
            42,
            78,
            "Press",
            "d"
          ],
          [
            58,
            19,
            "Midtbane",
            "d"
          ],
          [
            58,
            40,
            "Midtbane",
            "d"
          ],
          [
            58,
            61,
            "Midtbane",
            "d"
          ],
          [
            58,
            82,
            "Midtbane",
            "d"
          ],
          [
            76,
            19,
            "Back",
            "d"
          ],
          [
            76,
            40,
            "Stopper",
            "d"
          ],
          [
            76,
            61,
            "Stopper",
            "d"
          ],
          [
            76,
            82,
            "Back",
            "d"
          ]
        ],
        "arrows": [
          [
            42,
            20,
            34,
            23
          ],
          [
            58,
            40,
            51,
            43
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Fra blokk til aktivt press",
        "note": "Presshøyde, signal og sikring må henge sammen.",
        "start": "Organisert blokk",
        "decision": "Kan ballfører nås uten at farlig neste rom åpnes?",
        "branches": [
          "Ja → støt og flytt resten av enheten",
          "Nei → hold rammen og styr pasningsretningen"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – The mid-block and compactness",
        "url": "https://www.fifatrainingcentre.com/en/fwc2022/technical-and-tactical-analysis/controlling-the-game-without-the-ball--the-mid-block-and-compactness.php"
      },
      {
        "title": "FIFA Training Centre – Team organisation out of possession",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/out-of-possession/team-organisation--out-of-possession-.php"
      },
      {
        "title": "FIFA Training Centre – Collective ball recovery in a low block",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/out-of-possession/collective-ball-recovery-in-a-low-block.php"
      }
    ]
  },
  {
    "id": "v2_collective_press",
    "title": "Kollektivt press – signaler, pressfeller og neste ledd",
    "concept": "Førstepresserens løp har både et mål mot ballen og en skjermende funksjon. Andre- og tredjeforsvareren kontrollerer de mest relevante utveiene, mens resten av laget reduserer avstander og dekker dybde. Et pressignal er bare en invitasjon til å vurdere handling: støtte og timing bestemmer om laget faktisk bør støte.",
    "dilemma": "Hvis hele laget går samtidig uten å fordele utveier, kan én pasning passere flere spillere. Holder alle igjen, får ballfører tid til å velge. Pressfellen fungerer bare når laget kan stenge neste handling og har en plan dersom motstanderen slipper ut.",
    "manager": "Fremtidig motorarbeid: representer signal, pressretning, skjerm, oppfølging og mulig brudd som ett kausalt forløp. Ikke gi en ekstra gjenvinningsbonus for hvert pressledd.",
    "practice": "Spill 6 mot 6 pluss to støttepillere. Forsvaret starter kompakt og avtaler et mulig pressignal, men må kunne avbryte dersom sikringen mangler. Tell stengte utveier og gjenvinning med kontroll, ikke bare antall pressløp.",
    "principles": [
      "defending_uses_first_second_third_defender",
      "defensive_block_must_choose_risk_level",
      "short_commands_create_team_speed"
    ],
    "clubs": [
      "brann",
      "rosenborg",
      "bodo_glimt"
    ],
    "sourceDetails": [
      {
        "id": "v2_collective_trigger",
        "title": "Pressutløsere – signal og kollektiv beredskap",
        "text": "Bakoverpasning, svak berøring, feilvendt mottaker eller en pasning mot sidelinjen kan gi et gunstig øyeblikk. Førstepresseren må kunne nå mottakeren, neste spiller dekke den naturlige støtten og det bakre leddet beskytte gjennombrudd. Dersom motstanderen allerede har en fri tredjemann, kan avventing være bedre. Signalene er ikke automatiske regler.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Initiating the press from a compact block – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/press-and-regain/6v6-plus-2-team-game-initiating-the-press-from-a-compact-block.php"
      },
      {
        "id": "v2_press_trap_direction",
        "title": "Pressfelle – invitere og stenge en utvei",
        "text": "Laget kan skjerme en farlig korridor og la en mindre farlig pasning være tilgjengelig. Når ballen spilles dit, presser nærmeste spiller med en vinkel som begrenser retur, mens støtte dekker videre pasning. En bred felle kan bruke sidelinjen som begrensning; en sentral felle trenger sterk sikring på begge sider. Dersom ballfører kan vende ut, må laget ha et avbruddssignal.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Defending as a unit – https://www.fifatrainingcentre.com/en/practice/elite-sessions/out-of-possession/defending-as-a-unit.php"
      },
      {
        "id": "v2_press_cover_shadow",
        "title": "Buet pressløp og pasningsskygge",
        "text": "Førstepresseren kan nærme seg i en bue for å gjøre en bestemt pasningslinje vanskelig samtidig som tiden til ballfører reduseres. Den skjermede mottakeren er ikke nødvendigvis dekket dersom ballen flyttes sideveis. Andre spillere må derfor oppdatere ansvar underveis. Pressløpets form velges etter farlige utveier, ikke som et obligatorisk løpemønster.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Preventing progression through central areas – https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/sessions/preventing-progression-through-central-areas.php"
      },
      {
        "id": "v2_broken_press_recovery",
        "title": "Brutt press – ny førsteforsvarer og reorganisering",
        "text": "Når første ledd passeres, må nærmeste egnede spiller forsinke den nye ballføreren eller støte dersom sikringen er klar. Tidligere pressere vender tilbake på innsiden av ballen eller dekker en konkret støttepasning. Det bakre leddet vurderer dybde og press på pasningsspilleren. Ikke fortsett å jage i samme retning dersom motstanderen allerede er forbi.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: High press – https://www.fifatrainingcentre.com/en/game/game-analysis/out-of-possession/high-press.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Bred pressfelle med returdekning",
        "note": "Ballføreren lokkes ut mot siden. Én forsvarer støter, én skjermer retur, én dekker neste mottaker.",
        "players": [
          [
            22,
            15,
            "Ballfører",
            "a"
          ],
          [
            13,
            42,
            "Retur",
            "a"
          ],
          [
            49,
            17,
            "Mottaker",
            "a"
          ],
          [
            49,
            43,
            "Støtte",
            "a"
          ],
          [
            36,
            27,
            "1F",
            "d"
          ],
          [
            29,
            44,
            "2F",
            "d"
          ],
          [
            59,
            35,
            "3F",
            "d"
          ],
          [
            72,
            56,
            "Sikring",
            "d"
          ]
        ],
        "arrows": [
          [
            36,
            27,
            25,
            18
          ],
          [
            29,
            44,
            23,
            32
          ],
          [
            59,
            35,
            53,
            23
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Når presset brytes",
        "note": "Prioriter neste farlige handling framfor å gjenta første pressløp.",
        "start": "Motstander passerer første ledd",
        "decision": "Finnes ny pressmulighet med dekning bak?",
        "branches": [
          "Ja → ny førsteforsvarer, støtte og skjerm",
          "Nei → forsink, fall og gjenopprett blokken"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Initiating the press from a compact block",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/press-and-regain/6v6-plus-2-team-game-initiating-the-press-from-a-compact-block.php"
      },
      {
        "title": "FIFA Training Centre – Defending as a unit",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/out-of-possession/defending-as-a-unit.php"
      },
      {
        "title": "FIFA Training Centre – Preventing progression through central areas",
        "url": "https://www.fifatrainingcentre.com/en/practice/talent-coach-programme/sessions/preventing-progression-through-central-areas.php"
      },
      {
        "title": "FIFA Training Centre – High press",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/out-of-possession/high-press.php"
      }
    ]
  },
  {
    "id": "v2_marking_and_line",
    "title": "Markeringsansvar, forsvarslinje og offsidesamspill",
    "concept": "Soneforsvar fordeler ansvar etter rom, mannsorientering etter motspillere, og blandede løsninger kombinerer dem. Alle må håndtere både ball, mål, medspillere og bevegelser. Forsvarslinjen har et felles dybdeansvar; en stopper kan ikke uten videre støte eller rykke opp når andre ikke kan kompensere.",
    "dilemma": "Å følge en løper kan fjerne en mottaker, men åpne rommet for en annen. Å overlevere kan bevare strukturen, men krever at en medspiller faktisk kan overta. Høy linje uten ballpress gjør bakrom farligere.",
    "manager": "Fremtidig motorarbeid: skill tildelt ansvar, faktisk overtakelse, rom som forlates og pasningspress. Offside krever et relevant øyeblikksbilde, ikke en generell sjansebonus.",
    "practice": "Spill 7 mot 7 med keeper og to forsvarsledd. Angriperne veksler mellom møtende spiss og diagonale bakromsløp. Forsvaret trener følge, overlevere og holde linjen etter situasjonen, og forklarer hvem som dekker det forlatte rommet.",
    "principles": [
      "defending_uses_first_second_third_defender",
      "defensive_block_must_choose_risk_level",
      "short_commands_create_team_speed"
    ],
    "clubs": [
      "tromso",
      "stabak",
      "lillestrom"
    ],
    "sourceDetails": [
      {
        "id": "v2_marking_transfer",
        "title": "Overlevering av markeringsansvar",
        "text": "En forsvarer som blir trukket bort fra sin sone kan overlevere en løper til en medspiller når denne har oversikt, posisjon og mulighet til å overta. Den første forsvareren må samtidig gjenoppta ansvaret for sitt rom eller en ny mottaker. Kommunikasjon alene er ikke tilstrekkelig hvis mottakeren av ansvaret allerede er opptatt. Ved akutt måltrussel kan det være nødvendig å følge lenger.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Defending principles – https://www.fifatrainingcentre.com/en/practice/elite-sessions/out-of-possession/johnson-defending-principles.php"
      },
      {
        "id": "v2_line_depth",
        "title": "Forsvarslinjens valg – støte, holde eller falle",
        "text": "Når pasningsspilleren er under effektivt press, kan linjen ofte holde høyde eller flytte frem for å redusere rommet mellom ledd. Ved tid til en presis dybdepasning må forsvarerne vurdere løpernes fart og keeperens mulighet til å dekke bakrom. En stopper som støter krever at en annen tar dybde og at midtbanen dekker ny pasningsvinkel. Hele linjen trenger ikke alltid stå flatt.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Team organisation out of possession – https://www.fifatrainingcentre.com/en/game/game-analysis/out-of-possession/team-organisation--out-of-possession-.php"
      },
      {
        "id": "v2_offside_coordination",
        "title": "Offsidefelle – timing og kollektiv risiko",
        "text": "Et samordnet steg frem kan gjøre en bakromsløper offside, men bare dersom spilleren er i offsideposisjon ved medspillerens relevante ballkontakt og senere involveres i aktivt spill etter regel 11. Posisjonen vurderes blant annet mot ballen og nest siste motspiller; lik linje er ikke offside. En forsvarer som blir stående dypt kan oppheve fellen. Vurder press på pasningsspilleren og sikre også mot en lovlig løper. Direkte mottak fra målspark, innkast eller corner gir ikke offsideforseelse.",
        "source": "Faglig tillegg – redaksjonell syntese. IFAB – Law 11, offside – https://www.theifab.com/laws/latest/offside/"
      },
      {
        "id": "v2_keeper_line",
        "title": "Keeper og forsvarslinje – rommet bak stopperne",
        "text": "En keeper kan dekke dybde bak en høy linje når startposisjon, ballbane og tid gjør det forsvarlig. Stopperne må vite hvem som utfordrer en gjennomspilling og hvem som beskytter målrommet hvis keeperen kommer ut. Ved manglende tid til å bryte er fall og kontroll av skuddvinkel et alternativ. Keeperens rolle skal støtte forsvarslinjen, ikke erstatte press på ballfører.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Goalkeepers out of possession – https://www.fifatrainingcentre.com/en/game/tournaments/2021-fifa-arab-cup/goalkeepers-out-of-possession.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Møtende spiss og overlevering",
        "note": "Stopper kan følge hvis dybden sikres, eller overlate mottakeren til skjermen. Pilene er alternativer.",
        "players": [
          [
            43,
            51,
            "Ballfører",
            "a"
          ],
          [
            62,
            43,
            "Møtende",
            "a"
          ],
          [
            68,
            72,
            "Dybdeløp",
            "a"
          ],
          [
            57,
            53,
            "Skjerm",
            "d"
          ],
          [
            75,
            42,
            "Stopper",
            "d"
          ],
          [
            75,
            70,
            "Stopper",
            "d"
          ],
          [
            94,
            50,
            "Keeper",
            "d"
          ]
        ],
        "arrows": [
          [
            62,
            43,
            51,
            43
          ],
          [
            75,
            42,
            64,
            43
          ],
          [
            68,
            72,
            85,
            72
          ]
        ]
      },
      {
        "kind": "pitch",
        "title": "Felles linje og bakrom",
        "note": "Når ballfører har tid, kan felles fall beskytte bakrom. Et steg frem må koordineres.",
        "players": [
          [
            40,
            48,
            "Ballfører",
            "a"
          ],
          [
            58,
            25,
            "Løper",
            "a"
          ],
          [
            60,
            70,
            "Løper",
            "a"
          ],
          [
            66,
            16,
            "Back",
            "d"
          ],
          [
            66,
            39,
            "Stopper",
            "d"
          ],
          [
            66,
            61,
            "Stopper",
            "d"
          ],
          [
            66,
            84,
            "Back",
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
            66,
            16,
            78,
            16
          ],
          [
            66,
            39,
            78,
            39
          ],
          [
            66,
            61,
            78,
            61
          ],
          [
            66,
            84,
            78,
            84
          ]
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Defending principles",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/out-of-possession/johnson-defending-principles.php"
      },
      {
        "title": "FIFA Training Centre – Team organisation out of possession",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/out-of-possession/team-organisation--out-of-possession-.php"
      },
      {
        "title": "IFAB – Law 11, offside",
        "url": "https://www.theifab.com/laws/latest/offside/"
      },
      {
        "title": "FIFA Training Centre – Goalkeepers out of possession",
        "url": "https://www.fifatrainingcentre.com/en/game/tournaments/2021-fifa-arab-cup/goalkeepers-out-of-possession.php"
      }
    ]
  },
  {
    "id": "v2_defend_final_third",
    "title": "Forsvar av siste tredjedel – sidevending, innlegg og returrom",
    "concept": "Forsvaret må beskytte både inngangen til straffefeltet og avslutningsrommene. Ballnær forsvarer begrenser leveringen, neste spillere fordeler løp og målrom, mens en separat spiller kan skjerme tilbakespill og nedfall. Ved spillvending må laget flytte sammen uten at motsatt back etterlates helt alene.",
    "dilemma": "For mange forsvarere nær målet kan åpne rommet rundt straffemerket. Aggressiv blokkering av innlegg kan på sin side åpne en underlapp. Det viktige er hvem som beskytter det neste farlige rommet, ikke bare hvor mange som er i boksen.",
    "manager": "Fremtidig motorarbeid: skill press på leverandør, mottaks- og løpsdekning, keeperrom og nedfall. En avverget første kontakt er ikke automatisk vunnet ball.",
    "practice": "Spill 7 mot 7 pluss keeper i siste tredjedel. Angriperne kan vende spill, komme til mållinjen eller slå tidlig innlegg. Forsvaret fordeler nærstolpe, sentralt rom, bakstolpe og cutback, og spiller videre etter klarering.",
    "principles": [
      "defending_uses_first_second_third_defender",
      "defensive_block_must_choose_risk_level",
      "short_commands_create_team_speed"
    ],
    "clubs": [
      "stromsgodset",
      "viking",
      "hodd"
    ],
    "sourceDetails": [
      {
        "id": "v2_defend_switch",
        "title": "Forsvar mot spillvending – forskyvning og motsatt side",
        "text": "Når ballen går over banen, må den nye ballnære forsvareren vurdere hvor raskt han kan støte, og resten av laget flytte mens pasningen er på vei. Den tidligere ballnære siden blir ny sikringsside. Hvis pasningen går raskere enn blokken kan forskyve seg, kan avventing og innvendig dekning være bedre enn et isolert støt. Neste ledd må beskytte både innlegg og indre kombinasjon.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Switch of play – https://www.fifatrainingcentre.com/en/game/game-analysis/in-possession/switch-of-play.php"
      },
      {
        "id": "v2_defend_cross",
        "title": "Innleggsforsvar – leverandør, målrom og løpere",
        "text": "Nærmeste forsvarer forsøker å begrense leveringsvinkel og tid, mens stopperne orienterer seg mot både ball og løpere. Bakre forsvarer må kontrollere motsatt sone; keeperen avklarer sitt eget område. Hvis en stopper angriper ballen, må andre dekke rommet og neste kontakt. Tidlig innlegg og ball fra mållinjen krever forskjellig startposisjon og orientering.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Defending principles – https://www.fifatrainingcentre.com/en/practice/elite-sessions/out-of-possession/johnson-defending-principles.php"
      },
      {
        "id": "v2_defend_cutback",
        "title": "Forsvar mot cutback – skjerm den bakre pasningsvinkelen",
        "text": "Ved gjennombrudd til mållinjen må en forsvarer begrense ballfører, andre beskytte målet og de første løpene, mens en egen spiller dekker tilbakespillet mot sentral avslutningssone. Alle bør ikke trekke mot mållinjen samtidig. Den sene løperen må oppdages før pasningen kommer; hvis skjermen støter på ball, må ansvaret overtas.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Defending cut-back crosses – https://www.fifatrainingcentre.com/en/game/tournaments/2023-u20-fwc/defending-cut-back-crosses.php"
      },
      {
        "id": "v2_defend_clearance",
        "title": "Klarering, andreball og kollektivt steg ut",
        "text": "Etter en klarering må laget lese om ballen er kontrollert, løs eller på vei tilbake. Dersom en motspiller kan slå direkte inn igjen, må linjen fortsatt beskytte dybde. Ved trygg egen kontroll eller når pasningsspilleren presses, kan laget flytte ut samlet og gjenopprette avstander. Returrommet trenger en egen oppgave slik at første klarering ikke blir neste avslutning.",
        "source": "Faglig tillegg – redaksjonell syntese. FIFA Training Centre: Collective ball recovery in a low block – https://www.fifatrainingcentre.com/en/practice/elite-sessions/out-of-possession/collective-ball-recovery-in-a-low-block.php"
      }
    ],
    "diagrams": [
      {
        "kind": "pitch",
        "title": "Forsvar mot cutback",
        "note": "Én presser ved mållinjen, to beskytter målrom og en skjerm dekker tilbakespillet.",
        "players": [
          [
            94,
            14,
            "Ballfører",
            "a"
          ],
          [
            84,
            43,
            "Nærløp",
            "a"
          ],
          [
            83,
            80,
            "Bakløp",
            "a"
          ],
          [
            59,
            51,
            "Sent løp",
            "a"
          ],
          [
            88,
            18,
            "Press",
            "d"
          ],
          [
            88,
            38,
            "Stopper",
            "d"
          ],
          [
            88,
            69,
            "Stopper",
            "d"
          ],
          [
            72,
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
            94,
            14,
            59,
            51
          ],
          [
            72,
            49,
            65,
            50
          ]
        ]
      },
      {
        "kind": "flow",
        "title": "Etter første klarering",
        "note": "Første kontakt avgjør ikke hvem som kontrollerer neste handling.",
        "start": "Ball klarert",
        "decision": "Er nedfallet kontrollert og neste pasningsspiller presset?",
        "branches": [
          "Ja → flytt ut samlet eller start eget angrep",
          "Nei → beskytt dybde, dekk retur og forsink"
        ]
      }
    ],
    "sources": [
      {
        "title": "FIFA Training Centre – Switch of play",
        "url": "https://www.fifatrainingcentre.com/en/game/game-analysis/in-possession/switch-of-play.php"
      },
      {
        "title": "FIFA Training Centre – Defending principles",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/out-of-possession/johnson-defending-principles.php"
      },
      {
        "title": "FIFA Training Centre – Defending cut-back crosses",
        "url": "https://www.fifatrainingcentre.com/en/game/tournaments/2023-u20-fwc/defending-cut-back-crosses.php"
      },
      {
        "title": "FIFA Training Centre – Collective ball recovery in a low block",
        "url": "https://www.fifatrainingcentre.com/en/practice/elite-sessions/out-of-possession/collective-ball-recovery-in-a-low-block.php"
      }
    ]
  }
];
