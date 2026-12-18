import type { TolketTranskripsjon, TolketYtring } from './typer'

// SRT bruker komma som desimalskilletegn (HH:MM:SS,mmm), i motsetning til vtt.
const TIDSKODE = /(\d{2}):(\d{2}):(\d{2}),(\d{3})/

function tilSekunder(timer: string, minutter: string, sekunder: string, millisekunder: string): number {
  return Number(timer) * 3600 + Number(minutter) * 60 + Number(sekunder) + Number(millisekunder) / 1000
}

function trekkUtTaler(tekstblokk: string): { taler: string | null; tekst: string } {
  const prefiksTreff = tekstblokk.match(/^([^:\n]{1,40}):\s(.+)$/s)
  if (prefiksTreff) {
    return { taler: prefiksTreff[1].trim(), tekst: prefiksTreff[2].trim() }
  }
  return { taler: null, tekst: tekstblokk.trim() }
}

export function tolkSrt(innhold: string): TolketTranskripsjon {
  const blokker = innhold.replace(/\r\n/g, '\n').trim().split(/\n\s*\n/)
  const ytringer: TolketYtring[] = []
  const talerSett = new Set<string>()

  for (const blokk of blokker) {
    const linjer = blokk.split('\n').filter((l) => l.trim() !== '')
    if (linjer.length < 2) continue
    // Første linje er et løpenummer, men noen eksportverktøy utelater det —
    // finn tidslinjen uansett hvor den er.
    const tidslinjeIndeks = linjer.findIndex((l) => l.includes('-->'))
    if (tidslinjeIndeks === -1) continue
    const treff = linjer[tidslinjeIndeks].match(
      new RegExp(`${TIDSKODE.source}\\s*-->\\s*${TIDSKODE.source}`),
    )
    if (!treff) continue
    const start = tilSekunder(treff[1], treff[2], treff[3], treff[4])
    const slutt = tilSekunder(treff[5], treff[6], treff[7], treff[8])
    const tekstblokk = linjer
      .slice(tidslinjeIndeks + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
    const { taler, tekst } = trekkUtTaler(tekstblokk)
    if (!tekst) continue
    if (taler) talerSett.add(taler)
    ytringer.push({ taler, start, slutt, tekst, ord: null })
  }

  return {
    talere: [...talerSett],
    ytringer,
    advarsler: ytringer.length === 0 ? ['Fant ingen gyldige teksting i filen.'] : [],
    harTidskoder: true,
  }
}
