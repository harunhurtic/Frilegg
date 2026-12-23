// Eksport til PowerPoint, med samme oppbygging og innhold som rapporten (liggende lysbilder): tittel, innhold med lenker, sammendrag, metode, funn med
// temaene de bygger på, øvrige temaer, tiltak og vedlegg. Lysbildene bygges først som en modell med plasserte tekster og figurer, som både
// forhåndsvisningen i appen og .pptx-filen tegnes fra, så det man ser er det man får.
import PptxGenJS from 'pptxgenjs'
import { RAPPORTNAVN, GENERERT_AV } from './rapport-tekster'
import { LOGO_BREDDE, LOGO_FIRKANTER, LOGO_FIRKANT_STORRELSE, LOGO_HOYDE, logoPng } from './logo'
import { kapittel as kapittelFor, nummerertFunngrupper, type Rapportinnhold, type RapportTema } from './rapport-modell'

export const LYSBILDE_BREDDE = 10
export const LYSBILDE_HOYDE = 5.625
const SKRIFT = 'Arial'
const MORK = '1F2937'
const TEKST = '374151'
const GRAA = '6B7280'
const TEAL = '0B6259'
const BLAA_TEKST = '224579'

/** Et avsnitt i en tekst: vanlig, punkt eller sitat. Størrelser er i punkt. */
export interface Avsnitt {
  tekst: string
  punkt?: boolean
  fet?: boolean
  kursiv?: boolean
  farge?: string
  storrelse?: number
  /** Luft etter avsnittet, i punkt. */
  etter?: number
  /** Lenke til et lysbilde (nummerert fra 1). */
  lenkeTilSide?: number
  /** Overskrifter står ikke alene nederst på et lysbilde. */
  overskrift?: boolean
}

export interface TekstElement {
  type: 'tekst'
  x: number
  y: number
  w: number
  h: number
  avsnitt: Avsnitt[]
  storrelse: number
  farge: string
  /** Loddrett plassering i boksen. */
  loddrett?: 'topp' | 'midten' | 'bunn'
}

export interface FigurElement {
  type: 'figur'
  form: 'rekt'
  x: number
  y: number
  w: number
  h: number
  farge: string
}

/** Frilegg-logoen; `h` er høyden i tommer (bredden følger). */
export interface LogoElement {
  type: 'logo'
  x: number
  y: number
  h: number
}

export const logoBredde = (h: number): number => (h * LOGO_BREDDE) / LOGO_HOYDE

export type LysbildeElement = TekstElement | FigurElement | LogoElement

export interface Lysbilde {
  type: 'tittel' | 'innhold' | 'kapittel' | 'innhold-side'
  /** Tittelen som gjengis (for tilgjengelighet og tester). */
  tittel: string
  elementer: LysbildeElement[]
}

// ---------- Mål og sideombrekking ----------

const INNHOLD_X = 0.5
const INNHOLD_B = 9
const INNHOLD_TOPP = 1.2
const INNHOLD_BUNN = 5.0
const INNHOLD_H = INNHOLD_BUNN - INNHOLD_TOPP
/** Lysbilder uten egen tittel (kapitlet har tittelen på skillelysbildet) får mer plass til teksten. */
const INNHOLD_TOPP_UTEN_TITTEL = 0.6
const INNHOLD_H_UTEN_TITTEL = INNHOLD_BUNN - INNHOLD_TOPP_UTEN_TITTEL
const LINJEFAKTOR = 1.22
/** Gjennomsnittlig tegnbredde i forhold til skriftstørrelsen (litt romslig, så teksten aldri løper ut av boksen). */
const TEGNBREDDE = 0.53
const PUNKT_INNRYKK = 0.28

function linjerFor(a: Avsnitt, grunnstr: number, bredde: number): number {
  const str = a.storrelse ?? grunnstr
  const b = bredde - (a.punkt ? PUNKT_INNRYKK : 0)
  const tegnPerLinje = Math.max(8, Math.floor((b * 72) / (str * TEGNBREDDE * (a.fet ? 1.07 : 1))))
  let linjer = 0
  for (const del of a.tekst.split('\n')) linjer += Math.max(1, Math.ceil(del.length / tegnPerLinje))
  return linjer
}

