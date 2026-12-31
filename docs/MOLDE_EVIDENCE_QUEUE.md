# Molde – kildekø og importforhåndsvisning

Rapportene beregner dekningen fra gjeldende spillerregister og de aktive P1-, P2- og kildefordypningsregistrene. Rå katalogstyrker og effektive, kildeunderstøttede styrker telles separat. Kampstatistikk alene dokumenterer ikke en individuell ferdighet.

Kjør `node scripts/audit-molde-evidence-queue.mjs` for den prioriterte køen. Spillere i grunnstallen uten individuelle styrker kommer først, deretter resten av den spillbare troppen, uavklarte profiler og eksisterende styrker uten eksplisitt kildepåstand.

## Dokumenterte klubbtilknytninger

De to forskningspakkene inneholder 22 Molde-tilknytninger for eksisterende identiteter. `audit-molde-historical-expansion.mjs` prøver dem i minnet. En allerede importert tilknytning godtas bare når hele oppføringen er identisk; motstridende eller doble oppføringer avvises. Rapporten skiller mellom ventende og allerede importerte oppføringer, slik at en eldre statusrapport ikke forveksles med dagens produksjonsdata.

## Nye identiteter og ferdighetskandidater

Tolv nye identiteter ligger i forskningspakken. Sju har posisjonskandidater; fem mangler avklart posisjon. `audit-molde-catalogue-materialization.mjs` lager minimale prøveprofiler i minnet og kontrollerer at eksisterende ferdighetsprofiler bevares. Prøveprofilene er ikke komplette produksjonsprofiler og har ingen godkjente numeriske nivåer.

Alle disse verktøyene er skrivebeskyttede mot produksjonsregisteret. Import av klubbtilknytninger, nye identiteter og godkjenning av ferdigheter er egne endringer. Antall spillere er et resultat av dokumentasjonen, ikke et forhåndsbestemt mål.
