// Lesbar PDF-rapport, bygget automatisk av temaene: forside, sammendrag,
// ett kapittel per hovedtema med beskrivelse, koder og sitater, undertemaer som
// underkapitler, og så funn, metode og vedlegg. Layouten er fast (ingen
// malvalg). Standardfontene i jsPDF dekker norske tegn og «».
import { RAPPORTNAVN, GENERERT_AV } from './rapport-tekster'
import { jsPDF } from 'jspdf'
import { kapittel as kapittelFor, nummerertFunngrupper, type Rapportinnhold, type RapportTema } from './rapport-modell'

const MARG = 22
const SIDEBREDDE = 210
const SIDEHOYDE = 297
const TEKSTBREDDE = SIDEBREDDE - MARG * 2
const MORK: [number, number, number] = [31, 41, 55]
const GRAA: [number, number, number] = [107, 114, 128]
const BLAA: [number, number, number] = [11, 98, 89] // logoens teal (navnet er arvet fra en tidligere blå)
const LINJEHOYDE = 5.6

export interface Oppforing {
  tekst: string
  /** 1 = hoveddel (Sammendrag, Temaer, Funn …), 2 = hovedtema eller prioritetsgruppe, 3 = funn. */
  niva: 1 | 2 | 3
  /** Sidens nummer i dokumentet (forsiden er side 1). */
  side: number
}

/** Logoen (de tolv avrundede firkantene i logoens tre farger), tegnet som flater så den blir skarp i PDF-en. `hoyde` er i mm. */
const LOGOFIRKANTER: { x: number; y: number; farge: [number, number, number] }[] = [
  ...[[0, 0], [74.4546, 0], [0, 74.4545], [74.4546, 74.4545]].map(([x, y]) => ({ x, y, farge: [87, 56, 116] as [number, number, number] })),
  ...[[63.8182, 148.909], [21.2727, 223.364]].map(([x, y]) => ({ x, y, farge: [11, 98, 89] as [number, number, number] })),
  ...[[191.273, 0], [265.727, 0], [191.273, 74.4545], [265.727, 74.4545]].map(([x, y]) => ({ x, y, farge: [34, 69, 121] as [number, number, number] })),
  ...[[255.091, 148.909], [212.545, 223.364]].map(([x, y]) => ({ x, y, farge: [11, 98, 89] as [number, number, number] })),
]

function tegnLogo(doc: jsPDF, x: number, y: number, hoyde: number): void {
  const skala = hoyde / 288
  for (const f of LOGOFIRKANTER) {
    doc.setFillColor(...f.farge)
    doc.roundedRect(x + f.x * skala, y + f.y * skala, 63.8182 * skala, 63.8182 * skala, 10.6364 * skala, 10.6364 * skala, 'F')
  }
}

class Skriver {
  doc: jsPDF
  y = MARG
  oppforinger: Oppforing[] = []
  constructor(doc: jsPDF) {
    this.doc = doc
  }

  ledig(hoyde: number): boolean {
    return this.y + hoyde <= SIDEHOYDE - MARG
  }

  sikreOpptil(hoyde: number): void {
    if (!this.ledig(hoyde)) {
      this.doc.addPage()
      this.y = MARG
    }
  }

  tekst(tekst: string, opts: { storrelse?: number; stil?: 'normal' | 'bold' | 'italic'; farge?: [number, number, number]; innrykk?: number; etter?: number } = {}): void {
    const { storrelse = 11, stil = 'normal', farge = MORK, innrykk = 0, etter = 2 } = opts
    this.doc.setFont('helvetica', stil)
    this.doc.setFontSize(storrelse)
    this.doc.setTextColor(...farge)
    const hoyde = (storrelse * 0.5) + 0.8
    const linjer = this.doc.splitTextToSize(tekst, TEKSTBREDDE - innrykk) as string[]
    for (const linje of linjer) {
      this.sikreOpptil(hoyde)
      this.doc.text(linje, MARG + innrykk, this.y)
      this.y += hoyde
    }
    this.y += etter
  }

  /** Tar med en overskrift i innholdsfortegnelsen, på siden vi står på nå. */
  registrer(tekst: string, niva: 1 | 2 | 3): void {
    this.oppforinger.push({ tekst, niva, side: this.doc.getNumberOfPages() })
  }

