// Nøytral, format-uavhengig representasjon av en rapport:
// bygges én gang fra databasen (`rapport-bygger.ts`) og rendres deretter til
// pdf, pptx, Markdown og HTML uten at hver eksportform må kjenne datamodellen.
import type { FunnPrioritet } from '../domain/types'

export interface RapportMetadata {
  prosjektNavn: string
  forskningssporsmal: string
  metodeBeskrivelse: string
  antallSesjoner: number
  antallDeltakere: number
  /** Hvor mange deltakere som har hver demografi («Alder: 34»), slik det faktisk er lagt inn. */
  fordeling?: { tekst: string; antall: number }[]
  /** Gruppene som er opprettet og i bruk («Brukere», «Ledere»). */
  grupper?: string[]
  genereringsdato: string
  /** Null i forhåndsvisningen; satt først når rapporten faktisk lastes ned. */
  versjon: number | null
}

export interface RapportSitat {
  referanse: string
  tekst: string
  fremhevet: boolean
}

export interface RapportTema {
  id: string
  navn: string
  beskrivelse: string
  koder: string[]
  antallUtdrag: number
  antallDeltakere: number
  sitater: RapportSitat[]
  undertemaer: RapportTema[]
}

export interface RapportFunn {
  tittel: string
  innsikt: string
  kategori: string
  prioritet: FunnPrioritet
  antallDeltakere: number
  temaer: string[]
  sitater: { referanse: string; renskeTekst: string }[]
  anbefalinger: string[]
}

/** Tiltakene til ett funn; «Funn 1» osv. gjør det tydelig hvilket funn tiltakene hører til. */
export interface RapportTiltak {
  funnNummer: number
  funnTittel: string
  punkter: string[]
}

export interface RapportSammendrag {
  innledning: string
  /** Ett punkt per hovedtema, med temaets beskrivelse. */
  punkter: { tittel: string; tekst: string }[]
}

export interface Rapportinnhold {
  metadata: RapportMetadata
  sammendrag: RapportSammendrag
  /** Tom når metodeavsnittet er valgt bort. */
  metodetekst: string[]
  temaer: RapportTema[]
  funn: RapportFunn[]
  /** Egen del av rapporten, adskilt fra funnene. */
  tiltak: RapportTiltak[]
  vedleggKodebok: { navn: string; definisjon: string }[]
}

/** «Brukere», «Ledere og Alder: 34» med «og» før den siste. */
function oppramsing(deler: string[]): string {
  return deler.length <= 1 ? (deler[0] ?? '') : `${deler.slice(0, -1).join(', ')} og ${deler[deler.length - 1]}`
}

/** Det automatiske metodeavsnittet: hvem som er med (fordelt på det som er lagt inn av grupper og demografi), og metode. Er metoden ikke beskrevet, tas ikke avsnittet med i rapporten (se byggRapportinnhold). */
export function byggMetodeTekst(metadata: RapportMetadata, valg: { omfang?: boolean; metode?: boolean } = {}): string[] {
  const linjer: string[] = []
  // Deltakerne og dataene er et eget valg, uavhengig av om metoden er beskrevet. Selve metodeteksten tas bare med når den er skrevet.
  if (valg.omfang ?? true) {
    const deltakere = metadata.antallDeltakere === 1 ? '1 deltaker' : `${metadata.antallDeltakere} deltakere`
    const fordeling = (metadata.fordeling ?? []).filter((f) => f.antall > 0)
    const hvorav = fordeling.length > 0 ? `, hvor ${oppramsing(fordeling.map((f) => `${f.antall} var ${f.tekst}`))}` : ''
    const grupper = (metadata.grupper ?? []).filter(Boolean)
    const gruppert = grupper.length > 0 ? ` Deltakerne ble gruppert etter ${oppramsing(grupper)}.` : ''
    linjer.push(`Innsiktsarbeid ble utført med ${deltakere}${hvorav}.${gruppert} Data er kodet og analysert med Frilegg.no.`)
  }
  if ((valg.metode ?? true) && metadata.metodeBeskrivelse.trim()) linjer.push(metadata.metodeBeskrivelse.trim())
  return linjer
}
