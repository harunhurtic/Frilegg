// Importerer et helt prosjekt fra en zip bygget av
// prosjekt-zip-eksport.ts. Leser strømmende (zip-strom.ts) slik at store
// mediefiler skrives rett til OPFS uten å holdes i minnet i sin helhet.
//
// To moduser:
// - «erstatt»: bruker nøyaktig samme id-er som i arkivet. Eksisterende data
//   for samme prosjekt-id slettes først, slik at resultatet blir identisk
//   med arkivet (en reell gjenoppretting, ikke en sammenslåing).
// - «kopi»: alle id-er i hele prosjektet genereres på nytt (ett delt
//   oversettelseskart brukt konsekvent for alle tabeller og mediefilstier),
//   slik at importen aldri kolliderer med et prosjekt som allerede finnes.
import { strFromU8 } from 'fflate'
import { lesZipStrom, type ZipLestFil } from './zip-strom'
import { PROSJEKT_TABELLER, settInnTabellRader, type RaRad } from './prosjekt-tabeller'
import { beregnHash, type ProsjektManifest } from './prosjekt-manifest'
import { opprettSkrivbarForFilsti, lastMedieBlob } from '../import/medielagring'
import { hentDb } from '../data/db-client'

/** Primærnøkkel + fremmednøkler per tabell som skal remappes konsekvent ved «kopi»-import. */
const FK_KOLONNER: Record<string, string[]> = {
  prosjekt: [],
  deltaker: ['prosjekt_id'],
  sesjon: ['prosjekt_id'],
  sesjon_deltaker: ['sesjon_id', 'deltaker_id'],
  medie: ['sesjon_id'],
  transkripsjon: ['sesjon_id', 'medie_id'],
  ytring: ['transkripsjon_id'],
  segment: ['transkripsjon_id', 'ytring_id_start', 'ytring_id_slutt'],
  analyse: ['prosjekt_id'],
  analyse_kode: ['analyse_id', 'kode_id', 'tema_id'],
  tema: ['prosjekt_id', 'overordnet_tema_id', 'analyse_id'],
  kode: ['prosjekt_id', 'tema_id'],
  segment_kode: ['segment_id', 'kode_id'],
  sitat: ['segment_id', 'deltaker_id'],
  sitat_tema: ['sitat_id', 'tema_id'],
  memo: ['prosjekt_id', 'objekt_id', 'analyse_id'],
  kommentar: ['objekt_id', 'forelder_id'],
  funn: ['prosjekt_id', 'analyse_id'],
  funn_tema: ['funn_id', 'tema_id'],
  funn_sitat: ['funn_id', 'sitat_id'],
  rapportkapittel: ['prosjekt_id'],
  rapportkapittel_funn: ['kapittel_id', 'funn_id'],
  ki_forslag: ['prosjekt_id', 'objekt_id'],
  ki_logg: ['prosjekt_id'],
  endringslogg: ['prosjekt_id'],
}

export type ImportModus = 'erstatt' | 'kopi'

export interface ImportResultat {
  prosjektId: string
  prosjektNavn: string
  /** Original filsti (fra manifestet) for mediefiler der hashen ikke stemte etter gjenoppretting. */
  hashAvvik: string[]
}

export async function lesProsjektManifestFraZip(fil: Blob): Promise<ProsjektManifest> {
  let manifest: ProsjektManifest | null = null
  await lesZipStrom(fil, async (lestFil) => {
    if (lestFil.sti === 'manifest.json') {
      manifest = JSON.parse(strFromU8(await lestFil.data())) as ProsjektManifest
    }
  })
  if (!manifest) throw new Error('Fant ikke manifest.json i zip-filen — dette ser ikke ut som et gyldig Frilegg-prosjektarkiv.')
  return manifest
}

