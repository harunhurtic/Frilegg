// Kopierer en original medie-fil inn i prosjektets lokale lagring (OPFS) og
// beregner en hash til verifisering. Filen leses inn i minnet én
// gang og gjenbrukes til både hashing og skriving — det er enkelt og
// fungerer fint for typiske intervjuopptak, men er ikke verifisert for de
// aller største filene. Varighet leses ved å
// laste filen i et midlertidig <video>/<audio>-element.
import { t } from '../i18n'
import { harPlassTil } from '../data/lagringsplass'
import { lesMedieFraMappe, mediemappenavn, skrivMedieTilMappe } from '../lagring/medie-mappe'
import { hentFullModus } from '../lagring/full-lagring'

function mediesti(sesjonId: string, filnavn: string): string {
  return `media/originaler/${sesjonId}/${filnavn}`
}

async function hentUnderkatalog(sti: string[]): Promise<FileSystemDirectoryHandle> {
  let katalog = await navigator.storage.getDirectory()
  for (const del of sti) {
    katalog = await katalog.getDirectoryHandle(del, { create: true })
  }
  return katalog
}

async function beregnHash(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function lesVarighet(fil: File): Promise<number> {
  return new Promise((resolve) => {
    const element = document.createElement(fil.type.startsWith('audio/') ? 'audio' : 'video')
    const url = URL.createObjectURL(fil)
    element.preload = 'metadata'
    element.src = url
    element.onloadedmetadata = () => {
      const varighet = Number.isFinite(element.duration) ? element.duration : 0
      URL.revokeObjectURL(url)
      resolve(varighet)
    }
    element.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(0)
    }
  })
}

export interface LagretMedie {
  filsti: string
  hash: string
  varighetSekunder: number
  type: 'video' | 'lyd'
}

/** Mediefilen finnes ikke lenger i lagringen (den er fjernet for å spare plass), så den må lastes opp igjen. */
export class MedieMangler extends Error {}

/** Leser en tidligere lagret mediefil tilbake fra OPFS, for avspilling i editoren. */
export async function lastMedieBlob(filsti: string): Promise<Blob> {
  const deler = filsti.split('/')
  const filnavn = deler.pop()
  if (!filnavn) throw new Error(`Ugyldig filsti: ${filsti}`)
  try {
    const katalog = await hentUnderkatalog(deler)
    const filhandtak = await katalog.getFileHandle(filnavn)
    return await filhandtak.getFile()
  } catch (feil) {
    if (feil instanceof DOMException && feil.name === 'NotFoundError') {
      // Filer som ble lagt rett i prosjektmappen (da nettleseren var full) leses derfra.
      const fraMappe = await lesMedieFraMappe(filsti)
      if (fraMappe) return fraMappe
      throw new MedieMangler(`Mediefilen mangler: ${filsti}`)
    }
    throw feil
  }
}

/** Hvilke av filene som ikke lenger finnes i lagringen (de er fjernet for å spare plass). */
export async function finnManglendeMedier(filstier: string[]): Promise<Set<string>> {
  const mangler = new Set<string>()
  for (const filsti of filstier) {
    try {
      await lastMedieBlob(filsti)
    } catch (feil) {
      if (feil instanceof MedieMangler) mangler.add(filsti)
    }
  }
  return mangler
}

/** Fjerner selve mediefilen fra lagringen for å spare plass. Teksten, kodene og alt annet beholdes. */
export async function fjernMedieFil(filsti: string): Promise<void> {
  const deler = filsti.split('/')
  const filnavn = deler.pop()
  if (!filnavn) return
  try {
    const katalog = await hentUnderkatalog(deler)
    await katalog.removeEntry(filnavn)
  } catch {
    // Finnes ikke fra før: ingenting å fjerne.
  }
  window.dispatchEvent(new Event('frilegg:lagring-endret'))
}

/**
 * Legger en fjernet mediefil tilbake. Filen må være nøyaktig den samme som ble lastet opp først (samme innhold, og dermed samme lengde
 * og format): ellers kunne avspillingen blitt feil i forhold til transkripsjonen. Sammenlignes med hashen som ble lagret da.
 */
