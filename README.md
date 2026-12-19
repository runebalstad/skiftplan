# Skiftplan

Skiftkalender for Linux og Windows. Viser hvilket skift laget ditt går, måned for måned eller hele året, med røde dager, merkedager, navnedager, venner, nedtellinger, merknader og værvarsel.

Skrevet fra bunnen av. Ingen kode eller grafikk er hentet fra det gamle Skiftplan 4 (Arnt Ove Gravvold, 2008), bare ideen.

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

### Portabel bruk

`--portable` (eller Windows-filen `Skiftplan-*-portable.exe`) lagrer alt i mappen `Skiftplan-data` ved siden av programmet. Ellers ligger dataene i

- Linux: `~/.config/Skiftplan/`
- Windows: `%APPDATA%\Skiftplan\`

## Utvikling

```sh
npm install
npm start          # kjør
npm test           # tester for rotasjon, helligdager og datalagring
npm run dist:linux # dist/Skiftplan-*.AppImage
npm run dist:win   # dist/Skiftplan-*-oppsett.exe og -portable.exe (krever wine på Linux)
```

## Kilder

- Værdata: [Meteorologisk institutt](https://api.met.no/) (CC BY 4.0)
- Stedssøk: [OpenStreetMap Nominatim](https://nominatim.org/)
- Navnedager: [webapi.no](https://webapi.no/)
- Skrift: [Barlow](https://github.com/jpt/barlow) (SIL Open Font License)
