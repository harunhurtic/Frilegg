// Påminnelse om sikkerhetskopi (zip-eksport) etter en gitt mengde
// dager uten eksport. Zip-filen er den eneste kopien av prosjektet utenfor
// nettleseren (med mindre prosjektet er koblet til en mappe), så dette er
// et reelt datasikkerhetsvarsel, ikke bare en høflig påminnelse.
const LAGRINGSNOKKEL_PREFIKS = 'frilegg:siste-eksport:'
export const PAMINNELSE_ANTALL_DAGER = 14

function nokkel(prosjektId: string): string {
  return `${LAGRINGSNOKKEL_PREFIKS}${prosjektId}`
}

export function registrerSikkerhetskopiTatt(prosjektId: string): void {
  localStorage.setItem(nokkel(prosjektId), new Date().toISOString())
}

/** Antall dager siden siste eksport, eller `null` hvis prosjektet aldri er eksportert. */
export function dagerSidenSisteSikkerhetskopi(prosjektId: string): number | null {
  const sist = localStorage.getItem(nokkel(prosjektId))
  if (!sist) return null
  const millisekunderPerDag = 1000 * 60 * 60 * 24
  return Math.floor((Date.now() - new Date(sist).getTime()) / millisekunderPerDag)
}

export function trengerSikkerhetskopiPaminnelse(prosjektId: string): boolean {
  const dager = dagerSidenSisteSikkerhetskopi(prosjektId)
  return dager === null || dager >= PAMINNELSE_ANTALL_DAGER
}