/**
 * Oversettelseskart som lager en ny id første gang en id blir spurt om. Mediefilene i zip-filen leses
 * (og skrives til OPFS) mens zip-en strømmes, kanskje før alle datatabellene er lest; et kart som ble
 * bygget ut fra tabellene på det tidspunktet kunne derfor være tomt, og kopien endte da med de samme
 * id-ene (og filstiene) som originalen og overskrev den.
 */
export class LatIdKart extends Map<string, string> {
  override has(nokkel: string): boolean {
    return typeof nokkel === 'string' && nokkel.length > 0
  }
  override get(nokkel: string): string | undefined {
    if (!this.has(nokkel)) return undefined
    let ny = super.get(nokkel)
    if (!ny) {
      ny = crypto.randomUUID()
      this.set(nokkel, ny)
    }
    return ny
  }
}

export function byggIdOversettelse(tabellData: Record<string, RaRad[]>): Map<string, string> {
  const kart = new Map<string, string>()
  for (const def of PROSJEKT_TABELLER) {
    for (const rad of tabellData[def.tabell] ?? []) {
      if (typeof rad.id === 'string') kart.set(rad.id, crypto.randomUUID())
    }
  }
  return kart
}

export function oversettRad(tabell: string, rad: RaRad, kart: Map<string, string>): RaRad {
  const ny: RaRad = { ...rad }
  if (typeof ny.id === 'string' && kart.has(ny.id)) ny.id = kart.get(ny.id)
  for (const kolonne of FK_KOLONNER[tabell] ?? []) {
    const verdi = ny[kolonne]
    if (typeof verdi === 'string' && kart.has(verdi)) ny[kolonne] = kart.get(verdi)
  }
  return ny
}

/** Erstatter den opprinnelige sesjon-id-en i en OPFS-filsti med den nye, ved «kopi»-import. */
export function oversettFilsti(filsti: string, kart: Map<string, string>): string {
  const deler = filsti.split('/')
  // media/originaler/<sesjonId>/<filnavn>
  if (deler.length >= 3 && deler[0] === 'media' && deler[1] === 'originaler') {
    const nySesjonId = kart.get(deler[2])
    if (nySesjonId) deler[2] = nySesjonId
  }
  return deler.join('/')
}

async function slettEksisterendeProsjektdata(prosjektId: string): Promise<void> {
  const db = hentDb()
  // Rekkefølgen har ikke betydning for SQLite her (ingen PRAGMA foreign_keys er satt),
  // men barnetabeller slettes først for ryddighetens skyld.
  for (const def of [...PROSJEKT_TABELLER].reverse()) {
    if (def.tabell === 'prosjekt') continue
    const slettSql = def.hentSql.replace(/^SELECT \* FROM (\w+)/, 'DELETE FROM $1')
    await db.exec(slettSql, new Array(def.antallProsjektIdParametre).fill(prosjektId))
  }
  await db.exec('DELETE FROM prosjekt WHERE id = ?', [prosjektId])
}