function hoydeFor(a: Avsnitt, grunnstr: number, bredde: number): number {
  const str = a.storrelse ?? grunnstr
  return (linjerFor(a, grunnstr, bredde) * str * LINJEFAKTOR + (a.etter ?? 6)) / 72
}

/** Deler et langt avsnitt i to ved et mellomrom, slik at første del får plass i `plass` tommer. */
function delAvsnitt(a: Avsnitt, grunnstr: number, bredde: number, plass: number): [Avsnitt, Avsnitt] | null {
  const str = a.storrelse ?? grunnstr
  const linjerSomRommes = Math.floor((plass * 72 - 0) / (str * LINJEFAKTOR))
  if (linjerSomRommes < 2) return null
  const tegnPerLinje = Math.max(8, Math.floor(((bredde - (a.punkt ? PUNKT_INNRYKK : 0)) * 72) / (str * TEGNBREDDE * (a.fet ? 1.07 : 1))))
  const grense = linjerSomRommes * tegnPerLinje
  if (a.tekst.length <= grense) return null
  const snitt = a.tekst.lastIndexOf(' ', grense)
  if (snitt < tegnPerLinje) return null
  return [{ ...a, tekst: a.tekst.slice(0, snitt), etter: 0 }, { ...a, tekst: a.tekst.slice(snitt + 1), overskrift: false }]
}

/** Fordeler avsnitt på så mange lysbilder som trengs. Gir listene med avsnitt per lysbilde. */
export function fordelAvsnitt(avsnitt: Avsnitt[], grunnstr: number, bredde = INNHOLD_B, hoyde = INNHOLD_H): Avsnitt[][] {
  const sider: Avsnitt[][] = [[]]
  let brukt = 0
  const kopi = [...avsnitt]
  while (kopi.length > 0) {
    const a = kopi.shift()!
    const h = hoydeFor(a, grunnstr, bredde)
    // En overskrift trenger plass til de to første linjene av det som kommer etter.
    const neste = kopi[0]
    const trengerMer = a.overskrift && neste ? Math.min(hoydeFor(neste, grunnstr, bredde), (2 * (neste.storrelse ?? grunnstr) * LINJEFAKTOR) / 72) : 0
    if (brukt + h + trengerMer <= hoyde + 1e-6) {
      sider[sider.length - 1].push(a)
      brukt += h
      continue
    }
    const siden = sider[sider.length - 1]
    if (!a.overskrift && siden.length > 0) {
      const deler = delAvsnitt(a, grunnstr, bredde, hoyde - brukt)
      if (deler) {
        siden.push(deler[0])
        kopi.unshift(deler[1])
        sider.push([])
        brukt = 0
        continue
      }
    }
    if (siden.length === 0) {
      // Et avsnitt som ikke får plass selv på et tomt lysbilde: del det, ellers la det stå.
      const deler = delAvsnitt(a, grunnstr, bredde, hoyde)
      if (deler) {
        siden.push(deler[0])
        kopi.unshift(deler[1])
        sider.push([])
        brukt = 0
      } else {
        siden.push(a)
        sider.push([])
        brukt = 0
      }
      continue
    }
    sider.push([])
    brukt = 0
    kopi.unshift(a)
  }
  return sider.filter((s) => s.length > 0)
}

// ---------- Elementer som går igjen ----------

function logo(x: number, y: number, hoyde: number): LogoElement[] {
  return [{ type: 'logo', x, y, h: hoyde }]
}

function tekstEl(x: number, y: number, w: number, h: number, avsnitt: Avsnitt[], storrelse: number, farge = TEKST, loddrett?: 'topp' | 'midten' | 'bunn'): TekstElement {
  return { type: 'tekst', x, y, w, h, avsnitt, storrelse, farge, loddrett }
}

