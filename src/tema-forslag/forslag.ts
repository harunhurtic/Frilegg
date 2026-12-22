// Tema-forslag: hvilke tekster som beskriver en kode, og hvordan grupperingen gjøres om til temaer. Temaene får navn etter koden som ligger nærmest
// midten i gruppen, og kodene som står alene får ikke noe tema. Ingen ny tekst lages.
import type { Kode } from '../domain/types'
import { grupper, normalisertSnitt, sentralIndeks, sentrer, velgAntallTemaer } from './gruppering'

/** Modellen som regner ut vektorene (flerspråklig, MIT-lisens), kjørt lokalt i nettleseren. */
export const TEMAFORSLAG_MODELL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2'
/** Noen modeller (E5) vil ha en prefiks foran hver tekst; denne gjør ikke det. */
const PREFIKS = ''
export const TEMAFORSLAG_STORRELSE_MB = 135

/** Modellen leser bare ca. 128 ord (tokens) om gangen, så hver tekst holdes kort; har en kode mange utdrag, lages flere tekster. */
const MAKS_TEGN_PER_TEKST = 420
const MAKS_TEKSTER_PER_KODE = 3
const MAKS_TEGN_PER_UTDRAG = 200

export interface KodeMedUtdrag {
  kode: Kode
  utdrag: string[]
}

/**
 * Tekstene som beskriver koden. Hver tekst er navnet (og definisjonen) etterfulgt av noen av utdragene koden er brukt på, i én sammenhengende tekst:
 * da forstår modellen utdragene i lys av hva koden heter. En kode med mange utdrag får opptil tre slike tekster.
 */
export function tekstForKode(k: KodeMedUtdrag): string[] {
  const beskrivelse = [k.kode.navn, k.kode.definisjon].map((s) => s.trim()).filter(Boolean).join('. ')
  const utdrag = [...new Set(k.utdrag.map((u) => u.replace(/\s+/g, ' ').trim()).filter(Boolean))].map((u) => u.slice(0, MAKS_TEGN_PER_UTDRAG))
  if (utdrag.length === 0) return [`${PREFIKS}${beskrivelse}`]
  const tekster: string[] = []
  let gjeldende = beskrivelse
  let harUtdrag = false
  for (const u of utdrag) {
    if (harUtdrag && gjeldende.length + u.length + 1 > MAKS_TEGN_PER_TEKST) {
      tekster.push(gjeldende)
      if (tekster.length >= MAKS_TEKSTER_PER_KODE) return tekster.map((t) => `${PREFIKS}${t}`)
      gjeldende = beskrivelse
      harUtdrag = false
    }
    gjeldende += `. ${u}`
    harUtdrag = true
  }
  tekster.push(gjeldende)
  return tekster.map((t) => `${PREFIKS}${t}`)
}

/** Én vektor per kode: gjennomsnittet av vektorene til tekstene den beskrives av, normalisert. */
export function vektorerForKoder(koder: KodeMedUtdrag[], tekstVektorer: number[][]): number[][] {
  let neste = 0
  return koder.map((k) => {
    const antall = tekstForKode(k).length
    const deler = tekstVektorer.slice(neste, neste + antall)
    neste += antall
    return normalisertSnitt(deler)
  })
}

export interface ForeslattTema {
  navn: string
  /** Koden som ligger nærmest midten i gruppen; temaet er oppkalt etter den. */
  sentralKodeId: string
  kodeIder: string[]
}

export interface Temaforslag {
  temaer: ForeslattTema[]
  /** Koder som ikke ligner noen andre nok til å stå i en gruppe. */
  utenTema: string[]
}

/** Antall temaer velges automatisk ut fra hva som skiller kodene best, med mindre `antallTemaer` oppgis. */
export function lagForslag(koder: Kode[], rawVektorer: number[][], antallTemaer?: number): Temaforslag {
  if (koder.length < 4) return { temaer: [], utenTema: koder.map((k) => k.id) }
  const kodeVektorer = sentrer(rawVektorer)
  antallTemaer = antallTemaer ?? velgAntallTemaer(kodeVektorer)
  if (antallTemaer < 1) return { temaer: [], utenTema: koder.map((k) => k.id) }
  const grupperte = grupper(kodeVektorer, antallTemaer)
  const temaer: ForeslattTema[] = []
  const utenTema: string[] = []
  const brukteNavn = new Set<string>()
  for (const g of grupperte) {
    if (g.length < 2) {
      utenTema.push(koder[g[0]].id)
      continue
    }
    const sentral = koder[sentralIndeks(g, kodeVektorer)]
    let navn = sentral.navn
    for (let n = 2; brukteNavn.has(navn.toLowerCase()); n++) navn = `${sentral.navn} ${n}`
    brukteNavn.add(navn.toLowerCase())
    temaer.push({ navn, sentralKodeId: sentral.id, kodeIder: g.map((i) => koder[i].id) })
  }
  return { temaer, utenTema }
}
