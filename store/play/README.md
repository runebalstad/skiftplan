# Skiftplan i Google Play – steg for steg

Alt i denne mappen er klart til å lastes opp. Det som bare du kan gjøre er merket **Du**.

## Filer

| Fil | Brukes til |
|---|---|
| `~/skiftplan/play/skiftplan-1.0.0-arcs.aab` | Appen som lastes opp, med buene fra NY.png (signert med opplastingsnøkkelen) |
| `~/skiftplan/play/skiftplan-1.0.0-buer.aab` | Reserve med det originale ikonet, hvis Google avviser ikonet |
| `icon-512-arcs.png` (reserve: `icon-512-buer.png`) | Appikon i butikken (512×512) |
| `grafikk/feature-1024x500.png` (reserve: `feature-1024x500-buer.png`) | Funksjonsgrafikk (1024×500) |
| `grafikk/1-maned.png` … `4-natt.png` | Telefonskjermbilder (1080×2340) |
| `oppforing.md` | Navn, kort og full beskrivelse, kategori |
| `skjemaer.md` | Svar på Datasikkerhet, innholdsvurdering, målgruppe, annonser m.m. |
| `site/public/skiftplan/personvern/` | Personvernerklæringen, publisert på https://skiftplan.runeball.no/personvern/ |

Opplastingsnøkkelen ligger i `~/.config/skiftplan-signing/` (bare lesbar for deg).
**Ta sikkerhetskopi av den mappen** (for eksempel på en minnepinne eller i passordbehandleren).
Med Play App Signing kan nøkkelen erstattes via Google-støtte hvis den forsvinner, men det tar tid.

## 1. Konto (**Du**)
1. Gå til play.google.com/console, opprett en personlig utviklerkonto og betal 25 dollar én gang.
2. Fullfør identitetsbekreftelsen (legitimasjon og telefon). Det kan ta noen dager.

## 2. Personvernerklæringen
Ligger på https://skiftplan.runeball.no/personvern/ (Hetzner-serveren «ballnett», Caddy, `/var/www/skiftplan`,
DNS-oppføringen `skiftplan` i Cloudflare er «DNS only» slik at Cloudflare Access ikke står foran).
Endringer publiseres med:

```sh
tar -C site/public/skiftplan -czf - . | ssh -i ~/.ssh/id_ed25519_skiftplan_deploy ai@91.98.155.90 \
  'sudo -S rm -rf /var/www/skiftplan.new && sudo -S mkdir -p /var/www/skiftplan.new && sudo -S tar -C /var/www/skiftplan.new -xzf - && sudo -S rsync -a --delete /var/www/skiftplan.new/ /var/www/skiftplan/'
```

## 3. Opprett appen
Play Console → Opprett app: navn **Skiftplan**, standardspråk **norsk (bokmål)**, **App**, **Gratis**.
Godta erklæringene.

## 4. Fyll ut «Konfigurer appen» / Appinnhold
Bruk svarene i `skjemaer.md`: personvernerklæring, apptilgang, annonser, innholdsvurdering,
målgruppe (18+), datasikkerhet og de andre erklæringene.

## 5. Butikkoppføring
Kopier tekstene fra `oppforing.md`, last opp ikon, funksjonsgrafikk og skjermbildene.

## 6. Lukket test (krav for nye personlige kontoer)
1. Testing → Lukket testing → opprett et spor, last opp `skiftplan-1.0.0-arcs.aab`.
   Velg **Play App Signing** når du blir spurt (Google tar vare på selve signeringsnøkkelen).
2. Legg inn minst **12 testere** (Gmail-adresser), del påmeldingslenken og be dem installere.
3. De må være påmeldt **14 dager sammenhengende**. Be dem åpne appen noen ganger i perioden.

Hvis Google avviser appen på grunn av ikonet (immaterielle rettigheter / etterligning):
last opp `skiftplan-1.0.0-buer.aab` med høyere `versionCode`, og bytt butikkikon og funksjonsgrafikk til `-buer`-filene.

## 7. Produksjon
Etter 14 dager: Søk om produksjonstilgang (svar kort på hvordan testen gikk), velg land og send til vurdering.
Første vurdering tar vanligvis fra noen timer til en uke.

## Nye versjoner
Øk `versionCode` (og `versionName`) i `mobile/android/app/build.gradle`, og bygg:

```sh
python3 tools/icons/make-icons.py            # eller --style buer
cd mobile && npm run build && npx cap sync android && cd android && ./gradlew bundleRelease
```

Skjermbildene lages på nytt med `node tools/store/screens.mjs store/play/grafikk <adresse til mobile/www>`.
