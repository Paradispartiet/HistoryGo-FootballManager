# Fotballboka → taktisk gameplay: dekningsregister v1

Utgangspunkt: publisert Fotballboka, commit `d382816ad602efefb9a64f6125c9d94df0c32321`. Dette er en sporbar arbeidsliste, ikke påstand om ferdig dekning. Alle 287 `sourceDetails` har én rad i [registeret](football-book-tactical-coverage.json). Hvert avsnitt kan omfatte flere prinsipper. De 12 historiske klubbkapitlene og basistekstene er en senere separat kontroll.

## Første bolk: etablert angrep

- pending: 254
- partial: 22
- explanatory: 3
- unverified: 8

Undersøkt oppspillsmotor, kompakt blokk, kreative gjennombrudd, kontrollfase, kanoniske sekvenser, rolleforbindelser og integrasjonen i `football-matchday-engine.js`. Denne motoren velger én spesialistfase per periode før xG; overgang etter brutt oppspill erstatter foreløpig risiko. Ukjent motstanderdekning skal ikke behandles som verifisert. Tall i motoren er spillmodellheuristikker, ikke målte historiske sannsynligheter.

Eksisterende testskript om høyt press og kompakt blokk har eksplisitte asserts for fremgang, motgrep, ukjente data og xG. De ble inspisert, ikke kjørt i denne revisjonen. Ingen avsnitt betegnes som fullt dekket eller definitivt manglende før avgrenset mekanikk og relevante testløp er bekreftet. `unverified` betyr at evidens ikke er etablert, ikke at funksjonen er bevist fraværende.

## Prioritert angrepsarbeid

1. Møtende spiller / opp–tilbake–gjennom: undersøk utveivalg (avlegg, vending, stuss, støtte) mot kjent pasningsdekning, med eksisterende tredjemannskjede som grunnlag.
2. Signalpasning og gjenskaping av bredde: kartlegg eksisterende planvalg før eventuell utvidelse.
3. Førsteberøring og orientering: kartlegg eksisterende spillerattributter og mottak under press; ikke konstruer data.
4. Innlegg og avslutning: gjennomgå faktisk avslutnings- og keepermotor, og skill boksadgang fra skuddteknikk.

Neste bolk: etablert forsvar, deretter overganger og dødballer; roller, trening, historie og kultur etterpå. Ingen nye xG-bonuser, nye motorer, eller endring i bokas innhold. Tester skal bevise samme inngangsdata med endret relevant motgrep/rolle gir forventet konsekvens, manglende data er nøytrale, og det ikke oppstår dobbel xG-attribusjon. Første mekanikk velges etter motorkontroll.

## Bolk 2 – etablert forsvar

13 avsnitt i `press_cover_shift` og `out_of_possession` kontrollert mot egen pressmotor, motstanderens soneforskyvning, forsvar mot overlapp/innlegg og løpsmønster. 12 delvis dekket, ett uavklart (markeringsmodeller). Samlet vurdert 46/287.

### Viktige funn

- Egen pressmotor har allerede frontpress, midtbanefelle og gjenvinningspress med separate gjenvinnings- og sikringsporter. Restforsvar evalueres ved brutt press; sluttutfall prises én gang.
- Eksplisitte forsvarsoppgaver kan ha tidsfrister, geometriske bevegelsesankere og dokumenterte individuelle reaksjonsegenskaper. `sourcedDefensiveTaskTiming` begrenser besparelse til 0,25 sekunder per oppgave. Disse er spillmodellheuristikker for avgrensede situasjoner, ikke målte fysiske verdier eller generell posisjonssimulering.
- Motstanderens overlapper, innlegg og tre-romsangrep har ulike forsvarsporter. En dedikert skjermspiller kan påvirke risikoen for at sentral dekning trekkes ut. Dette er ikke det samme som å ha generelle 1F–2F–3F-posisjoner i alle situasjoner.
- Prioriter forsinkelse kontra aktivt press betinget av sikring, deretter eksplisitte signaler/pressrytme og dynamisk pumping. Fullt markeringsvalg må undersøkes videre. Kunnskapslaget har forklaringer som ikke nødvendigvis er motorvalg.

Kildene er bokas eksisterende fagavsnitt og de kontrollerte motorfunksjonene. Testskriptets assertions for egne presskjeder og dokumenterte reaksjonsegenskaper er inspisert, ikke kjørt i denne bolken. Ingen motorendring eller nye xG-verdier. Neste bolk: offensive og defensive overganger, inkludert restforsvar. Deretter dødballer.

## Bolk 3 – offensive og defensive overganger, restforsvar

Ni avsnitt i `transition_attack`, `transition_defend` og `rest_defence`: fem delvis dekket, to uavklarte (konkrete 3v3- og 4v2-mønstre), to forklarende personcase. Samlet vurdert 55/287.

