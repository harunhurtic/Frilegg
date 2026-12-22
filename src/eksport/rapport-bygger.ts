// Bygger rapporten automatisk ut fra temaene, sitatene og undertemaene som
// ligger i prosjektet. `hentRapportgrunnlag` leser alt fra databasen én gang;
// `byggRapportinnhold` er en ren funksjon som setter sammen innholdet ut fra
// brukerens valg (hvilke temaer og sitater som skal med), og brukes både til
// forhåndsvisningen og til alle eksportformatene.
import { tiltakTekst } from '../domain/tiltak'
import { hentProsjekt } from '../data/prosjekt-repo'
import { hentSesjoner } from '../data/sesjon-repo'
import { hentDeltakere, hentGrupper, hentTaggNavn } from '../data/deltaker-repo'
import { hentKoder } from '../data/kode-repo'
import { hentTemaer, hentTemaSegmentTellinger } from '../data/tema-repo'
import { hentFunn, hentTemaerPerFunn, hentDeltakerAntallPerFunn } from '../data/funn-repo'
import { hentSitaterForFunn, hentSitaterForProsjekt } from '../data/sitat-repo'
import { regnUtSegmentTellingerRekursivt, byggSitatReferanse, STANDARD_SITATVISNING, type Sitatvisning } from '../kart/kart-modell'
import { byggMetodeTekst, type RapportFunn, type RapportMetadata, type RapportSammendrag, type RapportTema, type Rapportinnhold } from './rapport-modell'
import type { TemaStatus } from '../domain/types'
import { hentTagger, taggTekst } from '../domain/tagger'

export interface GrunnlagSitat {
  id: string
  /** Deltakernavnet (taleren) og når i opptaket sitatet står; hvordan det vises under sitatet avgjøres av valgene. */
  taler: string
  startSekund: number
  /** Usann når utsagnet ikke har et tidspunkt (tekstfil), så tidspunktet ikke kan vises. */
  harTid?: boolean
  /** Taggene til deltakeren (navn → verdi). */
  tagger?: Record<string, string>
  tekst: string
  fremhevet: boolean
  /** Deltakerkoden (f.eks. P01), eller null. */
  deltaker: string | null
  /** Gruppen deltakeren er plassert i, eller null. */
  gruppe: string | null
}

export interface GrunnlagFunn extends Omit<RapportFunn, 'sitater'> {
  id: string
  sitater: { taler: string; gruppe: string | null; startSekund: number; harTid?: boolean; tagger?: Record<string, string>; renskeTekst: string }[]
}

export interface GrunnlagTema {
  id: string
  navn: string
  beskrivelse: string
  status: TemaStatus
  overordnetId: string | null
  koder: string[]
  antallUtdrag: number
  antallDeltakere: number
  sitater: GrunnlagSitat[]
}

export interface RapportGrunnlag {
  metadata: Omit<RapportMetadata, 'genereringsdato' | 'versjon'>
  temaer: GrunnlagTema[]
  funn: GrunnlagFunn[]
  /** Sitatene som er koblet til minst ett funn (brukes når rapporten bygges av funnene). */
  funnSitatIder: string[]
  /** Gruppene deltakerne er plassert i. */
  grupper: string[]
  /** Navnene på taggene som finnes (Alder, Kjønn …), til valget av hva som vises under sitatene. */
  taggNavn?: string[]
  kodebok: { navn: string; definisjon: string }[]
}

/** Brukerens valg i forhåndsvisningen. Alt er med som standard, bortsett fra sitater som ikke er fremhevet. */
export interface Rapportvalg {
  /** «funn»: sitatene i rapporten er de som er koblet til funnene. «manuelt»: man velger sitater og deler selv. */
  modus: 'funn' | 'manuelt'
  ekskluderteTemaer: string[]
  inkluderteSitater: string[]
  /** Funn som er valgt bort under «Velg selv» (tiltakene deres følger med). */
  ekskluderteFunn?: string[]
  medMetode: boolean
  /** «Innsiktsarbeid ble utført med X deltakere …»: eget valg, uavhengig av metodeteksten. */
  medOmfang: boolean
  medFunn: boolean
  medTiltak: boolean
  medKodebok: boolean
  /** Grupper som ikke skal ha sitater i rapporten. Tom streng betyr «uten gruppe». */
  ekskluderteGrupper: string[]
  /** Hva som vises under sitatene: deltakernavn, gruppe og tidspunkt. */
  sitatvisning: Sitatvisning
}

