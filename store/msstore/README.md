# Skiftplan i Microsoft Store – steg for steg

Det som bare du kan gjøre er merket **Du**.

## 1. Konto (**Du**)
Gå til https://storedeveloper.microsoft.com, velg **Individual developer** og logg inn med en
Microsoft-konto. Registreringen er gratis. ID-sjekken gjøres med legitimasjon og en selfie på telefonen.

## 2. Reserver navnet (**Du**)
Partner Center → **Apps and games** → **New product** → **MSIX or PWA app** → navn **Skiftplan**.

## 3. Identiteten
Ligger allerede i `package.json` (`build.appx`): `runeball.Skiftplan`, publisher
`CN=C0415119-3A48-485D-BE81-7752104A1E2C`, visningsnavn `runeball`, Store-ID `9MXGK0R99D6L`.

## 4. Bygg pakken
GitHub → **Actions** → **Microsoft Store-pakke** → **Run workflow**. Etter noen minutter ligger
`Skiftplan-1.0.0-store.appx` under jobbens **Artifacts**. Microsoft signerer pakken selv, så det trengs
ikke noe sertifikat.

## 5. Fyll ut innsendingen
- **Packages:** last opp `.appx`-filen.
- **Properties:** kategori **Productivity**. Personvernerklæring: https://skiftplan.runeball.no/personvern/
- **Age ratings:** IARC-skjemaet. Svar nei på vold, sex, språk, gambling, kjøp og deling mellom brukere.
  Appen henter værdata og kalendere fra nettet, men brukerne kommuniserer ikke med hverandre.
- **Store listings (norsk bokmål):** tekst fra `../play/oppforing.md`, logo `logo-300-arcs.png`,
  skjermbilder fra `skjermbilder/` (1400×880).
- **Submission options:** ingen spesielle merknader nødvendig. Appen bruker `runFullTrust`, som alle
  Electron-apper i Store gjør.

## 6. Send inn
**Submit for certification**. Godkjenning tar vanligvis opptil tre virkedager.

I Store-versjonen er «Start ved innlogging» skjult: Windows styrer oppstart av Store-apper selv
(Innstillinger → Apper → Oppstart).