/** Bunnteksten: den lille logoen og prosjektnavnet til venstre, lysbildenummeret til høyre. */
function bunntekst(prosjektNavn: string, nr: number): LysbildeElement[] {
  return [...logo(0.5, 5.2, 0.22), tekstEl(0.85, 5.17, 6, 0.28, [{ tekst: prosjektNavn, etter: 0 }], 9, GRAA, 'midten'), tekstEl(8.5, 5.17, 1, 0.28, [{ tekst: String(nr), etter: 0 }], 9, GRAA, 'midten')]
}

function tittelEl(tekst: string): TekstElement {
  return tekstEl(INNHOLD_X, 0.35, INNHOLD_B, 0.7, [{ tekst, fet: true, etter: 0 }], tekst.length > 60 ? 18 : 24, MORK, 'midten')
}

// ---------- Innholdet, som avsnitt per kapittel ----------

function temaAvsnitt(tema: RapportTema, nummer: string, niva: number): Avsnitt[] {
  const ut: Avsnitt[] = [{ tekst: `${nummer}  ${tema.navn}`, fet: true, storrelse: niva === 0 ? 19 : 17, etter: 4, overskrift: true }]
  if (tema.beskrivelse.trim()) ut.push({ tekst: tema.beskrivelse.trim(), etter: 5 })
  const meta = [`${tema.antallUtdrag === 1 ? '1 sitat' : `${tema.antallUtdrag} sitater`} fra ${tema.antallDeltakere === 1 ? '1 deltaker' : `${tema.antallDeltakere} deltakere`}`]
  if (tema.koder.length > 0) meta.push(`Koder: ${tema.koder.join(', ')}`)
  ut.push({ tekst: meta.join('  ·  '), farge: GRAA, storrelse: 12, etter: 6 })
  for (const s of tema.sitater) {
    ut.push({ tekst: `«${s.tekst}»`, kursiv: true, etter: s.referanse ? 1 : 6 })
    if (s.referanse) ut.push({ tekst: s.referanse, farge: GRAA, storrelse: 12, etter: 6 })
  }
  tema.undertemaer.forEach((u, i) => ut.push(...temaAvsnitt(u, `${nummer}.${i + 1}`, niva + 1)))
  return ut
}

interface Seksjon {
  /** Overskriften på lysbildene (gjentas, med «forts.», når innholdet går over flere lysbilder). */
  tittel: string
  avsnitt: Avsnitt[]
  /** Oppføring i innholdsfortegnelsen. */
  oppforing?: string
  /** Gruppen seksjonen hører til (funnene er gruppert etter prioritet); gruppen åpnes med et eget lysbilde med tittel. */
  gruppe?: string
}

interface Kapittel {
  tittel: string
  /** Kapitler uten eget kapittellysbilde (sammendraget) begynner rett etter innholdet. */
  skillelysbilde: boolean
  seksjoner: Seksjon[]
  /** Undernivå i innholdsfortegnelsen: seksjonene vises som egne oppføringer. */
  underOppforinger: boolean
  /** Kort forklaring under tittelen på kapittellysbildet (samme tekst som i PDF-en). */
  intro?: string
}

/** Et kapittel med eget skillelysbilde og bare én seksjon med samme tittel gjentar ikke tittelen på lysbildene under. */
function utenTittel(k: Kapittel, s: Seksjon): boolean {
  return k.skillelysbilde && s.tittel === k.tittel
}

