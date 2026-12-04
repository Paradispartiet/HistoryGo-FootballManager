# Klubbvalg

> Alle spillere er gode nok. Spørsmålet er om treneren forstår dem.

Klubbvalget følger den samme regelen: **klubben avgjør ingen kamp.** Den setter
hvor du starter og hva styret måler deg mot — ikke hvordan spillerne dine gjør
det på banen. Det er fortsatt rollen, posisjonen, taktikken og relasjonene.

## To veier inn

Onboardingens klubbsteg har to faner:

- **Lag din egen** — skriv et navn. Ingen historie, ingen arvet stil, og et
  tålmodig styre som venter øvre halvdel første sesong. Du starter i Eliteserien.
- **Ta over en klubb** — velg blant alle **60** klubbene i pyramiden, søkbart på
  navn, by og divisjon.

Lista er **data** (`data/football_clubs.json` + spillestilprofilene) og bygges av
`listSelectableClubs()`. Ingen klubb står i markupen — `sim:club-selection`
avviser det eksplisitt.

## Hva du arver — og hva du ikke arver

Tar du over en klubb, arver du **tre** ting:

1. **Identitet** — navn, bane, by.
2. **Nivå** — der klubben faktisk står. Tar du over Skeid, begynner du i
   2. divisjon avdeling 2. Det er ikke en straff, det er hvor klubben er.
3. **Tradisjon og forventning** — klubbens spillestil blir din, og styret måler
   deg mot den.

Du arver **ikke troppen**. Spillerne kommer fortsatt fra samlingen din — ellers
ville klubbvalget omgått hele kjernesløyfen (Sted → Person → Ekspertise →
Trening → Badge → Lagklasse). Det står i oppsummeringen **før** du velger, og
vakten krever at det står der.

## Forventningen er der det koster

Styrets krav første sesong kommer fra klubbens **standing i sin egen divisjon** —
ikke fra spillerne dine, og ikke fra et vanskelighetsvalg.

| Klubb | Nivå | Styrets krav | Mål |
|---|---|---|---|
| Bodø/Glimt | Eliteserien | Seriegull | topp 1 |
| Rosenborg | Eliteserien | Topp 3 | topp 3 |
| KFUM Oslo | Eliteserien | Sikker plass | topp 13 |
| Odd | OBOS-ligaen | Opprykk | topp 3 |
| Skeid | 2. divisjon | Opprykk | topp 2 |
| Bjarg | 2. divisjon | Sikker plass | topp 11 |
| *Egen klubb* | Eliteserien | *ingen historie* | topp 8 |

Det er den ekte vanskelighetsdialen: å ta over Bodø/Glimt er hardere enn å lage
sin egen klubb, fordi styret ikke godtar en mellomsesong. Fra **sesong to** måles
du mot deg selv igjen — klubbforventningen er et startpunkt, ikke et tak.

## Vaktene

`sim:club-selection` (262 sjekker):

- alle 60 klubbene kan velges, gruppert etter nivå, sterkeste først
- ingen klubb er hardkodet i `index.html`
- forventningene **sprer seg** (6 ulike krav, 3 pressnivåer) — en forventning som
  er lik for alle er ingen forventning, samme måling som styleTraits-spredningen
- på hvert nivå har den sterkeste klubben hardere krav enn den svakeste
- målet får plass i tabellen for hver eneste klubb
- egen klubb beholder det tålmodige målet; klubbmålet er hardere/mykere der det skal
- **nivået måles, ikke leses**: `resolveStartTier()` ligger i motoren nettopp
  fordi den lå i `app.js` først, der en vakt bare kunne lete etter et
  funksjonsnavn — og en slik vakt består selv om nivået ignoreres. Bitetesten
  gikk gjennom på første forsøk, og det var vakten som var for svak, ikke koden
  som var riktig
- oppsummeringen sier hva du arver, og at troppen ikke følger med

`audit:dead-ends` stadium 28: klubblista har tak-høyde og scroller selv, og
onboardingflata scroller. Målt i et 930px vindu havnet «Start klubben» på y=1255
da lista og oppsummeringen kom til. Kortet scroller, så det er ingen blindvei —
men uten tak-høyden ville 60 klubber dyttet knappen vilkårlig langt ned, og
valget ville blitt en flate du ikke kommer videre fra.

## Ikke gjort

**Klubbens historiske tropp.** Å ta over Rosenborg gir deg klubben, ikke Eggens
lag. Det er en egen og mye større datajobb: ~15 ekte fotballspillere per klubb,
hver med posisjoner, roller og styrker — og svakhetsmotoren utleder svake sider
fra nettopp de feltene, med regelen om at den *aldri* skal finne på påstander om
en ekte spiller.

## Tradisjonen måles nå

Klubbvalget lovet noe spillet ikke holdt. Onboardingen sa «Tradisjon: Godfoten.
Styret venter at du spiller klubbens fotball» — og `inheritedStyleName` ble satt
og **aldri lest av noe**. Et løfte uten dekning, og ingenting feilet.

`src/football-club-tradition.js` måler det. Både klubbens tradisjon og hver av de
46 formasjonene er allerede beskrevet på **de samme ni aksene**
(`parameterProfile`: presshøyde, forsvarslinje, bredde, ballbesittelse, tempo,
omstilling, restforsvar, pressform, risiko). Klubbens akser utledes av
`styleTraits` og `matchupStyles` som allerede fantes — ingenting er funnet på.

Treff på en akse = 2 poeng, nabo = 1, motsatt ende = 0.

### Tersiler, ikke faste grenser

Aksene har vidt forskjellige spenn: `pressIntensity` går 25–82, `intensity` går
52–85. Én fast grense (45/60) ville dyttet `tempo` til **54 av 60 klubber i «høy»**
— målt, ikke antatt. Terskelverdiene er derfor **tersiler regnet ut av korpuset**.
Vakten krever at hver akse bruker alle tre bøttene og at ingen bøtte tar mer enn
70 %.

### Dommen må kunne oppnås

Første utgave målte mot 100 %. Målt mot de 46 formasjonene kunne da **44 av 60
klubber aldri nå toppdommen**, uansett hva manageren valgte — biblioteket har
ingen perfekt kopi av hver klubbs tradisjon, og manageren ble straffet for det.

En dom ingen kan få er ingen dom. Nå måles den mot klubbens **oppnåelige spenn**:
100 % betyr «du valgte det beste systemet denne klubben faktisk kan spilles med».
Vakten krever at hver klubb kan nå både topp- og bunndommen.

| Klubb + system | Dom |
|---|---|
| Godfoten + Possession 4-3-3 | Klubbens fotball (100 %) |
| Godfoten + Catenaccio 5-3-2 | Fremmed for klubben (0 %) |
| Åråsen-kynisme + Classic 4-4-2 | Klubbens fotball (100 %) |

Kontrollert som fotball: ingen ballbesittende klubb får en lav blokk som sitt
beste system, og ingen lavblokk-klubb får et høypressystem.

### Den rører aldri en kamp

Dette er en **styredom**, på linje med sesongdommen — den legger én linje til
styrets begrunnelse og ingenting mer. Den leser ikke `overall`, ikke
`matchScore`, ikke `finalStrength`, og hver forklaring peker på et **systemvalg**:

> «forsvarslinje: klubben spiller «high», Catenaccio 5-3-2 gir «deep». Det er et
> systemvalg, ikke en spillersvakhet.»

Vakten krever at forklaringene aldri skylder på spillerne, og at sesongdommen er
**bit-identisk** for en egenopprettet klubb — den har ingen tradisjon å svikte.

`sim:club-tradition`: 1189 sjekker. Fem vakter bittestet, og bitetest 2
reproduserte nøyaktig feilen første utgave hadde.

## Klubbens spillere ligger på banen

Å ta over Rosenborg deler **ikke** ut Eggens lag. Du kan heller ikke plukke en
bestemt historisk utgave av klubben. Det du får, avhenger av én ting: **har du
vært på Lerkendal?**

| | Du får |
|---|---|
| **Har vært på banen** | Klubbens historiske spillere er dine å velge blant. Du plukker selv hvem du bygger laget rundt. |
| **Har ikke vært der** | En automatisk grunntropp fra klubbens egen spillerpool. Resten av klubbpoolen åpnes når du besøker banen. |

Det er kjernesløyfen brukt **på** klubbovertakelsen i stedet for å omgå den —
samme form som landslagsmodus, der nasjonens grunntropp er bunnen og samlingen
er oppsiden.

Klubbmedlemskap og oppdagelsessted er nå to forskjellige fakta. `clubAffiliations`
på spilleren bestemmer hvilken klubbpool spilleren tilhører. `sourcePlaceIds`
bestemmer bare hvilke History Go-steder som kan oppdage/låse opp spilleren.
`homePlaceId` kobler separat klubben til banen som åpner resten av poolen. En
spiller kan dermed være dokumentert klubbspiller uten at klubbidentiteten
avhenger av hvor History Go-kortet hans ligger.


En kildeverifisert krysskobling trenger derfor ikke å få et nytt `sourcePlaceId`: klubbmedlemskapet kan ligge bare i `clubAffiliations`, mens klubbens stadion-unlock åpner hele den eksplisitte poolen. Dette bevarer eldre, frosne kildepass uten å duplisere samme person.

| Klubb | Bane | Historiske spillere |
|---|---|---:|
| Rosenborg | Lerkendal | 156 |
| Strømsgodset | Marienlyst | 143 |
| Vålerenga | Intility Arena | 126 |
| Sarpsborg 08 | Sarpsborg stadion | 107 |
| Fredrikstad | Fredrikstad stadion | 100 |
| Haugesund | Haugesund stadion | 100 |
| Odd | Skagerak Arena | 100 |
| Skeid | Nordre Åsen | 100 |
| Brattvåg | Brattvåg stadion | 93 |
| Aalesund | Color Line Stadion | 90 |
| Bodø/Glimt | Aspmyra stadion | 89 |
| Molde | Aker stadion | 89 |
| Pors | Pors stadion | 89 |
| Start | Sparebanken Sør Arena | 85 |
| Mjøndalen | Consto Arena | 83 |
| Lyn | Bislett | 82 |
| Moss | Melløs | 82 |
| HamKam | Briskeby | 81 |
| Ranheim | Extra Arena | 81 |
| Tromsø | Romssa Arena | 81 |
| Ullensaker/Kisa | Jessheim stadion | 81 |
| Notodden | Notodden stadion | 80 |
| Kongsvinger | Gjemselund | 80 |
| Tromsdalen | TUIL Arena | 79 |
| Stjørdals-Blink | Sandskogan stadion | 78 |
| Arendal Fotball | Norac stadion | 77 |
| Levanger | Levanger stadion | 76 |
| Åsane | Myrdal | 76 |
| Brann | Brann Stadion | 75 |
| Sogndal | Fosshaugane Campus | 75 |
| Stabæk | Nadderud | 75 |
| Jerv | Levermyr | 72 |
| Grorud | Grorud idrettspark | 71 |
| Viking | Lyse Arena | 70 |
| Hødd | Høddvoll | 69 |
| Bryne | Bryne stadion | 68 |
| Sandefjord | Jotun Arena | 68 |
| KFUM Oslo | KFUM Arena | 66 |
| Sandnes Ulf | Øster Hus Arena | 60 |
| Hønefoss | AKA Arena | 58 |
| Lørenskog | Rolvsrud stadion | 58 |
| Raufoss | Raufoss Arena | 58 |
| Egersund | Egersund Arena | 56 |
| Kvik Halden | Halden stadion | 56 |
| Lillestrøm | Åråsen | 56 |
| Eidsvold Turn | Myhrer stadion | 54 |
| Strømmen | Strømmen stadion | 54 |
| Kristiansund | Nordmøre stadion | 49 |
| Kjelsås | Grefsen stadion | 46 |
| Follo | Ski stadion | 35 |
| Bjarg | Stavollen kunstgress | 32 |
| Sandviken | Stemmemyren | 31 |
| Rana | Sagbakken | 30 |
| Junkeren | Nordlandshallen | 27 |
| Lysekloster | Lysekloster idrettspark | 27 |
| Trygg/Lade | Lade idrettsanlegg | 26 |
| Vidar | Lassa idrettspark | 26 |
| Eik Tønsberg | Tønsberg gressbane | 25 |
| Træff | Reknesbanen | 23 |
| Sotra | Straume idrettspark | 15 |

**Alle 60 klubbene har bane** — 4194 arveplasser — og **ingen står `pending`**.
Alle klubber med en nasjonal tittel har arv, og det har alle de andre også.

Gulvet i tabellen er nytt og skal leses som det er. Fram til P2-passet hadde
ingen klubb med bane under 46 navn; nå har Sotra 15, som er **nøyaktig** grensa
for en spillbar pool. Klubbene nederst ble landet på **NFFs lagside** — dagens
registrerte tropp, ikke klubbens historie — og det gir *bredde uten dybde*: nok
navn til at klubben kan overtas, og nesten ingen fortid bak dem. Det er en
ærligere tilstand enn en klubb som står `pending` fordi ingen har lest kilden,
men det er ikke det samme som en Rosenborg-arv, og tabellen skal ikke få det til
å se sånn ut.

Sju av dem har fått en fortid siden: **Wikipedia-dybdepasset** leste 326
spillerartikler og ga Tromsdalen, Stjørdals-Blink, Lørenskog, Eidsvold Turn,
Lysekloster, Rana og Trygg/Lade til sammen 214 navn til — hver med klubben i
seniorkarrieren sin. Se `docs/P2_WIKIPEDIA_DYBDEPASS.md`.

Sotra, den siste, ble avgjort av **NFFs personside**: to av femten navn kolliderte
med katalogen, og personsidens fulle klubbhistorikk viste at begge er katalogens
egne Åsane-profiler. Uten dem hadde klubben stått på 13. Se
`docs/P2_SOTRA_SOURCE_PASS.md`.

Arven er ikke lenger et eliteserieprivilegium. Strømsgodset, Odd, Haugesund,
Lyn, Moss, Bryne og Hødd ligger i OBOS-ligaen, og **Skeid ligger i 2. divisjon med den delt
femte største arven i katalogen** — åtte cupgull mellom 1947 og 1974 forsvinner
ikke fordi klubben i dag spiller på tredje nivå. Det er riktig — arv er klubbens
historie, ikke dens tabellplass i dag.

Summen er *plasser*, ikke personer: 579 spillere står på to eller flere baner
fordi de faktisk spilte begge steder, og teller derfor hos hver klubb.

**Klubber uten ferdig spillerpool blir ikke lenger fylt med tilfeldige ekte spillere.** De står som `pending` i klubbdataene og er midlertidig ute av overtakelseslista til minst 15 **spillbare** profiler finnes — dokumenterte klubbtilknytninger uten posisjon teller i historikken, men stiller ikke lag. Poolen kan bygges ferdig uavhengig av om klubben allerede har et History Go-sted.

Tabellen over er **vaktet mot dataene** (`sim:club-squad`): et tall som ikke
stemmer, en klubb som står to ganger, eller en klubb med spillere plassert i
null-raden, faller. Den vakten finnes fordi arvetabellen drev fra dataene tre
ganger — et redigeringsskript som avbrøt midtveis, en delvis redigering som ga
Rosenborg to rader, og HamKam som sto både med 26 spillere og som tom. Ingenting
feilet, for dokumentasjon leses ikke av noen vakt. Nå gjør den det.

### Vålerenga: 127 navn, lest fra kilde etter å ha vært malgenerert

Vålerenga-arven er den nest største: 127 navn fra Henry «Tippen» Johansen og
Einar «Bruno» Larsens klubbrekord på 99 mål, gjennom gullalderen 1980–1984, til
akademiet som har solgt Sahraoui, Odin Thiago Holm og Jones El-Abdellaoui.

**Den var malgenerert, og det var den største gjenstående gjelden i katalogen.**
Da lista kom hadde jeg bare primærposisjon per navn, så styrkene ble generert
fra posisjonen. Begrunnelsen som sto her — at 126 håndskrevne varianter ville
vært falsk presisjon — var riktig så langt den rakk, men den beskrev et valg
mellom mal og oppfinnelse. Det var aldri de eneste to mulighetene: den tredje
var **en kilde som faktisk beskriver spillerne**, og den fantes ikke ennå.

Nå gjør den det. Kilden gir *Styrker*, *Begrensninger* og en eksplisitt
**Kildegrad** per spiller (A: 55, B: 62, C: 10), og styrkene er lest inn ord for
ord: 201 ulike fraser kartlagt til ferdighetsvokabularet i
`data/football_attributes.json`, hver spiller med tokens fra **sin egen
setning**. 126 av 127 fikk nye styrker, og de 127 fordeler seg på 125 ulike
styrke-sett.

Kilden setter selv grensene, og de er fulgt:

> «Listen lager ikke målte attributter og bør ikke brukes som belegg for
> eksakte 1–20-verdier uten en egen individuell kildeaudit.»

Derfor går frasene inn i `strengths` — tokens motoren *utleder* fra — aldri som
håndskrevne tall. Og:

> «For C-profiler bør spillet bruke brede rolleprofiler og lav
> evidenssikkerhet, ikke detaljerte påstander om fart, teknikk eller
> mentalitet.»

Derfor får C-profilene maks tre tokens mot fems for A og B, og beholder
`classSource: utledet` mens A og B settes til `belagt`.

Målt effekt på hele katalogen: profiluniktheten gikk **73,7 % → 78,6 %** og
styrke-settene **46,9 % → 56,4 %**. De to største kollisjonsgruppene i
katalogen, på 34 og 27 spillere, er borte. Begge vaktene er ratchetet opp
(0,70 → 0,76 og 0,46 → 0,52), og bitetesten er å reversere VIF til mal: da
faller de til 74,4 % og 44,4 %, og begge feller.

**Aliaser er kanonisert, med vilje.** `power` og `physical_presence` peker
begge på `strength`. Lagres aliasene rått, ser styrke-settene mer ulike ut enn
de er — og da måler uniktheten synonymer i stedet for spillere. Det ville vært
å pynte på nøyaktig det tallet som skulle vise om jobben var gjort.

**Joshua King er nå inne — som akademitilknytning.** Han sto utenfor fordi
«akademikategorien ikke finnes i datamodellen». Det stemte ikke: `academy_export`
påstår ingen A-kamper, den sier at klubben utviklet ham og at han gikk videre.
Kilden ber uttrykkelig om at han registreres slik, og advarselen hans sier det
rett ut.

**«Tom Jacobsen (VIF)» og «Tom Jacobsen» var samme mann.** Kilden sier det selv
— «HamKam-profil hentet til VIF; kaptein og midtbanebærer i cup- og
seriemesterlagene» — og katalogen bar ham to ganger, med halve karrieren på
Briskeby og halve på Intility. Nær-duplikat-vakten så det ikke, fordi
klubbsuffikset gjør navnene fire tegn fra hverandre. Den er utvidet: et navn som
er et annet navn pluss en parentes er ikke en navnelikhet, det er noen som har
disambiguert seg ut av en kollisjon. Den nye regelen fant «Tore Pedersen (RBK)»
med én gang — der er suffikset riktig, for RBKs Tore Pedersen er offensiv
midtbane (79) og Branns er midtstopper med landskamper (86).

Fire posisjoner er rettet mot kilden, som oppgir primærposisjonen først:
Jarl-André Storbæk sto som venstreback der kilden sier **høyreback**, og Dag
Riisnæs, Daniel Fredheim Holm og Kristofer Hæstad sto med sekundærposisjonen
først.

Kilden rydder også opp i noe katalogen hadde riktig: **Tom R. Jacobsen var
keeper, Tom Jacobsen var sentral midtbanespiller og bror av Pål Jacobsen.**
De er og blir to spillere.

Elleve spillere som allerede lå på andre baner ble **koblet på** i stedet for
kopiert: Ronny Johnsen, John Carew, Tore André Flo og Sander Berge fra Ullevaal,
Pål Jacobsen, Petter Belsvik, Marcus Pedersen, Jarl-André Storbæk og Aron Dønnum
fra Briskeby, Harmeet Singh fra Sarpsborg og Magne Hoseth fra Aker stadion.

### Lillestrøm: 56 navn, og en referansefeil vakten tok

LSK-arven dekker klubbens vei fra nivå tre til to seriegull og tre cupgull: Tom
Lund, som VG rangerte som **tidenes beste spiller i norsk klubbfotball**, gjennom
dobbeltlaget fra 1977 og gullaget i 1989 til Kippe, Bjarmann, Sundgot og Lehne
Olsen.

Ni navn lå allerede i katalogen og ble **koblet på**: Henning Berg og Ronny
Johnsen, John Arne Riise, Ståle Solbakken, Jan Åge Fjørtoft, André Bergdølmo,
Thomas Lehne Olsen, Arne Dokken og Geir Frigård. Seks fikk samtidig **nivået
rettet mot kilden** — Tom Lund sto på 88 og er hevet til 91, og Arne Dokken sto
som `utledet` 79 selv om kilden belegger ham som landslagsspiss.

Importen avdekket en referansefeil jeg selv innførte: spillerne fikk `araasen_
stadion` i `sourcePlaceIds`, men stedet fikk aldri spillerne i `unlocks`. Arven
ville da stått i klubblista uten å kunne samles — synlig, men ikke oppnåelig.
`sim:club-squad` sjekker begge retninger og tok den umiddelbart.

### Viking: 70 navn, fra Bronselaget til seriegullet i 2025

Viking-arven spenner videst i tid av alle: fra Reidar Kvammens 202 klubbmål og
OL-bronsen i 1936, gjennom fire strake seriegull 1972–75 og The Double i 1979,
til mesterlaget fra 2025.

