// Eksporterer et helt prosjekt som én zip-fil — data,
// mediefiler, lesbare transkripsjonskopier og kodebok — strømmende via
// zip-strom.ts slik at store mediefiler ikke må holdes i minnet i sin
// helhet.
import { hentProsjekt } from '../data/prosjekt-repo'
import { hentSesjoner, hentYtringerForSesjon, hentMedieForSesjon } from '../data/sesjon-repo'
import { hentKoder } from '../data/kode-repo'
import { hentTemaer } from '../data/tema-repo'
import { lastMedieBlob } from '../import/medielagring'
import { PROSJEKT_TABELLER, hentTabellRader, type RaRad } from './prosjekt-tabeller'
import { byggManifest, genererLesmeg, type ManifestFil } from './prosjekt-manifest'
import { genererVtt, genererSrt, genererTranskripsjonDocx } from './transkripsjon-eksport'
import { genererKodebokXlsx } from './kodebok-xlsx'
import { ProsjektZipSkriver, nyBlobMaal } from './zip-strom'

export interface ProsjektEksportOpts {
  medMediefiler: boolean
  onFremdrift?: (status: string) => void
}

function trygtFilnavn(navn: string): string {
  return navn.replace(/[^\p{L}\p{N}_-]+/gu, '-')
}

/**
 * Eksporterer hele prosjektet som zip og returnerer den som én Blob, som
 * kalleren så laster ned (lastNedFil). zip-strom.ts sin strømmende skriver
 * brukes uansett internt — store mediefiler holdes ikke i minnet samtidig
 * selv om selve zip-resultatet til slutt samles i én Blob her. Et eget,
 * direkte-til-disk-alternativ via File System Access API (showSaveFilePicker)
 * er bevisst ikke koblet inn ennå.
 */
export async function eksporterProsjektZip(prosjektId: string, opts: ProsjektEksportOpts): Promise<Blob> {
  const prosjekt = await hentProsjekt(prosjektId)
  if (!prosjekt) throw new Error(`Fant ikke prosjekt ${prosjektId}`)

  opts.onFremdrift?.('Henter data …')
  const tabellData: Record<string, RaRad[]> = {}
  for (const def of PROSJEKT_TABELLER) {
    tabellData[def.tabell] = await hentTabellRader(def, prosjektId)
  }

  const medieFiler = (tabellData.medie as unknown as { filsti: string; hash: string }[]) ?? []
  const filer: ManifestFil[] = opts.medMediefiler ? medieFiler.map((m) => ({ sti: m.filsti, hash: m.hash })) : []

  const manifest = byggManifest({
    prosjektId,
    prosjektNavn: prosjekt.navn,
    medMediefiler: opts.medMediefiler,
    filer,
  })

  const { maal, hentBlob } = nyBlobMaal()
  const skriver = new ProsjektZipSkriver(maal)

  skriver.leggTilTekst('manifest.json', JSON.stringify(manifest, null, 2))
  skriver.leggTilTekst('LESMEG.txt', genererLesmeg(manifest))
  for (const def of PROSJEKT_TABELLER) {
    skriver.leggTilTekst(`data/${def.tabell}.json`, JSON.stringify(tabellData[def.tabell] ?? []))
  }

  opts.onFremdrift?.('Bygger kodebok og transkripsjoner …')
  const koder = await hentKoder(prosjektId)
  const temaer = await hentTemaer(prosjektId)
  skriver.leggTilBinaer('kodebok.xlsx', new Uint8Array(await genererKodebokXlsx(koder, temaer).arrayBuffer()))

  const sesjoner = await hentSesjoner(prosjektId)
  for (const sesjon of sesjoner) {
    const ytringer = await hentYtringerForSesjon(sesjon.id)
    if (ytringer.length === 0) continue
    const basenavn = `transkripsjoner/${trygtFilnavn(sesjon.dato || sesjon.id)}`
    skriver.leggTilTekst(`${basenavn}.vtt`, genererVtt(ytringer))
    skriver.leggTilTekst(`${basenavn}.srt`, genererSrt(ytringer))
    skriver.leggTilBinaer(`${basenavn}.docx`, new Uint8Array(await genererTranskripsjonDocx(sesjon.dato || sesjon.id, ytringer).arrayBuffer()))
  }

  if (opts.medMediefiler) {
    for (const sesjon of sesjoner) {
      const medie = await hentMedieForSesjon(sesjon.id)
      if (!medie) continue
      opts.onFremdrift?.(`Kopierer mediefil for sesjon ${sesjon.dato || sesjon.id} …`)
      const blob = await lastMedieBlob(medie.filsti)
      await skriver.leggTilBlobStrom(medie.filsti, blob)
    }
  }

  opts.onFremdrift?.('Fullfører zip …')
  await skriver.avslutt()
  opts.onFremdrift?.('Ferdig')
  return hentBlob()
}