function byggKapitler(innhold: Rapportinnhold): Kapittel[] {
  const kapitler: Kapittel[] = []
  const sammendrag: Avsnitt[] = [{ tekst: innhold.sammendrag.innledning, etter: 8 }]
  for (const p of innhold.sammendrag.punkter) sammendrag.push({ tekst: p.tittel, fet: true, etter: 1, overskrift: true }, { tekst: p.tekst, etter: 6 })
  const sammendragTittel = kapittelFor(innhold, 'sammendrag').tittel
  kapitler.push({ tittel: sammendragTittel, skillelysbilde: false, underOppforinger: false, seksjoner: [{ tittel: sammendragTittel, avsnitt: sammendrag }] })

  if (innhold.metodetekst.length > 0) {
    const metodeTittel = kapittelFor(innhold, 'metode').tittel
    kapitler.push({ tittel: metodeTittel, skillelysbilde: true, underOppforinger: false, seksjoner: [{ tittel: metodeTittel, avsnitt: innhold.metodetekst.map((m) => ({ tekst: m, etter: 8 })) }] })
  }

  if (innhold.funn.length > 0) {
    const seksjoner: Seksjon[] = nummerertFunngrupper(innhold).flatMap((g) =>
      g.funn.map(({ funn: f, nummer }) => {
        const tittel = `Funn ${nummer}: ${f.tittel}`
        const a: Avsnitt[] = [{ tekst: [f.kategori, `${f.antallDeltakere} deltaker(e)`].filter(Boolean).join('  ·  '), farge: GRAA, storrelse: 13, etter: 6 }, { tekst: f.innsikt, etter: 6 }]
        if (f.temaer.length > 0) a.push({ tekst: `${f.temaer.length === 1 ? 'Bygger på temaet' : 'Bygger på temaene'}: ${f.temaer.join(', ')}`, farge: GRAA, storrelse: 13, etter: 8 })
        if (f.anbefalinger.length > 0) {
          a.push({ tekst: 'Tiltak', fet: true, etter: 3, overskrift: true })
          for (const t of f.anbefalinger) a.push({ tekst: t, punkt: true, etter: 3 })
        }
        for (const sitat of f.sitater) {
          a.push({ tekst: `«${sitat.renskeTekst}»`, kursiv: true, etter: sitat.referanse ? 1 : 6 })
          if (sitat.referanse) a.push({ tekst: sitat.referanse, farge: GRAA, storrelse: 12, etter: 6 })
        }
        f.temaDetaljer.forEach((t, j) => a.push(...temaAvsnitt(t, `${nummer}.${j + 1}`, 1)))
        return { tittel, avsnitt: a, oppforing: tittel, gruppe: g.tittelMedNr }
      }),
    )
    kapitler.push({ tittel: kapittelFor(innhold, 'funn').tittel, skillelysbilde: true, underOppforinger: true, seksjoner, intro: 'Hvert funn bygger på ett eller flere temaer. Temaene står under funnet, med beskrivelse og sitater.' })
  }

  if (innhold.temaer.length > 0) {
    const ovrige = kapittelFor(innhold, 'ovrige')
    kapitler.push({
      tittel: ovrige.tittel,
      skillelysbilde: true,
      underOppforinger: true,
      seksjoner: innhold.temaer.map((t, i) => ({ tittel: `${ovrige.nr}.${i + 1}  ${t.navn}`, avsnitt: temaAvsnitt(t, `${ovrige.nr}.${i + 1}`, 0).slice(1), oppforing: `${ovrige.nr}.${i + 1}  ${t.navn}` })),
    })
  }

  if (innhold.tiltak.length > 0) {
    const a: Avsnitt[] = []
    for (const tl of innhold.tiltak) {
      a.push({ tekst: `Funn ${tl.funnNummer}: ${tl.funnTittel}`, fet: true, etter: 3, overskrift: true })
      for (const p of tl.punkter) a.push({ tekst: p, punkt: true, etter: 3 })
      a[a.length - 1].etter = 10
    }
    const tiltakTittel = kapittelFor(innhold, 'tiltak').tittel
    kapitler.push({ tittel: tiltakTittel, skillelysbilde: true, underOppforinger: false, seksjoner: [{ tittel: tiltakTittel, avsnitt: a }] })
  }

  if (innhold.vedleggTemaer.length > 0) {
    const vedlegg = kapittelFor(innhold, 'vedleggTemaer')
    kapitler.push({
      tittel: vedlegg.tittel,
      skillelysbilde: true,
      underOppforinger: false,
      seksjoner: innhold.vedleggTemaer.map((t, i) => ({ tittel: `${vedlegg.nr}.${i + 1}  ${t.navn}`, avsnitt: temaAvsnitt(t, `${vedlegg.nr}.${i + 1}`, 0).slice(1) })),
    })
  }
  if (innhold.vedleggKodebok.length > 0) {
    const kodebokTittel = kapittelFor(innhold, 'vedleggKodebok').tittel
    kapitler.push({
      tittel: kodebokTittel,
      skillelysbilde: true,
      underOppforinger: false,
      seksjoner: [{ tittel: kodebokTittel, avsnitt: innhold.vedleggKodebok.map((k) => ({ tekst: k.navn, punkt: true, etter: 3 })) }],
    })
  }
  return kapitler
}