62 nye navn. Fem lå allerede i katalogen og ble koblet på — Erik Thorstvedt,
Brede Hangeland, Martin Andresen, Thomas Pereira, Trond Egil Soltvedt og
Yann-Erik de Lanlay. Fem nivåer er rettet mot kilden, og tre av dem er den samme
rettelsen: Pereira, Soltvedt og de Lanlay sto som **`utledet` 79** — de lå i
grunnsjiktet malen aldri skilte — mens kilden belegger dem med 433 Viking-kamper,
en Premier League-karriere og et landslagsopphold. Svein Kvia er hevet fra 83 til
86 (551 kamper, fire strake gull, tre ganger årets spiller i Norge).

Det er hele poenget med `classSource`: en `utledet` verdi er ikke en påstand, den
er en plassholder som venter på en kilde. Når kilden kommer, flyttes den.

### Brann: 75 navn, og seks nivåer som ventet på en kilde

Brann-arven går fra cupmesterne på 1920-tallet med Alexander Nagelsett Olsen og
Finn Berstad, gjennom Kniksen og seriegullene i 1961/62 og 1963, til seriegullet
i 2007 og sølvlagene i 2023 og 2024.

55 nye navn. **Tjue lå allerede i katalogen** — flere enn i noen tidligere import,
fordi Brann-spillere går igjen på Lerkendal, Intility og Briskeby. Alle ble
koblet på, ingen kopiert.

Tolv nivåer er rettet mot kilden, og seks av dem sto som **`utledet`**: Azar
Karadas, Hassan El Fakiri, Raymond Kvisvik, Kjetil Løvvik, Jan Gunnar Solli,
Ruben Kristiansen og Felix Horn Myhre lå i grunnsjiktet malen aldri skilte, mens
kilden belegger 263 Brann-kamper, en Monaco-karriere, en cupfinale og en
landslagsdebut. Det er tredje import på rad der `utledet`-merkelappen peker rett
på hvem som fortsatt mangler kildedekning.

### Tromsø: 81 navn, og fire som står bredt

TIL-arven begynner ikke kunstig med opprykket i 1985. Den går fra
stiftelsesgenerasjonen og Sverre Isaksen via de nordnorske mesterskapene i 1931,
1949 og 1956, gjennom cupgullene i 1986 og 1996, til medaljelagene og dagens
generasjon.

68 nye navn, 10 koblet på. Seks nivåer rettet fra `utledet`: Koppinen, Rune
Lange, Hirschfeld, Essediri, Moldskred og Runar Berg.

**Fire spillere står bredt.** Roald Jan Pedersen, Trond Steinar Albertsen,
Sigmund Forfang og Erik Pedersen lot seg ikke posisjonsbestemme pålitelig, og da
er regelen den samme som for Harry Yven: bred posisjon, tom `usablePositions`, og
en advarsel som sier det rett ut. Spillet dikter ikke opp en rolle de kanskje
aldri hadde.

Kilden inneholdt også en **rettelse**: Yngvar Håkonsen skal ikke regnes blant
1996-legendene — han kom til klubben først i 2006. Han var ikke i katalogen, så
rettelsen betyr at han ikke legges inn.

### Molde: 84 navn, og den første importen som ikke fortynnet

Molde-arven går fra Arne Legernes og 1950-tallet, via sølvlaget i 1974 og
cupgullet i 1994, gjennom Champions League-laget i 1999, til seriegullene fra
2011 og framover.

66 nye navn, 12 koblet på. Seks nivåer rettet, to av dem fra `utledet` — Makhtar
Thioune og Harmeet Singh. Daniel Berg Hestad er hevet til 86: 666 offisielle
kamper og sju titler er klubbrekord.

**Dette er den første importen som brukte lærdommen fra Tromsø fra start.** Alle
66 nye fikk styrkene lest ut av kildens egne beskrivelser — «klubbens historiske
toppscorer», «drivkraften på sølvlaget», «forsvarsleder», «klubbrekord med 75
europakamper» — i stedet for malens generiske sett.

Utslaget er målt: uniktheten i ferdighetsprofilene **steg fra 58 % til 61 %**.
Hver tidligere import senket den. Det er forskjellen på å importere en liste og å
lese den.

**Fem navn kom til i en andre runde.** Kildens epokeavsnitt sier «bør også inn i
spillerpoolen» om spillere som ikke står i den anbefalte poolen på 84 — Ole Erik
Stavrum, Sindre Rekdal, Berdon Sønderland og Øystein Neerland fra cupfinalene i
1982 og 1989, og David Datro Fofana fra 2022-laget. De fire første er de eneste
Molde-navnene som står som **`utledet`**: kilden gir posisjon og cupfinalelag,
men ingen spillerbeskrivelse, og da skal styrkene bli stående på posisjonsmalen.
Fofana beskrives («stort gjennombrudd før overgang til Chelsea») og er `belagt`.

### Bodø/Glimt: 89 navn, og sju `utledet` løftet på én gang

Glimt-arven går fra Harald «Dutte» Berg — kåret til tidenes norske fotballspiller
i 1976 — via cupgullet i 1975 og cupmesterlaget fra 1993, til de fire
seriegullene og Champions League-åttendedelsfinalen i 2026.

64 nye navn, 19 koblet på. **Elleve nivåer rettet, sju av dem fra `utledet`**:
Arne Hanssen, Tom Kåre Staurvik, Terje Mørkved, Trond Sollied, Jan-Derek
Sørensen, Anders Konradsen og Trond Olsen lå alle i grunnsjiktet malen aldri
skilte — mens kilden belegger klubbens mestscorende spiller gjennom tidene, to
cupfinalescoringer, en Dortmund-karriere og en landslagsspiller.

Det er den største enkeltrettelsen så langt, og den kom fordi Glimt-spillere går
igjen på Lerkendal: sju av dem lå der som navn uten karriere.

Alle 64 nye fikk styrkene lest fra kildens beskrivelser fra start — samme
framgangsmåte som Molde, ikke som de fire første importene.

Kildens europagenerasjon-avsnitt sier «bør også inn i spillerpoolen» om fem navn
utenfor den anbefalte poolen på 84 (Elias Hagen, Isak Dybvik Määttä, Joel Mvuka,
Tobias Gulliksen, Sondre Sørli). De er med — samme avklaring som for Molde.

### Kristiansund: 49 navn, og en grense kilden trakk selv

KBK ble stiftet i 2003 og har ni sesonger på øverste nivå. Arven er derfor
mindre, og nivåbåndet ligger lavere enn hos klubbene med gullaldere — det er
hva kilden bærer, ikke en nedvurdering.

43 nye navn, 6 koblet på. Ett nivå rettet fra `utledet`: Marius Broholm.

**Kilden trakk en avgrensning jeg fulgte.** Ole Gunnar Solskjær spilte for
Clausenengen før KBK ble stiftet, og skal derfor ikke være KBK-spiller. Han
ligger på Aker stadion som Molde-spiller og er *ikke* knyttet til Nordmøre
stadion. Importskriptet kaster hvis han blir det.

Magne Hoseth kvalifiserer derimot på to obligatoriske kamper i 2017 — kriteriet
er at spilleren har representert A-laget, ikke hvor lenge.

### KFUM Oslo: 66 navn, og statusen som måtte flyttes

KFUM er den yngste eliteserieklubben i katalogen — opprykket kom i 2023, og
arven er derfor kort i tid og bred i bredde: 60 nye navn på KFUM Arena, 6 koblet
på fra andre baner.

Kilden ga selv den avgjørende avklaringen, og den brøt datamodellen:

> Henning Berg bør ha høyest samlet internasjonalt toppnivå, men lavere
> KFUM-lojalitet enn de egentlige klubblegendene.

Henning Berg er `elite_career` på Intility og Åråsen og `short_stay_star` på
KFUM Arena. Magnus Wolff Eikrem har den sterkeste tekniske grunnprofilen i
troppen og lav KFUM-status, fordi oppholdet startet i 2026. Det er ikke to
motstridende påstander om samme person — det er **to klubbers forhold til
ham**, og de er begge riktige.

`clubStatus` lå som ett felt per spiller, altså som en påstand om personen. Den
er nå et **kart per bane**, og det er der den hører hjemme (se under). Ett
nivå rettet fra `utledet` 79 til `belagt` 82: Amin Nouri.

### Stabæk: 75 navn, og tre oppføringer som var direkte gale

Stabæk hadde bane fra før, med **tre** navn på Nadderud. Nå står det 75: 53 nye
og 22 koblet på. Klubben ble stiftet i 1912, men historien kilden beskriver
starter i 1990 — femte divisjon, «Ullevaal ’95», Eliteserien fra 1995, cupgull
i 1998 og seriegull i 2008.

**De tre som lå der fra før var alle for lavt satt, og én var direkte feil.**
Morten Morisbak Skjønsberg sto som `utledet` **78** og `squad_profile`. Han er
klubbens mannlige kamprekordholder med 384 obligatoriske kamper, akademispiller,
kaptein og seriemester. 78 er `bredde`-båndet — «begrenset fotavtrykk i toppen»
— om den mestspillende mannen i klubbens historie. Rettet til `belagt` 83 og
`club_icon`. Daniel Nannskog sto på 82 med en hold-up-profil; kilden ber om
«maksimal avslutningsevne, bevegelse, aggressivitet og målteft» for en spiller
med 122 mål på 182 kamper og to eliteserietoppscorertitler — rettet til 85 med
avslutterprofil. Veigar Páll Gunnarsson fra 82 til 84.

Det er verdt å merke seg *hvorfor* de var gale: de tre kom fra en tidlig,
tynn import og ingen vakt kan se at et nivå er for lavt. Det finnes ingen
måling for «denne spilleren er undervurdert» — bare en kilde som sier det.

**Kildens eget antall var feil, og det er første gang.** Den oppgir 76 navn,
men «Franck Boli» står i elitelista og «Frank Boli» i samlingslista — samme
spiller, to stavemåter. Poolen er 75 unike. Alle tidligere kilder har hatt et
antall som stemte, så importskriptet teller nå etter og ville stoppet på en
kollisjon.

Fire navn var nesten-treff som en ren navnesammenligning ville bommet på:
Morten **Morisbak** Skjønsberg, **Mix** Diskerud, Karl-Petter **«Kalle»** Løken
og «Morten Skjønsberg» mot **Marius** Skjønsberg (Lyn) — to forskjellige menn.
Jon Knudsen (Stabæk, keeper, moderne) og Jan Knudsen (Brann, keeper, historisk)
er også to menn, og er holdt fra hverandre.

22 koblinger er den høyeste andelen så langt etter Lyn: Stabæks akademi har
levert til nesten hele katalogen, og Antonio Nusa, Hugo Vetlesen, Emil Bohinen,
Ola Brynhildsen, Birger Meling og Andreas Hanche-Olsen står nå som
`academy_export` på Nadderud og som noe annet der de fikk karrieren sin.

### HamKam: fra 26 til 81 navn, og en tredje vakt som byttet form

Briskeby hadde 26 navn fra før — den siste av de fire klubbene som lenge sto
med bane og ingen navn. 55 nye på, og HamKam er nå på nivå med Tromsø.

Best formede v2-kilde så langt: **85 unike kvalitetssetninger OG 85 unike
historikkfelt**. Men også den som avstår oftest — **41 av 85** sier at ingen
ferdighet bør fylles uten ny individuell kilde, i sin egen ordlyd. Markøren har
nå tre varianter på tvers av kildene, og tokeniseringen kjenner igjen formen i
stedet for ordlyden.

Epoken: to kategorier daterte seg selv, og «Stor total karriere» landet på 89 %
— akkurat under terskelen. Denne gangen var den *konservativ og ikke feil*:
begge de udaterte er åpenbart moderne, og kilden sier det med klubbene den
navngir (Sparta Praha, dansk klubbfotball, Thailands landslag).

#### Tredje gang: også styrke-spredningen måtte per klubb

Jeg skrev sist at «neste gang bør den starte per klubb». Den gjorde ikke det, og
HamKam viste hvorfor.

Den korpusbrede andelen unike styrkesett falt fra 60,4 % til 59,6 % og brøt
ratcheten. Men målt **per arv** ligger Briskeby på **82 %** — over medianen.
Forskjellen er *kryss-klubb-kollisjoner*: to midtstoppere fra hver sin klubb med
«duels, heading, positioning» kolliderer, og det sier ingenting om kildene
deres. Antallet kombinasjoner kildene faktisk produserer er begrenset, så det
korpusbrede tallet synker for hver import uansett kvalitet — nøyaktig det en
ratchet ikke skal gjøre.

Per arv diskriminerer det derimot skarpt, og rangeringen stemmer med det vi
visste om kildene fra før:

| Arv | Unike styrkesett | |
|---|---:|---|
| Lerkendal | 43 % | de to tynneste kildene |
| Marienlyst | 45 % | |
| Høddvoll | 52 % | v2-kildene som avstår ofte |
| Consto Arena | 63 % | |
| **Briskeby** | **82 %** | over medianen |
| Fredrikstad, Romssa, Color Line | 100 % | |

Median 82 %, gulv satt på 40 % rett under Lerkendal. Bittestet ved å male hele
Start-arven på posisjonsmal: Sør Arena faller til 9 %.

Det korpusbrede tallet blir stående som en løs bunnlinje på 50 %, ikke som
ratchet — det fanger et kollaps, ikke en fortynning.

Briskeby er lagt til i den navngitte lista over arver med et ekte hull: 26 av 81
uten dokumenterte styrker, tak 34 %.

Nær-duplikat-vakten fant ett par, to menn: Rosenborgs midtstopper Svein
Haagenrud mot HamKams keeper Svein Inge Haagenrud, «en av klubbens beste»
gjennom åtte sesonger.

### Mjøndalen: fra 0 til 83 navn, og vakten som byttet form igjen

Cupmester i **1933, 1934 og 1937**, seriesølv i 1976 — og klubben lå i
2. divisjon uten bane og uten ett eneste navn. Consto Arena er lagt inn som
sted. 83 av 85 inn, bare to utelatt på posisjon.

Samme v2-form som Hødd, men en klart bedre kilde: **85 unike
kvalitetssetninger OG 85 unike historikkfelt**. Den sier likevel fra om sine
egne hull, og det gjelder **31 av 85** — de fleste fra cupmesterlagene, der
kilden bare har «fast på cupmesterlaget 1937». Ni til er moderne spillere hvis
eneste påstand er *overgangsverdi*, som ikke er en ferdighet.

Epoken gikk nesten av seg selv: tre av fire kategorier daterte seg selv, og
90 %-terskelen avviste den fjerde — «Øverste Mjøndalen-legende» står 21
historiske mot 3 moderne, altså 87,5 %. Terskelen hadde rett for tredje gang:
den ene udaterte i kategorien er klubbens moderne kaptein gjennom opprykkene,
ikke en cupvinner fra 1930-tallet.

#### Andre gang huset lærer at en korpusbred andel er feil form

Vakten fra Hødd-runden — «andelen uten dokumenterte styrker vokser ikke» — sto
på 1,2 % av hele korpuset. Mjøndalen tok den til 2,4 %, og det er nettopp den
formfeilen per-klubb-målingen ble innført for å rette da styrke-settene led av
den samme: **en andel av 1800 spillere blir uskarpere for hver import.**

Målingen er nå per arv, og de to arvene med et ekte hull står navngitt med sin
målte verdi:

| Arv | Uten dokumenterte styrker | Tak |
|---|---:|---:|
| Høddvoll | 13 av 69 (19 %) | 21 % |
| Consto Arena | 32 av 83 (39 %) | 41 % |
| *alle andre* | 0 | 5 % |

Da kan de to ikke vokse, og en ny kildeløs klubb kan ikke gjemme seg i
gjennomsnittet. Bittestet begge veier: åtte tomme lister på Nordre Åsen feller
femprosentstaket, og tre flere på Høddvoll feller Høddvolls eget.

Profilunikheten måtte deles på samme måte og av samme grunn. En spiller uten
dokumenterte styrker har ingen individuell påstand å skille seg på — profilen
hans er posisjon pluss epoke pluss klassetak, og han *skal* ligne andre med
samme posisjon og epoke. Målt: **86,2 % blant de dokumenterte**, 56,8 % blant de
44 uten (største klon 5 — posisjon og epoke skiller dem fortsatt). Blandet blir
tallet 85,5 %, og da måler ratcheten hvor mange udokumenterte spillere som
nettopp ble importert, ikke hvor godt profilene skiller folk fra hverandre.

Nær-duplikat-vakten fant ett par, to menn: Tromsøs historiske spiss Petter
«Kykkeliky» Jensen mot Mjøndalens moderne forsvarsspiller Petter Eichler Jensen.

### Hødd: fra 0 til 69 navn, og kilden som sa fra om sine egne hull

Cupgullet i 2012 (1–1 mot Tromsø, 4–2 på straffer), og en gullalder klubben
selv daterer til 1963–1972. Høddvoll er lagt inn som sted. 58 nye navn, 11
koblet på, **16 utelatt** på «Historisk utespiller».

Dette er den vanskeligste kilden i hele rekka, og den eneste som **sier fra**.

#### Førsteutgaven var en posisjonsmal

Den hadde **fem kvalitetssetninger for 85 profiler**, og de fem var én per
posisjonsgruppe — midtbane, forsvar, spiss, ving, keeper. 85 ekte, navngitte
menn ville blitt fem profiler. Til sammenligning hadde de seks kildene før
Bryne 100 % unike setninger.

Andreutgaven erstattet dem, men ikke ved å finne nytt materiale. For **28 av 85**
er svaret ordrett:

> «Den dokumenterer ikke en individuell teknisk eller fysisk ferdighet **som bør
> importeres som strength uten ny kilde**.»

Det er kilden som selv trekker grensen, og den grensen er respektert. Tre til
har en påstand som ikke er en ferdighet («dokumentert høy historisk intern
vurdering», «langvarig fotballfaglig klubbrolle etter spillerkarrieren») — en
klubbrangering er nettopp det ene tallet dette prosjektet nekter å ha.

Etter posisjonsfilteret og to sammenslåinger står **13 spillere uten
dokumenterte styrker**. Verifisert i motoren: de får 58 verdier fra posisjons-
og epokegrunnlinja, og **null av dem er merket `belagt`**. Spillet innrømmer at
det ikke vet, i stedet for å finne på.

#### Metrikken måtte deles i to

`strengthShare` spør: er styrkene lest per spiller, eller **malt** per posisjon?
En tom liste er ingen av delene. Å telle de 13 som én kollisjon er sant om
strengene og usant om saken — en malt spiller har fått en påstand uten dekning,
en tom har ikke fått noen.

Målingen er derfor delt:

| Vakt | Måler | Grense | Målt |
|---|---|---|---|
| Unike styrke-sett | blant dem som **har** styrker | > 0,60 | 60,5 % |
| Uten dokumenterte styrker | andel av hele korpuset | **< 1,2 %** | 0,7 % |
| Tomme lister utenfor Høddvoll | skal være null | 0 | 0 |

Den andre er en **ratchet nedover** — den kan bare krympe. Til sammen er de tre
strengere enn den ene var: en tom liste ligner ikke en mal, så den gamle
metrikken ville aldri fanget en kildeløs klubb. Nå gjør den nye det. Alle tre er
bittestet; 12 flere tomme lister feller den på 1,4 %, og én tom liste utenfor
Høddvoll feller den tredje ved navn.

#### Epoken: to kategorier nektet igjen, og slekt avgjorde fire

«Øverste Hødd-legende» (13 moderne mot 7 historiske) og «Stor total karriere»
(6 mot 3) er ekte blandede, og 90 %-terskelen fra Bryne avviste begge. Ti navn
måtte dateres for hånd.

Seks knytter kilden til klubbyggingen — «laget som etablerte Hødd i 1. divisjon»,
«generasjonen som bygget Hødd opp til nasjonalt toppnivå», «en av de historiske
Hødd-profilene». Karsten Ulstein daterer seg selv indirekte: han «la **senere**
ned 38 år som frivillig rundt A-laget».

De fire andre daterer kilden ved **slekt**, og det er uvanlig presist: Geir
Hasund er «sønn av Kjetil Hasund» (gullalderen 1963–1972) og Egil Ulfstein er
«andre generasjon Ulfstein», sønn av Jan Ulfstein (302 kamper 1962–1972). Ett
slektsledd etter gullalderen er moderne.

Nær-duplikat-vakten fant to par, begge samme mann og begge fra finalelaget 2012:
**Ørjan Nyland** (banens beste i finalen, senere Molde og landslaget) og
**Fredrik Klock** (kaptein og forsvarsleder, senere Aalesund).

### Bryne: fra 0 til 68 navn, og en terskel som slapp gjennom én feil

Cupgull i 1987, seriesølv på 80-tallet og europacup i 1981, 1983 og 1988 — et
lag fra Jæren som slo seg opp på arbeid. Bryne stadion er lagt inn som sted.

53 nye navn, 15 koblet på. **17 av kildens 85 står utenfor**, den største
utelatelsen så langt, og den er kildens egen ærlighet: de er navn fra klubbens
eldste bevarte lagbilde fra 1928 og fra opprykkstroppen i 1975, ført med
posisjonen «Historisk utespiller». Kilden vet at de spilte ute, ikke hvor.
Posisjon styrer arketyper, roller, styrker og svake sider, så en gjettet
posisjon er en påstand om en ekte mann.

Det henger sammen med et annet tall: **66 unike kvalitetssetninger for 85
profiler**, den første kilden siden Rosenborg som gjenbruker. Én eneste setning
— «Klubblojalitet, pionerånd, arbeidsvilje og historisk lagverdi» — dekker alle
20 i pionerkategorien. Den beskriver kategorien, ikke spillerne. 17 av de 20
faller ut på posisjon uansett, så gjenbruket rammer tre navn.

#### Terskelen ble hevet fra 80 % til 90 %, og Bryne er grunnen

Regelen fra Skeid lar de daterte profilene i en kategori datere de udaterte, når
kilden har vist nok til det. Terskelen sto på 80 %.

«Øverste Bryne-legende» har **11 daterte før 2000 og 2 etter — 84,6 %**, altså
innenfor. Men blant de 12 udaterte i samme kategori ligger **Tommy Høiland**, en
Bryne-utviklet angrepsspiller fra 2010-tallet. En kategoridom på «historical»
ville datert ham feil, og ingenting ville sagt fra.

