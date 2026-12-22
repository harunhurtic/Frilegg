# Frilegg

Frilegg er et gratis, lokalt verktøy for kvalitativ dataanalyse (intervjuanalyse). Alt skjer i nettleseren på din egen maskin.

- **Transkribering:** legg inn ferdige transkripsjoner eller tekst, eller la Frilegg transkribere video og lyd lokalt (Whisper, og NB-Whisper for norsk).
- **Korrektur:** rett teksten med synkronisert video eller lyd, søk og erstatt, og sett status på hvert datasett.
- **Koding:** kod utsagn, og bygg en kodebok.
- **Tematisk analyse:** bygg temaer og undertemaer på et visuelt lerret, eller la Frilegg foreslå temaer: en liten språkmodell som kjører lokalt grupperer koder som ligner hverandre i en ny versjon av analysen (ingen chat, og ingen ny tekst lages).
- **Funn og rapport:** samle funn, og eksporter rapport, PDF og presentasjon.
- **Lagring:** prosjektene lagres i nettleseren, og i tillegg fortløpende til en mappe på maskinen i Chrome, Edge og Opera. Hele prosjektet kan eksporteres og importeres som .zip.

Navnet spiller på arkeologi: å frilegge betyr å grave forsiktig fram noe som faktisk ligger der. Frilegg skal avdekke innsikt som finnes i dataene dine, uten å legge til noe.

## Alt blir på din maskin

Frilegg er en statisk nettapp uten egen backend, database eller API. Serveren leverer kun selve applikasjonskoden. Prosjektet ditt (opptak, transkripsjoner, koder, temaer, sitater, funn) lagres lokalt i nettleseren din via [Origin Private File System (OPFS)](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system) og en SQLite-database som kjører som WebAssembly, ikke på en server noe sted.

Den eneste trafikken ut av nettleseren etter at siden er lastet, er engangsnedlastingen av modellene fra Hugging Face, hvis du bruker lokal transkribering, «Foreslå temaer» eller «Foreslå funn». Navn på temaer og utkast til funn skrives av en liten språkmodell (Gemma 3 1B) som kjører på GPU-en i nettleseren din (WebGPU), og de er forslag som kan være feil.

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
| Grensesnitt | React + TypeScript, [Designsystemet](https://designsystemet.no), hash-ruting |
| Data | SQLite (WebAssembly) på OPFS, i en egen Web Worker |
| Transkribering | [Transformers.js](https://huggingface.co/docs/transformers.js) (Whisper og NB-Whisper), kjørt lokalt |
| PWA | Service worker med oppdateringsvarsel, installerbar, fungerer frakoblet |
| Språk | Norsk bokmål |


## Lisens

MIT, se [`LICENSE`](./LICENSE). Lisensene til bibliotekene og modellene Frilegg bruker, vises i appen under Info › Lisenser.