  overskrift(tekst: string, niva: 1 | 2 | 3 | 4, nummer?: string): void {
    const storrelse = niva === 1 ? 20 : niva === 2 ? 15 : niva === 3 ? 12.5 : 11.5
    const foran = niva === 1 ? 10 : 7
    this.sikreOpptil(foran + storrelse * 0.5 + 24) // overskrifter står aldri alene nederst på siden
    this.y += this.y > MARG ? foran : 0
    this.doc.setFont('helvetica', 'bold')
    this.doc.setFontSize(storrelse)
    this.doc.setTextColor(...MORK)
    const full = nummer ? `${nummer}  ${tekst}` : tekst
    if (niva === 1 || (niva === 2 && nummer)) this.registrer(full, niva)
    const linjer = this.doc.splitTextToSize(full, TEKSTBREDDE) as string[]
    for (const linje of linjer) {
      this.doc.text(linje, MARG, this.y)
      this.y += storrelse * 0.5 + 1
    }
    if (niva === 1) {
      this.doc.setDrawColor(...BLAA)
      this.doc.setLineWidth(0.7)
      this.doc.line(MARG, this.y - 3, MARG + 32, this.y - 3)
    }
    this.y += 3
  }

  sitat(tekst: string, referanse: string, fremhevet: boolean): void {
    this.doc.setFont('helvetica', 'italic')
    this.doc.setFontSize(11)
    const linjer = this.doc.splitTextToSize(`«${tekst}»`, TEKSTBREDDE - 10) as string[]
    const hoyde = linjer.length * LINJEHOYDE + 6
    this.sikreOpptil(Math.min(hoyde, 40))
    const start = this.y - 3.8
    this.doc.setTextColor(...MORK)
    for (const linje of linjer) {
      this.sikreOpptil(LINJEHOYDE)
      this.doc.text(linje, MARG + 8, this.y)
      this.y += LINJEHOYDE
    }
    this.doc.setDrawColor(...(fremhevet ? BLAA : GRAA))
    this.doc.setLineWidth(fremhevet ? 1.2 : 0.6)
    this.doc.line(MARG + 3, start, MARG + 3, this.y - 3.2)
    if (referanse) {
      this.doc.setFont('helvetica', 'normal')
      this.doc.setFontSize(9)
      this.doc.setTextColor(...GRAA)
      this.doc.text(referanse, MARG + 8, this.y)
      this.y += 7
    } else {
      this.y += 3
    }
  }
}

function skrivTema(s: Skriver, tema: RapportTema, nummer: string, niva: 1 | 2 | 3 | 4): void {
  s.overskrift(tema.navn, niva, nummer)
  if (tema.beskrivelse.trim()) s.tekst(tema.beskrivelse.trim())
  const meta = [`${tema.antallUtdrag === 1 ? '1 sitat' : `${tema.antallUtdrag} sitater`} fra ${tema.antallDeltakere === 1 ? '1 deltaker' : `${tema.antallDeltakere} deltakere`}`]
  if (tema.koder.length > 0) meta.push(`Koder: ${tema.koder.join(', ')}`)
  s.tekst(meta.join('  ·  '), { storrelse: 9.5, farge: GRAA, etter: 4 })
  for (const sitat of tema.sitater) s.sitat(sitat.tekst, sitat.referanse, sitat.fremhevet)
  tema.undertemaer.forEach((under, i) => skrivTema(s, under, `${nummer}.${i + 1}`, niva === 1 ? 2 : niva === 2 ? 3 : niva))
}

/** Så mange linjer rommer en side med innholdsfortegnelse. */
const OPPFORINGER_PER_SIDE = 32

/** Bygger hele rapporten som en jsPDF-instans (brukes også av lerret-eksporten): forside, innholdsfortegnelse på egen side, og så rapporten. */
export function byggRapportPdfDokument(innhold: Rapportinnhold): jsPDF {
  const forste = bygg(innhold, 1)
  const sider = Math.max(1, Math.ceil(forste.oppforinger.length / OPPFORINGER_PER_SIDE))
  // Trengs mer enn én side til innholdsfortegnelsen, bygges rapporten på nytt med nok sider satt av, så sidetallene stemmer.
  const { doc, oppforinger } = sider === 1 ? forste : bygg(innhold, sider)
  skrivInnholdsfortegnelse(doc, oppforinger, sider)
  // Sidetall på alle sider unntatt forsiden.
  const antall = doc.getNumberOfPages()
  for (let i = 2; i <= antall; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...GRAA)
    tegnLogo(doc, MARG, SIDEHOYDE - 15.4, 4.5)
    doc.text(innhold.metadata.prosjektNavn, MARG + 7, SIDEHOYDE - 12)
    doc.text(`Side ${i - 1} av ${antall - 1}`, SIDEBREDDE - MARG, SIDEHOYDE - 12, { align: 'right' })
  }
  return doc
}