80 % var altså løst nok til å slippe gjennom én feil. De tidligere kildene taper
ingenting på 90 %: hver eneste kategori som fikk en dom hos Skeid og Moss var
100 % entydig (20/20, 25/25, 8/8, 16/16, 18/18).

Prisen er at Bryne får **null kategoridommer** for sine to store kategorier, og
at 17 profiler må dateres for hånd. Hver av dem står navngitt i importen med
kildens egen setning som begrunnelse, og alle er `utledet`:

| Grunnlag | Navn |
|---|---|
| Klubbrekorder (596/504/371/274 kamper eller mål) bygget i toppserie- og europaperioden | Høyland, Eskeland, Reime, Vold |
| Kilden bruker selv ordet «historisk» om dem | Sigbjørnsen, Andersen, Rangnes, Braut |
| «Toppserieperioden … den brede lokale stammen» = 1975–1993 | Mellemstrand |
| Den ene moderne blant legendene | Høiland |
| «Stor total karriere», hver beskrevet med klubben de gikk til | Håland, Grødem, Braut Brunes, Gauseth, Baldvinsson, Herrem, Hansen |

«Stor total karriere» kunne ikke få en kategoridom heller: 4 av de daterte er
moderne og 2 historiske, så **selvkontrollen forbød den** — den samme kontrollen
som tillot dommen hos Moss.

Nær-duplikat-vakten fant ett par, og det er samme mann: **Erling Braut Haaland /
Erling Haaland**, 16 A-lagskamper i OBOS-ligaen for Bryne i 2016 før Molde,
Salzburg, Dortmund og Manchester City. Bryne-importens kategoriregel ga ham 86;
katalogen har 97, og sammenslåingen tar det høyeste.

### Moss: fra 0 til 82 navn, og en sammenslåing vakten ikke kunne se

Seriegullet i 1987 kom under Nils Arne Eggen, cupgullet i 1983, seriesølvet i
1979 — og europacup mot Bayern München og Real Madrid. Klubben lå i OBOS-ligaen
uten bane og uten ett eneste navn. Melløs er lagt inn som sted.

64 nye navn, 18 koblet på. **Tre står utenfor**: kilden oppgir «Historisk
utespiller» som posisjon for Trygve Løken, Håkon Askerød og John Olsen. Det er
ærlig av kilden — den vet at han spilte ute, ikke hvor — men posisjon styrer
arketyper, roller, styrker og svake sider, så en gjettet posisjon er en påstand
om en ekte mann. De står utenfor til en kilde sier hva de spilte, samme
avgjørelse som for Lyns to navn uten posisjon.

95 % av frasene var dekket av de ti tidligere ordbøkene, og 98 % av
ferdighetssettene er unike internt.

#### Kategorien som ikke kunne datere seg selv — igjen

«Stor total karriere» har 20 profiler og **bare én datert**, altså under
terskelen på tre. Terskelen gjorde jobben sin ved Skeid, der nøyaktig den
kategorien blandet Braaten med Arne Natland fra «en tidlig
landslagsgenerasjon», og en majoritet ville datert tre menn feil.

Her er den ikke blandet, og det er **lest, ikke antatt**: alle 19 udaterte
beskrives med klubben de gikk til — Wimbledon, Austria Wien, Aberdeen, Dundee
United, Örebro, Viborg, Odense, Crystal Palace, Sundsvall — og hver eneste er en
1990-/2000-tallsspiller. Kilden har dessuten en egen kategori for de gamle
(«Historisk pioner / epokeprofil», 16 av 16 datert før 2000).

Avgjørelsen er derfor tatt på **kategori** og ikke på ni enkeltnavn, den står
synlig i importen, og den **kontrolleres mot kilden**: sier én eneste datert
profil i kategorien noe annet, kaster importen.

#### Feilen vakten ikke kunne se

Navnenøkkelen fjerner kallenavn i «...», så kildens «Nils Eriksen» traff
katalogens **«Nils «Påsan» Eriksen» fra Odd** — og importen slo dem sammen.

Odds Påsan spilte 208 obligatoriske kamper for Odd mellom 1929 og 1939.
Moss-kilden beskriver sin Nils Eriksen som klubbens store førkrigslandslagsprofil
med 47 landskamper *mens han spilte i Moss*. Begge deler kan ikke stemme om
samme mann i samme tiår.

**Dette er en feil nær-duplikat-vakten ikke KAN fange.** Resultatet er ikke to
like navn — det er én spiller på to baner, som er nøyaktig det dataene skal se
ut som når en mann faktisk spilte begge steder. Den ble funnet ved å lese hva
kildene sier om hverandres menn, ikke av en måling.

Å smelte to dokumenterte klubbkarrierer sammen er den ene feilen som ikke kan
angres, så tvilen faller ut til splitting. Moss-mannen bærer klubbsuffikset
katalogen allerede bruker for Tore Pedersen (RBK) og Sverre Andersen (Odd).

Motsatt vei: **Hans Deunk og Hans Jørgen Deunk er samme mann** — cupmester med
Moss i 1983, «langvarig forsvarsspiller rundt 1984-laget» hos Fredrikstad. Samme
posisjon, samme periode, og et etternavn som knapt finnes i norsk fotball
ellers. Slått sammen.

Tre menn heter nå Nils Eriksen i katalogen, og alle tre står gjennomgått: Odds
back fra 1930-tallet, Moss' førkrigsstopper, og Moss' keeper fra cup- og
seriemesterlaget i 1983 og 1987. I tillegg **Einar Aas / Einar Jan Aas** —
Aalesunds keeperkjempe fra 1951–1962 mot Moss-stopperen som spilte for Bayern
München og Nottingham Forest.

### Skeid: fra 0 til 100 navn, og en vakt som navnga en klubb

**Åtte cupgull mellom 1947 og 1974 og seriegullet i 1966** gjør Skeid til en av
Norges mest titteltunge klubber — og den lå i **2. divisjon** uten bane og uten
ett eneste navn. Nordre Åsen er lagt inn som sted; id-en følger konvensjonen og
må verifiseres mot History Go.

78 nye navn, 22 koblet på. Kilden er tydelig **mer forsiktig** enn de siste:
bare 40 av 100 profiler har «Høy» kildesikkerhet, 35 «Middels–høy» og 25
«Middels». Det er ærlig for en klubb hvis dokumenterte storhet ligger et halvt
århundre tilbake, og forsiktigheten leses som den er — «Middels–høy» blir M.
Provenansen rundes aldri opp.

Det viser seg også i tallene: **81 % unike styrkesett internt**, det laveste av
de seks siste kildene, fordi den moderne troppen beskrives med korte stikkord
(«Allsidighet, disiplin, arbeidskapasitet») der de eldre profilene får hele
setninger. Korpusandelen falt fra 60,4 % til 60,0 %, og grensa blir stående på
0,59 — **en ratchet går ikke ned.** Fallet er kildens egenskap, ikke en feil.

#### La de daterte profilene datere de udaterte

43 av 100 profiler er udaterte, og Skeid har verken Aalesunds moderne fasit
eller Haugesunds klubbtilhørighet å falle tilbake på: klubben har både et
dynasti på 50- og 60-tallet og en moderne tropp.

Men kilden svarer selv, og svaret er målbart i den. Innenfor hver kategori er
de **daterte** profilene entydige:

| Kategori | Daterte | Dom |
|---|---|---|
| Øverste Skeid-legende | 20 av 20 før 2000 | historical |
| Historisk cup-/gullalderprofil | 25 av 25 før 2000 | historical |
| Sterk samlingsspiller / moderne profil | 8 av 8 etter 2000 | modern |
| **Stor total karriere** | **2 daterte** | **ingen dom** |

Kategorien er altså et datosignal — men bare der kilden har vist det. Regelen
krever minst tre daterte og minst 80 % enighet, og **«Stor total karriere»
klarte ikke det.** Vakten kastet, og den hadde rett: kategorien inneholder både
Braaten, Elabdellaoui og Aleesami *og* Arne Natland fra «en tidlig
landslagsgenerasjon». En majoritet ville datert tre menn feil.

For dem svarer kilden med **ord i stedet for tall** — «en tidlig
landslagsgenerasjon», «en sterk norsk etterkrigsperiode», «historisk
landslagsprofil». Det er like mye kildens egen datering som et årstall, og
teller derfor `belagt`. Andelen belagte epoker gikk fra 31,1 % til **32,8 %**.

Nøyaktig **én** spiller ble stående uten noe signal: Morten Vinje, «15
landskamper og Skeid-spiller». Han står i en **navngitt** unntaksliste i
importen med begrunnelsen i klartekst (den personlige konteksten sier «uten
samme ettertidssynlighet som de største legendene»), merket `utledet`. Blir
siste utvei en stille gren, daterer den hele arver uten at noe sier fra — det
var Aalesund-feilen. Står en ny udatert spiller ikke i lista, kastes det.

#### Navnenøkkelen slettet bindestreken

Importen fant ikke «Pa-Modou Kah», som allerede sto i katalogen, fordi
nøkkelen fjernet bindestreken i stedet for å gjøre den til mellomrom:
`pamodou kah` mot kildens `pa modou kah`. Resultatet ville vært en **duplikat
person** — den dyreste feilen i denne katalogen. 29 navn har bindestrek.

Nær-duplikat-vakten ville tatt den i etterkant (ett tegns avstand), men det er
bedre å ikke lage den. Samtidig translittereres de slaviske tegnene katalogen
faktisk inneholder: uten det ble «Dočkal» til `dokal`, altså en bokstav som
forsvant sporløst. Målt: ingen nye kollisjoner utover de tre kjente parene med
klubbsuffiks.

Nær-duplikat-vakten fant ett par til, og det er to menn: **Erik Johnsen /
Erik Johansen** — KFUMs keeper mot Skeids landslagsspiss med 39 landskamper fra
gullalderen. Johnsen og Johansen er to ulike etternavn, ikke en stavevariant.

#### Vakten som navnga en klubb

`sim:club-squad` sjekket at en klubb uten bane sier det rett ut — med **Skeid
hardkodet som eksempelet**. Så fikk Skeid bane, og vakten feilet fordi arbeidet
lyktes, ikke fordi noe var galt. Samme utløpte premiss som klubbstatus-andelen
hadde.

Den leser nå dataene: alle 38 klubber uten bane må si det, og alle 22 med bane
må la være. Den andre halvdelen er den som fortsatt består den dagen pyramiden
er komplett — en vakt som bare teller det som mangler, slutter å beskytte når
ingenting mangler.

### Haugesund: fra 0 til 100 navn, og tre klubber på én bane

Haugesund hadde **verken bane eller ett eneste navn** — den siste store norske
klubbhistorien uten noen av delene. Haugesund stadion er lagt inn som sted;
id-en følger konvensjonen og **må verifiseres mot History Gos egen id**.

94 nye navn, 6 koblet på. Kilden setter to rekorder til: **96 % av frasene var
allerede dekket** av de åtte tidligere ordbøkene — bare 15 var nye — og den har
**100 unike kvalitetssetninger for 100 profiler**, med 96 av 100 ferdighetssett
unike etter kartlegging.

To av de nye frasene lukker et ekte hull: `natural_fitness` var én av de fire
ferdighetene ingen spiller bar. «Tilgjengelighet» og «kampberedskap» er nettopp
den ferdigheten, og kilden sier ordet selv. Den ble altså ikke *spist* av en
ordbokoppføring, slik `marking` og `flair` var — den hadde bare aldri møtt en
kilde som sa det. Nå står `decisions` igjen som den eneste med null.

#### Tre klubber, én bane

Kilden behandler **FK Haugesund, SK Haugar og SK Djerv 1919 som én
Haugesund-pool uten å blande dem**: FKH ble stiftet i 1993 av de to
moderklubbene, Haugar nådde cupfinalen i 1961 og 1979, Djerv semifinalen i 1986
og øverste nivå i 1988. Hver profil bærer et eget `Klubb/arv`-felt.

Katalogen kan ikke holde den tredelingen. `clubStatus` er et kart fra *placeId*
til status, og alle tre spilte på samme bane — Haugesund stadion har vært byens
hovedarena siden 1920. Haugar og Djerv finnes heller ikke i seriepyramiden, så
egne steder for dem ville vært å finne opp klubber spillet ikke har.

Ett sted er derfor riktig, men **klubbskillet er ekte informasjon skjemaet ikke
bærer**, og det står her i stedet for å forsvinne stille. Kategorien bærer
mesteparten av det uansett: «Haugar-legende», «Djerv-legende», «Djerv–FKH-bro».

`Klubb/arv` gjør likevel én ting i importen — den daterer. 46 av 100 profiler
har ikke ett årstall, og der sier kilden tilhørigheten i stedet: FKH er etter
1993, Haugar og Djerv før 2000. Det er kildens eget ord, ikke en fallback, og
`eraSource` skiller dem: datert av kilden er `belagt`, utledet av klubben er
`utledet`. Resultat: 63 % moderne, 37 % historisk — som er en klubb med et
moderne toppfotballkapittel og to eldre moderklubber.

#### Fem par på én gang, og to av dem var samme mann

| Par | Dom |
|---|---|
| Morten Konradsen / Morten Ågnes Konradsen | samme mann — slått sammen |
| Bala Garba / Bala Ahmed Garba | samme mann — slått sammen |
| Tor Andreassen / Tor Arne Andreassen | to menn |
| Thore Pedersen / Tore Pedersen | to menn |
| Tor Nilsen / Tore Nilsen | to menn |
| Per Andreas Haftorsen / Per Haftorsen | to menn — **begge fra denne kilden** |

Konradsen er Bodø/Glimt-midtbanespilleren som kom til FKH i senere
eliteserieår, Garba den nigerianske spissen som gikk fra Start til Haugesund og
står med 62 mål på 152 kamper. Begge navneformene er riktige i begge tilfeller,
så den som allerede sto i katalogen beholdes.

Det siste paret er nytt av slaget: **to menn fra samme kilde**, ført hver for
seg av den. Haugars landslagskeeper Per Haftorsen (130 kamper 1967–1978, ti
A-landskamper) mot FKHs forsvarsspiller Per Andreas Haftorsen fra klubbens
første tiår. Vakten kan ikke vite det — posisjon og epoke avgjør, og det er
nettopp derfor hvert par gjennomgås for hånd.

### Aalesund: fra 1 til 90 navn, og en fallback som alltid bet

AaFK hadde bane og **ett navn** — Tor Hogne Aarøy, ført som
`club_profile`/`utledet` enda han er klubbens cupfinalescorer fra 2009. 79 nye
navn, 11 koblet på.

Kilden holder standarden fra Tromsø, Fredrikstad, Start og Odd: **90 unike
kvalitetssetninger for 90 profiler**, og **100 % unike ferdighetssett** etter
kartlegging — det høyeste noen kilde har gitt. **94 % av frasene var allerede
dekket** av de sju tidligere ordbøkene, også det en rekord; bare 19 fraser var
nye. Til gjengjeld skriver den kortere enn Odd — stikkord i stedet for
setninger — og sju profiler ender på to ferdigheter fordi kilden gjentar samme
sak med to ord («Reflekser, reaksjoner», «Markering, duellstyrke»). Å telle dem
som to ferdigheter ville vært den samme pyntingen som usorterte styrkesett.

Nær-duplikat-vakten fant to par, begge samme mann: **Mustafa / Mostafa «Mos»
Abdellaoue** (feilstavet — slått sammen til den riktige stavemåten, slik
Cristian Gamboa ble) og **Sondre Fet / Sondre Brunstad Fet** (begge former
riktige — den som allerede sto i katalogen beholdes, som for Jarstein).

#### Epoken var utledet uten at noe sa det

`era` er en akse i ferdighetsprofilen (`eraProfiles`), altså en påstand om
hvilken fotball spilleren spilte. Importene utledet den av årstall i kilden,
med **`historical` som fallback** når kilden ikke oppga noe.

**46 av 90 AaFK-profiler har ikke ett eneste årstall.** Arven havnet derfor på
**59 % `historical` — for en klubb som kom til øverste nivå første gang i
2002.** Til sammenligning: Sandefjord 1 %, Stabæk 8 %, Fredrikstad 65 % (som er
riktig — ni seriegull mellom 1938 og 1961).

Epoken utledes nå av kildens egne to signaler: årstall i profilen, og
kategorien — «Historisk pioner» og «Historisk overgangsprofil» er de eneste to
kilden selv merker som historiske. Dokumentet sier dessuten rett ut at klubben
rykket opp i 2002 og at spillere fra før 2002 er inkludert *som unntak*.
Resultat: **18 %**, altså de tolv kilden merker pluss fire daterte før 2000.

#### To vakter ble skrevet først, og ingen av dem bet

Den ene målte epokespennet mellom klubbene, den andre korpusandelen. Bitetesten
— datér alle udaterte AaFK-profiler til `historical` igjen — gikk rett gjennom
begge:

| Vakt | Uten fallback | Med fallback gjeninnført | Bet? |
|---|---:|---:|---|
| Spenn mellom arvene | 66 pp | 66 pp | nei |
| Korpusandel `historical` | 42,7 % | 45,7 % | nei |

Spennet står stille fordi Sandefjord og Viking eier ytterpunktene uansett hva
Aalesund gjør, og tre prosentpoeng av korpuset er usynlig. **Én klubbs
epokemiks er ikke synlig i utdataene**, og det finnes ingen riktig fordeling å
måle mot — 59 % er tross alt korrekt for Fredrikstad.

Det som kan måles, er om påstanden er **belagt**. Spillerne har nå `eraSource`,
samme mønster som `classSource` og `clubStatusSource`: 414 `belagt` (kilden
daterte ham) mot 999 `utledet`. Grensa er en ratchet på 28 %, og den er lav med
vilje — 608 spillere står utenfor klubbkildene og har ingen registrert datering
i det hele tatt. Bitetest: 30 belagte satt til utledet feller den på 27,2 %.

Grensen er ærlig: en import som *lyver* om provenansen fanges ikke, like lite
som for `classSource`. Vakten flytter kostnaden dit den hører hjemme — den som
importerer må si hva kilden faktisk sa.

#### Tre ord katalogen ikke fikk bruke

Fire ferdigheter hadde **null** spillere: `marking`, `flair`, `decisions`,
`natural_fitness`. For to av dem var det ikke kildene som manglet, men
ordboka — én oppføring hadde spist ordet:

| Frase | Pekte på | Skal peke på |
|---|---|---|
| «markering» | `duels` | `marking` |
| «improvisasjon» | `chance_creation` | `flair` |
| «uforutsigbarhet» | `chance_creation` | `flair` |

**51 kildeprofiler sier «markering» rett ut**, og ferdigheten sto likevel på
null. Rettelsen ga `marking` 78 spillere og `flair` 7. Der kilden sier begge
deler («Markering, duellstyrke») legges den nye til; der ordet var eneste
grunnlag, erstatter den. `kreativitet` → `chance_creation` blir stående:
katalogens egen aliasliste sier `creativity` → `chance_creation`.

`decisions` (0 kildetreff) og `natural_fitness` (2) står igjen som ekte
kildehull, ikke ordbokfeil.

Første forsøk på reparasjonen tokeniserte hele kilden på nytt og sammenlignet.
Den rekonstruksjonen er ikke tro mot de eldre importene — de brukte andre
ordbokprioriteringer, andre tak og RBKs egen 3-token-regel — så 326 av 384 rader
avvek av grunner som ikke hadde med rettelsen å gjøre. Vakten avviste dem, som
den skulle, men den lot også ekte treff ligge. Andre forsøk bytter bare
ferdigheten som spiste ordet, der kilden sier ordet.

### Odd: fra 0 til 100 navn, og 47 fraser som aldri kom fram

Odd er **Norges eldste fotballklubb** (1894) med tolv cupgull, og hadde verken
bane eller ett eneste arvenavn. Skagerak Arena er lagt inn som sted etter samme
mønster som Marienlyst — id-en følger konvensjonen og **må verifiseres mot
History Gos egen id**; treffer den ikke, er klubben fortsatt spillbar på
grunntroppen, så det blir ingen blindvei.

78 nye navn, 22 koblet på. Kilden er den beste hittil målt på sine egne tall:
**100 unike kvalitetssetninger for 100 profiler**, og **95 av 100 ferdighetssett
unike** etter kartlegging. Den dekker 1894–2025, det lengste tidsspennet noen
kilde har levert, og det ga en frasetype ingen av de andre hadde: setninger om
*datidens* fotball («tidlig kombinasjonsspill», «sterk forståelse for datidens
direkte forsvarsspill»). De beskriver en ferdighet i sin epoke, ikke en annen
ferdighet, så de kartlegges som ferdigheten — epokejusteringen gjør
`eraProfiles` allerede.

**89 % av frasene var dekket** av de seks tidligere ordbøkene.

#### 47 ordbokfraser lagret et alias i stedet for ferdigheten

Katalogen har en `strengthAliases`-liste: tokens som *betyr* det samme som en
ferdighet. `one_v_one` betyr `one_vs_one`, `box_movement` betyr `box_presence`.
Motoren slår dem opp, så en spiller som bærer aliaset får ferdigheten lest.
Ingenting var ødelagt i spillet.

To ting var likevel galt, og begge var usynlige.

**Importene kaster aliaset.** De ender med `.filter((t) => ids.has(t))`, og et
alias er ikke en id. Ordbøkene hadde 47 fraser som pekte på et alias, og
treffet ble derfor filtrert bort til slutt — kilden sa noe om spilleren, og
spillet lagret det ikke. Målt: **12 profiler** hadde mistet en styrke
(Tromsø 8, Start 3, Fredrikstad 1). Nå er ordbøkene kanonisert mot aliaslista,
og tallet er null.

