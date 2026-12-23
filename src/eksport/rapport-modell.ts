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
  /** Sitater som er koblet til funnet, men som ikke står under et av temaene under (de står under temaene). */
  sitater: { referanse: string; renskeTekst: string }[]
  /** Tiltakene som «Tittel: beskrivelse»; tom når tiltak er valgt bort. */
  anbefalinger: string[]
  /** Temaene funnet bygger på, med beskrivelse og sitater (står under funnet i rapporten). */
  temaDetaljer: RapportTema[]
}

/** Tiltakene til ett funn, samlet i et eget kapittel (de står også under funnet). */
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
  /** Temaer som ikke står under et funn (hele temalisten når rapporten ikke har funn). */
  temaer: RapportTema[]
  /** Funnene er fundamentet i rapporten: tittel, beskrivelse, tiltak og temaene med sitater under hvert funn. */
  funn: RapportFunn[]
  /** Tiltakene samlet i et eget kapittel etter temaene (tom når tiltak er valgt bort). */
  tiltak: RapportTiltak[]
  /** Alle temaene som vedlegg (når det er valgt). */
  vedleggTemaer: RapportTema[]
  vedleggKodebok: { navn: string }[]
}

/** «Brukere», «Ledere og Alder: 34» med «og» før den siste. */
function oppramsing(deler: string[]): string {
  return deler.length <= 1 ? (deler[0] ?? '') : `${deler.slice(0, -1).join(', ')} og ${deler[deler.length - 1]}`
}

/** Metodeavsnittet: som standard den automatiske teksten (hvem som er med, fordelt på det som er lagt inn av grupper og demografi); med `metode` (valget «Skriv selv») forskerens egen tekst i stedet. */
export function byggMetodeTekst(metadata: RapportMetadata, valg: { omfang?: boolean; metode?: boolean; kiTemaer?: number; kiFunn?: number } = {}): string[] {
  const linjer: string[] = []
  // Skriver forskeren teksten selv («Skriv selv»), er det den som står i rapporten i stedet for den automatiske teksten.
  // Ellers er deltakerne og dataene et eget valg, uavhengig av om metoden er beskrevet.
  const egenTekst = (valg.metode ?? false) ? metadata.metodeBeskrivelse.trim() : ''
  if (egenTekst) linjer.push(egenTekst)
  else if (valg.omfang ?? true) {
    const deltakere = metadata.antallDeltakere === 1 ? '1 deltaker' : `${metadata.antallDeltakere} deltakere`
    const fordeling = (metadata.fordeling ?? []).filter((f) => f.antall > 0)
    const hvorav = fordeling.length > 0 ? `, hvor ${oppramsing(fordeling.map((f) => `${f.antall} var ${f.tekst}`))}` : ''
    const grupper = (metadata.grupper ?? []).filter(Boolean)
    const gruppert = grupper.length > 0 ? ` Deltakerne ble gruppert etter ${oppramsing(grupper)}.` : ''
    linjer.push(`Innsiktsarbeid ble utført med ${deltakere}${hvorav}.${gruppert} Data er kodet og analysert med Frilegg.no.`)
  }
  // Er noe av innholdet foreslått av språkmodellen og ikke redigert, sier rapporten det, uansett hva som ellers er valgt.
  const ki = kiSetning(valg.kiTemaer ?? 0, valg.kiFunn ?? 0)
  if (ki) linjer.push(ki)
  return linjer
}

/** «x temaer og y funn er foreslått av en språkmodell som kjører lokalt i Frilegg, og er ikke redigert av forskeren.» Tom når ingenting er uredigert KI-forslag. */
export function kiSetning(temaer: number, funn: number): string {
  if (temaer + funn === 0) return ''
  const deler = [temaer > 0 ? (temaer === 1 ? '1 tema' : `${temaer} temaer`) : '', funn > 0 ? (funn === 1 ? '1 funn' : `${funn} funn`) : ''].filter(Boolean)
  return `${deler.join(' og ')} er foreslått av en språkmodell (KI) som kjører lokalt i Frilegg.no, og er ikke redigert av forskeren. KI-forslag kan inneholde feil og må leses kritisk.`
}

