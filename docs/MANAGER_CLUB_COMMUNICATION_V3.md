# Klubbkommunikasjon v3

Klubbkommunikasjon v3 gjør hver mail til en inngang til managerarbeid, ikke bare en forklaring etter at valget er tatt.

## Dokumentkontrakt

Hver kuraterte mail har:

1. konkret avsender, tidspunkt, emne og registrert situasjon;
2. brødtekst og eksisterende fakta fra save-staten;
3. **Situasjonen**, **Hva det betyr**, **Managerspørsmålet** og **Se etter**;
4. minst to presise arbeidslenker når to relevante steg finnes.

Lenkene bruker det eksisterende SPA-skallet. De åpner riktig hoved- eller underflate og flytter tastaturfokus til et konkret, synlig mål. Eksempler er kontrollen for individuell oppfølging, belastningssignalet på treningsdagen, kampforberedelsen, lagets system og etterkampanalysen. Skjulte legacy-steg er ikke gyldige lenkemål.

## Fotballfaglig kvalitet

Mailen skal binde sammen:

```text
situasjon → betydning → managerspørsmål → observerbar atferd → arbeidsflate
```

Den skal ikke avslutte resonnementet for manageren. Den skal beskrive hva staten faktisk viser, skille observasjon fra antakelse og gi et spørsmål som kan prøves i trening eller kamp.

## Sannhetskilder og grenser

`src/football-club-communication.js` er fortsatt et deterministisk presentasjonslag over eksisterende kamp, terminliste, trening, condition, analyseplan, stab og innbokssignaler.

V3 introduserer:

- ingen ny localStorage-nøkkel;
- ingen ny mail-, trenings-, kamp- eller konsekvensmotor;
- ingen ny score eller skjult bonus;
- ingen progresjon ved lesing eller lenkeklikk.

Eksisterende svarvalg sendes fortsatt til sin opprinnelige innboksmotor. Lesestatus bruker eksisterende save-state.

## Permanente porter

Audit, simulering og browservern låser:

- fireleddet managerveiledning i kuraterte og eldre signaler;
- minst to gyldige og dedupliserte arbeidslenker i kuraterte mailer;
- presise `focusId`-mål;
- faktisk navigasjon og fokus i browser;
- uendret fase og øvrige mailer etter lesing;
- mobil uten overflow og WCAG 2 A/AA.

`MANAGER_CLUB_COMMUNICATION_V2.md` beskriver den historiske overgangen fra parallell innboks til kalenderhendelser. Dette dokumentet er canonical for den synlige mailopplevelsen.


## Utvidelse: hendelsesstyrt innboks

En e-post skal normalt være en følge av en registrert spillhendelse eller en faktisk tilstand. Ukefasen alene er ikke tilstrekkelig. Velkomst ved manageransettelse og praktiske beskjeder om faktiske terminfestede kamper er legitime unntak fra kravet om en endret verdi.

| Utløser | Avsender | Innhold og handling |
| --- | --- | --- |
| Belastning/skadefare passerer varselgrense | Medisinsk apparat | Vurdering av øktbelastning, svar med eksisterende effekter |
| Kritisk belastning/skaderisiko | Medisinsk apparat | Tydeligere anbefaling, ingen oppdiktet individuell diagnose |
| Styrepress | Styret | Forespørsel om sportslig retning |
| Kritisk styre-/forventningspress | Styret | Mer presserende forespørsel om plan |
| Mediepress | Presseansvarlig | Avklaring av kommunikasjon |
| Høyt mediepress | Presseansvarlig | Valg om å skjerme gruppen eller plassere ansvar |
| Lav moral/samhold eller frustrasjon | Lagkaptein | Garderobesignal, med valgmuligheter |
| Lav taktisk klarhet | Assistenttrener | Konkrete råd om systemtilvenning |
| Registrert seier | Assistenttrener | Oppfølging av resultatet og spillergruppen |
| Registrert tap | Assistenttrener | Vurdering av reaksjon og kampanalyse |
| Registrert uavgjort | Assistenttrener | Informasjon og råd uten krav om svar |

Meldinger klassifiseres som beslutning, råd eller informasjon. Svaret skal aldri kunne utløse samme spilleffekt to ganger. En vedvarende terskeltilstand skal ikke utløse ny melding ved hver rendering. Ny episode kan sendes etter at signalet har opphørt og deretter blitt aktivt igjen. Kamp-ID dedupliseres også etter arkivering. Hendelsestråder lagrer leveringsuke og leveringsdag i det eksisterende innboksskjemaet; eldre lagringer uten disse feltene er kompatible. Tidspunktet skal ikke flyttes når uka går videre.

Dette er en avgrenset utvidelse av de eksisterende motorene, ikke en ny simulering. Fullt hendelsesarkiv for alle kuraterte kalendermailer og spillerindividuelle skadeforløp krever videre arbeid. Ingen konstruerte skader, presseoppslag, kontrakter eller overgangstilbud skal introduseres.


### Individuell spillerkorrespondanse og historikk

Innboksens eksisterende save-state har nå et passivt observasjonsregister per spiller-ID. Det sammenligner registrert skadefravær, belastningsnivå og form med forrige observerte tilstand. Det oppretter ingen skader, gir ingen bonus og endrer ikke spillerens form. Følgende scenarioer har egne, komplette meldingstekster:

