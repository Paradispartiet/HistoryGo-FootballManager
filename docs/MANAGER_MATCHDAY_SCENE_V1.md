# Manager Matchday Scene v1

Denne leveransen gjør Kamp til én sammenhengende managerscene fra forberedelse til rapport. Den bygger ingen ny kamp-, kampplan-, liga-, trenings-, spillerform- eller lagringsmotor.

## Scenens rekkefølge

```text
Forberedelse
→ kampklarhet og motstanderbrief
→ avspark
→ les kampbildet og ta managergrep
→ sluttresultat
→ rapport og læringspunkt
```

Kampdagen har fem presentasjonstilstander:

1. **blocked** – laget mangler et autoritativt kampkrav;
2. **ready** – laget kan åpne kampforberedelsen;
3. **pre_match** – kampsesjonen finnes og avspark venter;
4. **live** – kampklokken og hendelsesrekken pågår;
5. **report** – sluttresultatet er lagret og rapporten kan analyseres.

Presentasjonslaget oppretter aldri disse tilstandene. Det leser bare eksisterende readiness, kampsesjon og siste kamp.

## Før kamp

Første nivå viser:

- klubb og motstander;
- konkurranse-, runde-, arena- og motstanderkontekst når den finnes;
- kampklarhet og første reelle blokkering;
- valgt formasjon og kampplan;
- ukas trening;
- assistentens siste signal;
- motstanderens viktigste trussel;
- én primær handling.

Den primære handlingen peker enten til første manglende krav, oppretter eksisterende kampforberedelse eller starter eksisterende avspark. Kampdetaljer og de gamle tekniske kontrollene ligger foldet under scenen.

## Under kampen

Den eksisterende `football-matchday-engine.js` eier fortsatt:

- kampsesjonen;
- kampklokken;
- hendelsene;
- managergrepene og konsekvensene;
- bytter og kampplanendringer;
- motstanderens tilpasninger;
- sluttberegningen.

Scenen viser bare at kampen er live og fører manageren til den aktive hendelsen. Den endrer ingen poeng, momentum, xG, spillerstatistikk eller konsekvenser.

## Etter kampen

Når `lastMatch` finnes uten aktiv kampsesjon, viser scenen:

- utfall og resultat;
- kampens viktigste utslag;
- ett læringspunkt for neste uke;
- direkte inngang til den eksisterende Analyse-flaten.

Den fullstendige rapporten under scenen og Analyse-flaten bruker fortsatt `createMatchReport()` og eksisterende lagfit-, forklarings- og statistikkdata.

## Motorgrenser

Følgende systemer er sannhetskilder:

- `football-matchday-readiness.js` eier kampklarhet og blokkeringer;
- `football-matchday-engine.js` eier kamp og rapportgrunnlag;
- `football-match-plan.js` eier kampplan og kampbildet;
- `football-player-condition.js` eier form, slitasje og skader;
- historiske motstanderprofiler eier motstanderidentitet og trusler;
- `football-league-season.js` eier terminliste, serierunde og tabell;
- `football-next-action.js` eier managerukas globale vei videre;
- `src/ui/manager-matchday-presentation.js` eier bare presentasjonshierarkiet.

## Testkontrakt

- ren simulering kontrollerer blokkert, klar, før avspark, live og rapport;
- scene-audit krever presentasjonsmodul, foldet dybde, permanente CI-porter og uendrede motorgrenser;
- Playwright kontrollerer scenehierarki, første blokkering, kampforberedelse, mobil overflow, WCAG 2 A/AA og visuell baseline;
- eksisterende kamp-, liga-, trening-, spillerform-, managergrep- og flyttester skal fortsatt bestå.


## Returkampvariasjon (19. oktober 2026)

Kampmotoren velger fortsatt to situasjoner fra den aktive formasjonsfamilien og én fra motstanderens spillestil. Utvalget tar nå også hensyn til registrert kampkontekst (`matchId`, `round`, `homeAway`) når dette er tilgjengelig. Dette gjør at møter med samme motstander ikke alltid har identiske valgsituasjoner. Det sterkest prioriterte situasjonsbehovet beholdes, mens den andre situasjonen kan variere mellom de tre øverste øvrige. For bortekamper har de fem etablerte motstanderstilene hver en egen alternativ, fotballfaglig situasjon, med eksisterende checks, risiko og effekter. Dette er generiske spillsituasjoner, ikke historiske faktapåstander om navngitte klubber.

