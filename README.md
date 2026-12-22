# Planritaren

Ett webbaserat ritprogram för att rita planritningar (blueprints) och prova olika inrednings- och designlösningar för hem. Allt körs i webbläsaren – inga konton, ingen server.

## Funktioner

- **Väggar** – rita väggkedjor med valfri tjocklek. Väggar som möts hålls ihop när du flyttar dem.
- **Rum** – rektangulära eller fria rum med namn, golvfärg och automatisk area (m²).
- **Dörrar och fönster** – dörr, pardörr, skjutdörr, fönster och öppning. Placeras i väggar och kan dras längs väggen, vändas och breddas.
- **Möbler och inredning** – 30 symboler för sovrum, vardagsrum, kök, badrum m.m. Flytta, rotera (handtag eller Q/E), ändra storlek, färg och etikett.
- **Mått** – väggmått visas automatiskt, och du kan lägga till egna måttlinjer. Allt i meter med decimalkomma.
- **Designlösningar** – flera planer sparas lokalt. "Skapa variant" kopierar planen så att du kan prova en annan möblering eller planlösning utan att ändra originalet.
- **Spara, öppna, exportera** – sparas automatiskt i webbläsaren. Exportera som PNG, SVG (skala 1:100 i mm) eller planfil (.json), och skriv ut.
- **Ritning från bild** – ladda upp en bild på en planritning (t.ex. mäklarens ritning, en skärmbild eller en skanning). Väggar, dörrar, fönster och rum letas fram automatiskt och blir en ritning du kan ändra i. Ange husets bredd eller mät en känd sträcka på bilden för rätt skala. Bilden kan ligga kvar under ritningen (eller användas bara som bakgrund att rita av). Fungerar bäst med fyllda, mörka väggar som går rakt; snedställda väggar och rumsnamn får du lägga till själv. Allt sker i webbläsaren – bilden skickas ingenstans.
- **Visa i 3D** – se planen med väggar, dörrar, fönster, golv och möbler i 3D. Välj takhöjd och spara en bild.
- Rutnät med fäst-funktion, zoom/panorering, ångra/gör om och en sammanställning av alla rumsareor.

## Byggplaneraren

En andra sida (`byggprojekt.html`) för att planera renoveringar och byggen:

- **Moment** grupperade i faser (rivning, el, VVS, tätskikt, ytskikt …) med vem som gör jobbet, yrke, timmar, personer och arbetskostnad.
- **Mallar** – måla om rum, nytt golv, renovera badrum, byta kök, bygga innervägg. Mängder räknas ut från rummets mått.
- **Material** med mängd, enhet, spill, pris, kategori, butik och vem som köper. Export för Excel (CSV).
- **Rum & ytor** – skriv in eller hämta rum från Planritaren (från samma webbläsare eller från en sparad planfil).
- **Tidsplan** på vardagar utifrån startdatum, **översikt** med total kostnad och ROT-avdrag.
- **Offertförfrågningar** per yrke, **inköpslistor** per butik/kategori och **checklistor** – kopiera, ladda ner eller skriv ut.

Allt sparas i webbläsaren; projekt kan sparas och öppnas som fil (`.bygg.json`).

## Tomtplaneraren (3D)

En tredje sida (`tomt.html`) där du ritar tomten och det som ska byggas i 3D:

- **Tomtgräns** – klicka ut hörnen eller skriv in måtten. Längder och tomtarea visas direkt.
- **Byggnader** – bostadshus, garage, carport, attefallshus, friggebod och förråd med våningar, takform (sadeltak, valmat, pulpet, platt), taklutning, grund och färger. Fönster och dörrar läggs ut automatiskt.
- **Mark och trädgård** – altan, uteplats, pool, uppfart, rabatt, gräsmatta, gång, staket, häck, mur, träd och buskar.
- **Sol och skugga** – välj årstid och klockslag.
- **Regelkoll** – avstånd till tomtgränsen (4,5 m), friggebod (15 m², 3 m) och attefallshus (30 m², 4 m). Bara vägledning – detaljplanen kan säga annat.
- **Planritning** – ett hus blir en plan i Planritaren med ytterväggar, fönster och dörr. Det du ritar där (rum, väggar, möbler) syns sedan i 3D.
- **Inköpsplan** – skapar ett projekt i Byggplaneraren med moment, material, mängder och riktpriser för grund, stomme, fasad, tak, fönster, el, VVS, altan, plattor, staket m.m.
- **Ritningsblad** – situationsplan med mått och avstånd samt fasader från fyra håll, som en A3-bild.

Tomter sparas i webbläsaren och kan sparas/öppnas som fil (`.tomt.json`).

## Bildbiblioteket (bilder och AI)

En fjärde sida (`bilder.html`) för bilder på huset, rummen och tomten:

- **Bibliotek** – lägg till bilder (knapp, dra in eller klistra in), sortera i album, sök, byt namn och ladda ner. Bilderna sparas i webbläsaren (IndexedDB).
- **Skissa på en bild** – penna, pil, ruta, ring och text i valfri färg, samt **Ändra här** som målar ut området som ska ändras. Ångra/gör om, flytta och ändra storlek.
- **Kombinera bilder** – markera flera bilder och lägg dem i samma skiss, eller lägg in en bild ovanpå en annan.
- **Be AI ändra bilden** – skriv vad du vill ha (t.ex. "bygg en veranda här"). Bilden, skissen och eventuella referensbilder skickas till Google Gemini eller OpenAI med din egen nyckel (läggs in under *AI-inställningar* och sparas bara i webbläsaren). Förslagen sparas i biblioteket och kan jämföras före/efter.
- **Utan nyckel** – *Gör det själv i ChatGPT eller Gemini* sparar bilderna och kopierar en färdig text att klistra in där; resultatet läggs sedan in som förslag.
- **Från de andra verktygen** – *Till bilder* i Planritarens 3D-vy och i Tomtplaneraren lägger vyn i biblioteket.

Koden finns i `src/bilder/` (`model.ts` skissens innehåll, `editor.ts` ritytan, `ai.ts` AI-anropen, `db.ts` lagringen).
## Hemprojekt

En fjärde sida (`hem.html`) som håller ihop allt – navet för dina hemprojekt:

- **Nytt hemprojekt** – välj vad du vill göra (badrum, kök, måla, golv, planlösning, inreda, altan, attefallshus, tillbyggnad, trädgård eller eget) och svara på några frågor: mål, var, mått, vem som gör jobbet, budget, när det ska vara klart och önskemål.
- **Steg för steg** – en plan i faser (idé, mät och rita, kalkyl, lov och offerter, inköp, genomförande, klart). Varje steg har en knapp som öppnar rätt verktyg med rätt innehåll: ritningen i Planritaren (nuläge, förslag, 3D), tomten i Tomtplaneraren eller kalkylen, offerterna, tidsplanen och inköpslistorna i Byggplaneraren. Det som skapas kopplas till projektet automatiskt.
- **Idéer och önskemål** – "måste" och "vore bra", bilder (dra in, klistra in eller välj), anteckningar och länkar.
- **Budget** – budget mot kalkylerna från Byggplaneraren och egna poster, med vad som är betalt och vad som är kvar.
- **Ritningar och kalkyler** – allt som hör till projektet, med Öppna, 3D och Koppla en befintlig.
- **Fråga Claude** – råd om projektet och förslag på steg (bara när sidan körs som Claude-artefakt).
- Bra att veta om lov, anmälan och behörigheter för varje typ av projekt.

De andra verktygen kan öppnas med en viss ritning, tomt eller kalkyl via adressen: `index.html?plan=…&visa=3d`, `tomt.html?tomt=…`, `byggprojekt.html?projekt=…&vy=quotes`. Allt sparas i webbläsaren och kan sparas/öppnas som fil (`.hem.json`, med kopplade ritningar, tomter och kalkyler).

