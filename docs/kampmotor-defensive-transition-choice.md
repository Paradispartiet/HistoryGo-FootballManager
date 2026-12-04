# Fotballboka 2.0 – defensiv overgang etter balltap

Fagreferanser: v2_counterpress_roles, v2_counterpress_abort, v2_recovery_runs, v2_defend_counter_overload. Avgrenset til den eksisterende oppspillsfasens simulerte turnover. Ingen parallell kampfase.

## Modell

Nye kamper får causalDefensiveTransitionChoiceVersion: 1. En eksplisitt, periode- og rutespesifikk ownDefensiveTransition under opponent.tacticalBehaviour kan beskrive:
- basis authored_scenario, evidence supported, period og route
- pressureAccess immediate / delay_only / none
- supportAccess ready / not_ready, depthCover ready / exposed
- opponentOutlet completed_if_unpressed (eksplisitt modellert pasning som gjennomføres når laget ikke prøver å vinne den; tilgjengelighet alene er ikke nok)
- firstDefenderId, depthPlayerId, midfieldPlayerId: valgte spillere i en komplett kjent ellever. Førsteforsvarer er en annen utespiller enn eksisterende stopper/midtbanesikring.
- recoveringPlayerId og recoveryArrival before_next_action / after_next_action / not_required. Ved eksponert dybde må den navngitte returløperen være en av eksisterende sikringsspillere. Ved dekket dybde kreves not_required og null ID.

Umiddelbart gjenvinningspress velges bare med klar pressmulighet, støtte og dybdesikring. Behold gammel første-pasningstest og eventuell sikringstest. Hvis press ikke er klart, men førsteforsvarer kan forsinke og sikringsspilleren rekker tilbake, velges delay. Ellers fall. Dette er en enkel beslutningskontrakt, ikke en optimal taktikk i alle situasjoner.

Ved delay/fall i dette eksplisitte scenarioet utelates gjenvinningsporten; allerede beskrevet fremoverpasning gjennomføres. Tilgjengelig sikring kan bruke den eksisterende containment-trekningen. Hvis cue eksplisitt sier at sikringen er eksponert og kommer for sent, finnes ikke denne porten før neste handling. Angrepsvindu er ikke en garantert avslutning eller scoring. Ingen ekstra trekninger, nye spillerverdier, nye vektparametre eller nye xG-verdier. Terminale bidrag er de eksisterende 0, 0.02 og 0.14; erstatter foreløpig balltapsrisiko, aldri summeres.

Ukjente/motstridende cues, manglende spillerdata, andre perioder/ruter og eldre lagringer beholder v6-modellen. Ingen ligaprofiler har fått oppdiktet posisjon eller returløp.

## Kontroller

12/12 isolerte kontroller kjørt mot den faktiske turnover-resolveren: press, forsinkelse, fall, tidlig/sen retur, mislykket sikring, ett terminalt bidrag, ingen falsk gjenvinning, ukjent fallback, eldre saves, maksimalt én sikringstrekning i forsinkelse, gyldige sikringsaktører, korrekt utløser. Regresjonsskriptet inneholder i tillegg kampklokke, samme seed, persistens og xG-kontroll; full CI ikke bekreftet ennå.

Neste: dokumenterte dødballvalg og restart-tilstand. Ordinær ligaaktivering krever en reell produsent av situasjonsdata, ikke bare ny resolver.
