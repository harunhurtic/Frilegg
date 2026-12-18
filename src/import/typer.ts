// Felles mellomformat alle transkripsjonstolkere (vtt, srt, docx, json)
// produserer, uavhengig av kildeformat. UI-et for forhåndsvisning og import
// jobber kun mot dette formatet.
export interface TolketOrd {
  ord: string
  start: number
  slutt: number
  sikkerhet: number
}

export interface TolketYtring {
  taler: string | null
  start: number
  slutt: number
  tekst: string
  ord: TolketOrd[] | null
}

export interface TolketTranskripsjon {
  /** Talere i den rekkefølgen de først opptrer, for forhåndsvisning/omdøping. */
  talere: string[]
  ytringer: TolketYtring[]
  /** Advarsler som vises i forhåndsvisningen, f.eks. manglende tidskoder. */
  advarsler: string[]
  harTidskoder: boolean
}

export class TolkingsFeil extends Error {}
