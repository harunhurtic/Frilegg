// «Foreslå temaer» kan startes fra flere steder (knappen i Analyse og valgmenyen på lerretet). Lerretet ber Analyse om å starte forslaget ved en hendelse,
// med koder forslaget skal begrenses til.
export const FORESLA_TEMAER = 'frilegg:foresla-temaer'

export interface ForeslaTemaerDetalj {
  /** Bare disse kodene tas med (kodene i de valgte temaene). */
  kodeIder: string[]
}

/** Huskes lokalt når forklaringen av «Foreslå temaer» og «Foreslå funn» er vist (og forslaget startet). */
export const FORKLART_TEMAER_NOKKEL = 'frilegg:temaforslag-forklart'
export const FORKLART_FUNN_NOKKEL = 'frilegg:funnforslag-forklart'
export const FORKLART_NOKLER = [FORKLART_TEMAER_NOKKEL, FORKLART_FUNN_NOKKEL]