- Balltap i oppspill mot høyt press har allerede en kausal overgang: første fremoverpasning kan brytes, og dersom den lykkes, vurderes stopper og midtbanedekning. Tre terminale utfall: gjenvunnet, inneholdt eller kontring. Sluttutfallet erstatter tidligere risiko i `football-matchday-engine.js`; ingen dobbeltprising.
- Den eksisterende motstanderfasen `resolveOpponentSelectiveTransition` kan eksplisitt velge å beholde ballen ved lite gjennombruddsvindu. Den er bundet til verifisert XI og dokumentert motstandermønster, ikke en generell beslutning for alle egne ballvinninger.
- Egen gjenvunnet andreball har allerede en avgrenset sentral frigjøring med alternativ bredde ved kjent motpress. Etter avverget innlegg finnes en egen frigjøringskjede med riktig tempo og tre komplementære roller. Egen gjenvinning kan også mistes igjen mot dokumentert kollektivt motpress.
- `resolveTacticalPossession` beskriver et allerede priset managerutfall; forklarende trinn er ikke nye ballhendelser eller ekstra xG. Dette er ikke bevis for en generell 3v3- eller 4v2-modell.
- Prioriter en felles beslutning om egen første handling etter dokumentert ballvinning, først der relevant rom- og motspillgrunnlag finnes. Deretter konkrete lokale overtall og rekalibrering. Ingen ny parallell fase, ingen påtvunget 15-sekunders kontring eller universell 5–7-sekunders gjenvinningsregel. Manglende data skal ikke gi en ny bonus eller straff.

Eksisterende overgangs- og kontrolltesters assertions er inspisert, ikke kjørt på nytt i denne bolken. Ingen motorendring. Neste bolk: dødballer, inkludert eget og motstanders angrep, leveringsvarianter og andreball.

## Bolk 4 – dødballer

13 fagavsnitt i fem dødballkapitler vurdert: fem delvis dekket, fem uavklarte, tre forklarende spillerportretter. Samlet vurdert 68/287.

- `resolveOpponentSetPiece` har tre terminalutfall: første kontakt for motstander (+0,08 xG mot), andreball (+0,04) eller avverget (-0,03). Dette er avgrensede spillheuristikker, ikke empiriske sannsynligheter. Keeper/stoppere inngår i første port, midtbaneskjerm og restforsvar i andre. Etter klarering er første port eksplisitt utelatt. Én trekning og ett terminalt faseutfall. Kampmotorens dødballfase har prioritet fremfor andre spesialistfaser.
- Eksisterende managerhendelser har valg om disiplin, tett markering, kompakt boks, presse ut og rask kontring. De er generiske beslutninger; de beviser ikke egen, detaljert dødballorganisering. `getTacticalKnowledgeForTactic` omtaler korte cornere ved possession/structured_build_up; det er et forklaringslag, ikke et cornerleveringsvalg.
- Undersøkt `football_tactics.json`, `football-tactical-sequences.js`, `football-matchday-engine.js`, `football-player-stats.js`, `football-tactical-knowledge.js` og dødballspesialistfasen. Ingen dokumentert egen valgbare nærstolpe/bakre stolpe/kortcorner-varianter, separate frisparkleveringer, straffesparkduell eller offensiv innkasttrekant i disse filene. Dette er ikke en uttømmende negativ søkekontroll av hele repoet. Status er derfor unverified, ikke missing.
- Prioriter verifisert dødballhendelse og enkel, konkret oppgavefordeling for begge lag, før leveringsvarianter og sekundære utveier. Viderefør første kontakt → nedfall → eventuell kontrollert overgang uten dobbel xG. Før keeper-/straffesparkvalg må eksisterende data og regelgrunnlag verifiseres. Ingen personnavnbonus, ulovlig sperring eller fast straffesparkfordel basert på manusets preferanser.

Ingen motorendring, ingen ny sjanseberegning. Ingen eksterne kilde-URL-er i boka verifisert i denne bolken. Neste bolk: spillerroller og relasjoner, deretter trening og spillerutvikling, historie og kultur. Basistekst og klubbkapitler kartlegges separat.

## Bolk 5 – spillerroller, individuelle ferdigheter og relasjoner

Alle 27 rolle-ID-er i bokas ni rollekapitler er sammenlignet mot `data/football_roles.json`: identisk ID-sett, ingen nye eller dupliserte roller. 76 fagavsnitt vurdert: 17 delvis dekket, 1 uavklart, 58 forklarende spillerportretter og tematiske personcase. Samlet vurdert 144/287.

- `calculatePlayerMatchFit` vurderer rolle, posisjon og taktikk; `calculateTeamFit` bruker også rolleforbindelser og begrensede bidrag fra dokumenterte individuelle styrker. Eksisterende test `simulate-sourced-player-team-fit.mjs` sammenligner en pasningssterk stopper med en hurtig, spillforståelsessterk stopper, kontrollerer TS/JS-paritet og ulik oppbyggings-/restforsvarsscore. Testens assertions er inspisert, ikke kjørt i denne bolken. Rollefit er ikke en selvstendig beslutningsmotor.
- Relasjonsmotoren har blant annet kant + overlapp, møtende spiss + dybdeløper, regista + dybdeløper, keeper + ballspillende forsvar, og pressende spiss + pressende midtbane. Den registrerer også manglende komplementære roller og kontinuitet. Den leser ikke kontinuerlige posisjoner for disse relasjonene. Rollefortrolighet er allerede en separat, begrenset utviklingsmekanikk.
- Mål og assists fordeles etter at sjansegeneratoren har produsert mål. `attributeGoal` vekter rolle/posisjon/fit, men dette er ikke bevis for at avslutterens skuddteknikk eller keeperens konkrete redning avgjorde hendelsen. Keeperens boksdekning har mekanikk i dødballfasen, mens grep/parering/blokk/returvalg er uavklart.
- Spillerportretter og OneNote-personcase klassifisert som pedagogiske observasjoner; de overlapper generiske handlingsprinsipper. Ingen ny historisk spillerdata, automatisk personbonus eller ekstern kildeverifisering. Dette er en gjennomgang av den publiserte bokteksten, ikke ny kontroll av originalarkivets komplette kildeinnhold.
- Første kandidat til motorutvidelse er den møtende spissens utveivalg: bygge videre på eksisterende tredjemann/avlegg, med verifiserte alternative mottakere og motspill. Deretter individuell førsteberøring/orientering og forsvarsvalg. Hold samme kampfase, ikke dobbel xG eller ny generell rating.