type DeltakerAttributter = { attributter: Record<string, string | number | boolean> }[]
const sorter = (a: string, b: string) => a.localeCompare(b, 'nb', { numeric: true })

/** Hvor mange deltakere som har hver demografi («Alder: 34»), slik det er lagt inn. */
export function tellFordeling(deltakere: DeltakerAttributter): { tekst: string; antall: number }[] {
  const demografi = new Map<string, number>()
  for (const d of deltakere) {
    for (const tagg of hentTagger(d.attributter)) demografi.set(taggTekst(tagg), (demografi.get(taggTekst(tagg)) ?? 0) + 1)
  }
  return [...demografi.entries()].sort(([a], [b]) => sorter(a, b)).map(([tekst, antall]) => ({ tekst, antall }))
}

/** Gruppene som faktisk er i bruk, sortert. */
export function listGrupper(deltakere: DeltakerAttributter): string[] {
  const grupper = new Set<string>()
  for (const d of deltakere) {
    const g = d.attributter.gruppe
    if (typeof g === 'string' && g) grupper.add(g)
  }
  return [...grupper].sort(sorter)
}

export async function hentRapportgrunnlag(prosjektId: string): Promise<RapportGrunnlag> {
  const [prosjekt, sesjoner, deltakere, koder, temaer, sitater, direkte, alleFunn] = await Promise.all([
    hentProsjekt(prosjektId),
    hentSesjoner(prosjektId),
    hentDeltakere(prosjektId),
    hentKoder(prosjektId),
    hentTemaer(prosjektId),
    hentSitaterForProsjekt(prosjektId),
    hentTemaSegmentTellinger(prosjektId),
    hentFunn(prosjektId),
  ])
  if (!prosjekt) throw new Error(`Fant ikke prosjekt ${prosjektId}`)
  const tellinger = regnUtSegmentTellingerRekursivt(temaer, direkte)

  const funnIder = alleFunn.map((f) => f.id)
  const [temaerPerFunn, deltakerAntallPerFunn] = await Promise.all([hentTemaerPerFunn(funnIder), hentDeltakerAntallPerFunn(funnIder)])
  const sitaterPerFunn = new Map(await Promise.all(alleFunn.map(async (f) => [f.id, await hentSitaterForFunn(f.id)] as const)))

  return {
    metadata: {
      prosjektNavn: prosjekt.navn,
      forskningssporsmal: prosjekt.forskningssporsmal,
      metodeBeskrivelse: prosjekt.metode,
      antallSesjoner: sesjoner.length,
      antallDeltakere: deltakere.length,
      fordeling: tellFordeling(deltakere),
      grupper: listGrupper(deltakere),
    },
    temaer: temaer.map((tema) => {
      const tellingen = tellinger.get(tema.id) ?? { totalt: 0, perDeltaker: {} }
      return {
        id: tema.id,
        navn: tema.navn,
        beskrivelse: tema.beskrivelse,
        status: tema.status,
        overordnetId: tema.overordnetTemaId,
        koder: koder.filter((k) => k.temaId === tema.id).map((k) => k.navn),
        antallUtdrag: tellingen.totalt,
        antallDeltakere: Object.keys(tellingen.perDeltaker).length,
        sitater: sitater
          .filter((s) => s.temaer.some((tk) => tk.id === tema.id))
          .map((s) => ({
            id: s.id,
            taler: s.taler,
            startSekund: s.startSekund,
            harTid: s.harTid,
            tagger: s.tagger,
            tekst: s.renskeTekst || s.tekst,
            fremhevet: s.stjernemerket,
            deltaker: s.deltakerKode,
            gruppe: s.gruppe,
          }))
          .sort((a, b) => Number(b.fremhevet) - Number(a.fremhevet)),
      }
    }),
    funn: alleFunn.map((f) => ({
      id: f.id,
      tittel: f.tittel,
      innsikt: f.innsikt,
      kategori: f.kategori,
      prioritet: f.prioritet,
      antallDeltakere: deltakerAntallPerFunn.get(f.id) ?? 0,
      temaer: (temaerPerFunn.get(f.id) ?? []).map((t) => t.navn),
      sitater: (sitaterPerFunn.get(f.id) ?? []).map((s) => ({ taler: s.taler, gruppe: s.gruppe, startSekund: s.startSekund, harTid: s.harTid, tagger: s.tagger, renskeTekst: s.renskeTekst || s.tekst })),
      anbefalinger: f.anbefalinger.map(tiltakTekst),
    })),
    funnSitatIder: [...new Set([...sitaterPerFunn.values()].flatMap((liste) => liste.map((s) => s.id)))],
    grupper: await hentGrupper(prosjektId),
    taggNavn: [...(await hentTaggNavn(prosjektId)).keys()],
    kodebok: koder.map((k) => ({ navn: k.navn, definisjon: k.definisjon })),
  }
}

