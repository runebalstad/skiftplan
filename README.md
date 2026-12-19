# Skiftplan

Skiftkalender for Linux og Windows. Viser hvilket skift laget ditt går, måned for måned eller hele året, med røde dager, merkedager, navnedager, venner, nedtellinger, merknader og værvarsel.

Skrevet fra bunnen av. Ingen kode eller grafikk er hentet fra det gamle Skiftplan 4 (Arnt Ove Gravvold, 2008), bare ideen.

## Installere

Alle pakker finnes for `x86_64` (vanlige PC-er) og `arm64` (Raspberry Pi 4/5, ARM-bærbare). Filene ligger i `dist/` etter `npm run dist:linux`.

| System | Fil | Kommando |
|---|---|---|
| Ubuntu, Debian, Mint, Pop!_OS, Zorin, elementary | `skiftplan_1.0.0_amd64.deb` | `sudo apt install ./skiftplan_1.0.0_amd64.deb` |
| Fedora, RHEL, Rocky, Alma | `skiftplan-1.0.0.x86_64.rpm` | `sudo dnf install ./skiftplan-1.0.0.x86_64.rpm` |
| openSUSE | `skiftplan-1.0.0.x86_64.rpm` | `sudo zypper install ./skiftplan-1.0.0.x86_64.rpm` |
| Arch, Manjaro, EndeavourOS, Omarchy | `skiftplan-1.0.0-x86_64.pkg.tar.zst` | `sudo pacman -U skiftplan-1.0.0-x86_64.pkg.tar.zst` |
| Arch, bygget fra kilden | `packaging/arch/PKGBUILD` | `cd packaging/arch && makepkg -si` |
| NixOS / Nix | `flake.nix` | `nix run .` eller `nix profile install .` |
| Alle andre (Void, Gentoo, Solus, Slackware …) | `skiftplan-1.0.0-linux-x64.tar.gz` | `tar xf skiftplan-*.tar.gz && ./skiftplan-*/install.sh` |
| Hvor som helst, uten installasjon | `Skiftplan-1.0.0-x86_64.AppImage` | `chmod +x Skiftplan-*.AppImage && ./Skiftplan-*.AppImage` |

Arch-pakken fra `PKGBUILD` og Nix-pakken bruker systemets egen Electron og er derfor små. De andre har med sin egen Electron.

**NixOS:** legg flaken til i systemkonfigurasjonen:

```nix
inputs.skiftplan.url = "path:/sti/til/skiftplan";   # eller git+file:///sti/til/skiftplan
# …
environment.systemPackages = [ inputs.skiftplan.packages.${pkgs.system}.default ];
```

**AppImage** trenger FUSE 2 (`fuse2` på Arch, `libfuse2t64` på Ubuntu 24.04). Uten det: `APPIMAGE_EXTRACT_AND_RUN=1 ./Skiftplan-*.AppImage`.

**tar.gz** installerer til `~/.local` uten root. Avinstaller med `./install.sh --remove`.

## Bruk

| Tast | |
|---|---|
| PageUp / PageDown | Forrige / neste måned eller år |
| T eller Home | I dag |
| M / Å (eller Y) / V | Måned / år / vær |
| Piltaster | Flytt valgt dag |
| Ctrl+M | Skriv merknad på valgt dag |
| Ctrl+P | Skriv ut |

Rotasjonen legges inn under **Oppsett → Lag og rotasjon**: én bokstav per dag (`F`, `E`, `N` …) og `-` for fri, pluss datoen laget står på første bokstav. «Forskyv lagene jevnt» gir alle lag samme rotasjon med lik avstand.

### Kalendere

Kalender-knappen øverst til høyre abonnerer på en iCal-adresse (`https://` eller `webcal://`) eller importerer en `.ics`-fil. Det dekker Google Kalender (hemmelig adresse i iCal-format), Outlook/Microsoft 365 (publisert ICS-lenke), iCloud (offentlig webcal-lenke), Proton, Nextcloud og Fastmail. Abonnementer oppdateres hver halvtime. Gjentakende hendelser, heldagshendelser og tidssoner støttes.

### Tema

**Oppsett → Utseende** har Skiftplans egne tema og alle Omarchy-tema som er installert (`/usr/share/omarchy/themes` og `~/.config/omarchy/themes`). «Følg Omarchy» bytter tema sammen med resten av skrivebordet. Utskrifter er alltid lyse. Samme sted slås lagmerkene i kalenderen av og på.

### Portabel bruk

`--portable` (eller Windows-filen `Skiftplan-*-portable.exe`) lagrer alt i mappen `Skiftplan-data` ved siden av programmet. Ellers ligger dataene i

- Linux: `~/.config/Skiftplan/`
- Windows: `%APPDATA%\Skiftplan\`

## Utvikling

```sh
npm install
npm start          # kjør
npm test           # tester for rotasjon, helligdager og datalagring
npm run dist:linux # AppImage, deb, rpm, pacman og tar.gz for x64 og arm64
npm run dist:win   # dist/Skiftplan-*-oppsett.exe og -portable.exe (krever wine på Linux)
```

deb-, rpm- og pacman-pakkene bygges med `fpm`, som trenger `libcrypt.so.1` (`libxcrypt-compat` på Arch) og `rpmbuild` for rpm. Uten dem på maskinen kan de bygges i en container:

```sh
docker run --rm -v "$PWD":/work -w /work fedora:43 bash -c \
  'dnf -y install nodejs rpm-build libxcrypt-compat binutils zstd bsdtar xz && npx electron-builder --linux deb rpm pacman --x64 --arm64'
```

## Kilder

- Værdata: [Meteorologisk institutt](https://api.met.no/) (CC BY 4.0)
- Stedssøk: [OpenStreetMap Nominatim](https://nominatim.org/)
- Navnedager: [webapi.no](https://webapi.no/)
- Skrift: [Barlow](https://github.com/jpt/barlow) (SIL Open Font License)