**69 lagrede styrker sto som alias.** Der importen ikke filtrerte, havnet
aliaset i dataene. Det virker — men målingen av unike styrkesett teller
strengene, ikke ferdighetene, så `one_v_one` og `one_vs_one` telte som to
forskjellige ferdigheter. Tallet pyntet på seg selv, nøyaktig som usorterte
sett gjorde det. De 69 er kanonisert, og 11 kollapset mot en form som allerede
sto der.

Kanoniseringen følger **aliaslista**, ikke min egen lesning, med tolv navngitte
unntak der frasen sier noe aliaset ikke sier: «én-mot-én-forsvar» blir `duels`,
ikke `one_vs_one`, som ligger i teknikk-gruppa og handler om å komme forbi
mannen. Å følge aliaset der ville gjort en stopper til en dribler.

`audit:attributes` feller nå et lagret alias direkte. Vakten over den — «alle
styrke-tokens løser til en ferdighet» — godtok begge former, fordi motoren gjør
det, og derfor feilet ingenting på ti importer.

Netto: andelen unike styrkesett gikk fra 55,6 % til 57,0 %. Den ordrike kilden
løftet den, kanoniseringen tok tilbake det som var pynt.

Nær-duplikat-vakten fant tre par, og alle tre var noe:

| Par | Dom |
|---|---|
| Rune Jarstein / Rune Almenning Jarstein | samme mann — slått sammen |
| Fredrik Nordkvelle / Fredrik Lund Nordkvelle | samme mann — slått sammen |
| Sverre Andersen / Sverre Andersen (Odd) | to menn — ført med klubbsuffiks |

De to første er mellomnavn-regelen som Rosenborg-kilden tvang fram, og den
betalte seg her: landslagskeeperen sto ført både med og uten «Almenning».
Den tredje er det reneste tilfellet av samme navn, to menn, hittil — Vikings
Sverre Andersen er keeper med 482 kamper og 41 landskamper, Odds er spiss med
61 mål på 80 kamper mellom 1911 og 1920. **Posisjonen alene avgjør det.**

### Start: fra 2 til 85 navn

Start hadde bane og **to navn** — to seriemesterskap representert ved Erik
«Myggen» Mykland og Svein «Matta» Mathisen. 69 nye navn, 16 koblet på.

Kilden holder samme standard som Tromsø og Fredrikstad: **85 unike
kvalitetssetninger for 85 spillere**, 81 ulike ferdighetssett etter
kartlegging. Og ordbøkene begynner å konvergere — **71 % av frasene var
allerede dekket** av de fem tidligere kildene, mot 0 % da Vålerenga-ordboka
ble skrevet. Det er et fotballvokabular som har satt seg, ikke seks separate.

Nær-duplikat-vakten fanget **Arvid Knutsen / Arvid Knudsen**. Denne gangen er
det to menn: Vikings hurtige ving fra gullperioden og Starts midtbanespiller
med over 200 kamper fram til 1974. Knutsen og Knudsen er to ulike etternavn,
ikke en stavevariant — men vakten kan ikke vite det, og det er nettopp derfor
hvert par må gjennomgås for hånd.

### Fredrikstad: fra 4 til 100 navn

Fredrikstad hadde bane og **fire navn** — ni seriemesterskap og tolv
cupmesterskap representert ved fire spillere. Det var det største avviket
mellom hva en klubb er og hva katalogen visste om den.

75 nye navn, 25 koblet på. Kilden er på høyde med Tromsø: **100 unike
kvalitetssetninger for 100 spillere**, og 98 ulike ferdighetssett etter
kartlegging.

**Nær-duplikat-vakten fant enda en ekte duplikat.** Katalogen hadde «Christian
Gamboa» på Lerkendal som `squad_profile` 79 — Rosenborg-importens stavemåte —
og Fredrikstad-kilden har den riktige, «Cristian Gamboa», som `elite_career`
85. Samme costaricanske høyreback, som spilte for FFK før Rosenborg, West
Bromwich og Celtic. Oppføringene er slått sammen på den riktige stavemåten.
Det er fjerde gang den vakten finner samme spiller lagt inn to ganger, og
tredje gang det er en stavevariant.

### Tromsø: 81 profiler, to byttede posisjoner, og en måling som pyntet på seg selv

Tromsø var den siste malgenererte arven — 38 av 81 på posisjonsmalen. Kilden
er den mest spesifikke i hele arbeidet: **81 unike kvalitetssetninger for 81
spillere (100 %)**, på linje med Vålerenga og bedre enn Rosenborg og
Strømsgodset. Alle 81 fikk styrker lest fra sin egen setning, og arven står
nå på 0 av 81.

**Trettiseks posisjoner var gale, og to av dem var byttet om.** Katalogen
hadde Tore Rismo som keeper og Bjarte Flem som midtbanespiller. Kilden sier
det motsatte, og sier det utvetydig: Flem «reddet straffe i opprykkskampen mot
Moss og var førstekeeper på cupmesterlaget i 1986», mens Rismo var «teknisk
nøkkelspiller» og «målscorer til 4–1 i cupfinalen i 1986». To spillere hadde
byttet rolle med hverandre, og ingen vakt kan se det — posisjon er en påstand
bare en kilde kan avgjøre.

Kilden brukte også **«kant»** der de andre skrev «ving», og posisjonstolkeren
min hadde ingen regel for det. «Høyrekant» og «Venstrekant» falt gjennom til
neste ledd i setningen, så tre spillere fikk sekundærposisjonen sin som
primær. Feilen ble synlig fordi jeg leste gjennom alle 37 endringene i stedet
for å telle dem — det var også slik Rismo/Flem-byttet ble oppdaget.

Malen manglet dessuten **WB** helt. Den ble skrevet for de ti posisjonene de
tidligere kildene brukte, og «vingback» dukket først opp her. Den arver
backmalen: samme krav, mer bane å dekke.

### Målingen som pyntet på seg selv

Etter importen sto styrke-settene på **62,0 %** — det høyeste noensinne. Så så
jeg på den største klongruppen, og den var tolv moderne midtstoppere med
«hodespill, duellspill, posisjonering» — de samme tre ordene fra **tolv
forskjellige klubbkilder**, i ulik rekkefølge.

Rekkefølgen betyr ingenting for utledningen. Den betydde alt for målingen:
settene ble talt som strenger, så `[heading,duels,positioning]` og
`[duels,positioning,heading]` var to «unike» sett. Sorteres settene før de
telles, faller tallet fra 62,0 % til **51,6 %**.

**Ti prosentpoeng av variasjonen var permutasjoner**, og grensene jeg hadde
ratchetet til 0,52 og 0,55 hvilte delvis på den støyen. Det er samme feil som
alias-kanoniseringen ble innført for å hindre, ett ledd lenger ut: en måling
som teller synonymer eller rekkefølge i stedet for spillere.

Grensa er satt på nytt fra bitetester på den ærlige målingen — Tromsø til mal
gir 44,6 %, Vålerenga 41,5 %, Rosenborg 48,0 % — så 0,49 feller alle tre med
2,6 poengs margin. Uniktheten står på **81,8 %** med grense 0,81.

Klontaket er **hevet** fra 12 til 14, og det er en bevisst lettelse: de tolv
midtstopperne er en grense for hva kildene sier, ikke en malimport, og et tak
på 12 ville felt neste ekte import av en midtstopper. Det som faktisk fanger
en malgenerert arv er per-klubb-målingen.

### Lyn: 82 navn, og arven flytter ut av Eliteserien

Lyn er den første klubben utenfor Eliteserien som får arv, og den fjerner en
antakelse som aldri var uttalt: at arv følger tabellplass. Lyn ligger i
OBOS-ligaen og har likevel den femte største historien i katalogen — stiftet
1896, med på å etablere NFF, to seriemesterskap, åtte cupmesterskap, **seks
spillere på OL-bronselaget i 1936**, The Double i 1968 og europeisk kvartfinale
mot Barcelona i 1969.

63 nye navn, 19 koblet på — den høyeste koblingsandelen så langt, fordi Lyn
leverte spillere til nesten alle de andre klubbene i katalogen.

**Banen fantes allerede.** `data/football_clubs.json` sa `ground: "Bislett"`, og
`bislett_stadion` lå i unlocks som *fysisk treningskilde* — hurtighet og
utholdenhet. Den er fortsatt det; treningsunlockene er urørt. Rollen sier nå
begge deler (`historical_club_ground_and_physical_training_source`), og
importskriptet kaster hvis banen den kobles til er en nasjonalarena — det er
regelen om at ett besøk på Ullevaal ikke skal sikre en nasjons beste spillere.

Jørgen Juve og Arne Brustad lå fra før på Gressbanen og Ullevaal. De er Lyns to
største, og først nå er de faktisk plukkbare for klubben som eide dem.

**Nivåbåndets bunn tas i bruk for første gang.** `classTiers` har hatt en
`bredde`-bøtte (75–78) med **én** spiller i seg. Etter konkursen startet Lyn på
nivå sju, og gjenreisningsgenerasjonen — Schneider, Bydal, Sell, Breistøl,
Joakim Pedersen Strand — hører hjemme der. Det er ikke en nedvurdering, det er
divisjonen de faktisk spilte i, og båndet fantes nettopp for dette.

**To navn er utelatt, og det er verdt å si hvorfor.** Kilden anbefaler 84;
importen la inn 82. Mame Alassane Niang og Diego Guastavino står bare i
navnelista i avsnitt 8 og har **ingen posisjon noe sted i dokumentet**. Posisjon
er det mest bærende feltet i datamodellen — den styrer arketyper, roller,
styrker og svake sider — så å gjette den er en påstand om en ekte spiller. De
går inn i det øyeblikket kilden sier hva de spilte.

**To koblinger er usikre, og står som det.** Knut Berg lå som spiss på Aspmyra;
Lyn-kilden identifiserer ham som bror av Harald «Dutte» Berg og som
«balanserende midtbanespiller», så posisjonen er rettet til CM — denne kilden er
den som sier hva han spilte. Kristian Henriksen lå som `utledet` på Sarpsborg
stadion fra Fredrikstad-lista; begge kilder beskriver en «half» fra
1930-tallet med VM i 1938, så de er koblet til én spiller og nivået satt til
`belagt`. Er det to menn, er det den oppføringen som er feil. Samme forbehold
som for Fredrik Thorsen.

John Obi Mikel er Lyns versjon av Martin Andresen-testen: **høyest samlet
karrierenivå i katalogen etter Juve og Ronny Johnsen**, og `short_stay_star` på
Bislett på seks kamper. Matías Almeyda står ved siden av ham på fire.

### Sandefjord: 68 navn, og den siste eliteserieklubben uten arv

Sandefjord Fotball ble stiftet i 1998 som et samarbeid mellom IL Runar og
Sandefjord Ballklubb, og kilden trekker samme grense som for KBK og KFUM:
spilleren må ha representert **Sandefjord Fotballs A-lag**. Prestasjoner for
Runar, Sandefjord Ballklubb eller Eik teller ikke alene.

58 nye navn, 10 koblet på. Klubbens alder gir én konsekvens som ser ut som en
forenkling, men ikke er det: **alle 68 er `modern`**. Epokeaksen skiller ikke
noe her, fordi klubben ikke har noen historisk epoke å skille på. Profilene
skiller seg da på det som faktisk varierer — posisjon, nivå og styrkene lest
fra kildens egne beskrivelser.

**Kilden oppgir sitt eget antall**, og jeg fulgte det: «Den anbefalte
Sandefjord-poolen består av 68 unike herrespillere.» Tre navn står i tabellene
uten å være i poolen — Hugo Keto, Tom Kristoffersen og Per Stensrud — og de er
utelatt. Det er samme disiplin som for Solskjær og KBK: der kilden trekker en
grense, trekker importen den også. (For Molde og Bodø/Glimt sa kilden
uttrykkelig at navn utenfor poolen «bør også inn»; her sier den det ikke.)

To nivåer rettet fra `utledet` 79, begge fordi denne kilden bærer karrieren de
gamle oppføringene manglet: Vadim Demidov til `belagt` 83 (landslag, La Liga,
Bundesliga, MLS) og Jørgen Jalland til `belagt` 81 (31 mål på 75 kamper,
deretter Vålerenga og Rubin Kazan).

**Én kobling er usikker, og står det.** Katalogen hadde en «Fredrik Thorsen» fra
Vålerenga-lista: `utledet` 79, epoke `historical`, og styrker rett fra
spissmalen — altså et bart navn uten karrierepåstand. Sandefjord-kilden
beskriver en spiss som scoret i kvalifiseringen i 2003 og i cupsemifinalen i
2006, altså `modern`. Jeg har koblet dem til én spiller og skrevet inn den
dokumenterte karrieren, fordi katalogen holder én person per navn overalt
ellers, og fordi VIF-oppføringen uttrykkelig ikke påsto noe. Er det to
forskjellige menn, er det denne oppføringen som er feil.

Martin Andresen er den skarpeste testen på at klubbstatus ligger per bane: han
har **høyest samlet karrierenivå** av alle som har spilt for Sandefjord, og
`short_stay_star` på Jotun Arena — tre kamper. Kilden sier det selv.

Med Sandefjord inne har **ingen klubb med bane tom arv**. Null-raden i tabellen
over er borte, og vakten som sjekket den gikk dermed tom. Den er erstattet med
det motsatte kravet — hver klubb med bane *må* stå i tabellen — fordi en vakt
som slutter å ha noe å sjekke, slutter å beskytte.

Den erstatningen betalte seg med én gang: **Lyn var neste import**, og den nye
vakten felte den umiddelbart fordi klubben fikk bane og 82 navn uten at
tabellen nevnte den. Den gamle null-raden ville ikke sagt et ord.

### Klubbstatus hører til klubben, ikke spilleren

Hver arveplass har en `clubStatus` — klubbikon, klubblegende, elitekarriere,
gullalderens kjerne, nøkkelspiller, klubbprofil, akademi/eksport, stjerne med
kortere opphold eller troppsprofil — og et `clubStatusSource` som skiller
**kuratert klubbhistorie** fra **utledet**. 2244 statusoppføringer på 1869
spillere, 1526 belagte og 718 utledede.

Begge er **kart fra `placeId` til verdi**, ikke enkeltverdier:

```json
"clubStatus": {
  "intility_arena": "elite_career",
  "araasen_stadion": "elite_career",
  "kfum_arena": "short_stay_star"
}
```

Feltet var opprinnelig én verdi per spiller, og det holdt så lenge hver spiller
sto på én bane. Det er ikke lenger sant for 180 av dem, og KFUM gjorde det
umulig å late som: en spiller kan ikke være både klubblegende og kortvarig
gjest når statusen bare finnes i ett eksemplar. Alle 774 eksisterende spillere
er migrert, og `clubStatusFor(player, homePlaceId)` er den eneste veien inn —
motoren slår aldri opp en status uten å si *hvilken klubb som spør*. Hundreogto
spillere har i dag ulik status i ulike klubber, og `audit:attributes` krever at
det tallet er større enn null: faller det til null, er migreringen reversert.

Statusen lå en periode i to egne motorfiler, `football-club-player-profiles.js`
og `football-valerenga-player-profiles.js`, som ~900 linjer hardkodede
navnelister med normalisert navnematching. Symptomet sto i lista selv: den måtte
inneholde «Karl-Petter «Kalle» Løken», «Karl-Petter Løken» *og* «Mini Jakobsen»
som separate oppslag, fordi matchingen skjedde på navn i stedet for id.

Det er husregelen snudd på hodet. `data/*.json` er fasit; en motor med 900
linjer spillernavn er en katalog forkledd som kode. De to modulene er borte,
innholdet ligger i spillerdataene, og `listClubHeritagePlayers()` sorterer på
klassehøyde med status som skille ved likhet.

De 53 posisjonskorreksjonene modulene bar med seg er skrevet inn i
spillerpostene, der de hører hjemme. Resten av det de produserte — `strengths`,
`classSource`, `documentedPositions` — var gjenfortelling av felter spilleren
allerede hadde, og er droppet.

`audit:attributes` vokter nå både vokabularet, at hver status er i bruk, at ingen
enkeltstatus tar mer enn 60 %, og at **ingen motorfil hardkoder spillernavn**.
Alle tre bittestet.

### Sarpsborg og HamKam

Arven på Sarpsborg stadion dekker **byens fotball**, ikke ett klubbnummer:
Sarpsborg FK og Sarpsborg 08 deler bane i spillet, så Asbjørn Halvorsen (cupgull
1917, senere tysk mester med HSV) ligger i samme pool som Krépin Diatta og
Jørgen Strand Larsen.

HamKam viste seg like sterk: 26 navn fra Pål Jacobsen og Terje Kojedal via Finn
Thorsen og Jan Åge Fjørtoft til Cato Erstads klubbrekord på 506 kamper.
Kriteriet er at spilleren har **representert klubben** — det holder.

#### Tre klubber på én bane

Sarpsborg-kilden fylte de 32 navnene opp til **107**, og den holder tre klubber
fra hverandre: Sarpsborg 08 (49), Sarpsborg FK (33) og IL Sparta (10), pluss
kombinasjoner. `clubStatus` er nøklet på **placeId**, og alle tre spilte på
Sarpsborg stadion, så skillet kan ikke ligge i skjemaet. Det er nøyaktig samme
situasjon som Haugesund stadion (FK Haugesund, SK Haugar og SK Djerv 1919), og
det håndteres på samme måte: klubbene står her i dokumentet, statusen står på
banen. Forgjengerklubbenes profiler er `club_legend` — de er legender på
**banen**, som er det statusen faktisk måler.

#### Fire navnesammenfall importen ville koblet feil

Navnenøkkelen stryker kallenavn, og det er riktig for én mann stavet på to
måter. Kilden ga fire tilfeller der det er galt, og hver av dem ville blitt en
**stille feilkobling** — én spiller på to baner, med to menns karrierer:

| Navn | Den ene | Den andre |
|---|---|---|
| Knut Andersen | Skeids forsvarer, cupgull 1947 og 1958 | SFKs spiss, cupgull 1949 og 1951 |
| Einar Andersen | Mjøndalens «Gubbe», spiss og klubbikon | SFKs midtbane på cupmesterlaget 1917 |
| Egil Johansen | Vålerengas «Snapper'n», midtbane | Spartas angrepsspiller, NM-laget 1952 |
| Frode Larsen | Branns historiske høyreving | Sarpsborg 08s keeper i 2012-stallen |

Alle fire står nå med klubbsuffiks, slik katalogen allerede gjorde for Tore
Pedersen (RBK) og Nils Eriksen (Moss). To andre sammenfall — Glenn Roberts og
Erik Jonvik — er **samme mann i to klubber**, og er koblet med vilje; det er den
koblingen katalogen finnes for.

Feilen er bare delvis synlig for vaktene, og det er verdt å være presis om
hvor grensa går. Slettes den ene av to splittede spillere i ettertid, står
låsen igjen og peker i tomme luften, og `sim:club-squad` feller det
(bittestet). Men **oppstår sammenslåingen i importen**, blir det aldri noen
låst id som mangler, og ingenting feiler. Den varianten finnes bare ved å lese
de to kildene mot hverandre, slik Nils Eriksen ble funnet.

### Jerv: en kildeintern markør som kunne måles, og fire feilkoblinger

Jerv manglet bane — `ground: "Levermyr"` uten `placeId`. **72 navn** (62 nye, 10
koblet). Første **2. divisjons**-klubb med arv siden Skeid og Mjøndalen.

Kilden avstår 67 ganger av 85, men de atten som står igjen er nesten alle
konkrete **handlinger**: stupheadingen til 1–0 mot Brann i opprykksfinalen, fire
strafferedninger i samme kamp, opprykksmålet borte mot Rolvsøy i 1982. Det er en
kilde som husker kamper, ikke merittlister.

#### «Registrerte kamper» er en datering — og det lot seg måle

Med den nye representativitetsregelen nektet **tre av fire** kategorier, og 19
profiler sto uten epoke. Men kilden bruker en formulering systematisk: «180
**registrerte** Jerv-kamper».

Hypotesen lot seg teste mot de daterte profilene:

| | moderne | historiske |
|---|---:|---:|
| Med «registrerte» | **9** | **0** |
| Uten «registrerte» | 37 | 15 |

Ni av ni. Ordet markerer den registrerte statistikkens epoke, ikke bare et
kampantall — klubbens historiske rekordholder står til sammenligning med «514
kamper», uten. Det tok håndlista fra 19 navn til 7.

**En kildeintern markør som kan måles er alltid bedre enn en liste med skjønn**,
og forskjellen er at markøren kan vises å være feil.

#### Fire feilkoblinger

| Kilden | Katalogen | Avgjørelse |
|---|---|---|
| Arne «Nana» Olsen — Jervs kamprekordholder, 514 kamper | Arne Olsen — IL Sparta-angrepsspiller | To menn |
| Espen Rasmussen — kom fra Fløy til Jerv | Espen Stene Rasmussen — Egersund-legende, 321 kamper | To menn |
| Arne Olsen / Arve Olsen | begge i Jerv-kilden | To menn |
| Jo Stålesen | Jo Stornes Stålesen — Egersund «gjennom 2025» | **Samme mann** |

Den siste er den lærerike: Egersund har ham gjennom 2025, Jerv i «2026-forsvaret».
Der **kjeder tidslinjen seg sammen**, og det er positivt belegg — ikke bare et
navn som ligner. De tre andre har ingenting utenom navnet, og
mellomnavn-heuristikken har nå tatt feil fire ganger totalt.

### Den store gjelden, målt: 22 arver uten én eneste tom styrkeliste

En full sluttaudit av alle 42 klubbpooler (10.08.2026) konkluderte med at
klubbjobben ikke er ferdig. Tolv av kildefilene er bygget etter en eldre modell
der styrker og svakheter er «redaksjonelle scoutingvurderinger» — utledet av
rolle og karriere, ikke lest om den enkelte spilleren. Ti andre pooler kunne
auditen ikke sertifisere i det hele tatt, fordi filene ikke lot seg finne.

