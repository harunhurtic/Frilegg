// Datamodell for Frilegg.

export type Opphav = 'menneske' | 'ki'

export interface Sporbar {
  id: string
  opprettet: string
  endret: string
  opphav: Opphav
  slettet: boolean
}

export type KiPolicy = 'av' | 'kun_lokale' | 'ekstern_tillatt'

export interface Prosjekt extends Sporbar {
  navn: string
  forskningssporsmal: string
  metode: string
  kiPolicy: KiPolicy
  arkivert: boolean
}

export interface Deltaker extends Sporbar {
  prosjektId: string
  kode: string // f.eks. «P01»
  attributter: Record<string, string | number | boolean>
}

export type SesjonStatus = 'ra' | 'korrekturlest' | 'klar_for_analyse'

export interface Sesjon extends Sporbar {
  prosjektId: string
  deltakerIder: string[]
  dato: string
  moderator: string
  guide: string
  status: SesjonStatus
}

export interface Medie extends Sporbar {
  sesjonId: string
  filsti: string
  varighetSekunder: number
  hash: string
  type: 'video' | 'lyd'
}

/** Hvor teksten kommer fra: en opplastet fil, tekst skrevet inn i appen, eller transkribert av appen. */
export type TranskripsjonKilde = 'opplastet' | 'skrevet' | 'maskin' | 'tekstfil'

export interface Transkripsjon extends Sporbar {
  sesjonId: string
  medieId: string
  versjon: number
  kilde: TranskripsjonKilde
}

export interface Ytring extends Sporbar {
  transkripsjonId: string
  taler: string
  startSekund: number
  sluttSekund: number
  tekst: string
  /** Ordene med tid i opptaket. `ny`: lagt til ved retting, uten egen tid. */
  ordTidskoder: { ord: string; start: number; slutt: number; sikkerhet: number; ny?: boolean }[] | null
  markertUsikker: boolean
  /** Usann for tekst uten tidskoder: tidspunktet er da bare en plassholder, og vises ikke før man setter det. */
  tidSatt: boolean
}

export interface Kode extends Sporbar {
  prosjektId: string
  temaId: string | null
  navn: string
  farge: string
  posisjonX: number | null
  posisjonY: number | null
}

export type TemaStatus = 'initielt' | 'under_revisjon' | 'endelig' | 'forkastet'

/** En versjon av analysen: egne temaer, plassering av koder og notater. Kodene selv hører til transkripsjonen. */
export interface Analyse extends Sporbar {
  prosjektId: string
  navn: string
  beskrivelse: string
}

export interface Tema extends Sporbar {
  prosjektId: string
  overordnetTemaId: string | null
  navn: string
  beskrivelse: string
  status: TemaStatus
  posisjonX: number
  posisjonY: number
  /** Valgfri farge (tom = standardfarge) og ikonnøkkel fra ikonvalget. */
  farge: string
  ikon: string | null
}

export interface Sitat extends Sporbar {
  segmentId: string
  tekst: string
  renskeTekst: string
  deltakerId: string
  stjernemerket: boolean
}

export interface Memo extends Sporbar {
  prosjektId: string
  objektType: string
  objektId: string | null
  tekst: string
  forfatter: string
  posisjonX: number | null
  posisjonY: number | null
  /** Nøkkel fra notatfargene (tom = gul). */
  farge: string
}

export type FunnPrioritet = 'lav' | 'middels' | 'hoy' | 'kritisk'

/** Et tiltak under et funn: en kort tittel og en beskrivelse (så tittelen kan holdes kort). */
export interface Tiltak {
  tittel: string
  beskrivelse: string
}

export interface Funn extends Sporbar {
  prosjektId: string
  tittel: string
  innsikt: string
  kategori: string
  prioritet: FunnPrioritet
  anbefalinger: Tiltak[]
  /** Analyseversjonen funnet hører til. Slettes versjonen, slettes funnene den har. */
  analyseId: string
}

