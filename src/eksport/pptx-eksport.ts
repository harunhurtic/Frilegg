// Eksport til PowerPoint: ett lysbilde per tema og undertema (beskrivelse og
// utvalgte sitater), pluss sammendrag, funn og metode. Fast layout, ingen malvalg.
// Lysbildene bygges først som en enkel modell, slik at samme innhold kan vises
// som forhåndsvisning i appen og skrives til en .pptx-fil.
import PptxGenJS from 'pptxgenjs'
import type { Rapportinnhold, RapportTema } from './rapport-modell'

const TITTEL_FARGE = '1F2937'
const TEKST_FARGE = '374151'

export interface Lysbilde {
  type: 'tittel' | 'tekst' | 'tema' | 'funn'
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

export function byggLysbilder(innhold: Rapportinnhold): Lysbilde[] {
  const bilder: Lysbilde[] = [
    {
      type: 'tittel',
      tittel: innhold.metadata.prosjektNavn,
      undertittel: innhold.metadata.forskningssporsmal,
      brodtekst: `Versjon ${innhold.metadata.versjon ?? 1} · ${new Date(innhold.metadata.genereringsdato).toLocaleDateString('nb-NO')}`,
    },
    { type: 'tekst', tittel: 'Sammendrag', punkter: [innhold.sammendrag.innledning, ...innhold.sammendrag.punkter.map((p) => `${p.tittel}: ${p.tekst}`)] },
  ]
  // Funnene er fundamentet: ett lysbilde for hvert funn (med tiltak), og så lysbilder for temaene funnet bygger på.
  innhold.funn.forEach((f, i) => {
    bilder.push({
      type: 'funn',
      tittel: `Funn ${i + 1}: ${f.tittel}`,
      undertittel: `${f.kategori} · prioritet: ${f.prioritet} · ${f.antallDeltakere} deltaker(e)`,
      brodtekst: f.innsikt,
      punkter: f.anbefalinger.length > 0 ? f.anbefalinger : undefined,
    })
    f.temaDetaljer.forEach((t, j) => bilder.push(...temaLysbilder(t, `${i + 1}.${j + 1}`)))
  })
  bilder.push(...innhold.temaer.flatMap((t, i) => temaLysbilder(t, String(i + 1))))
  if (innhold.metodetekst.length > 0) bilder.push({ type: 'tekst', tittel: 'Metode', punkter: innhold.metodetekst })
  return bilder
}

function skrivLysbilde(pptx: PptxGenJS, b: Lysbilde): void {
  const slide = pptx.addSlide()
  if (b.type === 'tittel') {
    slide.addText(b.tittel, { x: 0.5, y: 1.5, w: 9, h: 1, fontSize: 32, bold: true, color: TITTEL_FARGE })
    if (b.undertittel) slide.addText(b.undertittel, { x: 0.5, y: 2.6, w: 9, h: 1, fontSize: 16, color: TEKST_FARGE })
    if (b.brodtekst) slide.addText(b.brodtekst, { x: 0.5, y: 5, w: 9, h: 0.5, fontSize: 11, color: TEKST_FARGE })
    return
  }
  slide.addText(b.tittel, { x: 0.5, y: 0.35, w: 9, h: 0.7, fontSize: b.type === 'funn' ? 22 : 24, bold: true, color: TITTEL_FARGE })
  if (b.type === 'tekst') {
    slide.addText(
      (b.punkter ?? []).map((p) => ({ text: p, options: { bullet: true, breakLine: true } })),
      { x: 0.5, y: 1.3, w: 9, h: 5.5, fontSize: 14, color: TEKST_FARGE },
    )
    return
  }
  if (b.undertittel) slide.addText(b.undertittel, { x: 0.5, y: 1.0, w: 9, h: 0.4, fontSize: 12, color: TEKST_FARGE })
  if (b.brodtekst) slide.addText(b.brodtekst, { x: 0.5, y: 1.5, w: 9, h: b.type === 'funn' ? 1.3 : 1.5, fontSize: 14, color: TEKST_FARGE })
  if (b.type === 'tema' && b.sitater && b.sitater.length > 0) {
    slide.addText(b.sitater.join('\n\n'), { x: 0.5, y: 3.1, w: 9, h: 3.2, fontSize: 12, italic: true, color: TEKST_FARGE })
  }
  if (b.type === 'funn' && b.punkter) {
    slide.addText(
      [{ text: 'Tiltak', options: { bold: true, breakLine: true } }, ...b.punkter.map((a) => ({ text: a, options: { bullet: true, breakLine: true } }))],
      { x: 0.5, y: 3.0, w: 9, h: 3, fontSize: 12, color: TEKST_FARGE },
    )
  }
}

export async function genererRapportPptx(innhold: Rapportinnhold): Promise<Blob> {
  const pptx = new PptxGenJS()
  pptx.author = 'Frilegg'
  pptx.title = `${innhold.metadata.prosjektNavn} — rapport`
  for (const b of byggLysbilder(innhold)) skrivLysbilde(pptx, b)
  const resultat = await pptx.write({ outputType: 'blob' })
  return resultat as Blob
}