Forrige audit stoppet ved grensa: kildefeilen nådde ikke katalogen, fordi bare
påstandslaget importeres. **Denne gjorde det ikke.** De tolv legacy-filene ble
importert før v2-rørledningen fantes, og styrkene deres kommer derfra.

Det lar seg måle med ett tall:

| | arver | tomme styrkelister | styrker per spiller |
|---|---:|---:|---:|
| **Modellerte** (legacy + ikke-sertifiserte) | 22 | **0,0 %** | 3,70 |
| v2-arver | 16 | 52,9 % | 1,37 |
| Best dekkede v2 (Sandnes Ulf) | | 10,0 % | 2,67 |

**Null av 1951 spillere.** Det er ikke hva en kilde ser ut som. En kilde er taus
om noen — det er hele grunnen til at `KJENT_UDOKUMENTERT` finnes og setter tak
på hvor høy tomandelen får bli. Null tomme er hva en *generator* ser ut som.

#### De ti «ikke sertifiserte» er ikke et åpent spørsmål lenger

Auditen kunne ikke inspisere filene for Lillestrøm, Viking, Brann, Molde,
Bodø/Glimt, Kristiansund, KFUM, Sandefjord, Lyn og Stabæk, og skrev derfor at de
ikke kan sertifiseres. Katalogen svarer på det filene ikke kunne: **alle ti har
samme fingeravtrykk som de tolv** — 0,0 % tomme, 3,0–3,6 styrker per spiller.

Det er altså 22 arver som trenger source-only-passet, ikke tolv.

Motprøven ligger i de fire som allerede *fikk* rettingen i etterkant: Hødd
18,8 %, Sarpsborg 36,4 %, HamKam 40,7 % og Mjøndalen 43,4 % tomme. De ligger
mellom de to gruppene, som er nøyaktig der en delvis konvertert arv skal ligge.

#### Gjelden er nå tellbar, ikke bare beskrevet

`MODELLERTE_ARVER` i `sim:player-attributes` navngir de 22, og vakten går begge
veier:

- en arv på 40+ spillere uten én eneste tom liste **må stå på lista**;
- en arv på lista som *har fått* tomme lister er konvertert, og oppføringen skal
  ut.

Den andre halvdelen er den som teller ned. Skriptet skriver ut
`modellerteArver: { arver: 22, spillere: 1951, snittStyrker: 3.70 }` hver
kjøring, og tallet skal synke. Går det opp, er en ny arv importert med utfylte
felt.

Lista er en **inventarliste, ikke en dom over enkeltspillere**. Den står der
fordi gjeld som bare finnes i et opplastet auditdokument blir glemt.

#### Hva som faktisk gjenstår

Auditen ber om tre ting, og bare den ene er ren datajobb:

1. **22 arver gjennom source-only-passet.** Det krever kildefilene på nytt — de
   opprinnelige spillerlistene finnes, men ferdighetslaget må leses om fra
   individuell kilde. Uten filene kan ingenting av dette gjøres fra katalogen
   alene, for det som mangler er nettopp belegget.
2. **Filrydding** (duplikater, gamle versjoner) — utenfor dette repoet.
3. **18 klubber uten arv i det hele tatt**, alle i 2. divisjon. De er `pending`,
   altså ute av overtakelseslista, og det er ingen blindvei: alle 60 klubber har
   ligaprofil, så de spilles som motstandere med sin egen fotball. Nivå 3 har
   10 overtakbare klubber av 28.

Rekkefølgen er verdt å merke seg: å konvertere de 22 er større og viktigere enn
å legge til de 18. En arv som er feil er dyrere enn en arv som mangler.

### Første konvertering: Rosenborg, Tromsø og Vålerenga ut av gjelden

Tre v2-konverteringer av legacy-filene kom samtidig — 156, 81 og 126 profiler.
De er ikke importer: spillerne fantes fra før. Jobben er å **fjerne** et
ferdighetslag.

Filene gjør det enkelt å avgjøre hva som skal beholdes. Hver eneste profil har
samme setning i `Kvaliteter`-feltet — målt: **363 profiler, én unik
kvalitetskjerne per fil**:

> Ingen teknisk, fysisk eller mental ferdighet låses canonical fra legacy-filens
> gamle scoutingtekst alene.

Konverteringen er derfor total. 326 lister tømt, 10 satt til den v2-lesningen
som finnes for spilleren fra en annen klubb, 9 rørt ikke, 1 fjernet.

#### Det vanskelige var avgrensningen, ikke tømmingen

`strengths` ligger per **spiller**, ikke per arv, og 129 av de 363 står også på
en annen modellert bane. Én liste, to kilder, ingen måte å se hvem som bidro
med hva. Reglene som ble valgt:

| Spilleren står … | Handling |
|---|---|
| bare på modellerte baner | tømmes helt — verdiene har ingen kilde uansett hvilken de kom fra |
| også på en v2-bane | settes til v2-lesningen fra ordboka, det eneste med belegg |
| på en bane utenfor begge | **røres ikke** |

Den siste gjelder ni spillere, alle med `ullevaal_stadion` ved siden av klubben —
John Carew, Ronny Johnsen, Tore André Flo, Sander Berge, Stefan Strandberg, Rune
Jarstein. Nasjonalarenaene har egne påstander jeg ikke kan trekke fra her, og å
slette dem ville vært å rette én ukildet påstand med en annen.

Og som i Jerv-saken bærer én v2-fil en spiller ut av poolen: Vålerenga-fila sier
selv at **Joshua King aldri spilte VIFs A-lag** og fører ham i et eget
ikke-canonical vedlegg. 127 → 126.

#### Katalogen bar allerede splitten kildefila ikke kjente

Oppslaget måtte gjøres **banebevisst**. Katalogen har «Tore Pedersen (RBK)» ved
siden av Branns «Tore Pedersen», og navnenøkkelen stryker parentesen — et
globalt oppslag traff Brann-stopperen og ville tømt feil mann. Tre navn til sto
i kildefila med mellomnavn eller annen stavemåte: Harald Martin Brattbakk, Rune
Almenning Jarstein, Christian/Cristian Gamboa.

#### Konverteringen tvang begge klumpevaktene til å remåles

Å fjerne 326 ukildede styrkelister gjør profilene mer grunnlinjeformede. Det er
den ærlige retningen, og begge vaktene merket det:

| | før | etter | ny grense |
|---|---:|---:|---:|
| Toppbøtter, ærlig | 38,01 % | **40,44 %** | 0,42 |
| Toppbøtter, flat grunnlinje | 46,92 % | 44,32 % | |
| Profil-unikhet, ærlig | 85,12 % | **84,17 %** | 0,837 |
| Profil-unikhet, flat grunnlinje | 84,11 % | 83,31 % | |

Begge grensene er flyttet dit de fortsatt ligger mellom endepunktene, aldri
under bittet. Men det er verdt å se hva som skjer med **avstanden**: profil-
unikheten har 0,86 poeng til bittet, ned fra 0,96.

Det er en strukturell observasjon, ikke en tilfeldighet. Vakten finnes for å
fange en katalog som ligner sin egen posisjonsmal — og en katalog som slutter å
påstå ting den ikke kan belegge, *nærmer seg* posisjonsmalen. Jo mer ærlig
katalogen blir, jo svakere blir vakten. Den fungerer fortsatt, men grensa må
følge etter nedover, og regelen om å alltid remåle begge endepunktene er det
eneste som holder den meningsfull.

#### Taket måtte remåles på samme måte, av samme grunn

`KJENT_UDOKUMENTERT` telte alle spillerne på banen. Da Rosenborg ble tømt, gikk
Strømsgodset til 7 % tomme — uten at noen hadde rørt Strømsgodset-kilden — og
felte taket sitt. **Et tak som beveger seg når naboen konverteres måler naboen,
ikke kilden.**

Alle 23 tak er derfor remålt på **eksklusive spillere**, de med nøyaktig én
kilde. Rekkefølgen er den samme — den følger fortsatt hvor mye kilden siterer —
men nivåene er høyere, fordi fellesspillerne som pyntet på tallet er ute:
Notodden 78 % → 93 %, Sandnes Ulf 10 % → 14 %.

Den samme målingen gjør gulvet skarpt. Etter konverteringen står de tre på
83/83, 53/53 og 66/66 tomme blant sine egne, mens **alle nitten gjenværende
modellerte arver står på 0 av mellom 24 og 87**. Ingen gråsone — og det er
beviset på at eksklusiv måling isolerer konverteringen fra forurensningen.

**Gjelden: 22 arver og 1951 spillere → 19 arver og 1587 spillere.**

### Andre konvertering: Fredrikstad, Strømsgodset og Odd — og en vakt som mistet premisset sitt

344 profiler til, samme form: én unik kvalitetskjerne per fil. **301 lister
tømt, 7 satt til v2-lesning, 2 rørt ikke** (Martin Ødegaard og Rune Jarstein, som
begge også står på Ullevaal).

Fredrikstad traff 100 av 100 rent. Odd hadde to mellomnavn-varianter. Strømsgodset
hadde tre navn uten banetreff, og de tre er lærerike hver for seg:

| Kilden | Katalogen | |
|---|---|---|
| Mustafa «Mos» Abdellaoue | Mostafa «Mos» Abdellaoue | ett tegn i fornavnet — samme mann |
| Tobias Fjeld Gulliksen | Tobias Gulliksen | mellomnavn — samme mann |
| **Rolf Halvorsen** | *finnes ikke* | 274 kamper, men «Uavklart historisk hovedposisjon» |

Rolf Halvorsen er grunnen til at fila teller 144 og katalogen 143. Han faller på
den samme regelen som «Historisk utespiller»: uten posisjon kan det ikke bygges
en profil, og å gjette en ville vært posisjonsmalen kildene uttrykkelig sier de
ikke bruker. Han står navngitt i konverteringsskriptet, ikke stilltiende hoppet
over — et ukjent navn i en konverteringsfil er nesten alltid en feilkobling, og
det var slik «Tore Pedersen (RBK)» ble funnet.

#### Korpusandelen for profil-unikhet er pensjonert

Vakten «profilene skiller stort sett spillere fra hverandre» har vært en
ratchet, så en absolutt terskel målt mot et flat-grunnlinje-bitt. Etter seks
konverteringer holder ingen av delene. Denne gangen er svaret å **fjerne** den.

Tre målinger avgjør det:

1. **Bittet snudde.** Ærlig katalog 83,23 %, flat grunnlinje 83,30 %. Det finnes
   ikke lenger en terskel som slipper den ene og feller den andre.
   Posisjonsvektingen var aldri det som skilte *dokumenterte* spillere fra
   hverandre — den finnes for å gjøre en tier svak i forsvar — og da styrkene
   ble færre og ærligere, forsvant korrelasjonen som gjorde bittet brukbart.

2. **Målet er ikke monotont i feilen.** Malimport av 60 spillere gir 83,56 %, av
   100 gir 83,47 % — begge *høyere* enn den ærlige katalogen. Først rundt 150
   faller tallet.

   | malimport | unikhet |
   |---:|---:|
   | ingen (ærlig) | 83,23 % |
   | 60 spillere | **83,56 %** |
   | 100 spillere | **83,47 %** |
   | 150 spillere | 82,55 % |
   | 300 spillere | 79,54 % |

   En vakt som blir *grønnere* av feilen den skal fange, kan ikke reddes av en
   bedre terskel.

3. **Vakten som fanger feilen finnes allerede.** Bitt med en realistisk
   malimport — hele Molde-arven gitt posisjonsmalens styrker — feller
   per-klubb-målingen av seg selv, og med en skarpere melding:
   `aker_stadion: 8 unike sett av 89 (9 %)`.

Tallene regnes fortsatt ut og skrives ut, fordi trenden er verdt å se. De er
bare ikke lenger en port.

Dette er **femte gang** huset lærer at en korpusbred andel er feil form for en
vakt. De fire første gangene ble den skrevet om. Denne gangen ble den lagt ned,
og forskjellen er at det nå finnes en måling som gjør jobben bedre.

#### Toppbøttene lever fortsatt — og det er ikke tilfeldig

Den andre klumpevakten står: ærlig 41,50 % mot flat grunnlinje 44,63 %, grense
flyttet til 0,43. Asymmetrien er verdt å forstå. Toppbøttene måler *alle*
verdier hos *alle* spillere, også de uten dokumenterte styrker — og de er rene
posisjonsgrunnlinjer. Der biter en flat grunnlinje fortsatt hardt.
Profil-unikheten måler bare de dokumenterte, og det er nettopp den gruppa
posisjonsvektingen betyr minst for.

**Gjelden: 19 arver / 1587 spillere → 16 arver / 1244 spillere.**

### Tredje konvertering: Aalesund, Skeid og Haugesund — og en vakt kalibrert mot feil populasjon

290 profiler, samme boilerplate. **266 tømt, 1 satt til v2-lesning, 2 rørt ikke**
(John Arne Riise og Omar Elabdellaoui, begge også på Ullevaal). Skeid traff 100
av 100 rent; de tre andre navnene var mellomnavn-varianter regelen håndterer —
Sondre Brunstad Fet, Bala Ahmed Garba, Morten Ågnes Konradsen.

Haugesund stadion bærer tre klubber (FK Haugesund, SK Haugar, SK Djerv 1919), og
fila dekker alle tre. Konverteringen er nøklet på *bane*, så de følges ad.

#### Vakten som var kalibrert mot det den skulle fange

Per-klubb-vakten «styrkene skiller spillere fra hverandre» hadde gulv 0,40, satt
«rett under Lerkendal 43 % og Marienlyst 45 %» — de to laveste den gang. Etter
denne runden falt Sandnes Ulf gjennom på 40 %, og grunnen er lærerik:

> Legacy-filenes firetokens scoutingpakker var **varierte**. Modellering
> produserer variasjon. Da de forsvant, sto de tynne, *ekte* v2-kildene igjen
> som de laveste.

Gulvet var altså kalibrert mot nettopp den feilen vakten finnes for å fange, og
ble strengere jo mer ærlig katalogen ble.

Det andre problemet var det samme som traff taket og gulvet før: målingen talte
alle spillerne på banen, så Sandnes Ulf endret seg fordi *naboene* ble
konvertert. Fellesspillere mistet styrkene sine og falt ut av tellingen — og det
de tok med seg var nettopp den lånte variasjonen.

**Eksklusive spillere løser begge deler**, og den andre egenskapen er den
viktigste: et eksklusivt utvalg er **invariant under konvertering av naboer**.
Tallet flytter seg bare når denne kildens egne påstander endrer seg.

| | eksklusive spillere med styrker |
|---|---:|
| Sandnes Ulf | 32 % |
| Hødd | 39 % |
| Sarpsborg 08 / Kongsvinger | 48 % |
| median (21 arver) | 83 % |
| **bitt: hele Molde malimportert** | **9 %** |

Gulvet står nå på **0,25** — sju poeng under den laveste ærlige, godt over
bittet. Bittestet: malimportert Molde feller den på 15 %.

Dette er tredje vakt på rad som måtte over til eksklusiv måling, og mønsteret er
nå tydelig nok til å skrives ned som en regel: **en måling per arv må telle
spillere arven eier alene, ellers måler den naboen.**

**Gjelden: 16 arver / 1244 spillere → 13 arver / 954 spillere.**

### Fjerde konvertering: Start, Bryne og Moss — og to vakter som skiller lag

255 profiler, samme boilerplate. **192 tømt, 6 satt til v2-lesning, 2 rørt ikke.**
Start traff 85 av 85 rent.

Bryne og Moss hadde flere navn i fila enn i katalogen — 85 mot 68 og 85 mot 82 —
og hele differansen er profiler **uten oppgitt posisjon**. Sytten av dem er
Brynes eldste bevarte lagbilde fra 1928 ved Bryne Mølle. De ble aldri importert,
fordi en profil uten posisjon ikke kan bygges, og det er riktig at de fortsatt
ikke er det.

Unntaket er derfor generalisert i stedet for å liste tjue navn: et navn kan
mangle i katalogen **hvis og bare hvis kilden ikke gir ham en posisjon**. Alt
annet stopper konverteringen.

Og en feil verdt å ha med: `finn()` hadde en global fallback, og den koblet
Moss' posisjonsløse «John Olsen» til en helt annen John Olsen i katalogen.
Fallbacken er fjernet — **en konverteringsfil beskriver én klubbs spillere, så
oppslaget holder seg på banen.**

#### To korpusbrede vakter, to motsatte utfall

Begge måler «er styrkene lest per spiller eller malt per posisjon», begge er
korpusbrede, og begge falt i denne runden. Den ene ble lagt ned forrige gang,
den andre er beholdt — og forskjellen lar seg måle:

| spredt malimport | profil-unikhet | unike styrke-sett |
|---|---:|---:|
| ingen (ærlig) | 83,23 % | 45,54 % |
| 100 spillere | **83,47 %** ↑ | 41,75 % ↓ |
| 300 spillere | 79,54 % ↓ | 35,39 % ↓ |

Profil-unikheten **går opp** av en malimport på 100 og kunne derfor ikke reddes
av en terskel. Styrke-sett-andelen går ned, monotont, og da er remåling riktig
svar: grensa flyttet fra 0,50 til **0,43**, mellom den ærlige katalogen og
100-spiller-bittet.

Regelen som skiller dem er ikke «korpusbred eller per klubb», men **om målet er
monotont i feilen**. Det er det eneste som avgjør om en terskel kan finnes.

#### Vakten som ikke kunne overleve sin egen jobb

Meta-vakten «nok arver til å måle styrkespredningen per klubb» krevde 20 arver
med minst 20 eksklusive styrkebærende spillere. Målt: når alle 22 modellerte
arver er konvertert, står **åtte** igjen. Vakten ville felt siste etappe av
arbeidet den er del av.

Den beskyttet heller ikke mot det den så ut til å beskytte mot. En malimport gir
*alle* spillerne i en arv styrker, så den gjør arven kvalifiserende av seg selv —
per-klubb-sjekken er **selvbevæpnende** mot nettopp den feilen den finnes for.
Det eneste tallet fanger er at løkka har sluttet å kjøre, og til det holder et
gulv på 5. Den er nå navngitt som det den er: en røyktest.

**Gjelden: 13 arver / 954 spillere → 10 arver / 719 spillere.**

### Femte konvertering: Brann, Molde, Lyn og Viking — de fire auditen ikke fant filer for

316 profiler. **248 tømt, 6 satt til v2-lesning, 6 rørt ikke.** Alle fire
antallene stemte eksakt med katalogen (75, 89, 82, 70), som er den beste
indikasjonen på at filene er regenerert fra den samme importen.

Lyn-fila har et vedlegg med **egen nummerering** — «## 1. Jørgen Juve og Arne
Brustad» etter «## 82. Knut Berg» — og parseren leste første post der som en 83.
profil. Rader uten `Kvaliteter`-felt filtreres nå bort; et vedlegg har ingen.

#### Sju navn som skilte seg med ett tegn

Katalogen har lagret disse i ASCII-nære former som kildefilene skriver med tegn:

| Kilden | Katalogen |
|---|---|
| Jan Erik **Ø**sland | Jan Erik **O**sland |
| Kristj**á**n Flittie Onstad | Kristj**a**n Flittie Onstad |
| **Á**rmann Bj**ö**rnsson | **A**rmann Bj**ö**rnsson |
| Einar Sekkes**æ**ter | Einar Sekkes**e**ter |
| Thomas M**ø**rk | Thomas M**o**rk |
| Kåre Elvs**ås** | Kåre Elvs**aas** |
| Ingve B**ø** | Ingve B**øe** |

Konvensjonene spriker — `æ` er blitt `e` ett sted og `å` er blitt `aa` et annet —
så én translitterasjonstabell treffer ikke alle. Fall-tilbaket bretter ned til
a–z, slår sammen doble bokstaver og godtar **én redigering**, med kandidater
bare blant spillere på *denne banen* og krav om entydig treff. Hver kobling
skrives ut, fordi det er slik de gale ble funnet.

#### Toppbøttene flyttet før de rakk å felle noe

Grensa hadde 0,15 poeng klaring etter denne runden (43,85 % mot 0,44). Den er
flyttet til **0,45** nå, mellom ærlig 43,85 % og bittet 46,65 %, i stedet for å
bli stående som en snublestein for neste konvertering. Begge bitt kjørt: flat
grunnlinje og malimport på 100 feller begge.

**Gjelden: 10 arver / 719 spillere → 6 arver / 403 spillere.**

Igjen står Bodø/Glimt (47), KFUM (46), Sandefjord (41), Stabæk (41),
Kristiansund (29) og Lillestrøm (24).

### Sjette konvertering: KFUM, Bodø/Glimt og Sandefjord

223 profiler. **164 tømt, 3 satt til v2-lesning.** KFUM og Sandefjord traff rent,
66 av 66 og 68 av 68.

Bodø/Glimt hadde tre navn uten treff, og de deler seg i to slag. To ble tatt av
det diakritiske fall-tilbaket — Papa Alioune **N'Diaye**/Ndiaye og Knut Helge
**Nærås**/Nerås — mens den tredje viser en grense ved navnenøkkelen selv:

> Katalogen har **Jahn Ivar «Mini» Jakobsen**. Nøkkelen stryker klammene, så det
> som står igjen er «jahn ivar jakobsen». Fila skriver **Mini Jakobsen**.

Konvensjonen som ellers *hjelper* — den som kobler «Rune «Bolli» Bolseth» til
«Rune Bolseth» — gjemmer ham her, fordi kildefila bruker kallenavnet som
fornavn. Ingen automatisk regel kan bygge bro over det uten å koble på etternavn
alene, så han står i en navngitt kallenavnsliste, og oppføringen feiler høyt hvis
navnet den peker på ikke finnes på banen.

Bodø/Glimt hadde også 31 profiler som alt var tomme før denne runden. Det er
naboeffekten: de står også på arver som er konvertert tidligere. Det er nettopp
derfor alle per-arv-målingene teller eksklusive spillere.