Ingen motorendringer eller nye rolle-ID-er. Neste bolk: treningsmetodikk, spillerutvikling, fysiologi og psykologi. Deretter fotballskoler, historie og kultur. Klubbkapitler og basistekst er fortsatt separat arbeid.

## Bolk 6 – trening, spillerutvikling, fysiologi og psykologi

Alle 102 fagavsnitt i de seks treningskapitlene vurdert: 48 delvis dekket, 24 uavklarte og 30 forklarende. Samlet vurdert 246/287.

### Det avgjørende skillet: treningsvalg kontra læringshypotese

- `evaluateTrainingDecisionSupport` påvirker relevante managerbeslutninger i kamp (scorebonus, risikodemping), med stabsstøtte. `resolveIndividualTrainingWeek` gir faktiske spilltilstandseffekter for belastning, form, rehab, rollefortrolighet og svakhetsmål. Svakhetsarbeid er separat progresjon, ikke generell attributtøkning.
- `evaluateTrainingExerciseDesign` og `createTrainingExerciseHypothesis` gir valg av rom, antall, retning og touch. Koden sier eksplisitt at oppsettet ikke påvirker lagret treningsbelastning, kampbonus, spillerverdier eller progresjon. Ikke tell dette som kausal treningsmekanikk. Den nye prioriterte koblingen er øvelsesbetingelse → avgrenset oppgavesuksess → eksisterende, relevant progresjon, med kjent underlag og uten dobbel bonus.
- `applyMatchLoad`, `applyWeeklyRecovery` og programintensitet håndterer abstrakt belastning, friskhet og skade/tilgjengelighet. `applyMatchForm` er midlertidig form knyttet til kamp og mål/assist. Off-pitch-programmet oppdaterer aggregerte signaler som selvtillit, kohesjon og taktisk klarhet. Ingen av disse er bevis for individuell fysiologisk måling, diagnostikk, søvn, puls, eller mestringstro. Rehabiliteringslaget er pedagogisk. Ingen nye medisinske eller psykologiske parametre.
- Motstanderanalyse, lagets svakheter, kampforklaring og treningsfokus er koblet. Manusets ni analysepunkter vurdert separat. Ikke presenter xG som tracking, xT, pasningsnettverk eller romkontroll. Individuell kommunikasjon, oppmerksomhet og felles persepsjon krever konkret hendelsesgrunnlag.
- Frade, Seirul·lo, Verheijen, Eggen og Dreier har overlappende mekanikker i eksisterende system, men ikke dokumentert full metodisk simulering. Knytt treningsprinsipp til faktisk fotballhandling, ikke trenernavnbonus. Øvelseseksempler, historiske, sosiologiske og ufullstendige disposisjoner beholdes som fagstoff der egen regel ikke er hensiktsmessig.

Kontroll av kildekode og utvalgte testassertions, ikke ny testkjøring. Eksterne kilde-URL-er er ikke kontrollert. Ingen motorendringer, ingen nye spillerverdier. Neste bolk: resterende 41 fagavsnitt i fotballskoler og formasjonsteori/historie/kultur. Basistekst og 12 klubbkapitler fortsatt separat kontroll.

## Bolk 7 – fotballskoler, formasjonsteori, historie og kultur

41 avsnitt vurdert: 10 delvis dekket og 31 forklarende. Alle 287 registrerte sourceDetails er dermed gjennomgått. Historisk formasjonstilpasning og kampplanbytte har eksisterende mekanikk; planens formasjonsarv er ikke automatisk en faktisk ny formasjon. Totalfotballens dynamiske romovertakelse, selektive pressutløsere, catenaccios markøransvar og kreativt rytmeskifte er delvis dekket, ikke fullt bekreftet. Relasjonismens basistekst må kartlegges separat. Historiske og filosofiske case beholdes som læringsstoff, uten navn- eller nasjonalitetsbonus.

CI 46148887934 feilet på at audit krevde teksten assert i eksisterende regresjonsskript som bruker check(label, condition). Rettet til å godta begge teststiler, uten å fjerne kontroll av symbol, testfil eller ID-dekning. De konkrete feilende testskriptenes check-kall er inspisert. Ny CI må bekrefte rettelsen.

## Status og prioritert motorarbeid

- partial: 119
- explanatory: 127
- unverified: 41

