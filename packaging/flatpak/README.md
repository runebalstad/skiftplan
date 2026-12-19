# Skiftplan på Flathub

Filene her er Flatpak-oppskriften (`no.runeball.skiftplan.yml`), AppStream-metadata og skrivebordsfil.
Flathub bygger fra kildekoden uten nett, så alle npm-pakker og Electron lastes ned på forhånd
via `generated-sources.json`.

## Før innsending
1. Lag `generated-sources.json` fra `package-lock.json` med
   [flatpak-node-generator](https://github.com/flatpak/flatpak-builder-tools/tree/master/node).
2. Bygg og test lokalt (se toppen av `.yml`-filen) og kjør linteren:
   `flatpak run --command=flatpak-builder-lint org.flatpak.Builder manifest packaging/flatpak/no.runeball.skiftplan.yml`
3. Domenebekreftelse: Flathub bruker domenet i app-ID-en (`runeball.no`). Hent koden under
   **Verification** på flathub.org og legg den i `https://runeball.no/.well-known/org.flathub.VerifiedApps.txt`.

## Innsending
Fork `flathub/flathub` (fjern haken for «bare master»), lag en gren fra `new-pr`, legg inn
`.yml`, `generated-sources.json` og eventuelle patcher, og åpne en PR mot `new-pr` med tittelen
«Add no.runeball.skiftplan». Skriv en begrunnelse for hver tillatelse (se kommentarene i `.yml`).

## I Flatpak-versjonen
- «Start ved innlogging» går via Flatpaks Background-portal.
- «Bruk som bakgrunn» er skjult; bildet kan fortsatt lagres.
- Omarchy-tema leses bare fra `~/.config/omarchy/themes` og `~/.local/state/omarchy`.
