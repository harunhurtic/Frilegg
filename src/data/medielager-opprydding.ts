// Opptakene ligger i nettleserens lagring (OPFS) under media/originaler/<sesjon-id>/. Sletter man data i Frilegg, skjules de bare
// (så man kan angre), og filene blir liggende; her måles hva filene tar, og de slettede kan fjernes for godt.
import { hentDb } from './db-client'

interface Katalogoppforing {
  navn: string
  handtak: FileSystemHandle
}

async function oppforinger(katalog: FileSystemDirectoryHandle): Promise<Katalogoppforing[]> {
  const ut: Katalogoppforing[] = []
  // `entries()` finnes i nettleserne, men ikke i alle typebibliotek.
  const iter = (katalog as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()
  for await (const [navn, handtak] of iter) ut.push({ navn, handtak })
  return ut
}

async function storrelse(katalog: FileSystemDirectoryHandle): Promise<number> {
  let sum = 0
  for (const o of await oppforinger(katalog)) {
    if (o.handtak.kind === 'file') sum += (await (o.handtak as FileSystemFileHandle).getFile()).size
    else sum += await storrelse(o.handtak as FileSystemDirectoryHandle)
  }
  return sum
}

async function originaler(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const rot = await navigator.storage.getDirectory()
    const media = await rot.getDirectoryHandle('media')
    return await media.getDirectoryHandle('originaler')
  } catch {
    return null
  }
}

export interface Mediebruk {
  /** Alle opplastede video- og lydfiler. */
  totalt: number
  /** Av dette: filer som hører til slettede data (eller til ingenting), og som kan fjernes for godt. */
  slettet: number
  slettedeMapper: string[]
  /** Av de slettede: det som hører til det oppgitte prosjektet (slettede data som ligger i det), og mappene det gjelder. */
  slettetIProsjekt: number
  slettedeMapperIProsjekt: string[]
}

/**
 * Hvilke mapper under media/originaler som er i bruk, og hvilket prosjekt hver av dem hører til. Mappenavnet er ikke økt-id-en, så koblingen går
 * via filstien til opptaket (media/originaler/<mappe>/<fil>). En mappe er i bruk når et opptak i den hører til en økt og et prosjekt som ikke er slettet.
 */
async function slettedeSesjoner(): Promise<{ levende: Set<string>; prosjektAv: Map<string, string> }> {
  const rader = await hentDb().select<{ filsti: string; mslettet: number; slettet: number; pslettet: number | null; prosjekt_id: string }>(
    'SELECT m.filsti AS filsti, m.slettet AS mslettet, s.slettet AS slettet, p.slettet AS pslettet, s.prosjekt_id AS prosjekt_id FROM medie m JOIN sesjon s ON s.id = m.sesjon_id LEFT JOIN prosjekt p ON p.id = s.prosjekt_id',
  )
  const levende = new Set<string>()
  const prosjektAv = new Map<string, string>()
  for (const r of rader) {
    const mappe = r.filsti.split('/')[2]
    if (!mappe) continue
    prosjektAv.set(mappe, r.prosjekt_id)
    if (!r.mslettet && !r.slettet && !r.pslettet) levende.add(mappe)
  }
  return { levende, prosjektAv }
}

export async function maalMediebruk(prosjektId?: string): Promise<Mediebruk> {
  const mappe = await originaler()
  if (!mappe) return { totalt: 0, slettet: 0, slettedeMapper: [], slettetIProsjekt: 0, slettedeMapperIProsjekt: [] }
  const { levende, prosjektAv } = await slettedeSesjoner()
  let totalt = 0
  let slettet = 0
  let slettetIProsjekt = 0
  const slettedeMapper: string[] = []
  const slettedeMapperIProsjekt: string[] = []
  for (const o of await oppforinger(mappe)) {
    const bytes = o.handtak.kind === 'directory' ? await storrelse(o.handtak as FileSystemDirectoryHandle) : (await (o.handtak as FileSystemFileHandle).getFile()).size
    totalt += bytes
    if (!levende.has(o.navn)) {
      slettet += bytes
      slettedeMapper.push(o.navn)
      if (prosjektId && prosjektAv.get(o.navn) === prosjektId) {
        slettetIProsjekt += bytes
        slettedeMapperIProsjekt.push(o.navn)
      }
    }
  }
  return { totalt, slettet, slettedeMapper, slettetIProsjekt, slettedeMapperIProsjekt }
}

/** Fjerner filene som hører til slettede data for godt, i alle prosjekter, eller bare i prosjektet som oppgis. Kan ikke angres. Gir antall byte som ble frigjort. */
export async function fjernSlettedeMedier(prosjektId?: string): Promise<number> {
  const mappe = await originaler()
  if (!mappe) return 0
  const bruk = await maalMediebruk(prosjektId)
  let frigjort = 0
  for (const navn of prosjektId ? bruk.slettedeMapperIProsjekt : bruk.slettedeMapper) {
    try {
      const h = await mappe.getDirectoryHandle(navn)
      frigjort += await storrelse(h)
      await mappe.removeEntry(navn, { recursive: true })
    } catch {
      // Finnes ikke lenger, eller er ikke en mappe: hopp over.
    }
  }
  window.dispatchEvent(new Event('frilegg:lagring-endret'))
  return frigjort
}

export interface Opptak {
  sesjonId: string
  filsti: string
  navn: string
  prosjekt: string
  prosjektId: string
  bytes: number
  type: 'video' | 'lyd'
}

/** Opptakene (video og lyd) som ligger i lagringen og hører til data som ikke er slettet, størst først. Bare selve filene kan fjernes. */
export async function listOpptak(): Promise<Opptak[]> {
  const rader = await hentDb().select<{ filsti: string; sesjon_id: string; koder: string | null; prosjekt: string | null; prosjekt_id: string; type: string | null }>(
    `SELECT m.filsti AS filsti, m.sesjon_id AS sesjon_id, p.navn AS prosjekt, p.id AS prosjekt_id, m.type AS type,
       (SELECT group_concat(d.kode, ', ') FROM sesjon_deltaker sd JOIN deltaker d ON d.id = sd.deltaker_id WHERE sd.sesjon_id = s.id) AS koder
     FROM medie m
     JOIN sesjon s ON s.id = m.sesjon_id AND s.slettet = 0
     JOIN prosjekt p ON p.id = s.prosjekt_id AND p.slettet = 0
     WHERE m.slettet = 0`,
  )
  const ut: Opptak[] = []
  for (const r of rader) {
    try {
      const deler = r.filsti.split('/')
      const filnavn = deler.pop()!
      let katalog = await navigator.storage.getDirectory()
      for (const del of deler) katalog = await katalog.getDirectoryHandle(del)
      const fil = await (await katalog.getFileHandle(filnavn)).getFile()
      ut.push({ sesjonId: r.sesjon_id, filsti: r.filsti, navn: r.koder || filnavn, prosjekt: r.prosjekt ?? '', prosjektId: r.prosjekt_id, bytes: fil.size, type: r.type === 'lyd' ? 'lyd' : 'video' })
    } catch {
      // Filen er allerede fjernet: den vises ikke.
    }
  }
  return ut.sort((a, b) => b.bytes - a.bytes)
}
