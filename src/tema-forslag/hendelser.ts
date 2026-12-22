// «Foreslå temaer» kan startes fra flere steder (knappen i Analyse og valgmenyen på lerretet). Lerretet ber Analyse om å starte forslaget ved en hendelse,
// med koder forslaget skal begrenses til.
export const FORESLA_TEMAER = 'frilegg:foresla-temaer'

export interface ForeslaTemaerDetalj {
  /** Bare disse kodene tas med (kodene i de valgte temaene). */
  kodeIder: string[]
}

