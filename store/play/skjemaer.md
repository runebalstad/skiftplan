# Google Play Console – svar på skjemaene

## Appinnhold → Personvernerklæring
URL til publisert `store/personvern/index.html`.

## Appinnhold → Apptilgang
«Alle funksjoner er tilgjengelige uten spesiell tilgang» (ingen innlogging).

## Appinnhold → Annonser
Nei, appen inneholder ikke annonser.

## Appinnhold → Innholdsvurdering (IARC)
Kategori: «Alle andre apptyper» / verktøy.
Vold, sex, språk, rusmidler, gambling: Nei på alt.
Brukere kan kommunisere/dele med hverandre: Nei.
Deler brukerens posisjon med andre brukere: Nei.
Digitale kjøp: Nei.
Forventet resultat: PEGI 3 / «Alle».

## Appinnhold → Målgruppe
Aldersgrupper: 18 år og eldre. Appen er ikke rettet mot barn.

## Appinnhold → Datasikkerhet (Data safety)
Samler appen inn eller deler noen av de påkrevde brukerdatatypene? **Ja** (posisjon, se under).
Er all data kryptert under overføring? **Ja** (bare HTTPS).
Kan brukere be om at data slettes? **Ja** – alt ligger på enheten og slettes ved avinstallering
(oppgi «Data slettes når appen avinstalleres» / lenke til personvernerklæringen).

Datatyper:
- **Posisjon → Omtrentlig posisjon**: Samles inn. Ikke delt (sendes til værtjenesten bare når brukeren
  selv har valgt et sted; brukerstartet). Behandles ikke kortvarig. Valgfri. Formål: Appfunksjonalitet.
- Alt annet (navn, e-post, kontakter, kalenderhendelser, bilder, filer, app-aktivitet, enhets-ID-er): **Ikke samlet inn.**
  Kalendere brukeren legger til leses og lagres bare på enheten.

## Appinnhold → Andre erklæringer
Nyhetsapp: Nei. Helseapp: Nei. Myndighetsapp: Nei. Finansielle funksjoner: Nei.
COVID-19-sporing: Nei. Datingapp: Nei.

## Tillatelser i appen (forklaring ved spørsmål)
- POST_NOTIFICATIONS: varsel før vakt (brukeren slår det på/av i Oppsett → Varsler).
- SCHEDULE_EXACT_ALARM: for at varselet skal komme presist; uten tillatelsen kommer det omtrent på tiden.
  (Appen bruker ikke USE_EXACT_ALARM, som krever egen erklæring.)
- RECEIVE_BOOT_COMPLETED: legger varslene inn igjen etter omstart.
- INTERNET: værvarsel, stedssøk og kalenderabonnement.

## Lansering
1. Intern testing (valgfritt, raskt) → last opp `skiftplan-1.0.0-buer.aab`.
2. Lukket testing: minst 12 testere som er påmeldt sammenhengende i 14 dager
   (krav for nye personlige kontoer). Legg til e-postene deres i en testerliste og del lenken.
3. Søk om produksjonstilgang i Play Console etter 14 dager, svar på spørsmålene om testingen.
4. Produksjon: velg land (Norge, ev. flere) og send til vurdering.