/** Standardvalg: alle temaer (unntatt forkastede), alle sitater, alle valgfrie deler. */
export function standardValg(grunnlag: RapportGrunnlag): Rapportvalg {
  return {
    // Rapporten bygges fra funnene som standard; er det ingen funn ennå, forklares det i valgene, og man kan velge selv.
    modus: 'funn',
    ekskluderteTemaer: grunnlag.temaer.filter((t) => t.status === 'forkastet').map((t) => t.id),
    inkluderteSitater: grunnlag.temaer.flatMap((t) => t.sitater.map((s) => s.id)),
    ekskluderteFunn: [],
    medMetode: true,
    medOmfang: true,
    medFunn: grunnlag.funn.length > 0,
    medTiltak: grunnlag.funn.some((f) => f.anbefalinger.length > 0),
    medKodebok: false,
    ekskluderteGrupper: [],
    sitatvisning: { ...STANDARD_SITATVISNING },
  }
}

/**
 * Valgene rapporten faktisk bygges etter. Når rapporten bygges fra funn, er alt med (funn, tiltak, deltakere og analyse, kodebok) og
 * sitatene vises som standard; det kan ikke endres der (man endrer i Funn). Bare under «Velg selv» gjelder det man har valgt.
 */
export function valgForBygging(grunnlag: RapportGrunnlag, valg: Rapportvalg): Rapportvalg {
  if (valg.modus !== 'funn') return valg
  const standard = standardValg(grunnlag)
  return { ...valg, ekskluderteTemaer: standard.ekskluderteTemaer, medOmfang: true, medFunn: standard.medFunn, medTiltak: standard.medTiltak, medKodebok: true, ekskluderteGrupper: [], sitatvisning: { ...STANDARD_SITATVISNING } }
}

/** Et tema er med når hverken det selv eller noen av overtemaene er valgt bort. */
export function erTemaMed(grunnlag: RapportGrunnlag, valg: Rapportvalg, temaId: string): boolean {
  const ekskludert = new Set(valg.ekskluderteTemaer)
  let gjeldende = grunnlag.temaer.find((t) => t.id === temaId)
  const besokt = new Set<string>()
  while (gjeldende && !besokt.has(gjeldende.id)) {
    if (ekskludert.has(gjeldende.id)) return false
    besokt.add(gjeldende.id)
    const overordnet: string | null = gjeldende.overordnetId
    gjeldende = overordnet ? grunnlag.temaer.find((t) => t.id === overordnet) : undefined
  }
  return true
}