/** Innholdsfortegnelsen på siden(e) rett etter forsiden: overskriftene med sidetall (som i sidetallene nederst). */
function skrivInnholdsfortegnelse(doc: jsPDF, oppforinger: Oppforing[], sider: number): void {
  for (let side = 0; side < sider; side++) {
    doc.setPage(2 + side)
    let y = MARG + 4
    if (side === 0) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(20)
      doc.setTextColor(...MORK)
      doc.text('Innhold', MARG, y + 6)
      doc.setDrawColor(...BLAA)
      doc.setLineWidth(0.7)
      doc.line(MARG, y + 10, MARG + 32, y + 10)
      y += 24
    }
    for (const o of oppforinger.slice(side * OPPFORINGER_PER_SIDE, (side + 1) * OPPFORINGER_PER_SIDE)) {
      const hoveddel = o.niva === 1
      const innrykk = o.niva === 1 ? 0 : o.niva === 2 ? 6 : 12
      y += hoveddel ? 2 : 0
      doc.setFont('helvetica', hoveddel ? 'bold' : 'normal')
      doc.setFontSize(hoveddel ? 11.5 : 10.5)
      doc.setTextColor(...MORK)
      const tekst = doc.splitTextToSize(o.tekst, TEKSTBREDDE - innrykk - 14)[0] as string
      doc.text(tekst, MARG + innrykk, y)
      // Hele linjen er en lenke til siden overskriften står på.
      doc.link(MARG, y - 5, TEKSTBREDDE, 7, { pageNumber: o.side })
      const sidetall = String(o.side - 1)
      doc.text(sidetall, SIDEBREDDE - MARG, y, { align: 'right' })
      // Prikker mellom teksten og sidetallet.
      const start = MARG + innrykk + doc.getTextWidth(tekst) + 2
      const slutt = SIDEBREDDE - MARG - doc.getTextWidth(sidetall) - 2
      if (slutt > start) {
        doc.setDrawColor(...GRAA)
        doc.setLineWidth(0.2)
        doc.setLineDashPattern([0.4, 1.2], 0)
        doc.line(start, y - 0.6, slutt, y - 0.6)
        doc.setLineDashPattern([], 0)
      }
      y += 7
    }
  }
}