**Gjelden: 6 arver / 403 spillere → 3 arver / 180 spillere.**

Igjen står **Stabæk (41), Kristiansund (29) og Lillestrøm (24)**.

### Gjelden er gjort opp: alle 22 modellerte arver er konvertert

Stabæk, Lillestrøm og Kristiansund var de siste, og alle tre traff rent — 75 av
75, 56 av 56, 49 av 49. **115 tømt, 8 satt til v2-lesning, 3 rørt ikke.**

`MODELLERTE_ARVER` er tom. Det som sto der som en inventarliste over gjeld — 22
arver og 1951 spillere uten én eneste tom styrkeliste — er nå null.

| | ved oppdagelsen | nå |
|---|---:|---:|
| Modellerte arver | 22 | **0** |
| Spillere med udokumenterte styrker | 1951 | **0** |
| Spillere med *dokumenterte* styrker | — | 470 av 2756 (17 %) |

Vakten står igjen som en regresjonsvakt, og den virker fortsatt: fyller man
Rosenborgs 83 eksklusive profiler med posisjonsmalen igjen, feller
per-klubb-gulvet det på `8 unike sett av 83 (10 %)`.

#### Medianvakten pensjonert, etter samme prøve som profil-unikheten

Da den siste arven ble konvertert, falt «median arv skiller klart» fra 0,75 til
63 %. Prøven er den samme som sist, og svaret ble det samme:

| spredt malimport | median | laveste arv |
|---|---:|---:|
| ingen (ærlig) | 63,0 % | 32 % |
| 100 spillere | **63,0 %** | 32 % |
| 300 spillere | 47,6 % | 10 % |

Medianen rører seg **ikke i det hele tatt** for en malimport på hundre, og når
den endelig gjør det ved tre hundre, har gulvet på 0,25 for lengst felt arven
det gjelder. Bare et monotont mål kan ha en terskel.

Grensa var dessuten kalibrert på en populasjon som ikke finnes lenger. Da 0,75
ble satt, var medianen dominert av de modellerte arvene — og firetokens
scoutingpakker er varierte. Nå står bare de ærlige v2-kildene igjen, tynne og
med gjentatte sett fordi de sier «målproduksjon» om mange. **63 % er hva
ærlighet ser ut som her.**

Åtte arver kvalifiserer nå til per-klubb-målingen. Det er nøyaktig tallet som
ble målt på forhånd da meta-vakten på 20 arver ble skrevet om — den ville felt
siste etappe av dette arbeidet.

#### Hva som står igjen

Ingen del av katalogen påstår lenger en ferdighet den ikke kan belegge. 17 % av
spillerne har dokumenterte styrker; de øvrige 83 % bærer posisjon, epoke og
klassetak, og det er hva det ser ut som å ikke vite noe.

Det som gjenstår er å **legge til**, ikke å rette: individuelle kilder for de
konverterte arvene, og de 18 klubbene i 2. divisjon som fortsatt mangler arv.

### Kildepasset: Rosenborg, Molde, Strømsgodset og Haugesund får dekning tilbake

Dette er den motsatte operasjonen av konverteringen. Der konverteringen fjernet
et modellert ferdighetslag i én bevegelse, leser kildepasset **hver eksklusive
profil for seg** mot en faktisk kilde, og legger tilbake bare det kilden sier.

Passet skiller tre tilstander, og bare den første gir styrker:

| Kildestatus | Betyr | Resultat |
|---|---|---|
| DOKUMENTERT | en kilde beskriver mannen | styrker legges tilbake |
| DELVIS | karriere og rolle er dokumentert, men det er ikke en ferdighet | tom liste |
| THIN-SOURCE | ingen individspesifikk, beskrivende kilde funnet | tom liste |

Fordelingen over 344 profiler: **106 DOKUMENTERT, 14 DELVIS, 223 THIN-SOURCE.**
At to tredeler blir stående tomme er ikke et frafall — det er formen på en
kilde. En kilde er taus om *noen*, og det er hele grunnen til at
`KJENT_UDOKUMENTERT` finnes.

Lista legges som **union** med det som allerede står der. En spiller står på
flere baner med én styrkeliste, og at Rosenborg-kilden beskriver ham fjerner
ikke det Vålerenga-kilden sa. Ingen styrke tas bort i dette passet.

#### 88 kandidater, 58 ferdigheter — og filene sier selv hvem som bestemmer

Kildefilene foreslår ferdighetsnavn, og sier på hver eneste profil hvem som har
siste ord:

> `HG-kandidater` er research-/mappingforslag; eksisterende motorvokabular er
> fasit ved eventuell import.

33 av de 88 kandidatene er allerede gyldige id-er eller alias. De 55 andre er
lest for hånd, og spørsmålet er hvert sted det samme: **finnes det en ferdighet
i de 58 som bærer nøyaktig den påstanden kilden gjorde?**

For 43 av dem er svaret ja, og oversettelsen er ordrett — `aerial` → `heading`,
`through_balls` → `final_pass`, `physicality` → `strength`, `front_foot_defending`
→ `interceptions` («villig til å bryte foran»), `inside_runs` → `dribbling` (jf.
det eksisterende aliaset `cut_inside`).

For 12 er svaret nei, og de står tomme:

| Droppet | Ganger | Hvorfor |
|---|---:|---|
| `professionalism`, `training_dedication` | 15 | holdning og treningsvilje er ingen ferdighet i vokabularet |
| `versatility`, `adaptability` | 10 | ingen allsidighetsferdighet — den ble vurdert og avvist ved Sandnes Ulf også |
| `left_foot_quality`, `right_foot_quality`, `two_footed` | 8 | vokabularet kjenner ingen fot |
| `consistency` | 3 | `concentration` er noe annet enn stabilitet over tid |
| `offensive_power`, `attacking_quality`, `experience` | 3 | for vagt til å peke på én ferdighet |
| `offensive_threat` | 1 | kilden skriver «kan bli en offensiv trussel» — altså ikke dokumentert |

Å låne et nabotoken ville importert en annen påstand enn den kilden gjorde. Det
er nøyaktig feilen katalogen nettopp brukte 22 konverteringer på å rydde bort.

Seks profiler er DOKUMENTERT og står likevel tomme, fordi *alle* kandidatene
deres falt i tabellen over — blant dem Bassel Jradi og Viljar Myhra, som begge
er hedret av Strømsgodset for holdninger.

#### Gruppa `gk` er en sperre, ikke en etikett — og den fant to ekte feil

Kildepasset merket «pålitelig på høyt nivå» som `goalkeeping_reliability` også
på utespillere. En blind oversettelse ville gitt en back `shot_stopping`, så
regelen er: **treffer en gk-ferdighet en spiller uten GK i posisjonene, droppes
tokenet og navnet skrives ut.** Den fyrte tre ganger, og to av dem var mer enn
et oversettelsesproblem — begge radene er derfor holdt helt utenfor:

**Per Andreas Haftorsen** står i katalogen som FK Haugesunds forsvars- og
midtbanespiller med 171 kamper. Avisklippene kildepasset fører på ham handler om
en *keeper* — og keeperen står i den samme fila, som rad 37: SK Haugars **Per
Haftorsen**, 130 kamper 1967–78 og tolv A-landskamper. To menn med samme
etternavn i to klubber som **deler Haugesund stadion**. Det er nøyaktig den
sammenblandingen den delte banen inviterer til, og som `docs/klubbvalg.md` har
måttet holde rede på siden importen. Claimet ligger allerede riktig på rad 37.

**Ole Johnny Friise** er en hard motstrid mellom to Strømsgodset-kilder:
v2-fila fører ham som «Midtbane / angrep», kildepasset siterer klubben på «en
meget god keeper som alltid leverte godt når han ble kalt på». Posisjonen er
inngangen til hele ferdighetsprofilen — den setter grunnlinja for alle 58
verdiene — så å snu den på ett sitat ville vært en større påstand enn den jeg
kan belegge. Den står ubesvart til en tredje kilde skiller dem.

#### Resultatet, og aksen det bekrefter igjen

| Arv | Eksklusive | Dokumenterte rader | Fikk styrker | Dekning | Tak (var 1,01) |
|---|---:|---:|---:|---:|---:|
| Haugesund/Haugar/Djerv | 87 | 40 | 37 | **43 %** | 0,59 |
| Strømsgodset | 84 | 26 | 21 | **25 %** | 0,76 |
| Molde | 54 | 23 | 23 | **24 %** | 0,77 |
| Rosenborg | 83 | 17 | 17 | **20 %** | 0,80 |

Dette er de første takene i `KJENT_UDOKUMENTERT` som er **målt nedover** fra
1,01, og det er slik gjelden fra konverteringen betales: tallet er ikke en
grense noen har satt, det er hvor langt kilden faktisk rakk.

Rangeringen gjentar aksen alle de tynne kildene har vist, nå fra motsatt kant:
**det er hvor mye kilden siterer som avgjør dekningen, ikke hvor lang den er.**
Rosenborg har mest dokumentasjon av alle 42 klubbene og lavest dekning av de
fire — mesteparten handler om meritter og kampmengde, som er produksjon og
karriere, ikke ferdigheter. Kildefila skriver det selv, uoppfordret. Haugesund
har halvparten så mye tekst og dobbelt så mange spillerbeskrivelser.

Katalogen som helhet: **567 av 2756 spillere (21 %) har dokumenterte styrker**,
opp fra 470 (17 %). Profil-unikheten — nå en måling, ikke en grense — gikk
76,38 % → **79,19 %**, som er den retningen ekte individpåstander skal flytte
den. Alle 94 skriptene er grønne, og taket for Haugesund er bittestet: tømmer
man de 37 igjen, feller det på `87 av 87 (100 %, tak 59 %)`.

#### Andre pulje: Vålerenga, Brann, Viking og Bodø/Glimt

Fire pass til, 211 eksklusive profiler, og de deler seg skarpt i to:

| Arv | Eksklusive | DOK / DELVIS / THIN | Fikk styrker | Dekning | Tak |
|---|---:|---|---:|---:|---:|
| Vålerenga | 66 | 13 / 5 / 48 | 13 | **20 %** | 0,81 |
| Brann | 47 | 5 / 2 / 40 | 5 | **11 %** | 0,90 |
| Bodø/Glimt | 47 | 4 / 3 / 40 | 4 | **9 %** | 0,92 |
| Viking | 51 | 4 / 2 / 45 | 4 | **6 %** | 0,95 |

Vålerenga lander på linje med Rosenborg fordi klubbens eget nyhetsarkiv
**siterer trenere ved navn**: Deila om Fellah og Ejuke, Fagermo om Håkans,
Drillo om Håvard Nielsen. De tre andre passene fant i hovedsak Store norske
leksikon og klubbenes spillersider — leksikonet beskriver bare de aller
største, spillersidene fører kampdata — og det gir fire til fem beskrevne
profiler av femti.

Det er ikke et dårligere pass. Det er hva en klubb som dokumenterer
**resultater** i stedet for **spillere** ser ut som, og forskjellen mellom 20 %
og 6 % er en forskjell i kildesjanger, ikke i klubbstørrelse. Viking og
Bodø/Glimt er ikke mindre kartlagt enn Vålerenga; de er kartlagt med tabeller.

#### Syv nye kandidater, og én kilde som holdt igjen selv

De fire filene brakte 38 kandidater, hvorav 31 alt hadde stilling i ordboka.
Av de syv nye er seks ordrette oversettelser — `game_intelligence` og
`football_understanding` → `game_reading`, `quickness` → `agility`,
`between_lines` → `final_pass` (samme lesning som det eksisterende aliaset
`line_breaking_pass`), `two_way_energy` → `work_rate`.

To krevde en avgjørelse:

- **`ball_retention`** («liker å holde på ballen», om Ghayas Zahid) ser ut som
  `hold_up_play`, men vokabularet definerer den som «Ryggen mot mål — å holde
  på ballen med en stopper i ryggen. Klassisk spissvakhet». Zahid er tier.
  Riktig motstykke er `composure`, som heter «Ro på ballen».
- **`goal_instinct`** (målteft, om Jones El-Abdellaoui) er droppet fordi
  **kilden holder igjen selv**: «Fart og dribling er de sikreste direkte
  ferdighetsclaimene; målteft beholdes som egen research-tag.» Brann-fila låser
  derimot samme egenskap for Aune Heggebø, og der følges den. Hver fils egen
  vurdering står — det er ikke en inkonsekvens, det er to kilder av ulik styrke.

Parseren telte først tre profiler for mye: siste mann i hver fil henger sammen
med sluttauditen, og den inneholder linja `DOKUMENTERT: **4**`. Uten et kutt på
audit-overskriften arver den siste spilleren filas oppsummering som sin egen
kildestatus. Alle fire filene stemmer nå eksakt med sin egen audit.

Katalogen: **592 av 2756 (21,5 %)**, profil-unikhet **80,07 %**. Viking-taket er
bittestet: tømmer man de tre igjen, feller det på `51 av 51 (100 %, tak 95 %)`.

### Slutt-auditen: hva som traff dataene, og hva regelen alt hadde fanget

En ekstern slutt-audit (10.08.2026) gikk gjennom de ni siste kildeFILENE — Åsane,
Jerv, Notodden, Hønefoss, Kjelsås, Ull/Kisa, Levanger, Grorud og Arendal — og
fant fire obligatoriske rettelser og fire verifikasjonspunkter.

Det interessante er hvor lite av det nådde katalogen.

#### Kildebruddet som aldri fikk et tall å feste seg i

Auditens tyngste funn er Notodden: fire profiler bruker Aftenbladets
**«sannsynlig Notodden-lag»** før kampen mot Start 25.05.2011 som om det var en
dokumentert startellever. NFFs kampkort har ikke registrert oppstillingen. Så
går teksten videre til «2011-startrolle dokumenterer …», «Dokumentert
kamprolle …», «Dokumentert startplass …».

Det er et ekte logisk kildebrudd — og alle fire står med **tom styrkeliste** i
katalogen.

Grunnen er regelen fra samme import: *en kamp er individuell, men den er ikke en
ferdighet.* En startplass er kampmengde, og kampmengde ble ikke oversatt til
attributter. Bruddet hadde ingenting å feste seg i.

Det er ikke flaks. Det er nettopp forskjellen mellom å lese en kilde for hva den
**dokumenterer** og å lese den for hva den **påstår om spilleren**: en feil i
det første laget stopper ved grensa så lenge bare det andre importeres.

#### De fire som faktisk endret data

| Auditpunkt | Hva som skjedde i katalogen |
|---|---|
| **Jerv: Noah Beisland Chalchoul** mangler dokumentert A-kamp | Fjernet fra poolen. Han hadde bare Levermyr som bane, så profilen og låsen er borte. |
| **Jerv: Ikhsan Fandi** som erstatter | Fantes alt fra Raufoss-arven. Det manglet en **bane**, ikke en spiller: Jerv–Raufoss 10.10.2020 og Jerv–Ull/Kisa 12.07.2021. |
| **Notodden: Lars Lien** | Auditen dokumenterer kapteinsbindet mot Hødd og Ull/Kisa i 2012 (NFF). Det er en individuell påstand → `leadership`. |
| **Notodden: Jan Tore Amundsen** | Kilden sa «Forsvar», og POSMAP leste det som midtstopper. Auditen og Ull/Kisa-kilden sier begge **høyreback**. Rettet til RB. |

Erstatningen er verdt å merke seg: auditen foreslo å skrive en ny profil for
Ikhsan Fandi, men han sto der alt. Det er den samme mekanismen som gjør at 495
spillere står på to eller flere baner — en spiller er én person med flere
klubber, ikke én oppføring per klubb.

#### De fire som ikke rørte dataene, og hvorfor

- **Levanger: Vegard Alstad Sunde** var beskrevet som toppscorer i
  opprykkssesongen 2014. Det er feil; hans målperiode er 2004–05. Men epokeaksen
  skiller ved år 2000, så *verdien* `modern` er riktig uansett — det var
  begrunnelsen som var gal, ikke tallet. `finishing` står, fordi gjentatt
  toppscorerstatus i 2004–05 er den samme påstanden.
- **Kjelsås: Bjarne Rønning** står med 311 A-kamper i den nye klubbdatabasen og
  211 i den gamle. Han er «Historisk utespiller» uten posisjon og ble utelatt av
  importen, så kildespriket nådde aldri katalogen.
- **Arendal: Péter Wiik-Kovács** skulle ikke posisjonsimporteres før posisjonen
  er kontrollert. Han ble utelatt på posisjon *og* splittet fra Péter Kovács.
- **Notodden: Martin Strange og Erik Midtgarden** skal beholdes som uløste
  posisjonskonflikter. Auditen sier selv «ingen rettelse nå», og de står urørt.

#### Duplikatfila kan ikke doble en arv

Auditen fant to bit-identiske Hønefoss-filer (`Honefoss…` og `Hønefoss…`) og
advarte mot dobbel innlesing. Det ble målt i stedet for antatt: å kjøre
Hønefoss-importen to ganger gir **samme antall spillere og samme antall
låser** — spillere kobles på navn og låser filtreres mot en `finnes`-mengde.
Risikoen er reell i arbeidsflyten, men den stopper ved importen.

#### Regelen som nå er valgt, ikke bare antatt

Auditen ber prosjektet låse hva «representert A-laget» betyr. Valget er den
**inkluderende** definisjonen — dokumentert A-lagstropp holder, slik kildene
selv har brukt den — med én grense som Chalchoul-saken viser hvorfor trengs:

> Rekruttlag, juniorlag, «klubb 2» og ren registrering i klubben er **ikke**
> A-lagsrepresentasjon.

Det er den grensa han falt på, og den er den eneste av auditens punkter som
faktisk fjernet en spiller fra en klubbpool.

### Fem klubber på én gang: hvor mye en kilde SITERER avgjør alt

Kjelsås, Arendal, Levanger, Ull/Kisa og Grorud manglet alle bane. **46, 77, 76,
81 og 71 navn.** Fem kilder samtidig, alle med samme struktur som Notodden og
Hønefoss — fire kategorier, samme felt, samme forbud mot å oversette kampmengde
til attributter.

Og likevel er de langt bedre dekket. Årsaken er én ting, og den lar seg måle:

| | påstand i kilden | tomme av importerte | hva kilden er |
|---|---:|---:|---|
| Kjelsås | 27 av 85 | 16 av 46 (35 %) | siterer trener Eivind Kampen |
| Arendal | 30 av 85 | 43 av 77 (56 %) | skriver kampomtaler |
| Levanger | 24 av 85 | 42 av 76 (55 %) | teller mål per mann |
| Grorud | 19 av 85 | 47 av 71 (66 %) | klubbportretter |
| Ull/Kisa | 11 av 85 | 54 av 81 (67 %) | troppslister |
| *Notodden* | *8 av 85* | *61 av 80 (76 %)* | *dokumentasjon* |

Rekkefølgen er ikke tilfeldig. **Jo mer kilden siterer noen, jo færre tomme.**
Eivind Kampen om Håvard Meinseth — «Mr. Reliable: alltid treningsklar,
tilgjengelig for 90 minutter, anvendelig på begge backsider» — er fire
ferdigheter i én setning. Ull/Kisas «dokumentert i 2017-stallen» er null.

Det er den tredje aksen. Godt datert og godt beskrevet var allerede uavhengige
(Egersund mot Sandnes Ulf). Den tredje er **hvem kilden lar snakke**.

#### Kjelsås deler seg rent på år 2000

Klubbens seks sesonger på nivå to er **1949–51 og 1998–2001**, og det gjør
epokeaksen skarp: «Historisk pioner»-kategorien er 11 daterte historiske mot 0
moderne, fordi den *er* 1997–99-troppen. Den daterer seg selv.

Kilden har også en ny tynn-markør, ordrett lik i tjue linjer: «posisjon eller
teknisk spillestil fylles ikke uten separat individuell kilde». Hele
pionerbolken er den setningen med et kampantall foran. **42 av 85 Kjelsås-navn
har ingen posisjon i kilden** og utelates — den høyeste andelen i katalogen — så
de 46 som står igjen er de kilden faktisk sier noe om.

#### Åtti navnetreff, tre harde motsigelser

De fem kildene ga **80 eksakte navnetreff** mot katalogen. Å lese dem alle mot
hverandre ga tre motsigelser, og bare de tre ble splittet:

| Kilden | Katalogen | Motsigelsen |
|---|---|---|
| Martin Hansen — «Historisk angrepsprofil», 71 mål | Martin Hansen — moderne keeper, Marienlyst | keeper mot målscorer |
| Christian Aas — Ull/Kisa, defensiv midtbane 2017 **og** 2019 | Christian Aas — Levanger, offensiv midtbane 2017 | to klubber, samme sesong |
| Emil Gundelach Ødegaard — Grorud, «Historisk utespiller» | Emil Ødegaard — keeper, KFUM og Levanger | «utespiller» *er* «ikke keeper» |

Den siste er den lærerike. «Historisk utespiller» har til nå vært lest som
fravær av informasjon — grunnen til at profilen utelates. Men ordet sier faktisk
noe: **utespiller betyr ikke keeper**, og det er nok til å felle en kobling
mellomnavn-regelen ellers ville gjort i stillhet.

Og en fjerde motsigelse lå inne i én og samme kilde: Arendal fører både «Péter
Kovács» (ungarsk landslagsspiss, ti A-landskamper) og «Péter Wiik-Kovács»
(OBOS-troppen 2017, posisjon uavklart) som separate profiler. At en kilde lister
dem hver for seg *er* kildens påstand om at det er to menn.

#### Når to menn skiller seg med ett tegn

Ull/Kisa ga begge utfallene av samme situasjon på én gang:

- **Kristian** Flittie Onstad (Ull/Kisa) og **Kristjan** Flittie Onstad (Brann)
  ble slått sammen. «Flittie Onstad» er et unikt dobbelt etternavn, begge er
  moderne midtstoppere, og en Ull/Kisa-stopper som går til Brann er nøyaktig den
  karrieren begge kildene beskriver.
