// Lesbar PDF-rapport, bygget automatisk av temaene: forside, sammendrag,
// ett kapittel per hovedtema med beskrivelse, koder og sitater, undertemaer som
// underkapitler, og så funn, metode og vedlegg. Layouten er fast (ingen
// malvalg). Standardfontene i jsPDF dekker norske tegn og «».
import { RAPPORTNAVN, GENERERT_AV } from './rapport-tekster'
import { jsPDF } from 'jspdf'
import type { Rapportinnhold, RapportTema } from './rapport-modell'

const MARG = 22
const SIDEBREDDE = 210
const SIDEHOYDE = 297
const TEKSTBREDDE = SIDEBREDDE - MARG * 2
const MORK: [number, number, number] = [31, 41, 55]
const GRAA: [number, number, number] = [107, 114, 128]
const BLAA: [number, number, number] = [11, 98, 89] // logoens teal (navnet er arvet fra en tidligere blå)
const LINJEHOYDE = 5.6

class Skriver {
  doc: jsPDF
  y = MARG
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

  overskrift(tekst: string, niva: 1 | 2 | 3, nummer?: string): void {
    const storrelse = niva === 1 ? 20 : niva === 2 ? 15 : 12.5
    const foran = niva === 1 ? 10 : 7
    this.sikreOpptil(foran + storrelse * 0.5 + 24) // overskrifter står aldri alene nederst på siden
    this.y += this.y > MARG ? foran : 0
    this.doc.setFont('helvetica', 'bold')
    this.doc.setFontSize(storrelse)
    this.doc.setTextColor(...MORK)
    const full = nummer ? `${nummer}  ${tekst}` : tekst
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

function skrivTema(s: Skriver, tema: RapportTema, nummer: string, niva: 1 | 2 | 3): void {
  s.overskrift(tema.navn, niva, nummer)
  if (tema.beskrivelse.trim()) s.tekst(tema.beskrivelse.trim())
  const meta = [`${tema.antallUtdrag === 1 ? '1 sitat' : `${tema.antallUtdrag} sitater`} fra ${tema.antallDeltakere === 1 ? '1 deltaker' : `${tema.antallDeltakere} deltakere`}`]
  if (tema.koder.length > 0) meta.push(`Koder: ${tema.koder.join(', ')}`)
  s.tekst(meta.join('  ·  '), { storrelse: 9.5, farge: GRAA, etter: 4 })
  for (const sitat of tema.sitater) s.sitat(sitat.tekst, sitat.referanse, sitat.fremhevet)
  tema.undertemaer.forEach((under, i) => skrivTema(s, under, `${nummer}.${i + 1}`, niva === 1 ? 2 : 3))
}

/** Bygger hele rapporten som en jsPDF-instans (brukes også av lerret-eksporten). */
export function byggRapportPdfDokument(innhold: Rapportinnhold): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  doc.setProperties({
    title: `${innhold.metadata.prosjektNavn} — rapport`,
    subject: innhold.metadata.forskningssporsmal,
    creator: 'Frilegg',
    keywords: 'kvalitativ analyse, temaer, sitater',
  })
  const s = new Skriver(doc)

  // Forside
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

  doc.addPage()
  s.y = MARG

  s.overskrift('Sammendrag', 1)
  s.tekst(innhold.sammendrag.innledning, { etter: 4 })
  for (const punkt of innhold.sammendrag.punkter) {
    s.sikreOpptil(14)
    s.tekst(punkt.tittel, { stil: 'bold', etter: 0 })
    s.tekst(punkt.tekst, { etter: 3, innrykk: 0 })
  }

  if (innhold.temaer.length > 0) {
    s.overskrift('Temaer', 1)
    innhold.temaer.forEach((tema, i) => {
      if (i > 0 && !s.ledig(70)) {
        doc.addPage()
        s.y = MARG
      }
      skrivTema(s, tema, String(i + 1), 2)
    })
  }

  if (innhold.funn.length > 0) {
    s.overskrift('Funn', 1)
    innhold.funn.forEach((funn, i) => {
      s.overskrift(`Funn ${i + 1}`, 3)
      s.tekst(funn.tittel, { storrelse: 11.5 })
      s.tekst(`${funn.kategori} · prioritet: ${funn.prioritet} · ${funn.antallDeltakere} deltaker(e)`, { storrelse: 9.5, farge: GRAA })
      s.tekst(funn.innsikt)
      for (const sitat of funn.sitater) s.sitat(sitat.renskeTekst, sitat.referanse, false)
    })
  }

  if (innhold.tiltak.length > 0) {
    s.overskrift('Tiltak', 1)
    for (const tl of innhold.tiltak) {
      s.overskrift(`Funn ${tl.funnNummer}: ${tl.funnTittel}`, 3)
      for (const a of tl.punkter) s.tekst(`•  ${a}`, { innrykk: 3, etter: 1 })
    }
  }

  if (innhold.metodetekst.length > 0) {
    s.overskrift('Metode og dokumentasjon', 1)
    for (const avsnitt of innhold.metodetekst) s.tekst(avsnitt)
  }

  if (innhold.vedleggKodebok.length > 0) {
    s.overskrift('Vedlegg: kodebok', 1)
    for (const kode of innhold.vedleggKodebok) {
      s.tekst(kode.navn, { stil: 'bold', etter: 0 })
      if (kode.definisjon) s.tekst(kode.definisjon, { etter: 3 })
    }
  }

  // Sidetall på alle sider unntatt forsiden.
  const antall = doc.getNumberOfPages()
  for (let i = 2; i <= antall; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...GRAA)
    doc.text(innhold.metadata.prosjektNavn, MARG, SIDEHOYDE - 12)
    doc.text(`Side ${i - 1} av ${antall - 1}`, SIDEBREDDE - MARG, SIDEHOYDE - 12, { align: 'right' })
  }
  return doc
}

export function genererRapportPdf(innhold: Rapportinnhold): Blob {
  return byggRapportPdfDokument(innhold).output('blob')
}
