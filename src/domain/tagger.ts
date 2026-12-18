// Tagger på deltakere: egne merkelapper med navn og eventuelt verdi (for eksempel «Alder: 34», «Kjønn: kvinne» eller bare «Ekspert»), i
// tillegg til gruppen. De lagres i deltakerens attributter med nøkkelen «tagg:<navn>», og følger deltakeren overalt (datalisten, sitatene
// og rapporten), på samme måte som gruppen.
export type Attributter = Record<string, string | number | boolean>

export const TAGG_PREFIKS = 'tagg:'

export interface Tagg {
  navn: string
  /** Tom når taggen bare er et navn. */
  verdi: string
}

export const taggNokkel = (navn: string) => `${TAGG_PREFIKS}${navn}`

/** Taggene i attributtene, sortert på navn. */
export function hentTagger(attributter: Attributter): Tagg[] {
  return Object.entries(attributter)
    .filter(([k]) => k.startsWith(TAGG_PREFIKS))
    .map(([k, v]) => ({ navn: k.slice(TAGG_PREFIKS.length), verdi: String(v ?? '') }))
    .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'))
}

export function taggerSomKart(attributter: Attributter): Record<string, string> {
  return Object.fromEntries(hentTagger(attributter).map((t) => [t.navn, t.verdi]))
}

/** «Alder: 34», eller bare «Ekspert» for en tagg uten verdi. */
export const taggTekst = (t: Tagg) => (t.verdi ? `${t.navn}: ${t.verdi}` : t.navn)

/** Teksten ved deltakerkoden på et sitat: koden, gruppen og demografien, som «P01, Nye brukere, Alder: 34». */
export function medDeltakerInfo(tekst: string, gruppe: string | null | undefined, tagger: Record<string, string> | undefined): string {
  const demografi = Object.entries(tagger ?? {}).map(([navn, verdi]) => taggTekst({ navn, verdi }))
  return [tekst, gruppe, ...demografi].filter(Boolean).join(', ')
}

/** Taggene til flere deltakere samlet (første verdi per navn vinner). */
export function samleTagger(deltakere: { attributter: Attributter }[]): Tagg[] {
  const kart = new Map<string, Tagg>()
  for (const d of deltakere) for (const t of hentTagger(d.attributter)) if (!kart.has(t.navn)) kart.set(t.navn, t)
  return [...kart.values()].sort((a, b) => a.navn.localeCompare(b.navn, 'nb'))
}
