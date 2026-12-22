// Eksport til PowerPoint: ett lysbilde per tema og undertema (beskrivelse og
// utvalgte sitater), pluss sammendrag, funn og metode. Fast layout, ingen malvalg.
// Lysbildene bygges først som en enkel modell, slik at samme innhold kan vises
// som forhåndsvisning i appen og skrives til en .pptx-fil.
import PptxGenJS from 'pptxgenjs'
import type { Rapportinnhold, RapportTema } from './rapport-modell'

const TITTEL_FARGE = '1F2937'
const TEKST_FARGE = '374151'

export interface Lysbilde {
  type: 'tittel' | 'innhold' | 'kapittel' | 'tekst' | 'tema' | 'funn'
  tittel: string
  undertittel?: string
  brodtekst?: string
  punkter?: string[]
  sitater?: string[]
}

function temaLysbilder(tema: RapportTema, nummer: string, overtittel?: string): Lysbilde[] {
  const meta = `${overtittel ? `Undertema av «${overtittel}» · ` : ''}${tema.antallUtdrag === 1 ? '1 sitat' : `${tema.antallUtdrag} sitater`} fra ${tema.antallDeltakere} deltaker(e)`
  const egen: Lysbilde = {
    type: 'tema',
    tittel: `${nummer} ${tema.navn}`,
    undertittel: meta,
    brodtekst: tema.beskrivelse.trim() || undefined,
    sitater: tema.sitater.slice(0, 3).map((s) => (s.referanse ? `«${s.tekst}» ${s.referanse}` : `«${s.tekst}»`)),
  }
  return [egen, ...tema.undertemaer.flatMap((u, i) => temaLysbilder(u, `${nummer}.${i + 1}`, tema.navn))]
}

/**
 * Lysbildene følger samme oppbygging som PDF-en (i liggende format): tittel, innhold, så hvert hovedkapittel med et eget kapittellysbilde og lysbilder under:
 * sammendrag, metode, funn (med temaene funnet bygger på), øvrige temaer, tiltak og vedlegg.
 */
export function byggLysbilder(innhold: Rapportinnhold): Lysbilde[] {
  const kapitler: { tittel: string; bilder: Lysbilde[] }[] = []
  kapitler.push({ tittel: 'Sammendrag', bilder: [{ type: 'tekst', tittel: 'Sammendrag', punkter: [innhold.sammendrag.innledning, ...innhold.sammendrag.punkter.map((p) => `${p.tittel}: ${p.tekst}`)] }] })
  if (innhold.metodetekst.length > 0) kapitler.push({ tittel: 'Metode og dokumentasjon', bilder: [{ type: 'tekst', tittel: 'Metode og dokumentasjon', punkter: innhold.metodetekst }] })
  if (innhold.funn.length > 0) {
    const bilder: Lysbilde[] = []
    innhold.funn.forEach((f, i) => {
      bilder.push({
        type: 'funn',
        tittel: `Funn ${i + 1}: ${f.tittel}`,
        undertittel: `${f.kategori ? `${f.kategori} · ` : ''}prioritet: ${f.prioritet} · ${f.antallDeltakere} deltaker(e)${f.temaer.length > 0 ? ` · bygger på: ${f.temaer.join(', ')}` : ''}`,
        brodtekst: f.innsikt,
        punkter: f.anbefalinger.length > 0 ? f.anbefalinger : undefined,
      })
      f.temaDetaljer.forEach((t, j) => bilder.push(...temaLysbilder(t, `${i + 1}.${j + 1}`)))
    })
    kapitler.push({ tittel: 'Funn', bilder })
  }
  if (innhold.temaer.length > 0) kapitler.push({ tittel: innhold.funn.length > 0 ? 'Øvrige temaer' : 'Temaer', bilder: innhold.temaer.flatMap((t, i) => temaLysbilder(t, String(i + 1))) })
  if (innhold.tiltak.length > 0) kapitler.push({ tittel: 'Tiltak', bilder: innhold.tiltak.map((tl) => ({ type: 'tekst' as const, tittel: `Tiltak – Funn ${tl.funnNummer}: ${tl.funnTittel}`, punkter: tl.punkter })) })
  if (innhold.vedleggTemaer.length > 0) kapitler.push({ tittel: 'Vedlegg: alle temaer', bilder: innhold.vedleggTemaer.flatMap((t, i) => temaLysbilder(t, String(i + 1))) })
  if (innhold.vedleggKodebok.length > 0) {
    kapitler.push({ tittel: 'Vedlegg: kodebok', bilder: [{ type: 'tekst', tittel: 'Vedlegg: kodebok', punkter: innhold.vedleggKodebok.map((k) => (k.definisjon ? `${k.navn}: ${k.definisjon}` : k.navn)) }] })
  }
  return [
    {
      type: 'tittel',
      tittel: innhold.metadata.prosjektNavn,
      undertittel: innhold.metadata.forskningssporsmal,
      brodtekst: `Versjon ${innhold.metadata.versjon ?? 1} · ${new Date(innhold.metadata.genereringsdato).toLocaleDateString('nb-NO')}`,
    },
    { type: 'innhold', tittel: 'Innhold', punkter: kapitler.map((k) => k.tittel) },
    // Hvert hovedkapittel åpnes med et eget lysbilde (unntatt sammendraget, som begynner rett etter innholdet).
    ...kapitler.flatMap((k) => (k.tittel === 'Sammendrag' ? k.bilder : [{ type: 'kapittel' as const, tittel: k.tittel }, ...k.bilder])),
  ]
}

