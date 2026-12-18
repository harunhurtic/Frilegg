// Søk og erstatt i transkripsjonen, med forhåndsvisning av treff før
// noe skrives til databasen. Søket skjer i gjeldende sesjons ytringer; å søke
// på tvers av alle sesjoner i prosjektet er utsatt.
import type { Ytring } from '../domain/types'

export interface SokTreff {
  ytringId: string
  antallTreff: number
  nyTekst: string
}

function byggSokeuttrykk(sokestreng: string, storeSmaBokstaver: boolean): RegExp | null {
  if (sokestreng === '') return null
  const unnslippet = sokestreng.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(unnslippet, storeSmaBokstaver ? 'g' : 'gi')
}

export interface SokOpsjoner {
  storeSmaBokstaver?: boolean
}

/** Finner alle treff og den resulterende teksten, uten å endre noe. */
export function forhandsvisErstatning(
  ytringer: Ytring[],
  sokestreng: string,
  erstatning: string,
  opsjoner: SokOpsjoner = {},
): SokTreff[] {
  const uttrykk = byggSokeuttrykk(sokestreng, opsjoner.storeSmaBokstaver ?? false)
  if (!uttrykk) return []

  const treff: SokTreff[] = []
  for (const ytring of ytringer) {
    const antallTreff = ytring.tekst.match(uttrykk)?.length ?? 0
    if (antallTreff === 0) continue
    treff.push({ ytringId: ytring.id, antallTreff, nyTekst: ytring.tekst.replace(uttrykk, erstatning) })
  }
  return treff
}

export function tellTotaltAntallTreff(treff: SokTreff[]): number {
  return treff.reduce((sum, t) => sum + t.antallTreff, 0)
}
