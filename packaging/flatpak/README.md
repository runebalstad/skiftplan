# Skiftplan som Flatpak

Filene her er Flatpak-oppskriften (`no.runeball.skiftplan.yml`), AppStream-metadata og skrivebordsfil.
Flatpaken bygges fra kildekoden uten nett, så alle npm-pakker og Electron lastes ned på forhånd
via `generated-sources.json`. Den ferdige `.flatpak`-fila legges ved hver release.

## Bygg
1. Lag `generated-sources.json` fra `package-lock.json` med
   [flatpak-node-generator](https://github.com/flatpak/flatpak-builder-tools/tree/master/node).
2. Bygg og test lokalt (se toppen av `.yml`-filen) og kjør linteren:
   `flatpak run --command=flatpak-builder-lint org.flatpak.Builder manifest packaging/flatpak/no.runeball.skiftplan.yml`
3. Lag fila til releasen:
   `flatpak build-bundle --runtime-repo=https://flathub.org/repo/flathub.flatpakrepo repo skiftplan-<versjon>.flatpak no.runeball.skiftplan`

## I Flatpak-versjonen
- «Start ved innlogging» går via Flatpaks Background-portal.
- «Bruk som bakgrunn» er skjult; bildet kan fortsatt lagres.
- Omarchy-tema leses bare fra `~/.config/omarchy/themes` og `~/.local/state/omarchy`.