- Oddbjørn **Lie** (Aalesund) og Oddbjørn **Lien** (Ull/Kisa) står som to menn.
  Aalesunds er moderne midtstopper; Ull/Kisas er historisk angrepsprofil som
  scoret i 2–0 over HamKam i cupen 1979.

Ett tegn er altså ikke et kriterium i noen retning. Det som avgjør er om epoke
og posisjon lar dem være samme mann.

#### Det som fortsatt ikke lar seg avgjøre

Sytti av de åtti navnetreffene hadde ingen motsigelse og ble koblet. Noen av dem
er trygge (kilden navngir den andre klubben), men flere hviler bare på at navnet
er likt — «Trond Johansen», «Kristian Eriksen», «Peter Sørensen». De er koblet
fordi standarden er å koble når ingenting motsier, og fordi en sammenslåing som
er feil i det minste er synlig i profilen etterpå.

Det er katalogens største uverifiserbare klasse, og den vokser med hver
klubbarv. Den står her fordi den ikke bør oppdages på nytt som en overraskelse.

### Notodden og Hønefoss: to kilder som beskriver dokumentasjon i stedet for fotball

Begge klubbene manglet bane — `ground: "Notodden stadion"` og `ground: "AKA
Arena"` uten `placeId`. **80 navn** (61 nye, 19 koblet) og **58 navn** (40 nye,
18 koblet). Første gang to kilder kom samtidig, og de er strukturelt identiske:
fire kategorier, samme felt, samme standardavsnitt.

De er også de første kildene som ikke beskriver fotball. Nesten hver eneste
kvalitetslinje har formen «*N* kamper dokumenterer kontinuitet», og begge
kildene slår fast i toppen at kampmengde, mål, landslag og opprykk «brukes som
dokumentert spillerverdi, men **oversettes ikke automatisk** til skjulte
tekniske/fysiske attributter».

#### En kamp er individuell, men den er ikke en ferdighet

Sarpsborg ga regelen om at **en tittel tilhører laget, ikke mannen**. Disse to
gir dens motstykke, og det trengs, for en kamp er ikke lagets — den er hans:

> 524 kamper sier at mannen var **tilgjengelig**, ikke hva han kunne.

Mål er det motsatte. De er handlinger kilden teller per mann, og begge kildene
graderer dem med sine egne ord. «77 mål på 235 kamper» er derfor lest; «59
kamper dokumenterer stabil A-lagstilknytning» er det ikke.

To unntak, og begge er kildens egne: Frode Laftons **184 sammenhengende hele
kamper** og Thomas Solvolls «samtlige minutter i 2004» kaller kilden selv
*tilgjengelighetsverdi*. Det er `natural_fitness` — hentet fra kilden, ikke fra
kampantallet.

#### Samme form, dobbelt så god dekning

| | Notodden | Hønefoss |
|---|---:|---:|
| Profiler med en individuell påstand | 8 av 85 | 24 av 85 |
| Uten dokumenterte styrker (på banen) | 61 av 80 | 23 av 58 |

Forskjellen har én årsak: HBKs offisielle **adelskalender fører mål per mann fra
1987**. Notodden har ingen tilsvarende liste, og de åtte som står igjen er de
som beskriver *spillemåte* — Eric Kitolano «rask, driblesterk og villig til å
utfordre én mot én», Magne Hoseths «silkemyke venstrefot» og «gode skuddfot».

Notodden er dermed det største hullet i katalogen (76 %), og det er kildens,
ikke importens: 39 av linjene sier ordrett at ferdighetsprofilen «holdes
thin-source».

To påstander kildene faktisk gjør, lot seg **ikke** importere: Erik Midtgarden
er «allsidig indreløper» og Alexander Groven har «reell rolleallsidighet».
`data/football_attributes.json` har ingen allsidighets-ferdighet, og å låne et
nabotoken ville importert en annen påstand enn den kilden gjorde. De står tomme.

#### En klubb kan mangle en historisk epoke

Notodden FK ble **stiftet 3. november 1999**, og kildens A-lagshistorikk løper
2006–2026. «Historisk pioner» betyr her 2007-laget. Ni profiler sto uten epoke,
og alternativet var å datere Piotr Stokowiec og Símun Samuelsen på hukommelse.

Erklæringen er derfor en påstand om **klubben**, ikke om ni enkeltmenn — men
den er også nøyaktig den stille grenen som daterte hele Aalesund-arven på
gjetning. Så den måles mot kilden før den får virke: finnes det én eneste
spiller kilden selv daterer før 2000, stopper importen. Notodden måler **54
daterte moderne mot 0 historiske**. Bittestet med Hønefoss, som daterer 7 før
2000 og felles.

Hønefoss kan ingen slik erklæring hjelpe — klubblinja går tilbake til Liv og
Fossekallen — så der står 16 navn i håndlista. Sju av dem daterer kilden med
**periodenavn** i stedet for årstall, og et periodenavn er like presist når
serien har skiftet navn: Tippeligaen 1990–2016, OBOS-ligaen fra 2017.

#### Posisjonsfeltet skjulte en posisjon for fjerde gang

«Midtspiss» traff verken `^spiss` eller `^midtbane`. Elleve spisser falt ut av
importen. «Høyre midtbane» falt mellom `^høyreving` og `^midtbane` og tok
Notoddens kaptein Pål Christian Alsaker med seg.

Alle fire funnene — «Allrounder», 1950-tallets «indre venstre», «Historisk
angrepsprofil» og nå disse — kom samme vei: ved å **lese utelatelseslista** i
stedet for å stole på den. Derfor stopper importen nå når posisjonsfeltet sier
noe kartet ikke leser.

Vaktens første utkast bommet, og det er verdt å ha med: den stoppet på «utelatt
med ferdighetspåstand», og felte Jan-Tore Øverby (301 kamper, 46 mål) og to til
— ekte «Historisk utespiller» som skal utelates. At kilden teller mål på en mann
den ikke vil plassere, er kildens sprik, ikke importens feil. Vakten skiller nå
mellom kildens egen markør for «vi vet ikke» og et hull i kartet.

#### To splitter og en tredje som kunne gått motsatt vei

| Kilden | Katalogen | Avgjørelse |
|---|---|---|
| Helge Haugen — 91 kamper i 2000-tallsperioden | Helge Haugen — `historical` midtbane, Start og Åsane | To menn |
| David A. Hanssen — «Forsvar», 110 kamper | David Hanssen — `modern` midtbane, Vålerenga | To menn |
| Lennart Steffensen (Hønefoss) — 172 kamper, 24 mål | Lennart Steffensen (Notodden) — forsvar i 2007-laget | To menn |

Den siste er den lærerike denne gangen. En HBK-veteran som følger et
nyopprykket nabolag opp på nivå to i 2007 ville kjedet seg pent sammen — men
det er **jeg** som konstruerer den kjeden. Hønefoss-kilden oppgir ikke ett
eneste årstall for ham, så det finnes ingen tidslinje å prøve koblingen mot. Jo
Stålesen ble beholdt fordi *begge* kildene sa når; her sier ingen av dem det.

> En ubekreftet kobling er en påstand — og en **sannsynlig** kobling er det også.

Mellomnavn-heuristikken har nå tatt feil fem ganger.

### Åsane: en kategoridom som avgjorde femten ukjente på ti kjente

Åsane manglet bane — `ground: "Myrdal"` uten `placeId`. **76 navn** (67 nye, 9
koblet). Klubben ble stiftet i 1971, så arven er nesten helt moderne: 61 av 76.

Kilden rommer den **mest detaljerte enkeltbeskrivelsen i katalogen**. Martin
Uelands tidligere lagkamerater gir fem ferdigheter i én setning — «svært sterk
til å skjerme ball, rolig under press, med presis venstrefot, god touch og gode
offensive ferdigheter» — og for pionerene fra 1973 siterer klubben spillernes
egne minner om målene de scoret.

#### Terskelen målte feil gruppe

«Øverste Åsane-legende» er **90 % moderne blant de daterte** og ville bestått
90 %-terskelen. Men de ti daterte er 2019–21-troppen, mens de **femten udaterte
er klubbens historiske målscorerliste** — Thomas Lund (147 mål), Ørjan Låstad
(99), Paul Tengs (63) — hver med «Historisk angrepsprofil» i posisjonsfeltet.

Terskelen måler bare de daterte og sier ingenting om hvorvidt de udaterte er
trukket fra samme befolkning. Å avgjøre femten ukjente på ti kjente fra en annen
gruppe er den samme stille dommen som Aalesund-feilen var.

Kategoridommen krever derfor nå også at **de daterte er minst like mange som de
udaterte den skal avgjøre**. Med den regelen nekter legendekategorien, og de
femten står navngitt i epokelista.

#### To feilkoblinger til

Heuristikken tok to nye navn, og begge er lest mot kilden:

| Kilden | Katalogen | Avgjørelse |
|---|---|---|
| Bjørn Riise — 219 kamper på Åsanes *historiske* liste | Bjørn Helge Riise — Lillestrøm, Aalesund, Fulham | To menn |
| Trond Heggestad — 44 mål for Åsane | Trond Heggestad — «Sogndal-profil i 1990-tallets A-lag» | To menn |

Riise-koblingen ga en Bergens-klubb en spiller som aldri spilte der.
Heggestad-koblingen er finere: Sogndal-kilden sier at Heggestad er **et navn i
klubbmiljøet**, altså en lokal familie — og et familienavn er nettopp det som
gjør at to menn kan dele det. Åsanes står nå med klubbsuffiks.

### Egersund: godt datert og tynt beskrevet er to ulike ting

Egersund manglet bane — `ground: "Egersund Arena"` uten `placeId`. **56 navn**
(43 nye, 13 koblet).

Kilden er den **best daterte i katalogen**: bare 7 av 85 profiler mangler
årstall, og de fleste oppgir hele karrierespennet — «441 kamper og klubbens
målrekord med 241 mål, 1975–1992». Epoken trengte derfor ingen håndliste i det
hele tatt; tre av fire kategorier daterte seg selv over terskelen, og de to
udaterte nye profilene falt riktig ut av den fjerde.

Til gjengjeld **avstår den 73 ganger av 85**. Bare tolv profiler bærer en
påstand, og taket måtte settes til 0,66.

Det er verdt å skille de to: **hvor godt en kilde daterer, og hvor mye den
beskriver, er uavhengige egenskaper.** Sandnes Ulf var motsatt — 53 udaterte,
men bare 6 av 60 uten styrker. Egersund er den beste kilden på epoke og en av de
tynneste på ferdigheter, og begge deler er ekte informasjon om kilden.

To av de tolv med en reell påstand går likevel tapt: **Stian Stapnes Hunnestad**
(454 kamper, klubbens kamprekord) og **Rune Eik** (429 kamper, Golden Goal mot
Viking i 2002) står som «Historisk utespiller». Kilden gir dem år, men aldri
posisjon — samme tap som Strømmens rekordholdere.

### Sandnes Ulf: den best dekkede arven, og en posisjon skjult i et epokeord

Sandnes Ulf manglet bane — `ground: "Øster Hus Arena"` uten `placeId`. **60
navn** (46 nye, 14 koblet), og **den best dekkede arven i katalogen**: bare 6 av
60 uten dokumenterte styrker. Kilden avstår åtte ganger av 85.

Som Sarpsborg og Haugesund samler banen flere klubber — kategorien heter
`Historisk Ulf/Ulf-Sandnes/Sandnes FK-arv`, og forgjengerne er `club_legend` på
**banen**, som er det `clubStatus` faktisk er nøklet på.

#### «Historisk angrepsprofil» er en posisjon

Kilden skriver «Historisk angrepsprofil» om **tretten** av sine største
målscorere — Kjell Mathisen (212 mål på 221 kamper), Tor Jan Skretting (182 på
202), Paul Olav Høivik (217 på 449). Ordet *angrepsprofil* er posisjonen;
*historisk* foran er en datering.

Uten den linja falt tretten av klubbens fremste spisser ut. «Historisk
utespiller» — det samme uttrykket **uten** en posisjon i seg — utelates fortsatt
med rette, og det er 25 av dem.

Det er tredje gang på rad et posisjonsfelt har skjult en posisjon: «Allrounder»
hos Kongsvinger, 1950-tallets «indre venstre» hos Ranheim, og nå dette. Regelen
som faller ut: **les posisjonsfeltet som en påstand, ikke som en oppslagsnøkkel.**

#### Kilden daterer med ord, ikke årstall

53 av 85 profiler har ikke ett årstall. Maratontabellen gir bare kamper og mål —
«360 kamper og 157 mål.» — men kilden daterer dem med sine egne ord i posisjons-
og kontekstfeltet: «gamle Ulf», «eldre Ulf-perioder», «historiske målprofiler».
De sytten står navngitt i epokelista i stedet for at et regex på ordet
«historisk» skal datere en hel kategori.

#### Hva vokabularet ikke kan bære

Seks av klubbens historiske spisser ender med samme styrkesett
(`natural_fitness, determination, finishing`). De skiller seg voldsomt i
målrate — fra 0,32 til 0,55 mål per kamp, og Kjell Mathisen på 0,96 — men
ferdighetsvokabularet har ingen «målrate», og å finne på en ville vært å dikte.
At de ligner hverandre er en ekte begrensning, ikke en kartleggingsfeil.

### Raufoss: alle tre kildeformene, og en påstand importene hadde kastet

Raufoss manglet bane — `ground: "Raufoss Arena"` uten `placeId`. **58 navn** (32
nye, 26 koblet), og den best dekkede v2-arven så langt: bare 36 % uten
dokumenterte styrker.

Kilden blander **alle tre formene i én fil** — 49 tynne, 18 fraselister og 18
prosapåstander. Prosaen er klubbens egne spillervurderinger og jubileumstekst,
og den beskriver faktisk spill: «silkefot av et pasningsbein», «fosset fram og
slo innlegg med svært høy presisjon», «god fysikk, ro, teknikk og overblikk».

To ting er verdt å merke seg om hvordan kilden ble lest:

**En kategori kan være entydig og likevel gjelde feil mann.** «Stor total
karriere» er 100 % moderne blant de daterte, men Dag-Eilev Fagermo «spilte for
Raufoss som senior før en lang og markant trenerkarriere» — det er
*trenerkarrieren* som er moderne. Håndlista går derfor foran kategoridommen.

**En dokumentert svakhet trenger ingen oppføring.** Kilden sier om Sander Nordbø
at klubben «nevnte tempoutfordringer i innkjøringen». Han får simpelthen ikke
`pace`. En svakhet *er* fravær av en styrke; å registrere den som egne data ville
vært en dom kilden allerede har uttrykt ved å la den stå ubesvart.

#### Importene hadde kastet det den andre kilden sa

Raufoss avdekket en feil som gjelder alle fem v2-importene. Møtte importen et
navn katalogen kjente fra før, la den bare til stedet og klubbstatusen — og
**kastet det den nye kilden sa om ferdighetene hans**. Det så uskyldig ut fordi
spilleren «allerede hadde styrker», men klubbkildene beskriver ulike deler av
samme karriere: Sogndal vet hva Frode Grodås gjorde i Sogndal, Kongsvinger hva
Øivind Tomteberget gjorde på Gjemselund.

Målt: **36 av 119** koblede spillere hadde tapte påstander, 63 tokens i alt.

Frykten var at å ta dem inn ville gjøre profilene *likere* — de fleste
tilleggene er kampmengde- og nivåfraser. Målingen sa det motsatte:
profil-unikheten gikk fra **86,00 % til 86,34 %**. En ny akse på en spiller som
allerede har tre skiller ham fra dem som bare har de tre. Rettingen er kjørt
bakover over alle fem, og importen legger nå sammen påstandene selv.

En stavevariant måtte også håndteres: Raufoss skriver «Rune Gjestrumbakken»,
Moss «Rune Gjestrumsbakken». Ett tegn inne i etternavnet, som verken
navnenøkkelen eller mellomnavn-regelen ser — og kilden sier selv at det er samme
mann: han slo den avgjørende pasningen i 1977-kvartfinalen *mot* Moss og «ble
senere hentet til Moss», der Moss-kilden har ham i cupfinalen 1983.

### Strømmen: den rikeste prosaen, og den største utelatelsen

Strømmen manglet bane — `ground: "Strømmen stadion"` uten `placeId`. **54 navn**
av kildens 85, og differansen er hele historien om denne importen.

Kilden har den **rikeste prosaen** av alle v2-kildene: den siterer VG- og
klubbomtaler av 2025- og 2026-troppen, og de omtalene er faktiske
ferdighetsbeskrivelser, ikke merittlister — «god med beina», «elegante
dribleferdigheter og et kraftig tilslag», «nesten komplett på nivået, leder,
duellspiller og god med ballen». Resultatet er **100 % unike styrkesett** blant
de 16 som har noen; ingen annen kilde har levert det.

Men den rikdommen gjelder en liten del av arven:

| | |
|---|---:|
| Profiler i kilden | 85 |
| Tynn-markert av kilden selv | 69 |
| Uten posisjon («Historisk utespiller») | 30 |
| Havnet i katalogen | 54 |
| Av dem med dokumenterte styrker | 30 |

**De 30 utelatte er den største utelatelsen så langt, og de tre øverste er
klubbens kamprekordholdere**: Tor Hansen (301 kamper 1945–1965), Rune
Kristiansen (288) og Nils Tømte (279). Kilden oppgir kampantall og årstall for
dem, men aldri hva de spilte. Å gjette en posisjon for klubbens rekordholder er
nøyaktig posisjonsmalen kilden uttrykkelig sier den ikke bruker, så de står
utenfor til en kilde sier hvor de spilte.

Én kobling ble avvist av samme grunn som Finn-Magnus Johannessen: Strømsgodsets
**Robert Pedersen** er en historisk spiss på Marienlyst, Strømmens **Robert Aas
Pedersen** er junior-norgesmester fra 1971 uten oppgitt posisjon. Ingenting
utenom navnet knytter dem sammen, og koblingen ville påstått en karriere kilden
ikke nevner. En ubekreftet kobling er en påstand; utelatelse er det ikke.

### Ranheim: 1950-tallets posisjoner, og en feilkobling importen selv laget

Ranheim er den tredje v2-kilden, og den tredje med sin egen ordlyd på
tynn-markøren: «Ingen teknisk eller fysisk **styrke** fylles utover dette uten
ny individuell kilde» — norsk ord, og uten «skal». 55 av 85 profiler bruker den.
Regexen er derfor generalisert til *formen* i stedet for ordlyden; den var én
ordendring fra å gjøre 55 tynne profiler til udekkede fraser.

Kilden har **ingen fraseliste i det hele tatt**. De 30 som ikke er tynne er
skrevet ut i klartekst og lest én for én. Fem av dem er salg, utlån og «rask
integrasjon» — marked og karriereløp, ikke ferdigheter.

#### 1950-tallets posisjonsnavn er posisjoner

Ranheims storhetstid var Hovedserien 1949–50 og NM-semifinalen i 1953, og kilden
beskriver spillerne slik samtida gjorde: **senterforward**, **høyre half**,
**indre venstre**, **ytre høyre**. Posisjonskartet kjente ingen av dem, og seks
profiler falt ut med nøyaktig samme feil som «Allrounder» ga hos Kongsvinger.

Dette er presise posisjoner i 2-3-5, ikke manglende posisjoner. Med dem på plass
gikk utelatelsene fra ti til fire — og de fire som står igjen er ekte:
«Historisk utespiller» er kildens egen måte å si at den ikke vet.

#### Mellomnavn-heuristikken koblet feil mann

Regelen som fanger «Mathias Dyngeland = Mathias Lønne Dyngeland» koblet også
Ranheims **Finn-Magnus Johannessen** til Fredrikstads **Finn «Jagge»
Johannessen**. Kildene sier rett ut at det er to menn på hver sin side av samme
kamp: FFKs Jagge var angrepsspiller i klubbens første gullalder, mens Ranheims
Finn-Magnus **scoret mot Fredrikstad** i et cupoppgjør.

En slik sammenslåing er den dyreste feilen i katalogen, og ingen vakt ser den i
etterkant. Den ble funnet fordi importen nå **skriver ut hver kobling den
gjør** — heuristikken beholdes, men unntakene står navngitt. Torbjørn Heggem =
Torbjørn Lysaker Heggem er derimot samme mann, og den koblingen er hele poenget.

### Kongsvinger: samme kildeform, og et årstall som ikke var et årstall

KIL delte utgangspunkt med Sogndal — `ground: "Gjemselund"` uten `placeId` — og
deler v2-formen, men ikke tettheten:

| | Sogndal | Kongsvinger |
|---|---:|---:|
| Profiler i kilden | 85 | 85 |
| Kilden avstår uttrykkelig fra en ferdighet | 52 | 16 |
| Med dokumenterte styrker etter import | 25 | 39 |
| Uten posisjon i kilden | 10 | 6 |
| Udatert i historikk og kvaliteter | 49 | 19 |
| Håndsatte epoker | 18 | 1 |

Kongsvinger er altså langt bedre belagt. Det som likevel tømmer 40 av 79
styrkelister er **merittregelen**: «dokumentert cupsemifinaleerfaring» står 25
ganger, og KILs fire cupsemifinaler er lagets merittliste sett fra spilleren,
ikke en ferdighet hos mannen. Taket i `KJENT_UDOKUMENTERT` er 0,52.

#### Et årstall er ikke nødvendigvis et karriereårstall

KIL oppgir kampantall fra **«KILs publiserte adelskalender i 2023»**. Årstallet
er når *lista* ble publisert, ikke når mannen spilte — og epoke-utledningen, som
tar høyeste årstall i kildeteksten, gjorde derfor Charles Berstad til `modern`.
Han var nøkkelspiller i sølvlaget **1992**. Espen Nystuen fikk 2023 som sitt
eneste årstall.

