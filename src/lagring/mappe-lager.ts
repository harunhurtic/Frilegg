// Valgfri lagring av prosjektet i en vanlig mappe på maskinen (bare i nettlesere som har «File System Access API»:
// Chrome, Edge og Opera). Frilegg jobber fortsatt i nettleserens lagring; mappen er en fortløpende kopi som overlever
// at nettleserdata slettes. Mappevalget (handtaket) huskes per prosjekt i IndexedDB.

type Rettighetsmodus = { mode: 'readwrite' }
type MedRettigheter = FileSystemDirectoryHandle & {
  queryPermission?: (modus: Rettighetsmodus) => Promise<PermissionState>
  requestPermission?: (modus: Rettighetsmodus) => Promise<PermissionState>
}
type VindusMedVelger = Window & { showDirectoryPicker?: (valg?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<FileSystemDirectoryHandle> }

/** Slås av med `localStorage['frilegg:mappelagring'] = 'av'` (brukes av testene som ikke skal se mappevalget). */
export const MAPPELAGRING_AV_NOKKEL = 'frilegg:mappelagring'

/** Selve nettleseren kan la brukeren velge en mappe å skrive til (Chrome, Edge, Opera). */
export function nettleserStotterMappe(): boolean {
  return typeof window !== 'undefined' && typeof (window as VindusMedVelger).showDirectoryPicker === 'function'
}

/** Mappelagring tilbys: nettleseren kan det, og det er ikke slått av. */
export function stotterMappelagring(): boolean {
  if (typeof window === 'undefined') return false
  if (localStorage.getItem(MAPPELAGRING_AV_NOKKEL) === 'av') return false
  return nettleserStotterMappe()
}

/** Sier fra til useMappelagring at et prosjekt er koblet til (eller fra) en mappe utenfra, for eksempel fra prosjektoversikten. */
export const MAPPEKOBLING_ENDRET = 'frilegg:mappekobling-endret'
export function varsleKoblingEndret(prosjektId: string): void {
  window.dispatchEvent(new CustomEvent(MAPPEKOBLING_ENDRET, { detail: prosjektId }))
}

/** Hvilken mappe et prosjekt er koblet til. `undermappe` er tom når `rot` selv er prosjektmappen. */
export interface MappeKobling {
  rot: FileSystemDirectoryHandle
  undermappe: string
}

/** Åpner mappevelgeren. Gir null når brukeren avbryter. */
export async function velgMappe(): Promise<FileSystemDirectoryHandle | null> {
  const velger = (window as VindusMedVelger).showDirectoryPicker
  if (!velger) return null
  try {
    return await velger.call(window, { mode: 'readwrite', id: 'frilegg' })
  } catch (feil) {
    if (feil instanceof DOMException && feil.name === 'AbortError') return null
    throw feil
  }
}

/** Har appen lov til å skrive i mappen nå? Med `be` spørres brukeren (må skje fra et klikk). */
export async function harSkrivetillatelse(rot: FileSystemDirectoryHandle, be = false): Promise<boolean> {
  const h = rot as MedRettigheter
  if (!h.queryPermission) return true
  if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return true
  if (!be || !h.requestPermission) return false
  return (await h.requestPermission({ mode: 'readwrite' })) === 'granted'
}

const DB_NAVN = 'frilegg-mappelagring'
const BUTIKK = 'koblinger'

function apneDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const forespørsel = indexedDB.open(DB_NAVN, 1)
    forespørsel.onupgradeneeded = () => forespørsel.result.createObjectStore(BUTIKK)
    forespørsel.onsuccess = () => resolve(forespørsel.result)
    forespørsel.onerror = () => reject(forespørsel.error)
  })
}

async function medButikk<T>(modus: IDBTransactionMode, bruk: (b: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await apneDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const forespørsel = bruk(db.transaction(BUTIKK, modus).objectStore(BUTIKK))
      forespørsel.onsuccess = () => resolve(forespørsel.result)
      forespørsel.onerror = () => reject(forespørsel.error)
    })
  } finally {
    db.close()
  }
}

export async function lagreKobling(prosjektId: string, kobling: MappeKobling): Promise<void> {
  await medButikk('readwrite', (b) => b.put(kobling, prosjektId))
}

export async function hentKobling(prosjektId: string): Promise<MappeKobling | null> {
  try {
    return ((await medButikk('readonly', (b) => b.get(prosjektId))) as MappeKobling | undefined) ?? null
  } catch {
    return null
  }
}

export async function fjernKobling(prosjektId: string): Promise<void> {
  await medButikk('readwrite', (b) => b.delete(prosjektId))
}

/** Navnet på mappen som vises for brukeren. */
export function mappenavn(kobling: MappeKobling): string {
  return kobling.undermappe ? `${kobling.rot.name}/${kobling.undermappe}` : kobling.rot.name
}
