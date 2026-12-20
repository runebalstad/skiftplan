# Skiftplan

Skiftkalender for deg som går skift. Viser hvilket skift laget ditt går, dag for dag eller hele året, og varsler deg før vakten starter. For Linux, Windows, Android og iPhone.

![Skiftplan: bytt lag og skjul sidepanelene](docs/lag-og-paneler.gif)

## Installere

Alle Linux-pakker finnes for `x86_64` og `arm64` (Raspberry Pi 4/5, ARM-bærbare).

| System | Fil | Kommando |
|---|---|---|
| Ubuntu, Debian, Mint, Pop!_OS | `skiftplan_1.0.0_amd64.deb` | `sudo apt install ./skiftplan_1.0.0_amd64.deb` |
| Fedora, RHEL, Rocky, Alma | `skiftplan-1.0.0.x86_64.rpm` | `sudo dnf install ./skiftplan-1.0.0.x86_64.rpm` |
| openSUSE | `skiftplan-1.0.0.x86_64.rpm` | `sudo zypper install ./skiftplan-1.0.0.x86_64.rpm` |
| Arch, Manjaro, EndeavourOS, Omarchy | `skiftplan-1.0.0-x86_64.pkg.tar.zst` | `sudo pacman -U skiftplan-1.0.0-x86_64.pkg.tar.zst` |
| Arch, bygget fra kilden | `packaging/arch/PKGBUILD` | `cd packaging/arch && makepkg -si` |
| NixOS / Nix | `flake.nix` | `nix run github:runebalstad/skiftplan` |
| Andre (Void, Gentoo, Solus …) | `skiftplan-1.0.0-linux-x64.tar.gz` | `tar xf skiftplan-*.tar.gz && ./skiftplan-*/install.sh` |
| Uten installasjon | `Skiftplan-1.0.0-x86_64.AppImage` | `chmod +x Skiftplan-*.AppImage && ./Skiftplan-*.AppImage` |
| Flatpak (alle Linux) | `skiftplan-1.0.0.flatpak` | `flatpak install --user skiftplan-1.0.0.flatpak` |
| Windows | [Microsoft Store](https://apps.microsoft.com/detail/9MXGK0R99D6L) | Installer derfra. Oppdateres automatisk. |
| Windows, uten Store | `Skiftplan-1.0.0-oppsett.exe` | Dobbeltklikk. Eller `Skiftplan-1.0.0-portable.exe` uten installasjon. |
| Android | `skiftplan-1.0.0-android.apk` | Åpne filen på telefonen og tillat installasjon fra filbehandleren. |
| iPhone, nettapp | [skiftplan.runeball.no/app](https://skiftplan.runeball.no/app/) | I Safari: Del → «Legg til på Hjem-skjerm». |
| iPhone, egen app | `Skiftplan-1.0.0-ios-usignert.ipa` | Med [SideStore](https://sidestore.io) eller [AltStore](https://altstore.io) og egen Apple-ID. |

- AppImage trenger FUSE 2 (`fuse2` på Arch, `libfuse2t64` på Ubuntu 24.04), eller kjør med `APPIMAGE_EXTRACT_AND_RUN=1`.
- `tar.gz` installerer til `~/.local` uten root. Avinstaller med `./install.sh --remove`.
- Windows-filene på GitHub er ikke signert, så SmartScreen spør første gang. Versjonen fra Microsoft Store er signert av Microsoft.
- Flatpak-filen henter Electron-grunnlaget fra Flathub første gang (`flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo`).
- iPhone-nettappen fungerer uten nett, men kan ikke sende varsler før vakt; eksporter vaktene som `.ics` til Kalender-appen i stedet.
- Sidelastet iPhone-app med gratis Apple-ID må fornyes hver 7. dag (SideStore/AltStore gjør det selv).

## Last ned

| Plattform | Hvor |
|---|---|
| **Linux** | Under [Releases](https://github.com/runebalstad/skiftplan/releases/latest). |
| **Windows** | [Microsoft Store](https://apps.microsoft.com/detail/9MXGK0R99D6L), eller under [Releases](https://github.com/runebalstad/skiftplan/releases/latest). |
| **Android** | APK under [Releases](https://github.com/runebalstad/skiftplan/releases/latest). Google Play og F-Droid er på vei. |
| **iPhone** | Nettapp på [skiftplan.runeball.no/app](https://skiftplan.runeball.no/app/), eller `.ipa` under [Releases](https://github.com/runebalstad/skiftplan/releases/latest) for sidelasting. |

## Hva den gjør

- **Turnus:** ferdig oppsett for 6-skift og 5-skift, eller din egen rotasjon. Egne helgetider for skift som er lengre i helgene.
- **Hvem går når:** hver dag viser hvilket lag som går formiddag, ettermiddag og natt.
- **Varsel før vakt:** fra 10 minutter til 3 timer før, også når appen er lukket.
- **Kalendere:** abonner på Google, Outlook, iCloud, Proton, Nextcloud og andre (iCal/ICS), eller importer en `.ics`-fil.
- **Røde dager**, merkedager, navnedager og valgfri skolerute.
- **Venner** og hvilket skift de går, **merknader** per dag og **nedtellinger**.
- **Værvarsel** fra Meteorologisk institutt.
- **Utskrift og PDF** av måned eller hele året, og **bakgrunnsbilde** med vaktene dine.
- **Tema:** lyst, mørkt og alle installerte Omarchy-tema, med «Følg Omarchy».
- Ingen innlogging, ingen reklame, ingen sporing. Alt lagres på din egen maskin eller telefon.

## Bilder

| Måned | År |
|---|---|
| ![Månedsvisning](docs/skiftplan-desktop.png) | ![Årsvisning](docs/skiftplan-ar.png) |
| Vaktene som sammenhengende striper, hvilket lag som går hva hver dag, røde dager, merknader og kalenderhendelser. | Hele året på én side, med vaktene i farger. |
| ![Turnus](docs/skiftplan-turnus.png) | ![Varsler](docs/skiftplan-varsler.png) |
| **Turnus:** ferdig 6-skift og 5-skift, eller skriv din egen rotasjon med forhåndsvisning. | **Varsler:** varsel før vakt, og vaktene som kalenderfil til telefonen. |
| ![Kalendere](docs/skiftplan-kalendere.png) | ![Værvarsel](docs/skiftplan-vaer.png) |
| **Kalendere:** abonner på Google, Outlook, iCloud og andre. | **Vær:** neste døgn og langtidsvarsel fra Meteorologisk institutt. |
| ![Bakgrunnsbilde](docs/skiftplan-bakgrunn.png) | ![Mørkt tema](docs/skiftplan-desktop-natt.png) |
| **Bakgrunnsbilde:** lag et skrivebords- eller låseskjermbilde med vaktene dine. | **Mørkt tema** og alle installerte Omarchy-tema. |

<p align="center">
  <img src="docs/tema.gif" width="66%" alt="Tema">
  <img src="docs/telefon.gif" width="24%" alt="Skiftplan på telefon">
</p>

## Bruk

| Tast | Hva den gjør |
|---|---|
| PageUp / PageDown | Forrige / neste måned eller år |
| T eller Home | I dag |
| M / Å (eller Y) / V | Måned / år / vær |
| Piltaster | Flytt valgt dag |
| Ctrl + Pluss / Minus / 0 | Større / mindre / standard størrelse (også Ctrl + musehjul) |
| F11 | Fullskjerm |
| Ctrl + M | Skriv merknad på valgt dag |
| Ctrl + P | Skriv ut |

Sidepanelene skjules med knappene ytterst til venstre og høyre i topplinjen.

**Turnus:** første gang spør appen hvilket lag du går på. Under **Oppsett → Lag og rotasjon** velger du 6-skift eller 5-skift, eller skriver din egen rotasjon: én bokstav per dag (`F`, `E`, `N` …) og `-` for fri, pluss datoen laget står på første bokstav.

**Varsel før vakt:** **Oppsett → Varsler**. På PC kommer varselet så lenge Skiftplan kjører; slå på «Fortsett i bakgrunnen» og «Start ved innlogging» for å få det alltid. Samme sted eksporteres vaktene som `.ics` med varsel, til telefonens kalender.

**Portabel bruk:** `--portable` (eller `Skiftplan-*-portable.exe`) lagrer alt i `Skiftplan-data` ved siden av programmet. Ellers ligger dataene i `~/.config/Skiftplan/` (Linux) og `%APPDATA%\Skiftplan\` (Windows).

## Personvern

Skiftplan sender ingenting til utvikleren. Appen kontakter bare værtjenesten, stedssøket og kalenderadressene du selv legger inn, og henter navnedagslista første gang. I nettappen hentes kalendere som ikke tillater det fra nettleseren via en videresender på skiftplan.runeball.no, som verken lagrer eller logger noe. Se [personvernerklæringen](https://skiftplan.runeball.no/personvern/).

## Utvikling

```sh
npm install
npm start          # kjør
npm test           # tester for rotasjon, helligdager, iCal, tema og varsler
npm run dist:linux # AppImage, deb, rpm, pacman og tar.gz for x64 og arm64
npm run dist:win   # Windows-installasjon og portabel .exe (krever wine på Linux)
```

deb-, rpm- og pacman-pakkene bygges med `fpm`, som trenger `libcrypt.so.1` og `rpmbuild`. Uten dem kan de bygges i en container:

```sh
docker run --rm -v "$PWD":/work -w /work fedora:43 bash -c \
  'dnf -y install nodejs rpm-build libxcrypt-compat binutils zstd bsdtar xz && npx electron-builder --linux deb rpm pacman --x64 --arm64'
```

Telefonappen ligger i `mobile/` og bruker samme kode, pakket med [Capacitor](https://capacitorjs.com/):

```sh
cd mobile && npm install
npm run android   # APK i mobile/android/app/build/outputs/apk/debug/ (krever JDK 21 og Android SDK)
npm run ios       # åpner Xcode (krever Mac)
```

Nettappen (PWA) bygges med `node mobile/build-www.mjs --web <mappe>`. Kalender-videresenderen for nettappen ligger i `tools/web/`.

Pakker til butikkene:

| Butikk | Hvordan |
|---|---|
| Google Play | Signert `.aab`, se `store/play/README.md` |
| Microsoft Store | GitHub Actions-jobben **Microsoft Store-pakke** bygger MSIX på Windows, se `store/msstore/README.md` |
| Flathub | Flatpak-oppskrift i `packaging/flatpak/` (bygges fra kildekoden uten nett) |
| F-Droid | Utkast i `packaging/fdroid/` og butikktekst i `fastlane/` |
| iPhone (sidelasting) | GitHub Actions-jobben **iPhone-app (usignert IPA)** bygger på macOS |

Ikoner lages med `python3 tools/icons/make-icons.py`. Bidrag er velkomne, se [CONTRIBUTING.md](CONTRIBUTING.md).

## Lisens og kilder

[MIT](LICENSE). Skrevet fra bunnen av; ingen kode eller grafikk er hentet fra det gamle Skiftplan 4 (Arnt Ove Gravvold, 2008), bare ideen.

- Værdata: [Meteorologisk institutt](https://api.met.no/) (CC BY 4.0)
- Stedssøk: [OpenStreetMap Nominatim](https://nominatim.org/)
- Navnedager: hentes fra [webapi.no](https://webapi.no/) når appen tas i bruk
- Skrift: [Barlow](https://github.com/jpt/barlow) (SIL Open Font License)
