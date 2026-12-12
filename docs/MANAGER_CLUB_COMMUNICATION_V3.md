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