- registrert skade og fraværsestimat;
- kortere skadefravær;
- forlenget skadefravær;
- avsluttet registrert skadefravær (ikke garanti for full kampklarhet);
- forhøyet belastning;
- kritisk belastning;
- tilbake under belastningsgrensen;
- storform etter ny kampdeltakelse;
- svak form etter ny kampdeltakelse.

En skadeepisode har felles samtale-ID og hver mail en egen stabil meldings-ID. En ny skade etter avsluttet skadefravær starter en ny samtale. Manglende spillere eller manglende skadefelt er ikke bevis på friskmelding. Tilstandsbrev under aktiv skade undertrykkes for å redusere støy. Ingen melding for uendret observasjon, og ingen formmail uten faktisk ny kampdeltakelse. Belastningstersklene 50 og 70 samt formgrensene ±2 samsvarer med eksisterende condition-motor.

Den tidligere 40-trådersgrensen er fjernet for leverte hendelsesmailer. Arkivet viser også leste informasjonsmeldinger og besvarte tråder, med registrert leveringsuke og dag. Arkiverte beslutninger kan ikke utføres igjen. Valgloggen er fortsatt en separat, begrenset logg; dette begrenser ikke antall lagrede hendelsesmailer. Kuraterte kalendermailer har fremdeles dynamisk innhold og er ikke omfattet av full historikk ennå.


### Kampbasert garderobe og prestasjoner

Ved opprettelse av ligakamp fryses startelleveren, roller, benk og registrert skadetilgjengelighet i `clubMailSelection`. Når oppgjøret faktisk fullføres, følger denne kopien resultatet. Innboksmotoren sammenholder utvalget med faktiske kampminutter og registrerte mål/målgivende. Senere laguttak, forhåndsvisning, avbrutt kamp eller ufullstendig rapport skal ikke skape en spillerhenvendelse.

| Utløser | Mail |
| --- | --- |
| Minst seks starter på rad, deretter seks tilgjengelige kamper uten spilletid; minst 20 kamper siden forrige slikt varsel | Sjeldent råd med lav prioritet om å avklare spillerens rolle |
| Minst 30 spilte minutter etter en periode som faktisk utløste et varsel | Valgfri, lavprioritert oppfølging av tilbakekomst |
| Ny spilt startrolle etter minst to starter, med kjent forrige rolle | Assistentens rolleoppfølging |
| To registrerte mål | Prestasjonsrapport |
| Tre eller flere registrerte mål | Egen prestasjonsrapport |
| Ett mål etter innbytte | Rapport om innbytterbidrag |
| Minst to målgivende (uten høyere prioritert målvariant) | Rapport om skapende bidrag |

Dette er varslingsregler for korrespondanse, ikke sportslige krav om å starte en spiller. Skadefravær, ukjent kampgrunnlag og spillere som ikke finnes i kampens utvalg bryter observasjonsrekken. En navngitt spiller blir ikke tillagt misnøye, holdninger eller ønsker uten individuell evidens. Derfor er dette foreløpig assistentens faglige vurderinger, ikke fiktive klager fra spilleren. Meldings-ID er unik per spiller, kamp og hendelse. Benking og retur deler samtale-ID. Eksisterende save uten snapshot skal ikke retroaktivt produsere disse brevene. Ingen ny kamp-, moral- eller rollemodell er introdusert.

Vanlig rotasjon skal ikke generere korrespondanse om spilletid. Varslet kommer maksimalt én gang per sammenhengende fraværsperiode, og gjentatte varsler for samme spiller har en sperre på 20 observerte kamper så lenge spillerens observasjonsrekke er bevart. Et kort innhopp utløser ingen oppfølgingsmail. Tersklene er valgte produktinnstillinger, ikke fotballfaglige fasitverdier.


### Presse og supporterkommunikasjon

Presseansvarlig kan gi råd om klubbens eksterne kommunikasjon etter følgende dokumenterte ligahendelser:

| Utløser | Mail |
| --- | --- |
| Seier med minst fire måls margin | Nøktern omtale av storseier |
| Tap med minst fire måls margin | Kommunikasjon etter klart tap |
| Seks seire på rad | Positiv resultatrekke |
| Åtte kamper uten tap | Ubeseiret rekke |
| Seks kamper uten seier, minst tre tap, uten vesentlig avvik fra sesongmålet eller høyt mediepress | Rolig kommunikasjon i motbakke |
| Seier etter minst seks kamper uten seier | Oppfølging av vendepunkt |

Alle seks variantene er frivillige, lavprioriterte råd. Maksimalt én slik mail per seks spilte seriekamper, hver variant maksimalt én gang per sesong. Nye styrebrev har forrang i samme serierunde; eksisterende høytrykksrespons i mediemotoren har også forrang. Scorebaserte mailer krever at ferdigspilt kamp har samme sesong-ID og serierunde som tabellgrunnlaget. Ingen konstruert omtale i aviser, supporterklager, rivaloppgjør, tilskuertall eller presseforespørsler. Egne supporterreaksjoner og rivalbrev krever eksplisitte data fra en fremtidig eller eksisterende dokumentert motor.


### Speiding og troppsendringer