/** Funnene er rangert etter viktighetsgrad i rapportene: kritisk først, så høy, middels og lav. */
export const PRIORITETSREKKEFOLGE: FunnPrioritet[] = ['kritisk', 'hoy', 'middels', 'lav']

export const PRIORITETSTITTEL: Record<FunnPrioritet, string> = {
  kritisk: 'Kritisk',
  hoy: 'Høy',
  middels: 'Middels',
  lav: 'Lav',
}

export interface FunnGruppe {
  prioritet: FunnPrioritet
  tittel: string
  /** Funnene i gruppen, med nummeret de har i rapporten (nummereringen går gjennom alle gruppene). */
  funn: { funn: RapportFunn; nummer: number }[]
}

/** Deler funnene (som allerede står sortert etter prioritet) i grupper med egen tittel («Kritisk», «Høy», «Middels», «Lav»: at det er prioritet sier seg selv under Funn); grupper uten funn utelates. */
export function gruppertEtterPrioritet(funn: RapportFunn[]): FunnGruppe[] {
  return PRIORITETSREKKEFOLGE.map((prioritet) => ({
    prioritet,
    tittel: PRIORITETSTITTEL[prioritet],
    funn: funn.flatMap((f, i) => (f.prioritet === prioritet ? [{ funn: f, nummer: i + 1 }] : [])),
  })).filter((g) => g.funn.length > 0)
}

export type KapittelId = 'sammendrag' | 'metode' | 'funn' | 'ovrige' | 'tiltak' | 'vedleggTemaer' | 'vedleggKodebok'

export interface RapportKapittel {
  id: KapittelId
  nr: number
  /** Navnet uten nummer («Funn»). */
  navn: string
  /** Tittelen med nummer («3. Funn»), slik den står overalt i rapporten (forhåndsvisning, PDF, PowerPoint, HTML og Markdown). */
  tittel: string
}

/** Hovedkapitlene i rapporten, nummerert fortløpende i den rekkefølgen de står. Kapitler som ikke er med, får ikke nummer. */
export function rapportKapitler(innhold: Rapportinnhold): RapportKapittel[] {
  const navn: [KapittelId, string][] = [['sammendrag', 'Sammendrag']]
  if (innhold.metodetekst.length > 0) navn.push(['metode', 'Metode og dokumentasjon'])
  if (innhold.funn.length > 0) navn.push(['funn', 'Funn'])
  if (innhold.temaer.length > 0) navn.push(['ovrige', innhold.funn.length > 0 ? 'Øvrige temaer' : 'Temaer'])
  if (innhold.tiltak.length > 0) navn.push(['tiltak', 'Tiltak'])
  if (innhold.vedleggTemaer.length > 0) navn.push(['vedleggTemaer', 'Vedlegg: alle temaer'])
  if (innhold.vedleggKodebok.length > 0) navn.push(['vedleggKodebok', 'Vedlegg: kodebok'])
  return navn.map(([id, n], i) => ({ id, nr: i + 1, navn: n, tittel: `${i + 1}. ${n}` }))
}

/** Kapittelet med gitt id (det må være med i rapporten). */
export function kapittel(innhold: Rapportinnhold, id: KapittelId): RapportKapittel {
  const k = rapportKapitler(innhold).find((x) => x.id === id)
  if (!k) throw new Error(`Kapittelet ${id} er ikke med i rapporten`)
  return k
}

/** Funngruppene med nummer som underkapitler av Funn («3.1 Kritisk»); nummeret er `nr`, tittelen med nummer er `tittelMedNr`. */
export function nummerertFunngrupper(innhold: Rapportinnhold): (FunnGruppe & { nr: string; tittelMedNr: string })[] {
  if (innhold.funn.length === 0) return []
  const funnNr = kapittel(innhold, 'funn').nr
  return gruppertEtterPrioritet(innhold.funn).map((g, i) => ({ ...g, nr: `${funnNr}.${i + 1}`, tittelMedNr: `${funnNr}.${i + 1} ${g.tittel}` }))
}
