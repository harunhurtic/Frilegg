// Når nettleserens lagring er full, kan nye video- og lydfiler legges rett i prosjektmappen på maskinen (hvis prosjektet er koblet til en),
// og leses derfra når de skal spilles av. Prosjektmappen settes av useMappelagring så lenge den er tilgjengelig.

import { hentDb } from '../data/db-client'
import { eldreMappeStier, mappeStier, type MedieRad } from './medie-sti'

type Katalog = FileSystemDirectoryHandle

let mediemappe: { katalog: Katalog; navn: string; prosjektId: string } | null = null

/** Sier fra når mappen for medier er satt eller fjernet, så visninger kan oppdatere seg. */
export const MEDIEMAPPE_ENDRET = 'frilegg:mediemappe-endret'

/** Setter (eller fjerner) prosjektmappen som medier kan lagres i og leses fra. */
export function settMediemappe(katalog: Katalog | null, navn = '', prosjektId = ''): void {
  const forrige = mediemappe?.navn ?? null
  mediemappe = katalog ? { katalog, navn, prosjektId } : null
  // Bare når det faktisk er endret (ellers ville hver kopiering utløse en ny kopiering).
  if (typeof window === 'undefined' || forrige === (mediemappe?.navn ?? null)) return
  window.dispatchEvent(new Event(MEDIEMAPPE_ENDRET))
  // Opptak som bare ligger i mappen, skal ikke vises som fjernet.
  window.dispatchEvent(new Event('frilegg:lagring-endret'))
}

/** Navnet på mappen medier kan lagres i, eller null når prosjektet ikke er koblet til en tilgjengelig mappe. */
export function mediemappenavn(): string | null {
  return mediemappe?.navn ?? null
}

async function undermappe(deler: string[], opprett: boolean): Promise<Katalog | null> {
  if (!mediemappe) return null
  let k = mediemappe.katalog
  for (const del of deler) {
    try {
      k = await k.getDirectoryHandle(del, { create: opprett })
    } catch (feil) {
      if (!opprett && feil instanceof DOMException && feil.name === 'NotFoundError') return null
      throw feil
    }
  }
  return k
}

/** Alle opptak i prosjektet (også slettede), så filnavnene i mappen blir de samme hver gang; med det oppgitte opptaket sist hvis det ikke finnes ennå. */
async function prosjektets(filsti: string, type: string): Promise<MedieRad[]> {
  const rader = mediemappe?.prosjektId
    ? await hentDb().select<MedieRad>('SELECT m.filsti AS filsti, m.type AS type, m.opprettet AS opprettet FROM medie m JOIN sesjon s ON s.id = m.sesjon_id WHERE s.prosjekt_id = ?', [mediemappe.prosjektId])
    : []
  return rader.some((r) => r.filsti === filsti) ? rader : [...rader, { filsti, type, opprettet: '\uffff' }]
}

/** Hvor opptaket ligger i prosjektmappen: media/lyd/<fil> eller media/video/<fil>. */
async function mappesti(filsti: string, type: string): Promise<string> {
  return mappeStier(await prosjektets(filsti, type)).get(filsti) ?? filsti
}

async function skrivTil(sti: string, data: ArrayBuffer): Promise<boolean> {
  const deler = sti.split('/')
  const filnavn = deler.pop()!
  const katalog = await undermappe(deler, true)
  if (!katalog) return false
  const skriver = await (await katalog.getFileHandle(filnavn, { create: true })).createWritable()
  await skriver.write(data)
  await skriver.close()
  return true
}

/** Skriver et opptak til prosjektmappen (media/lydfiler eller media/videofiler). Gir false når det ikke finnes noen mappe. */
export async function skrivMedieTilMappe(filsti: string, type: string, data: ArrayBuffer): Promise<boolean> {
  if (!mediemappe) return false
  return skrivTil(await mappesti(filsti, type), data)
}

async function lesFra(sti: string): Promise<File | null> {
  const deler = sti.split('/')
  const filnavn = deler.pop()!
  try {
    const katalog = await undermappe(deler, false)
    if (!katalog) return null
    return await (await katalog.getFileHandle(filnavn)).getFile()
  } catch (feil) {
    if (feil instanceof DOMException && (feil.name === 'NotFoundError' || feil.name === 'NotAllowedError' || feil.name === 'TypeMismatchError')) return null
    throw feil
  }
}

/** Leser et opptak fra prosjektmappen, eller null hvis det ikke finnes der (eller det ikke er noen mappe). Eldre mapper hadde opptakene under media/lyd, media/video eller media/originaler; de leses også. */
export async function lesMedieFraMappe(filsti: string): Promise<File | null> {
  if (!mediemappe) return null
  const rader = await prosjektets(filsti, 'video')
  const rad = rader.find((r) => r.filsti === filsti)
  const kandidater: string[] = []
  if (rad && rad.opprettet !== '\uffff') {
    const ny = mappeStier(rader).get(filsti)!
    kandidater.push(ny, ...eldreMappeStier(ny, filsti))
  } else kandidater.push(filsti)
  for (const sti of kandidater) {
    const fil = await lesFra(sti)
    if (fil) return fil
  }
  return null
}