I aktiv liga sammenlignes den autoritative spillerpoolen og den valgte troppen med en lagret observasjon. Første observasjon og sesongskifte etablerer kun baseline. Nye navn er faktisk tilgjengelige i poolen; mailen lover aldri signering, kontrakt, overgangsbud eller fullført speideroppdrag.

| Hendelse | Mail |
| --- | --- |
| Nye tilgjengelige spillere utenfor troppen | Samlet speiderrapport |
| Ny naturlig keeper ved utilstrekkelig keeperdekning | Tilpasset speiderrapport |
| Fra minst to til færre enn to naturlige keepere | Råd om keeperdekning |
| Keeperdekning gjenopprettet etter tidligere varsel | Oppfølging |
| Valgt tropp faller under spillets registrerte minimum | Administrativ status |
| Troppen oppfyller minimum igjen etter tidligere varsel | Oppfølging |

Nye spillerfunn begrenses til én rapport per to spilluker. Funn som undertrykkes av sperren blir ikke ettersendt automatisk. Samme navn oppdages ikke på nytt når det returnerer til poolen. Gjentatte endringer i troppsdekningen har to ukers sperre; umiddelbar omgjøring gir ingen returmail. Vanlige troppsbytter er stille. Ingen av disse meldingene endrer troppen eller krever svar. Faktiske speideroppdrag eller kontraktsforhandlinger krever egne registrerte hendelser før mail kan opprettes.


### Trenerstab og gjennomførte treningsmilepæler

En faktisk ny stabsansettelse i aktiv liga gir én administrativ bekreftelse. Det sendes ikke mail bare fordi en trener blir tilgjengelig, og ingen kontraktsvilkår eller nye mekaniske effekter konstrueres.

Ved oppgjør av en fullført individuell treningsuke sammenlignes de faktiske før- og etterverdiene i rollefortrolighets- og svakhetsmotoren. Rollefortrolighet kan gi rapport når den passerer 55 eller 80. Målrettet svakhetsarbeid kan gi rapport ved 50 eller 80. Flere slike milepæler samme uke samles i én mail. De samme milepælene per spiller og mål gjentas ikke ved senere tilbakegang og ny passering. En planlagt økt, liten fremgang, uendret tilstand eller manglende spiller-/måldata gir ingen mail. Mailene har lav prioritet, krever ikke svar og endrer ingen sportslige verdier. En separat treningsmotor er ikke innført.


### Taktiske rapporter etter faktisk kamp

Kampanalysen kan gi sjeldne ekstramailer om betydelig positiv eller negativ planendring, tre positivt eller negativt vurderte managergrep, seier/tap som spriker med registrert skudd-xG, samt dokumentert støtte fra trening. Gjentakende profilråd krever tre sammenhengende kamper med samme formasjon og samme svakeste profilområde under 50; dette er en modellvurdering, ikke bevis på en konkret feilhandling. Skudd-xG må komme fra sampledShotXg, ikke kampmotorens opportunity budget. Hver taktisk variant sendes maksimalt én gang per sesong, med minst fem kamper mellom rapporter. Styre- og pressemail har forrang ved samtidig utløsning. Ingen av rapportene endrer kampresultat eller krever svar. Manglende eller eldre kampdata gir ingen ny rapport.


### Meldingsøkonomi i aktiv liga

Den aktive ligainnboksen bruker en separat leveringspolicy. Generelle programforslag og stabsråd forblir tilgjengelige i sine fagflater, uten en parallell e-post. Ordinære kampreaksjoner vises gjennom kampanalysen; valgbasert ekstra kampmail krever minst fire måls differanse eller tre strake tap, og minst seks runder siden forrige slike mail. Generelle bekymringer grupperes per avsenderfamilie, med to spillukers sperre for medisinsk belastning og fire for øvrige familier ved nye ordinære episoder. Ubesvart sak undertrykker parallell beslutning om samme tema. Kritisk eskalering kan likevel sendes; foreldet lavere beslutning arkiveres uten å miste teksten eller historikken. Individuelle skadebrev og øvrige eksplisitte hendelsesrapporter har egne regler og omfattes ikke av dette generelle filteret.

Syntetisk før/etter-test: 30 uker, seks faser per uke, samme konstruerte tilstand og kampresultater. Hendelsestråder i motoren, ikke alle UI-/kalendermeldinger:

| Scenario | Tidligere leveringsregler | Ny policy, ubesvart | Ny policy, alle valg besvart |
| --- | ---: | ---: | ---: |
| Rolig | 31 | 0 | 0 |
| Sterk resultatrekke | 34 | 3 | 3 |
| Svingende belastning og press | 510 | 5 | 47 |
| Vedvarende krise | 633 | 13 | 13 |

Dette er stresstester av varslingsregler, ikke en end-to-end simulering av en realistisk karriere; valgeffekter føres ikke tilbake til de konstruerte tilstandene. Kalenderens dynamiske mailer og faktisk brukeropplevelse må måles separat. 133 av 133 kontroller i scenariodel 12–19 besto i separat JavaScript-kjøring med grenens faktiske innboksmotor. Full CI og nettleserintegrasjon gjenstår.


### FM 5.0 – kompakt innboks

