// Rene hjelpefunksjoner for å slå sammen og splitte ytringer.
// Holdes fri for databasetilgang slik at de er enkle å enhetsteste.
import type { Ytring } from '../domain/types'
import { ordIKTekst, type OrdMedTid } from './ord-avstemming'

export interface SlattSammenYtring {
  taler: string
  startSekund: number
  sluttSekund: number
  tekst: string
}

/** Slår sammen to ytringer i tidsrekkefølge til én. Tar taleren fra den første. */
export function slaSammenYtringer(forste: Ytring, andre: Ytring): SlattSammenYtring {
  return {
    taler: forste.taler,
    startSekund: Math.min(forste.startSekund, andre.startSekund),
    sluttSekund: Math.max(forste.sluttSekund, andre.sluttSekund),
    tekst: `${forste.tekst.trim()} ${andre.tekst.trim()}`.trim(),
  }
}

export interface SplittetYtring {
  forste: { tekst: string; startSekund: number; sluttSekund: number }
  andre: { tekst: string; startSekund: number; sluttSekund: number }
}

/**
 * Splitter en ytring i to ved en gitt tekstposisjon. Tidspunktet for splitten
 * anslås proporsjonalt med hvor langt ut i teksten kuttet skjer, med mindre
 * ordtidskoder finnes og gir et mer presist svar.
 */
export function splittYtring(ytring: Ytring, tekstposisjon: number): SplittetYtring {
  const forsteTekst = ytring.tekst.slice(0, tekstposisjon).trim()
  const andreTekst = ytring.tekst.slice(tekstposisjon).trim()
  const varighet = ytring.sluttSekund - ytring.startSekund
  const andel = ytring.tekst.length > 0 ? tekstposisjon / ytring.tekst.length : 0.5

  let splittSekund = ytring.startSekund + varighet * andel
  if (ytring.ordTidskoder && ytring.ordTidskoder.length > 0) {
    const ordIndeks = Math.round(andel * ytring.ordTidskoder.length)
    const ord = ytring.ordTidskoder[Math.min(ordIndeks, ytring.ordTidskoder.length - 1)]
    if (ord) splittSekund = ord.start
  }
  splittSekund = Math.min(Math.max(splittSekund, ytring.startSekund), ytring.sluttSekund)

  return {
    forste: { tekst: forsteTekst, startSekund: ytring.startSekund, sluttSekund: splittSekund },
    andre: { tekst: andreTekst, startSekund: splittSekund, sluttSekund: ytring.sluttSekund },
  }
}

/** Terskel for å automatisk anse et ord som usikkert nok til å flagge ytringen. */
const SIKKERHET_TERSKEL = 0.6

export function harUsikreOrd(ytring: Ytring): boolean {
  if (!ytring.ordTidskoder) return false
  return ytring.ordTidskoder.some((ord) => ord.sikkerhet < SIKKERHET_TERSKEL)
}

export function erUsikker(ytring: Ytring): boolean {
  return ytring.markertUsikker || harUsikreOrd(ytring)
}

/** Finner ytringen som spilles av ved et gitt tidspunkt (for synkronisering). */
export function finnAktivYtring(ytringer: Ytring[], tidSekund: number): Ytring | null {
  for (const ytring of ytringer) {
    if (tidSekund >= ytring.startSekund && tidSekund < ytring.sluttSekund) return ytring
  }
  return null
}

/**
 * Ordene i et utsagn med tid. Har utsagnet ordtider (fra transkribering) brukes de; ellers anslås
 * tiden til hvert ord ut fra lengden på ordet, jevnt fordelt over utsagnets tid, så ordene kan lyse
 * opp også i opplastede transkripsjoner (omtrentlig).
 */
export function ordForYtring(ytring: Ytring): OrdMedTid[] {
  if (ytring.ordTidskoder && ytring.ordTidskoder.length > 0) return ytring.ordTidskoder
  const ord = ordIKTekst(ytring.tekst)
  if (ord.length === 0) return []
  const lengder = ord.map((o) => o.length + 1)
  const sum = lengder.reduce((a, b) => a + b, 0)
  const varighet = Math.max(0.1, ytring.sluttSekund - ytring.startSekund)
  let t = ytring.startSekund
  return ord.map((o, i) => {
    const d = (varighet * lengder[i]) / sum
    const res = { ord: o, start: t, slutt: t + d, sikkerhet: 1 }
    t += d
    return res
  })
}

/** Finner det aktive ordet i et utsagn, for ordnivå-synkronisering. */
export function finnAktivtOrdIndeks(ytring: Ytring, tidSekund: number): number | null {
  const indeks = ordForYtring(ytring).findIndex((o) => !o.ny && tidSekund >= o.start && tidSekund < o.slutt)
  return indeks === -1 ? null : indeks
}

/** Tidspunkt slik at utsagnet havner rett etter `etter` (eller først). */
export function plasserUtsagn(ytringer: Ytring[], etterIndeks: number): { start: number; slutt: number } {
  const forrige = etterIndeks >= 0 ? ytringer[etterIndeks] : undefined
  const neste = ytringer[etterIndeks + 1]
  if (forrige && neste) {
    const midt = (forrige.startSekund + neste.startSekund) / 2
    return { start: midt, slutt: Math.min(neste.startSekund, midt + 1) }
  }
  if (forrige) return { start: forrige.sluttSekund, slutt: forrige.sluttSekund + 1 }
  if (neste) {
    const start = neste.startSekund > 0 ? neste.startSekund / 2 : neste.startSekund - 1
    return { start, slutt: Math.min(neste.startSekund, start + 1) }
  }
  return { start: 0, slutt: 1 }
}