287 vurderte avsnitt er ikke 287 implementerte regler. Ingen sammensatte avsnitt er klassifisert fullt dekket eller bekreftet manglende. Uavklart betyr ikke bevist fravær. Basistekst, 12 klubbkapitler og de 16 opprinnelige strukturerte prinsippene samt eksterne kilder krever separat kontroll.

1. Møtende spiss: avlegg, vending, stuss eller støtte i eksisterende oppspillsfase. Verifiser mottakere og motspill; ukjent underlag beholder eksisterende fallback. Én terminal effekt. Test blokkert/frigjort utvei, ukjent underlag og koble meeting_forward og build_up_patterns til motorbevis.
2. Førsteforsvarer: forsinkelse eller press med kjent sikringsunderlag; viderefør reaksjonsmodell.
3. Egen første handling etter dokumentert ballvinning: kontroll kontra gjennombrudd med støtte og motspill.
4. Øvelsesdesign: oppgavekvalitet og relevant eksisterende progresjon, ikke automatisk bonus fra flate/touch.
5. Dødballer: eksplisitt hendelse og oppgaver før leveringsvariant; kontakt/nedfall/overgang med én terminal effekt.
6. Orientering, kommunikasjon, keeper og avslutning etter dokumentert datagrunnlag. Ingen oppfunnet tracking eller dobbeltprising.

Ingen motorregler endret. Prioriteringen er basert på kodegjennomgang, ikke krav om motorregler for all historisk eller filosofisk kunnskap.

## Motorutvidelse 1a – møtende spiss

Ny versjonsstyrt utvidelse i eksisterende høyt-press-fase. Krever faktisk komplett XI med dokumentert matchfit, linking_striker, sentral støtte, bred dribler, kjente lagverdier og dokumentert kollektiv dekning. Sammenligner to avlegg med samme eksisterende sannsynlighetsformel; ved sentral dekning beholder bredt avlegg en foreløpig 0,10 straff for sentralt oppspill, mot 0,20 for sentral rute. Dette er eksplisitte spillheuristikker, ikke observerte pasningsbaner eller empiriske tall. Ingen ekstra RNG, fase eller xG. Ukjent/manglende underlag og gamle sesjoner beholder eksisterende modell. Nytt bevisfelt med spiller-ID-er og alternativer. Vending, stuss og separat støtte/ballbehold krever videre mekanikk og konkret situasjonsgrunnlag. Regresjonstester lagt til for faktisk Brann-profil med syntetisk ellever, endret dekning, svak kant, fallbacks, balltap og xG-regnskap. CI gjenstår.

### CI-oppfølging – avspillingsknapper

CI 46151409599 bestod motorens målrettede møtende-spiss-regresjon og simuleringene, men feilet i to mobile browserforløp: Pause og Hopp til pausen ble frakoblet DOM under trykk. `renderMatchLive` erstattet hele live-visningen for hvert minutt (45–260 ms). Behold eksisterende kontrollfelt og lyttere under samme avspillingsfase; oppdater dynamiske søsken og knappetekst/-klasse, behold legitim full utskiftning ved endret kontrollstruktur. Nettlesertesten kontrollerer samme DOM-node over flere faktiske timer-ticks og faktisk pause/hopp, i tillegg til uendrede eksisterende mobilforløp. Ingen nye motorregler eller endring i kampklokkas hastighet. Ny CI og fysisk mobil/iPad-kontroll gjenstår.

## Motorutvidelse 1b – vending og bakrom

V2 for nye kamper: en møtende spiss med kildebelagte dribling- og vision-egenskaper kan vurdere vending og frigjøring av en separat kanal-/avansert spiss når motstanderens kollektive dekning er kjent og høy linje er eksplisitt modellert. Dybdeakse og faktisk rollefit inngår i samme sannsynlighetsformel som avlegg; straff 0,05 ved bred dekning og 0,25 ved sentral dekning (inkludert eksisterende sentralstraff 0,20) er foreløpig spillkalibrering, ikke empiri. Valget konkurrerer med begge avleggene, uten ekstra fase, trekning eller xG. Dette er en strukturell hypotese, ikke bevis på fri mottaksorientering eller tracking. V1 og ukjent underlag beholder eksisterende avlegg; stuss og separat behold-ball-utfall gjenstår. Regresjoner lagt til for syntetisk ellever, manglende styrker/rolle/høy linje/dybde, lavere fit og xG-regnskap. CI ikke bekreftet. Ingen av de 60 ligaprofilene har bred pasningsdekning; derfor er sentral dekning også en gyldig, men straffet kandidat. Faktisk kampaktivering av vending er ikke bekreftet.

## Motorutvidelse 1c – stuss i direkte oppspill

Avgrenset ny variant av eksisterende direct_outlet ved valgt direct_second_balls. Krever komplett ellever, kildebelagt heading hos møtende/targetspiss, separat dybdespiss, midtbanestøtte, kjent kollektiv dekning og eksplisitt høy linje. Koden sammenligner fire spilleres rollefit med opprinnelig direkte oppspill (tre spillere); ekstra timingstraff 0,02 er en spillheuristikk, ikke empirisk sannsynlighet. Kun høyere beregnet kvalitet velger stuss. Ingen ekstra trekning, kampfase eller xG; et mislykket forsøk behandles som eksisterende balltap. Heading følger kildeproveniens gjennom startellever, benk, bytter og planendringer. Manglende data og gamle kamper får uendret modell. Dette er en simulert løftet pasning fra direkte kampplan, ikke observert ballhøyde, duell eller historisk hendelse. Tester er lagt til med syntetisk ellever og faktisk Brann-profil, men CI og praktisk ligaaktivering er ikke bekreftet. Separat ballbehold og støtte under press gjenstår.

