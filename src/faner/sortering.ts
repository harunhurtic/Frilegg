// Sortering av datalisten etter kolonnene. Tomme verdier havner alltid sist, uansett retning.
import type { SesjonMedDeltaker } from '../data/sesjon-repo'

export type SorteringsKolonne = 'deltaker' | 'dato' | 'status' | 'kilde' | 'gruppe'
export type Retning = 'stigende' | 'synkende'
export interface Sortering {
  kolonne: SorteringsKolonne
  retning: Retning
}

const STATUSRANG: Record<string, number> = { ra: 0, korrekturlest: 1, klar_for_analyse: 2 }

/** Nytt trykk på samme kolonne: stigende, så synkende, så tilbake til standardrekkefølgen. */
export function nesteSortering(naa: Sortering | null, kolonne: SorteringsKolonne): Sortering | null {
  if (!naa || naa.kolonne !== kolonne) return { kolonne, retning: 'stigende' }
  return naa.retning === 'stigende' ? { kolonne, retning: 'synkende' } : null
}

export function sorterSesjoner(
  sesjoner: SesjonMedDeltaker[],
  sortering: Sortering | null,
  verdier: { deltaker: (s: SesjonMedDeltaker) => string; kilde: (s: SesjonMedDeltaker) => string },
): SesjonMedDeltaker[] {
  if (!sortering) return sesjoner
  const tekst = (s: SesjonMedDeltaker): string | number => {
    switch (sortering.kolonne) {
      case 'deltaker':
        return verdier.deltaker(s)
      case 'dato':
        return s.dato ?? ''
      case 'status':
        return STATUSRANG[s.status] ?? 99
      case 'kilde':
        return verdier.kilde(s)
      case 'gruppe':
        return s.gruppe ?? ''
    }
  }
  const retning = sortering.retning === 'stigende' ? 1 : -1
  return [...sesjoner].sort((a, b) => {
    const x = tekst(a)
    const y = tekst(b)
    if (x === '' && y !== '') return 1
    if (y === '' && x !== '') return -1
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * retning
    return String(x).localeCompare(String(y), 'nb', { numeric: true }) * retning
  })
}