Ingen nye taktiske poengsummer, styrkejusteringer, lagringsnøkler eller separate kampmotorer er innført. Utvalget er deterministisk for samme kontekst og kontrolleres i den eksisterende `sim:matchday`-testen.


## Løpende bytter og ærlig xG (19. oktober 2026)

Innbytteeffekter er nå med i beregningen av **neste spilte kampperiode**, ikke bare i totalsummen etter kampen. Et sent bytte påvirker ikke allerede spilte minutter. Sluttrapporten summerer de samme periodenes xG som spilleren så bygge seg opp gjennom kampen. Historiske kampsesjoner uten periodedata bruker fortsatt den tidligere sluttberegningen.

Ukas treningsråd og rapport vurderer den faktiske ligaklubbens `baseStyleId` når den finnes, ikke bare klubb-ID. Motstanderstilene beskrives i den eksisterende klubbprofilkatalogen; vi tillegger ikke klubber nye taktikker.

## 2D-kampbilde og direkte vei til motstanderanalysen

Under livekamp følger tavle, klokke, kampbilde og avspillingskontroller samme
avspilte minutt. Banen markerer angrepsmålet for siste viste mål eller sjanse.
Den viser ikke en ballbane, skuddsted eller spillerposisjoner som motoren ikke
har beregnet. Der den samme hendelsen har en modellert taktisk forklaring,
vises etiketten i sammendraget. Den komplette hendelsen og grepene er fortsatt
i minuttloggen. Uten logg vises en tom bane uten oppdiktede høydepunkter.

Kampdagens knapp for manglende motstanderanalyse går direkte til Analyse i
Klubben via den eksisterende klubbrom-navigasjonen. Den flytter ikke
manageruka og fyller ikke ut eller godkjenner planen på vegne av spilleren.

I etterkampen kan spilleren velge hvert faktisk registrerte skudd fra loggen.
Visningen bruker sjansens xG, stillingen etter hendelsen og et eventuelt modellert
taktikkspor for samme lag. Kampperioder uten avslutninger kan fortsatt ha en
motorsimulert konsekvens. Den vises separat, først etter avsluttet periode,
uten å påstå nytt skudd, nøyaktig hendelsesminutt eller spillertracking.

### Egne dødballer i ordinær liga

En ny ordinær seriekamp kan få én egen dødball i perioden før siste
managergrep: corner mot nær- eller bakstolpen, eller frispark med innlegg fra
siden. Terminliste-ID gjør spillutvalget stabilt ved gjenopptak. Frekvensen er
et spillpremiss, ikke ligastatistikk. Dødballen bruker spillerne som faktisk er
på banen i perioden; rollefit fordeler oppgavene, men er ikke en påstand om
dødballferdighet. Frisparket gjenbruker regelmotorens lovlighetskontroll.

Dødballen får ingen ekstra xG, skudd eller managerpause. Den vises bare som
en periodehendelse i kampbildet og rapporten, ikke som opphav til et bestemt
skudd eller mål. Målreplay viser målscorer og eventuell målgivende fra
kamploggen, ikke fra dødballen. Tidligere utkastlagringer kan ha en slik
dødball knyttet til et skudd i lagringen; den koblingen brukes ikke i visningen.
Scenarioer, kvalifisering og pågående eldre kamper arver ikke serien sin
dødballplanlegger.

Før avspark kan manageren velge Automatisk, Nærstolpe eller Bakstolpe for
denne kampen. En valgt rutine endrer leveringsmål og prioriteringen av løperen.
Nærstolpe prioriterer en spiss; bakstolpe prioriterer dokumentert heading
der den finnes, ellers en stopper. Sikringen bruker andre spillere. Valget
følger kampens lagring og låses ved avspark, men røper ikke om en corner vil
oppstå. Det gjelder ikke frispark eller et eksplisitt straffesparkscenario.