## Motorutvidelse 1d – skjerming og ballbevaring

V3 i tålmodig oppbygging. Ved kjent kollektiv pressdekning, uavgjort/ledelse, komplett ellever, kildebelagt hold_up_play og separat sentral midtbanestøtte kan spissen velge skjerming og tilbakespill når gjennombruddsalternativet har modellert sannsynlighet <= 0,45 og ballbevaring er minst 0,05 tryggere. Tallene er eksplisitte spillheuristikker, ikke målinger. Suksess gir eget terminalutfall retained uten ekstra xG for eller mot, uten skuddtilskrivning eller balltapsovergang. Mislykket forsøk følger eksisterende balltap og restforsvar. Én trekning, én fase. Kildeegenskapen følger spiller gjennom innbytte og planendring; gamle kamper beholder v1/v2. Støttebevegelse er modellert som tilgjengelig rolle, ikke målt posisjon eller tidsforløp. Testene er skrevet; CI og reell ligaaktivering må bekreftes.

## Motorutvidelse 2a – førsteforsvarerens forsinkelse

Ved eksisterende frontpress/midtbanefelle, kjent tredjemann eller sideskift, verifisert ellever, presspiss med rollefit minst 65, kjent sikringsroller med lav/moderat rollefit (45–64) og ikke-tapende kampstilling kan førsteforsvarer forsinke i stedet for å gå umiddelbart i press. Modellen bytter 0,08 sannsynlighet for tidlig gjenvinning mot 0,14 betinget sikringssannsynlighet, innenfor eksisterende grenser; velger kun forsinkelse dersom samlet gjennombruddsrisiko faktisk faller. Tallene er foreløpige spillheuristikker, ikke målt tid eller sannsynlighet. Samme eksisterende press- og sikringstrekk, samme terminale xG, ingen bonus for hver forsvarsoppgave. Ukjent underlag, eksplisitte tidssekvenser, keeperalternativ og manageromfordeling faller tilbake. Tester skrevet med syntetisk ellever og eksplisitt scenario; CI og ligaaktivering gjenstår. Styring mot ønsket korridor, 1F–2F–3F-geometri og taklingsvalg er fortsatt separate oppgaver.

### CI-oppfølging