Regelen som luker det bort er smal med vilje: bare årstallet som henger på selve
adelskalenderen strykes. Harald Holter «passerte 214 KIL-kamper i 2023 etter å
ha vært i klubben siden 2015», og *det* er en ekte datering som må overleve.

Rettelsen betalte seg to ganger: da publiseringsåret var borte, klarte «Øverste
KIL-legende» 90 %-terskelen på egen hånd, og håndlista for epoke falt fra tre
navn til ett.

#### «Allrounder» er en posisjon, ikke fravær av en

Arnfinn Engerbakk (266 kamper, sentral mot Juventus) falt først ut fordi
posisjonsfeltet sa «Allrounder». Men kilden sier `Spilte alle posisjoner for
KIL, inkludert keeper mot slutten av karrieren` — det er en påstand *om*
posisjon, ikke en manglende. Han står nå med midtbanemalen og **ingen utvidet
slot-liste**: å gi ham ti brukbare posisjoner ville gjort ham til
universalplasteret for ethvert hull i oppstillingen, og det er en spillmekanisk
påstand kilden ikke gjør. Allsidigheten ligger i `teamwork`, der den hører
hjemme.

De seks som er utelatt er det med rette: to æresmedlemmer, en trener, en
«sr.-generasjon» som ikke er én person, og to historiske utespillere kilden ikke
plasserer.

### Sogndal: den tynneste arven, og hvorfor den likevel står

Sogndal hadde ingen bane i katalogen — `ground: "Fosshaugane Campus"` sto der,
uten `placeId`, akkurat som Strømsgodset før Marienlyst. Stedet er lagt til, og
75 av kildens 85 profiler ligger på det.

Kilden er velformet på formen — 85 unike kvalitetslinjer, 85 unike
svakhetslinjer, null posisjonsmaler — men den er den **tynneste i katalogen**,
og den sier det selv:

| | |
|---|---:|
| Profiler i kilden | 85 |
| Kilden avstår uttrykkelig fra en ferdighet | 52 |
| Bare lagmeritt eller eksportverdi | 9 |
| Med dokumenterte styrker | 25 |
| Uten posisjon i kilden («Historisk utespiller») | 10 |

De ti uten posisjon er **utelatt**. Det er 1964-guttelaget, og kilden vet ikke
hva de spilte; å gjette ville vært posisjonsmalen kilden uttrykkelig sier den
ikke bruker. De ni som bare bærer meritt fikk tom styrkeliste etter regelen
Sarpsborg tvang fram — **åtte av dem har samme evidens, «Startet cupfinalen
1976»**, altså cupfinalelaget ramset opp.

`KJENT_UDOKUMENTERT` måtte derfor settes til **0,68 for Fosshaugane**, langt
over alle andre. Det er høyt fordi hullet er ekte, ikke fordi importen var
slurvete: alternativet var å la Sogndal stå helt uten arv, og 75 navngitte
spillere med riktig posisjon, epoke og nivå er mer enn ingenting. Det som
**ikke** er gjort, er å dikte opp ferdigheter for å pynte på tallet.

Kilden påstår «Ratchet-unntak: nei» i sin egen kvalitetsaudit. Den påstanden
holdt ikke — se `docs/ferdigheter.md`.

Importen er nå **to steg**. Den kanoniske klubbpoolen kom inn mens denne
importen pågikk, og med den er klubbmedlemskap eksplisitt i
`player.clubAffiliations` — det holder ikke lenger å sette `clubStatus` på
banen. Etter importen kjøres `node scripts/sync-club-affiliations.mjs --write`,
som materialiserer tilknytningene og flytter klubben fra `pending` til `ready`
når poolen passerer 15. Sogndal gikk dermed fra `playerPoolSize: 0` til 75.

Tre navn ble nesten til **duplikate personer**: kilden skriver «Mathias
Dyngeland», «Kristian Opseth» og «Kristoffer Haukås Steinset» der katalogen har
«Mathias Lønne Dyngeland», «Kristian Fardal Opseth» og «Kristoffer Steinset».
Navnenøkkelen stryker kallenavn, men ikke mellomnavn. `audit:attributes` fanget
dem etterpå — samme regel som fant Rune Almenning Jarstein — men importen kobler
dem nå selv, så de aldri oppstår.

### Strømsgodset: 143 navn, en helt ny bane, og en vakt som byttet form

Strømsgodset er den første klubben som får arv uten å ha en bane i katalogen fra
før. Klubbdataene har hele tiden sagt `ground: "Marienlyst"`, men det fantes
ingen `placeId`, så arven hadde ingenting å feste seg i. Stedet er lagt til med
id-en de andre banene bruker (`marienlyst_stadion`). **Treffer den ikke History
Gos egen id, er klubben fortsatt spillbar på grunntroppen** — det blir ingen
blindvei, men koblingen bør verifiseres mot History Go.

111 nye navn, 32 koblet på. Martin Ødegaard lå bare på Ullevaal, altså en
nasjonalarena, og var dermed *speidet* og ikke signerbar til en klubbtropp. Med
Marienlyst er han endelig plukkbar for klubben som utviklet ham.

**Kilden leverer klubbstatusen selv**, som den første av alle: en egen
`Klubbstatus`-linje per spiller — «Absolutt klubbikon», «Cupmester og
eksportprofil», «Korttidsprofil». Den er lest direkte inn i `clubStatus` i
stedet for utledet av kamptall og meritter.

**Ett navn står utenfor, og kilden ba om det.** Rolf Halvorsen er ført med
«Uavklart historisk hovedposisjon», og kilden slår fast prinsippet selv: «for
eldre eller svakt dokumenterte spillere er det bedre å skrive at noe er uavklart
enn å dikte». Posisjon styrer arketyper, roller, styrker og svake sider, så en
gjettet posisjon er en påstand om en ekte spiller. Samme avgjørelse som for Lyns
to navn uten posisjon.

**Nær-duplikat-vakten fant fire par på én gang** — som er nettopp det en fersk
arv på 144 navn skal utløse. Tobias Fjeld Gulliksen og Tobias Gulliksen var
samme mann og er slått sammen. De tre andre er ekte forskjellige menn og står
gjennomgått: André Hansen (RBK-keeper) mot André Hanssen (SIF-midtbane), Helge
Karlsen (Brann) mot Helge Widemann Karlsen (SIF), og Bjørn **Odd**mar Andersen
(Brann) mot Bjørn Odmar Andersen (SIF). Det siste paret er én bokstav fra
hverandre og fristelsen til å slå dem sammen var stor — men begge er navngitt av
sin egen klubbkilde med hver sin posisjon, og å smelte to dokumenterte
klubbkarrierer sammen er den ene feilen som ikke kan angres.

### Vakten som målte feil ting, og fant to reelle hull da den ble rettet

Strømsgodset-kilden har **48 unike styrkesetninger for 144 spillere (33 %)** —
samme rollegruppering som Rosenborg. Å importere den senket de to korpusbrede
andelene under grensene jeg akkurat hadde ratchetet opp.

Det var ikke fordi noen malgenererte noe. Det var fordi en stor klubb med tynn
kilde kom inn. **En korpusbred andel kan ikke skille «noen malgenererte en
klubb» fra «en ny klubb har tynnere kilde enn snittet»**, og den blir svakere jo
større katalogen blir. Å senke grensen for å få plass ville vært å gi opp det
den vokter; å beholde den ville felt en ekte kildeimport.

Målingen som faktisk treffer er **per klubb**: en malgenerert arv har spillere
hvis styrker er *bit-identiske* med posisjonsmalen. En ekte kilde treffer den
aldri systematisk, uansett hvor grovt den grupperer.

Den nye vakten fant to reelle hull med én gang:

| Arv | På posisjonsmalen | Etter kildelista |
|---|---:|---:|
| Tromsø | 38 av 81 (47 %) | **0 av 81** |
| Viking | 22 av 70 (31 %) | **0 av 70** |
| alle andre | 0–8 % | uendret |

**Begge kildelistene kom, og gjeldstabellen i vakten står nå tom.** Ingen arv i
katalogen er lenger malgenerert. Taket er 10 % for alle, og en ny klubb importert
på mal feller vakten umiddelbart — bittestet ved å reversere Tromsø, Viking og
KFUM hver for seg.

Retro-fitten som leste styrker inn i de fem første importene dekket bare de
navnene kildene faktisk beskrev — resten ble stående. Tallene står som **tak som
bare kan gå ned**. Bittestet ved å reversere KFUM til mal.

**Viking-lista kom, og taket falt til null.** Kilden beskriver hver spiller for
seg — «dødballspesialist», «rask forsvarsspiller», «hurtig og målfarlig», «en
offensiv og moderne backtype» — så gjelden ble betalt med kilde og ikke med mal.
66 spillere fikk styrker lest fra sin egen setning, fire ble hoppet over fordi
en annen klubbkilde allerede hadde beskrevet dem, og **fire posisjoner var
gale**: Thomas Pereira sto som sentral midtbane der kilden sier venstreback med
433 kamper, Bjarne Berntsen som stopper der kilden sier defensiv midtbane, Hans
Edgar Paulsen som CM der kilden sier offensiv, og Børre Meinseth som venstreback
der kilden sier «rask forsvarsspiller» i midten.

Raden for Viking er fjernet fra gjeldstabellen i vakten i stedet for å bli
stående som et tak ingen trenger — bittestet ved å reversere Viking til mal på
nytt, som nå feller den. **Tromsø er den siste arven uten kildeliste.**

Korpuset løftet seg med: profiluniktheten **77,6 % → 79,1 %**, styrke-settene
**54,1 % → 57,0 %**, og største klon fra 10 til 9. Grensene er ratchetet til
0,78, 0,55 og ≤ 12.

### Rosenborg: 156 navn, og en kilde som beskriver roller, ikke spillere

Rosenborg-arven er den største: 156 navn, fra Odd Iversens 1960- og 70-tall
gjennom Eggens gullrekke 1992–2004 til dagens lag. Den var den siste
malgenererte arven, og kilden kom sist.

**Kilden er målt tynnere enn Vålerengas, og det styrte hele importen.** Den har
samme form — Styrker, Begrensninger og Kildegrad per navn (A: 63, B: 78, C: 15)
— men **42 unike styrkesetninger for 156 spillere (27 %)**, mot Vålerengas 127
av 127 (100 %). Den grupperer etter rolle: tolv offensive backer deler én
setning, elleve allsidige forsvarsspillere en annen.

Det betyr at kilden ikke uten videre er mer spesifikk enn det katalogen
allerede hadde. 26 av de 156 er beskrevet **individuelt av en annen
klubbkilde** — Carew og Steffen Iversen fra Vålerenga-lista, Rushfeldt fra
Tromsø, Hoftun fra Bodø/Glimt. Regelen ble derfor: **den mer spesifikke kilden
vinner.**

Tre strategier, målt før valget:

| Strategi | Unike styrke-sett |
|---|---:|
| Overskriv alle 156 | 56,3 % |
| Bare de malgenererte settene | **59,2 %** |
| Mer spesifikk kilde vinner | 57,8 % |

Den valgte regelen scorer 1,4 poeng lavere enn den beste. Den beste beholdt
sett for spillere der RBK-dokumentet er **eneste** kilde — Roar Strand, Bent
Skammelsrud, André Hansen — og der er katalogens gamle verdier mine, ikke
kildens. Å velge det høyeste tallet ville vært å optimalisere vakten i stedet
for dataene.

**En delt setning gir tre tokens, ikke fem.** Fem forutsetter at kilden beskrev
*spilleren*; her beskriver den ofte *rollen*. Det er ikke kosmetikk: med fem
tokens dekket én delt keeperbeskrivelse hele GK-kravlista, og ni spillere endte
med **under tre svake sider**. `sim:player-weaknesses` felte det. En profil uten
svake sider er nettopp utflatingen hele modellen jobber mot — vakten fanget en
ekte modelleringsfeil, ikke en terskel.

Resultat: profiluniktheten **78,6 % → 79,2 %** og styrke-settene
**56,4 % → 57,2 %**. Mindre løft enn Vålerenga ga, og det er kildens
egenskap, ikke importens. Grensene er ratchetet til 0,78 og 0,55.

**«Rune Jarstein» og «Rune Almenning Jarstein» var samme mann** — Norges
landslagskeeper, ført med mellomnavn på Lerkendal og uten på Ullevaal. Det er
tredje variant av samme feil, og igjen så vakten den ikke: et mellomnavn legger
ti tegn til navnet, så verken ett-tegns-regelen eller klubbsuffiks-regelen slår
inn. Regelen er utvidet med **samme fornavn, samme etternavn, ett navneledd i
forskjell**. Den flagger fem ekte forskjellige menn i tillegg — Morten Gamst
Pedersen mot Morten Pedersen, Marcus Holmgren Pedersen mot Marcus Pedersen, Tom
Helge Jacobsen mot Tom Jacobsen mot Tom R. Jacobsen, og Lyns Ole Stavrum mot
Moldes Ole Erik Stavrum — som alle står gjennomgått med begrunnelse. Det er
prisen, og den er riktig vei å ta feil på.

**Én vakt måtte skrives om fordi premissen var utdatert.** `audit:attributes`
krevde at kuratert klubbstatus var **under 50 %** av alle statusoppføringer,
ellers var «belagt» en tom merkelapp. Med elleve klubbarver lest fra kilder som
dokumenterer status passerte andelen 50 %, og vakten felte arbeidet den skulle
beskytte. Et tak som utløses av at jobben lykkes måler feil ting. Kravet er nå
at **skillet lever**: begge verdier i reell bruk, hver på minst tre baner. En
blankt omdøpt katalog feller den fortsatt — bittestet begge veier.

**Atten navn lå allerede i katalogen og ble koblet på, ikke kopiert.** Det er den
faktiske faren ved en liste på 156: Odd Iversen og Steffen Iversen lå på Intility,
Sigurd Rushfeldt på Romssa, Karl-Petter Løken og Anders Trondsen på Sarpsborg,
Thorstein Helstad på Brann og Briskeby. Generatoren stopper på duplikat mot både
sin egen liste og katalogen, så et navn kan få en ny `sourcePlaceId`, men aldri en
ny oppføring.

Det gir en **skjevhet som er blitt betydelig**: Lerkendal åpner 156 navn,
Intility Arena 126, Sarpsborg stadion 32 og Briskeby 26 — mens Color Line Stadion
åpner 1.

Poolen er hva du kan *velge blant* — du stiller fortsatt elleve — men en større
pool betyr mer valgfrihet til å finne spillere som passer systemet ditt. Med
156 mot 1 er det ikke lenger en nyanse: å ta over Rosenborg og besøke Lerkendal
gir vesentlig mer å bygge på enn å ta over Aalesund og besøke Color Line.

Skjevheten løses ved å **utvide de andre klubbene**, ikke ved å beskjære
Vålerenga. Dekningen er et spørsmål om hvor godt klubben er kartlagt, ikke om
hvor god klubben er — og den forskjellen bør ikke gjøres om til spillbalanse.

Posisjonsdekningen er komplett i alle tre: keeper, back, stopper, seksser,
midtbane, kant og spiss.

### Spillere som tilhører flere klubber

32 spillere står på to eller tre baner, fordi de faktisk spilte begge steder —
blant dem **Brede Hangeland** (Ullevaal + Lyse Arena), **Thorstein Helstad**
(Brann + Briskeby + Lerkendal), **Ronny Johnsen**, **John Carew**, **Tore André
Flo** og **Sander Berge** (Ullevaal + Intility), **Pål Jacobsen** (Briskeby +
Intility) og **Odd Iversen** (Intility + Lerkendal).

Det er ikke duplikater, og vakten skiller dem fra ekte duplikater: en spiller kan
ha flere `sourcePlaceIds`, men aldri to oppføringer. De som har en landslagsarena
blant kildene sine holdes fortsatt utenfor grunntroppene — én visit skal ikke
sikre en nasjons beste.

### Når kilden ikke rekker: bredt, ikke oppdiktet

Fem Sarpsborg-navn sto en periode utenfor katalogen fordi posisjonen ikke lot
seg slå opp. De er inne nå, og hvordan de ble registrert er verdt å merke seg:

| Spiller | Registrering | Hvorfor |
|---|---|---|
| Kristian Henriksen | CB, sekundært DM/CM | «Half» i datidens system er omtrent defensiv/sentral midtbane — ikke en moderne kantrolle |
| Thor Spydevold | CB, sekundært DM/CM | Debuterte på landslaget som midtstopper; FFK-historikken fører ham også som midtbanespiller |
| Harry Yven | **ST, uten sekundærposisjon** | Kildene sier «angrepsspiller» og ikke mer |
| Joachim Thomassen | LB/WB, sekundært LW | Primært venstreback, også vingback og venstre midtbane |
| Jan Kristian Fjærestad | ST | Rendyrket måljeger — toppscorer med 18 mål da Moss ble seriemester i 1987 |

**Harry Yven er regelen i miniatyr.** Dokumentasjonen rekker til «angrepsspiller»
og ikke til om han var senterløper, indreløper eller ving i datidens
femmannsrekke. Da står han bredt som spiss, med tom `usablePositions` — spillet
dikter ikke opp en rolle han kanskje aldri hadde. Advarselen hans sier det rett
ut i stedet for å skjule det.

### Klubbene som en periode sto uten navn

Fire klubber sto lenge med bane og ingen navn: HamKam, Kristiansund, KFUM og
Sandefjord. Begrunnelsen var at oppslagene ikke ga noen pålitelig legendeliste,
og at et halvhusket navn med gal posisjon er verre enn et ærlig «ingen
historiske spillere i katalogen ennå». Alle fire er nå kartlagt fra kilder —
26, 49, 66 og 68 navn — og raden finnes ikke lenger.

**Hvert eneste navn har fått posisjonen slått opp før det ble lagt inn:**

| Spiller | Klubb | Posisjon (verifisert) |
|---|---|---|
| Svein Kvia | Viking | midtbane, 551 kamper for klubben |
| Erik Nevland | Viking | spiss |
| Brede Hangeland | Viking | midtstopper |
| Sigurd Rushfeldt | Tromsø | spiss |
| Morten Gamst Pedersen | Tromsø | venstreving |
| Ole Martin Årst | Tromsø | spiss |
| Per «Snæbbus» Kristoffersen | Fredrikstad | spiss, fire ganger toppscorer |
| Arne Pedersen | Fredrikstad | oppspiller |
| Bjørn Borgen | Fredrikstad | kantspiller |
| Roar «Pontus» Johansen | Fredrikstad | forsvar |
| Erik Mykland | Start | midtbane |
| Svein «Matta» Mathisen | Start | offensiv midtbane, 106 mål på 327 kamper |
| Tor Hogne Aarøy | Aalesund | spiss |

Fredrikstad-trioen Kristoffersen–Pedersen–Borgen sto bak seks serie- og cupgull
fra 1957 til 1966 — hentet fra klubbens dokumenterte gullalder, ikke satt sammen
etter skjønn.

Brede Hangeland lå allerede på Ullevaal som landslagsspiller. Han kom gjennom
Viking, så han står nå på begge steder — og fordi han har en landslagsarena i
`sourcePlaceIds`, holdes han fortsatt utenfor grunntroppene.

### Grunntroppen er et gulv, ikke en snarvei

- Den inneholder **aldri** klubbens egne historiske spillere. Gjorde den det,
  ville gaten vært pynt: du fikk Brattbakk uten å gå til Lerkendal.
- Den deler aldri ut landslagsarena-spillere (Ullevaal, Maracanã) — én visit
  skal ikke sikre en nasjons beste.
- Den plukker de **jevneste**, ikke toppsjiktet. Målt: 86,8 i snitt mot et
  poolsnitt på 88,5; snur man sorteringen havner den på 90,0.

Den siste målingen avslørte en for svak vakt. Første grense var «≤ snitt + 1»,
og en bitetest som snudde sorteringen gikk **rett gjennom**. Terskelen måtte
ligge mellom de to målte verdiene, ikke i nærheten av den ene.

### Motoren rører aldri progresjonen

`football-club-squad.js` **leser** besøkte steder som en liste inn og skriver
aldri til `visited_places` eller `hg_groundhopper_stats_v1`. Vakten sjekker at
navnene ikke engang forekommer i kilden.

`sim:club-squad`: 172 sjekker, seks vakter bittestet. Verifisert i nettleser i
begge tilstander — der oppdaget jeg at `visited_places` er et **objekt**, ikke en
array, så den første testen min leste ingenting og ga samme svar i begge
tilfeller.

## Klubbpool v1: medlemskap og tilgang

Klubbmedlemskap, History Go-oppdagelse og stadiontilgang er tre forskjellige fakta.
`player.clubAffiliations` bestemmer hvilken klubbpool spilleren tilhører.
`player.sourcePlaceIds` bestemmer bare hvor spilleren kan oppdages i History Go.
`club.homePlaceId` bestemmer hvilket stadionbesøk som åpner hele klubbpoolen.

En klubb kan bare overtas når den har minst 15 dokumenterte spillere i sin egen
pool. Uferdige pooler står som `pending` og fylles aldri med tilfeldige spillere
fra andre klubber. Gamle automatiske grunntropper repareres mot den valgte
klubbens canonical pool ved lasting, slik at eldre saves ikke beholder fremmede
spillere etter migreringen.


### Kongsvinger – dokumentert venstrekant (2026-11-29)
Markus Flores: [KILs laguttak mot Odd i 2025](https://www.kil.no/nyheter/klart-for-ny-kamp-her-er-laget-mot-odd) dokumenterer LW som brukbar posisjon og Kongsvinger-tilknytning etter overgangen fra Ull/Kisa. Ingen ny klasse, styrke, hovedposisjon eller stadionopplåsing.

Migreringskontroll: klubbtilknytninger, klubbregister, grunntropp, klubbvalg og formasjonsmatching bestod den isolerte migreringsjobben (GitHub Actions 46237637742). Ordinær PR-CI kreves fortsatt før merge.