function bygg(innhold: Rapportinnhold, tocSider: number): { doc: jsPDF; oppforinger: Oppforing[] } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  doc.setProperties({
    title: `${innhold.metadata.prosjektNavn} — rapport`,
    subject: innhold.metadata.forskningssporsmal,
    creator: 'Frilegg',
    keywords: 'kvalitativ analyse, temaer, sitater',
  })
  const s = new Skriver(doc)

  // Forside
  // Logoen over tittelen: liten og dempet, med god luft ned til tittelen.
  tegnLogo(doc, MARG, 42, 11)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(28)
  doc.setTextColor(...MORK)
  const tittel = doc.splitTextToSize(innhold.metadata.prosjektNavn, TEKSTBREDDE) as string[]
  doc.text(tittel, MARG, 85)
  let y = 85 + tittel.length * 12
  doc.setDrawColor(...BLAA)
  doc.setLineWidth(1)
  doc.line(MARG, y, MARG + 40, y)
  y += 12
  if (innhold.metadata.forskningssporsmal) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(14)
    const sporsmal = doc.splitTextToSize(innhold.metadata.forskningssporsmal, TEKSTBREDDE) as string[]
    doc.text(sporsmal, MARG, y)
    y += sporsmal.length * 7
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...BLAA)
  doc.text(RAPPORTNAVN, MARG, SIDEHOYDE - 42)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...GRAA)
  doc.text(
    `${GENERERT_AV} · ${new Date(innhold.metadata.genereringsdato).toLocaleDateString('nb-NO')}`,
    MARG,
    SIDEHOYDE - 34,
  )

  // Innholdsfortegnelsen får egne sider rett etter forsiden (skrives til slutt, når sidetallene er kjent); rapporten begynner etter dem.
  for (let i = 0; i < tocSider; i++) doc.addPage()
  doc.addPage()
  s.y = MARG

  // Hvert hovedkapittel (sammendrag, metode, funn, temaer, tiltak, vedlegg) begynner på en ny side.
  const kapittel = (tittelen: string) => {
    if (s.y > MARG + 0.5) {
      doc.addPage()
      s.y = MARG
    }
    s.overskrift(tittelen, 1)
  }

  s.overskrift(kapittelFor(innhold, 'sammendrag').tittel, 1)
  s.tekst(innhold.sammendrag.innledning, { etter: 4 })
  for (const punkt of innhold.sammendrag.punkter) {
    s.sikreOpptil(14)
    s.tekst(punkt.tittel, { stil: 'bold', etter: 0 })
    s.tekst(punkt.tekst, { etter: 3, innrykk: 0 })
  }

  // Metode og dokumentasjon kommer rett etter sammendraget.
  if (innhold.metodetekst.length > 0) {
    kapittel(kapittelFor(innhold, 'metode').tittel)
    for (const avsnitt of innhold.metodetekst) s.tekst(avsnitt)
  }

  // Funnene er fundamentet i rapporten: tittel, beskrivelse og tiltak, og temaene funnet bygger på (med sitater) under hvert funn.
  if (innhold.funn.length > 0) {
    kapittel(kapittelFor(innhold, 'funn').tittel)
    s.tekst('Hvert funn bygger på ett eller flere temaer. Temaene står under funnet, med beskrivelse og sitater.', { storrelse: 10, farge: GRAA, etter: 4 })
    // Funnene er rangert etter viktighetsgrad, med en egen tittel for hver (Kritisk, Høy, Middels og Lav).
    let forste = true
    for (const gruppe of nummerertFunngrupper(innhold)) {
      s.overskrift(gruppe.tittelMedNr, 2)
      s.registrer(gruppe.tittelMedNr, 2)
      for (const { funn, nummer } of gruppe.funn) {
        if (!forste && !s.ledig(70)) {
          doc.addPage()
          s.y = MARG
        }
        forste = false
        s.overskrift(`Funn ${nummer}: ${funn.tittel}`, 3)
        s.registrer(`Funn ${nummer}: ${funn.tittel}`, 3)
        s.tekst(`${funn.kategori ? `${funn.kategori} · ` : ''}${funn.antallDeltakere} deltaker(e)`, { storrelse: 9.5, farge: GRAA })
        s.tekst(funn.innsikt)
        if (funn.temaer.length > 0) s.tekst(`Bygger på ${funn.temaer.length === 1 ? 'temaet' : 'temaene'}: ${funn.temaer.join(', ')}`, { storrelse: 10, stil: 'italic', farge: GRAA })
        if (funn.anbefalinger.length > 0) {
          s.tekst('Tiltak', { stil: 'bold', etter: 1 })
          for (const a of funn.anbefalinger) s.tekst(`•  ${a}`, { innrykk: 3, etter: 1 })
        }
        for (const sitat of funn.sitater) s.sitat(sitat.renskeTekst, sitat.referanse, false)
        funn.temaDetaljer.forEach((tema, j) => skrivTema(s, tema, `${nummer}.${j + 1}`, 4))
      }
    }
  }

  if (innhold.temaer.length > 0) {
    const ovrige = kapittelFor(innhold, 'ovrige')
    kapittel(ovrige.tittel)
    innhold.temaer.forEach((tema, i) => {
      if (i > 0 && !s.ledig(70)) {
        doc.addPage()
        s.y = MARG
      }
      skrivTema(s, tema, `${ovrige.nr}.${i + 1}`, 2)
    })
  }

  // Tiltakene også samlet i et eget kapittel (de står også under hvert funn).
  if (innhold.tiltak.length > 0) {
    kapittel(kapittelFor(innhold, 'tiltak').tittel)
    for (const tl of innhold.tiltak) {
      s.overskrift(`Funn ${tl.funnNummer}: ${tl.funnTittel}`, 3)
      for (const a of tl.punkter) s.tekst(`•  ${a}`, { innrykk: 3, etter: 1 })
    }
  }

  if (innhold.vedleggTemaer.length > 0) {
    const vedlegg = kapittelFor(innhold, 'vedleggTemaer')
    kapittel(vedlegg.tittel)
    innhold.vedleggTemaer.forEach((tema, i) => {
      if (i > 0 && !s.ledig(70)) {
        doc.addPage()
        s.y = MARG
      }
      skrivTema(s, tema, `${vedlegg.nr}.${i + 1}`, 2)
    })
  }

  if (innhold.vedleggKodebok.length > 0) {
    kapittel(kapittelFor(innhold, 'vedleggKodebok').tittel)
    for (const kode of innhold.vedleggKodebok) {
      s.tekst(kode.navn, { etter: 2 })
    }
  }

  return { doc, oppforinger: s.oppforinger }
}

export function genererRapportPdf(innhold: Rapportinnhold): Blob {
  return byggRapportPdfDokument(innhold).output('blob')
}