interface Oppforing {
  tekst: string
  niva: 1 | 2 | 3
  /** Lysbildet (fra 1) oppføringen peker til. */
  side: number
}

/**
 * Lysbildene følger samme oppbygging som PDF-en (liggende): tittel, innholdsfortegnelse (med lenker til lysbildene), så hvert hovedkapittel med et eget kapittellysbilde
 * og lysbilder under, med alt innholdet fra rapporten fordelt over så mange lysbilder som trengs.
 */
export function byggLysbilder(innhold: Rapportinnhold): Lysbilde[] {
  const kapitler = byggKapitler(innhold)
  const prosjektNavn = innhold.metadata.prosjektNavn

  // Innholdslysbildene kommer rett etter tittelen; hvor mange det blir avhenger bare av antall oppføringer.
  const oppforingstekster: { tekst: string; niva: 1 | 2 | 3 }[] = []
  for (const k of kapitler) {
    oppforingstekster.push({ tekst: k.tittel, niva: 1 })
    if (k.underOppforinger) {
      let forrigeGruppe: string | undefined
      for (const s of k.seksjoner) {
        if (s.gruppe && s.gruppe !== forrigeGruppe) oppforingstekster.push({ tekst: s.gruppe, niva: 2 })
        forrigeGruppe = s.gruppe
        if (s.oppforing) oppforingstekster.push({ tekst: s.oppforing, niva: s.gruppe ? 3 : 2 })
      }
    }
  }
  const lagInnholdsavsnitt = (liste: { tekst: string; niva: 1 | 2 | 3; side?: number }[]): Avsnitt[] =>
    liste.map((o) => ({ tekst: o.tekst, fet: o.niva === 1, punkt: o.niva === 3, storrelse: o.niva === 1 ? 15 : o.niva === 2 ? 14 : 13, etter: o.niva === 1 ? 5 : 3, lenkeTilSide: o.side }))
  const innholdSider = fordelAvsnitt(lagInnholdsavsnitt(oppforingstekster), 14).length

  // Så fordeles hvert kapittel, og lysbildenumrene (tittel = 1, innhold = 2…) deles ut.
  const oppforinger: Oppforing[] = []
  const kapittelSider: { kapittel: Kapittel; seksjonsSider: { seksjon: Seksjon; sider: Avsnitt[][] }[] }[] = []
  let nr = 1 + innholdSider // siste lysbilde som er delt ut
  for (const k of kapitler) {
    if (k.skillelysbilde) nr += 1
    // Kapitlet peker på skillelysbildet, eller (sammendraget) på det første innholdslysbildet.
    oppforinger.push({ tekst: k.tittel, niva: 1, side: k.skillelysbilde ? nr : nr + 1 })
    const seksjonsSider: { seksjon: Seksjon; sider: Avsnitt[][] }[] = []
    let forrigeGruppe: string | undefined
    for (const s of k.seksjoner) {
      // En ny prioritetsgruppe åpnes med et eget lysbilde med tittel.
      if (s.gruppe && s.gruppe !== forrigeGruppe) {
        oppforinger.push({ tekst: s.gruppe, niva: 2, side: nr + 1 })
        nr += 1
      }
      forrigeGruppe = s.gruppe
      const sider = fordelAvsnitt(s.avsnitt, 16, INNHOLD_B, utenTittel(k, s) ? INNHOLD_H_UTEN_TITTEL : INNHOLD_H)
      if (s.oppforing && k.underOppforinger) oppforinger.push({ tekst: s.oppforing, niva: s.gruppe ? 3 : 2, side: nr + 1 })
      nr += sider.length
      seksjonsSider.push({ seksjon: s, sider })
    }
    kapittelSider.push({ kapittel: k, seksjonsSider })
  }

  const bilder: Lysbilde[] = []
  // 1: tittel. Logoen er liten og dempet, med god luft ned til tittelen.
  const tittelEler: LysbildeElement[] = [
    ...logo(0.5, 0.6, 0.55),
    tekstEl(0.5, 1.9, 9, 1.1, [{ tekst: prosjektNavn, fet: true, etter: 0 }], prosjektNavn.length > 40 ? 26 : 32, MORK, 'midten'),
  ]
  if (innhold.metadata.forskningssporsmal) tittelEler.push(tekstEl(0.5, 3.1, 9, 1.1, [{ tekst: innhold.metadata.forskningssporsmal, etter: 0 }], 16, TEKST))
  // Som på forsiden av PDF-en: rapportnavnet og «generert av», med datoen.
  tittelEler.push(tekstEl(0.5, 4.25, 9, 0.4, [{ tekst: RAPPORTNAVN, fet: true, etter: 0 }], 14, BLAA_TEKST, 'midten'))
  tittelEler.push(tekstEl(0.5, 4.7, 9, 0.4, [{ tekst: `${GENERERT_AV} · ${new Date(innhold.metadata.genereringsdato).toLocaleDateString('nb-NO')}`, etter: 0 }], 11, GRAA, 'midten'))
  bilder.push({ type: 'tittel', tittel: prosjektNavn, elementer: tittelEler })

  // 2…: innholdsfortegnelsen, med lenke til hvert lysbilde.
  const innholdsavsnitt = lagInnholdsavsnitt(oppforinger.map((o) => ({ tekst: o.tekst, niva: o.niva, side: o.side })))
  fordelAvsnitt(innholdsavsnitt, 14).forEach((side, i) => {
    const n = bilder.length + 1
    bilder.push({
      type: 'innhold',
      tittel: 'Innhold',
      elementer: [tittelEl(i === 0 ? 'Innhold' : 'Innhold (forts.)'), tekstEl(INNHOLD_X, INNHOLD_TOPP, INNHOLD_B, INNHOLD_H, side, 14), ...bunntekst(prosjektNavn, n)],
    })
  })

  for (const { kapittel, seksjonsSider } of kapittelSider) {
    if (kapittel.skillelysbilde) {
      const n = bilder.length + 1
      bilder.push({
        type: 'kapittel',
        tittel: kapittel.tittel,
        elementer: [
          // Teksten står over linjen (nederst i boksen, så en tittel på to linjer vokser oppover).
          tekstEl(0.5, 1.6, 9, 1.2, [{ tekst: kapittel.tittel, fet: true, etter: 0 }], 32, MORK, 'bunn'),
          { type: 'figur', form: 'rekt', x: 0.5, y: 2.95, w: 1.2, h: 0.06, farge: TEAL },
          ...(kapittel.intro ? [tekstEl(0.5, 3.2, 9, 0.9, [{ tekst: kapittel.intro, etter: 0 }], 14, GRAA)] : []),
          ...bunntekst(prosjektNavn, n),
        ],
      })
    }
    let gruppeNa: string | undefined
    for (const { seksjon, sider } of seksjonsSider) {
      if (seksjon.gruppe && seksjon.gruppe !== gruppeNa) {
        const n = bilder.length + 1
        bilder.push({
          type: 'kapittel',
          tittel: seksjon.gruppe,
          elementer: [
            // Underkapittel av Funn: kapitlet står som liten tekst over («3. Funn»), og tittelen («3.1 Kritisk») er mindre enn kapitteltittelen.
            tekstEl(0.5, 1.0, 9, 0.4, [{ tekst: kapittel.tittel, etter: 0 }], 14, GRAA, 'bunn'),
            tekstEl(0.5, 1.6, 9, 1.2, [{ tekst: seksjon.gruppe, fet: true, etter: 0 }], 24, MORK, 'bunn'),
            { type: 'figur', form: 'rekt', x: 0.5, y: 2.95, w: 1.2, h: 0.06, farge: TEAL },
            ...bunntekst(prosjektNavn, n),
          ],
        })
      }
      gruppeNa = seksjon.gruppe
      sider.forEach((side, i) => {
        const n = bilder.length + 1
        bilder.push({
          type: 'innhold-side',
          tittel: seksjon.tittel,
          elementer: utenTittel(kapittel, seksjon)
            ? [tekstEl(INNHOLD_X, INNHOLD_TOPP_UTEN_TITTEL, INNHOLD_B, INNHOLD_H_UTEN_TITTEL, side, 16), ...bunntekst(prosjektNavn, n)]
            : [tittelEl(i === 0 ? seksjon.tittel : `${seksjon.tittel} (forts.)`), tekstEl(INNHOLD_X, INNHOLD_TOPP, INNHOLD_B, INNHOLD_H, side, 16), ...bunntekst(prosjektNavn, n)],
        })
      })
    }
  }
  return bilder
}

