// Ren tekst (innlimt eller fra .txt): én linje blir ett utsagn. En linje på
// formen «Navn: tekst» gir en taler. Ren tekst har ingen tidskoder, så
// utsagnene får løpende pseudo-tider (kun for å holde rekkefølgen), og
// forskeren får beskjed om det.
import type { TolketTranskripsjon, TolketYtring } from './typer'

const TALER_PREFIKS = /^([^:\n]{1,40}):\s+(.+)$/
const KUN_TALL_ELLER_TID = /^[\d.,\s]+$/

export function tolkTekst(innhold: string): TolketTranskripsjon {
  const ytringer: TolketYtring[] = []
  const talere = new Set<string>()
  const linjer = innhold
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  linjer.forEach((linje, i) => {
    const treff = linje.match(TALER_PREFIKS)
    const taler = treff && !KUN_TALL_ELLER_TID.test(treff[1]) ? treff[1].trim() : null
    const tekst = taler && treff ? treff[2].trim() : linje
    if (taler) talere.add(taler)
    ytringer.push({ taler, start: i, slutt: i + 1, tekst, ord: null })
  })

  return {
    talere: [...talere],
    ytringer,
    advarsler: ytringer.length === 0 ? ['Fant ingen tekst.'] : ['Teksten har ingen tidskoder. Utsagnene står i den rekkefølgen de ble skrevet.'],
    harTidskoder: false,
  }
}

/** Neste ledige deltakerkode (P01, P02 …) ut fra kodene som allerede finnes. */
export function nesteDeltakerKode(eksisterende: string[]): string {
  const tall = eksisterende.map((k) => k.match(/^P(\d+)$/i)?.[1]).filter((n): n is string => Boolean(n)).map(Number)
  const neste = (tall.length > 0 ? Math.max(...tall) : 0) + 1
  return `P${String(neste).padStart(2, '0')}`
}