export function byggRapportinnhold(grunnlag: RapportGrunnlag, valg: Rapportvalg, versjon: number | null, dato = new Date()): Rapportinnhold {
  const metadata: RapportMetadata = { ...grunnlag.metadata, genereringsdato: dato.toISOString(), versjon }
  // Bygges rapporten av funnene, er sitatene de som er koblet til funnene; ellers de brukeren har valgt.
  const inkluderteSitater = new Set(valg.modus === 'funn' ? grunnlag.funnSitatIder : valg.inkluderteSitater)
  const ekskluderteGrupper = new Set(valg.ekskluderteGrupper ?? [])
  const sitatvisning = valg.sitatvisning ?? STANDARD_SITATVISNING

  function bygg(overordnetId: string | null): RapportTema[] {
    return grunnlag.temaer
      .filter((t) => t.overordnetId === overordnetId && erTemaMed(grunnlag, valg, t.id))
      .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'))
      .map((t) => ({
        id: t.id,
        navn: t.navn,
        beskrivelse: t.beskrivelse,
        koder: t.koder,
        antallUtdrag: t.antallUtdrag,
        antallDeltakere: t.antallDeltakere,
        sitater: t.sitater.filter((s) => inkluderteSitater.has(s.id) && !ekskluderteGrupper.has(s.gruppe ?? '')).map((s) => ({ referanse: byggSitatReferanse(s, sitatvisning), tekst: s.tekst, fremhevet: s.fremhevet })),
        undertemaer: bygg(t.id),
      }))
  }

  const temaer = bygg(null)
  // Under «Velg selv» kan enkelte funn velges bort; tiltakene følger funnene som er med (og nummereres etter dem).
  const ekskluderteFunn = new Set(valg.modus === 'funn' ? [] : (valg.ekskluderteFunn ?? []))
  const valgteFunn = grunnlag.funn.filter((f) => !ekskluderteFunn.has(f.id))
  return {
    metadata,
    sammendrag: byggSammendrag(metadata, temaer),
    // Antall datakilder og deltakere er et eget valg; metodeteksten tas bare med når den er skrevet (ingen plassholdertekst).
    metodetekst: byggMetodeTekst(metadata, { omfang: valg.medOmfang ?? true, metode: valg.medMetode }),
    temaer,
    funn: valg.medFunn ? valgteFunn.map(({ id: _id, ...f }) => ({ ...f, sitater: f.sitater.map((s) => ({ referanse: byggSitatReferanse(s, sitatvisning), renskeTekst: s.renskeTekst })) })) : [],
    tiltak: valg.medTiltak
      ? valgteFunn.flatMap((f, i) => (f.anbefalinger.length > 0 ? [{ funnNummer: i + 1, funnTittel: f.tittel, punkter: f.anbefalinger }] : []))
      : [],
    vedleggKodebok: valg.medKodebok ? grunnlag.kodebok : [],
  }
}

function forsteSetning(tekst: string): string {
  const treff = tekst.trim().match(/^[^.!?]*[.!?]/)
  return (treff?.[0] ?? tekst).trim()
}

function tellUndertemaer(t: RapportTema): number {
  return t.undertemaer.reduce((sum, u) => sum + 1 + tellUndertemaer(u), 0)
}

/** Sammendraget settes sammen av temaene: en kort innledning og ett punkt per hovedtema. */
export function byggSammendrag(metadata: RapportMetadata, temaer: RapportTema[]): RapportSammendrag {
  const antallTemaer = temaer.reduce((sum, t) => sum + 1 + tellUndertemaer(t), 0)
  const intervjuer = metadata.antallSesjoner === 1 ? '1 datakilde' : `${metadata.antallSesjoner} datakilder`
  const deltakere = metadata.antallDeltakere === 1 ? '1 deltaker' : `${metadata.antallDeltakere} deltakere`
  const innledning =
    temaer.length === 0
      ? `Rapporten bygger på ${intervjuer} med ${deltakere}. Ingen temaer er valgt til rapporten ennå.`
      : `Rapporten bygger på ${intervjuer} med ${deltakere} og oppsummerer ${antallTemaer === 1 ? 'ett tema' : `${antallTemaer} temaer`}, gruppert i ${temaer.length === 1 ? 'ett hovedtema' : `${temaer.length} hovedtemaer`}.`
  return {
    innledning,
    punkter: temaer.map((t) => ({
      tittel: t.navn,
      tekst: t.beskrivelse.trim() ? forsteSetning(t.beskrivelse) : `${t.antallUtdrag === 1 ? '1 sitat' : `${t.antallUtdrag} sitater`} fra ${t.antallDeltakere === 1 ? '1 deltaker' : `${t.antallDeltakere} deltakere`}.`,
    })),
  }
}
