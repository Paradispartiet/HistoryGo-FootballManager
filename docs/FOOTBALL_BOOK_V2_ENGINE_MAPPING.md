# Fotballboka 2.0 → kampmotor: prioritert kartlegging

Motorgrunnlag: `5167b48eec64971d9910f1c507ca5c58f7aa8617`. Bokgrunnlag: `9d18aed4088366fe8d3f92d89d139f4b9d8b4f21` (inkludert upublisert #669–671). Kartleggingen dekker 38 nye redaksjonelle arbeidsprinsipper og deres 146 fagavsnitt. Den tidligere gjennomgangen av 287 avsnitt er beholdt uendret. Alle 23 oppførte funksjonshenvisninger er kontrollert mot motorgrunnlaget, og alle fagavsnittsreferanser mot bokregisteret. Inspeksjon er ikke testkjøring. Ingen nye motorregler eller xG-verdier.

## Resultat

| Foreløpig status | Arbeidsprinsipper |
|---|---:|
| Relevant eksisterende mekanikk funnet | 31 |
| Ønsket mekanikk ikke verifisert | 6 |
| Metode/forklaring – separat instrumenteringsvurdering | 1 |

Dette er **kapittelnivå**, ikke 38 atomiske regler eller en ferdigprosent. Det separate registeret på 433 avsnitt har 119 partial, 127 explanatory, 41 unverified og 146 pending. Ikke oppdater avsnitt til covered uten individuell gjennomgang og kjørte tester.

## Kartlegging

| Prinsipp | Relevant funksjon | Funn | Neste kontroll |
|---|---|---|---|
| principle_space_geometry | resolveAuthoredSequencePeriod, resolveHighPressBuildUp | Avgrensede oppspillsruter og rolleforbindelser; ikke kontinuerlig rommodell. | Kontroller eksplisitt spillbarhet i en avgrenset situasjon, ikke beregn rom fra formasjon. |
| principle_superiority | resolveCompactBlockAttack, resolveAuthoredSequencePeriod | Spesialistfaser og rollefit; generell lokal geometri ikke etablert. | Avgrens 3v3/4v2 etter kontrollert gjenvinning. |
| principle_passing_access | resolveMeetingForwardChoice, resolveHighPressBuildUp | Møtende spiss og pressutspill kan velge dokumentert utvei. | Orientering, mottakstid og faktisk skjerm krever egne cues. |
| principle_coordinated_space | resolveAuthoredSequencePeriod, resolveOpponentSwitchCrossSequence | Avgrensede sekvenser og motstanders spillvending. | Fjerdemann og romskaping må knyttes til eksplisitt respons. |
| principle_build_structure | resolveHighPressBuildUp, resolveMeetingForwardChoice | Første oppspill og møtende mottaker har egne faser. | Undersøk keeperstøtte og asymmetrisk struktur uten å anta posisjoner. |
| principle_press_matchups | resolveHighPressBuildUp, resolveOwnPressAgainstOpponent | Eksisterende faser mot høyt press; kjent utvei påvirker resultat. | Kontroller eksplisitte frontpressere og personorientert dekning. |
| principle_build_routes | resolveHighPressBuildUp, resolveMeetingForwardChoice | Avgrensede alternative oppspillsruter. | Skille gjennom/rundt/over og neste kontroll, uten generell ny bonus. |
| principle_progression | resolveHighPressBuildUp, resolveGameControlPhase | Oppspills- og kontrollfaser representerer en begrenset kjede. | Føring versus pasning, neste ledd og resirkulering. |
| principle_low_block_attack | resolveCompactBlockAttack | Eksisterende spesialistfase for kompakt blokk. | Avgrens tilgang, tempo og skuddvalg før utvidelse. |
| principle_wide_penetration | resolveCompactBlockAttack, resolveOpponentSwitchCrossSequence | Kantrelasjoner og motstanders brede angrep har egne faser. | Egne isolerte dueller og overlapp/underlapp som alternativer. |
| principle_delivery_and_box | resolveOpponentSwitchCrossSequence, resolveOpponentSetPiece | Motstanderinnlegg og boksdekning modellert. | Egen leveringsbane, faktisk mottaker og cutbackvalg. |
| principle_second_waves | resolveOpponentSetPiece, secondBallReleaseFor | Nedfall og andreball kan følges av separat kontrollert frigjøring. | Skille blokkert skudd, keeperretur og ny avslutning. |
| principle_defensive_blocks | resolveOwnPressAgainstOpponent, resolveDynamicDefensiveLine, resolveGameControlPhase | Press og linjer finnes i avgrensede scenarier. | Uavhengig pressaktivitet, blokkhøyde og kompakthet. |
| principle_collective_press | resolveOwnPressAgainstOpponent, resolveFirstDefenderDecision, resolveTurnoverTransition | Pressvalg og forsinkelse med sikring, avgrenset brudd. | Kontroller faktisk aktivering og avbrudd i flere scenarier. |
| principle_marking_and_line | resolveLeagueMarkingSystem, resolveDynamicDefensiveLine | Valgbart markeringssystem og dynamisk linjefunksjon. | Offsideøyeblikk og keeperdekning ikke bekreftet som regelhendelse. |
| principle_defend_final_third | resolveOpponentSwitchCrossSequence, resolveOpponentSetPiece | Forskyvning og boksdekning inngår i motstanderfaser. | Særskilt cutbackskjerm og kontroll etter klarering. |
| principle_transition_first_action | secondBallReleaseFor, resolveRegainCounterpress, resolveOpponentSelectiveTransition | Egen frigjøring etter andreball og motstanderens gjennombrudd/retain; ingen generell egen beslutning bekreftet. | Første prioritert: egen gjenvinning med dokumentert kontroll, rom og støtte, alternativ retain. |
| principle_counter_attack_patterns | resolveOpponentSelectiveTransition, resolveTurnoverTransition | Overgangstrussel og restdekning; ikke bekreftet eksplisitt lokalt 3v3/4v2. | Krev faktiske scenarioaktører og korridorer før modell. |
| principle_defensive_transition | resolveTurnoverTransition, resolveFirstDefenderDecision, resolveOwnPressAgainstOpponent | Balltap i oppspill gir tre terminalutfall; forsinkelse i avgrenset press. | Generaliser først etter konkrete inngangsdata, ikke ny parallell fase. |
| principle_rest_defence_structures | resolveTurnoverTransition, resolveRegainCounterpress, secondBallReleaseFor | Stoppere og midtbanedekning; avgrenset nytt tap etter gjenvinning. | 2–3/3–2 og restangrep krever faktisk oppgavefordeling. |
| principle_corner_attack_variants | resolveOpponentSetPiece | Funnet motstanderens dødballfase, ikke dokumentert eget variantvalg. | Kartlegg egen dødballhendelse og valgfri levering. |
| principle_corner_defence_roles | resolveOpponentSetPiece, resolveLeagueMarkingSystem | Boksdekning, keeper og nedfall i motstanderens dødballfase; markering i åpent spill. | Kontroller om markering faktisk brukes i dødballfasen; ikke anta det. |
| principle_free_kick_variants | resolveOpponentSetPiece | Generisk motstanderdødball, ingen dokumentert direkte/indirekte variant i denne funksjonen. | Regeltype, mur og faktisk levering før xG. |
| principle_restarts_penalty | resolveOpponentSetPiece, resolveHighPressBuildUp | Generiske igangsettings- og oppspillssituasjoner; ikke dokumentert eksplisitt regelmotor. | Kartlegg innkast, målspark og straffespark som hendelsestyper. |
| principle_back_four_systems | evaluateFormationMatchupVsOpponent, applyMatchPlanChange | Formasjonsmatchup og planendring. | Kontroller roller og faktisk fasestruktur, ikke bare formasjonstall. |
| principle_narrow_systems | evaluateFormationMatchupVsOpponent, applyMatchPlanChange | Formasjonssystem og planbytte, ikke bevist lokal diamantgeometri. | Kontroller breddeansvar og sentral tilgang. |
| principle_three_five_systems | evaluateFormationMatchupVsOpponent, resolveDynamicDefensiveLine | Formasjons- og linjemodeller. | Test vingbackhøyde og overtakelse ved tap. |
| principle_dynamic_matchups | applyMatchPlanChange, applyOpponentAdaptation, evaluateFormationMatchupVsOpponent | Planendringer og motstandertilpasning finnes. | Test oppgaveoverføring og motgrep før og etter endring. |
| principle_match_diagnosis | deriveTacticalChanceMoment, advanceMatchClock | Kampens faseutfall og forklarende annotering; ikke faktisk tracking. | Knytt diagnose til gjentatte observerbare hendelser. |
| principle_match_countermeasures | applyMatchPlanChange, applyOpponentAdaptation, resolveOwnPressAgainstOpponent | Managerendringer og motstanderens respons finnes. | Sammenlign konkret årsak og reversering uten ekstra xG. |
| principle_scoreline_risk | resolveFirstDefenderDecision, resolveGameControlPhase, applySubstitution | Stilling påvirker avgrenset forsinkelsesvalg og bytte. | Kontroller målsetting, tid og turneringskontekst bredere. |
| principle_substitutions_numbers | applySubstitution, applyMatchPlanChange | Bytte og rolleoppdatering finnes. MAX_SUBSTITUTIONS=3 i eksisterende modell. | Avklar konkurransens bytteregler, utvisning og lovlig spillerantall separat. |
| principle_match_observation | advanceMatchClock, deriveTacticalChanceMoment | Logg med simulerte hendelser, taktisk attribusjon er ikke observert tracking. | Registrer faktiske linjebrudd og mottak kun når tilstanden finnes. |
| principle_football_metrics | advanceMatchClock, deriveTacticalChanceMoment | Simulert xG og forklaring; ingen empirisk kalibrering etablert her. | Dokumenter definisjon og begrensninger, ikke omdøp heuristikk til målt data. |
| principle_opponent_analysis | createOpponentAnalysisPlan, applyOpponentAdaptation | Motstanderplan og justeringer finnes. | Kildeperiode, usikkerhet og faktisk kampobservasjon. |
| principle_analysis_training_transfer | createTrainingExerciseHypothesis | Øvelsesdesign gir hypotese; inspisert test krever ingen bonus/score/effect i hypotesen. | Overføring må måles i konkret oppgave, ikke ny automatisk attributtbonus. |
| principle_keeper_live_play | resolveOpponentSetPiece, resolveHighPressBuildUp | Keeper inngår i boksdekning og oppspill; egen live duell ikke etablert. | Kartlegg skuddgenerering og keeperbeslutning som samme hendelse. |
| principle_kickoff_dropped_ball | advanceMatchClock | Periodemotor funnet, ingen eksplisitt avspark/droppball-regel i inspisert klokke. | Undersøk restart- og regeltilstand før implementasjon. |

## Første arbeidspakke: egen offensiv overgang

Eksisterende motor har allerede `secondBallReleaseFor` med dokumenterte rollekrav, sentral frigjøring, alternativ kant og blokkert utvei. `resolveRegainCounterpress` kan avgjøre om laget beholder eller mister ballen igjen. `resolveOpponentSelectiveTransition` velger derimot gjennombrudd eller ballkontroll for dokumenterte motstanderprofiler. Før ny kode: finn en faktisk egen kontrollert gjenvinningshendelse og avklar hvilke opplysninger om rom og støtte den bærer. Ikke opprett en ny konkurrerende spesialistfase.

| Avsnitt | Konkret evidens | Begrensning |
|---|---|---|
| v2_regain_control | secondBallReleaseFor, resolveRegainCounterpress | Returkontroll og tap igjen finnes; generell restangrepsposisjon og løs ball versus kontroll ikke etablert. |
| v2_first_touch_transition | Ingen eksplisitt førsteberøring i de kontrollerte funksjonene | Krever relevant mottaks- og presscue, ikke antatt individuell teknikk. |
| v2_transition_window | resolveOpponentSelectiveTransition | Eksplisitt valg hos motstanderen, ikke generell egen overgang. |
| v2_transition_abort | secondBallReleaseFor, resolveOpponentSelectiveTransition | Blokkert sentral utvei kan gi bredt svar eller stopp; eget retain-valg må avgrenses og verifiseres. |

### Akseptansekriterier
- Samme inngangsdata og RNG, kjent gjennombruddstilgang gir kandidat til fremoverhandling.
- Stengt utvei eller manglende støtte gir kontroll/retain eller eksisterende fallback.
- Ukjent tilgang gir ingen ny bonus eller straff.
- Ett terminalt faseutfall; xG erstatter eksisterende effekt, aldri summeres.
- Gamle saves og ukjente motstanderprofiler beholder tidligere forløp.

Deretter: (2) lokalt kontringsovertall med eksplisitte scenarioaktører; (3) videre gjenvinningspress/fall; (4) dødballhendelser og regeltilstander; (5) avslutningsduell med keeper. Oppgavefordeling og posisjonsdata må være dokumentert eller eksplisitt simulert. Før implementasjon: sjekk mot nyeste main og eksisterende PR-er. Ikke bygg parallell motor.

## Begrensninger

- Testskript er identifisert, enkelte assertions inspisert, ikke kjørt i denne runden.
- Det er ikke gjennomført et uttømmende negativt søk etter alle mekanikker i hele repoet. "Ikke verifisert" er ikke "mangler definitivt".
- De 12 klubbkapitlene og 16 opprinnelige kanoniske prinsippene er ikke gjennomgått på nytt her.
- Full kildeverifikasjon og nettlesertest av boka er fortsatt separate oppgaver.
- De 146 nye avsnittene beholder pending i det autoritative avsnittsregisteret; denne kartleggingen er en egen arbeidsindeks.

Maskinlesbar kartlegging: [football-book-v2-engine-triage.json](football-book-v2-engine-triage.json).