I ligamodus samles registrerte hendelsesmailer etter samtale-ID, sortert etter siste kjente leveringsuke og dag. Mappene Innboks, Uleste, Krever svar, Arkiv og Alle bruker én felles meldingsindeks. Søk omfatter også eldre meldingstekster i en samtale. Åpning markerer samtalens uleste brev som lest, men utfører aldri et svarvalg. Leste og besvarte brev blir i innboksen til eksplisitt arkivering; en samtale går til Arkiv når alle dens hendelsesbrev er arkivert. Arkiverte svar kan fremdeles leses. Maksimalt 50 samtaler vises om gangen med utvidbar liste, uten å begrense lagringen. Mobil viser liste eller leser, større skjermer viser begge. Eldre statiske katalogbrev har foreløpig ikke egen registrert leveringsdato eller eksplisitt arkivering. Kalenderens dynamiske brev må fortsatt få egen permanent leveringshistorikk før de kan regnes som fullstendig samkjørt med innboksen.

144 av 144 separate kontroller i scenariodel 12–20 besto med kode hentet fra utviklingsgrenen. Nettlesertester er tilpasset, men full CI og faktisk nettleserverifisering gjenstår.


## FM 6.7 – individuell rolle- og spilletidsoppfølging

Eksisterende sjeldne, kampbaserte assistentmeldinger om spilletid og faktisk rolleendring får to frivillige planvalg. Valgene lagres i eksisterende innboks, men endrer ikke laguttak, minutter, moral eller skader. En senere registrert retur eller rolleendring kan sitere det tidligere daterte planvalget for samme spiller og samtale. Ingen ekstra meldinger oppstår av selve valget, og spillerens tanker eller ønsker tillegges ikke uten grunnlag. Gamle udaterte valg gir ingen oppdiktet tidsrekkefølge. Dette er individuell korrespondanse via assistenttreneren, ikke en ferdig simulering av direkte spillersamtaler.


## FM 6.8 – direkte spillersamtaler, første pilot

Tre eksisterende individuelle kamphendelser (langvarig mangel på spilletid, faktisk rolleendring og vesentlig retur) kan vise en tydelig merket simulert spillersamtale i samme melding. Spilleridentiteten kommer fra det registrerte kamputvalget. Den simulerte replikkvekslingen bruker eksisterende frivillige valg, er deterministisk og lesbar etter lagring, og gjør ingen påstander om den virkelige personen. Ingen nye automatiske meldinger, skjulte spilleffekter, kontraktsløfter eller automatisk endring av laguttak. Eldre meldinger uten lagret spilleridentitet forblir ordinære assistentrapporter.


## FM 6.8.1 – samordnet spillerdialog

Spilletids- og rollehendelser får et tredje frivillig planvalg med egen simulert replikk. Eksisterende svar-ID-er og daterte referanser bevares. En ubesvart plan arkiveres ved en ny, strengt senere dokumentert retur eller rolleendring i samme sesong og spillersamtale. Besvarte planer, udaterte meldinger og andre spilleres korrespondanse bevares. Arkiverte valg kan ikke brukes. Ingen nye spilleffekter eller meldingsutløsere. Den eldre parallelle PR #877 har ytterligere funksjoner som ikke inngår i denne pakken; den må ikke flettes ukritisk. Ti nye simuleringskontroller, CI avventes.


## FM 6.9 – individuell simulert spillerpersonlighet (pilot)

En versjonert, deterministisk profil med åtte simulerte egenskaper beregnes fra spillerens stabile ID. Verdiene (25–75) er kun fiktive spillparametre, ikke dokumenterte egenskaper ved historiske eller nålevende personer. Ambisjon, profesjonalitet, tålmodighet, selvtillit, lojalitet, spilletidsbehov, kritikk-toleranse og motstandskraft har egne verdier. Fire egenskaper brukes i denne piloten til syv situasjonsbestemte dialogvarianter (spilletidsbehov og tålmodighet, selvtillit, motstandskraft); øvrige er foreløpig passive. Nye samtaler lagrer profilversjon 1, eldre og ukjente versjoner beholder standarddialogen. Ingen rå personlighetstall i meldingsleseren, ingen skjulte spilleffekter, ingen endring av meldingsutløsere, ingen endring av kampmotor eller laguttak. 611 separate funksjonskontroller av modellens kode besto; 15 integrasjonskontroller er lagt inn i eksisterende sim:inbox. Full CI og nettleserverifisering gjenstår. Denne pakken er atskilt fra eldre #878 om stabsstemmer.


## FM 7.0 – tillit til manageren (simulert pilot)

Tillit er foreløpig en fiktiv kommunikasjonsindikator, ikke en psykologisk vurdering eller bevis på at et løfte ble oppfylt. Den begynner på 50 og øker med fem per unik fullført oppfølgingssyklus, maksimalt 80. En syklus krever et gyldig datert managersvar, en senere uavhengig registrert retur/rolleendring med eksakt referanse til svaret, og et faktisk datert svar på oppfølgingen. Alle ledd gjelder samme spiller, samtale og sesong. Like datoer uten sikker rekkefølge, duplikater og manglende svar teller ikke. Nye samtaler lagrer kun tillitsbåndet ved levering; historisk ordlyd endres ikke, og tall vises ikke i meldingsleseren. Ingen automatisk lagendring, påvirkning på kampmotor, nye meldingsutløsere eller straff for benking. Negativ tillit, konkrete løfter og flersesongminne krever egne modeller. 412 separate modellkontroller besto; 16 nye sim:inbox-kontroller avventer full CI. Bygger på #898 og er atskilt fra eldre stabs-PR #878.


