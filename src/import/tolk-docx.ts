import { unzipSync, strFromU8 } from 'fflate'
import type { TolketTranskripsjon, TolketYtring } from './typer'
import { tolkTekst } from './tolk-tekst'

// Microsoft Teams sin transkripsjonseksport (.docx) legger hver ytring i ett
// avsnitt: «Navn<linjeskift>t:mm(:ss)<linjeskift>Tekst». Teams gir bare
// starttidspunkt per ytring (ikke slutt), så sluttiden settes til neste
// ytrings start, og den siste ytringens lengde anslås fra ordtelling
// (~2,5 ord/sekund). Vanlige Word-dokumenter uten dette
// mønsteret behandles som ren tekst (hvert avsnitt er ett utsagn, «Navn: tekst»
// gir en taler), uten tidskoder; brukeren kan tidfeste manuelt i editoren.
const TEAMS_LINJE = /^(.+?)[ \t]+(\d{1,2}:\d{2}(?::\d{2})?)\s*\n([\s\S]+)$/

function docxTidTilSekunder(tid: string): number {
  const deler = tid.split(':').map(Number)
  if (deler.length === 3) return deler[0] * 3600 + deler[1] * 60 + deler[2]
  return deler[0] * 60 + deler[1]
}

function hentAvsnittstekster(dokumentXml: string): string[] {
  const avsnitt = dokumentXml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? []
  return avsnitt.map((p) => {
    const medLinjeskift = p
      .replace(/<w:tab\s*\/>/g, '\t')
      .replace(/<w:br\s*\/>/g, '\n')
      .replace(/<w:p\s*\/>|<w:p>/g, '')
    const tekstbiter = [...medLinjeskift.matchAll(/<w:t[^>]*>(.*?)<\/w:t>/g)].map((m) =>
      m[1]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'"),
    )
    // Linjeskift (<w:br/>) ligger utenfor <w:t>-elementene i XML-et, så vi må
    // beholde rekkefølgen — enklest ved å gå gjennom hele avsnittet på nytt
    // og plukke tekst- og skiftmarkører i dokumentrekkefølge.
    const rekkefolge = [...medLinjeskift.matchAll(/<w:t[^>]*>.*?<\/w:t>|\n|\t/g)].map((m) =>
      m[0].startsWith('<w:t') ? undefined : m[0],
    )
    let tekstIndeks = 0
    const deler: string[] = []
    for (const del of rekkefolge) {
      if (del === undefined) {
        deler.push(tekstbiter[tekstIndeks] ?? '')
        tekstIndeks++
      } else {
        deler.push(del)
      }
    }
    return deler.join('').trim()
  })
}

export async function tolkDocx(fil: ArrayBuffer): Promise<TolketTranskripsjon> {
  const filer = unzipSync(new Uint8Array(fil))
  const dokumentXmlBytes = filer['word/document.xml']
  if (!dokumentXmlBytes) {
    throw new Error('Fant ikke word/document.xml i .docx-filen. Er dette en gyldig Word-fil?')
  }
  // Whitespace mellom XML-tagger er ren strukturell innrykk, aldri
  // meningsbærende innhold (tekst ligger alltid inni <w:t>), så den kan trygt
  // fjernes. Det gjør tolkeren robust uansett om .docx-en er minifisert (slik
  // Word normalt eksporterer) eller er formatert med linjeskift/innrykk.
  const dokumentXml = strFromU8(dokumentXmlBytes).replace(/>\s+</g, '><')
  const avsnitt = hentAvsnittstekster(dokumentXml).filter((a) => a !== '')

  const funnet: { taler: string; startSekund: number; tekst: string }[] = []
  for (const a of avsnitt) {
    const treff = a.match(TEAMS_LINJE)
    if (treff) {
      funnet.push({ taler: treff[1].trim(), startSekund: docxTidTilSekunder(treff[2]), tekst: treff[3].trim() })
    }
  }

  if (funnet.length === 0) {
    // Ikke et Teams-transkript med tidsstempler: behandles som ren tekst, altså hvert avsnitt som ett utsagn, og «Navn: tekst»
    // gir en taler (samme tolking som for en .txt-fil, uten tidskoder).
    return tolkTekst(avsnitt.join('\n'))
  }

  const talerSett = new Set<string>()
  const ytringer: TolketYtring[] = funnet.map((f, i) => {
    talerSett.add(f.taler)
    const nesteStart = funnet[i + 1]?.startSekund
    const estimertVarighet = Math.max(1.5, f.tekst.split(/\s+/).filter(Boolean).length / 2.5)
    const slutt = nesteStart !== undefined ? Math.max(f.startSekund, nesteStart) : f.startSekund + estimertVarighet
    return { taler: f.taler, start: f.startSekund, slutt, tekst: f.tekst, ord: null }
  })

  return {
    talere: [...talerSett],
    ytringer,
    advarsler: [
      'Teams-transkripsjoner har kun starttidspunkt per ytring. Sluttidspunkt er anslått og bør sjekkes i editoren.',
    ],
    harTidskoder: true,
  }
}