// ---------- Skriving til .pptx ----------

function skrivElement(pptx: PptxGenJS, slide: PptxGenJS.Slide, e: LysbildeElement, logoBilde: string | null): void {
  if (e.type === 'logo') {
    if (logoBilde) {
      slide.addImage({ data: logoBilde, x: e.x, y: e.y, w: logoBredde(e.h), h: e.h, altText: 'Frilegg' })
      return
    }
    // Uten lerret: enkle firkanter i logoens farger.
    const skala = e.h / LOGO_HOYDE
    for (const f of LOGO_FIRKANTER) slide.addShape(pptx.ShapeType.rect, { x: e.x + f.x * skala, y: e.y + f.y * skala, w: LOGO_FIRKANT_STORRELSE * skala, h: LOGO_FIRKANT_STORRELSE * skala, fill: { color: f.farge }, line: { color: f.farge, width: 0 } })
    return
  }
  if (e.type === 'figur') {
    slide.addShape(pptx.ShapeType.rect, { x: e.x, y: e.y, w: e.w, h: e.h, fill: { color: e.farge }, line: { color: e.farge, width: 0 } })
    return
  }
  const deler = e.avsnitt.map((a) => ({
    text: a.tekst,
    options: {
      breakLine: true,
      bullet: a.punkt ? { indent: 16 } : undefined,
      bold: a.fet,
      italic: a.kursiv,
      color: a.farge ?? e.farge,
      fontSize: a.storrelse ?? e.storrelse,
      fontFace: SKRIFT,
      paraSpaceAfter: a.etter ?? 6,
      hyperlink: a.lenkeTilSide ? { slide: a.lenkeTilSide, tooltip: a.tekst } : undefined,
    },
  }))
  slide.addText(deler, { x: e.x, y: e.y, w: e.w, h: e.h, margin: 0, valign: e.loddrett === 'midten' ? 'middle' : e.loddrett === 'bunn' ? 'bottom' : 'top', fit: 'none', fontFace: SKRIFT })
}

export async function genererRapportPptx(innhold: Rapportinnhold): Promise<Blob> {
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_16x9'
  pptx.author = 'Frilegg'
  pptx.title = `${innhold.metadata.prosjektNavn} — rapport`
  const logoBilde = logoPng()
  for (const b of byggLysbilder(innhold)) {
    const slide = pptx.addSlide()
    for (const e of b.elementer) skrivElement(pptx, slide, e, logoBilde)
  }
  const resultat = await pptx.write({ outputType: 'blob' })
  return resultat as Blob
}