export async function lastOppIgjenMedie(filsti: string, forventet: { hash: string; type: 'video' | 'lyd' }, fil: File): Promise<void> {
  const slag = fil.type.startsWith('audio/') ? 'lyd' : fil.type.startsWith('video/') ? 'video' : forventet.type
  if (slag !== forventet.type) throw new Error(forventet.type === 'video' ? t.editor.opplastingMaVaereVideo : t.editor.opplastingMaVaereLyd)
  const data = await fil.arrayBuffer()
  if ((await beregnHash(data)) !== forventet.hash) throw new Error(t.editor.opplastingIkkeSamme)
  const w = await opprettSkrivbarForFilsti(filsti)
  await w.write(data)
  await w.close()
  window.dispatchEvent(new Event('frilegg:lagring-endret'))
}

/**
 * Åpner et skrivbart handtak for en gitt filsti i OPFS (oppretter mappene om
 * nødvendig), uten å beregne hash eller varighet på nytt. Brukes av
 * prosjektimport for å gjenskape mediefiler nøyaktig på samme sti
 * som de hadde da prosjektet ble eksportert.
 */
export async function opprettSkrivbarForFilsti(filsti: string): Promise<FileSystemWritableFileStream> {
  const deler = filsti.split('/')
  const filnavn = deler.pop()
  if (!filnavn) throw new Error(`Ugyldig filsti: ${filsti}`)
  const katalog = await hentUnderkatalog(deler)
  const filhandtak = await katalog.getFileHandle(filnavn, { create: true })
  return filhandtak.createWritable()
}

/** Sendes når en mediefil ikke fikk plass i nettleseren; `iMappe` sier om den i stedet ble lagt i prosjektmappen på maskinen. */
export const LAGRING_FULL_HENDELSE = 'frilegg:lagring-full'
export interface LagringFullDetalj {
  fil: string
  iMappe: boolean
  mappe: string | null
}

function ikkeNokPlassTekst(navn: string): string {
  const modus = hentFullModus()
  return modus === 'velg-mappe' ? t.lagringFane.ikkeNokPlassVelgMappe(navn) : modus === 'kun-nettleser' ? t.lagringFane.ikkeNokPlassKunNettleser(navn) : t.lagringFane.ikkeNokPlass(navn)
}

export async function lagreMedieIOpfs(sesjonId: string, fil: File): Promise<LagretMedie> {
  const [data, varighetSekunder] = await Promise.all([fil.arrayBuffer(), lesVarighet(fil)])
  const hash = await beregnHash(data)
  const filsti = mediesti(sesjonId, fil.name)
  const medie: LagretMedie = { filsti, hash, varighetSekunder, type: fil.type.startsWith('audio/') ? 'lyd' : 'video' }

  // Er nettleseren full, legges filen rett i prosjektmappen (om prosjektet har en) og leses derfra; ellers sies det fra at det ikke er plass.
  const tilMappe = async (): Promise<boolean> => {
    const lagret = await skrivMedieTilMappe(filsti, medie.type, data).catch(() => false)
    window.dispatchEvent(new CustomEvent<LagringFullDetalj>(LAGRING_FULL_HENDELSE, { detail: { fil: fil.name, iMappe: lagret, mappe: lagret ? mediemappenavn() : null } }))
    window.dispatchEvent(new Event('frilegg:lagring-endret'))
    return lagret
  }
  if (!(await harPlassTil(fil.size))) {
    if (await tilMappe()) return medie
    throw new Error(ikkeNokPlassTekst(fil.name))
  }

  const katalog = await hentUnderkatalog(['media', 'originaler', sesjonId])
  try {
    const filhandtak = await katalog.getFileHandle(fil.name, { create: true })
    const writable = await filhandtak.createWritable()
    await writable.write(data)
    await writable.close()
  } catch (feil) {
    // Ryd opp det som ble skrevet, og si fra på en måte som er til å forstå.
    try {
      await katalog.removeEntry(fil.name)
    } catch {
      // Ingenting å rydde.
    }
    window.dispatchEvent(new Event('frilegg:lagring-endret'))
    if (feil instanceof DOMException && feil.name === 'QuotaExceededError') {
      if (await tilMappe()) return medie
      throw new Error(ikkeNokPlassTekst(fil.name))
    }
    throw feil
  }
  window.dispatchEvent(new Event('frilegg:lagring-endret'))
  return medie
}
