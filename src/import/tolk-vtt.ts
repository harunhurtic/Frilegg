import type { TolketTranskripsjon, TolketYtring } from './typer'

// Tidskode i WebVTT: HH:MM:SS.mmm, eller MM:SS.mmm (timer er valgfritt).
const TIDSKODE = /(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})/

function tilSekunder(timer: string | undefined, minutter: string, sekunder: string, millisekunder: string): number {
  return Number(timer ?? 0) * 3600 + Number(minutter) * 60 + Number(sekunder) + Number(millisekunder) / 1000
}

function trekkUtTaler(payload: string): { taler: string | null; tekst: string } {
  // WebVTT voice-span: <v Navn>tekst</v>
  const voiceTreff = payload.match(/^<v\s+([^>]+)>(.*?)(<\/v>)?$/s)
  if (voiceTreff) {
    return { taler: voiceTreff[1].trim(), tekst: voiceTreff[2].trim() }
  }
  // Vanlig konvensjon fra transkriberingsverktøy: «Navn: tekst» på egen cue.
  const prefiksTreff = payload.match(/^([^:\n]{1,40}):\s(.+)$/s)
  if (prefiksTreff) {
    return { taler: prefiksTreff[1].trim(), tekst: prefiksTreff[2].trim() }
  }
  return { taler: null, tekst: payload.trim() }
}

export function tolkVtt(innhold: string): TolketTranskripsjon {
  const linjer = innhold.replace(/\r\n/g, '\n').split('\n')
  const ytringer: TolketYtring[] = []
  const talerSett = new Set<string>()
  let i = 0

  // Hopp over WEBVTT-header og eventuelle NOTE/STYLE/REGION-blokker før første cue.
  while (i < linjer.length && !linjer[i].includes('-->')) i++

  while (i < linjer.length) {
    const tidslinje = linjer[i]
    const treff = tidslinje.match(new RegExp(`${TIDSKODE.source}\\s*-->\\s*${TIDSKODE.source}`))
    if (!treff) {
      i++
      continue
    }
    const start = tilSekunder(treff[1], treff[2], treff[3], treff[4])
    const slutt = tilSekunder(treff[5], treff[6], treff[7], treff[8])
    i++
    const payloadLinjer: string[] = []
    while (i < linjer.length && linjer[i].trim() !== '' && !linjer[i].includes('-->')) {
      payloadLinjer.push(linjer[i])
      i++
    }
    const payload = payloadLinjer.join('\n').replace(/<[^>]+>/g, (tag) => (tag.startsWith('<v') || tag === '</v>' ? tag : ''))
    const { taler, tekst } = trekkUtTaler(payload)
    if (!tekst) continue
    if (taler) talerSett.add(taler)
    ytringer.push({ taler, start, slutt, tekst, ord: null })
  }

  return {
    talere: [...talerSett],
    ytringer,
    advarsler: ytringer.length === 0 ? ['Fant ingen gyldige cuer i filen.'] : [],
    harTidskoder: true,
  }
}