## FM 7.1 – konkrete spilletidsløfter (pilot)

En datert individuell ligamelding om spilletid tilbyr et eksplisitt frivillig løfte: minst 30 minutter samlet i de neste tre kampene der spilleren er dokumentert tilgjengelig. Andre planvalg er fortsatt ikke løfter. Ett aktivt løfte per spiller og sesong. Bare senere, unike og daterte kamper med fullstendig kamputvalg og gyldige minuttrapporter teller; skadefravær og ukjent status teller ikke. Ved 30 minutter oppfylles løftet, ellers brytes det etter tre tellende kamper. Uavklarte løfter ved sesongskifte utløper uten straff. En avsluttet tellende syklus gir én faktabasert assistentmelding. Fremtidige spillersamtaler kan få endret tillitsbånd: +3 for oppfylt løfte, -5 eller -8 ved brudd, avhengig av fiktiv tålmodighet. Dette er simulerte spillverdier, ikke vurderinger av virkelige personer. Ingen automatisk endring av laguttak eller kampmotor; ingen retroaktiv omskriving av dialog. 3 094 separate modellkontroller besto; 19 integrasjonskontroller er lagt til, men full CI og nettleserverifisering gjenstår. Løfter om posisjon og individuell trening, overganger og flersesongrelasjoner inngår ikke i piloten.


## FM 7.2 – motivasjon og tilfredshet (simulert pilot)

Modellen skiller motivasjon fra tilfredshet. Den bruker opptil fem siste daterte, unike kamper hvor spilleren var tilgjengelig, faktisk registrert spilletid, simulert spilletidsbehov og tålmodighet, samt tillit inkludert avklarte løfter. Profesjonalitet, ambisjon og motstandskraft påvirker motivasjon separat. Før tre observasjoner gis ikke et kvalitativt tilfredshetssignal. Manglende kamputvalg, skadefravær, duplikater og usikker tidsrekkefølge teller ikke; historikken starter på nytt ved sesongskifte. Nye spillersamtaler kan få en simulert bekymret eller tilfreds replikk, med lagret tilstand ved levering. Ingen tall eksponeres i dialogen, ingen nye meldingsutløsere eller kamp-/treningspåvirkning. Dette er fiktive spillverdier, ikke beskrivelser av virkelige spillere. 6 011 separate modellkontroller besto etter korrigert testforventning; 16 integrasjonskontroller avventer CI. Lagresultater, treningsbelastning og sportslig utvikling er ikke integrert i denne piloten.


## FM 7.3 – sportslige spillerrelasjoner (pilot)

Relasjonsmotoren teller dokumenterte felles starter i opptil ti siste unike, daterte kamper i sesongen. Identitet og navn hentes fra kamputvalget; starterne må ha gyldige registrerte minutter og være tilgjengelige. Felles starter er symmetriske, og teller aldri som bevis på vennskap, konflikt, respekt eller faktisk kvalitet på samspillet. Tre felles starter gir et fortrolighetsgrunnlag; seks gir etablert felles erfaring. En ny individuell rolleendringsmelding kan lagre kontekst om lagkameraten med flest felles starter, uten å endre tidligere samtaler. Ingen automatisk laguttaks-, trenings- eller kampmotoreffekt, ingen nye meldingsutløsere. 7 175 separate modellkontroller besto, inkludert 1 024 sekvenser med to ulike lagkamerater over ti kamper; 15 integrasjonskontroller avventer CI. Konkurranse om posisjoner, vennskap, kapteinsinnflytelse og garderobegrupper gjenstår.


## FM 7.4 – gruppedynamikk og lagkontinuitet (pilot)

Garderobemotoren analyserer de siste ti registrerte kampene i sesongen, med krav om minst tre komplette startellevere. For siste startellever beregnes tidligere hyppig deltakelse, spillere uten tidligere starter i utvalget og antallet spillerpar med minst tre felles starter. De tre kontinuitetsbåndene beskriver dokumenterte kombinasjoner, ikke faktisk sosial tilhørighet, konflikt, kvalitet eller lederskap. En eksisterende garderobemelding kan suppleres med denne konteksten uten nye meldingsutløsere, endrede svarvalg eller skjulte spilleffekter. Gamle meldinger beholdes. Ingen rapport ved utilstrekkelig grunnlag. 12 288 separate modellkontroller med kildekoden hentet fra GitHub og 14 integrasjonskontroller besto i separat JavaScript-miljø. Full CI og nettleserverifisering gjenstår. Kapteinsinnflytelse, vennskap, sosial konflikt, konkurranse om posisjoner og påvirkning på kampmotoren inngår ikke i denne piloten.


## FM 7.4.1 – kapteinskontekst og erfarne samtalepartnere (pilot)