export async function importerProsjektZip(
  fil: Blob,
  modus: ImportModus,
  onFremdrift?: (status: string) => void,
): Promise<ImportResultat> {
  let manifest: ProsjektManifest | null = null
  const tabellData: Record<string, RaRad[]> = {}
  let idOversettelse: Map<string, string> | null = null
  const medieSkrivinger: Promise<void>[] = []
  const hashAvvik: string[] = []

  function sikreOversettelse(): Map<string, string> {
    if (!idOversettelse) idOversettelse = modus === 'kopi' ? new LatIdKart() : new Map()
    return idOversettelse
  }

  async function skrivMedieFil(lestFil: ZipLestFil): Promise<void> {
    const kart = sikreOversettelse()
    const malSti = modus === 'kopi' ? oversettFilsti(lestFil.sti, kart) : lestFil.sti
    onFremdrift?.(`Gjenoppretter mediefil ${malSti} …`)
    const skrivbar = await opprettSkrivbarForFilsti(malSti)
    await lestFil.strom(async (del) => {
      await skrivbar.write(del as unknown as BufferSource)
    })
    await skrivbar.close()

    // Hashkontroll: leser filen tilbake fra OPFS og sammenligner med
    // hashen i manifestet. Web Crypto har ingen strømmende digest, så dette
    // krever å holde filen i minnet én gang til, i motsetning til selve
    // skrivingen over.
    const forventetHash = manifest?.filer.find((f) => f.sti === lestFil.sti)?.hash
    if (forventetHash) {
      onFremdrift?.(`Verifiserer ${malSti} …`)
      const faktiskHash = await beregnHash(new Uint8Array(await (await lastMedieBlob(malSti)).arrayBuffer()))
      if (faktiskHash !== forventetHash) hashAvvik.push(lestFil.sti)
    }
  }

  onFremdrift?.('Leser arkiv …')
  await lesZipStrom(fil, async (lestFil) => {
    if (lestFil.sti === 'manifest.json') {
      manifest = JSON.parse(strFromU8(await lestFil.data())) as ProsjektManifest
    } else if (lestFil.sti.startsWith('data/') && lestFil.sti.endsWith('.json')) {
      const tabell = lestFil.sti.slice('data/'.length, -'.json'.length)
      tabellData[tabell] = JSON.parse(strFromU8(await lestFil.data())) as RaRad[]
    } else if (lestFil.sti.startsWith('media/originaler/')) {
      medieSkrivinger.push(skrivMedieFil(lestFil))
    }
    // LESMEG.txt, kodebok.xlsx og transkripsjoner/* er menneske-lesbare
    // kopier — appen trenger dem ikke for å gjenskape tilstanden.
  })

  if (!manifest) throw new Error('Fant ikke manifest.json i zip-filen — dette ser ikke ut som et gyldig Frilegg-prosjektarkiv.')
  await Promise.all(medieSkrivinger)

  return skrivInnProsjekt(manifest as ProsjektManifest, tabellData, modus, sikreOversettelse(), hashAvvik, onFremdrift)
}

/** Skriver prosjektets rader inn i databasen (felles for zip- og mappeimport) når mediefilene allerede er gjenopprettet. */
export async function skrivInnProsjekt(
  manifest: ProsjektManifest,
  tabellData: Record<string, RaRad[]>,
  modus: ImportModus,
  kart: Map<string, string>,
  hashAvvik: string[],
  onFremdrift?: (status: string) => void,
): Promise<ImportResultat> {
  if (modus === 'erstatt') {
    onFremdrift?.('Fjerner eksisterende data for prosjektet …')
    await slettEksisterendeProsjektdata(manifest.prosjektId)
  }

  onFremdrift?.('Skriver inn data …')
  let innsattProsjektNavn: string | null = null
  for (const def of PROSJEKT_TABELLER) {
    const rader = (tabellData[def.tabell] ?? []).map((rad) => {
      const oversatt = modus === 'kopi' ? oversettRad(def.tabell, rad, kart) : { ...rad }
      if (def.tabell === 'medie' && modus === 'kopi' && typeof oversatt.filsti === 'string') {
        oversatt.filsti = oversettFilsti(oversatt.filsti, kart)
      }
      if (def.tabell === 'prosjekt' && modus === 'kopi' && typeof oversatt.navn === 'string') {
        oversatt.navn = `${oversatt.navn} (importert kopi)`
      }
      if (def.tabell === 'prosjekt' && typeof oversatt.navn === 'string') innsattProsjektNavn = oversatt.navn
      return oversatt
    })
    await settInnTabellRader(def.tabell, rader)
  }

  const prosjektId =
    modus === 'kopi' ? (kart.get(manifest.prosjektId) ?? manifest.prosjektId) : manifest.prosjektId
  const prosjektNavn = innsattProsjektNavn ?? manifest.prosjektNavn

  onFremdrift?.('Ferdig')
  return { prosjektId, prosjektNavn, hashAvvik }
}