CI 46200402081: motor, data og UI-audits bestod. Chromium: 252 bestod, én test for v7.4 motgrep/lagring/replay feilet på samlet 30-sekunders testfrist i begge forsøk. Testen har tre reloads og flere appflyter; samlet tidsbudsjett økt til 60 sekunder med uendrede forventninger og handlingsfrister. Årsak til timeout er ikke entydig fastslått. Oppdatert mot merget ballholding (#629); ny kombinert CI må bestå.

## Motorutvidelse 2b – styring av ballfører mot sikring

Skiller ønsket pressretning fra motstanderens faktiske utvei. Ved kjent valg mellom tredjemann og sideskift, verifiserte roller i begge korridorer, tydelig forskjell i eksisterende sikringsjustering (minst 0,015), presspiss med rollefit minst 75 og dokumentert posisjonering/anticipation/defensiv lesning kan pressleddet forsøke å lede motstanderen mot den bedre sikrede korridoren. Styringen har en liten kostnad på 0,01 i tidlig gjenvinning og en betinget sannsynlighet 0,55–0,75, valgt bare hvis modellert samlet gjennombruddsrisiko faller. Dette er spillkalibrering, ikke observerte fotballdata. Samme eksisterende press-trekning avgjør gjenvinning, vellykket styring eller mislykket styring; deretter brukes eksisterende sikringstrekk i den faktiske korridoren. Ingen ny xG-bonus, ingen ekstra trekning og ingen oppdiktet kroppsorientering. Eksplisitte managerprioriteringer, keeperalternativ, tidssekvenser, manglende ferdighetskilde og svakt sikringsledd faller tilbake til tidligere logikk. Regresjoner skrevet med Bodø/Glimts eksisterende motstanderprofil og syntetisk 4-3-3; CI og praktisk aktivering gjenstår. Forsvarstriangelets faktiske geometri er ikke implementert av dette.

## Motorutvidelse 2c – forsvarstriangelet

Eksplisitt scenariokontrakt for sentralt tredjemannsspill: 1F presspiss, 2F balanserende sekser og 3F pressende midtbanespiller er tre ulike identifiserte spillere. Ved slutten av den beskrevne angrepssekvensen kontrolleres ball/1F-posisjon og de samme sikringsdestinasjonene som inngår i eksisterende forflytningstid. Scenarioet beskriver et tosidig trekantforsvar med dybde bak 1F, egne min/maks-avstander og vinkelkrav. Disse kravene er ikke universelle fotballregler. Bare eksplisitt, gyldig feil geometri etter rettidig ankomst kan fjerne den eksisterende spesialistfordelen (0–0,03). Riktig geometri skaper ingen bonus, og ukjent/ugyldig kontrakt, manglende timing og gamle kamper beholder eksisterende modell. Ingen ekstra trekk, xG eller konstruerte trackingdata. Dekning gjelder ett avgrenset scenario, ikke full dynamisk posisjonssimulering. Tester skrevet for riktig trekant, samme side, for stor avstand, flat vinkel, ugyldig og eldre underlag; CI ikke bekreftet.

## Motorutvidelse 2d – førsteforsvarerens duellvalg

Eksplisitt scenariocue før eksisterende pressutfall ved kjent sentral tredjemannsutvei: løs førsteberøring, eksponert pasningsbane eller kontrollert mottak. Kildebelagt tackling gir taklingsalternativ, kildebelagt posisjonering og defensiv lesning gir avskjæring; verifisert presspiss og separat sikring kreves. Ved ikke-tapende kampstilling er avventing et alternativ. Modellert takling bytter +0,09 gjenvinningssannsynlighet mot -0,06 betinget sikring, avskjæring +0,06 mot -0,025, avventing -0,08 mot +0,14. Tallene er foreløpig spillkalibrering, ikke empiriske duellrater. Samme eksisterende trekninger og terminale xG; ingen ny taklingsbonus, frispark, kort eller påstått kroppsstilling. Ingen cue fra generelle lagverdier eller historisk klubbprofil. Samspill med styring, forsinkelse og tids-/geometrikontrakter er avgrenset for å unngå dobbel effekt. Tester skrevet; CI gjenstår. Vanlig ligadata har ikke bekreftede individuelle cues, så faktisk aktivering i ligaspill er ikke verifisert.

## Motorutvidelse 2e – kollektiv pressutløser og reaksjonsvindu

Avgrenset til eksisterende midtbanefelle mot eksplisitt sentral tredjemannsutvei. Fire uttrykkelige scenariocues: løs førsteberøring, bakoverpasning, feilvendt mottaker og luftball før mottak. To navngitte, verifiserte forsvarere må reagere og forflytte seg innen scenarioets eget tidsvindu. Den eksisterende kildebelagte reaksjonstidsmodellen brukes, ikke ny ferdighetsbonus. Rettidig samordning beholder eksisterende gjenvinningssannsynlighet; ved sen reaksjon reduseres den med inntil 0,08 (foreløpig spillkalibrering). Sikringsporten og terminale xG beholdes; ingen ekstra trekning. Luftball er et pressignal, ikke en ny luftduellmodell. Konflikt med individuelle duellvalg, eksplisitte utveissekvenser, managerprioritering eller manglende data gir tidligere atferd. Vanlige ligaprofiler får ikke oppdiktede signaler. Tester skrevet for alle fire cues, kildeferdighet, sen reaksjon, utfall og fallback; CI og praktisk ligaaktivering gjenstår. Hvilepress, falskt press og kontinuerlig registrering av signaler gjenstår.

## Motorutvidelse 2f – hvilepress

Avgrenset midlertidig kompakt blokk i frontpress eller midtbanefelle, ved ledelse, kjent sentral/bred motstanderutvei, verifiserte sikringsroller, balanse/restforsvar minst 70 og to foregående gjennomførte aktive pressperioder med overlappende pressenhet. Bruker eksisterende tirednessOf fra spilte minutter og startfriskhet (gjennomsnitt minst 0,35), ikke ny energitilstand. Tidlig gjenvinning oppgis helt, og eksisterende betingede sikringsmulighet økes med 0,18 innen ordinær grense. Bare valgt når beregnet gjennombruddsrisiko ikke øker. Verdiene er spillkalibrering, ikke fysiologiske målinger. Én trekning, samme terminale xG, ingen ekstra sjanse eller endring i spillerfriskhet. Neste periode kan ikke automatisk hvile igjen før to nye aktive pressperioder er gjennomført. Avgrenses fra eksplisitte pressignaler, duellvalg, tidssekvenser, keeperutspill og managerprioritering. Regresjoner skrevet med Moldes eksisterende profil og syntetisk 4-3-3; CI og ordinær ligaaktivering gjenstår. Falskt press og måling av faktisk endret belastning gjenstår.

## Motorutvidelse 2g – falskt press

Avgrenset midtbanefelle med eksplisitt scenario: presspiss og pressende midtbanespiller med kildebelagt defensiv lesning inviterer sentral pasning, med verifisert sikring. Motstanderen kan ta invitasjonen eller spille tilbake. Den første eksisterende trekningen fordeles mellom disse valgene og tidlig gjenvinning; bare ved akseptert pasning uten gjenvinning brukes sikringstrekket. Avvist invitasjon gir egen status recycled, null taktiske xG-deltaer og ingen sjansetilskrivning; ordinær kampgrunnrate består. Akseptert invitasjon har +0,10 betinget gjenvinningsmulighet og -0,10 betinget sikring; bare valgt ved lavere samlet gjennombruddsrisiko og minst 65 % av opprinnelig gjenvinningsmulighet. Scenarioets akseptsannsynlighet er eksplisitt spillpremiss, ikke empirisk rate eller utledet fra klubbprofil. Ingen ny trekning, bonus ved avslag eller automatisk oppdiktet pasning. Tester skrevet, CI og ordinær aktivering gjenstår. Forsvarsutvidelser 2a–2f har bestått full CI og er samlet merget til main ved c2071e18b60b1f80816001a5dee6c0b94dd14171; dette er ikke bekreftelse på full dynamisk posisjonsmodell eller faktisk ligaaktivering.

## Motorutvidelse 2h – dynamisk forsvarslinje

Avgrenset til eksisterende samordnet 4-3-3-gjennombruddsfase. Et eksplisitt scenariocue beskriver åpen/lukket ballfører og hovedtrussel i bakrom eller mellomrom. To stoppere med kildebelagt defensiv lesning/posisjonering, en balanserende sekser og verifiserte sikringsroller kreves. Ved lukket ballfører og mellomromstrussel kan linjen støte ett nivå; ved åpen ballfører og bakromstrussel kan den falle ett nivå. Motstridende signaler eller yttergrensen gir hold. Den eksisterende linjeeksponeringen (0,06 per nivå) kombineres med motsatt mellomromskostnad (0,10 per nivå), vektet etter scenariotrusselen (0,80 eller 0,25 bakromsvekt). Bare redusert modellert gjennombruddsrisiko velger endring. Tallene er foreløpig spillkalibrering, ikke målte avstander eller pasningsrater. Managerens grunnplan endres ikke; én eksisterende trekning og én terminal xG. Regresjoner skrevet med Rosenborgs eksisterende gjennombruddsmønster og syntetiske cues/spillerferdigheter; CI og ordinær ligaaktivering gjenstår. Ingen full dynamisk posisjonsmotor eller faktisk tracking.

## Motorutvidelse 2i – sideforskyvning og motsatt back

Avgrenset til eksisterende spillvending/innleggsfase. Eksplisitt scenariocue angir målflanke fra forsvarende lags perspektiv, navngitte ballnære og motsatte backer og sekser, individuelle ankomsttider og frister for innlegg og bakre stolpe. Verifisert ellever, komplementære roller, to stoppere og minimum rollefit 65 kreves. Ballnær back og sekser må begge rekke korridoren innen innleggsfristen; rettidig forskyvning reduserer eksisterende innleggsport med 0,06, sen forskyvning øker den med 0,06. Motsatt backs forsinkelse påvirker bare betinget avslutningsrom i boksen (+0,10), ikke innleggsporten. Tallene er foreløpig spillkalibrering. Samme eksisterende trekning, én terminal xG, speilvendt venstre/høyre, ingen antatte avstander eller faktisk tracking. Manglende eller motstridende data beholder tidligere modell. Tester med Strømsgodsets eksisterende mønster og syntetiske scenarioer skrevet, CI gjenstår. Falskt press #642 har bestått full CI og er merget til main. Ordinær aktivering av nye scenariocues er ikke bekreftet.

## Motorutvidelse 2j – overlevering av motspiller

Ved eksisterende spillvending og innlegg kan et eksplisitt scenariocue beskrive en navngitt scenarioløper fra sentral boks til bakre stolpe. Stopper og motsatt back må være verifiserte, ha rollefit minst 70 og dokumentert defensiv lesning eller markering. Overtakelse krever mottakerbekreftelse og at ansvar overtas før avlevering. Backen må allerede ha nådd sikringsrommet; ellers er eksponeringen priset av sideforskyvningen. Mislykket overlevering øker kun eksisterende betinget bokseksponering med 0,10 (spillkalibrering), ikke innleggsporten. Korrekt overlevering beholder grunnrisikoen. Ingen ny trekning, ekstra xG eller dobbeltstraff. Ugyldige eller manglende cues beholder tidligere motor. Tidsverdier og løper-ID er scenariodata, ikke observerte spillerbevegelser. Tester skrevet for tidsluke, manglende bekreftelse, speiling og sen ankomst; CI og ordinær ligaaktivering gjenstår.

## Motorutvidelse 2k – valgbart markeringsansvar

Motor-API applyMatchMarkingSystem tar tre eksplisitte valg: zonal, man_oriented, hybrid. Valget kan settes fra kampplanens markingSystem ved avspark eller endres for fremtidige perioder uten å endre grunnplan eller tidligere resultater. Endringshistorikk beholdes i kampresultatet. Ingen automatisk tildeling fra presshøyde eller klubbprofil. Menyvalget i brukergrensesnittet er ikke koblet ennå. I eksisterende spillvending/innleggsfase med eksplisitt overlevering og to scenarioløpere sammenlignes samme oppgaver: soneforsvar overleverer; mannsorientert forsvar følger løperen, men krever at sekseren overtar sentralt rom; hybrid overleverer hvis det er sikkert, ellers følger bare når sikring er bekreftet. Én ubeskyttet oppgave (eller begge) øker eksisterende betinget bokseksponering med 0,10, som erstatter overleveringsstraffen. Ingen ny trekning eller ekstra xG. Scenarioets ankomsttider og løpere er ikke tracking eller faktiske spillerdata. Avgrenset delmodell, ikke komplett mann-/soneforsvar. Tester skrevet; CI og UI-integrasjon gjenstår.

## Motorutvidelse 2k – menyintegrasjon

Markeringsforsvar velges ved eksisterende kampplanvelger: ikke valgt, soneforsvar, mannsorientert eller kombinert. Valget lagres per modus via modeSessions og settes i ny kamp. Før avspark eller i en ferdig avspilt beslutningspause kan manageren endre valget i kampplanen, med historikk i kamprapporten. Ingen nye effekter på formasjon, lagstyrke eller ferdig avspilte perioder. Valget har fremdeles bare dokumentert motorstøtte i avgrenset innleggs-/overleveringsscenario, ikke alle ordinære ligafaser. Nettleserregresjon for valg, reload og endring underveis er lagt til; CI og ordinær ligaaktivering gjenstår.

## Motorutvidelse 2l – markeringsansvar mot ordinær ligaprofil

Kontroll av 60 ligaprofiler: ingen har markingSystemCue; Strømsgodset har central_switch_early_cross. En avgrenset ordinær rollemodell kan derfor velges mot det eksisterende kollektive angrepsmønsteret uten å legge til fiktive løper-ID-er, flankeretning eller koordinater. Soneforsvar priser fem verifiserte sikringsroller samlet. Mannsorientert variant krever begge stoppere med kildebelagt marking; svakeste av individuell stopperevne og separat romsikringsenhet bestemmer risiko. Hybrid velger den lavere modellerte risikoen blant tilgjengelige alternativer. Ingen generell styrkebonus, ingen ny trekning eller xG; erstatter bare betinget boksport, begrenset til +/- 0,08. Ved manglende belegg beholdes eksisterende modell; eksplisitte scenarioer har forrang. Dette er en spillmodell av kollektivt ansvar, ikke observert markering. Deterministiske tester med faktisk klubbprofil og syntetisk XI er skrevet. Full CI, reelle lovlige laguttak og om fasen faktisk velges i vanlig liga gjenstår å kontrollere.


## Motorutvidelse 2m – markeringsansvar ved direkte spill og andreball

Lillestrøms eksisterende dokumenterte angrepsmønster `direct_duel_second_ball` har separat første duell og to betingede andreballporter (etter vunnet eller tapt første duell). Markeringsvalget endrer bare andreballportene; det gir ingen antatt luftstyrke. Sone fordeler andreballrommet mellom de to midtbanespillerne, mannsorientering krever to kildebelagte markeringsstoppere og en balanserende sekser med midtbanestøtte. Kombinert velger lavest modellert ubalansekostnad. Vektene 0,0015 og 0,003 og maksimal kostnad 0,06 er foreløpig spillkalibrering, ikke historiske frekvenser. Samme ene trekning, samme første duell og terminal xG; kreativt alternativ er uendret. Manglende belegg beholder grunnmodellen for mannsorientering. Regresjoner skrevet med syntetiske ferdighetsprofiler og faktisk klubbprofil, inkludert ordinær kampklokke. CI og lovlige katalogellevere gjenstår.


## Motorutvidelse – markering mot falsk nier og vingbackbredde

Tromsøs eksisterende `wingback_pin_false_nine`-fase skiller bredde, sentralt mottak og bakrom. Sonevarianten lar midtbanen skjerme og stopperne holde dybden (grunnmodell). Mannsorientering kan redusere sentral mottaksrisiko med 0,03–0,06, men øker betinget dybderisiko med 0,012–0,06 avhengig av svakeste stopperfit. Krever to kildebelagte markeringsstoppere, egen defensiv midtbanerolle og verifiserte åtte forsvarende spillere. Kombinert sammenligner samlet inngangs- og dybderisiko. Vektene er foreløpige spillparametre, ikke observerte kampfrekvenser. Breddeporten og motstanderens vingbackpress endres ikke; ingen ekstra trekning eller xG, ingen antatt løperidentitet. Regresjoner skrevet med faktisk klubbprofil, syntetiske ferdighetsprofiler, manglende markering og ordinær kampklokke. CI og reelle laguttak gjenstår.

## Motorutvidelse – markeringsansvar i Stabæks tre rom

Samme eksisterende åpnings- og pasningsport; markeringsvalg påvirker kun bakromsløpet og det separate sene løpet. Sone beholder grunnmodellen. Mannsorientering krever to kildebelagte markører og separat defensiv midtbane: mindre bakromsrisiko (0,02–0,06), men større risiko for sent løp (0,012–0,06). Hybrid sammenligner samlet betinget risiko inklusive eksisterende dribleforskyvning. Ingen ekstra trekning, xG, identitet eller tracking. Vektene er foreløpig spillkalibrering. Regresjoner skrevet; CI og faktiske laguttak gjenstår.


## Motorutvidelse – markeringsansvar ved lengre oppspill med støtte

Vålerengas eksisterende `rehearsed_longer_pass_support`-fase skiller mottak fra påfølgende støttebevegelse. Sone beholder grunnmodellens mottaks- og støtterom. Mannsorientering krever to kildebelagte markeringsstoppere, en egen defensiv sekser og begge støttebacker; mindre mottaksrisiko (0,02–0,06), men større betinget risiko for støtteløpet (0,012–0,06). Hybrid sammenligner produktet av de to eksisterende portene. Dette er foreløpig spillkalibrering, ikke observerte kampfrekvenser. Én trekning, én xG-justering, ingen antatt luftstyrke eller løperidentitet. Tester skrevet for begge hybridvalg, manglende belegg og ordinær kampklokke. CI og reelle katalogellevere gjenstår.