Eksisterende garderobemeldinger kan foreslå inntil tre spillere fra siste komplette startellever med gjentatt kamperfaring i minst 60 prosent av minst tre registrerte startellevere (minimum tre starter). Et eksplisitt kapteins-ID kan knyttes til en dokumentert spiller i startelleveren, men motoren gjetter aldri kapteinsidentitet. Appens ordinære innbokskontekst er ikke verifisert å levere dette feltet, så navngitt kaptein er foreløpig en støttet inngang, ikke en bekreftet produksjonsfunksjon. Forslagene er ikke påstander om sosial autoritet eller uformelt lederskap. Ingen nye meldingstriggere, automatiske kapteinsvalg, skjulte effekter eller endrede svarvalg. 10 240 modellkontroller fra GitHub-kilde og 28 samlede integrasjonskontroller (14 nye) besto i separat JavaScript-miljø. Full CI og nettleserverifisering gjenstår.


## FM 7.4.2 – konkurranse om en entydig rolle (pilot)

Konkurransemotoren registrerer opptil ti daterte, unike kamputvalg i inneværende sesong. Et sportslig alternativ krever minst to dokumenterte starter for spilleren i samme entydig besatte rolle og minst to starter for alternativet mens spilleren var tilgjengelig på benken. Roller med flere samtidige startere, skadefravær, manglende kamprapporter og andre roller teller ikke som konkurransegrunnlag. Eksisterende spilletidsmeldinger kan suppleres med rolle, navn og observerte starter, uten nye meldingsutløsere, svarvalg eller spilleffekter. Det påstås ikke personlig rivalisering eller årsak til laguttak. 6 081 separate modellkontroller over 1 024 kampsekvenser og 15 separate integrasjonskontroller med kildekode hentet fra GitHub besto. Full CI og nettleserverifisering gjenstår. Konkurransens virkning på motivasjon og trening er ikke implementert i denne piloten.


## FM 7.4.3 – oppfølging av spillere lagt til i troppen (pilot)

Bruker appens eksisterende aktive ligatropp og sesongsnøkkel, ikke spillerpoolen som en overgangsliste. Første gyldige tropp per nøkkel er grunnlinje, ikke en serie nykommere. Senere dokumentert tillegg i valgt tropp får dato. Uendret tropp beholder datoen; spillere som tas ut, fjernes fra aktiv oppfølging. I de første fire ukene kan eksisterende garderobemeldinger vise inntil tre nylige troppstilganger og dokumenterte starter i de siste ti tilgjengelige kampsnapshotene etter tilgangen. Ingen melding utløses bare av troppsendring, ingen påstand om kontrakt, overgang eller sosial tilhørighet. Ingen automatisk endring i trening eller kampstyrke. 1 280 modellkontroller med eksakt kildekode (64 troppskombinasjoner og fem kampforløp per kombinasjon) samt 32 samlede integrasjonskontroller (17 nye) besto i separat JavaScript-miljø. Full CI og nettlesertest gjenstår.


## FM 7.4.4 – kollektiv motivasjon og garderobesignaler

Samler eksisterende individuelle motivasjonsmodeller og tillit, inkludert avklarte løfter, for den faktisk valgte ligatroppen. Minst fem spillere og minst halvparten av troppen må ha tre gyldige tilgjengelighetsobservasjoner. Viser dekningsgrunnlag og kvalitative simulerte signaler i eksisterende garderobemeldinger, med råd om privat rolleavklaring ved bredere bekymringssignaler. Ugyldig eller manglende aktuell tropp gir ingen rapport. Ingen doble effekter, nye meldingstriggere, automatiske konfliktdiagnoser eller endrede svarvalg. 5 120 modellkontroller over 1 024 kombinasjoner og 77 samlede separate integrasjonskontroller (17 nye) besto fra GitHub-kilde. Full CI og nettleserverifisering gjenstår. Konfliktmekanikk og tallkalibrering mot lengre spillforløp gjenstår.


## FM 7.5 – individuell rolleutvikling og oppfølging

En datert rolleendringsmelding i ligamodus tilbyr et konkret utviklingsmål for den registrerte nye rollen. Managerens valg er en plan, ikke automatisk trening, ferdighetsvekst eller løfte om laguttak. Appens eksisterende individuelle treningsoppgjør leverer før/etter-verdier for rollefortrolighet til recordStaffTrainingMail. Et gyldig, senere oppgjør med positiv fremgang for samme spiller, rolle og sesong kan følge opp det siste entydige avtalte målet, også under ordinær milepælsterskel. Samme dato, manglende dato, annen rolle/spiller/sesong, manglende fremgang og allerede fulgt opp mål gir ingen ny oppfølging. Eldre mål overtar ikke ved gjentatt oppgjør. Ingen endring av kapasitet, kampstyrke, ratings eller treningsmotorens eksisterende effekter. 95 samlede separate integrasjonskontroller (18 nye) besto med kildekode fra GitHub. Full CI og nettleserverifisering gjenstår. Piloten omfatter rolletrening; individuelle svakhets-, restitusjons- og formmål samt motivasjonens effekt på trening gjenstår.


## FM 7.6 – motivasjonens innvirkning på individuell læring

