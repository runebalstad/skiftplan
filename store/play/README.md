# Skiftplan i Google Play – steg for steg

Alt i denne mappen er klart til å lastes opp. Det som bare du kan gjøre er merket **Du**.

## Filer

| Fil | Brukes til |
|---|---|
| `~/skiftplan/play/skiftplan-1.0.0-buer.aab` | Appen som lastes opp (signert med opplastingsnøkkelen, originalt ikon) |
| `~/skiftplan/play/skiftplan-1.0.0-arcs.aab` | Samme app med buene fra NY.png. Bare til eget bruk, ikke Play |
| `icon-512-buer.png` | Appikon i butikken (512×512) |
| `grafikk/feature-1024x500.png` | Funksjonsgrafikk (1024×500) |
| `grafikk/1-maned.png` … `4-natt.png` | Telefonskjermbilder (1080×2340) |
| `oppforing.md` | Navn, kort og full beskrivelse, kategori |
| `skjemaer.md` | Svar på Datasikkerhet, innholdsvurdering, målgruppe, annonser m.m. |
| `../personvern/index.html` | Personvernerklæring som må ligge på en offentlig adresse |

Opplastingsnøkkelen ligger i `~/.config/skiftplan-signing/` (bare lesbar for deg).
**Ta sikkerhetskopi av den mappen** (for eksempel på en minnepinne eller i passordbehandleren).
Med Play App Signing kan nøkkelen erstattes via Google-støtte hvis den forsvinner, men det tar tid.

## 1. Konto (**Du**)
1. Gå til play.google.com/console, opprett en personlig utviklerkonto og betal 25 dollar én gang.
2. Fullfør identitetsbekreftelsen (legitimasjon og telefon). Det kan ta noen dager.

## 2. Personvernerklæringen (**Du** eller sammen med meg)
Bytt ut `EPOST` i `store/personvern/index.html` med e-posten du vil vise offentlig, og publiser
siden på en fast adresse, for eksempel `https://runeball.no/skiftplan/personvern`.

## 3. Opprett appen
Play Console → Opprett app: navn **Skiftplan**, standardspråk **norsk (bokmål)**, **App**, **Gratis**.
Godta erklæringene.

## 4. Fyll ut «Konfigurer appen» / Appinnhold
Bruk svarene i `skjemaer.md`: personvernerklæring, apptilgang, annonser, innholdsvurdering,
målgruppe (18+), datasikkerhet og de andre erklæringene.

## 5. Butikkoppføring
Kopier tekstene fra `oppforing.md`, last opp ikon, funksjonsgrafikk og skjermbildene.

## 6. Lukket test (krav for nye personlige kontoer)
1. Testing → Lukket testing → opprett et spor, last opp `skiftplan-1.0.0-buer.aab`.
   Velg **Play App Signing** når du blir spurt (Google tar vare på selve signeringsnøkkelen).
2. Legg inn minst **12 testere** (Gmail-adresser), del påmeldingslenken og be dem installere.
3. De må være påmeldt **14 dager sammenhengende**. Be dem åpne appen noen ganger i perioden.

## 7. Produksjon
Etter 14 dager: Søk om produksjonstilgang (svar kort på hvordan testen gikk), velg land og send til vurdering.
Første vurdering tar vanligvis fra noen timer til en uke.

## Nye versjoner
Øk `versionCode` (og `versionName`) i `mobile/android/app/build.gradle`, og bygg:

```sh
python3 tools/icons/make-icons.py --style buer
cd mobile && npm run build && npx cap sync android && cd android && ./gradlew bundleRelease
python3 ../../tools/icons/make-icons.py --style arcs   # tilbake til ditt eget ikon i repoet
```

Skjermbildene lages på nytt med `node tools/store/screens.mjs store/play/grafikk <adresse til mobile/www>`.
