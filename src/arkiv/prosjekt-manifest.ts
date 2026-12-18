// Manifestet som følger med hver prosjekt-zip: versjoner,
// tidspunkt og en fil-liste med hash, slik at importøren kan verifisere at
// mediefilene ikke er skadet eller endret underveis (samme hash-prinsipp
// som ved import av mediefiler).
import { SKJEMAVERSJON } from '../data/schema'

export const APP_VERSJON = '0.0.0'
export const ARKIVFORMAT_VERSJON = 1

export interface ManifestFil {
  sti: string
  hash: string
}

export interface ProsjektManifest {
  arkivformatVersjon: number
  skjemaversjon: number
  appVersjon: string
  eksportertDato: string
  prosjektId: string
  prosjektNavn: string
  medMediefiler: boolean
  filer: ManifestFil[]
}

export function byggManifest(opts: {
  prosjektId: string
  prosjektNavn: string
  medMediefiler: boolean
  filer: ManifestFil[]
}): ProsjektManifest {
  return {
    arkivformatVersjon: ARKIVFORMAT_VERSJON,
    skjemaversjon: SKJEMAVERSJON,
    appVersjon: APP_VERSJON,
    eksportertDato: new Date().toISOString(),
    prosjektId: opts.prosjektId,
    prosjektNavn: opts.prosjektNavn,
    medMediefiler: opts.medMediefiler,
    filer: opts.filer,
  }
}

export async function beregnHash(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data as unknown as BufferSource)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function genererLesmeg(manifest: ProsjektManifest): string {
  return `Frilegg – prosjektarkiv
=======================

Dette er en fullstendig eksport av prosjektet «${manifest.prosjektNavn}»,
eksportert ${new Date(manifest.eksportertDato).toLocaleString('nb-NO')}.

Denne zip-filen er den eneste kopien av prosjektet utenfor nettleseren med
mindre prosjektet også er koblet til en mappe på disk. Ta vare på den.

Innhold:
- manifest.json       versjoner og filliste med hash, for å verifisere at
                       ingenting er skadet eller endret
- data/                all data som JSON (sesjoner, deltakere, koder,
                       temaer, sitater, memoer, kommentarer, funn,
                       rapportkapitler, KI-forslag og endringshistorikk)
- media/originaler/    ${manifest.medMediefiler ? 'original video/lyd som ble importert' : '(ikke med i denne eksporten — "lett versjon" uten mediefiler)'}
- transkripsjoner/     lesbare kopier av hver transkripsjon i vtt, srt og docx
- kodebok.xlsx         kodebok og temastruktur i lesbart regnearkformat

Slik importerer du filen igjen:
1. Åpne Frilegg i nettleseren.
2. Velg «Importer prosjekt» i prosjektoversikten.
3. Velg denne zip-filen.
4. Velg om du vil erstatte et eksisterende prosjekt med samme id, eller
   importere som en ny kopi.

Skjemaversjon: ${manifest.skjemaversjon}. App-versjon: ${manifest.appVersjon}.
`
}