Den eksisterende individuelle treningsmotoren mottar en avgrenset læringsfaktor fra simulerte personligheter, tillit, avklarte spilletidsløfter og minst tre dokumenterte tilgjengelige kamper fra tidligere uker i inneværende sesong. Faktoren beregnes med tidsgrense ved ukens første dag, slik at senere kampresultater ikke gir tilbakevirkende læring. Faktoren er 0,85–1,15, nøytral ved manglende grunnlag. Ved registrert belastning på minst 65 ved treningsoppgjøret tillates ingen positiv faktor; skadede spillere følger eksisterende treningsbegrensninger. Påvirker kun rollefortrolighet og målrettet svakhetsarbeid; rollevekst i ordinær katalog er maksimalt ni, svakhetsarbeid beholder den eksisterende samlede faktorklampen. Stabsstøtte og læringsfaktor er separate. Ingen endring i belastning, form, restitusjon, rehabilitering, kapasitet, laguttak, grunnferdigheter eller direkte kampstyrke. Fungerer kun i aktiv ligamodus; øvrige moduser og eldre lagringer uten grunnlag beholder nøytral læring. Alle 98 kontroller i individuell treningssimulering besto i separat JavaScript-miljø med kildekode og data fra GitHub. Full CI, nettlesertest og langtidssimulering for balansering gjenstår. Faktoren er foreløpig en spilldesignkalibrering, ikke en empirisk psykologisk effektstørrelse.


## FM 7.7 – arbeidsmotivasjon ved kampstart

Aktiv ligamodus kan beregne et lite utslag i eksisterende lagstyrke ved avspark fra simulerte spillerprofiler, tillit, avklarte løfter og tidligere ukers dokumenterte tilgjengelige kamper. Krever elleve unike startspillere og minst seks med tre gyldige observasjoner. Ukjent motivasjon bidrar nøytralt. Utslaget er heltallig og begrenset til -2 til +2 lagstyrkepoeng, ikke prosent eller individuelle ferdighetspoeng. Høy belastning (65 eller mer), skade eller manglende fysisk grunnlag for en starter blokkerer positiv faktor; kampstyrkemotoren blokkerer dessuten positiv faktor ved eksisterende slitasjestraff og all faktor ved ufullstendig lag. Taktiske metrikker, grunnferdigheter, fysisk tilstand og øvrige effekter er uendret. Utslaget fryses i eksisterende kampstyrkesnapshot ved kampstart, vises i kampplanen når det er ulikt null og beregnes ikke på nytt ved innbytte. Nøytral faktor bevarer det tidligere snapshotformatet. 8 192 separate modellkontroller over 2 048 syntetiske kombinasjoner og 17 separate tester av motivasjon og kampstyrke besto fra GitHub-kilde. Ytterligere to sesjonstester er lagt til for full CI. Langtidssimulering og nettleserverifisering gjenstår; kalibreringen er spilldesign, ikke en empirisk effektstørrelse. Ingen direkte individuelle konsentrasjons- eller hendelseseffekter i denne piloten.


## FM 7.8 – dokumentert spillerkarriere på tvers av sesonger

Nye daterte ligasamtaler kan få en historisk oppsummering av managersvar fra tidligere sesonger for samme spiller-ID, spilletidsløfter med verifisert opprinnelig svar og dokumentert oppfølging av rolletrening. Dupliserte beslutnings-ID-er, ugyldige datoer og tvetydige treningsreferanser utelates. Utløpte løfter skilles fra brutte løfter. Tidligere leverte meldinger og deres svar beholdes; historikken er ikke et nytt form- eller tillitstillegg og endrer ingen trenings- eller kampeffekter. Ubesvarte daterte spillerplaner fra tidligere sesonger arkiveres i ligamodus, og avvises også ved forsøk på å svare med en senere sesongs beslutningsdato. Udaterte eldre meldinger får ingen oppdiktet tidsrekkefølge. Ingen ny historikk i andre karrierelagringer er innført. 253 separate kontroller av spillersamtaler og oppfølging (21 nye) besto med eksakt GitHub-kilde. En separat 90-ukers syntetisk beslutnings- og lagringstest over tre sesonger besto 361 kontroller, med alle 90 svar bevart ved starten av sesong fire. Full CI og nettlesertest gjenstår. Langsiktig tillitsvekt, sosial konflikt og faktisk flerårig kampbalansering er ikke implementert i denne pakken.


## FM 7.9 – samlet karrieretest og samordning med skademotor 3.0