/** Logoen: tolv avrundede firkanter i logoens tre farger (som på PDF-forsiden), tegnet som figurer. `hoyde` er i tommer. */
const LOGOFIRKANTER: { x: number; y: number; farge: string }[] = [
  ...[[0, 0], [74.4546, 0], [0, 74.4545], [74.4546, 74.4545]].map(([x, y]) => ({ x, y, farge: '573874' })),
  ...[[63.8182, 148.909], [21.2727, 223.364]].map(([x, y]) => ({ x, y, farge: '0B6259' })),
  ...[[191.273, 0], [265.727, 0], [191.273, 74.4545], [265.727, 74.4545]].map(([x, y]) => ({ x, y, farge: '224579' })),
  ...[[255.091, 148.909], [212.545, 223.364]].map(([x, y]) => ({ x, y, farge: '0B6259' })),
]

function tegnLogo(pptx: PptxGenJS, slide: PptxGenJS.Slide, x: number, y: number, hoyde: number): void {
  const skala = hoyde / 288
  for (const f of LOGOFIRKANTER) {
    slide.addShape(pptx.ShapeType.roundRect, { x: x + f.x * skala, y: y + f.y * skala, w: 63.8182 * skala, h: 63.8182 * skala, rectRadius: 0.15, fill: { color: f.farge }, line: { color: f.farge, width: 0 } })
  }
}

function skrivLysbilde(pptx: PptxGenJS, b: Lysbilde, prosjektNavn: string): void {
  const slide = pptx.addSlide()
  if (b.type === 'tittel') {
    // Logoen er liten og dempet over tittelen, med god luft ned til den.
    tegnLogo(pptx, slide, 0.5, 0.6, 0.55)
    slide.addText(b.tittel, { x: 0.5, y: 1.9, w: 9, h: 1, fontSize: 32, bold: true, color: TITTEL_FARGE })
    if (b.undertittel) slide.addText(b.undertittel, { x: 0.5, y: 3.0, w: 9, h: 1, fontSize: 16, color: TEKST_FARGE })
    if (b.brodtekst) slide.addText(b.brodtekst, { x: 0.5, y: 5.0, w: 9, h: 0.4, fontSize: 11, color: TEKST_FARGE })
    return
  }
  if (b.type === 'kapittel') {
    slide.addShape(pptx.ShapeType.rect, { x: 0.5, y: 2.5, w: 1.2, h: 0.06, fill: { color: LOGOFARGE_TEAL }, line: { color: LOGOFARGE_TEAL, width: 0 } })
    slide.addText(b.tittel, { x: 0.5, y: 2.7, w: 9, h: 1, fontSize: 32, bold: true, color: TITTEL_FARGE })
    bunntekst(pptx, slide, prosjektNavn)
    return
  }
  slide.addText(b.tittel, { x: 0.5, y: 0.35, w: 9, h: 0.7, fontSize: b.type === 'funn' ? 22 : 24, bold: true, color: TITTEL_FARGE })
  if (b.type === 'tekst' || b.type === 'innhold') {
    slide.addText(
      (b.punkter ?? []).map((p) => ({ text: p, options: { bullet: true, breakLine: true } })),
      { x: 0.5, y: 1.3, w: 9, h: 3.7, fontSize: 14, color: TEKST_FARGE },
    )
    bunntekst(pptx, slide, prosjektNavn)
    return
  }
  if (b.undertittel) slide.addText(b.undertittel, { x: 0.5, y: 1.0, w: 9, h: 0.4, fontSize: 12, color: TEKST_FARGE })
  if (b.brodtekst) slide.addText(b.brodtekst, { x: 0.5, y: 1.5, w: 9, h: b.type === 'funn' ? 1.3 : 1.5, fontSize: 14, color: TEKST_FARGE })
  if (b.type === 'tema' && b.sitater && b.sitater.length > 0) {
    slide.addText(b.sitater.join('\n\n'), { x: 0.5, y: 3.1, w: 9, h: 1.9, fontSize: 12, italic: true, color: TEKST_FARGE })
  }
  if (b.type === 'funn' && b.punkter) {
    slide.addText(
      [{ text: 'Tiltak', options: { bold: true, breakLine: true } }, ...b.punkter.map((a) => ({ text: a, options: { bullet: true, breakLine: true } }))],
      { x: 0.5, y: 3.0, w: 9, h: 2, fontSize: 12, color: TEKST_FARGE },
    )
  }
  bunntekst(pptx, slide, prosjektNavn)
}

const LOGOFARGE_TEAL = '0B6259'

/** Bunnteksten: den lille logoen og prosjektnavnet, som i bunnen av sidene i PDF-en. */
function bunntekst(pptx: PptxGenJS, slide: PptxGenJS.Slide, prosjektNavn: string): void {
  tegnLogo(pptx, slide, 0.5, 5.2, 0.22)
  slide.addText(prosjektNavn, { x: 0.85, y: 5.17, w: 6, h: 0.28, fontSize: 9, color: '6B7280' })
}

export async function genererRapportPptx(innhold: Rapportinnhold): Promise<Blob> {
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_16x9'
  pptx.author = 'Frilegg'
  pptx.title = `${innhold.metadata.prosjektNavn} — rapport`
  for (const b of byggLysbilder(innhold)) skrivLysbilde(pptx, b, innhold.metadata.prosjektNavn)
  const resultat = await pptx.write({ outputType: 'blob' })
  return resultat as Blob
}
