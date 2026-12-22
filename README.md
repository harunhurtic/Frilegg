# Frilegg

Frilegg er et gratis, lokalt verktøy for kvalitativ dataanalyse (intervjuanalyse). Alt skjer i nettleseren på din egen maskin.

- **Transkribering:** legg inn ferdige transkripsjoner eller tekst, eller la Frilegg transkribere video og lyd lokalt (Whisper, og NB-Whisper for norsk).
- **Korrektur:** rett teksten med synkronisert video eller lyd, søk og erstatt, og sett status på hvert datasett. Deltakere kan ha gruppe og demografi.
- **Koding:** kod utsagn, bygg en kodebok, og fremhev utsagn som sitater.
- **Tematisk analyse:** bygg temaer og undertemaer på et visuelt lerret (med status, farge og ikon), og prøv ulike grupperinger i egne versjoner av analysen. Eller la Frilegg foreslå temaer: en liten flerspråklig modell grupperer koder som ligner hverandre, og en lokal språkmodell foreslår navn. Forslagene er merket «KI-Forslag» og kan være feil.
- **Funn:** samle funn med oppsummering, prioritet, kategori og tiltak, koblet til temaer og sitater, eller la Frilegg foreslå funn ut fra temaene, notatene og sitatene dine. Funn hører til en versjon av analysen.
- **Rapport:** funnene rangeres etter viktighetsgrad, og rapporten kan lastes ned som PDF, PowerPoint, nettside (HTML), Markdown, regneark (Excel) og visuelt kart (PNG/PDF), alle med forhåndsvisning. Rapporten sier fra når den inneholder KI-forslag som ikke er redigert.
- **Lagring:** prosjektene lagres i nettleseren, og i tillegg fortløpende til en mappe på maskinen i Chrome, Edge og Opera. Hele prosjektet kan eksporteres og importeres som .zip.

Navnet spiller på arkeologi: å frilegge betyr å grave forsiktig fram noe som faktisk ligger der. Frilegg skal avdekke innsikt som finnes i dataene dine, uten å legge til noe.

## Alt blir på din maskin

Frilegg er en statisk nettapp uten egen backend, database eller API. Serveren leverer kun selve applikasjonskoden. Prosjektet ditt (opptak, transkripsjoner, koder, temaer, sitater, funn) lagres lokalt i nettleseren din via [Origin Private File System (OPFS)](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system) og en SQLite-database som kjører som WebAssembly, ikke på en server noe sted.

Den eneste trafikken ut av nettleseren etter at siden er lastet, er engangsnedlastingen av modellene fra Hugging Face, hvis du bruker lokal transkribering, «Foreslå temaer» eller «Foreslå funn». Navn på temaer og utkast til funn skrives av en liten språkmodell (Gemma 3 1B, under [Gemma Terms of Use](https://gemma.ai/resources/terms)) som kjører på GPU-en i nettleseren din (WebGPU), og de er forslag som kan være feil. Teksten du gir modellene blir ikke sendt noe sted.

### Slik verifiserer du det selv

- Åpne nettleserens utviklerverktøy → fanen Nettverk, mens du importerer og analyserer et intervju. Du skal ikke se noen forespørsler mot dette nettstedets egen server utover selve sideinnlastingen.
- Koble fra nettverket etter første innlasting (flymodus) og fortsett å bruke appen. Alt unntatt nedlasting av modeller virker uten nett.
- Les koden: det finnes ingen server-del i dette repoet, kun statiske filer som bygges av Vite og publiseres til GitHub Pages.

## Komme i gang

```bash
npm install
npm run dev
```

Appen åpnes på `http://localhost:5173/`.

```bash
npm run build      # produksjonsbygg til dist/
npm run typecheck  # TypeScript uten utdata
npm run lint       # oxlint
```

## Teknologi

| Lag | Teknologi |
| --- | --- |
| Grensesnitt | [React](https://react.dev) + TypeScript, [Designsystemet](https://designsystemet.no) (Digdir) og [Aksel-ikoner](https://aksel.nav.no) (Nav), hash-ruting |
| Bygg | [Vite](https://vite.dev) |
| Data | SQLite ([sqlite-wasm](https://sqlite.org/wasm)) på OPFS, i en egen Web Worker |
| Transkribering | [Transformers.js](https://huggingface.co/docs/transformers.js) med ONNX Runtime Web: Whisper og NB-Whisper, kjørt lokalt |
| Forslag til temaer | Embeddings med paraphrase-multilingual-MiniLM-L12-v2 (WebAssembly, ca. 135 MB) grupperer kodene deterministisk (samme koder gir samme grupper), og Gemma 3 1B (WebGPU) skriver navnet på hvert tema. Modellene lastes ned til nettleseren og kjører lokalt |
| Forslag til funn | Gemma 3 1B (WebGPU, ca. 835 MB, lastes ned én gang) ser først på temaene (koder, utdrag og notater) og planlegger hvilke funn de gir og hvilke temaer hvert funn bygger på, og skriver så hvert funn (tittel, oppsummering og tiltak) ut fra temaene, notatene og sitatene. Funn som finnes fra før røres ikke, og forslagene merkes «KI-Forslag» til de er redigert |
| Eksport | [jsPDF](https://github.com/parallax/jsPDF) (PDF), [PptxGenJS](https://gitbrent.github.io/PptxGenJS/) (PowerPoint), [fflate](https://github.com/101arrowz/fflate) (zip og regneark); HTML og Markdown bygges i koden |
| PWA | Service worker ([vite-plugin-pwa](https://vite-pwa-org.netlify.app/) og Workbox) med oppdateringsvarsel, installerbar, fungerer frakoblet |
| Språk | Norsk bokmål |

Navn på temaer og forslag til funn krever en nettleser med WebGPU (for eksempel nyere Chrome og Edge); resten av appen virker uten.


## Lisens

MIT, se [`LICENSE`](./LICENSE). Lisensene til bibliotekene og modellene Frilegg bruker, vises i appen under Info › Lisenser.
