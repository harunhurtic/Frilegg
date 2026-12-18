// Hvor mye plass nettleseren gir Frilegg, og hvor mye som er brukt (navigator.storage.estimate()).

export function formaterBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(bytes >= 10 * 1024 ** 3 ? 0 : 1).replace('.', ',')} GB`
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} kB`
}

const MB = 1024 * 1024

export interface Plass {
  brukt: number
  kvote: number
}

/** Bare for tester og demonstrasjon: `localStorage['frilegg:test-lagring-full'] = '1'` får nettleseren til å se full ut. */
export const TEST_LAGRING_FULL_NOKKEL = 'frilegg:test-lagring-full'
function erTestFull(): boolean {
  try {
    return localStorage.getItem(TEST_LAGRING_FULL_NOKKEL) === '1'
  } catch {
    return false
  }
}

/** Hvor mye plass nettleseren oppgir (null hvis den ikke sier det). */
export async function hentPlass(): Promise<Plass | null> {
  if (erTestFull()) return { brukt: 19.9 * 1024 * MB, kvote: 20 * 1024 * MB }
  try {
    const e = await navigator.storage?.estimate?.()
    if (!e || typeof e.usage !== 'number' || typeof e.quota !== 'number' || e.quota <= 0) return null
    return { brukt: e.usage, kvote: e.quota }
  } catch {
    return null
  }
}

/** Lite plass igjen: under 500 MB (eller 5 % av det nettleseren gir), eller over 90 % brukt. */
export function erLavPlass(p: Plass): boolean {
  const ledig = p.kvote - p.brukt
  return ledig < Math.max(500 * MB, p.kvote * 0.05) || p.brukt / p.kvote > 0.9
}

/** Plassen som alltid holdes av til databasen (tekst, koder og temaer), så den kan fortsette å lagre selv om opptakene fyller resten. */
const RESERVE = 100 * MB

/** Er det plass i nettleseren til en fil av denne størrelsen? Ukjent plass regnes som at det er plass. */
export async function harPlassTil(bytes: number): Promise<boolean> {
  if (erTestFull()) return false
  const p = await hentPlass()
  if (!p) return true
  return p.kvote - p.brukt > bytes * 1.05 + RESERVE
}