## 3D-studion

En egen sida (`studio.html`) för att bygga i 3D och göra animerad film:

- **Objekt** – 16 grundformer, *Rita en form* (puffig, utskuren eller svarvad), 3D-penna och *Forma som lera* (dra ut, tryck in, släta till, måla). Gruppera former till egna objekt.
- **Figurer** – människor, robot, monster, rymdvarelse, trollkarl och djur med utseende, färdiga rörelser och leder som går att ställa in för hand. Saker kan sättas fast i handen.
- **Miljöer** – 11 platser, tid på dygnet, väder och dimma. Rita kullar, sjöar, vägar och murar och strö ut träd och blommor.
- **Rörelse** – tidslinje med inspelning av lägen, ritade vägar att gå, färdiga rörelser (snurra, studsa …) och kamerarörelser.
- **Effekter** – eld, rök, explosion, fyrverkeri, trolldamm, konfetti m.m.
- **Spara** – film (MP4 eller WebM beroende på webbläsare), bild, 3D-modell (`.glb`) och egen fil (`.3d.json`). Sparas automatiskt i webbläsaren.

Koden finns i `src/studio/`: `anim.ts` (allt räknas ut ur tiden), `view.ts` (3D-ytan), `figure.ts` (figurer och rörelser), `fx.ts`, `environ.ts`, `props.ts`, `shapes.ts`, `timeline.ts`, `panel.ts`, `library.ts`, `export.ts`. Exempel öppnas med `?exempel=eld`, `disco` eller `rymd`.

## Exempel

- **Högbovägen 333, Sandviken** – fritidshus vid Lillsjön ritat efter mäklarens planritning i försäljningsannonsen (2023): bottenvåning med uterum och övervåning i Planritaren, samt tomten med huvudbyggnad, gäststuga, gästhus, garage/bod och brygga i Tomtplaneraren. Måtten och placeringen på tomten är uppskattade. Öppna via *Öppna ett exempel…* / *Exempel…*, eller med `?exempel=hogbovagen333` i adressen. Koden finns i `src/exempel/hogbovagen333.ts`.

## Kom igång

```bash
npm install
npm run dev      # startar på http://localhost:5173
npm test         # enhetstester
npm run build    # statisk build i dist/ (kan läggas på valfri webbhost)
npm run build:artefakt  # varje verktyg som en enda fristående HTML-fil i artefakt/
```

## Kortkommandon

| Tangent | Funktion |
| --- | --- |
| V / H | Markera / panorera |
| W / R / P | Vägg / rum / fritt rum |
| D / F | Dörr / fönster |
| M / T | Måttlinje / text |
| Q / E | Rotera markerad möbel 15° (med Shift 90°) |
| Piltangenter | Flytta markerat 1 cm (med Shift 10 cm) |
| Ctrl+D | Duplicera |
| Delete | Ta bort |
| Ctrl+Z / Ctrl+Shift+Z | Ångra / gör om |
| Mellanslag + dra | Panorera |
| Enter / Esc / dubbelklick | Avsluta vägg eller rum |

## Struktur

- `src/projekt/` – Byggplaneraren (beräkningar i `calc.ts`, mallar i `templates.ts`, gränssnitt i `ui.ts`)
- `src/common.ts` – nedladdning och länkar som delas av båda verktygen

- `src/editor.ts` – ritytan: verktyg, snäppning, träfftest, dra och släpp
- `src/render.ts` – ritar planen som SVG (används både på skärmen och vid export)
- `src/furniture.ts` – möbelbiblioteket
- `src/store.ts` – planer, ångra-historik och lagring i webbläsaren
- `src/ui.ts` – paneler: verktyg, bibliotek, egenskaper, planer, sammanställning
- `src/export.ts` – PNG/SVG/JSON-export

Alla mått lagras internt i millimeter.