Samler FM 7.5–7.8 og hovedgrenens skademotor 3.0 (#920) i én toforeldre-commit. Bevarer alle skade-, medisinske og kamprelaterte endringer; samordner fire overlappende patch-kontekster. Bekreftet ligasesongskifte nullstiller gjeldende start-/benkerekke uten å slette tidligere korrespondanse. Eldre sesong kan ikke overskrive den nye startrekken. 257 separate spillersamtale- og oppfølgingskontroller besto. Den nye syntetiske karrieretesten kjøres fra sim:inbox: tre strategier, tre startverdier og tre sesonger per karriere, 810 runder, 5 106 kontroller bestått med GitHub-kilde. Målt gjennomsnitt per treårig forløp: rotasjon 0 skader / belastning 14,72 / belastningstillit 75; ordinær 11 / 43,41 / 30; overbelastning 27,67 / 62,13 / 23,37. Spilletidsløfter oppfylt 3 / 3 / 0 og brutt 0 / 0 / 3. Syntetiske oppstillinger, eksplisitte løftevalg og fast rolletreningsopplegg; ikke en komplett ligakamp- eller resultatmotor. Viktig funn: motivasjonens lagstyrkemodifikator ble null i alle 810 runder. Dette er ikke en vellykket kalibrering av kampmotivasjon; terskel og samspill med fysisk slitasje må undersøkes videre før FM 8.0. Belastningstillit og dialogtillit er foreløpig separate. Ingen talljusteringer er gjort på grunnlag av det lille utvalget. Full CI og nettleserverifisering av den samordnede grenen gjenstår.


## FM 7.9.1 – moderat kalibrering av kampmotivasjon og belastningstillit

Samme lagstyrkegrense på -2 til +2 beholdes. Symmetrisk avrunding av gjennomsnittlig motivasjonsavvik bruker nå 10 i stedet for 20 som divisor. Belastningstillit fra den eksisterende skademotoren bidrar separat med 0,15 ganger avvik fra nøytralt nivå 75, begrenset til -15 til +5 motivasjonspoeng før lagaggregering. Eldre lagringer uten feltet er nøytrale. Minst seks startere med tre tidligere tilgjengelighetsobservasjoner, full startellever, tidsavgrensning og eksisterende medisinske/slitasjesperrer er uendret. Tre kandidatvekter sammenlignet på seks tilfeldighetsfrø; 0,15 valgt som mest moderat. Deretter uavhengig testfrø 7–18: 108 syntetiske sesonger, 3 240 runder, 20 417 kontroller bestått. Gjennomsnittlig motivasjonsmodifikator per runde: rotasjon 0, ordinær +0,0213, overbelastning -0,6009. Andel negative runder: 0 %, 5,19 %, 60,09 %. Positive runder: 0 %, 7,31 %, 0 %. Skader per treårig forløp: 0, 12,42, 29,33; belastning 14,72, 43,53, 62,06. 25 separate kampmotivasjons- og styrkekontroller besto, inkludert åtte nye. Eksisterende karrieretest kjøres nå normalt med seks frø og to nye separasjonskrav. Ingen endring i skadesannsynlighet, fysisk tilstand, treningslæring eller grunnferdigheter. Dette er syntetisk kalibrering av kampstartfaktor, ikke målt effekt på ligatabell, kamputfall eller menneskelig psykologi. Full CI og nettleserverifisering gjenstår.


## FM 7.9.2 – parvis sportslig langtidskalibrering

Eksisterende v1-resultatmotor mottar valgfrie conditionPenalty, motivationModifier og separate mål-RNG-er. Tidligere standardkall er uendret. Karrieretesten kan bruke denne faktiske resultatmotoren med samme motstander og uavhengige, identisk seedede målstrømmer for hver strategi og en per-kamp kontrafaktisk beregning uten motivasjonsfaktor. Sistnevnte holder fysisk tilstand og øvrige innganger fast; den er ikke en separat karriere. Kampresultatet sendes til eksisterende form-/tilstandsmotor. To forhåndsdefinerte syntetiske styrkeoppsett (fast 68/65 og vekslende 54/48, 61/57, 68/65), seks frø hver, tre strategier og tre sesonger per karriere. Totalt 108 sesonger, 3 240 runder og 32 655 beståtte kontroller med eksakt GitHub-kilde for den eldre resultatberegningen og tilstandsmotorene. Gjennomsnittlige poeng over 90 kamper: fast oppsett rotasjon 196,33, ordinær 193,33, overbelastning 184,67; blandet oppsett 120,17, 117,50, 109,83. I blandet oppsett gir overbelastning 111 poeng uten motivasjonsfaktor, 109,83 med faktoren; øvrige strategier har samme poeng i begge beregninger. Den faste testprofilen gir svært få tap; den blandede profilen gir både seire, uavgjorte og tap. Begge bruker eldre målberegning, ikke full 18-perioders ligakamp. Ingen tabellplassering kan utledes. Rolletreningsvekst registreres, men inngår ikke i denne faste syntetiske styrkeprofilen. 60 ekstra generiske kampklokkekontroller er lagt til i sim:matchday (30 runder, reproduserbarhet og bevart sluttstilling); disse er ikke kjørt separat og avventer CI. Ingen ny kalibreringsfaktor er innført. Full CI, ligakampklokke, faktiske spillerstyrker og ligatabell gjenstår.


## FM 7.9.3 – produksjonssamordning

Samordner de ferdig CI-testede pakkene #925, #926 og #928 med hovedgren 00f905d9241f2f937dfa02d24cc7edb08b1d5774, som inneholder 45 nyere commits. Toforeldre-commit cdf01133b9b5fc5cc3cadd41ef36f76237001302 bevarer begge utviklingshistorikker. Bare tre overlappende filer krevde samordning: app.js, football-matchday-engine.js og simulate-matchday-v02.mjs. De øvrige 12 filendringene fra karrierepakken er overført uten innholdsendring. Sammenligning mot hovedgrenen før dokumentasjon viser samme 15 filendringer og samme antall tillegg/slettinger per fil som tidligere pakke. Nye hovedgrenmoduler for kampavgjørelse, kampklokkelagring, turnering, liga, innbytter og fysisk tilstand beholdes. Separat ny kjøring av eksakt kildekode: 257 samtalekontroller og 32 655 sportslige karrierekontroller, 108 syntetiske sesonger og 3 240 runder; poeng- og skadeutfall identiske med #928. Full CI og nettleser verifiseres på den samordnede grenen før merge. Ingen ny spilldesignkalibrering eller AHA AI-funksjon i denne samordningen.
