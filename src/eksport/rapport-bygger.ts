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
import { byggMetodeTekst, PRIORITETSREKKEFOLGE, type RapportFunn, type RapportMetadata, type RapportSammendrag, type RapportTema, type Rapportinnhold } from './rapport-modell'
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

export interface GrunnlagFunn extends Omit<RapportFunn, 'sitater' | 'temaDetaljer'> {
  id: string
  /** Foreslått av språkmodellen og ikke redigert siden. */
  kiForslag?: boolean
  /** Temaene funnet er koblet til, og sitatene som er koblet til det. */
  temaIder: string[]
  sitatIder: string[]
  sitater: { id: string; taler: string; gruppe: string | null; startSekund: number; harTid?: boolean; tagger?: Record<string, string>; renskeTekst: string }[]
}

export interface GrunnlagTema {
  id: string
  navn: string
  beskrivelse: string
  status: TemaStatus
  /** Foreslått av språkmodellen og ikke redigert siden. */
  kiForslag?: boolean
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
  kodebok: { navn: string }[]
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
  /** Alle temaene (med sitatene som er valgt) som vedlegg. */
  medTemaVedlegg?: boolean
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
        kiForslag: tema.opphav === 'ki',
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
      kiForslag: f.opphav === 'ki',
      tittel: f.tittel,
      innsikt: f.innsikt,
      kategori: f.kategori,
      prioritet: f.prioritet,
      antallDeltakere: deltakerAntallPerFunn.get(f.id) ?? 0,
      temaer: (temaerPerFunn.get(f.id) ?? []).map((t) => t.navn),
      temaIder: (temaerPerFunn.get(f.id) ?? []).map((t) => t.id),
      sitatIder: (sitaterPerFunn.get(f.id) ?? []).map((s) => s.id),
      sitater: (sitaterPerFunn.get(f.id) ?? []).map((s) => ({ id: s.id, taler: s.taler, gruppe: s.gruppe, startSekund: s.startSekund, harTid: s.harTid, tagger: s.tagger, renskeTekst: s.renskeTekst || s.tekst })),
      anbefalinger: f.anbefalinger.map(tiltakTekst),
    })),
    funnSitatIder: [...new Set([...sitaterPerFunn.values()].flatMap((liste) => liste.map((s) => s.id)))],
    grupper: await hentGrupper(prosjektId),
    taggNavn: [...(await hentTaggNavn(prosjektId)).keys()],
    kodebok: koder.map((k) => ({ navn: k.navn })),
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
    // «Skriv selv»: forskerens egen metodetekst står i rapporten i stedet for den automatiske.
    medMetode: false,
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
  const funnModus = valg.modus === 'funn'
  // Bygges rapporten av funnene, er sitatene de som er koblet til funnene; ellers de brukeren har valgt.
  const inkluderteSitater = new Set(funnModus ? grunnlag.funnSitatIder : valg.inkluderteSitater)
  const ekskluderteGrupper = new Set(valg.ekskluderteGrupper ?? [])
  const sitatvisning = valg.sitatvisning ?? STANDARD_SITATVISNING
  const temaPerId = new Map(grunnlag.temaer.map((t) => [t.id, t]))

  /** Temaet med sitatene som slipper gjennom, og undertemaene som er med. `brukt` samler id-ene til sitatene som står i treet. */
  function tre(t: GrunnlagTema, tillatt: (sitatId: string) => boolean, brukt: Set<string>, vist: Set<string>): RapportTema {
    vist.add(t.id)
    const sitater = t.sitater.filter((s) => tillatt(s.id) && !ekskluderteGrupper.has(s.gruppe ?? ''))
    for (const s of sitater) brukt.add(s.id)
    return {
      id: t.id,
      navn: t.navn,
      beskrivelse: t.beskrivelse,
      koder: t.koder,
      antallUtdrag: t.antallUtdrag,
      antallDeltakere: t.antallDeltakere,
      sitater: sitater.map((s) => ({ referanse: byggSitatReferanse(s, sitatvisning), tekst: s.tekst, fremhevet: s.fremhevet })),
      undertemaer: grunnlag.temaer
        .filter((u) => u.overordnetId === t.id && erTemaMed(grunnlag, valg, u.id))
        .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'))
        .map((u) => tre(u, tillatt, brukt, vist)),
    }
  }
  const medSitater = (id: string) => inkluderteSitater.has(id)
  const hovedtemaer = grunnlag.temaer
    .filter((t) => t.overordnetId === null && erTemaMed(grunnlag, valg, t.id))
    .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'))
  // Alle temaene som er med, til sammendraget.
  const alleTemaer = hovedtemaer.map((t) => tre(t, medSitater, new Set(), new Set()))

  // Funnene er fundamentet: tittel, beskrivelse og tiltak, og temaene funnet bygger på (med sitatene) under. Under «Velg selv» kan funn velges bort, og da følger
  // alt som hører til funnet (beskrivelse, tiltak og temaene som bare står under det) med.
  const ekskluderteFunn = new Set(funnModus ? [] : (valg.ekskluderteFunn ?? []))
  // Rangert etter viktighetsgrad (kritisk, høy, middels, lav); innen samme grad beholdes rekkefølgen funnene har fra før.
  const valgteFunn = valg.medFunn
    ? grunnlag.funn.filter((f) => !ekskluderteFunn.has(f.id)).sort((a, b) => PRIORITETSREKKEFOLGE.indexOf(a.prioritet) - PRIORITETSREKKEFOLGE.indexOf(b.prioritet))
    : []
  const vistUnderFunn = new Set<string>()
  const funn: RapportFunn[] = valgteFunn.map(({ id: _id, kiForslag: _ki, temaIder, sitatIder, ...f }) => {
    const lenket = temaIder.filter((id) => erTemaMed(grunnlag, valg, id))
    // Er både et tema og et undertema av det koblet til funnet, står undertemaet under temaet.
    const harForfader = (id: string) => {
      let overordnet = temaPerId.get(id)?.overordnetId ?? null
      const besokt = new Set<string>()
      while (overordnet && !besokt.has(overordnet)) {
        if (lenket.includes(overordnet)) return true
        besokt.add(overordnet)
        overordnet = temaPerId.get(overordnet)?.overordnetId ?? null
      }
      return false
    }
    const funnSitater = new Set(sitatIder)
    const tillatt = (id: string) => (funnModus ? funnSitater.has(id) : inkluderteSitater.has(id))
    const brukt = new Set<string>()
    const temaDetaljer = lenket
      .filter((id) => !harForfader(id) && temaPerId.has(id))
      .map((id) => tre(temaPerId.get(id)!, tillatt, brukt, vistUnderFunn))
      .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'))
    return {
      ...f,
      // Sitatene som er koblet til funnet, men ikke står under et av temaene.
      sitater: f.sitater.filter((s) => !brukt.has(s.id)).map((s) => ({ referanse: byggSitatReferanse(s, sitatvisning), renskeTekst: s.renskeTekst })),
      anbefalinger: valg.medTiltak ? f.anbefalinger : [],
      // Funnet bygger på temaene som står under det.
      temaer: temaDetaljer.length > 0 ? temaDetaljer.map((t) => t.navn) : f.temaer,
      temaDetaljer,
    }
  })

  // Temaer som ikke står under et funn: alle når rapporten ikke har funn; ellers de som ikke er brukt (og, når rapporten bygges av funn, bare de med sitater).
  const harSitater = (t: RapportTema): boolean => t.sitater.length > 0 || t.undertemaer.some(harSitater)
  // Hvor mange av temaene og funnene i rapporten som er foreslått av språkmodellen og ikke redigert, så metodeteksten kan si det.
  const synligeTemaIder = new Set<string>()
  const samleTemaIder = (t: RapportTema): void => {
    synligeTemaIder.add(t.id)
    t.undertemaer.forEach(samleTemaIder)
  }
  funn.forEach((f) => f.temaDetaljer.forEach(samleTemaIder))
  alleTemaer.forEach(samleTemaIder)
  const kiTemaer = [...synligeTemaIder].filter((id) => temaPerId.get(id)?.kiForslag).length
  const kiFunn = valgteFunn.filter((f) => f.kiForslag).length
  const ovrige = alleTemaer.filter((t) => !vistUnderFunn.has(t.id) && (funn.length === 0 ? true : harSitater(t)))
  return {
    metadata,
    sammendrag: byggSammendrag(metadata, alleTemaer, funn.length),
    // Antall datakilder og deltakere er et eget valg; metodeteksten tas bare med når den er skrevet (ingen plassholdertekst).
    metodetekst: byggMetodeTekst(metadata, { omfang: valg.medOmfang ?? true, metode: valg.medMetode, kiTemaer, kiFunn }),
    temaer: ovrige,
    funn,
    // Tiltakene også samlet i et eget kapittel (nummerert etter funnene i rapporten).
    tiltak: funn.flatMap((f, i) => (f.anbefalinger.length > 0 ? [{ funnNummer: i + 1, funnTittel: f.tittel, punkter: f.anbefalinger }] : [])),
    vedleggTemaer: valg.medTemaVedlegg ? alleTemaer : [],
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
export function byggSammendrag(metadata: RapportMetadata, temaer: RapportTema[], antallFunn = 0): RapportSammendrag {
  const antallTemaer = temaer.reduce((sum, t) => sum + 1 + tellUndertemaer(t), 0)
  const intervjuer = metadata.antallSesjoner === 1 ? '1 datakilde' : `${metadata.antallSesjoner} datakilder`
  const deltakere = metadata.antallDeltakere === 1 ? '1 deltaker' : `${metadata.antallDeltakere} deltakere`
  const innledning =
    temaer.length === 0
      ? `Rapporten bygger på ${intervjuer} med ${deltakere}. Ingen temaer er valgt til rapporten ennå.`
      : `Rapporten bygger på ${intervjuer} med ${deltakere} og oppsummerer ${antallTemaer === 1 ? 'ett tema' : `${antallTemaer} temaer`}, gruppert i ${temaer.length === 1 ? 'ett hovedtema' : `${temaer.length} hovedtemaer`}.`
  const funnsetning = antallFunn > 0 ? ` Funnene er rapportens hovedpunkter: ${antallFunn === 1 ? 'det' : `hvert av de ${antallFunn} funnene`} bygger på ett eller flere av temaene.` : ''
  return {
    innledning: innledning + funnsetning,
    punkter: temaer.map((t) => ({
      tittel: t.navn,
      tekst: t.beskrivelse.trim() ? forsteSetning(t.beskrivelse) : `${t.antallUtdrag === 1 ? '1 sitat' : `${t.antallUtdrag} sitater`} fra ${t.antallDeltakere === 1 ? '1 deltaker' : `${t.antallDeltakere} deltakere`}.`,
    })),
  }
}
