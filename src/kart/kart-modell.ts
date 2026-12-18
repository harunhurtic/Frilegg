// Ren logikk for det visuelle tematiske kartet: ingen
// databasekall her, bare transformasjoner av data som allerede er hentet.
// Gjør det mulig å enhetsteste trebygging, syklussjekk, rekursive tellinger,
// referanseformat og sitat-diff uten en ekte database.
import type { Tema } from '../domain/types'
import type { TemaTelling } from '../data/tema-repo'

export interface TemaTreNode {
  tema: Tema
  barn: TemaTreNode[]
}

/** Bygger et tre av temaer basert på `overordnetTemaId`, sortert alfabetisk innad i hvert nivå. */
export function byggTemaTre(temaer: Tema[]): TemaTreNode[] {
  const barnPerForelder = new Map<string | null, Tema[]>()
  for (const tema of temaer) {
    const liste = barnPerForelder.get(tema.overordnetTemaId) ?? []
    liste.push(tema)
    barnPerForelder.set(tema.overordnetTemaId, liste)
  }
  function byggNiva(forelderId: string | null): TemaTreNode[] {
    const barn = (barnPerForelder.get(forelderId) ?? []).slice().sort((a, b) => a.navn.localeCompare(b.navn, 'nb'))
    return barn.map((tema) => ({ tema, barn: byggNiva(tema.id) }))
  }
  return byggNiva(null)
}

/** Alle etterkommere (rekursivt) av et gitt tema-id, som flat liste. */
export function finnEtterkommere(temaer: Tema[], temaId: string): Tema[] {
  const direkteBarn = temaer.filter((t) => t.overordnetTemaId === temaId)
  return direkteBarn.flatMap((barn) => [barn, ...finnEtterkommere(temaer, barn.id)])
}

/**
 * Sjekker om å sette `nyOverordnetId` som forelder til `temaId` ville skapt
 * en syklus (temaet blir sin egen etterkommer). Må sjekkes før
 * `byggFlyttTemaKommando` kalles med en ny forelder.
 */
export function erSyklisk(temaer: Tema[], temaId: string, nyOverordnetId: string): boolean {
  if (temaId === nyOverordnetId) return true
  return finnEtterkommere(temaer, temaId).some((t) => t.id === nyOverordnetId)
}

/** Summerer en rekursiv (self + etterkommere) segmenttelling per tema, ut fra direkte tellinger. */
export function regnUtSegmentTellingerRekursivt(
  temaer: Tema[],
  direkteTellinger: Map<string, TemaTelling>,
): Map<string, TemaTelling> {
  const resultat = new Map<string, TemaTelling>()
  for (const tema of temaer) {
    const relevante = [tema.id, ...finnEtterkommere(temaer, tema.id).map((t) => t.id)]
    const sum: TemaTelling = { totalt: 0, perDeltaker: {} }
    for (const id of relevante) {
      const telling = direkteTellinger.get(id)
      if (!telling) continue
      sum.totalt += telling.totalt
      for (const [deltaker, antall] of Object.entries(telling.perDeltaker)) {
        sum.perDeltaker[deltaker] = (sum.perDeltaker[deltaker] ?? 0) + antall
      }
    }
    resultat.set(tema.id, sum)
  }
  return resultat
}

function formaterTidskode(sekunder: number): string {
  const total = Math.max(0, Math.round(sekunder))
  const t = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return [t, m, s].map((del) => String(del).padStart(2, '0')).join(':')
}

/** Hva som vises under et sitat i rapporten (og hvilke sjekkbokser som er krysset av). */
export interface Sitatvisning {
  deltaker: boolean
  gruppe: boolean
  tidspunkt: boolean
  /** Navn på tagger (Alder, Kjønn …) som vises under sitatet; ingen som standard. */
  tagger: string[]
}

export const STANDARD_SITATVISNING: Sitatvisning = { deltaker: true, gruppe: true, tidspunkt: false, tagger: [] }

/** Referansen under et sitat ut fra valgene: deltakernavn, gruppe (hvis satt) og tidspunkt (hvis valgt), eller tom tekst hvis ingenting er valgt. */
export function byggSitatReferanse(s: { taler: string; gruppe: string | null; startSekund: number; harTid?: boolean; tagger?: Record<string, string> }, visning: Sitatvisning): string {
  const deler: string[] = []
  if (visning.deltaker && s.taler.trim()) deler.push(s.taler)
  if (visning.gruppe && s.gruppe) deler.push(s.gruppe)
  // Valgte tagger, i den rekkefølgen de er valgt: «Alder: 34», eller bare navnet når taggen ikke har en verdi.
  for (const navn of visning.tagger ?? []) {
    const verdi = s.tagger?.[navn]
    if (verdi !== undefined) deler.push(verdi ? `${navn}: ${verdi}` : navn)
  }
  if (visning.tidspunkt && s.harTid !== false) deler.push(formaterTidskode(s.startSekund))
  return deler.length > 0 ? `(${deler.join(', ')})` : ''
}

/** Automatisk referanse, f.eks. «(P04, 00:23:14)». */
export function formaterSitatReferanse(taler: string, startSekund: number, harTid = true): string {
  return harTid ? `(${taler}, ${formaterTidskode(startSekund)})` : `(${taler})`
}

export type DiffType = 'uendret' | 'fjernet' | 'lagtTil'
export interface DiffDel {
  tekst: string
  type: DiffType
}

/**
 * Enkel ord-for-ord-diff (lengste felles delsekvens) mellom original og
 * rensket sitattekst, for tydelig markering av endringer.
 */
export function beregnOrddiff(original: string, renskeTekst: string): DiffDel[] {
  const a = original.split(/(\s+)/).filter((del) => del !== '')
  const b = renskeTekst.split(/(\s+)/).filter((del) => del !== '')
  const lengde: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengde[i][j] = a[i] === b[j] ? lengde[i + 1][j + 1] + 1 : Math.max(lengde[i + 1][j], lengde[i][j + 1])
    }
  }
  const resultat: DiffDel[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      resultat.push({ tekst: a[i], type: 'uendret' })
      i++
      j++
    } else if (lengde[i + 1][j] >= lengde[i][j + 1]) {
      resultat.push({ tekst: a[i], type: 'fjernet' })
      i++
    } else {
      resultat.push({ tekst: b[j], type: 'lagtTil' })
      j++
    }
  }
  while (i < a.length) {
    resultat.push({ tekst: a[i], type: 'fjernet' })
    i++
  }
  while (j < b.length) {
    resultat.push({ tekst: b[j], type: 'lagtTil' })
    j++
  }
  return resultat
}

/** Finner kodenavn som forekommer i mer enn ett av temaene som skal slås sammen (forhåndsvisning ved sammenslåing). */
export function finnDuplikateKodenavnVedSammenslaing(kilder: { koder: { navn: string }[] }[]): string[] {
  const antallPerNavn = new Map<string, number>()
  for (const kilde of kilder) {
    const unikeINavnForDenneKilden = new Set(kilde.koder.map((k) => k.navn))
    for (const navn of unikeINavnForDenneKilden) {
      antallPerNavn.set(navn, (antallPerNavn.get(navn) ?? 0) + 1)
    }
  }
  return [...antallPerNavn.entries()].filter(([, antall]) => antall > 1).map(([navn]) => navn)
}
